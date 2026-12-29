// Presentación compartida. Los permisos siguen viniendo de buildNavForRole.
function uiIcon(name) {
  const paths = {
    home: '<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    fleet: '<path d="M3 5h12v12H3zM15 9h4l3 5v3h-7"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    maintenance: '<path d="M14 4a6 6 0 0 0-7 7l-4 7a2 2 0 0 0 3 3l7-7a6 6 0 0 0 7-7l-4 4-4-4z"/>',
    fuel: '<path d="M4 21V4h10v17M2 21h14M6 7h6v5H6zM14 10h3v7a2 2 0 0 0 4 0V8l-3-3"/>',
    purchase_orders: '<path d="M2 3h3l3 13h11l3-9H6"/><circle cx="9" cy="21" r="1"/><circle cx="19" cy="21" r="1"/>',
    documents: '<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 17h6"/>',
    flota: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>',
    stock: '<path d="m3 7 9-4 9 4v11l-9 4-9-4zM3 7l9 5 9-5M12 12v10M7 5l10 5"/>',
    costs: '<path d="M4 21V11h4v10M10 21V7h4v14M16 21V3h4v18"/>',
    more: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    alert: '<path d="m12 3 10 18H2zM12 9v5M12 17v1"/>',
    users: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 5a3 3 0 0 1 0 6M18 15a5 5 0 0 1 3 5"/>',
    workorders: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M8 10h8M8 14h8M8 18h5"/>',
    tires: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',
    suppliers: '<path d="M4 21V4h10v17M14 9h6v12M2 21h20M7 8h1M10 8h1M7 12h1M10 12h1M7 16h1M10 16h1M17 13h.01M17 17h.01"/>',
    assets: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 13h18M12 12v2"/>',
    config: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h9M17 18h3"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="18" r="2"/>',
    tiempos_panel: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
    auditor_panel: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 11l2 2 4-5"/>',
    chofer_panel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M3.5 10h17M12 14v7"/>',
    contador_panel: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h8"/>',
    tesoreria_panel: '<rect x="2" y="6" width="20" height="13" rx="2"/><circle cx="12" cy="12.5" r="3"/><path d="M5 9h.01M19 16h.01"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-4L3 10M3 4v6h6M4 13a8 8 0 0 0 14 4l3-3M21 20v-6h-6"/>',
    print: '<path d="M7 8V3h10v5M7 17H4V8h16v9h-3"/><path d="M7 14h10v7H7z"/>',
    edit: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
    pin: '<path d="M12 22s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  };
  const aliases = { proveedor_panel:'documents' };
  return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths[aliases[name]] || paths.dashboard}</svg>`;
}

function uiAllowed(page) {
  const modules = App.currentUser?.roleData?.modules || [];
  return modules.includes('all') || modules.includes(page);
}

function uiCloseMenu() {
  document.getElementById('app-shell')?.classList.remove('menu-open');
  document.querySelectorAll('[data-menu-toggle]').forEach(b => b.setAttribute('aria-expanded', 'false'));
}

function uiToggleMenu() {
  const open = document.getElementById('app-shell')?.classList.toggle('menu-open');
  document.querySelectorAll('[data-menu-toggle]').forEach(b => b.setAttribute('aria-expanded', String(!!open)));
  if (open) document.querySelector('.sidebar .nav-item:not([style*="display: none"])')?.focus();
}

function refreshModernNav() {
  const links = [...document.querySelectorAll('.sidebar .nav-item[data-page]')];
  links.forEach(link => {
    const label = link.querySelector('span:not(.nav-icon)')?.textContent || link.dataset.page;
    link.setAttribute('aria-label', label);
    link.title = label;
    link.setAttribute('role', 'button');
    link.tabIndex = 0;
    link.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); link.click(); } };
    const icon = link.querySelector('.nav-icon');
    if (icon) icon.innerHTML = uiIcon(link.dataset.page);
    if (link.dataset.page === App.currentPage) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const allowed = links.filter(l => l.style.display !== 'none');
  const preferred = ['home', 'fleet', 'flota', ...allowed.map(l => l.dataset.page)];
  const pages = [...new Set(preferred)].filter(p => allowed.some(l => l.dataset.page === p)).slice(0, 3);
  const bar = document.getElementById('mobile-nav');
  if (bar) bar.innerHTML = pages.map(page => {
    const label = {home:'Inicio', fleet:'Flota', flota:'En vivo', dashboard:'Resumen'}[page] || getPageTitle(page);
    return `<button type="button" class="${App.currentPage === page ? 'active' : ''}" ${App.currentPage === page ? 'aria-current="page"' : ''} onclick="navigate('${page}')">${uiIcon(page)}<span>${escapeHtml(label)}</span></button>`;
  }).join('') + `<button type="button" data-menu-toggle aria-controls="main-navigation" aria-expanded="false" onclick="uiToggleMenu()">${uiIcon('more')}<span>Más</span></button>`;
}

// ── Intro: el camión de Expreso Biletta cruza la pantalla al abrir la app ─────
// Reproduce los primeros 3 s de public/videos/camion-intro.mp4 a pantalla completa
// (silencioso) y se funde solo. Una vez por sesión del navegador; se puede saltar
// con un clic o con Escape; se omite si el sistema pide menos animaciones o si
// el navegador bloquea la reproducción automática.
function uiVideoIntro() {
  if (document.getElementById('video-intro')) return;
  try { if (sessionStorage.getItem('fleetos-intro')) return; } catch (_) {}
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.createElement('div');
  layer.id = 'video-intro';
  layer.className = 'video-intro';
  layer.innerHTML = `
    <video class="video-intro-media" src="/videos/camion-intro.mp4" muted playsinline autoplay preload="auto" aria-label="Camión de Expreso Biletta en ruta"></video>
    <button type="button" class="video-intro-skip">Saltar ›</button>`;
  document.body.appendChild(layer);
  const video = layer.querySelector('video');
  let closing = false;
  const close = () => {
    if (closing) return; closing = true;
    try { sessionStorage.setItem('fleetos-intro', '1'); } catch (_) {}
    layer.classList.add('is-leaving');
    setTimeout(() => layer.remove(), 650);
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  layer.addEventListener('click', close);
  // Se muestra 3 segundos del video (el clip dura 8) y se funde.
  const INTRO_SEGUNDOS = 3;
  video.addEventListener('timeupdate', () => { if (video.currentTime >= INTRO_SEGUNDOS) close(); });
  video.addEventListener('ended', close);
  video.addEventListener('error', close);
  video.addEventListener('playing', () => layer.classList.add('is-playing'), { once: true });
  const p = video.play();
  if (p && p.catch) p.catch(close);   // autoplay bloqueado → no molestar
  setTimeout(close, 7000);            // red de seguridad si el video no arranca
}

// Patente dibujada como la chapa: Mercosur (AB123CD) blanca con franja azul y
// la anterior (ABC123) negra. Lo que no tiene formato de patente (un código
// interno de autoelevador, un "—") se muestra como texto común.
function uiPatente(plate) {
  const texto = String(plate ?? '').trim();
  const limpia = texto.toUpperCase().replace(/[\s.-]/g, '');
  const mercosur = limpia.match(/^([A-Z]{2})(\d{3})([A-Z]{2})$/);
  const anterior = limpia.match(/^([A-Z]{3})(\d{3})$/);
  if (!mercosur && !anterior) return `<span class="sin-chapa">${escapeHtml(texto || '—')}</span>`;
  return `<span class="chapa${mercosur ? '' : ' chapa-anterior'}">${(mercosur || anterior).slice(1).join(' ')}</span>`;
}

// "INT-01, INT-04, INT-07 y 2 más"
function uiResumirLista(valores, max = 3) {
  const unicos = [...new Set(valores.filter(x => x && x !== '—'))];
  const resto = unicos.length - max;
  return unicos.slice(0, max).join(', ') + (resto > 0 ? ` y ${resto} más` : '');
}

function uiFechaHoy() {
  const hoy = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  return hoy.charAt(0).toUpperCase() + hoy.slice(1);
}

function uiHeading(title, subtitle) {
  return `<header class="overview-heading"><div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(subtitle)}</p></div></header>`;
}

// Toda la fila es el botón: en el celular se toca cualquier parte.
function uiAttentionRow(icon, title, detail, page, action, tone = 'danger') {
  return `<button type="button" class="attention-row" data-tone="${tone}" onclick="navigate('${page}')"><span class="attention-icon">${uiIcon(icon)}</span><span class="attention-texto"><strong>${escapeHtml(title)}</strong>${detail ? `<small>${escapeHtml(detail)}</small>` : ''}</span><span class="attention-accion">${escapeHtml(action)} <span aria-hidden="true">→</span></span></button>`;
}

// Una sola regla para "puede salir": estado mecánico, papeles al día y ningún
// aviso crítico abierto. Devuelve los motivos que lo impiden (vacío = puede).
function uiNoPuedeSalir(v) {
  const motivos = [];
  const estado = { taller: 'En taller', detenida: 'Detenida', inactiva: 'Inactiva' }[v.status];
  if (estado) motivos.push(estado);
  if (v.docs_vencidos?.length) motivos.push(`Vencido: ${v.docs_vencidos.join(', ')}`);
  if (v.ot_bloqueo) motivos.push(`Aviso crítico (${v.ot_bloqueo})`);
  return motivos;
}

// Todas las unidades que hoy no pueden salir, cada una con su motivo.
function _homeFueraDeServicio(vehiculos) {
  const paradas = vehiculos.map(v => ({ v, motivos: uiNoPuedeSalir(v) })).filter(x => x.motivos.length);
  if (!paradas.length) return '';
  const fila = ({ v, motivos }) => `<li>${uiPatente(v.plate)}<span><strong>${escapeHtml(v.code || '')}</strong><small>${escapeHtml([v.brand, v.model].filter(x => x && x !== '—').join(' '))}</small></span><em>${motivos.map(m => `<span>${escapeHtml(m)}</span>`).join('')}</em></li>`;
  const resto = paradas.slice(6);
  return `<section class="attention-panel"><h2>${paradas.length === 1 ? 'Una unidad no puede' : `${paradas.length} unidades no pueden`} salir hoy</h2><ul class="lista-unidades">${paradas.slice(0, 6).map(fila).join('')}</ul>${resto.length ? `<details class="lista-resto"><summary>Ver ${resto.length === 1 ? 'la otra' : `las otras ${resto.length}`}</summary><ul class="lista-unidades">${resto.map(fila).join('')}</ul></details>` : ''}</section>`;
}

// Filtros plegados en el celular. En la computadora el botón no existe. Se
// recuerda por pantalla: algunas se redibujan enteras con cada filtro.
const _filtrosAbiertos = new Set();
function uiFiltrosClase() { return `filtros${_filtrosAbiertos.has(App.currentPage) ? ' abiertos' : ''}`; }
function uiAlternarFiltros(btn) {
  const abierto = btn.closest('.filtros').classList.toggle('abiertos');
  _filtrosAbiertos[abierto ? 'add' : 'delete'](App.currentPage);
  btn.setAttribute('aria-expanded', abierto);
}

// Encabezado de columna que ordena: es un botón, así anda con teclado.
function uiThOrden(texto, accion, dir) {
  return `<button type="button" class="th-sort${dir ? ' activa' : ''}" onclick="${accion}">${texto}${dir ? `<span aria-hidden="true"> ${dir === 'asc' ? '↑' : '↓'}</span><span class="solo-lector">, ${dir === 'asc' ? 'ascendente' : 'descendente'}</span>` : ''}</button>`;
}
function uiBotonFiltros() { return `<button type="button" class="btn btn-secondary filtros-boton" aria-expanded="${_filtrosAbiertos.has(App.currentPage)}" onclick="uiAlternarFiltros(this)">Filtros</button>`; }
// "Filtros (2)": plegados, que igual se note que hay filtros puestos.
function uiContarFiltros(caja) {
  const btn = caja?.querySelector('.filtros-boton');
  if (!btn) return;
  const n = [...caja.querySelectorAll('select')].filter(s => s.selectedIndex > 0).length;
  btn.textContent = n ? `Filtros (${n})` : 'Filtros';
}

function renderModernHome() {
  const root = document.getElementById('page-home');
  if (!root) return;
  const modules = App.currentUser?.roleData?.modules || [];
  const pending = _homePendientes(modules);
  const maintenance = maintResumen();
  const vehiculos = App.data.vehicles || [];
  const veFlota = (uiAllowed('fleet') || uiAllowed('dashboard')) && App.currentUser?.role !== 'chofer' && vehiculos.length > 0;
  const operativas = vehiculos.filter(v => !uiNoPuedeSalir(v).length).length;
  const nombre = (App.currentUser?.name || '').split(' ')[0];
  // El título es el dato del día. Quien no ve la flota recibe su saludo.
  const titulo = veFlota
    ? `<h2><b>${operativas}</b> de ${vehiculos.length} unidades pueden salir hoy</h2>`
    : `<h2>Hola, ${escapeHtml(nombre)}</h2>`;
  const attention = pending.length
    ? `<section class="attention-panel"><h2>Para resolver</h2><div class="attention-lista">${pending.map(p => uiAttentionRow(p.nav, `${p.n} ${p.texto}`, p.detalle || '', p.nav, 'Ver', p.tone)).join('')}</div></section>`
    : '';
  const paradas = veFlota ? _homeFueraDeServicio(vehiculos) : '';
  const accesos = _homeAccesos(modules);
  root.innerHTML = `
    <section class="home-welcome"><div class="home-copy"><p>${escapeHtml(uiFechaHoy())}</p>${titulo}${uiAllowed('dashboard') ? '<button class="btn btn-primary" onclick="navigate(\'dashboard\')">Ver panel ejecutivo</button>' : ''}</div><figure class="home-truck"><video src="/videos/inicio-portada.mp4" poster="/images/portada-final.jpg" muted playsinline autoplay preload="auto" width="1280" height="720" aria-label="Camión de Expreso Biletta"></video></figure></section>
    ${attention || paradas ? `<div class="home-columnas${attention && paradas ? '' : ' una'}">${attention}${paradas}</div>` : ''}
    ${uiAllowed('maintenance') && !maintenance.disponible ? '<p class="card">No se pudieron cargar los planes. Los pendientes de mantenimiento no están confirmados.</p>' : ''}
    ${accesos.html ? `<section class="home-seccion${accesos.fueraDelMenu ? '' : ' solo-celular'}"><h2 class="section-title">Accesos</h2><div class="home-shortcuts">${accesos.html}</div></section>` : ''}
    ${App.currentUser?.role === 'dueno' ? '<section class="home-notifications"><div><strong>Alertas de velocidad en este dispositivo</strong><p>Llegan aunque la app esté cerrada. En iPhone, agregá primero FleetOS a la pantalla de inicio.</p></div><div class="home-notifications-actions"><button class="btn btn-secondary" id="btn-speed-alerts" onclick="enableSpeedAlerts()">Activar alertas de velocidad</button><button class="btn btn-secondary" id="btn-speed-test" onclick="probarNotificacion()" style="display:none" title="Manda una notificación de prueba a este dispositivo">Probar notificación</button></div></section>' : ''}`;
  if (App.currentUser?.role === 'dueno') _refreshSpeedAlertBtn();
  // El video se reproduce una sola vez y queda en el último cuadro.
  // Con "reducir movimiento" no se anima: se ve directamente el cuadro final (el poster).
  const hero = root.querySelector('.home-truck video');
  if (!hero) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { hero.removeAttribute('autoplay'); hero.pause(); return; }
}

// Etiquetas para transformar las tablas largas en tarjetas en pantallas chicas.
// Se recorren solo las filas propias: una celda puede traer otra tabla adentro.
function labelResponsiveTable(table) {
  if (!table || !table.tHead) return;
  const labels = [...table.tHead.querySelectorAll('th')].map(h => h.textContent.replace(/[⇅↑↓▲▼]|, (a|de)scendente/g, '').replace(/\s+/g, ' ').trim());
  [...table.tBodies].forEach(body => [...body.rows].forEach(row => [...row.cells].forEach((cell, i) => {
    if (cell.colSpan > 1 || cell.hasAttribute('data-label')) return;
    cell.dataset.label = labels[i] || '';
    // En la tarjeta del celular un dato sin cargar solo ocupa lugar.
    if (i > 0 && cell.textContent.trim() === '—') cell.classList.add('sin-dato');
  })));
  table.classList.add('responsive-records');
}

// Toda tabla de 5 columnas o más se ve como tarjetas en el celular. Se vigila el
// contenido porque muchas pantallas redibujan solo las filas al filtrar u ordenar.
// Quedan afuera las que ya tienen su propio formato (.table-cards y el auditor).
function uiLabelTables() {
  document.querySelectorAll('.page.active table').forEach(table => {
    if (table.matches('.table-cards, .lista-cel') || table.closest('#auditor-content') || !table.tHead) return;
    if (table.tHead.querySelectorAll('th').length >= 5) labelResponsiveTable(table);
    else table.classList.add('table-compact');
  });
}

// Une cada etiqueta con su campo y le da nombre a lo que solo tiene un símbolo:
// sin eso un lector de pantalla lee "campo de texto" y nada más.
let _uiIdCampo = 0;
function uiNombrarControles(raiz) {
  if (!raiz) return;
  raiz.querySelectorAll('label:not([for])').forEach(label => {
    if (label.querySelector('input, select, textarea')) return;
    const campos = 'input:not([type=hidden]), select, textarea';
    let x = label.nextElementSibling;
    while (x && !x.matches(campos) && !x.querySelector(campos) && x.tagName !== 'LABEL') x = x.nextElementSibling;
    const campo = !x || x.tagName === 'LABEL' ? null : x.matches(campos) ? x : x.querySelector(campos);
    if (!campo || campo.labels?.length || campo.hasAttribute('aria-label')) return;
    if (!campo.id) campo.id = `campo-${++_uiIdCampo}`;
    label.htmlFor = campo.id;
  });
  raiz.querySelectorAll('input:not([type=hidden]), select, textarea').forEach(x => {
    if (x.labels?.length || x.hasAttribute('aria-label') || x.hasAttribute('aria-labelledby')) return;
    const nombre = x.title || x.placeholder || (x.tagName === 'SELECT' && x.options[0]?.text);
    if (nombre) x.setAttribute('aria-label', nombre);
  });
  raiz.querySelectorAll('button').forEach(b => {
    if (!/^[✕×✖]$/.test(b.textContent.trim()) || b.hasAttribute('aria-label')) return;
    b.setAttribute('aria-label', b.title || 'Quitar');
  });
}

// Menú "⋯" de una fila. Va con posición fija para que no lo recorte la tabla.
function uiCloseRowMenus() {
  document.querySelectorAll('.row-menu:not([hidden])').forEach(menu => {
    menu.hidden = true;
    menu.previousElementSibling?.setAttribute('aria-expanded', 'false');
  });
}
function uiRowMenu(btn) {
  const menu = btn.nextElementSibling;
  const abrir = menu.hidden;
  uiCloseRowMenus();
  if (!abrir) return;
  menu.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  const r = btn.getBoundingClientRect();
  menu.dataset.top = r.top;
  const abajo = r.bottom + 4 + menu.offsetHeight;
  menu.style.left = Math.max(8, r.right - menu.offsetWidth) + 'px';
  menu.style.top = (abajo > window.innerHeight - 70 ? r.top - 4 - menu.offsetHeight : r.bottom + 4) + 'px';
  menu.querySelector('button')?.focus({ preventScroll: true });
}
document.addEventListener('click', e => { if (!e.target.closest?.('[aria-haspopup]')) uiCloseRowMenus(); });
// Se cierra al desplazar la página, pero solo si el botón de verdad se movió: el
// último envión del dedo no tiene que cerrar un menú recién abierto.
document.addEventListener('scroll', () => {
  const menu = document.querySelector('.row-menu:not([hidden])');
  if (menu && Math.abs(menu.previousElementSibling.getBoundingClientRect().top - Number(menu.dataset.top)) > 24) uiCloseRowMenus();
}, true);

document.addEventListener('DOMContentLoaded', () => {
  const main = document.querySelector('.main');
  if (!main) return;
  let pendiente = false;
  new MutationObserver(() => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; uiLabelTables(); uiNombrarControles(document.querySelector('.page.active')); uiNombrarControles(document.getElementById('modal-body')); });
  }).observe(document.getElementById('app-shell') || main, { childList: true, subtree: true });
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const abierto = document.querySelector('.row-menu:not([hidden])');
    if (abierto) { const btn = abierto.previousElementSibling; uiCloseRowMenus(); btn?.focus(); e.preventDefault(); return; }
  }
  if (e.key === 'Escape' && document.getElementById('app-shell')?.classList.contains('menu-open')) {
    uiCloseMenu();
    document.querySelector('[data-menu-toggle]')?.focus();
  }
});
