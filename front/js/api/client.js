// js/api/client.js
const API_URL = '/api/v1';

/**
 * Error de API con los datos que expone el contrato:
 * - status: código HTTP (400, 401, 403, 404, 429, 500...)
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

async function request(endpoint, { body, headers: extraHeaders, ...options } = {}) {
    const token = localStorage.getItem('token');

    const headers = {
        Accept: 'application/json',
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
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
    // Se excluye el login: ahí un 401 significa "credenciales incorrectas",
    // no una sesión expirada.
    if (response.status === 401 && !endpoint.startsWith('/auth/admin/login')) {
        localStorage.removeItem('token');
        sessionStorage.removeItem('caretto.auth.v1');
        sessionStorage.removeItem('caretto.user');
        window.dispatchEvent(new CustomEvent('caretto:session-expired'));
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
    // --- Health ---
    health: () => request('/health'),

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
