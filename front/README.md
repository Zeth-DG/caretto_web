# Caretto · wireframe

Maqueta de baja fidelidad en una sola página para la tienda Caretto.

## Cómo abrirla

Abre `index.html` con doble clic. Bootstrap está incluido en `vendor/`, así que no hace falta conexión.

## Pantallas

| Ruta | Pantalla |
| --- | --- |
| `#inicio` | Inicio: hero full-bleed de temporada, menú del día, accesos a pedido y sección “Acerca de nosotros” |
| `#pedido` | Pedido normal: productos fijos y del día, carrito y hora de recogida |
| `#personalizado` | Pedido personalizado: asistente de 4 pasos, mínimo 8 días |
| `#confirmacion` | Resumen del pedido o solicitud y siguiente paso |
| `#login` | Acceso simulado al panel interno |
| `#panel` | Panel de la responsable (requiere pasar por el login) |

El acceso al panel está en el pie: **Acceso tienda**. En la maqueta vale cualquier usuario y contraseña.

## Qué es funcional

- Carrito con cantidades, total y persistencia en `localStorage`.
- Home con hero full-bleed “Sabores de diciembre”: foto a todo el ancho y tipografía/altura fluidas según la pantalla.
- Sección “Acerca de nosotros” con el enfoque de obrador familiar y acceso a encargos.
- Horas de recogida de 12:00 a 19:30 (tienda abierta hasta las 20:00).
- Envío como excepción, solo con franjas de 14:00–16:00 y 18:00–20:00.
- Asistente de encargo con tipo de producto, detalles dinámicos y validación de 8 días.
- Confirmación con resumen y mensaje de siguiente paso.
- Panel con pedidos del día agrupados por hora, cambio de estado, activación de productos y bloqueo de franjas.
- Los cambios del panel se reflejan en la tienda (productos agotados y horas bloqueadas).

## Datos de la maqueta

- Precios a `$0.00 MXN` y textos de relleno: es un wireframe, no un catálogo real.
- Los pedidos de ejemplo se generan una vez al día. Los pedidos nuevos se añaden al panel.
- Para reiniciar la maqueta, borra las claves `caretto.*` de `localStorage` o abre una ventana privada.

## Estructura

```text
index.html
css/styles.css
js/app.js
vendor/bootstrap/
```
