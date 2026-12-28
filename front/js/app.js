/* =========================================================
   Caretto · tienda en línea
   SPA de una página con rutas por hash y estado en localStorage.
   ========================================================= */
import { api, ApiError } from './api/client.js';
import {
  saveCustomer,
  customerEmail,
  isVerifiedEmail,
  clearCustomerToken,
} from './api/customerSession.js';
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

  // E6-05: tolerancia al cold start de planes free (Render/Fly/Railway...).
  // Intento inicial inmediato + reintentos con backoff creciente hasta ~2 min:
  // Render Free puede tardar ~60-90 s en despertar y antes el front se rendía
  // a los ~14-46 s, dejando el banner rojo aunque la API ya estuviera lista.
  const HEALTH = {
    attempts: 11,
    backoffMs: [2000, 4000, 8000, 10000, 15000, 15000, 15000, 15000, 15000, 15000],
    timeoutMs: 10000,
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

  // Estados del contrato (OrderStatus en inglés) y su etiqueta en el panel.
  const ORDER_STATUS_LABELS = {
    PENDING: 'Pendiente',
    PREPARING: 'En preparación',
    READY: 'Listo',
    PAID: 'Pagado',
    DELIVERED: 'Entregado',
    CANCELLED: 'Cancelado',
  };

  // Misma tabla de transiciones que OrderStatus.canTransitionTo (backend).
  const ORDER_TRANSITIONS = {
    PENDING: ['PREPARING', 'CANCELLED'],
    PREPARING: ['READY', 'CANCELLED'],
    READY: ['PAID', 'CANCELLED'],
    PAID: ['DELIVERED'],
    DELIVERED: [],
    CANCELLED: [],
  };

  const STEP_LABELS = ['Qué necesitas', 'Detalles', 'Entrega y contacto', 'Revisión'];

  const LS = {
    cart: 'caretto.cart.v1',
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

  const state = {
    cart: sanitizeCart(loadJSON(LS.cart, {})),
    confirmation: null,
    custom: { step: 1, sub: 1, type: '', detailDone: false, details: {} },
    // Datos públicos de la API (D3-L1)
    menu: null,            // { menu_day_id, date, items[] } de GET /menu/today
    menuState: 'IDLE',     // IDLE | LOADING | SUCCESS | EMPTY | ERROR
    slots: [],             // [{ slot_id, time, is_available, spots_left }]
    slotsState: 'IDLE',    // IDLE | LOADING | SUCCESS | EMPTY | ERROR
    // Catálogo conocido (product_id -> { product_id, name, base_price }) a
    // partir del menú público y del menú admin; sirve para crear un menú
    // en una fecha que todavía no tiene uno.
    catalog: new Map(),
    // Panel admin (datos reales de /admin/**)
    panel: {
      date: todayISO(),
      orders: { status: 'IDLE', items: [], totalItems: 0, error: null },
      menu: { status: 'IDLE', data: null, missing: false, error: null },
      slots: { status: 'IDLE', items: [], error: null }
    },
    // Conexión con el servidor (E6-05): IDLE | CHECKING | WAKING | READY | ERROR
    server: {
      status: 'IDLE',
      attempt: 0,
      generation: 0,
      showChecking: false,
      timer: null,
      cancelWait: null,
      controller: null,
    },
    sending: false         // evita doble envío de POST /orders
  };

  const getProduct = (id) => PRODUCTS.find((p) => p.id === id);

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
  // null = el menú de la API aún no cargó (no se puede limitar nada aún).
  // Si ya cargó y el producto no está en el menú, se trata como agotado.
  const stockOf = (p) => {
    const item = apiItemFor(p);
    if (item) return Number(item.stock_available || 0);
    if (state.menuState === 'SUCCESS' || state.menuState === 'EMPTY') return 0;
    return null;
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

  /* ===================== Cold start (E6-05) ===================== */

  function renderServerBanner() {
    const banner = $('#serverBanner');
    const text = $('#serverBannerText');
    const btn = $('#serverRetryBtn');
    if (!banner || !text) return;

    const s = state.server;
    const visible = s.status === 'WAKING'
      || s.status === 'ERROR'
      || (s.status === 'CHECKING' && (s.showChecking || s.attempt > 1));

    banner.classList.toggle('d-none', !visible);
    banner.classList.toggle('is-error', s.status === 'ERROR');
    if (!visible) return;

    let message = 'Despertando servidor, puede tardar unos segundos…';
    if (s.status === 'ERROR') {
      message = 'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
    } else if (s.status === 'CHECKING' && s.showChecking && s.attempt <= 1) {
      message = 'Conectando con el servidor…';
    }

    text.innerHTML = '';
    if (s.status !== 'ERROR') {
      const dot = document.createElement('span');
      dot.className = 'server-banner-dot';
      dot.setAttribute('aria-hidden', 'true');
      text.appendChild(dot);
    }
    const label = document.createElement('span');
    label.textContent = message;
    text.appendChild(label);

    if (btn) {
      btn.disabled = s.status === 'CHECKING';
      btn.textContent = s.status === 'ERROR' ? 'Reintentar' : 'Reintentar ahora';
    }
  }

  async function pingHealth() {
    const controller = new AbortController();
    state.server.controller = controller;
    const timeout = setTimeout(() => controller.abort(), HEALTH.timeoutMs);
    try {
      const data = await api.health({ signal: controller.signal });
      if (!data || data.status !== 'ok') {
        throw new ApiError('El servidor aún no está listo', {
          status: 503,
          code: 'SERVICE_UNAVAILABLE',
          body: data,
        });
      }
      return true;
    } finally {
      clearTimeout(timeout);
      if (state.server.controller === controller) state.server.controller = null;
    }
  }

  function waitForRetry(ms) {
    return new Promise((resolve) => {
      const finish = () => {
        state.server.timer = null;
        state.server.cancelWait = null;
        resolve();
      };
      state.server.cancelWait = finish;
      state.server.timer = setTimeout(finish, ms);
    });
  }

  function cancelServerWait() {
    if (state.server.timer) clearTimeout(state.server.timer);
    state.server.timer = null;
    const cancel = state.server.cancelWait;
    state.server.cancelWait = null;
    if (cancel) cancel();
  }

  // Espera a que GET /api/v1/health responda 200 {status:"ok"}.
  // Mientras espera, el banner explica el cold start; tras agotar los
  // intentos muestra el error con botón "Reintentar" (manual = true).
  async function waitForServer({ manual = false } = {}) {
    const s = state.server;
    if (!manual && s.status === 'READY') return;
    if (!manual && s.status === 'CHECKING') return;

    s.generation += 1;
    const generation = s.generation;
    cancelServerWait();
    if (s.controller) s.controller.abort();

    s.status = 'CHECKING';
    s.showChecking = manual;
    s.attempt = 0;
    renderServerBanner();

    for (let i = 0; i < HEALTH.attempts; i += 1) {
      if (generation !== s.generation) return;
      s.attempt = i + 1;
      renderServerBanner();

      // Si el primer ping tarda (>1.2 s), el banner aparece aunque el
      // servidor todavía no haya dado error: el usuario entiende la espera.
      let slowTimer = null;
      if (i === 0 && !s.showChecking) {
        slowTimer = setTimeout(() => {
          if (generation === s.generation && s.status === 'CHECKING') {
            s.showChecking = true;
            renderServerBanner();
          }
        }, 1200);
      }

      let ok = false;
      try {
        ok = await pingHealth();
      } catch (err) {
        ok = false;
      } finally {
        if (slowTimer) clearTimeout(slowTimer);
      }
      if (generation !== s.generation) return;

      if (ok) {
        s.status = 'READY';
        s.showChecking = false;
        renderServerBanner();
        onServerReady();
        return;
      }

      if (i < HEALTH.attempts - 1) {
        s.status = 'WAKING';
        renderServerBanner();
        await waitForRetry(HEALTH.backoffMs[i]);
        if (generation !== s.generation) return;
        s.status = 'CHECKING';
        renderServerBanner();
      } else {
        s.status = 'ERROR';
        s.showChecking = false;
        renderServerBanner();
        onServerUnavailable();
      }
    }
  }

  function onServerReady() {
    state.menuState = 'IDLE';
    state.slotsState = 'IDLE';
    loadMenu();
    loadSlots();
    if (getRoute() === 'panel' && isAuthed()) {
      loadPanelOrders();
      loadPanelMenu();
      loadPanelSlots();
    }
  }

  function onServerUnavailable() {
    const msg = 'No pudimos conectar con el servidor. Revisa tu conexión.';
    if (state.menuState !== 'SUCCESS' && state.menuState !== 'EMPTY') {
      state.menuState = 'ERROR';
      renderHomeMenu();
      renderProducts();
      renderCart();
    }
    if (state.slotsState !== 'SUCCESS' && state.slotsState !== 'EMPTY') {
      state.slotsState = 'ERROR';
      refreshPickupOptions();
    }
    if (getRoute() === 'panel' && isAuthed()) {
      if (state.panel.orders.status !== 'SUCCESS') {
        state.panel.orders = { status: 'ERROR', items: [], totalItems: 0, error: msg };
      }
      if (state.panel.menu.status !== 'SUCCESS') {
        state.panel.menu = { status: 'ERROR', data: null, missing: false, error: msg };
      }
      if (state.panel.slots.status !== 'SUCCESS') {
        state.panel.slots = { status: 'ERROR', items: [], error: msg };
      }
      renderPanel();
    }
  }

  /* ===================== Datos públicos (API) ===================== */

  // Guarda en state.catalog los productos que devuelva cualquier endpoint
  // (menú público o admin) para poder armar un menú desde el panel.
  function rememberCatalog(items) {
    if (!Array.isArray(items)) return false;
    let changed = false;
    items.forEach((item) => {
      if (!item || item.product_id == null) return;
      const id = Number(item.product_id);
      const prev = state.catalog.get(id);
      const rawPrice = item.base_price != null ? item.base_price : item.price;
      const base = rawPrice != null && Number.isFinite(Number(rawPrice))
        ? Number(rawPrice)
        : (prev ? prev.base_price : 0);
      state.catalog.set(id, {
        product_id: id,
        name: item.name || (prev && prev.name) || `Producto ${id}`,
        base_price: base,
      });
      changed = true;
    });
    return changed;
  }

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
      rememberCatalog(items);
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
    renderProducts();
    renderCart();
    // Si el panel está creando un menú para una fecha sin menú, el catálogo
    // recién cargado le permite mostrar las filas de productos.
    if (state.panel.menu.status === 'MISSING') renderPanelMenu();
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

  window.reintentarMenu = () => {
    if (state.server.status !== 'READY') { waitForServer({ manual: true }); return; }
    state.menuState = 'IDLE';
    loadMenu();
  };
  window.reintentarSlots = () => {
    if (state.server.status !== 'READY') { waitForServer({ manual: true }); return; }
    state.slotsState = 'IDLE';
    loadSlots();
  };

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
      const active = stock > 0;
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
    const active = !agotado;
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
    // La API ya omite los bloqueados y trae los llenos con is_available:false.
    sel.innerHTML = '<option value="">Elige una hora</option>' + state.slots.map((s) => {
      const hm = shortTime(s.time);
      const full = !s.is_available || Number(s.spots_left) <= 0;
      return `<option value="${s.slot_id}"${full ? ' disabled' : ''}>${hm}${full ? ' · sin cupo' : ''}</option>`;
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
    sel.innerHTML = '<option value="">Elige una hora</option>' + SLOTS
      .map((s) => `<option value="${s}">${s}</option>`).join('');
    if (current) sel.value = current;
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
    UNAUTHORIZED: 'Verifica tu correo electrónico para identificar el pedido.',
    RATE_LIMITED: 'Demasiados intentos. Espera un momento.',
    INTERNAL_ERROR: 'El servidor falló. Intenta de nuevo en unos minutos.',
  };

  function orderErrorMessage(err) {
    // Sin ApiError fue un fallo de red (fetch rechazado), igual que en loginAdmin.
    if (!(err instanceof ApiError)) return 'No pudimos conectar con el servidor. Revisa tu conexión.';
    if (err.status === 0) return 'No pudimos conectar con el servidor. Revisa tu conexión.';
    if (err.status === 401) return 'Tu verificación expiró. Solicita un código y verifica tu correo de nuevo.';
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

    // El correo debe estar verificado con OTP: POST /orders exige JWT de cliente.
    if (!isVerifiedEmail(email)) {
      showCheckoutError('Verifica tu correo electrónico con el código antes de continuar.');
      syncOtpVisibility();
      const block = $('#otpBlock');
      if (block) block.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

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
        status: res.status || 'PENDING',
        message: res.message,
        createdAt: Date.now(),
      };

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
    if (code) {
      code.value = '';
      code.disabled = false;
      setFieldInvalid(code, false);
    }
    const verify = $('#verifyCodeBtn');
    if (verify) verify.disabled = false;
    const status = $('#otpStatus');
    if (status) status.textContent = '';
    syncOtpVisibility();
  }

  // El bloque OTP solo aparece con un correo válido. Con el correo verificado
  // se oculta el botón de envío y se muestra el estado; si el correo cambia,
  // se descarta el token anterior y se pide un código nuevo.
  function syncOtpVisibility() {
    const block = $('#otpBlock');
    const emailEl = $('#orderEmail');
    if (!block || !emailEl) return;

    const ok = validEmail((emailEl.value || '').trim());
    block.hidden = !ok;
    if (!ok) return;

    const requestBtn = $('#requestCodeBtn');
    const wrap = $('#otpVerifyWrap');
    const status = $('#otpStatus');

    if (isVerifiedEmail(emailEl.value)) {
      if (requestBtn) requestBtn.hidden = true;
      if (wrap) wrap.hidden = true;
      if (status) status.textContent = 'Correo verificado ✓';
    } else {
      if (requestBtn) requestBtn.hidden = false;
      if (status && status.textContent === 'Correo verificado ✓') status.textContent = '';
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
        // Si el correo ya no coincide con el verificado, el token anterior
        // no sirve para este correo y se descarta.
        if (!isVerifiedEmail(emailEl.value)) clearCustomerToken();
        resetOtpUi();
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
      handleOtpError(err, status, 'No pudimos enviar el código. Intenta de nuevo.');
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
      codeEl.value = '';
      codeEl.disabled = false;
      hideCheckoutError();
      syncOtpVisibility();
    } catch (err) {
      codeEl.disabled = false;
      handleOtpError(err, status, 'No pudimos verificar el código. Intenta de nuevo.');
      if (err instanceof ApiError && err.code === 'INVALID_OTP') codeEl.focus();
    } finally {
      if (!btn.hidden) btn.disabled = false;
    }
  }

  function handleOtpError(err, status, fallback) {
    if (err instanceof ApiError && err.code === 'RATE_LIMITED') {
      status.textContent = 'Demasiadas solicitudes. Espera un momento y vuelve a intentar.';
      return;
    }
    if (err instanceof ApiError && err.code === 'INVALID_OTP') {
      status.textContent = 'El código no es correcto o expiró.';
      return;
    }
    if (err instanceof ApiError && err.status >= 500) {
      status.textContent = 'El servidor falló. Inténtalo de nuevo en un momento.';
      return;
    }
    status.textContent = (err instanceof ApiError && err.message) ? err.message : fallback;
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
      if (!time.value) { time.classList.add('is-invalid'); ok = false; }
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

  const ADMIN_ERRORS = {
    MENU_NOT_FOUND: 'No existe un menú para esa fecha.',
    ORDER_NOT_FOUND: 'Ese pedido ya no existe.',
    INVALID_STATUS_TRANSITION: 'Ese cambio de estado no está permitido.',
    CAPACITY_BELOW_CURRENT: 'La capacidad no puede ser menor que los pedidos actuales de la franja.',
    SLOT_NOT_FOUND: 'Esa franja de recogida ya no existe.',
    DUPLICATE_PRODUCT: 'Hay un producto repetido en el menú.',
    PRODUCT_NOT_FOUND: 'Uno de los productos del menú ya no existe.',
    VALIDATION_ERROR: 'Revisa los datos e inténtalo de nuevo.',
    UNAUTHORIZED: 'Tu sesión expiró. Inicia sesión de nuevo.',
    FORBIDDEN: 'Esta cuenta no tiene acceso al panel.',
    RATE_LIMITED: 'Demasiadas solicitudes. Espera un momento.',
  };

  function adminErrorMessage(err, fallback) {
    if (!(err instanceof ApiError)) return 'No pudimos conectar con el servidor. Revisa tu conexión.';
    if (err.status === 0) return 'No pudimos conectar con el servidor. Revisa tu conexión.';
    if (err.status >= 500) return 'El servidor falló. Inténtalo de nuevo en un momento.';
    return ADMIN_ERRORS[err.code] || err.message || fallback || 'No se pudo completar la acción.';
  }

  function hidePanelFeedback(el) {
    if (!el) return;
    el.classList.add('d-none');
    el.classList.remove('d-block');
    el.innerHTML = '';
  }

  function setPanelFeedback(el, message, retry) {
    if (!el) return;
    el.innerHTML = '';
    const text = document.createElement('span');
    text.textContent = message;
    el.appendChild(text);
    if (retry) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-sm btn-link p-0 ms-2 align-baseline';
      btn.dataset.retry = retry;
      btn.textContent = 'Reintentar';
      el.appendChild(btn);
    }
    el.classList.remove('d-none');
    el.classList.add('d-block');
  }

  const shortUuid = (id) => String(id || '').slice(0, 8);

  function formatClockTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: 'America/Mexico_City',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(d);
  }

  function renderPanel() {
    const input = $('#panelDateInput');
    if (input && input.value !== state.panel.date) input.value = state.panel.date;
    const dateLabel = $('#panelDate');
    if (dateLabel) {
      const prefix = state.panel.date === todayISO() ? 'Hoy · ' : '';
      dateLabel.textContent = prefix + formatLongDate(state.panel.date);
    }
    renderPanelStats();
    renderOrders();
    renderPanelMenu();
    renderSlots();
  }

  function changePanelDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return;
    state.panel.date = date;
    state.panel.orders = { status: 'IDLE', items: [], totalItems: 0, error: null };
    state.panel.menu = { status: 'IDLE', data: null, missing: false, error: null };
    state.panel.slots = { status: 'IDLE', items: [], error: null };
    hidePanelFeedback($('#ordersFeedback'));
    hidePanelFeedback($('#menuFeedback'));
    hidePanelFeedback($('#slotFeedback'));
    renderPanel();
    loadPanelOrders();
    loadPanelMenu();
    loadPanelSlots();
  }

  /* ----- Pedidos ----- */

  function renderPanelStats() {
    const host = $('#panelStats');
    if (!host) return;

    const ordersState = state.panel.orders;
    const ready = ordersState.status === 'SUCCESS';
    const items = ready ? ordersState.items : [];
    let pending = 0;
    let readyCount = 0;
    let delivered = 0;

    items.forEach((o) => {
      if (o.status === 'PENDING' || o.status === 'PREPARING') pending += 1;
      else if (o.status === 'READY' || o.status === 'PAID') readyCount += 1;
      else if (o.status === 'DELIVERED') delivered += 1;
    });

    const cards = [
      ['Pedidos', ready ? ordersState.totalItems : '—'],
      ['Pendientes', ready ? pending : '—'],
      ['Listos', ready ? readyCount : '—'],
      ['Entregados', ready ? delivered : '—'],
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
    const publicId = o.order_public_id;
    const shortId = shortUuid(publicId);
    const email = (o.customer && o.customer.email) || 'Cliente';
    const pickup = shortTime(o.slot && o.slot.time);
    const created = formatClockTime(o.created_at);
    const statusLabel = ORDER_STATUS_LABELS[o.status] || o.status;
    const transitions = ORDER_TRANSITIONS[o.status] || [];

    let control;
    if (transitions.length) {
      control = `
        <label class="visually-hidden" for="status-${esc(publicId)}">Estado del pedido ${esc(shortId)}</label>
        <select class="form-select form-select-sm status-select" id="status-${esc(publicId)}" data-order-status="${esc(publicId)}">
          <option value="" selected>${esc(statusLabel)}</option>
          ${transitions.map((next) => `
            <option value="${next}">${esc(next === 'CANCELLED' ? 'Cancelar pedido' : (ORDER_STATUS_LABELS[next] || next))}</option>
          `).join('')}
        </select>`;
    } else {
      control = `<span class="pill order-status-pill" data-status="${esc(o.status)}">${esc(statusLabel)}</span>`;
    }

    return `
      <div class="order-row" data-status="${esc(o.status)}">
        <div class="order-main">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <span class="pill" title="${esc(publicId)}">#${esc(shortId)}</span>
            <strong>${esc(email)}</strong>
          </div>
          <div class="small text-muted mt-1">
            Recogida ${esc(pickup)}${created ? ` · Creado ${esc(created)}` : ''}
          </div>
        </div>
        <div class="order-side">
          <span class="order-total">${formatMoney(o.total)}</span>
          ${control}
        </div>
      </div>`;
  }

  function renderOrders() {
    const host = $('#ordersList');
    const count = $('#ordersCount');
    const ordersState = state.panel.orders;

    if (ordersState.status === 'IDLE' || ordersState.status === 'LOADING') {
      if (count) count.textContent = 'Cargando…';
      if (host) host.innerHTML = '<p class="small text-muted mb-0">Cargando pedidos…</p>';
      return;
    }

    if (ordersState.status === 'ERROR') {
      if (count) count.textContent = '—';
      if (host) host.innerHTML = '';
      setPanelFeedback($('#ordersFeedback'), ordersState.error || 'No pudimos cargar los pedidos.', 'orders');
      return;
    }

    const items = ordersState.items || [];
    if (count) count.textContent = `${ordersState.totalItems} pedido${ordersState.totalItems === 1 ? '' : 's'}`;
    if (!host) return;

    if (!items.length) {
      host.innerHTML = '<p class="small text-muted mb-0">No hay pedidos para esta fecha.</p>';
      return;
    }

    host.innerHTML = items.map(orderRow).join('');
  }

  async function loadPanelOrders() {
    const date = state.panel.date;
    hidePanelFeedback($('#ordersFeedback'));
    state.panel.orders = { status: 'LOADING', items: [], totalItems: 0, error: null };
    renderOrders();
    renderPanelStats();

    try {
      const data = await api.adminGetOrders({ date, page: 1, pageSize: 100 });
      if (state.panel.date !== date) return;
      const items = Array.isArray(data && data.items) ? data.items : [];
      const total = data && data.total_items != null ? Number(data.total_items) : items.length;
      state.panel.orders = { status: 'SUCCESS', items, totalItems: total, error: null };
    } catch (err) {
      if (state.panel.date !== date) return;
      state.panel.orders = {
        status: 'ERROR',
        items: [],
        totalItems: 0,
        error: adminErrorMessage(err, 'No pudimos cargar los pedidos.'),
      };
    }

    renderOrders();
    renderPanelStats();
  }

  async function updateOrderStatus(publicId, nextStatus, selectEl) {
    if (selectEl) selectEl.disabled = true;
    hidePanelFeedback($('#ordersFeedback'));

    try {
      await api.adminUpdateOrderStatus(publicId, nextStatus);
      const order = state.panel.orders.items.find((o) => o.order_public_id === publicId);
      if (order) order.status = nextStatus;
      renderOrders();
      renderPanelStats();
      if (nextStatus === 'CANCELLED') {
        loadPanelSlots();
        reloadPublicSlots();
      }
    } catch (err) {
      if (selectEl && selectEl.isConnected) {
        selectEl.disabled = false;
        selectEl.value = '';
      }
      setPanelFeedback($('#ordersFeedback'), adminErrorMessage(err, 'No pudimos actualizar el estado.'), null);
    }
  }

  /* ----- Menú del día ----- */

  function renderPanelMenu() {
    const host = $('#menuEditor');
    const publishedPill = $('#menuPublishedLabel');
    const menu = state.panel.menu;

    if (publishedPill) {
      if (menu.status === 'SUCCESS' && menu.data) {
        publishedPill.textContent = menu.data.is_published ? 'Publicado' : 'Borrador';
      } else if (menu.status === 'MISSING') {
        publishedPill.textContent = 'Sin menú';
      } else if (menu.status === 'IDLE' || menu.status === 'LOADING') {
        publishedPill.textContent = 'Cargando…';
      } else {
        publishedPill.textContent = '—';
      }
    }

    if (menu.status === 'ERROR') {
      setPanelFeedback($('#menuFeedback'), menu.error || 'No pudimos cargar el menú.', 'menu');
    }
    if (!host) return;

    if (menu.status === 'IDLE' || menu.status === 'LOADING') {
      host.innerHTML = '<p class="small text-muted mb-0">Cargando menú…</p>';
      return;
    }
    if (menu.status === 'ERROR') {
      host.innerHTML = '';
      return;
    }

    const data = menu.status === 'SUCCESS' ? menu.data : null;
    const missing = menu.status === 'MISSING' || !data;
    const menuItems = data && Array.isArray(data.items) ? data.items : [];
    const byId = new Map(menuItems.map((item) => [Number(item.product_id), item]));
    const ids = [];
    state.catalog.forEach((_, id) => ids.push(Number(id)));
    menuItems.forEach((item) => {
      const id = Number(item.product_id);
      if (!ids.includes(id)) ids.push(id);
    });

    if (!ids.length) {
      host.innerHTML = `
        <p class="small text-muted mb-0">
          No hay menú para esta fecha y aún no se ha cargado el catálogo de productos.
          <button type="button" class="btn btn-sm btn-link p-0 ms-1 align-baseline" data-retry="catalog">Reintentar</button>
        </p>`;
      return;
    }

    const isPublished = missing ? true : !!data.is_published;
    const rows = ids.map((id) => {
      const item = byId.get(id);
      const cat = state.catalog.get(id);
      const name = (item && item.name) || (cat && cat.name) || `Producto ${id}`;
      const basePrice = item ? Number(item.base_price) : (cat ? Number(cat.base_price) : 0);
      const included = !!item;
      const stock = item && item.stock_limit != null ? item.stock_limit : 10;
      const override = item && item.price_override != null ? item.price_override : '';
      return `
        <div class="menu-row" data-product-id="${esc(id)}">
          <div class="form-check">
            <input class="form-check-input" type="checkbox" id="menu-inc-${esc(id)}" data-menu-include${included ? ' checked' : ''}>
            <label class="form-check-label" for="menu-inc-${esc(id)}">
              <strong>${esc(name)}</strong>
              <span class="small text-muted d-block">Base: ${formatMoney(basePrice)}</span>
            </label>
          </div>
          <div class="menu-fields">
            <div>
              <label class="visually-hidden" for="menu-stock-${esc(id)}">Stock de ${esc(name)}</label>
              <input class="form-control form-control-sm" type="number" min="0" step="1"
                     id="menu-stock-${esc(id)}" data-menu-stock value="${esc(stock)}" placeholder="Stock" title="Stock máximo">
            </div>
            <div>
              <label class="visually-hidden" for="menu-price-${esc(id)}">Precio del día de ${esc(name)}</label>
              <input class="form-control form-control-sm" type="number" min="0.01" step="0.01"
                     id="menu-price-${esc(id)}" data-menu-price value="${esc(override)}" placeholder="Precio base" title="Precio del día (opcional)">
            </div>
          </div>
        </div>`;
    }).join('');

    host.innerHTML = `
      ${missing ? '<p class="small text-muted">No existe menú para esta fecha. Selecciona productos y guarda para crearlo.</p>' : ''}
      <div class="menu-rows">${rows}</div>
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mt-3">
        <div class="form-check form-switch mb-0">
          <input class="form-check-input" type="checkbox" role="switch" id="menuPublished"${isPublished ? ' checked' : ''}>
          <label class="form-check-label small" for="menuPublished" id="menuPublishedText">${isPublished ? 'Publicado' : 'Borrador'}</label>
        </div>
        <button type="button" class="btn btn-caretto btn-sm" id="saveMenuBtn">Guardar menú</button>
      </div>`;
  }

  async function loadPanelMenu() {
    const date = state.panel.date;
    hidePanelFeedback($('#menuFeedback'));
    state.panel.menu = { status: 'LOADING', data: null, missing: false, error: null };
    renderPanelMenu();

    try {
      const data = await api.adminGetMenu(date);
      if (state.panel.date !== date) return;
      rememberCatalog(data && data.items);
      state.panel.menu = { status: 'SUCCESS', data, missing: false, error: null };
    } catch (err) {
      if (state.panel.date !== date) return;
      if (err instanceof ApiError && err.status === 404 && err.code === 'MENU_NOT_FOUND') {
        state.panel.menu = { status: 'MISSING', data: null, missing: true, error: null };
      } else {
        state.panel.menu = {
          status: 'ERROR',
          data: null,
          missing: false,
          error: adminErrorMessage(err, 'No pudimos cargar el menú.'),
        };
      }
    }

    renderPanelMenu();
  }

  async function savePanelMenu() {
    const date = state.panel.date;
    const rows = $$('#menuEditor .menu-row');
    const items = [];

    for (const row of rows) {
      const include = row.querySelector('[data-menu-include]');
      if (!include || !include.checked) continue;

      const productId = Number(row.dataset.productId);
      const stockEl = row.querySelector('[data-menu-stock]');
      const priceEl = row.querySelector('[data-menu-price]');
      const stockRaw = String((stockEl && stockEl.value) || '').trim();
      const stock = Number(stockRaw);
      if (!stockRaw || !Number.isInteger(stock) || stock < 0) {
        setPanelFeedback($('#menuFeedback'), 'Revisa el stock: debe ser un entero mayor o igual a 0.', null);
        if (stockEl) stockEl.focus();
        return;
      }

      let priceOverride = null;
      const priceRaw = String((priceEl && priceEl.value) || '').trim();
      if (priceRaw !== '') {
        const price = Number(priceRaw);
        if (!Number.isFinite(price) || price <= 0) {
          setPanelFeedback($('#menuFeedback'), 'Revisa el precio del día: debe ser mayor a 0.', null);
          if (priceEl) priceEl.focus();
          return;
        }
        priceOverride = Number(price.toFixed(2));
      }

      items.push({ product_id: productId, stock_limit: stock, price_override: priceOverride });
    }

    const publishedEl = $('#menuPublished');
    const isPublished = !!(publishedEl && publishedEl.checked);
    const btn = $('#saveMenuBtn');

    hidePanelFeedback($('#menuFeedback'));
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Guardando…';
    }

    try {
      const data = await api.adminReplaceMenu(date, { is_published: isPublished, items });
      if (state.panel.date !== date) return;
      rememberCatalog(data && data.items);
      state.panel.menu = { status: 'SUCCESS', data, missing: false, error: null };
      renderPanelMenu();
      reloadPublicData();
    } catch (err) {
      if (state.panel.date !== date) return;
      setPanelFeedback($('#menuFeedback'), adminErrorMessage(err, 'No pudimos guardar el menú.'), null);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Guardar menú';
      }
    }
  }

  /* ----- Horarios de recogida ----- */

  function slotRow(s) {
    const id = Number(s.slot_id);
    const time = shortTime(s.time);
    const blocked = !!s.is_blocked;
    const current = Number(s.current_orders || 0);
    const max = Number(s.max_capacity || 0);

    return `
      <div class="slot-row${blocked ? ' is-blocked' : ''}" data-slot-id="${esc(id)}">
        <div class="slot-row-main">
          <strong>${esc(time)}</strong>
          <span class="small text-muted">${current} / ${max} pedidos</span>
          ${blocked ? '<span class="pill">Bloqueado</span>' : ''}
        </div>
        <div class="slot-row-actions">
          <label class="visually-hidden" for="slot-cap-${esc(id)}">Capacidad de ${esc(time)}</label>
          <input class="form-control form-control-sm slot-capacity" type="number" min="0" step="1"
                 id="slot-cap-${esc(id)}" data-slot-capacity="${esc(id)}" value="${esc(max)}">
          <button type="button" class="btn btn-sm ${blocked ? 'btn-caretto' : 'btn-caretto-outline'}"
                  data-slot-toggle="${esc(id)}">${blocked ? 'Desbloquear' : 'Bloquear'}</button>
        </div>
      </div>`;
  }

  function renderSlots() {
    const host = $('#slotList');
    const summary = $('#slotSummary');
    const resetBtn = $('#resetSlots');
    const slotsState = state.panel.slots;

    if (slotsState.status === 'IDLE' || slotsState.status === 'LOADING') {
      if (host) host.innerHTML = '<p class="small text-muted mb-0">Cargando horarios…</p>';
      if (summary) summary.textContent = '';
      if (resetBtn) resetBtn.disabled = true;
      return;
    }

    if (slotsState.status === 'ERROR') {
      if (host) host.innerHTML = '';
      if (summary) summary.textContent = '';
      if (resetBtn) resetBtn.disabled = true;
      setPanelFeedback($('#slotFeedback'), slotsState.error || 'No pudimos cargar los horarios.', 'slots');
      return;
    }

    const items = slotsState.items || [];
    if (host) {
      host.innerHTML = items.length
        ? items.map(slotRow).join('')
        : '<p class="small text-muted mb-0">No hay horarios de recogida para esta fecha.</p>';
    }

    const blocked = items.filter((s) => s.is_blocked).length;
    if (summary) {
      summary.textContent = `${blocked} de ${items.length} ${items.length === 1 ? 'franja bloqueada' : 'franjas bloqueadas'}.`;
    }
    if (resetBtn) resetBtn.disabled = blocked === 0;
  }

  async function loadPanelSlots() {
    const date = state.panel.date;
    hidePanelFeedback($('#slotFeedback'));
    state.panel.slots = { status: 'LOADING', items: [], error: null };
    renderSlots();

    try {
      const data = await api.adminGetPickupSlots(date);
      if (state.panel.date !== date) return;
      state.panel.slots = { status: 'SUCCESS', items: Array.isArray(data) ? data : [], error: null };
    } catch (err) {
      if (state.panel.date !== date) return;
      state.panel.slots = {
        status: 'ERROR',
        items: [],
        error: adminErrorMessage(err, 'No pudimos cargar los horarios.'),
      };
    }

    renderSlots();
  }

  function reloadPublicSlots() {
    state.slotsState = 'IDLE';
    loadSlots();
  }

  async function updatePanelSlot(slotId, patch) {
    const id = Number(slotId);
    const row = $(`.slot-row[data-slot-id="${id}"]`);
    if (row) row.querySelectorAll('input, button').forEach((el) => { el.disabled = true; });
    hidePanelFeedback($('#slotFeedback'));

    try {
      const updated = await api.adminUpdatePickupSlot(slotId, patch);
      const idx = state.panel.slots.items.findIndex((s) => Number(s.slot_id) === id);
      if (idx >= 0) {
        const current = state.panel.slots.items[idx];
        state.panel.slots.items[idx] = updated && updated.slot_id != null
          ? updated
          : { ...current, ...patch };
      }
      renderSlots();
      reloadPublicSlots();
    } catch (err) {
      renderSlots();
      setPanelFeedback($('#slotFeedback'), adminErrorMessage(err, 'No pudimos actualizar la franja.'), 'slots');
    }
  }

  function togglePanelSlot(slotId) {
    const slot = state.panel.slots.items.find((s) => Number(s.slot_id) === Number(slotId));
    if (!slot) return;
    updatePanelSlot(slotId, { is_blocked: !slot.is_blocked });
  }

  async function unlockAllSlots() {
    const blocked = state.panel.slots.items.filter((s) => s.is_blocked);
    if (!blocked.length) return;

    const resetBtn = $('#resetSlots');
    if (resetBtn) resetBtn.disabled = true;
    hidePanelFeedback($('#slotFeedback'));

    try {
      for (const slot of blocked) {
        await api.adminUpdatePickupSlot(slot.slot_id, { is_blocked: false });
      }
      await loadPanelSlots();
      reloadPublicSlots();
    } catch (err) {
      await loadPanelSlots();
      setPanelFeedback($('#slotFeedback'), adminErrorMessage(err, 'No pudimos desbloquear todas las franjas.'), 'slots');
    }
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
    if (route === 'panel') {
      renderPanel();
      // Si el servidor aún está despertando (E6-05), onServerReady() carga el panel.
      if (state.server.status === 'READY') {
        loadPanelOrders();
        loadPanelMenu();
        loadPanelSlots();
      }
    }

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

      const retryServer = event.target.closest('#serverRetryBtn');
      if (retryServer) {
        waitForServer({ manual: true });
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

      const retry = event.target.closest('[data-retry]');
      if (retry) {
        if (state.server.status !== 'READY') { waitForServer({ manual: true }); return; }
        const kind = retry.dataset.retry;
        if (kind === 'orders') loadPanelOrders();
        else if (kind === 'menu') loadPanelMenu();
        else if (kind === 'slots') loadPanelSlots();
        else if (kind === 'catalog') {
          state.menuState = 'IDLE';
          loadMenu();
          loadPanelMenu();
        }
        return;
      }

      const saveMenu = event.target.closest('#saveMenuBtn');
      if (saveMenu) { savePanelMenu(); return; }

      const slotToggle = event.target.closest('[data-slot-toggle]');
      if (slotToggle) { togglePanelSlot(slotToggle.dataset.slotToggle); return; }

      const resetSlots = event.target.closest('#resetSlots');
      if (resetSlots) { unlockAllSlots(); return; }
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

      if (target.matches('#panelDateInput')) {
        changePanelDate(target.value);
        return;
      }

      const status = target.closest('[data-order-status]');
      if (status) {
        const publicId = status.dataset.orderStatus;
        const nextStatus = status.value;
        if (!nextStatus) return;
        const order = state.panel.orders.items.find((o) => o.order_public_id === publicId);
        if (!order) return;
        if (nextStatus === 'CANCELLED') {
          const ok = window.confirm('¿Cancelar este pedido? Se liberará su cupo en el horario.');
          if (!ok) {
            status.value = '';
            return;
          }
        }
        updateOrderStatus(publicId, nextStatus, status);
        return;
      }

      const published = target.closest('#menuPublished');
      if (published) {
        const text = published.checked ? 'Publicado' : 'Borrador';
        const label = $('#menuPublishedText');
        if (label) label.textContent = text;
        const pill = $('#menuPublishedLabel');
        if (pill) pill.textContent = text;
        return;
      }

      const capacity = target.closest('[data-slot-capacity]');
      if (capacity) {
        const slotId = Number(capacity.dataset.slotCapacity);
        const slot = state.panel.slots.items.find((s) => Number(s.slot_id) === slotId);
        if (!slot) return;
        const raw = String(capacity.value || '').trim();
        const value = Number(raw);
        if (!raw || !Number.isInteger(value) || value < 0) {
          capacity.value = slot.max_capacity;
          setPanelFeedback($('#slotFeedback'), 'La capacidad debe ser un número entero mayor o igual a 0.', null);
          return;
        }
        if (value === Number(slot.max_capacity)) return;
        updatePanelSlot(slotId, { max_capacity: value });
      }
    });

    window.addEventListener('caretto:customer-session-expired', () => {
      const emailEl = $('#orderEmail');
      resetOtpUi();
      const email = ((emailEl && emailEl.value) || '').trim();
      if (validEmail(email)) {
        const status = $('#otpStatus');
        if (status) status.textContent = 'Tu verificación expiró. Solicita un nuevo código.';
      }
      syncOtpVisibility();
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

    const logout = $('#logoutBtn');
    if (logout) {
      logout.addEventListener('click', () => window.CarettoAuth?.logout());
    }

    window.addEventListener('hashchange', showRoute);
  }

  /* ===================== Cotización (Formspree) ===================== */

  // Formspree real: https://formspree.io/f/<ID>. TU_ID_AQUI es el placeholder
  // que viene en index.html hasta que el cliente entregue su ID.
  function formspreeActionValid(action) {
    try {
      const url = new URL(action, window.location.href);
      if (url.protocol !== 'https:' || url.hostname !== 'formspree.io') return false;
      const match = url.pathname.match(/^\/f\/([^/]+)\/?$/);
      if (!match) return false;
      const id = match[1];
      return id !== 'TU_ID_AQUI' && /^[A-Za-z0-9_-]{4,}$/.test(id);
    } catch (err) {
      return false;
    }
  }

  /**
   * Modal del footer: envía el formulario a Formspree sin recargar la
   * página. Si Formspree no está configurado (TU_ID_AQUI) no se envía
   * nada; si la red falla, se muestra el mensaje de error en rojo.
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

      if (!formspreeActionValid(form.action)) {
        setFeedback('El formulario de cotización aún no está configurado. Escríbenos a contacto@caretto.com.', 'text-danger');
        return;
      }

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
    // E6-05: primero se verifica /health con reintentos; al quedar listo
    // onServerReady() carga el menú de hoy y las franjas de recogida.
    waitForServer();
  }

  init();
})();
