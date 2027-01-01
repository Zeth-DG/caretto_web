# Cuestionario para reunión con la clienta — Caretto

**Objetivo:** mostrar la página actual como punto de partida y alinear cómo seguir: galería estática, formulario de solicitudes, o sistema de pedidos completo.
**Fecha de la reunión:** __________  
**Asistentes:** __________  
**Quién responde:** __________  

> **Nota para quien entrevista:** no prometer funciones todavía. Este documento sirve para escuchar necesidades y decidir después. Si algo no está definido, anotarlo como pendiente.

---

## 0. Contexto de la página actual

Mostrar la página actual y explicar brevemente:

- Hoy la página permite ver el menú del día, armar un pedido, verificar el correo con un código, elegir una hora de recogida y recibir el pedido en un panel de administración.
- Es una demo funcional, pensada para validar la idea.
- Existe la opción de dejarla como **galería estática con formulario de solicitud**, sin cuentas, sin códigos y sin panel de administración.

Preguntar:

- ¿Qué te parece la página actual como punto de partida?
- ¿Qué te gustó más y qué te gustó menos?
- ¿Qué te confunde o te parece innecesario para tus clientes?
- ¿Qué esperas que haga una persona al entrar a la página?

---

## 1. Negocio y operación

- ¿Nombre oficial del negocio y descripción corta?
- ¿Qué venden exactamente? (productos fijos, temporada, encargos, eventos)
- ¿Dónde se recogen los pedidos? ¿Hay entrega a domicilio?
- ¿Cuáles son los días y horarios reales de atención?
- ¿Cierran algunos días o temporadas? ¿Cómo lo avisan normalmente?
- ¿Cuántos pedidos pueden atender por día o por horario?
- ¿Quién atiende los pedidos y quién revisa los mensajes?
- ¿Qué volumen de clientes esperan al día o a la semana?
- ¿Qué te gustaría lograr con la página? (vitrina, recibir solicitudes, pedidos completos, cotizaciones)
- ¿Tienen redes sociales o catálogo actual? Compartir enlaces.

---

## 2. Catálogo y actualización

- ¿Qué productos siempre están disponibles?
- ¿Hay especiales del día o de la semana? ¿Cada cuánto cambian?
- ¿Qué tan seguido cambian precios, fotos, descripciones o disponibilidad?
- ¿Quién actualizaría la página?
- ¿Desde qué dispositivo actualizaría? (celular, computadora)
- ¿Qué tan cómoda se siente actualizando un archivo o una hoja de cálculo?
- ¿Preferiría un panel de administración aunque requiera más mantenimiento?
- ¿Necesita marcar productos como "agotado" o "no disponible"?
- ¿Quiere mostrar precios siempre, o algunos solo bajo cotización?
- ¿Tiene fotos de los productos? ¿Quién las tomaría?
- ¿Quiere categorías o secciones? (ej. panadería, bebidas, especiales)
- ¿Quiere mostrar productos de temporada o solo los actuales?

**Pregunta clave:** si se actualiza una o dos veces por semana, ¿quién lo haría y de qué forma le resultaría más cómodo?

---

## 3. Pedidos y confirmación

- ¿Quieres que la página reciba pedidos o prefieres que solo muestre el catálogo y el cliente te contacte?
- Si se reciben pedidos, ¿por qué canal prefieres recibirlos?
  - [ ] Formulario en la página
  - [ ] WhatsApp
  - [ ] Correo electrónico
  - [ ] Otro: __________
- ¿Qué datos necesita siempre del cliente?
  - [ ] Nombre
  - [ ] Correo
  - [ ] Teléfono
  - [ ] Productos y cantidades
  - [ ] Fecha deseada de recogida
  - [ ] Horario deseado
  - [ ] Notas o comentarios
  - [ ] Otro: __________
- ¿Cómo confirmas un pedido actualmente?
- ¿Cuánto tardas normalmente en responder una solicitud?
- ¿El pedido se considera confirmado solo cuando tú respondes?
  - [ ] Sí, siempre confirmo manualmente
  - [ ] No, se puede dar por hecho al enviarlo
- Si un día cierras o no puedes atender, ¿qué debería pasar con las solicitudes pendientes?
- ¿Cómo prefieres avisar al cliente que su pedido está confirmado?
  - [ ] Respondiendo a su correo
  - [ ] WhatsApp
  - [ ] Llamada
  - [ ] Otro: __________
- ¿Cómo se paga? (efectivo, transferencia, link de pago)
- ¿Hay pedido mínimo, anticipo o política de cancelación?
- ¿Recibes encargos personalizados o para eventos?
- ¿Necesitas que el cliente pueda consultar el estado de su pedido en la página?
- ¿Quieres limitar el número de pedidos por día u horario?

---

## 4. Correo, Formspree y códigos de verificación

> **Explicación para la clienta:** en la versión estática no es necesario que el cliente cree una cuenta ni que reciba un código por correo. Solo se necesita un correo donde te lleguen las solicitudes y llenar el formulario. El código actual servía para verificar identidad en pedidos reales; si se trabaja solo como galería con solicitudes, se puede quitar.

### Correo

- ¿Qué correo usas para atender pedidos?
- ¿Ese correo lo administras tú o alguien más?
- ¿Quieres mostrar un correo público en la página? ¿Cuál?
- ¿Tienes dominio propio o usas correo gratuito?
- ¿Quién tendría acceso a ese correo?

### Formspree / formulario

- ¿Te parece bien usar un servicio como Formspree para que las solicitudes lleguen a tu correo?
- ¿O prefieres que el botón abra WhatsApp directamente?
- ¿Cuántas solicitudes esperas al mes? (para revisar el plan gratuito)
- ¿Quién creará la cuenta de Formspree y compartirá el identificador del formulario?
- ¿Quieres que el formulario también sirva para cotizaciones de eventos?

### Códigos por correo (OTP)

- ¿Te aporta seguridad que el cliente verifique su correo con un código?
- ¿Prefieres que el cliente solo deje sus datos y tú confirmes manualmente?
- ¿Necesitas que los clientes tengan cuenta o consulten su historial?
- Si se conservara el sistema de pedidos reales, ¿estás dispuesta a usar un correo con dominio propio para enviar notificaciones?
- ¿Quieres recibir notificaciones automáticas o te basta con revisar el correo/WhatsApp?

**Para el equipo:** modo estático necesita correo para recibir solicitudes + ID de Formspree (o alternativa). No necesita OTP, Resend ni base de datos. Modo dinámico sí requiere Resend/dominio verificado, host de backend y base de datos.

---

## 5. Días de recogida y cierres

- ¿Cuál es el horario de recogida? (ej. 12:00 a 20:00)
- ¿Quieres que se muestre como una sola ventana ("pasa de 12:00 a 20:00") o que el cliente elija una hora específica?
- ¿Se puede pedir para hoy mismo? ¿Con cuánta anticipación?
- ¿Se puede pedir para otro día? ¿Hasta cuántos días adelante?
- ¿Quieres poder cerrar días fácilmente cuando no abras?
- ¿Qué debería mostrar la página cuando está cerrada?
  - [ ] Solo galería sin botón de pedido
  - [ ] Aviso de "pedidos cerrados"
  - [ ] Próximo día disponible
- ¿Necesitas bloquear días festivos o vacaciones?

---

## 6. Contenido y marca

- ¿Tienen logo y colores de marca?
- ¿Qué fotos quieren usar? ¿Tienen permiso para publicarlas?
- ¿Qué texto quieren en la portada?
- ¿Quieren mostrar historia del negocio, ubicación, mapa o preguntas frecuentes?
- ¿Quieren mostrar redes sociales y WhatsApp?
- ¿Quieren aviso de privacidad o términos de uso?
- ¿Quién revisará y aprobará los textos finales?
- ¿Quieren usar un dominio propio? ¿Cuál?
- ¿Quién será el responsable de mantener la página actualizada?

---

## 7. Cuentas y accesos

- ¿Quién es dueño del dominio?
- ¿Quién administra Cloudflare, correo, Formspree y redes?
- ¿La página debe quedar a nombre de la clienta o del equipo?
- ¿Quién tendrá acceso para actualizar contenido en el futuro?
- ¿Hay presupuesto para servicios de pago?

---

## 8. Opciones para decidir

| Opción | Qué incluye | Ventajas | Puntos a considerar |
|---|---|---|---|
| **A. Galería estática + formulario** | Catálogo visual y formulario de solicitud por Formspree | Sin cold start, sin códigos, sin base de datos, rápida y sencilla | Se actualiza por archivo/repo; confirmación manual por correo; requiere ID de Formspree |
| **B. Galería estática + WhatsApp/correo** | Catálogo visual y botón de WhatsApp o correo | La más simple; sin dependencia de Formspree | El pedido se arma en el chat; menos estructurado |
| **C. Página actual dinámica** | Menú, franjas, OTP, panel admin, pedidos | Más automatización y control | Más administración diaria, cold start, requiere dominio/Resend y mantenimiento |
| **D. Híbrido** | Galería pública + panel admin para catálogo/especiales | Público rápido y actualización controlada | Requiere backend/base de datos y más trabajo |

**¿Cuál se acerca más a lo que quieres para la primera versión?**
- [ ] A
- [ ] B
- [ ] C
- [ ] D
- [ ] Todavía no lo sé

**¿Qué es más importante para ti?**
- [ ] Que la página cargue rápido y se vea bonita
- [ ] Que sea fácil de actualizar
- [ ] Que reciba pedidos reales
- [ ] Que se vea profesional
- [ ] Otra: __________

---

## 9. Próximos pasos y acuerdos

- Decisiones tomadas en la reunión:
- Información que falta:
- Responsable de cada pendiente:
- Fecha de la próxima reunión:
- ¿Autoriza publicar la página con el contenido actual mientras se decide?:
- Observaciones finales:

---

## Checklist de lo mínimo necesario para avanzar

- [ ] Correo para recibir solicitudes
- [ ] Definir si se usa Formspree o WhatsApp/correo
- [ ] ID de Formspree (si aplica)
- [ ] Catálogo de productos con precios y fotos
- [ ] Días y horarios de atención
- [ ] Cómo se confirman los pedidos
- [ ] Quién actualizará la página y con qué frecuencia
- [ ] Definir si se conserva el sistema de pedidos actual o se pasa a galería estática
