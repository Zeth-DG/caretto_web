#!/usr/bin/env node
/*
 * Servidor de desarrollo de Caretto.
 *
 * Hace dos cosas en el mismo origen (http://localhost:5500):
 *   1. Sirve los archivos de front/ (HTML, CSS, JS, vendor...).
 *   2. Responde /api/v1/* con datos de prueba, para poder trabajar en el front
 *      aunque el backend de Spring todavía no tenga los endpoints.
 *
 * Uso:
 *   node tools/dev-server.mjs
 *   node tools/dev-server.mjs --port 5500
 *
 * Variables de entorno:
 *   PORT=5500                 Puerto (por defecto 5500).
 *   MOCK_DELAY_MS=1200        Retraso artificial para ver los estados de carga.
 *   MOCK_FAIL=500             Fuerza ese código HTTP en todas las respuestas de /api.
 *   API_PROXY=http://localhost:8080
 *                             Deja de simular y reenvía /api/* al backend real.
 *
 * Cuentas de prueba:
 *   admin@caretto.com / Admin123!     login correcto
 *   admin@caretto.com / ratelimit     -> 429 RATE_LIMITED
 *   admin@caretto.com / boom          -> 500 INTERNAL_ERROR
 *   cliente@caretto.com / Admin123!   -> 200 pero role CUSTOMER (el front lo rechaza)
 *   cualquier otra combinación        -> 401 INVALID_CREDENTIALS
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
// MOCK_NO_MENU=1 simula "hoy no hay menú publicado": GET /menu/today
// responde 404 MENU_NOT_FOUND, igual que el backend real.
const NO_MENU = process.env.MOCK_NO_MENU === '1';
const API_PROXY = (process.env.API_PROXY || '').replace(/\/+$/, '');

const ADMIN_EMAIL = 'admin@caretto.com';
const ADMIN_PASSWORD = 'Admin123!';
const ADMIN_USER = {
    public_id: '550e8400-e29b-41d4-a716-446655440001',
    email: ADMIN_EMAIL,
    role: 'ADMIN',
};

// Mismos productos que el seed V4, para que el front no muestre datos distintos.
const PRODUCTS = [
    { id: 1, name: 'Croissant de chocolate', description: 'Croissant de mantequilla relleno de chocolate', price: 35.0 },
    { id: 2, name: 'Nido de manzana con queso', description: 'Nido de hojaldre con manzana y queso crema', price: 48.0 },
    { id: 3, name: 'Tarta de frambuesa', description: 'Tarta de frambuesa con crema pastelera', price: 55.0 },
    { id: 4, name: 'Tarta de uva', description: 'Tarta de uva fresca sobre crema', price: 55.0 },
];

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

    // Solo se aceptan tokens emitidos por este mock con un usuario conocido.
    if (email === 'cliente@caretto.com' && role === 'CUSTOMER') {
        return { public_id: '550e8400-e29b-41d4-a716-446655440000', email, role: 'CUSTOMER' };
    }
    if (email === ADMIN_EMAIL && role === 'ADMIN') {
        return ADMIN_USER;
    }
    return null;
}

/* ---------- datos simulados ---------- */

function buildMenu() {
    return {
        menu_day_id: 1,
        date: cdmxDate(),
        items: PRODUCTS.map((p) => ({
            product_id: p.id,
            name: p.name,
            description: p.description,
            price: p.price,
            image_url: null,
            stock_available: 20,
        })),
    };
}

function buildSlots(date) {
    return [
        { slot_id: 1, time: '12:00:00', is_available: true, spots_left: 10 },
        { slot_id: 2, time: '14:00:00', is_available: true, spots_left: 10 },
    ].map((s) => ({ ...s, date }));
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
        return json(res, 200, { status: 'ok', timestamp: new Date().toISOString() });
    }

    // --- Login admin ---
    if (method === 'POST' && pathname === '/auth/admin/login') {
        const body = parseJson(await readBody(req));
        if (!body) return apiError(res, 400, 'VALIDATION_ERROR', 'El cuerpo no es JSON válido.', pathname);

        const email = String(body.email || '').trim().toLowerCase();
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
            const user = {
                public_id: '550e8400-e29b-41d4-a716-446655440000',
                email,
                role: 'CUSTOMER',
            };
            return json(res, 200, { token: tokenFor(user), user });
        }
        if (email !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
            return apiError(res, 401, 'INVALID_CREDENTIALS', 'Credenciales incorrectas.', pathname);
        }
        return json(res, 200, { token: tokenFor(ADMIN_USER), user: ADMIN_USER });
    }

    // --- Usuario actual / logout ---
    if (pathname === '/auth/me' && method === 'GET') {
        const user = userFromToken(req);
        if (!user) return apiError(res, 401, 'UNAUTHORIZED', 'Token ausente o expirado.', pathname);
        return json(res, 200, user);
    }

    if (pathname === '/auth/logout' && method === 'POST') {
        const user = userFromToken(req);
        if (!user) return apiError(res, 401, 'UNAUTHORIZED', 'Token ausente o expirado.', pathname);
        return json(res, 200, { message: 'Sesión cerrada' });
    }

    // --- Menú público ---
    if (pathname === '/menu/today' && method === 'GET') {
        if (NO_MENU) {
            return apiError(res, 404, 'MENU_NOT_FOUND', 'No hay menú publicado para hoy.', pathname);
        }
        return json(res, 200, buildMenu());
    }

    // --- Slots públicos ---
    if (pathname === '/pickup-slots' && method === 'GET') {
        const date = searchParams.get('date');
        if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return apiError(res, 400, 'INVALID_DATE', 'La fecha es obligatoria (YYYY-MM-DD).', pathname);
        }
        // Misma regla que PickupSlotService: fecha bien formada pero pasada
        // → 422 (el 400 de arriba es por formato, no por regla de negocio).
        if (date < cdmxDate()) {
            return apiError(res, 422, 'INVALID_DATE', 'La fecha no puede ser en el pasado.', pathname);
        }
        return json(res, 200, buildSlots(date));
    }

    // --- Admin ---
    if (pathname === '/admin/orders' && method === 'GET') {
        return json(res, 200, { items: [], page: 1, page_size: 20, total: 0 });
    }

    if (pathname.startsWith('/admin/orders/') && pathname.endsWith('/status') && method === 'PATCH') {
        const body = parseJson(await readBody(req));
        if (!body) return apiError(res, 400, 'VALIDATION_ERROR', 'El cuerpo no es JSON válido.', pathname);
        if (!userFromToken(req)) return apiError(res, 401, 'UNAUTHORIZED', 'Token ausente o expirado.', pathname);
        return json(res, 200, { public_id: pathname.split('/')[3], status: body.status });
    }

    if (pathname.startsWith('/admin/menu/') && method === 'GET') {
        return json(res, 200, buildMenu());
    }

    if (pathname.startsWith('/admin/menu/') && method === 'PUT') {
        const body = parseJson(await readBody(req));
        if (!body) return apiError(res, 400, 'VALIDATION_ERROR', 'El cuerpo no es JSON válido.', pathname);
        return json(res, 200, { ...buildMenu(), ...body });
    }

    if (pathname === '/admin/pickup-slots' && method === 'GET') {
        const date = searchParams.get('date') || cdmxDate();
        return json(res, 200, buildSlots(date).map((s, i) => ({
            slot_id: s.slot_id,
            date,
            time: s.time,
            max_capacity: 10,
            current_orders: 10 - s.spots_left,
            is_blocked: i === 1,
        })));
    }

    if (pathname.startsWith('/admin/pickup-slots/') && method === 'PATCH') {
        const body = parseJson(await readBody(req));
        if (!body) return apiError(res, 400, 'VALIDATION_ERROR', 'El cuerpo no es JSON válido.', pathname);
        return json(res, 200, { slot_id: Number(pathname.split('/').pop()), ...body });
    }

    // --- Crear pedido (mismas reglas que OrderService del backend) ---
    if (method === 'POST' && pathname === '/orders') {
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

        const email = typeof body.customer_email === 'string' ? body.customer_email.trim() : '';
        if (!email) {
            return apiError(res, 401, 'UNAUTHORIZED', 'Indica tu correo para identificar el pedido.', pathname);
        }
        if (!Number.isInteger(Number(body.slot_id))) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'El slot_id es obligatorio.', pathname);
        }

        const items = Array.isArray(body.items) ? body.items : [];
        if (items.length === 0) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'El pedido debe tener al menos un producto.', pathname);
        }

        const slot = buildSlots(cdmxDate()).find((s) => s.slot_id === Number(body.slot_id));
        if (!slot) {
            return apiError(res, 404, 'SLOT_NOT_FOUND', 'El horario de recolección no existe.', pathname);
        }
        // 409 (no 400): conflicto con el estado del servidor — otro cliente
        // se llevó el cupo. Misma tabla que OrderService (D4-Z2).
        if (!slot.is_available || slot.spots_left <= 0) {
            return apiError(res, 409, 'SLOT_FULL', 'Este horario ya no tiene cupo disponible.', pathname);
        }

        const seen = new Set();
        let total = 0;
        for (const item of items) {
            const productId = Number(item?.product_id);
            const quantity = Number(item?.quantity);

            if (!Number.isInteger(quantity) || quantity < 1) {
                return apiError(res, 400, 'VALIDATION_ERROR', 'La cantidad debe ser mayor a 0.', pathname);
            }
            if (seen.has(productId)) {
                return apiError(res, 400, 'DUPLICATE_PRODUCT', 'Un mismo producto no puede repetirse en el pedido.', pathname);
            }
            seen.add(productId);

            const product = PRODUCTS.find((p) => p.id === productId);
            if (!product) {
                return apiError(res, 400, 'PRODUCT_NOT_FOUND', 'Un producto del pedido no está en el menú de hoy.', pathname);
            }
            // El mock no persiste pedidos, así que el stock no se agota aquí:
            // el cálculo real (stock_limit − vendido) vive en OrderService.
            total += product.price * quantity;
        }

        return json(res, 201, {
            order_public_id: randomUUID(),
            status: 'PENDING',
            total: Number(total.toFixed(2)),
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
    console.log('');
    console.log('  Admin: admin@caretto.com / Admin123!');
    console.log('  Para ver el estado de carga:  MOCK_DELAY_MS=1500 node tools/dev-server.mjs');
    console.log('  Contra el backend real:       API_PROXY=http://localhost:8080 node tools/dev-server.mjs');
    console.log('');
});
