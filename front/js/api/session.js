const AUTH_FLAG = 'caretto.auth.v1';   // lo lee app.js para el guard de rutas
const USER_KEY  = 'caretto.user';

export function saveSession({ token, user }) {
    localStorage.setItem('token', token);          // client.js ya lo lee de aquí
    sessionStorage.setItem(AUTH_FLAG, '1');
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
    localStorage.removeItem('token');
    sessionStorage.removeItem(AUTH_FLAG);
    sessionStorage.removeItem(USER_KEY);
}

export function getSession() {
    const token = localStorage.getItem('token');
    const user = JSON.parse(sessionStorage.getItem(USER_KEY) || 'null');
    return token ? { token, user } : null;
}

export function isAuthenticated() {
    return sessionStorage.getItem(AUTH_FLAG) === '1' && !!localStorage.getItem('token');
}