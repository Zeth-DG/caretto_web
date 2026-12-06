// js/ui/states.js
export const UIState = {
    IDLE: 'IDLE',         // Estado inicial (aún no se hace nada)
    LOADING: 'LOADING',   // Cargando datos
    SUCCESS: 'SUCCESS',   // Datos cargados correctamente
    EMPTY: 'EMPTY',       // La API respondió OK, pero no hay datos
    ERROR: 'ERROR'        // Hubo un fallo en la red o en el servidor
};