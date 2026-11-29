/* =========================================================
   Caretto · wireframe
   SPA de una página con rutas por hash y estado en localStorage.
   ========================================================= */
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

  const PRODUCTS = [
    { id: 'f1', group: 'fijo', name: 'Croissant', desc: 'Descripción de relleno del producto.', price: 0 },
    { id: 'f2', group: 'fijo', name: 'Pan artesano', desc: 'Descripción de relleno del producto.', price: 0 },
    { id: 'f3', group: 'fijo', name: 'Galleta de mantequilla', desc: 'Descripción de relleno del producto.', price: 0 },
    { id: 'f4', group: 'fijo', name: 'Café', desc: 'Descripción de relleno del producto.', price: 0 },
    { id: 'd1', group: 'dia', name: 'Tarta de fresa', desc: 'Descripción de relleno del producto.', price: 0 },
    { id: 'd2', group: 'dia', name: 'Tarta de chocolate', desc: 'Descripción de relleno del producto.', price: 0 },
    { id: 'd3', group: 'dia', name: 'Muffin de arándanos', desc: 'Descripción de relleno del producto.', price: 0 },
    { id: 'd4', group: 'dia', name: 'Pan de temporada', desc: 'Descripción de relleno del producto.', price: 0 }
  ];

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
  const todayISO = () => toISODate(new Date());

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
    custom: { step: 1, sub: 1, type: '', detailDone: false, details: {} }
  };

  const getProduct = (id) => PRODUCTS.find((p) => p.id === id);
  const isActive = (id) => state.availability[id] !== false;
  const cartEntries = () => Object.keys(state.cart)
    .map((id) => ({ product: getProduct(id), qty: state.cart[id] }))
    .filter((e) => e.product && e.qty > 0);
  const cartCount = () => cartEntries().reduce((n, e) => n + e.qty, 0);
  const cartTotal = () => cartEntries().reduce((n, e) => n + e.qty * Number(e.product.price || 0), 0);

  function persistCart() { saveJSON(LS.cart, state.cart); }

  function changeQty(id, delta) {
    const product = getProduct(id);
    if (!product) return;
    if (delta > 0 && !isActive(id)) return;
    const next = Math.max(0, (state.cart[id] || 0) + delta);
    if (next === 0) delete state.cart[id];
    else state.cart[id] = next;
    persistCart();
    renderProducts();
    renderCart();
  }

  /* ===================== Inicio ===================== */

  function renderHomeMenu() {
    const host = $('#homeMenu');
    if (!host) return;
    host.innerHTML = PRODUCTS.filter((p) => p.group === 'dia').map((p) => {
      const active = isActive(p.id);
      return `
        <div class="col-6 col-lg-3">
          <div class="wf-card h-100${active ? '' : ' opacity-75'}">
            <div class="ph-img home-thumb"><span>FOTO</span></div>
            <div class="wf-card-body d-flex flex-column">
              <h3 class="h6 mb-1">${esc(p.name)}</h3>
              <p class="small text-muted mb-2">${esc(p.desc)}</p>
              <div class="mt-auto d-flex justify-content-between align-items-center gap-2">
                <span class="price">${formatMoney(p.price)}</span>
                ${active
                  ? '<a href="#pedido" class="btn btn-wire-outline btn-sm">Pedir</a>'
                  : '<span class="wf-tag">No disponible</span>'}
              </div>
            </div>
          </div>
        </div>`;
    }).join('');

    const date = $('#homeDate');
    if (date) date.textContent = formatShortDate(todayISO());
  }

  /* ===================== Productos ===================== */

  function productCard(p) {
    const active = isActive(p.id);
    const qty = state.cart[p.id] || 0;
    let control;

    if (!active) {
      control = '<span class="wf-tag">No disponible</span>';
    } else if (qty > 0) {
      control = `
        <div class="qty" role="group" aria-label="Cantidad de ${esc(p.name)}">
          <button type="button" class="qty-btn" data-dec="${p.id}" aria-label="Quitar uno">−</button>
          <span class="qty-num">${qty}</span>
          <button type="button" class="qty-btn" data-inc="${p.id}" aria-label="Añadir uno">+</button>
        </div>`;
    } else {
      control = `<button type="button" class="btn btn-wire-outline btn-sm" data-inc="${p.id}">+ Añadir</button>`;
    }

    return `
      <div class="col-sm-6 col-xl-4">
        <article class="product-card wf-card h-100${active ? '' : ' is-off'}">
          <div class="ph-img"><span>IMAGEN</span></div>
          <div class="wf-card-body d-flex flex-column">
            <h3 class="h6 mb-1">${esc(p.name)}</h3>
            <p class="small text-muted mb-3">${esc(p.desc)}</p>
            <div class="mt-auto d-flex justify-content-between align-items-center gap-2">
              <span class="price">${formatMoney(p.price)}</span>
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
            <span class="cart-item-price">${formatMoney(product.price)} / ud.</span>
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
    if (checkout) checkout.disabled = entries.length === 0;
  }

  /* ===================== Horas ===================== */

  function refreshPickupOptions() {
    const sel = $('#pickupTime');
    if (!sel) return;
    const current = sel.value;
    sel.innerHTML = '<option value="">Elige una hora</option>' + SLOTS.map((s) => {
      const blocked = state.blocked.has(s);
      return `<option value="${s}"${blocked ? ' disabled' : ''}>${s}${blocked ? ' · bloqueado' : ''}</option>`;
    }).join('');
    if (current && !state.blocked.has(current)) sel.value = current;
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

  function checkout() {
    const entries = cartEntries();
    if (!entries.length) return;

    const delivery = $('#deliveryToggle').checked;
    let valid = true;
    let pickup = '';
    let windowId = '';

    if (delivery) {
      windowId = $('#deliveryWindow').value;
      const el = $('#deliveryWindow');
      if (!windowId) { el.classList.add('is-invalid'); valid = false; }
      else el.classList.remove('is-invalid');
    } else {
      pickup = $('#pickupTime').value;
      const el = $('#pickupTime');
      if (!pickup || state.blocked.has(pickup)) { el.classList.add('is-invalid'); valid = false; }
      else el.classList.remove('is-invalid');
    }
    if (!valid) return;

    const win = CONFIG.deliveryWindows.find((w) => w.id === windowId);
    const store = ordersStore();
    const order = {
      code: newOrderCode(store),
      customer: ($('#orderName').value || '').trim() || 'Cliente sin nombre',
      time: delivery && win ? win.start : pickup,
      mode: delivery ? 'delivery' : 'pickup',
      windowLabel: delivery && win ? win.label : '',
      items: entries.map((e) => ({ name: e.product.name, qty: e.qty, price: Number(e.product.price) || 0 })),
      total: cartTotal(),
      status: 'pendiente',
      createdAt: Date.now()
    };
    store.list.push(order);
    saveJSON(LS.orders, store);

    state.confirmation = { kind: 'normal', order };

    state.cart = {};
    persistCart();

    const toggle = $('#deliveryToggle');
    if (toggle) toggle.checked = false;
    const fields = $('#deliveryFields');
    if (fields) fields.hidden = true;
    const pickupWrap = $('#pickupWrap');
    if (pickupWrap) pickupWrap.hidden = false;
    const pickupSel = $('#pickupTime');
    if (pickupSel) { pickupSel.value = ''; pickupSel.classList.remove('is-invalid'); }
    const winSel = $('#deliveryWindow');
    if (winSel) { winSel.value = ''; winSel.classList.remove('is-invalid'); }
    const name = $('#orderName');
    if (name) name.value = '';

    renderProducts();
    renderCart();
    location.hash = '#confirmacion';
  }

  /* ===================== Pedidos del panel ===================== */

  function seedOrders() {
    return [
      {
        code: 'C-1041', customer: 'Cliente 01', time: '12:30', mode: 'pickup', windowLabel: '',
        items: [{ name: 'Croissant', qty: 2, price: 0 }, { name: 'Tarta de fresa', qty: 1, price: 0 }],
        total: 0, status: 'pendiente'
      },
      {
        code: 'C-1042', customer: 'Cliente 02', time: '12:30', mode: 'pickup', windowLabel: '',
        items: [{ name: 'Pan artesano', qty: 1, price: 0 }, { name: 'Café', qty: 2, price: 0 }],
        total: 0, status: 'listo'
      },
      {
        code: 'C-1043', customer: 'Cliente 03', time: '13:00', mode: 'pickup', windowLabel: '',
        items: [{ name: 'Muffin de arándanos', qty: 4, price: 0 }],
        total: 0, status: 'pendiente'
      },
      {
        code: 'C-1044', customer: 'Cliente 04', time: '14:30', mode: 'delivery', windowLabel: '14:00 – 16:00',
        items: [{ name: 'Tarta de chocolate', qty: 1, price: 0 }],
        total: 0, status: 'pendiente'
      },
      {
        code: 'C-1045', customer: 'Cliente 05', time: '18:00', mode: 'pickup', windowLabel: '',
        items: [{ name: 'Galleta de mantequilla', qty: 6, price: 0 }],
        total: 0, status: 'entregado'
      },
      {
        code: 'C-1046', customer: 'Cliente 06', time: '19:00', mode: 'pickup', windowLabel: '',
        items: [{ name: 'Pan de temporada', qty: 1, price: 0 }, { name: 'Tarta de fresa', qty: 1, price: 0 }],
        total: 0, status: 'listo'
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
        <div class="wf-card">
          <div class="wf-card-body text-center py-5">
            <h1 class="h4">No hay ningún pedido reciente</h1>
            <p class="text-muted small">Vuelve al menú para empezar un pedido o una solicitud.</p>
            <a href="#inicio" class="btn btn-wire">Ir al inicio</a>
          </div>
        </div>`;
      return;
    }

    if (data.kind === 'normal') renderNormalConfirmation(host, data.order);
    else renderCustomConfirmation(host, data.request);
  }

  function renderNormalConfirmation(host, order) {
    const isDelivery = order.mode === 'delivery';
    const lines = order.items.map((item) => `
      <li class="d-flex justify-content-between gap-3 py-2 border-bottom">
        <span>${item.qty} × ${esc(item.name)}</span>
        <span class="summary-total">${formatMoney((Number(item.price) || 0) * item.qty)}</span>
      </li>`).join('');

    host.innerHTML = `
      <div class="confirm-head">
        <div class="confirm-mark" aria-hidden="true">✓</div>
        <div>
          <span class="wf-label">Confirmación</span>
          <h1 class="h3 mb-1">Pedido confirmado</h1>
          <div class="d-flex flex-wrap gap-2 align-items-center">
            <span class="confirm-code">${esc(order.code)}</span>
            <span class="wf-tag">Pedido normal</span>
            <span class="wf-tag">${isDelivery ? 'Envío (excepción)' : 'Recogida en tienda'}</span>
          </div>
        </div>
      </div>

      <div class="wf-card mb-3">
        <div class="wf-card-header">Resumen del pedido</div>
        <div class="wf-card-body">
          <div class="d-flex justify-content-between small mb-2">
            <span>Cliente</span><strong>${esc(order.customer)}</strong>
          </div>
          <div class="d-flex justify-content-between small mb-3">
            <span>${isDelivery ? 'Franja de envío' : 'Hora de recogida'}</span>
            <strong>${isDelivery ? esc(order.windowLabel) : esc(order.time)}</strong>
          </div>
          <ul class="list-unstyled mb-3">${lines}</ul>
          <div class="d-flex justify-content-between align-items-center">
            <span class="wf-label">Total</span>
            <strong class="summary-total">${formatMoney(order.total)}</strong>
          </div>
        </div>
      </div>

      <div class="next-step mb-4">
        <h2 class="h6">Siguiente paso</h2>
        <p class="small mb-0">${isDelivery
          ? `Te llamaremos para confirmar el envío en la franja ${esc(order.windowLabel)} y el coste. El envío solo se acepta en casos excepcionales.`
          : `Tu pedido estará listo a las ${esc(order.time)}. Pasa a recogerlo por la tienda dentro del horario de 12:00 a 20:00.`}</p>
      </div>

      <div class="d-flex flex-wrap gap-2">
        <a href="#inicio" class="btn btn-wire">Volver al inicio</a>
        <a href="#pedido" class="btn btn-wire-outline">Hacer otro pedido</a>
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
          <span class="wf-label">Solicitud enviada</span>
          <h1 class="h3 mb-1">Hemos recibido tu encargo</h1>
          <div class="d-flex flex-wrap gap-2 align-items-center">
            <span class="confirm-code">${esc(request.code)}</span>
            <span class="wf-tag">Pedido personalizado</span>
          </div>
        </div>
      </div>

      <div class="wf-card mb-3">
        <div class="wf-card-header">Resumen de la solicitud</div>
        <div class="wf-card-body">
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
        <a href="#inicio" class="btn btn-wire">Volver al inicio</a>
        <a href="#personalizado" class="btn btn-wire-outline">Hacer otra solicitud</a>
      </div>`;
  }

  /* ===================== Pedido personalizado ===================== */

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
        <span class="wf-tag">Detalle completo</span>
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
    let ok = true;

    const occasion = $('#cOccasion');
    if (!occasion.value) { occasion.classList.add('is-invalid'); ok = false; }
    else occasion.classList.remove('is-invalid');

    const people = $('#cPeople');
    if (!people.value || Number(people.value) < 1) { people.classList.add('is-invalid'); ok = false; }
    else people.classList.remove('is-invalid');

    return ok;
  }

  function validateStep3() {
    let ok = true;
    const mode = document.querySelector('input[name="cMode"]:checked').value;
    const min = addDaysISO(todayISO(), CONFIG.minCustomDays);

    const date = $('#cDate');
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
    if (!accept.checked) {
      accept.classList.add('is-invalid');
      return;
    }
    accept.classList.remove('is-invalid');

    const request = collectCustom();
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
    const mode = o.mode === 'delivery'
      ? `Envío · ${esc(o.windowLabel || '')}`
      : 'Recogida';
    const items = (o.items || []).map((i) => `${i.qty} × ${esc(i.name)}`).join(' · ');
    const id = `status-${o.code}`;

    return `
      <div class="order-row" data-status="${esc(o.status)}">
        <div class="order-main">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <span class="wf-tag">${esc(o.code)}</span>
            <strong>${esc(o.customer)}</strong>
            <span class="wf-tag">${mode}</span>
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

  const ROUTES = ['inicio', 'pedido', 'personalizado', 'confirmacion', 'login', 'panel'];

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
    if (route === 'personalizado') { prepareCustom(); syncCustomDelivery(); }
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

    const deliveryToggle = $('#deliveryToggle');
    if (deliveryToggle) {
      deliveryToggle.addEventListener('change', () => {
        const on = deliveryToggle.checked;
        const fields = $('#deliveryFields');
        const pickupWrap = $('#pickupWrap');
        if (fields) fields.hidden = !on;
        if (pickupWrap) pickupWrap.hidden = on;
        const pickup = $('#pickupTime');
        const win = $('#deliveryWindow');
        if (pickup) pickup.classList.remove('is-invalid');
        if (win) win.classList.remove('is-invalid');
      });
    }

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

    const loginForm = $('#loginForm');
    if (loginForm) {
      loginForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const user = $('#loginUser');
        const pass = $('#loginPass');
        const error = $('#loginError');

        if (!user.value.trim() || !pass.value) {
          showFeedback(error);
          user.classList.add('is-invalid');
          pass.classList.add('is-invalid');
          return;
        }

        hideFeedback(error);
        user.classList.remove('is-invalid');
        pass.classList.remove('is-invalid');
        try { sessionStorage.setItem(LS.auth, '1'); } catch (err) { /* sin sesión */ }
        location.hash = '#panel';
      });
    }

    const logout = $('#logoutBtn');
    if (logout) {
      logout.addEventListener('click', () => {
        try { sessionStorage.removeItem(LS.auth); } catch (err) { /* sin sesión */ }
        location.hash = '#login';
      });
    }

    window.addEventListener('hashchange', showRoute);
  }

  /* ===================== Arranque ===================== */

  function init() {
    renderHomeMenu();
    renderProducts();
    renderCart();
    refreshPickupOptions();
    fillWindowSelect($('#deliveryWindow'));
    fillWindowSelect($('#cWindow'));
    initTypeCards();
    prepareCustom();
    setCustomStep(1, false);
    setSubStep(1);
    syncCustomDelivery();
    bindEvents();
    showRoute();
  }

  init();
})();
