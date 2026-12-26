// js/api/client.js
const API_URL = '/api/v1';

/**
 * Error de API con los datos que expone el contrato:
 * - status: código HTTP (400, 401, 403, 404, 409, 429, 500...)
 * - code: código estable de error (ej. SLOT_FULL, INVALID_OTP)
 * - body: JSON completo devuelto por el servidor
 */
export class ApiError extends Error {
    constructor(message, { status = 0, code = 'UNKNOWN_ERROR', body = null } = {}) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
        this.body = body;
    }
}

// Construye querystrings ignorando valores vacíos o nulos
function buildQuery(params = {}) {
    const search = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
            search.set(key, value);
        }
    });

    const query = search.toString();
    return query ? `?${query}` : '';
}

/**
 * Elige qué sesión viaja en Authorization según el endpoint: los endpoints
 * de admin usan el token de admin, y los de cliente (POST /orders, OTP) el
 * token de cliente. Así un navegador con sesión de admin abierta no manda
 * ese token al crear un pedido como cliente.
 */
function authFor(endpoint, tokenRole) {
    const adminToken = localStorage.getItem('token');
    const customerToken = localStorage.getItem('caretto.customer.token');

    let role = tokenRole;
    if (!role) {
        if (endpoint.startsWith('/admin') || endpoint === '/auth/me' || endpoint === '/auth/logout') {
            role = 'admin';
        } else if (endpoint.startsWith('/orders') || endpoint.startsWith('/auth/customer/')) {
            role = 'customer';
        } else {
            role = adminToken ? 'admin' : 'customer';
        }
    }

    // 'public' = endpoint que no debe llevar token ni limpiar sesiones por un 401.
    const token = role === 'admin' ? adminToken : role === 'customer' ? customerToken : null;
    return { token: token || null, role, adminToken, customerToken };
}

async function request(endpoint, { body, headers: extraHeaders, tokenRole, ...options } = {}) {
    const auth = authFor(endpoint, tokenRole);

    const headers = {
        Accept: 'application/json',
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(auth.token && { Authorization: `Bearer ${auth.token}` }),
        ...extraHeaders,
    };

    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers,
        ...(body !== undefined && {
            body: typeof body === 'string' ? body : JSON.stringify(body),
        }),
    });

    // 204 No Content (si se usa en el futuro)
    if (response.status === 204) return null;

    const data = await response.json().catch(() => null);

    // Sesión expirada: se limpia ANTES de lanzar el error, porque si no el
    // throw de abajo corta la ejecución y el evento nunca se dispararía.
    // Se excluyen los flujos de login (admin y OTP de cliente): ahí un 401
    // significa "credenciales incorrectas", no una sesión expirada.
    if (response.status === 401) {
        const isLoginAttempt =
            endpoint.startsWith('/auth/admin/login') ||
            endpoint.startsWith('/auth/customer/');

        if (!isLoginAttempt && auth.role === 'admin' && auth.adminToken) {
            localStorage.removeItem('token');
            sessionStorage.removeItem('caretto.auth.v1');
            sessionStorage.removeItem('caretto.user');
            window.dispatchEvent(new CustomEvent('caretto:session-expired'));
        } else if (!isLoginAttempt && auth.role === 'customer' && auth.customerToken) {
            localStorage.removeItem('caretto.customer.token');
            localStorage.removeItem('caretto.customer.user');
            window.dispatchEvent(new CustomEvent('caretto:customer-session-expired'));
        }
    }

    if (!response.ok) {
        throw new ApiError(data?.message || `Error ${response.status}`, {
            status: response.status,
            code: data?.code || 'UNKNOWN_ERROR',
            body: data,
        });
    }

    return data;
}

export const api = {
    // --- Health (cold start E6-05) ---
    // Sin token: es un endpoint público y no debe afectar sesiones.
    health: (options = {}) => request('/health', { tokenRole: 'public', ...options }),

    // --- Auth ---
    requestCode: (email) =>
        request('/auth/customer/request-code', { method: 'POST', body: { email } }),

    verifyCode: (email, code) =>
        request('/auth/customer/verify-code', { method: 'POST', body: { email, code } }),

    adminLogin: (email, password) =>
        request('/auth/admin/login', { method: 'POST', body: { email, password } }),

    me: () => request('/auth/me'),

    logout: () => request('/auth/logout', { method: 'POST' }),

    // --- Público ---
    getTodayMenu: () => request('/menu/today'),

    getSlots: (date) => request(`/pickup-slots${buildQuery({ date })}`),

    // --- Cliente ---
    createOrder: (order) => request('/orders', { method: 'POST', body: order }),

    getMyOrders: ({ page = 1, pageSize = 20 } = {}) =>
        request(`/orders/mine${buildQuery({ page, page_size: pageSize })}`),

    getOrder: (publicId) => request(`/orders/${encodeURIComponent(publicId)}`),

    // --- Admin ---
    adminGetOrders: ({ status, date, page = 1, pageSize = 20 } = {}) =>
        request(`/admin/orders${buildQuery({ status, date, page, page_size: pageSize })}`),

    adminUpdateOrderStatus: (publicId, status) =>
        request(`/admin/orders/${encodeURIComponent(publicId)}/status`, {
            method: 'PATCH',
            body: { status },
        }),

    adminGetMenu: (date) => request(`/admin/menu/${encodeURIComponent(date)}`),

    adminReplaceMenu: (date, menu) =>
        request(`/admin/menu/${encodeURIComponent(date)}`, { method: 'PUT', body: menu }),

    adminGetPickupSlots: (date) =>
        request(`/admin/pickup-slots${buildQuery({ date })}`),

    adminUpdatePickupSlot: (slotId, patch) =>
        request(`/admin/pickup-slots/${encodeURIComponent(slotId)}`, {
            method: 'PATCH',
            body: patch,
        }),
};
