/* =========================================================
   Caretto · tienda en línea
   SPA de una página con rutas por hash y estado en localStorage.
   ========================================================= */
import { api, ApiError } from './api/client.js';
import { saveCustomer, customerEmail } from './api/customerSession.js';
import { renderLoading, renderError, renderEmpty } from './ui/components.js';

(function () {
  'use strict';

  /* ===================== Configuración ===================== */

  const CONFIG = {
    open: '12:00',
    close: '20:00',
    minCustomDays: 8,
    deliveryWindows: [
      { id: 'w14', label: '14:00 – 16:00', start: '14:00' },
      { id: 'w18', label: '18:00 – 20:00', start: '18:00' }
    ]
  };

  // Mismos productos y precios que el seed V4 y que el mock de la API.
  const PRODUCTS = [
    { id: 'p1', group: 'fijo', name: 'Croissant de chocolate', desc: 'Croissant de mantequilla relleno de chocolate.', price: 35 },
    { id: 'p2', group: 'fijo', name: 'Nido de manzana con queso', desc: 'Nido de hojaldre con manzana y queso crema.', price: 48 },
    { id: 'p3', group: 'dia', name: 'Tarta de frambuesa', desc: 'Tarta de frambuesa con crema pastelera.', price: 55 },
    { id: 'p4', group: 'dia', name: 'Tarta de uva', desc: 'Tarta de uva fresca sobre crema.', price: 55 }
  ];

  // Solo lo usa el wizard de pedido personalizado (ARCHIVADO, ver más abajo).
  const CUSTOM_TYPES = {
    pastel: {
      label: 'Pastel',
      fields: [
        { id: 'porciones', label: 'Porciones', type: 'select', required: true, options: ['10 porciones', '20 porciones', '30 porciones', '50 porciones'] },
        { id: 'sabor', label: 'Sabor principal', type: 'select', required: true, options: ['Vainilla', 'Chocolate', 'Fresa', 'Limón', 'Otro'] },
        { id: 'relleno', label: 'Relleno', type: 'text', placeholder: 'Ej. ganache, nata, fruta' },
        { id: 'texto', label: 'Texto en el pastel', type: 'text', placeholder: 'Opcional' },
        { id: 'decoracion', label: 'Decoración / referencia', type: 'textarea', rows: 2, placeholder: 'Describe el estilo o añade una referencia', full: true }
      ]
    },
    muffins: {
      label: 'Muffins',
      fields: [
        { id: 'cantidad', label: 'Cantidad', type: 'select', required: true, options: ['6 unidades', '12 unidades', '24 unidades'] },
        { id: 'sabores', label: 'Sabores', type: 'text', required: true, placeholder: 'Ej. chocolate, arándanos' },
        { id: 'topping', label: 'Topping / acabado', type: 'text', placeholder: 'Opcional' },
        { id: 'presentacion', label: 'Presentación', type: 'select', options: ['Caja individual', 'Bandeja', 'Otro'] }
      ]
    },
    galletas: {
      label: 'Galletas',
      fields: [
        { id: 'cantidad', label: 'Cantidad', type: 'select', required: true, options: ['12 unidades', '24 unidades', '50 unidades'] },
        { id: 'sabores', label: 'Sabores', type: 'text', required: true, placeholder: 'Ej. chocolate, avena' },
        { id: 'empaque', label: 'Empaque', type: 'select', options: ['Bolsa', 'Caja', 'Personalizado'] },
        { id: 'mensaje', label: 'Mensaje o etiqueta', type: 'text', placeholder: 'Opcional' }
      ]
    },
    otro: {
      label: 'Otro',
      fields: [
        { id: 'descripcion', label: 'Describe lo que necesitas', type: 'textarea', rows: 3, required: true, full: true }
      ]
    }
  };

  const STATUS_LABELS = { pendiente: 'Pendiente', listo: 'Listo', entregado: 'Entregado' };
  const STEP_LABELS = ['Qué necesitas', 'Detalles', 'Entrega y contacto', 'Revisión'];

  const LS = {
    cart: 'caretto.cart.v1',
    availability: 'caretto.availability.v1',
    blocked: 'caretto.blocked.v1',
    orders: 'caretto.orders.v1',
    auth: 'caretto.auth.v1'
  };

  /* ===================== Utilidades ===================== */

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  const pad = (n) => String(n).padStart(2, '0');

  const toISODate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // "Hoy" siempre en horario de CDMX, igual que el backend (AppConfig.clock)
  // y que el mock: si el navegador está en otra zona, la fecha que se pide a
  // la API sigue siendo la correcta.
  const todayISO = () => new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());

  // '14:00:00' → '14:00' (la API devuelve LocalTime completo)
  const shortTime = (t) => (typeof t === 'string' && t.length >= 5 ? t.slice(0, 5) : String(t || ''));

  const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  const validOrderName = (v) => {
    const clean = (v || '').trim().replace(/\s+/g, ' ');
    if (clean.length < 3) return false;
    return /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ' -]+$/.test(clean);
  };

  function addDaysISO(iso, days) {
    const d = new Date(iso + 'T00:00:00');
    d.setDate(d.getDate() + days);
    return toISODate(d);
  }

  function formatLongDate(iso) {
    if (!iso) return '';
    return new Date(iso + 'T00:00:00').toLocaleDateString('es-ES', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });
  }

  function formatShortDate(iso) {
    if (!iso) return '';
    return new Date(iso + 'T00:00:00').toLocaleDateString('es-ES', {
      weekday: 'short', day: 'numeric', month: 'short'
    });
  }

  function formatMoney(n) {
    const value = Number(n || 0).toLocaleString('es-MX', {
      minimumFractionDigits: 2, maximumFractionDigits: 2
    });
    return '$' + value + ' MXN';
  }

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* modo privado */ }
  }

  function showFeedback(el) {
    if (!el) return;
    el.classList.remove('d-none');
    el.classList.add('d-block');
  }
  
  function setFieldInvalid(el, invalid) {
    if (!el) return;
    el.classList.toggle('is-invalid', invalid);
    el.setAttribute('aria-invalid', String(invalid));
  }

  function hideFeedback(el) {
    if (!el) return;
    el.classList.add('d-none');
    el.classList.remove('d-block');
  }

  function makeSlots() {
    const [oh, om] = CONFIG.open.split(':').map(Number);
    const [ch, cm] = CONFIG.close.split(':').map(Number);
    const out = [];
    for (let t = oh * 60 + om; t < ch * 60 + cm; t += 30) {
      out.push(`${pad(Math.floor(t / 60))}:${pad(t % 60)}`);
    }
    return out;
  }

  const SLOTS = makeSlots();

  /* ===================== Estado ===================== */

  function sanitizeCart(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    Object.keys(raw).forEach((id) => {
      const qty = Number(raw[id]);
      if (PRODUCTS.some((p) => p.id === id) && Number.isFinite(qty) && qty > 0) {
        out[id] = Math.floor(qty);
      }
    });
    return out;
  }

  const savedBlocked = loadJSON(LS.blocked, []);
  const state = {
    cart: sanitizeCart(loadJSON(LS.cart, {})),
    availability: loadJSON(LS.availability, {}) || {},
    blocked: new Set(Array.isArray(savedBlocked) ? savedBlocked.filter((s) => SLOTS.includes(s)) : []),
    confirmation: null,
    custom: { step: 1, sub: 1, type: '', detailDone: false, details: {} },
    // Datos públicos de la API (D3-L1)
    menu: null,            // { menu_day_id, date, items[] } de GET /menu/today
    menuState: 'IDLE',     // IDLE | LOADING | SUCCESS | EMPTY | ERROR
    slots: [],             // [{ slot_id, time, is_available, spots_left }]
    slotsState: 'IDLE',    // IDLE | LOADING | SUCCESS | EMPTY | ERROR
    otpAvailable: true,    // false cuando el backend aún no implementa OTP
    sending: false         // evita doble envío de POST /orders
  };

  const getProduct = (id) => PRODUCTS.find((p) => p.id === id);
  const isActive = (id) => state.availability[id] !== false;

  // Fusión del catálogo local con el menú real de la API (emparejado por
  // nombre): de la API salen product_id, price y stock_available; del
  // catálogo local, el grupo (fijo/del día) y la descripción de respaldo.
  const apiItemFor = (p) => (state.menu && p
    ? state.menu.items.find((i) => i.name === p.name) || null
    : null);
  const priceOf = (p) => {
    const item = apiItemFor(p);
    return item ? Number(item.price) : Number((p && p.price) || 0);
  };
  // null = el menú de la API aún no cargó (no se puede límitar nada aún)
  const stockOf = (p) => {
    const item = apiItemFor(p);
    return item ? Number(item.stock_available || 0) : null;
  };

  const cartEntries = () => Object.keys(state.cart)
    .map((id) => ({ product: getProduct(id), qty: state.cart[id] }))
    .filter((e) => e.product && e.qty > 0);
  const cartCount = () => cartEntries().reduce((n, e) => n + e.qty, 0);
  const cartTotal = () => cartEntries().reduce((n, e) => n + e.qty * priceOf(e.product), 0);

  function persistCart() { saveJSON(LS.cart, state.cart); }

  function changeQty(id, delta) {
    const product = getProduct(id);
    if (!product) return;
    if (delta > 0 && !isActive(id)) return;
    const next = Math.max(0, (state.cart[id] || 0) + delta);
    // Si el menú de la API ya cargó, no deja pasar de stock_available:
    // el backend rechazaría el pedido con INSUFFICIENT_STOCK.
    const stock = stockOf(product);
    if (delta > 0 && stock !== null && next > stock) return;
    if (next === 0) delete state.cart[id];
    else state.cart[id] = next;
    persistCart();
    renderProducts();
    renderCart();
  }

  /* ===================== Datos públicos (API) ===================== */

  async function loadMenu() {
    if (state.menuState === 'LOADING') return;
    state.menuState = 'LOADING';
    renderHomeMenu();
    try {
      const data = await api.getTodayMenu();

      // El contrato obliga a que un 200 traiga [menu_day_id, date, items].
      // Si llega otra cosa —p. ej. un servidor estático que responde HTML
      // con 200— no hay menú que mostrar, pero tampoco es un 404
      // MENU_NOT_FOUND: se reporta como error reintentable.
      if (!data || typeof data !== 'object' || !Array.isArray(data.items)) {
        throw new ApiError('Respuesta inesperada del servidor', {
          status: 0,
          code: 'INVALID_RESPONSE',
          body: data,
        });
      }

      const items = data.items;
      state.menu = {
        menuDayId: data.menu_day_id,
        date: data.date || todayISO(),
        items,
      };
      state.menuState = items.length ? 'SUCCESS' : 'EMPTY';
    } catch (err) {
      state.menu = null;
      // Solo el 404 explícito del contrato (MENU_NOT_FOUND) significa
      // "hoy no hay menú publicado": ese es el estado vacío. Cualquier
      // otro 404 —p. ej. el de un servidor estático que no monta
      // /api/v1— es un fallo de conexión y se muestra como error con
      // botón de reintento, no como "no hay menú".
      const sinMenu = err instanceof ApiError
        && err.status === 404
        && err.code === 'MENU_NOT_FOUND';
      state.menuState = sinMenu ? 'EMPTY' : 'ERROR';
    }
    renderHomeMenu();
  }

  async function loadSlots() {
    if (state.slotsState === 'LOADING') return;
    state.slotsState = 'LOADING';
    refreshPickupOptions();
    try {
      const data = await api.getSlots(todayISO());
      state.slots = Array.isArray(data) ? data : [];
      state.slotsState = state.slots.length ? 'SUCCESS' : 'EMPTY';
    } catch (err) {
      state.slots = [];
      state.slotsState = 'ERROR';
    }
    refreshPickupOptions();
  }

  // Tras un fallo de pedido (SLOT_FULL, INSUFFICIENT_STOCK...) el estado del
  // servidor cambió: se recargan menú y franjas para reflejarlo.
  function reloadPublicData() {
    state.menuState = 'IDLE';
    state.slotsState = 'IDLE';
    loadMenu();
    loadSlots();
  }

  window.reintentarMenu = () => { state.menuState = 'IDLE'; loadMenu(); };
  window.reintentarSlots = () => { state.slotsState = 'IDLE'; loadSlots(); };

  /* ===================== Inicio ===================== */

  function renderHomeMenu() {
    const host = $('#homeMenu');
    if (!host) return;

    const date = $('#homeDate');
    if (date) date.textContent = formatShortDate((state.menu && state.menu.date) || todayISO());

    if (state.menuState === 'IDLE' || state.menuState === 'LOADING') {
      host.innerHTML = Array.from({ length: 4 }, () =>
        `<div class="col-6 col-lg-3">${renderLoading()}</div>`).join('');
      return;
    }

    if (state.menuState === 'ERROR') {
      host.innerHTML = `<div class="col-12">${renderError('No pudimos cargar el menú de hoy.', 'window.reintentarMenu()')}</div>`;
      return;
    }

    if (state.menuState === 'EMPTY') {
      host.innerHTML = `<div class="col-12">${renderEmpty('Hoy no hay menú publicado. Vuelve pronto.')}</div>`;
      return;
    }

    host.innerHTML = state.menu.items.map((item) => {
      const local = PRODUCTS.find((p) => p.name === item.name);
      const stock = Number(item.stock_available || 0);
      const active = stock > 0 && (!local || isActive(local.id));
      const desc = item.description || (local && local.desc) || '';
      return `
        <div class="col-6 col-lg-3">
          <div class="panel h-100${active ? '' : ' opacity-75'}">
            <div class="media home-thumb"></div>
            <div class="panel-body d-flex flex-column">
              <h3 class="h6 mb-1">${esc(item.name)}</h3>
              <p class="small text-muted mb-2">${esc(desc)}</p>
              <div class="mt-auto d-flex justify-content-between align-items-center gap-2">
                <span class="price">${formatMoney(Number(item.price))}</span>
                ${active
                  ? '<a href="#pedido" class="btn btn-caretto-outline btn-sm">Pedir</a>'
                  : `<span class="pill">${stock <= 0 ? 'Agotado' : 'No disponible'}</span>`}
              </div>
            </div>
          </div>
        </div>`;
    }).join('');
  }

  /* ===================== Productos ===================== */

  function productCard(p) {
    const stock = stockOf(p);
    const agotado = stock !== null && stock <= 0;
    const active = isActive(p.id) && !agotado;
    const qty = state.cart[p.id] || 0;
    let control;

    if (!active) {
      control = `<span class="pill">${agotado ? 'Agotado' : 'No disponible'}</span>`;
    } else if (qty > 0) {
      control = `
        <div class="qty" role="group" aria-label="Cantidad de ${esc(p.name)}">
          <button type="button" class="qty-btn" data-dec="${p.id}" aria-label="Quitar uno">−</button>
          <span class="qty-num">${qty}</span>
          <button type="button" class="qty-btn" data-inc="${p.id}" aria-label="Añadir uno">+</button>
        </div>`;
    } else {
      control = `<button type="button" class="btn btn-caretto-outline btn-sm" data-inc="${p.id}">+ Añadir</button>`;
    }

    return `
      <div class="col-sm-6 col-xl-4">
        <article class="product-card panel h-100${active ? '' : ' is-off'}">
          <div class="media"></div>
          <div class="panel-body d-flex flex-column">
            <h3 class="h6 mb-1">${esc(p.name)}</h3>
            <p class="small text-muted mb-3">${esc(p.desc)}</p>
            <div class="mt-auto d-flex justify-content-between align-items-center gap-2">
              <span class="price">${formatMoney(priceOf(p))}</span>
              ${control}
            </div>
          </div>
        </article>
      </div>`;
  }

  function renderProducts() {
    const fixed = $('#productGridFixed');
    const day = $('#productGridDay');
    if (fixed) fixed.innerHTML = PRODUCTS.filter((p) => p.group === 'fijo').map(productCard).join('');
    if (day) day.innerHTML = PRODUCTS.filter((p) => p.group === 'dia').map(productCard).join('');
  }

  /* ===================== Carrito ===================== */

  function renderCart() {
    const entries = cartEntries();
    const count = cartCount();
    const total = cartTotal();

    $$('[data-cart-count]').forEach((el) => { el.textContent = count; });

    const totalEl = $('#cartTotal');
    if (totalEl) totalEl.textContent = formatMoney(total);
    const barTotal = $('#cartBarTotal');
    if (barTotal) barTotal.textContent = formatMoney(total);

    const empty = $('#cartEmpty');
    if (empty) empty.hidden = entries.length > 0;

    const items = $('#cartItems');
    if (items) {
      items.innerHTML = entries.map(({ product, qty }) => `
        <div class="cart-item">
          <div class="cart-item-main">
            <span class="cart-item-name">${esc(product.name)}</span>
            <span class="cart-item-price">${formatMoney(priceOf(product))} / ud.</span>
          </div>
          <div class="cart-item-side">
            <div class="qty qty-sm" role="group" aria-label="Cantidad de ${esc(product.name)}">
              <button type="button" class="qty-btn" data-dec="${product.id}" aria-label="Quitar uno">−</button>
              <span class="qty-num">${qty}</span>
              <button type="button" class="qty-btn" data-inc="${product.id}" aria-label="Añadir uno">+</button>
            </div>
            <button type="button" class="link-btn" data-remove="${product.id}" aria-label="Quitar ${esc(product.name)} del carrito">Quitar</button>
          </div>
        </div>`).join('');
    }

    const checkout = $('#checkoutBtn');
    if (checkout) checkout.disabled = entries.length === 0 || state.sending;
  }

  /* ===================== Horas ===================== */

  function refreshPickupOptions() {
    const sel = $('#pickupTime');
    if (!sel) return;
    const help = $('#pickupHelp');

    if (state.slotsState === 'IDLE' || state.slotsState === 'LOADING') {
      sel.innerHTML = '<option value="">Cargando horarios…</option>';
      if (help) help.textContent = 'Cargando los horarios de recogida…';
      return;
    }

    if (state.slotsState === 'ERROR') {
      sel.innerHTML = '<option value="">Horarios no disponibles</option>';
      if (help) help.innerHTML = 'No pudimos cargar los horarios. <a href="#" id="retrySlots">Reintentar</a>';
      return;
    }

    if (!state.slots.length) {
      sel.innerHTML = '<option value="">Sin horarios disponibles</option>';
      if (help) help.textContent = 'No hay horarios de recogida disponibles hoy.';
      return;
    }

    const current = sel.value;
    // El value de cada opción es el slot_id real (lo que viaja en el payload).
    // state.blocked es el bloqueo local del panel de tienda; la API ya omite
    // los bloqueados de verdad y trae los llenos con is_available:false.
    sel.innerHTML = '<option value="">Elige una hora</option>' + state.slots.map((s) => {
      const hm = shortTime(s.time);
      const blocked = state.blocked.has(hm);
      const full = !s.is_available || Number(s.spots_left) <= 0;
      const disabled = blocked || full;
      const suffix = blocked ? ' · bloqueado' : full ? ' · sin cupo' : '';
      return `<option value="${s.slot_id}"${disabled ? ' disabled' : ''}>${hm}${suffix}</option>`;
    }).join('');

    if (current && Array.from(sel.options).some((o) => o.value === current && !o.disabled)) {
      sel.value = current;
    }

    if (help) help.textContent = 'Horario de tienda: 12:00 – 20:00.';
  }

  function refreshCustomTimeOptions() {
    const sel = $('#cTime');
    if (!sel) return;
    const current = sel.value;
    sel.innerHTML = '<option value="">Elige una hora</option>' + SLOTS.map((s) => {
      const blocked = state.blocked.has(s);
      return `<option value="${s}"${blocked ? ' disabled' : ''}>${s}${blocked ? ' · bloqueado' : ''}</option>`;
    }).join('');
    if (current && !state.blocked.has(current)) sel.value = current;
  }

  function fillWindowSelect(sel) {
    if (!sel) return;
    const current = sel.value;
    sel.innerHTML = '<option value="">Elige una franja</option>' + CONFIG.deliveryWindows
      .map((w) => `<option value="${w.id}">${w.label}</option>`).join('');
    if (current) sel.value = current;
  }

  /* ===================== Pedido normal ===================== */

  // Mensajes amables por el código estable del contrato (docs/api-design.md §4.1).
  const ORDER_ERRORS = {
    SLOT_FULL: 'Ese horario ya no tiene cupo disponible. Elige otro.',
    SLOT_NOT_FOUND: 'Ese horario ya no existe. Elige otro.',
    INSUFFICIENT_STOCK: 'No queda suficiente stock de uno de tus productos. Reduce cantidades.',
    PRODUCT_NOT_FOUND: 'Algún producto ya no está en el menú de hoy.',
    DUPLICATE_PRODUCT: 'Revisa tu carrito: hay productos repetidos.',
    INVALID_DATE: 'La fecha de recogida ya no es válida.',
    MENU_NOT_FOUND: 'Ya no hay menú publicado para hoy.',
    VALIDATION_ERROR: 'Revisa los datos del pedido.',
    UNAUTHORIZED: 'Necesitamos tu correo para identificar el pedido.',
    RATE_LIMITED: 'Demasiados intentos. Espera un momento.',
    INTERNAL_ERROR: 'El servidor falló. Intenta de nuevo en unos minutos.',
  };

  function orderErrorMessage(err) {
    // Sin ApiError fue un fallo de red (fetch rechazado), igual que en loginAdmin.
    if (!(err instanceof ApiError)) return 'No pudimos conectar con el servidor. Revisa tu conexión.';
    if (err.status === 0) return 'No pudimos conectar con el servidor. Revisa tu conexión.';
    if (err.status >= 500) return 'El servidor falló. Inténtalo de nuevo en un momento.';
    return ORDER_ERRORS[err.code] || err.message || 'No pudimos procesar tu pedido.';
  }

  function showCheckoutError(msg) {
    const el = $('#checkoutError');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('d-none');
    el.classList.add('d-block');
  }

  function hideCheckoutError() {
    const el = $('#checkoutError');
    if (!el) return;
    el.classList.add('d-none');
    el.classList.remove('d-block');
  }

  async function checkout() {
    const entries = cartEntries();
    if (!entries.length || state.sending) return;

    const nameEl = $('#orderName');
    const emailEl = $('#orderEmail');
    const name = (nameEl.value || '').trim();
    const email = (emailEl.value || '').trim();
    let valid = true;

    // Recogida en tienda: es lo único que contempla el contrato
    // (POST /orders lleva slot_id; ver api-design.md §4.1).
    const el = $('#pickupTime');
    const opt = el.selectedOptions[0];
    // Una opción deshabilitada es un slot lleno o bloqueado.
    const slotInvalid = !el.value || !opt || opt.disabled;
    const nameInvalid = !validOrderName(name);
    const emailInvalid = !validEmail(email);

    setFieldInvalid(el, slotInvalid);
    setFieldInvalid(nameEl, nameInvalid);
    setFieldInvalid(emailEl, emailInvalid);

    if (slotInvalid || nameInvalid || emailInvalid) return;

    hideCheckoutError();

    // ---- Recogida: pedido real contra la API ----
    const slotId = Number(el.value);
    const items = entries.map((e) => {
      const item = apiItemFor(e.product);
      return item ? { product_id: item.product_id, quantity: e.qty } : null;
    });

    if (items.some((i) => i === null)) {
      showCheckoutError('Algún producto de tu carrito ya no está en el menú de hoy. Quítalo y vuelve a intentar.');
      return;
    }

    const btn = $('#checkoutBtn');
    state.sending = true;
    btn.disabled = true;
    btn.textContent = 'Enviando…';

    try {
      const res = await api.createOrder({
        slot_id: slotId,
        customer_name: name,
        customer_email: email,
        items,
      });

      const order = {
        code: res.order_public_id,
        customer: name,
        time: shortTime(res.pickup_time),
        mode: 'pickup',
        items: entries.map((e) => ({ name: e.product.name, qty: e.qty, price: priceOf(e.product) })),
        total: Number(res.total) || 0,
        status: 'pendiente',
        message: res.message,
        createdAt: Date.now(),
      };

      // Se anota también en el almacén local para que el panel de tienda lo muestre.
      const store = ordersStore();
      store.list.push({ ...order, code: newOrderCode(store) });
      saveJSON(LS.orders, store);

      state.confirmation = { kind: 'normal', order };

      state.cart = {};
      persistCart();
      if (email) saveCustomer({ email });

      resetContactFields();
      $('#pickupTime').value = '';

      renderProducts();
      renderCart();
      location.hash = '#confirmacion';
      // El cupo y el stock cambiaron: se recarga lo público.
      reloadPublicData();
    } catch (err) {
      showCheckoutError(orderErrorMessage(err));
      // El estado del servidor puede haber cambiado (cupos, stock, menú).
      reloadPublicData();
    } finally {
      state.sending = false;
      btn.textContent = 'Continuar →';
      renderCart();
    }
  }

  // Tras confirmar un pedido se limpia el nombre; el correo y el estado OTP
  // se conservan para el siguiente pedido.
  function resetContactFields() {
    const name = $('#orderName');
    if (name) {
      name.value = '';
      setFieldInvalid(name, false);
    }
  }

  /* ===================== Contacto y OTP ===================== */

  function resetOtpUi() {
    const wrap = $('#otpVerifyWrap');
    if (wrap) wrap.hidden = true;
    const code = $('#otpCode');
    if (code) { code.value = ''; code.disabled = false; }
    const verify = $('#verifyCodeBtn');
    if (verify) verify.disabled = false;
    const status = $('#otpStatus');
    if (status) status.textContent = '';
    syncOtpVisibility();
  }

  // El bloque OTP solo aparece con un correo válido. Si el backend todavía no
  // implementa los endpoints (mock hoy, Vanya pendiente), se oculta el botón
  // y se explica: se puede pedir igualmente solo con el correo.
  function syncOtpVisibility() {
    const block = $('#otpBlock');
    const emailEl = $('#orderEmail');
    if (!block || !emailEl) return;

    const ok = validEmail((emailEl.value || '').trim());
    block.hidden = !ok;
    if (!ok) return;

    if (!state.otpAvailable) {
      const btn = $('#requestCodeBtn');
      if (btn) btn.hidden = true;
      const status = $('#otpStatus');
      if (status && !status.textContent) {
        status.textContent = 'La verificación por código aún no está disponible; puedes continuar con tu correo.';
      }
    }
  }

  function initContact() {
    const pickupEl = $('#pickupTime');
    const nameEl = $('#orderName');
    const emailEl = $('#orderEmail');
    const codeEl = $('#otpCode');

    pickupEl?.addEventListener('change', () => {
      setFieldInvalid(pickupEl, false);
      hideCheckoutError();
    });

    nameEl?.addEventListener('input', () => {
      setFieldInvalid(nameEl, false);
      hideCheckoutError();
    });

    if (emailEl) {
      const saved = customerEmail();
      if (saved) emailEl.value = saved;
      syncOtpVisibility();

      emailEl.addEventListener('input', () => {
        setFieldInvalid(emailEl, false);
        hideCheckoutError();
        resetOtpUi();
        syncOtpVisibility();
      });
    }

    codeEl?.addEventListener('input', () => {
      setFieldInvalid(codeEl, false);
    });

    const requestCodeBtn = $('#requestCodeBtn');
    if (requestCodeBtn) requestCodeBtn.addEventListener('click', requestCode);

    const verifyCodeBtn = $('#verifyCodeBtn');
    if (verifyCodeBtn) verifyCodeBtn.addEventListener('click', verifyCode);
  }

  async function requestCode() {
    const emailEl = $('#orderEmail');
    const email = (emailEl.value || '').trim();
    const emailInvalid = !validEmail(email);
    setFieldInvalid(emailEl, emailInvalid);
    if (emailInvalid) return;

    const btn = $('#requestCodeBtn');
    const status = $('#otpStatus');
    btn.disabled = true;
    status.textContent = 'Enviando…';

    try {
      const res = await api.requestCode(email);
      // Respuesta idéntica exista o no la cuenta (no revela correos registrados).
      status.textContent = (res && res.message) || 'Si el correo está registrado, recibirás un código.';
      const wrap = $('#otpVerifyWrap');
      if (wrap) wrap.hidden = false;
      const code = $('#otpCode');
      if (code) code.focus();
    } catch (err) {
      handleOtpError(err, btn, status, 'No pudimos enviar el código. Intenta de nuevo.');
    } finally {
      if (!btn.hidden) btn.disabled = false;
    }
  }

  async function verifyCode() {
    const email = ($('#orderEmail').value || '').trim();
    const codeEl = $('#otpCode');
    const code = (codeEl.value || '').trim();
    const codeInvalid = !code;
    setFieldInvalid(codeEl, codeInvalid);
    if (codeInvalid) return;

    const btn = $('#verifyCodeBtn');
    const status = $('#otpStatus');
    btn.disabled = true;
    codeEl.disabled = true;
    status.textContent = 'Verificando…';

    try {
      const res = await api.verifyCode(email, code);
      saveCustomer({ email, token: res && res.token, user: res && res.user });
      status.textContent = 'Correo verificado ✓';
      codeEl.value = '';
      const wrap = $('#otpVerifyWrap');
      if (wrap) wrap.hidden = true;
    } catch (err) {
      codeEl.disabled = false;
      handleOtpError(err, btn, status, 'No pudimos verificar el código. Intenta de nuevo.');
      if (err instanceof ApiError && err.code === 'INVALID_OTP') codeEl.focus();
    } finally {
      if (!btn.hidden) btn.disabled = false;
    }
  }

  function handleOtpError(err, btn, status, fallback) {
    if (err instanceof ApiError && err.status === 404) {
      // El backend/mock aún no implementa OTP: degradar a solo correo.
      state.otpAvailable = false;
      const requestBtn = $('#requestCodeBtn');
      if (requestBtn) requestBtn.hidden = true;
      btn.hidden = true;
      const wrap = $('#otpVerifyWrap');
      if (wrap) wrap.hidden = true;
      status.textContent = 'La verificación por código aún no está disponible; puedes continuar con tu correo.';
      return;
    }
    if (err instanceof ApiError && err.code === 'RATE_LIMITED') {
      status.textContent = 'Demasiadas solicitudes. Espera un momento y vuelve a intentar.';
      return;
    }
    if (err instanceof ApiError && err.code === 'INVALID_OTP') {
      status.textContent = 'El código no es correcto o expiró.';
      return;
    }
    status.textContent = (err instanceof ApiError && err.message) ? err.message : fallback;
  }

  /* ===================== Pedidos del panel ===================== */

  function seedOrders() {
    return [
      {
        code: 'C-1041', customer: 'Mariana López', time: '12:30', mode: 'pickup',
        items: [{ name: 'Croissant de chocolate', qty: 2, price: 35 }, { name: 'Tarta de frambuesa', qty: 1, price: 55 }],
        total: 125, status: 'pendiente'
      },
      {
        code: 'C-1042', customer: 'Jorge Ruiz', time: '12:30', mode: 'pickup',
        items: [{ name: 'Nido de manzana con queso', qty: 1, price: 48 }, { name: 'Tarta de uva', qty: 1, price: 55 }],
        total: 103, status: 'listo'
      },
      {
        code: 'C-1043', customer: 'Sofía Herrera', time: '13:00', mode: 'pickup',
        items: [{ name: 'Nido de manzana con queso', qty: 4, price: 48 }],
        total: 192, status: 'pendiente'
      },
      {
        code: 'C-1044', customer: 'Diego Salas', time: '14:30', mode: 'pickup',
        items: [{ name: 'Tarta de frambuesa', qty: 1, price: 55 }],
        total: 55, status: 'pendiente'
      },
      {
        code: 'C-1045', customer: 'Ana Torres', time: '18:00', mode: 'pickup',
        items: [{ name: 'Croissant de chocolate', qty: 6, price: 35 }],
        total: 210, status: 'entregado'
      },
      {
        code: 'C-1046', customer: 'Luis Medina', time: '19:00', mode: 'pickup',
        items: [{ name: 'Tarta de uva', qty: 1, price: 55 }, { name: 'Tarta de frambuesa', qty: 1, price: 55 }],
        total: 110, status: 'listo'
      }
    ];
  }

  function ordersStore() {
    const today = todayISO();
    let store = loadJSON(LS.orders, null);
    if (!store || store.date !== today || !Array.isArray(store.list)) {
      store = { date: today, list: seedOrders() };
      saveJSON(LS.orders, store);
    }
    return store;
  }

  function newOrderCode(store) {
    let code;
    do {
      code = 'C-' + Math.floor(1000 + Math.random() * 9000);
    } while (store.list.some((o) => o.code === code));
    return code;
  }

  /* ===================== Confirmación ===================== */

  function renderConfirmation() {
    const host = $('#confirmationContent');
    if (!host) return;
    const data = state.confirmation;

    if (!data) {
      host.innerHTML = `
        <div class="panel">
          <div class="panel-body text-center py-5">
            <h1 class="h4">No hay ningún pedido reciente</h1>
            <p class="text-muted small">Vuelve al menú para empezar un pedido o una solicitud.</p>
            <a href="#inicio" class="btn btn-caretto">Ir al inicio</a>
          </div>
        </div>`;
      return;
    }

    if (data.kind === 'normal') renderNormalConfirmation(host, data.order);
    else renderCustomConfirmation(host, data.request);
  }

  function renderNormalConfirmation(host, order) {
    const lines = order.items.map((item) => `
      <li class="d-flex justify-content-between gap-3 py-2 border-bottom">
        <span>${item.qty} × ${esc(item.name)}</span>
        <span class="summary-total">${formatMoney((Number(item.price) || 0) * item.qty)}</span>
      </li>`).join('');

    host.innerHTML = `
      <div class="confirm-head">
        <div class="confirm-mark" aria-hidden="true">✓</div>
        <div>
          <span class="eyebrow">Confirmación</span>
          <h1 class="h3 mb-1">Pedido confirmado</h1>
          <div class="d-flex flex-wrap gap-2 align-items-center">
            <span class="confirm-code">${esc(order.code)}</span>
            <span class="pill">Pedido normal</span>
            <span class="pill">Recogida en tienda</span>
          </div>
        </div>
      </div>

      <div class="panel mb-3">
        <div class="panel-header">Resumen del pedido</div>
        <div class="panel-body">
          <div class="d-flex justify-content-between small mb-2">
            <span>Cliente</span><strong>${esc(order.customer)}</strong>
          </div>
          <div class="d-flex justify-content-between small mb-3">
            <span>Hora de recogida</span>
            <strong>${esc(order.time)}</strong>
          </div>
          <ul class="list-unstyled mb-3">${lines}</ul>
          <div class="d-flex justify-content-between align-items-center">
            <span class="eyebrow">Total</span>
            <strong class="summary-total">${formatMoney(order.total)}</strong>
          </div>
        </div>
      </div>

      <div class="next-step mb-4">
        <h2 class="h6">Siguiente paso</h2>
        <p class="small mb-0">Tu pedido estará listo a las ${esc(order.time)}. Pasa a recogerlo por la tienda dentro del horario de 12:00 a 20:00.</p>
      </div>

      <div class="d-flex flex-wrap gap-2">
        <a href="#inicio" class="btn btn-caretto">Volver al inicio</a>
        <a href="#pedido" class="btn btn-caretto-outline">Hacer otro pedido</a>
      </div>`;
  }

  function renderCustomConfirmation(host, request) {
    const dt = (label, value) => value
      ? `<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`
      : '';
    const when = request.mode === 'delivery'
      ? `Envío · ${request.windowLabel}`
      : `Recogida · ${request.time}`;
    const details = (request.details || []).map((d) => dt(d.label, d.value)).join('');

    host.innerHTML = `
      <div class="confirm-head">
        <div class="confirm-mark" aria-hidden="true">✓</div>
        <div>
          <span class="eyebrow">Solicitud enviada</span>
          <h1 class="h3 mb-1">Hemos recibido tu encargo</h1>
          <div class="d-flex flex-wrap gap-2 align-items-center">
            <span class="confirm-code">${esc(request.code)}</span>
            <span class="pill">Pedido personalizado</span>
          </div>
        </div>
      </div>

      <div class="panel mb-3">
        <div class="panel-header">Resumen de la solicitud</div>
        <div class="panel-body">
          <div class="review-grid">
            <dl class="review-list">
              ${dt('Ocasión', request.occasion)}
              ${dt('Personas', request.people)}
              ${dt('Tipo de encargo', request.typeLabel)}
              ${details}
            </dl>
            <dl class="review-list">
              ${dt('Fecha y entrega', `${formatLongDate(request.date)} · ${when}`)}
              ${dt('Dirección', request.address)}
              ${dt('Nombre', request.name)}
              ${dt('Teléfono', request.phone)}
              ${dt('Email', request.email)}
              ${dt('Alergias', request.allergies)}
              ${dt('Referencias', request.references)}
              ${dt('Notas', request.notes || request.extraNotes)}
            </dl>
          </div>
        </div>
      </div>

      <div class="next-step mb-4">
        <h2 class="h6">Siguiente paso</h2>
        <p class="small mb-0">Revisaremos tu solicitud y te contactaremos en 24 – 48 h para confirmar disponibilidad y presupuesto. La entrega solicitada es el ${esc(formatLongDate(request.date))}.</p>
      </div>

      <div class="d-flex flex-wrap gap-2">
        <a href="#inicio" class="btn btn-caretto">Volver al inicio</a>
        <a href="#personalizado" class="btn btn-caretto-outline">Hacer otra solicitud</a>
      </div>`;
  }

  /* ============ Pedido personalizado — ARCHIVADO (fuera del MVP) ============
     Capa 2, ver docs/PLAN_SPRINT.md. El HTML de este wizard ya no existe en
     index.html y la ruta no está en ROUTES, así que nada de este bloque es
     alcanzable. Se conserva intacto para reactivarlo cuando toque. */

  function prepareCustom() {
    const min = addDaysISO(todayISO(), CONFIG.minCustomDays);
    const date = $('#cDate');
    if (date) date.min = min;

    const help = $('#cDateHelp');
    if (help) help.textContent = `Fecha mínima: ${formatLongDate(min)}.`;

    refreshCustomTimeOptions();
    const win = $('#cWindow');
    if (win && !win.options.length) fillWindowSelect(win);
  }

  function setCustomStep(step, scroll = true) {
    state.custom.step = step;

    $$('#customForm .wizard-pane').forEach((pane) => {
      pane.hidden = Number(pane.dataset.step) !== step;
    });

    $$('#customStepper .wizard-step').forEach((el) => {
      const n = Number(el.dataset.stepIndicator);
      el.classList.toggle('is-active', n === step);
      el.classList.toggle('is-done', n < step);
    });

    const label = $('#customStepLabel');
    if (label) label.textContent = `Paso ${step} de 4 · ${STEP_LABELS[step - 1]}`;

    const back = $('#customBack');
    if (back) back.disabled = step === 1;

    const next = $('#customNext');
    if (next) next.textContent = step === 4 ? 'Enviar solicitud' : 'Siguiente →';

    if (step === 2) setSubStep(state.custom.sub || 1);
    if (step === 3) {
      syncCustomDelivery();
      refreshCustomTimeOptions();
    }
    if (step === 4) renderCustomReview();

    syncCustomFooter();

    if (scroll) {
      const anchor = $('#customStepper') || $('#customForm');
      if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function syncCustomFooter() {
    const next = $('#customNext');
    const hint = $('#customFooterHint');
    const blocked = state.custom.step === 2 && !state.custom.detailDone;
    if (next) next.hidden = blocked;
    if (hint) hint.hidden = !blocked;
  }

  function setSubStep(sub) {
    state.custom.sub = sub;

    $$('#customForm .mini-pane').forEach((pane) => {
      pane.hidden = pane.dataset.sub !== String(sub);
    });

    const label = $('#subStepLabel');
    if (label) label.textContent = sub === 'done' ? 'Completado' : `${sub} / 3`;

    const nav = $('#subNav');
    if (nav) nav.hidden = sub === 'done';

    const back = $('#subBack');
    if (back) back.disabled = sub === 1;

    const next = $('#subNext');
    if (next) next.textContent = sub === 3 ? 'Ver resumen' : 'Siguiente →';

    const hint = $('#step2Hint');
    if (hint) hint.hidden = true;

    syncCustomFooter();
  }

  function initTypeCards() {
    $$('input[name="customType"]').forEach((input) => {
      input.addEventListener('change', () => {
        state.custom.type = input.value;
        state.custom.detailDone = false;
        state.custom.details = {};

        renderDetailFields();
        const error = $('#typeError');
        hideFeedback(error);
        const hint = $('#typeHint');
        if (hint) hint.textContent = `Tipo elegido: ${CUSTOM_TYPES[input.value].label}. Pulsa Siguiente para completar los detalles.`;

        setSubStep(1);
      });
    });
  }

  function renderDetailFields() {
    const host = $('#detailFields');
    if (!host) return;
    const type = state.custom.type;

    if (!type) { host.innerHTML = ''; return; }

    host.innerHTML = CUSTOM_TYPES[type].fields.map((field) => {
      const id = `cf-${field.id}`;
      const required = field.required ? ' data-required="1"' : '';
      let control;

      if (field.type === 'select') {
        control = `<select class="form-select" id="${id}" data-detail="${field.id}"${required}>
          <option value="">Elige una opción</option>
          ${field.options.map((o) => `<option>${esc(o)}</option>`).join('')}
        </select>`;
      } else if (field.type === 'textarea') {
        control = `<textarea class="form-control" id="${id}" rows="${field.rows || 2}" data-detail="${field.id}"${required} placeholder="${esc(field.placeholder || '')}"></textarea>`;
      } else {
        control = `<input class="form-control" id="${id}" type="text" data-detail="${field.id}"${required} placeholder="${esc(field.placeholder || '')}">`;
      }

      return `
        <div class="col-md-6${field.full ? ' col-12' : ''}">
          <label class="form-label" for="${id}">${esc(field.label)}${field.required ? ' *' : ''}</label>
          ${control}
          ${field.required ? '<div class="invalid-feedback">Completa este campo.</div>' : ''}
        </div>`;
    }).join('');

    $$('#detailFields [data-detail]').forEach((input) => {
      const save = () => {
        state.custom.details[input.dataset.detail] = input.value;
        input.classList.remove('is-invalid');
      };
      input.addEventListener('input', save);
      input.addEventListener('change', save);
    });
  }

  function validateDetails() {
    let ok = true;
    $$('#detailFields [data-required="1"]').forEach((input) => {
      if (!String(input.value).trim()) {
        input.classList.add('is-invalid');
        ok = false;
      } else {
        input.classList.remove('is-invalid');
      }
    });
    return ok;
  }

  function renderDetailSummary() {
    const host = $('#detailSummary');
    if (!host) return;
    const type = state.custom.type;
    if (!type) return;

    const fields = CUSTOM_TYPES[type].fields;
    const rows = fields.map((field) => {
      const value = state.custom.details[field.id];
      return value
        ? `<div class="d-flex justify-content-between gap-3 py-1 border-bottom">
             <span class="small text-muted">${esc(field.label)}</span>
             <span class="small text-end">${esc(value)}</span>
           </div>`
        : '';
    }).join('');

    host.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-2">
        <strong>${esc(CUSTOM_TYPES[type].label)}</strong>
        <span class="pill">Detalle completo</span>
      </div>
      ${rows}`;
  }

  function syncCustomDelivery() {
    const delivery = $('#cModeDelivery') && $('#cModeDelivery').checked;
    const timeWrap = $('#cTimeWrap');
    const windowWrap = $('#cWindowWrap');
    const addressWrap = $('#cAddressWrap');
    const note = $('#cDeliveryNote');

    if (timeWrap) timeWrap.hidden = !!delivery;
    if (windowWrap) windowWrap.hidden = !delivery;
    if (addressWrap) addressWrap.hidden = !delivery;
    if (note) note.hidden = !delivery;

    if (delivery) {
      const time = $('#cTime');
      if (time) time.classList.remove('is-invalid');
    } else {
      const win = $('#cWindow');
      const address = $('#cAddress');
      if (win) win.classList.remove('is-invalid');
      if (address) address.classList.remove('is-invalid');
    }
  }

  function validateStep1() {
    const occasion = $('#cOccasion');
    const people = $('#cPeople');
    if (!occasion || !people) return false;

    let ok = true;

    if (!occasion.value) { occasion.classList.add('is-invalid'); ok = false; }
    else occasion.classList.remove('is-invalid');

    if (!people.value || Number(people.value) < 1) { people.classList.add('is-invalid'); ok = false; }
    else people.classList.remove('is-invalid');

    return ok;
  }

  function validateStep3() {
    const modeInput = document.querySelector('input[name="cMode"]:checked');
    const date = $('#cDate');
    if (!modeInput || !date) return false;

    let ok = true;
    const mode = modeInput.value;
    const min = addDaysISO(todayISO(), CONFIG.minCustomDays);

    if (!date.value || date.value < min) { date.classList.add('is-invalid'); ok = false; }
    else date.classList.remove('is-invalid');

    if (mode === 'pickup') {
      const time = $('#cTime');
      if (!time.value || state.blocked.has(time.value)) { time.classList.add('is-invalid'); ok = false; }
      else time.classList.remove('is-invalid');
    } else {
      const win = $('#cWindow');
      if (!win.value) { win.classList.add('is-invalid'); ok = false; }
      else win.classList.remove('is-invalid');

      const address = $('#cAddress');
      if (!address.value.trim()) { address.classList.add('is-invalid'); ok = false; }
      else address.classList.remove('is-invalid');
    }

    const name = $('#cName');
    if (name.value.trim().length < 2) { name.classList.add('is-invalid'); ok = false; }
    else name.classList.remove('is-invalid');

    const phone = $('#cPhone');
    if (phone.value.replace(/\D/g, '').length < 6) { phone.classList.add('is-invalid'); ok = false; }
    else phone.classList.remove('is-invalid');

    const email = $('#cEmail');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) { email.classList.add('is-invalid'); ok = false; }
    else email.classList.remove('is-invalid');

    return ok;
  }

  function collectCustom() {
    if (!$('#customForm')) return null;

    const type = state.custom.type;
    const fields = CUSTOM_TYPES[type] ? CUSTOM_TYPES[type].fields : [];
    const details = fields
      .map((field) => ({ label: field.label, value: state.custom.details[field.id] || '' }))
      .filter((d) => d.value);

    const mode = document.querySelector('input[name="cMode"]:checked').value;
    const win = CONFIG.deliveryWindows.find((w) => w.id === $('#cWindow').value);

    return {
      code: '',
      occasion: $('#cOccasion').value,
      people: $('#cPeople').value,
      budget: $('#cBudget').value.trim(),
      notes: $('#cNotes').value.trim(),
      type,
      typeLabel: CUSTOM_TYPES[type] ? CUSTOM_TYPES[type].label : '',
      details,
      allergies: $('#cAllergies').value.trim(),
      references: $('#cReferences').value.trim(),
      extraNotes: $('#cExtraNotes').value.trim(),
      mode,
      date: $('#cDate').value,
      time: mode === 'pickup' ? $('#cTime').value : '',
      windowLabel: mode === 'delivery' && win ? win.label : '',
      address: mode === 'delivery' ? $('#cAddress').value.trim() : '',
      name: $('#cName').value.trim(),
      phone: $('#cPhone').value.trim(),
      email: $('#cEmail').value.trim()
    };
  }

  function renderCustomReview() {
    const host = $('#customReview');
    if (!host) return;
    const r = collectCustom();
    if (!r) return;

    const dt = (label, value) => value
      ? `<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`
      : '';

    const details = r.details.map((d) => dt(d.label, d.value)).join('');
    const when = r.mode === 'delivery'
      ? `Envío · ${r.windowLabel}`
      : `Recogida · ${r.time}`;

    host.innerHTML = `
      <div class="review-grid">
        <dl class="review-list">
          ${dt('Ocasión', r.occasion)}
          ${dt('Personas', r.people)}
          ${dt('Presupuesto', r.budget)}
          ${dt('Tipo de encargo', r.typeLabel)}
          ${details}
        </dl>
        <dl class="review-list">
          ${dt('Fecha y entrega', `${formatLongDate(r.date)} · ${when}`)}
          ${dt('Dirección', r.address)}
          ${dt('Nombre', r.name)}
          ${dt('Teléfono', r.phone)}
          ${dt('Email', r.email)}
          ${dt('Alergias', r.allergies)}
          ${dt('Referencias', r.references)}
          ${dt('Notas', r.notes || r.extraNotes)}
        </dl>
      </div>`;
  }

  function submitCustom() {
    const accept = $('#cAccept');
    if (!accept || !accept.checked) {
      if (accept) accept.classList.add('is-invalid');
      return;
    }
    accept.classList.remove('is-invalid');

    const request = collectCustom();
    if (!request) return;
    request.code = 'S-' + Math.floor(1000 + Math.random() * 9000);
    request.createdAt = Date.now();

    state.confirmation = { kind: 'custom', request };
    resetCustomForm();
    location.hash = '#confirmacion';
  }

  function resetCustomForm() {
    const form = $('#customForm');
    if (form) form.reset();

    state.custom = { step: 1, sub: 1, type: '', detailDone: false, details: {} };

    const details = $('#detailFields');
    if (details) details.innerHTML = '';
    const hint = $('#typeHint');
    if (hint) hint.textContent = 'Selecciona el tipo de producto para continuar.';
    const error = $('#typeError');
    hideFeedback(error);
    const stepHint = $('#step2Hint');
    if (stepHint) stepHint.hidden = true;
    const accept = $('#cAccept');
    if (accept) accept.classList.remove('is-invalid');

    prepareCustom();
    syncCustomDelivery();
    setCustomStep(1, false);
    setSubStep(1);
  }

  function customNext() {
    const step = state.custom.step;

    if (step === 1) {
      if (validateStep1()) setCustomStep(2);
      return;
    }

    if (step === 2) {
      if (!state.custom.detailDone) {
        if (!state.custom.type) {
          showFeedback($('#typeError'));
          setSubStep(1);
        } else {
          setSubStep(state.custom.sub === 'done' ? 1 : (state.custom.sub || 1));
        }
        const hint = $('#step2Hint');
        if (hint) hint.hidden = false;
        return;
      }
      setCustomStep(3);
      return;
    }

    if (step === 3) {
      if (validateStep3()) setCustomStep(4);
      return;
    }

    submitCustom();
  }

  function customBack() {
    if (state.custom.step > 1) setCustomStep(state.custom.step - 1);
  }

  function subNext() {
    const sub = state.custom.sub;

    if (sub === 1) {
      if (!state.custom.type) {
        const error = $('#typeError');
        showFeedback(error);
        return;
      }
      setSubStep(2);
      return;
    }

    if (sub === 2) {
      if (!validateDetails()) return;
      setSubStep(3);
      return;
    }

    if (sub === 3) {
      state.custom.detailDone = true;
      renderDetailSummary();
      setSubStep('done');
    }
  }

  function subBack() {
    const sub = state.custom.sub;
    if (sub === 1) return;
    setSubStep(typeof sub === 'number' ? sub - 1 : 3);
  }

  /* ===================== Panel interno ===================== */

  function renderPanel() {
    const store = ordersStore();
    const date = $('#panelDate');
    if (date) date.textContent = 'Hoy, ' + formatLongDate(todayISO());
    renderPanelStats(store.list);
    renderOrders(store.list);
    renderPanelProducts();
    renderSlotGrid();
  }

  function renderPanelStats(list) {
    const host = $('#panelStats');
    if (!host) return;

    const counts = { pendiente: 0, listo: 0, entregado: 0 };
    list.forEach((o) => { if (counts[o.status] != null) counts[o.status] += 1; });

    const cards = [
      ['Pedidos hoy', list.length],
      ['Pendientes', counts.pendiente],
      ['Listos', counts.listo],
      ['Entregados', counts.entregado]
    ];

    host.innerHTML = cards.map(([label, value]) => `
      <div class="col-6 col-md-3">
        <div class="stat">
          <div class="num">${value}</div>
          <div class="lbl">${label}</div>
        </div>
      </div>`).join('');
  }

  function orderRow(o) {
    const items = (o.items || []).map((i) => `${i.qty} × ${esc(i.name)}`).join(' · ');
    const id = `status-${o.code}`;

    return `
      <div class="order-row" data-status="${esc(o.status)}">
        <div class="order-main">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <span class="pill">${esc(o.code)}</span>
            <strong>${esc(o.customer)}</strong>
            <span class="pill">Recogida</span>
          </div>
          <div class="small text-muted mt-1">${items}</div>
        </div>
        <div class="order-side">
          <span class="order-total">${formatMoney(o.total)}</span>
          <label class="visually-hidden" for="${id}">Estado del pedido ${esc(o.code)}</label>
          <select class="form-select form-select-sm status-select" id="${id}" data-order-status="${esc(o.code)}">
            ${Object.keys(STATUS_LABELS).map((value) => `
              <option value="${value}"${o.status === value ? ' selected' : ''}>${STATUS_LABELS[value]}</option>
            `).join('')}
          </select>
        </div>
      </div>`;
  }

  function renderOrders(list) {
    const host = $('#ordersList');
    if (!host) return;

    const sorted = [...list].sort((a, b) => String(a.time).localeCompare(String(b.time)));
    const count = $('#ordersCount');
    if (count) count.textContent = `${sorted.length} pedido${sorted.length === 1 ? '' : 's'}`;

    if (!sorted.length) {
      host.innerHTML = '<p class="small text-muted mb-0">No hay pedidos para hoy.</p>';
      return;
    }

    const groups = new Map();
    sorted.forEach((o) => {
      const hour = String(o.time || '00:00').slice(0, 2) + ':00';
      if (!groups.has(hour)) groups.set(hour, []);
      groups.get(hour).push(o);
    });

    host.innerHTML = Array.from(groups.entries()).map(([hour, items]) => {
      const h = Number(hour.slice(0, 2));
      return `
        <div class="hour-group">
          <div class="hour-head">
            <span>${hour} – ${pad(h + 1)}:00</span>
            <span>${items.length} pedido${items.length === 1 ? '' : 's'}</span>
          </div>
          ${items.map(orderRow).join('')}
        </div>`;
    }).join('');
  }

  function renderPanelProducts() {
    const host = $('#panelProducts');
    if (!host) return;

    host.innerHTML = PRODUCTS.map((p) => {
      const active = isActive(p.id);
      return `
        <div class="panel-product">
          <div>
            <strong class="d-block">${esc(p.name)}</strong>
            <span class="small text-muted">${p.group === 'fijo' ? 'Fijo' : 'Del día'} · ${formatMoney(p.price)}</span>
          </div>
          <div class="form-check form-switch mb-0">
            <input class="form-check-input" type="checkbox" role="switch" id="switch-${p.id}" data-product-toggle="${p.id}"${active ? ' checked' : ''}>
            <label class="form-check-label small" for="switch-${p.id}">${active ? 'Activo' : 'Inactivo'}</label>
          </div>
        </div>`;
    }).join('');
  }

  function renderSlotGrid() {
    const host = $('#slotGrid');
    if (!host) return;

    host.innerHTML = SLOTS.map((slot) => {
      const blocked = state.blocked.has(slot);
      return `<button type="button" class="slot-btn${blocked ? ' is-blocked' : ''}" data-slot="${slot}" aria-pressed="${blocked}" aria-label="${blocked ? 'Desbloquear' : 'Bloquear'} ${slot}">${slot}</button>`;
    }).join('');

    const summary = $('#slotSummary');
    if (summary) summary.textContent = `${state.blocked.size} de ${SLOTS.length} franjas bloqueadas.`;
  }

  function toggleSlot(slot) {
    if (state.blocked.has(slot)) state.blocked.delete(slot);
    else state.blocked.add(slot);
    saveJSON(LS.blocked, Array.from(state.blocked));
    renderSlotGrid();
    refreshPickupOptions();
    refreshCustomTimeOptions();
  }

  /* ===================== Rutas ===================== */

  const ROUTES = ['inicio', 'pedido', 'confirmacion', 'login', 'panel'];

  function getRoute() {
    const hash = (location.hash || '').replace(/^#\/?/, '');
    return ROUTES.includes(hash) ? hash : 'inicio';
  }

  function isAuthed() {
    try { return sessionStorage.getItem(LS.auth) === '1'; } catch (err) { return false; }
  }

  function showRoute() {
    let route = getRoute();
    if (route === 'panel' && !isAuthed()) route = 'login';
    if (route === 'login' && isAuthed()) route = 'panel';

    if (location.hash !== '#' + route) {
      history.replaceState(null, '', '#' + route);
    }

    $$('.view').forEach((view) => { view.hidden = view.id !== 'view-' + route; });
    document.body.dataset.route = route;
    $$('[data-route]').forEach((link) => {
      link.classList.toggle('is-active', link.dataset.route === route);
    });

    window.scrollTo(0, 0);

    if (route === 'inicio') renderHomeMenu();
    if (route === 'pedido') { renderProducts(); renderCart(); refreshPickupOptions(); }
    if (route === 'confirmacion') renderConfirmation();
    if (route === 'panel') renderPanel();

    const nav = $('#mainNav');
    if (nav && nav.classList.contains('show') && window.bootstrap) {
      window.bootstrap.Collapse.getOrCreateInstance(nav).hide();
    }
  }

  /* ===================== Eventos ===================== */

  function bindEvents() {
    document.addEventListener('click', (event) => {
      /* Marca del header: si ya se está en #inicio, el hash no cambia y
         no se dispara hashchange, por lo que showRoute() nunca corre y
         el clic no hacía nada (no existía ningún elemento con
         id="inicio", solo view-inicio). Se llama showRoute() a mano,
         que hace exactamente lo mismo: mostrar la vista, subir al tope
         y cerrar el menú móvil. */
      const brandLink = event.target.closest('.navbar-brand');
      if (brandLink) {
        event.preventDefault();
        if (getRoute() !== 'inicio') {
          location.hash = '#inicio';
        } else {
          showRoute();
        }
        return;
      }

      const scrollLink = event.target.closest('[data-scroll]');
      if (scrollLink) {
        event.preventDefault();
        const target = document.getElementById(scrollLink.dataset.scroll);
        const go = () => { if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
        if (getRoute() !== 'inicio') {
          location.hash = '#inicio';
          setTimeout(go, 80);
        } else {
          go();
        }
        return;
      }

      const retrySlots = event.target.closest('#retrySlots');
      if (retrySlots) {
        event.preventDefault();
        window.reintentarSlots();
        return;
      }

      const inc = event.target.closest('[data-inc]');
      if (inc) { changeQty(inc.dataset.inc, 1); return; }

      const dec = event.target.closest('[data-dec]');
      if (dec) { changeQty(dec.dataset.dec, -1); return; }

      const remove = event.target.closest('[data-remove]');
      if (remove) {
        delete state.cart[remove.dataset.remove];
        persistCart();
        renderProducts();
        renderCart();
        return;
      }

      const slot = event.target.closest('[data-slot]');
      if (slot) toggleSlot(slot.dataset.slot);
    });

    document.addEventListener('input', (event) => {
      if (event.target.matches('.form-control, .form-select')) {
        event.target.classList.remove('is-invalid');
      }
      if (event.target.matches('#loginUser, #loginPass')) {
        hideFeedback($('#loginError'));
      }
    });

    document.addEventListener('change', (event) => {
      const target = event.target;

      if (target.matches('.form-check-input, .form-control, .form-select')) {
        target.classList.remove('is-invalid');
      }

      const status = target.closest('[data-order-status]');
      if (status) {
        const store = ordersStore();
        const order = store.list.find((o) => o.code === status.dataset.orderStatus);
        if (order) {
          order.status = status.value;
          saveJSON(LS.orders, store);
          const row = status.closest('.order-row');
          if (row) row.dataset.status = status.value;
          renderPanelStats(store.list);
        }
        return;
      }

      const toggle = target.closest('[data-product-toggle]');
      if (toggle) {
        const id = toggle.dataset.productToggle;
        state.availability[id] = toggle.checked;
        saveJSON(LS.availability, state.availability);

        if (!toggle.checked && state.cart[id]) {
          delete state.cart[id];
          persistCart();
          renderCart();
        }

        renderProducts();
        renderHomeMenu();
        renderPanelProducts();
      }
    });

    const checkoutBtn = $('#checkoutBtn');
    if (checkoutBtn) checkoutBtn.addEventListener('click', checkout);

    const cartBarBtn = $('#cartBarBtn');
    if (cartBarBtn) {
      cartBarBtn.addEventListener('click', () => {
        const panel = $('#cartPanel');
        if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    const customForm = $('#customForm');
    if (customForm) customForm.addEventListener('submit', (event) => event.preventDefault());

    const customNextBtn = $('#customNext');
    if (customNextBtn) customNextBtn.addEventListener('click', customNext);

    const customBackBtn = $('#customBack');
    if (customBackBtn) customBackBtn.addEventListener('click', customBack);

    const subNextBtn = $('#subNext');
    if (subNextBtn) subNextBtn.addEventListener('click', subNext);

    const subBackBtn = $('#subBack');
    if (subBackBtn) subBackBtn.addEventListener('click', subBack);

    const editDetails = $('#editDetails');
    if (editDetails) {
      editDetails.addEventListener('click', () => {
        state.custom.detailDone = false;
        setSubStep(1);
      });
    }

    $$('input[name="cMode"]').forEach((radio) => {
      radio.addEventListener('change', syncCustomDelivery);
    });

    const resetSlots = $('#resetSlots');
    if (resetSlots) {
      resetSlots.addEventListener('click', () => {
        state.blocked.clear();
        saveJSON(LS.blocked, []);
        renderSlotGrid();
        refreshPickupOptions();
        refreshCustomTimeOptions();
      });
    }


    const logout = $('#logoutBtn');
    if (logout) {
      logout.addEventListener('click', () => window.CarettoAuth?.logout());
    }

    window.addEventListener('hashchange', showRoute);
  }

  /* ===================== Cotización (Formspree) ===================== */

  /**
   * Modal del footer: envía el formulario a Formspree sin recargar la
   * página. Si Formspree no está configurado (TU_ID_AQUI) o la red
   * falla, se muestra el mensaje de error en rojo.
   */
  function initCotizacion() {
    const form = document.getElementById('formCotizacion');
    if (!form) return;

    const btn = document.getElementById('cotSubmit');
    const feedback = document.getElementById('cotFeedback');
    const modalEl = document.getElementById('modalCotizacion');
    const labelOriginal = btn.textContent;
    let cierreProgramado = null;

    const setFeedback = (mensaje, clase) => {
      feedback.textContent = mensaje;
      feedback.classList.remove('text-success', 'text-danger');
      if (clase) feedback.classList.add(clase);
    };

    const cerrarModal = () => {
      const modal = (typeof bootstrap !== 'undefined' && bootstrap.Modal)
        ? bootstrap.Modal.getOrCreateInstance(modalEl)
        : null;
      if (modal) modal.hide();
      setFeedback('', null);
    };

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;

      if (cierreProgramado) {
        clearTimeout(cierreProgramado);
        cierreProgramado = null;
      }

      btn.disabled = true;
      btn.textContent = 'Enviando…';
      setFeedback('', null);

      try {
        const respuesta = await fetch(form.action, {
          method: 'POST',
          body: new FormData(form),
          headers: { Accept: 'application/json' },
        });

        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);

        setFeedback('¡Gracias! Recibimos tu solicitud y te contactamos pronto.', 'text-success');
        form.reset();
        cierreProgramado = setTimeout(cerrarModal, 3000);
      } catch (error) {
        console.error('Formspree:', error);
        setFeedback('No pudimos enviar tu solicitud. Escríbenos a contacto@caretto.com.', 'text-danger');
      } finally {
        btn.disabled = false;
        btn.textContent = labelOriginal;
      }
    });

    // Si el visitante cierra el modal a mano, no se cierra solo después.
    modalEl.addEventListener('hidden.bs.modal', () => {
      if (cierreProgramado) {
        clearTimeout(cierreProgramado);
        cierreProgramado = null;
      }
    });
  }

  /* ===================== Arranque ===================== */

  function init() {
    renderHomeMenu();
    renderProducts();
    renderCart();
    refreshPickupOptions();
    fillWindowSelect($('#cWindow'));
    initTypeCards();
    prepareCustom();
    setCustomStep(1, false);
    setSubStep(1);
    syncCustomDelivery();
    initContact();
    initCotizacion();
    bindEvents();
    showRoute();
    // Datos reales de la API (D3-L1): menú de hoy y franjas de recogida.
    loadMenu();
    loadSlots();
  }

  init();
})();
