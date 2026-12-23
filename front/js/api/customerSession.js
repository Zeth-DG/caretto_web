// js/api/customerSession.js
//
// Sesión del cliente (OTP). Usa claves propias (caretto.customer.*) para no
// pisar la sesión de admin que guardan api/session.js (caretto.auth.v1 /
// caretto.user): las dos pueden coexistir en el mismo navegador.

const EMAIL_KEY = 'caretto.customer.email';
const TOKEN_KEY = 'caretto.customer.token';
const USER_KEY = 'caretto.customer.user';

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

export function saveCustomer({ email, token = null, user = null } = {}) {
    if (email) localStorage.setItem(EMAIL_KEY, normalizeEmail(email));
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearCustomer() {
    localStorage.removeItem(EMAIL_KEY);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
}

// Olvida solo el token (p. ej. al cambiar de correo en el checkout).
export function clearCustomerToken() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
}

export function getCustomer() {
    const email = localStorage.getItem(EMAIL_KEY);
    if (!email) return null;

    const token = localStorage.getItem(TOKEN_KEY);
    let user = null;
    try {
        const raw = localStorage.getItem(USER_KEY);
        user = raw ? JSON.parse(raw) : null;
    } catch {
        user = null;
    }
    return { email, token, user };
}

export function customerEmail() {
    return localStorage.getItem(EMAIL_KEY) || '';
}

// true cuando el cliente completó el verify-code y hay token de sesión.
export function isCustomerVerified() {
    return !!localStorage.getItem(TOKEN_KEY);
}

// true solo si el correo indicado es el que completó la verificación OTP.
export function isVerifiedEmail(email) {
    const token = localStorage.getItem(TOKEN_KEY);
    const savedEmail = localStorage.getItem(EMAIL_KEY);
    return !!token && !!savedEmail && normalizeEmail(savedEmail) === normalizeEmail(email);
}
