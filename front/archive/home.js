// ══════════════════════════════════════════════════════════════════════
// ARCHIVADO — NO SE CARGA
// ══════════════════════════════════════════════════════════════════════
// Por qué está aquí:
//   * index.html solo carga js/app.js y js/views/loginAdmin.js; nadie
//     importa este archivo.
//   * Definía window.reintentarMenu, que CHOCABA con el que define app.js
//     (línea ~290). Si algún día se cargara a la vez, uno pisaría al otro.
//   * La carga real del menú vive en loadMenu() de js/app.js, con los
//     estados IDLE/LOADING/SUCCESS/EMPTY/ERROR.
//
// Se conserva como referencia de cómo se usaban UIState + renderLoading/
// renderError/renderEmpty. Si se decide reutilizarlo, hay que renombrar
// window.reintentarMenu y cablearlo en index.html.
// ══════════════════════════════════════════════════════════════════════
// js/views/home.js
import { api } from '../api/client.js';
import { UIState } from '../ui/states.js';
import { renderLoading, renderError, renderEmpty } from '../ui/components.js';

const container = document.getElementById('menu-container');
let currentState = UIState.IDLE;
let menuData = [];

const formatMoney = (amount) =>
    new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(amount || 0));

// Función principal
export async function cargarMenu() {
    // 1. PASAMOS A ESTADO LOADING
    currentState = UIState.LOADING;
    renderUI(); 

    try {
        // 2. HACEMOS LA PETICIÓN (el menú público solo expone el día de hoy)
        const data = await api.getTodayMenu();
        menuData = data.items;

        // 3. EVALUAMOS SI ESTÁ VACÍO O ES ÉXITO
        if (menuData.length === 0) {
            currentState = UIState.EMPTY;
        } else {
            currentState = UIState.SUCCESS;
        }
    } catch (error) {
        // 4. MANEJAMOS EL ERROR
        // 404 MENU_NOT_FOUND no es un fallo: es "hoy no hay menú publicado",
        // el mismo caso que el contrato documenta en GET /menu/today.
        if (error?.code === 'MENU_NOT_FOUND' || error?.status === 404) {
            currentState = UIState.EMPTY;
        } else {
            currentState = UIState.ERROR;
        }
        console.error(error); // Para debugear
        // Aquí podrías guardar el error.message para mostrarlo
    } finally {
        // 5. RENDERIZAMOS EL ESTADO FINAL
        renderUI();
    }
}

// Función que decide qué pintar en el HTML
function renderUI() {
    switch (currentState) {
        case UIState.LOADING:
            container.innerHTML = renderLoading();
            break;
            
        case UIState.ERROR:
            // Nota: 'cargarMenu' debe ser global para el botón de reintentar
            container.innerHTML = renderError("No pudimos cargar el menú.", "window.reintentarMenu()");
            break;
            
        case UIState.EMPTY:
            container.innerHTML = renderEmpty("Hoy no hay postres publicados. Inténtalo más tarde.");
            break;
            
        case UIState.SUCCESS:
            // Renderizar las tarjetas de los pasteles
            container.innerHTML = menuData.map(pastel => `
                <div class="card">
                    <img src="${pastel.image_url}">
                    <h3>${pastel.name}</h3>
                    <p>${formatMoney(pastel.price)}</p>
                </div>
            `).join('');
            break;
    }
}

// Exponer función global para el botón de reintentar (si usas Vanilla JS)
window.reintentarMenu = () => cargarMenu();