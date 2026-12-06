// js/ui/components.js

// 1. Componente de Carga (Skeleton Loader o Spinner)
export function renderLoading() {
    // Un skeleton es mejor UX que un spinner
    return `
        <div class="skeleton-card">
            <div class="skeleton-img"></div>
            <div class="skeleton-text"></div>
            <div class="skeleton-text short"></div>
        </div>
    `;
}

// 2. Componente de Error
export function renderError(message, retryCallbackName) {
    return `
        <div class="error-state">
            <p>${message}</p>
            <button onclick="${retryCallbackName}">Reintentar</button>
        </div>
    `;
}

// 3. Componente Vacío (Empty State)
export function renderEmpty(message) {
    return `
        <div class="empty-state">
            <img src="assets/empty-box.svg" alt="Vacío" />
            <p>${message}</p>
        </div>
    `;
}