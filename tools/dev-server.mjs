#!/usr/bin/env node
/*
 * Servidor de desarrollo de Caretto.
 *
 * Hace dos cosas en el mismo origen (http://localhost:5500):
 *   1. Sirve los archivos de front/ (HTML, CSS, JS, vendor...).
 *   2. Responde /api/v1/* con datos de prueba, para poder trabajar en el front
 *      sin levantar el backend de Spring. Incluye OTP de cliente, pedidos,
 *      menú y franjas administrables con estado en memoria.
 *
 * Uso:
 *   node tools/dev-server.mjs
 *   node tools/dev-server.mjs --port 5500
 *
 * Variables de entorno:
 *   PORT=5500                 Puerto (por defecto 5500).
 *   MOCK_DELAY_MS=1200        Retraso artificial para ver los estados de carga.
 *   MOCK_FAIL=500             Fuerza ese código HTTP en todas las respuestas de /api.
 *   MOCK_NO_MENU=1            GET /menu/today responde 404 MENU_NOT_FOUND.
 *   MOCK_HEALTH_FAIL_TIMES=2  Los primeros N GET /health responden 503
 *                             (simula cold start antes de despertar).
 *   MOCK_HEALTH_DELAY_MS=3000 Retraso solo en GET /health (muestra el banner
 *                             "Despertando servidor..." sin fallar).
 *   API_PROXY=http://localhost:8080
 *                             Deja de simular y reenvía /api/* al backend real.
 *
 * Cuentas / flujos de prueba:
 *   admin@caretto.com / Admin123!     login correcto
 *   admin@caretto.com / ratelimit     -> 429 RATE_LIMITED
 *   admin@caretto.com / boom          -> 500 INTERNAL_ERROR
 *   cliente@caretto.com / Admin123!   -> 200 pero role CUSTOMER (el front lo rechaza)
 *   cualquier otra combinación        -> 401 INVALID_CREDENTIALS
 *
 *   OTP de cliente: en el checkout escribe cualquier correo, pulsa
 *   "Enviar código de verificación" y mira la consola del servidor: ahí se
 *   imprime el código de 6 dígitos. El token del cliente se guarda aparte
 *   del token de admin.
 */

import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const FRONT_ROOT = resolve(fileURLToPath(new URL('../front/', import.meta.url)));
const args = process.argv.slice(2);
const argPort = args.includes('--port') ? Number(args[args.indexOf('--port') + 1]) : NaN;
const PORT = Number(process.env.PORT || argPort || 5500);
const DELAY = Number(process.env.MOCK_DELAY_MS || 0);
const FORCE_FAIL = Number(process.env.MOCK_FAIL || 0);
const NO_MENU = process.env.MOCK_NO_MENU === '1';
const HEALTH_DELAY = Number(process.env.MOCK_HEALTH_DELAY_MS || 0);
const HEALTH_FAIL_TIMES = Number(process.env.MOCK_HEALTH_FAIL_TIMES || 0);
const API_PROXY = (process.env.API_PROXY || '').replace(/\/+$/, '');
let healthAttempts = 0;

const ADMIN_EMAIL = 'admin@caretto.com';
const ADMIN_PASSWORD = 'Admin123!';
const ADMIN_USER = {
    public_id: '550e8400-e29b-41d4-a716-446655440001',
    email: ADMIN_EMAIL,
    role: 'ADMIN',
};
const CLIENTE_USER = {
    public_id: '550e8400-e29b-41d4-a716-446655440000',
    email: 'cliente@caretto.com',
    role: 'CUSTOMER',
};

// Mismos productos que el seed V4, para que el front no muestre datos distintos.
const PRODUCTS = [
    { id: 1, name: 'Croissant de chocolate', description: 'Croissant de mantequilla relleno de chocolate', price: 35.0 },
    { id: 2, name: 'Nido de manzana con queso', description: 'Nido de hojaldre con manzana y queso crema', price: 48.0 },
    { id: 3, name: 'Tarta de frambuesa', description: 'Tarta de frambuesa con crema pastelera', price: 55.0 },
    { id: 4, name: 'Tarta de uva', description: 'Tarta de uva fresca sobre crema', price: 55.0 },
];

const ORDER_STATUSES = ['PENDING', 'PREPARING', 'READY', 'PAID', 'DELIVERED', 'CANCELLED'];
const ORDER_TRANSITIONS = {
    PENDING: ['PREPARING', 'CANCELLED'],
    PREPARING: ['READY', 'CANCELLED'],
    READY: ['PAID', 'CANCELLED'],
    PAID: ['DELIVERED'],
    DELIVERED: [],
    CANCELLED: [],
};

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.otf': 'font/otf',
    '.ttf': 'font/ttf',
};

/* ---------- utilidades ---------- */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isISODate = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const d = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
};
const isEmail = (value) => typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

// Fecha de hoy (o de dentro de N días) en horario de Ciudad de México.
function cdmxDate(offsetDays = 0) {
    const ms = Date.now() + offsetDays * 86_400_000;
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Mexico_City',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date(ms));
}

// Instante actual en ISO 8601 con el offset de Ciudad de México (-06:00),
// igual que AdminOrderSummary.createdAt del backend.
function cdmxNowIso() {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Mexico_City',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(new Date());
    const get = (type) => parts.find((p) => p.type === type)?.value || '00';
    return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}-06:00`;
}

function json(res, status, body) {
    const payload = JSON.stringify(body);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(payload),
        'Cache-Control': 'no-store',
        'X-Mock-Api': '1',
    });
    res.end(payload);
}

function apiError(res, status, code, message, path) {
    const phrases = {
        400: 'Bad Request',
        401: 'Unauthorized',
        403: 'Forbidden',
        404: 'Not Found',
        409: 'Conflict',
        422: 'Unprocessable Entity',
        429: 'Too Many Requests',
        500: 'Internal Server Error',
        503: 'Service Unavailable',
    };
    json(res, status, {
        timestamp: new Date().toISOString(),
        status,
        error: phrases[status] || 'Error',
        code,
        message,
        path: `/api/v1${path}`,
    });
}

function readBody(req) {
    return new Promise((resolveBody, reject) => {
        const chunks = [];
        req.on('data', (chunk) => chunks.push(chunk));
        req.on('end', () => resolveBody(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}

function parseJson(buffer) {
    if (!buffer.length) return {};
    try {
        return JSON.parse(buffer.toString('utf8'));
    } catch {
        return null;
    }
}

/* ---------- usuarios y tokens simulados ---------- */

const users = new Map([
    [CLIENTE_USER.email, CLIENTE_USER],
    [ADMIN_USER.email, ADMIN_USER],
]);
// email -> { code, expiresAt } (un solo código activo por correo)
const otpCodes = new Map();

function ensureCustomer(email) {
    const normalized = normalizeEmail(email);
    if (!users.has(normalized)) {
        users.set(normalized, {
            public_id: randomUUID(),
            email: normalized,
            role: 'CUSTOMER',
        });
    }
    return users.get(normalized);
}

function tokenFor(user) {
    return `mock.${Buffer.from(user.email).toString('base64url')}.${user.role}`;
}

function userFromToken(req) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token.startsWith('mock.')) return null;

    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const email = Buffer.from(parts[1], 'base64url').toString('utf8');
    const role = parts[2];
    const user = users.get(email);
    if (!user || user.role !== role) return null;
    return user;
}

function requireAuth(req, res, pathname) {
    const user = userFromToken(req);
    if (!user) {
        apiError(res, 401, 'UNAUTHORIZED', 'Debes iniciar sesión para acceder a este recurso.', pathname);
        return null;
    }
    return user;
}

function requireAdmin(req, res, pathname) {
    const user = requireAuth(req, res, pathname);
    if (!user) return null;
    if (user.role !== 'ADMIN') {
        apiError(res, 403, 'FORBIDDEN', 'No tienes permiso para acceder a este recurso.', pathname);
        return null;
    }
    return user;
}

/* ---------- datos simulados con estado ---------- */

let nextMenuDayId = 1;
const menus = new Map();          // date -> { menu_day_id, date, is_published, items: [{ product_id, stock_limit, price_override }] }
let nextSlotId = 1;
const slotsById = new Map();      // slot_id -> { slot_id, date, time, max_capacity, current_orders, is_blocked }
const soldByDate = new Map();     // date -> Map(product_id -> quantity)
const orders = [];                // pedidos creados en esta sesión del mock

function soldFor(date, productId) {
    const map = soldByDate.get(date);
    return map && map.get(productId) ? map.get(productId) : 0;
}

function addSold(date, productId, quantity) {
    if (!soldByDate.has(date)) soldByDate.set(date, new Map());
    const map = soldByDate.get(date);
    map.set(productId, (map.get(productId) || 0) + quantity);
}

function seedData() {
    const today = cdmxDate();
    menus.set(today, {
        menu_day_id: nextMenuDayId++,
        date: today,
        is_published: true,
        items: PRODUCTS.map((p) => ({
            product_id: p.id,
            stock_limit: 20,
            price_override: null,
        })),
    });

    [today, cdmxDate(1)].forEach((date) => {
        ['12:00:00', '14:00:00'].forEach((time) => {
            const id = nextSlotId++;
            slotsById.set(id, {
                slot_id: id,
                date,
                time,
                max_capacity: 10,
                current_orders: 0,
                is_blocked: false,
            });
        });
    });
}

seedData();

function slotsForDate(date) {
    return Array.from(slotsById.values())
        .filter((slot) => slot.date === date)
        .sort((a, b) => a.time.localeCompare(b.time));
}

function adminSlotDto(slot) {
    return {
        slot_id: slot.slot_id,
        time: slot.time,
        max_capacity: slot.max_capacity,
        current_orders: slot.current_orders,
        is_blocked: slot.is_blocked,
    };
}

function publicMenu(menu) {
    return {
        menu_day_id: menu.menu_day_id,
        date: menu.date,
        items: menu.items.map((item) => {
            const product = PRODUCTS.find((p) => p.id === item.product_id);
            const price = item.price_override != null ? Number(item.price_override) : product.price;
            return {
                product_id: item.product_id,
                name: product.name,
                description: product.description,
                price,
                image_url: null,
                stock_available: Math.max(0, Number(item.stock_limit) - soldFor(menu.date, item.product_id)),
            };
        }),
    };
}

function adminMenu(menu) {
    return {
        menu_day_id: menu.menu_day_id,
        date: menu.date,
        is_published: menu.is_published,
        items: menu.items.map((item) => {
            const product = PRODUCTS.find((p) => p.id === item.product_id);
            return {
                product_id: item.product_id,
                name: product.name,
                base_price: product.price,
                stock_limit: item.stock_limit,
                price_override: item.price_override,
            };
        }),
    };
}

function adminOrderSummary(order) {
    return {
        order_public_id: order.order_public_id,
        status: order.status,
        total: order.total,
        created_at: order.created_at,
        customer: order.customer,
        slot: order.slot,
    };
}

function publicSlots(date) {
    return slotsForDate(date)
        .filter((slot) => !slot.is_blocked)
        .map((slot) => ({
            slot_id: slot.slot_id,
            time: slot.time,
            is_available: slot.current_orders < slot.max_capacity,
            spots_left: Math.max(0, slot.max_capacity - slot.current_orders),
        }));
}

/* ---------- API simulada ---------- */

async function handleApi(req, res, pathname, searchParams) {
    if (DELAY > 0) await sleep(DELAY);

    if (FORCE_FAIL) {
        return apiError(res, FORCE_FAIL, 'INTERNAL_ERROR', 'Fallo forzado por MOCK_FAIL', pathname);
    }

    const method = req.method;

    // --- Health ---
    if (method === 'GET' && pathname === '/health') {
        if (HEALTH_DELAY > 0) await sleep(HEALTH_DELAY);
        healthAttempts += 1;
        if (healthAttempts <= HEALTH_FAIL_TIMES) {
            return apiError(res, 503, 'SERVICE_UNAVAILABLE', 'Servidor despertando (simulado).', pathname);
        }
        return json(res, 200, { status: 'ok', timestamp: new Date().toISOString() });
    }

    // --- Login admin ---
    if (method === 'POST' && pathname === '/auth/admin/login') {
        const body = parseJson(await readBody(req));
        if (!body) return apiError(res, 400, 'VALIDATION_ERROR', 'El cuerpo no es JSON válido.', pathname);

        const email = normalizeEmail(body.email);
        const password = String(body.password || '');

        if (!email || !password) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'Email y contraseña son obligatorios.', pathname);
        }
        if (password === 'ratelimit') {
            return apiError(res, 429, 'RATE_LIMITED', 'Demasiados intentos de inicio de sesión.', pathname);
        }
        if (password === 'boom') {
            return apiError(res, 500, 'INTERNAL_ERROR', 'Error interno simulado.', pathname);
        }
        if (email === 'cliente@caretto.com' && password === ADMIN_PASSWORD) {
            return json(res, 200, { token: tokenFor(CLIENTE_USER), user: CLIENTE_USER });
        }
        if (email !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
            return apiError(res, 401, 'INVALID_CREDENTIALS', 'Credenciales incorrectas.', pathname);
        }
        return json(res, 200, { token: tokenFor(ADMIN_USER), user: ADMIN_USER });
    }

    // --- OTP de cliente ---
    if (method === 'POST' && pathname === '/auth/customer/request-code') {
        const body = parseJson(await readBody(req));
        if (!body) return apiError(res, 400, 'VALIDATION_ERROR', 'El cuerpo no es JSON válido.', pathname);

        const email = normalizeEmail(body.email);
        if (!email || !isEmail(email)) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'El correo no tiene un formato válido.', pathname);
        }

        ensureCustomer(email);
        const code = String(Math.floor(100000 + Math.random() * 900000));
        otpCodes.set(email, { code, expiresAt: Date.now() + 10 * 60 * 1000 });
        console.log(`  [OTP mock] Código para ${email}: ${code}`);

        // Respuesta genérica exista o no la cuenta (no revela correos).
        return json(res, 200, {
            message: 'Si el correo está registrado, recibirás un código de verificación.',
        });
    }

    if (method === 'POST' && pathname === '/auth/customer/verify-code') {
        const body = parseJson(await readBody(req));
        if (!body) return apiError(res, 400, 'VALIDATION_ERROR', 'El cuerpo no es JSON válido.', pathname);

        const email = normalizeEmail(body.email);
        const code = String(body.code || '').trim();
        if (!email || !isEmail(email) || !/^\d{6}$/.test(code)) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'Revisa el correo y el código de 6 dígitos.', pathname);
        }

        const saved = otpCodes.get(email);
        if (!saved || Date.now() > saved.expiresAt || saved.code !== code) {
            return apiError(res, 400, 'INVALID_OTP', 'El código no es válido o expiró.', pathname);
        }

        otpCodes.delete(email);
        const user = ensureCustomer(email);
        return json(res, 200, { token: tokenFor(user), user });
    }

    // --- Usuario actual / logout ---
    if (pathname === '/auth/me' && method === 'GET') {
        const user = requireAuth(req, res, pathname);
        if (!user) return;
        return json(res, 200, user);
    }

    if (pathname === '/auth/logout' && method === 'POST') {
        const user = requireAuth(req, res, pathname);
        if (!user) return;
        return json(res, 200, { message: 'Sesión cerrada' });
    }

    // --- Menú público ---
    if (pathname === '/menu/today' && method === 'GET') {
        const today = cdmxDate();
        const menu = menus.get(today);
        if (NO_MENU || !menu || !menu.is_published) {
            return apiError(res, 404, 'MENU_NOT_FOUND', 'No hay menú publicado para hoy.', pathname);
        }
        return json(res, 200, publicMenu(menu));
    }

    // --- Slots públicos ---
    if (pathname === '/pickup-slots' && method === 'GET') {
        const date = searchParams.get('date');
        if (!isISODate(date)) {
            return apiError(res, 400, 'INVALID_DATE', 'La fecha es obligatoria (YYYY-MM-DD).', pathname);
        }
        // Misma regla que PickupSlotService: fecha bien formada pero pasada
        // → 422 (el 400 de arriba es por formato, no por regla de negocio).
        if (date < cdmxDate()) {
            return apiError(res, 422, 'INVALID_DATE', 'La fecha no puede ser en el pasado.', pathname);
        }
        return json(res, 200, publicSlots(date));
    }

    // --- Admin: pedidos ---
    if (pathname === '/admin/orders' && method === 'GET') {
        const admin = requireAdmin(req, res, pathname);
        if (!admin) return;

        const date = searchParams.get('date');
        const status = searchParams.get('status');
        if (date && !isISODate(date)) {
            return apiError(res, 400, 'INVALID_DATE', 'La fecha debe tener formato YYYY-MM-DD.', pathname);
        }
        if (status && !ORDER_STATUSES.includes(status)) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'El estado no es válido.', pathname);
        }

        const page = Number(searchParams.get('page') || 1);
        const pageSize = Number(searchParams.get('page_size') || 20);
        if (!Number.isInteger(page) || page < 1) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'page debe ser mayor o igual a 1.', pathname);
        }
        if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'page_size debe estar entre 1 y 100.', pathname);
        }

        const filtered = orders
            .filter((order) => !date || order.slot.date === date)
            .filter((order) => !status || order.status === status)
            .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

        const totalItems = filtered.length;
        const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize);
        const start = (page - 1) * pageSize;
        const items = filtered.slice(start, start + pageSize).map(adminOrderSummary);

        return json(res, 200, {
            items,
            page,
            page_size: pageSize,
            total_items: totalItems,
            total_pages: totalPages,
        });
    }

    if (pathname.startsWith('/admin/orders/') && pathname.endsWith('/status') && method === 'PATCH') {
        const admin = requireAdmin(req, res, pathname);
        if (!admin) return;

        const body = parseJson(await readBody(req));
        if (!body) return apiError(res, 400, 'VALIDATION_ERROR', 'El cuerpo no es JSON válido.', pathname);

        const publicId = pathname.split('/')[3];
        const order = orders.find((o) => o.order_public_id === publicId);
        if (!order) return apiError(res, 404, 'ORDER_NOT_FOUND', 'El pedido no existe.', pathname);

        const nextStatus = body.status;
        if (!ORDER_STATUSES.includes(nextStatus)) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'El estado no es válido.', pathname);
        }
        if (!(ORDER_TRANSITIONS[order.status] || []).includes(nextStatus)) {
            return apiError(
                res,
                400,
                'INVALID_STATUS_TRANSITION',
                `No se puede cambiar el estado del pedido de ${order.status} a ${nextStatus}.`,
                pathname,
            );
        }

        order.status = nextStatus;
        if (nextStatus === 'CANCELLED') {
            const slot = slotsById.get(order.slot.slot_id);
            if (slot && slot.current_orders > 0) slot.current_orders -= 1;
            order._items.forEach((item) => {
                const map = soldByDate.get(order.slot.date);
                if (!map) return;
                const next = Math.max(0, (map.get(item.product_id) || 0) - item.quantity);
                map.set(item.product_id, next);
            });
        }

        return json(res, 200, { message: 'Estado actualizado' });
    }

    // --- Admin: menú ---
    if (pathname.startsWith('/admin/menu/') && method === 'GET') {
        const admin = requireAdmin(req, res, pathname);
        if (!admin) return;

        const date = pathname.split('/')[3];
        if (!isISODate(date)) {
            return apiError(res, 400, 'INVALID_DATE', 'La fecha debe tener formato YYYY-MM-DD.', pathname);
        }
        const menu = menus.get(date);
        if (!menu) return apiError(res, 404, 'MENU_NOT_FOUND', 'No existe un menú para esa fecha.', pathname);
        return json(res, 200, adminMenu(menu));
    }

    if (pathname.startsWith('/admin/menu/') && method === 'PUT') {
        const admin = requireAdmin(req, res, pathname);
        if (!admin) return;

        const date = pathname.split('/')[3];
        if (!isISODate(date)) {
            return apiError(res, 400, 'INVALID_DATE', 'La fecha debe tener formato YYYY-MM-DD.', pathname);
        }
        const body = parseJson(await readBody(req));
        if (!body) return apiError(res, 400, 'VALIDATION_ERROR', 'El cuerpo no es JSON válido.', pathname);
        if (typeof body.is_published !== 'boolean' || !Array.isArray(body.items)) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'is_published e items son obligatorios.', pathname);
        }

        const seen = new Set();
        const normalized = [];
        for (const item of body.items) {
            const productId = Number(item && item.product_id);
            const stockLimit = item ? item.stock_limit : null;
            if (!Number.isInteger(productId) || !PRODUCTS.some((p) => p.id === productId)) {
                return apiError(res, 400, 'PRODUCT_NOT_FOUND', 'Uno de los productos del menú no existe.', pathname);
            }
            if (!Number.isInteger(stockLimit) || stockLimit < 0) {
                return apiError(res, 400, 'VALIDATION_ERROR', 'Cada item requiere product_id y stock_limit >= 0.', pathname);
            }
            if (seen.has(productId)) {
                return apiError(res, 400, 'DUPLICATE_PRODUCT', 'Un producto no puede repetirse en el menú.', pathname);
            }
            seen.add(productId);

            let priceOverride = null;
            if (item.price_override != null && item.price_override !== '') {
                const price = Number(item.price_override);
                if (!Number.isFinite(price) || price <= 0) {
                    return apiError(res, 400, 'VALIDATION_ERROR', 'El price_override debe ser mayor a 0.', pathname);
                }
                priceOverride = Number(price.toFixed(2));
            }

            normalized.push({ product_id: productId, stock_limit: stockLimit, price_override: priceOverride });
        }

        let menu = menus.get(date);
        if (!menu) {
            menu = { menu_day_id: nextMenuDayId++, date, is_published: body.is_published, items: normalized };
            menus.set(date, menu);
        } else {
            menu.is_published = body.is_published;
            menu.items = normalized;
        }
        return json(res, 200, adminMenu(menu));
    }

    // --- Admin: franjas de recogida ---
    if (pathname === '/admin/pickup-slots' && method === 'GET') {
        const admin = requireAdmin(req, res, pathname);
        if (!admin) return;

        const date = searchParams.get('date');
        if (!isISODate(date)) {
            return apiError(res, 400, 'INVALID_DATE', 'La fecha es obligatoria (YYYY-MM-DD).', pathname);
        }
        return json(res, 200, slotsForDate(date).map(adminSlotDto));
    }

    if (pathname.startsWith('/admin/pickup-slots/') && method === 'PATCH') {
        const admin = requireAdmin(req, res, pathname);
        if (!admin) return;

        const body = parseJson(await readBody(req));
        if (!body) return apiError(res, 400, 'VALIDATION_ERROR', 'El cuerpo no es JSON válido.', pathname);

        const hasCapacity = body.max_capacity !== undefined && body.max_capacity !== null;
        const hasBlocked = body.is_blocked !== undefined && body.is_blocked !== null;
        if (!hasCapacity && !hasBlocked) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'Debe indicar al menos un campo: max_capacity o is_blocked.', pathname);
        }
        if (hasCapacity && (!Number.isInteger(body.max_capacity) || body.max_capacity < 0)) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'max_capacity debe ser un entero mayor o igual a 0.', pathname);
        }
        if (hasBlocked && typeof body.is_blocked !== 'boolean') {
            return apiError(res, 400, 'VALIDATION_ERROR', 'is_blocked debe ser booleano.', pathname);
        }

        const slotId = Number(pathname.split('/')[3]);
        const slot = slotsById.get(slotId);
        if (!slot) return apiError(res, 404, 'SLOT_NOT_FOUND', 'El horario de recolección no existe.', pathname);

        if (hasCapacity) {
            if (body.max_capacity < slot.current_orders) {
                return apiError(
                    res,
                    400,
                    'CAPACITY_BELOW_CURRENT',
                    'max_capacity no puede ser menor que los pedidos actuales del horario.',
                    pathname,
                );
            }
            slot.max_capacity = body.max_capacity;
        }
        if (hasBlocked) slot.is_blocked = body.is_blocked;

        return json(res, 200, adminSlotDto(slot));
    }

    // --- Crear pedido (mismas reglas que OrderService del backend) ---
    if (method === 'POST' && pathname === '/orders') {
        const user = requireAuth(req, res, pathname);
        if (!user) return;

        const body = parseJson(await readBody(req));
        if (!body) return apiError(res, 400, 'VALIDATION_ERROR', 'El cuerpo no es JSON válido.', pathname);

        const limits = [
            [body.customer_name, 120, 'customer_name'],
            [body.customer_phone, 20, 'customer_phone'],
            [body.customer_email, 255, 'customer_email'],
            [body.note, 500, 'note'],
        ];
        for (const [value, max, field] of limits) {
            if (typeof value === 'string' && value.length > max) {
                return apiError(res, 400, 'VALIDATION_ERROR', `${field} supera los ${max} caracteres.`, pathname);
            }
        }
        if (body.customer_email !== undefined && body.customer_email !== null
            && body.customer_email !== '' && !isEmail(body.customer_email)) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'El correo no tiene un formato válido.', pathname);
        }

        if (!Number.isInteger(Number(body.slot_id))) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'El slot_id es obligatorio.', pathname);
        }
        const slot = slotsById.get(Number(body.slot_id));
        if (!slot) {
            return apiError(res, 404, 'SLOT_NOT_FOUND', 'El horario de recolección no existe.', pathname);
        }
        if (slot.is_blocked || slot.current_orders >= slot.max_capacity) {
            return apiError(res, 409, 'SLOT_FULL', 'Este horario ya no tiene cupo disponible.', pathname);
        }
        if (slot.date < cdmxDate()) {
            return apiError(res, 422, 'INVALID_DATE', 'No se pueden hacer pedidos para fechas pasadas.', pathname);
        }
        const menu = menus.get(slot.date);
        if (!menu || !menu.is_published) {
            return apiError(res, 404, 'MENU_NOT_FOUND', 'No hay menú publicado para esa fecha.', pathname);
        }

        const items = Array.isArray(body.items) ? body.items : [];
        if (items.length === 0) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'El pedido debe tener al menos un producto.', pathname);
        }

        const seen = new Set();
        const normalizedItems = [];
        let total = 0;
        for (const rawItem of items) {
            const productId = Number(rawItem && rawItem.product_id);
            const quantity = Number(rawItem && rawItem.quantity);

            if (!Number.isInteger(quantity) || quantity < 1) {
                return apiError(res, 400, 'VALIDATION_ERROR', 'La cantidad debe ser mayor a 0.', pathname);
            }
            if (seen.has(productId)) {
                return apiError(res, 400, 'DUPLICATE_PRODUCT', 'Un mismo producto no puede repetirse en el pedido.', pathname);
            }
            seen.add(productId);

            const dailyItem = menu.items.find((item) => item.product_id === productId);
            const product = PRODUCTS.find((p) => p.id === productId);
            if (!dailyItem || !product) {
                return apiError(res, 400, 'PRODUCT_NOT_FOUND', 'Un producto del pedido no está en el menú de esa fecha.', pathname);
            }
            const available = Number(dailyItem.stock_limit) - soldFor(slot.date, productId);
            if (quantity > available) {
                return apiError(res, 409, 'INSUFFICIENT_STOCK', `No hay suficiente stock de ${product.name}.`, pathname);
            }
            const unitPrice = dailyItem.price_override != null ? Number(dailyItem.price_override) : Number(product.price);
            total += unitPrice * quantity;
            normalizedItems.push({ product_id: productId, quantity });
        }

        const order = {
            order_public_id: randomUUID(),
            status: 'PENDING',
            total: Number(total.toFixed(2)),
            created_at: cdmxNowIso(),
            customer: { public_id: user.public_id, email: user.email },
            slot: { slot_id: slot.slot_id, date: slot.date, time: slot.time },
            _items: normalizedItems,
        };
        slot.current_orders += 1;
        normalizedItems.forEach((item) => addSold(slot.date, item.product_id, item.quantity));
        orders.push(order);

        return json(res, 201, {
            order_public_id: order.order_public_id,
            status: order.status,
            total: order.total,
            pickup_time: slot.time,
            message: '¡Pedido confirmado!',
        });
    }

    return apiError(res, 404, 'NOT_FOUND', `El mock no implementa ${method} ${pathname}.`, pathname);
}

/* ---------- proxy al backend real ---------- */

async function proxyToBackend(req, res) {
    const target = `${API_PROXY}${req.url}`;
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await readBody(req);
    const upstream = await fetch(target, {
        method: req.method,
        headers: { ...req.headers, host: new URL(API_PROXY).host },
        body,
        redirect: 'manual',
    });
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.writeHead(upstream.status, {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
        'Content-Length': buffer.length,
        'Cache-Control': 'no-store',
    });
    res.end(buffer);
}

/* ---------- archivos estáticos ---------- */

async function serveStatic(req, res, pathname) {
    const relative = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
    const target = resolve(join(FRONT_ROOT, relative));

    if (target !== FRONT_ROOT && !target.startsWith(FRONT_ROOT + sep)) {
        res.writeHead(403).end('Forbidden');
        return;
    }

    try {
        const info = await stat(target);
        if (!info.isFile()) throw new Error('not a file');
        const content = await readFile(target);
        res.writeHead(200, {
            'Content-Type': MIME[extname(target).toLowerCase()] || 'application/octet-stream',
            'Content-Length': content.length,
            'Cache-Control': 'no-store',
        });
        res.end(content);
    } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
    }
}

/* ---------- servidor ---------- */

const server = createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');

    if (req.method === 'OPTIONS') {
        res.writeHead(204).end();
        return;
    }

    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const started = Date.now();

    res.on('finish', () => {
        console.log(`${req.method} ${url.pathname}${url.search} -> ${res.statusCode} (${Date.now() - started} ms)`);
    });

    try {
        if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
            const apiPath = url.pathname.replace(/^\/api\/v1/, '');
            if (API_PROXY) await proxyToBackend(req, res);
            else await handleApi(req, res, apiPath, url.searchParams);
            return;
        }
        await serveStatic(req, res, url.pathname);
    } catch (error) {
        console.error(error);
        if (!res.headersSent) json(res, 500, { code: 'INTERNAL_ERROR', message: 'Error del servidor de desarrollo.' });
        else res.end();
    }
});

server.listen(PORT, () => {
    console.log('');
    console.log('  Caretto - servidor de desarrollo');
    console.log(`  Front + API simulada:  http://localhost:${PORT}`);
    console.log(`  Modo:                  ${API_PROXY ? `proxy -> ${API_PROXY}` : 'mock en memoria'}`);
    console.log(`  Retraso simulado:      ${DELAY} ms`);
    if (HEALTH_DELAY > 0 || HEALTH_FAIL_TIMES > 0) {
        console.log(`  Cold start simulado:   health tarda ${HEALTH_DELAY} ms y falla ${HEALTH_FAIL_TIMES} vez/veces`);
    }
    console.log('');
    console.log('  Admin: admin@caretto.com / Admin123!');
    console.log('  OTP cliente: el código de 6 dígitos se imprime en esta consola.');
    console.log('  Para ver el estado de carga:  MOCK_DELAY_MS=1500 node tools/dev-server.mjs');
    console.log('  Cold start (banner):          MOCK_HEALTH_FAIL_TIMES=2 node tools/dev-server.mjs');
    console.log('  Contra el backend real:       API_PROXY=http://localhost:8080 node tools/dev-server.mjs');
    console.log('');
});
