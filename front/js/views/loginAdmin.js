import { api, ApiError } from '../api/client.js';
import { saveSession, clearSession } from '../api/session.js';

const form  = document.getElementById('loginForm');
const email = document.getElementById('loginUser');
const pass  = document.getElementById('loginPass');
const error = document.getElementById('loginError');
const btn   = document.getElementById('loginBtn');

const MESSAGES = {
    VALIDATION_ERROR:    'Revisa el correo y la contraseña.',
    INVALID_CREDENTIALS: 'Correo o contraseña incorrectos.',
    RATE_LIMITED:        'Demasiados intentos. Espera un minuto e inténtalo de nuevo.',
    FORBIDDEN:           'Esta cuenta no tiene acceso al panel.',
};

function showError(msg) {
    error.textContent = msg;
    error.classList.remove('d-none');
    error.classList.add('d-block');
    error.setAttribute('role', 'alert');
}

function hideError() {
    error.classList.add('d-none');
    error.classList.remove('d-block');
}

function setLoading(on) {
    btn.disabled = on;
    btn.textContent = on ? 'Entrando…' : 'Entrar';
    email.disabled = pass.disabled = on;
    form.setAttribute('aria-busy', String(on));
}

function messageFor(err) {
    if (!(err instanceof ApiError)) return 'No pudimos conectar con el servidor. Revisa tu conexión.';
    if (err.status === 0) return 'No pudimos conectar con el servidor. Revisa tu conexión.';
    if (err.status >= 500) return 'El servidor falló. Inténtalo de nuevo en un momento.';
    return MESSAGES[err.code] || 'No se pudo iniciar sesión.';
}

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideError();

    const mail = email.value.trim();
    const password = pass.value;

    if (!mail || !password) {
        showError('Escribe tu correo y contraseña.');
        email.classList.toggle('is-invalid', !mail);
        pass.classList.toggle('is-invalid', !password);
        return;
    }

    setLoading(true);
    try {
        const res = await api.adminLogin(mail, password);
        if (res?.user?.role !== 'ADMIN') {
            throw new ApiError('Rol insuficiente', { status: 403, code: 'FORBIDDEN' });
        }
        saveSession(res);
        form.reset();
        location.hash = '#panel';
    } catch (err) {
        showError(messageFor(err));
    } finally {
        setLoading(false);
    }
});

// Sesión expirada en cualquier llamada
window.addEventListener('caretto:session-expired', () => {
    clearSession();
    showError('Tu sesión expiró. Inicia sesión de nuevo.');
    if (location.hash !== '#login') location.hash = '#login';
});

// Validar la sesión al abrir el panel y cada vez que se navega a él
async function verifySession() {
    if (location.hash !== '#panel') return;
    try {
        await api.me();
    } catch {
        // el 401 ya dispara caretto:session-expired
    }
}

window.addEventListener('hashchange', verifySession);
verifySession();

window.CarettoAuth = {
    logout: async () => {
        try { await api.logout(); } catch { /* el token pudo expirar */ }
        finally {
            clearSession();
            location.hash = '#login';
        }
    },
};