// ═══════════════════════════════════════════
//  FleetOS — Autenticación real con JWT
//  Gestión de sesión, roles, y carga inicial
// ═══════════════════════════════════════════


const DEFAULT_VEHICLE_TYPES_ROLES = ['tractor','camion','semirremolque','acoplado','utilitario','autoelevador','furgon','moto','otro'];
function _rolesNormalizeVehicleType(type) {
  const raw = String(type || '').trim().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, '_')
    .replace(/-/g, '_');
  const aliases = {
    semi: 'semirremolque',
    semirremolques: 'semirremolque',
    semi_remolque: 'semirremolque',
    acoplados: 'acoplado',
    auto_elevador: 'autoelevador',
    autoelevadores: 'autoelevador',
    montacargas: 'autoelevador',
    camioneta: 'utilitario',
  };
  return aliases[raw] || raw || 'otro';
}
function _rolesMergeVehicleTypes(value) {
  const incoming = Array.isArray(value) ? value : [];
  const out = [];
  [...incoming, ...DEFAULT_VEHICLE_TYPES_ROLES].forEach(t => {
    const n = _rolesNormalizeVehicleType(t);
    if (n && !out.includes(n)) out.push(n);
  });
  return out;
}

// Token JWT solo en memoria — la sesión se restaura con la cookie refreshToken
let _accessToken = null;

function _saveToken(token) {
  _accessToken = token;
  window._getToken = () => _accessToken;
}

function _clearToken() {
  _accessToken = null;
  window._getToken = () => null;
}

// ── LOGIN REAL ──
function initLogin() {
  // Intentar restaurar sesión automáticamente via cookie refreshToken (HttpOnly)
  _tryAutoLogin();
}

async function _tryAutoLogin(attempt = 1) {
  const MAX_ATTEMPTS = 4;
  const errDiv = document.getElementById('login-error');
  const btn    = document.getElementById('btn-login');
  if (errDiv) errDiv.textContent = '';

  if (attempt === 1) {
    if (btn) { btn.disabled = true; btn.textContent = 'Conectando...'; }
  } else {
    if (btn) btn.textContent = `Conectando... (${attempt}/${MAX_ATTEMPTS})`;
  }

  try {
    const res = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include'
    });

    if (!res.ok) {
      if (btn) { btn.disabled = false; btn.textContent = 'Ingresar'; }
      _showLoginForm();
      return;
    }

    const data = await res.json();
    if (!data.accessToken || !data.user) {
      if (btn) { btn.disabled = false; btn.textContent = 'Ingresar'; }
      _showLoginForm();
      return;
    }

    _saveToken(data.accessToken);
    const u = data.user;
    App.currentUser = {
      id:       u.id,
      name:     u.name,
      email:    u.email,
      role:     u.role,
      vehicle:  u.vehicle_code,
      sucursal: u.sucursal || null,
      area:     u.area || null,
      initials: u.name.split(' ').map(x=>x[0]).join('').slice(0,2).toUpperCase(),
      roleData: getRoleData(u.role),
    };

    const loginScreen = document.getElementById('login-screen');
    const appShell    = document.getElementById('app-shell');
    if (loginScreen) loginScreen.style.display = 'none';
    if (appShell)    appShell.style.display    = '';
    bootApp();

  } catch(e) {
    // Error de red — puede ser que Render está despertando (plan gratuito duerme)
    if (attempt < MAX_ATTEMPTS) {
      // Reintentar con backoff: 3s, 6s, 9s, 12s
      const delay = attempt * 3000;
      if (btn) btn.textContent = `Servidor iniciando, esperando ${delay/1000}s...`;
      setTimeout(() => _tryAutoLogin(attempt + 1), delay);
    } else {
      // Agotó los reintentos — mostrar login limpio
      if (btn) { btn.disabled = false; btn.textContent = 'Ingresar'; }
      if (errDiv) errDiv.textContent = '';
      _showLoginForm();
    }
  }
}

function _showLoginForm() {
  // El formulario se envía solo (onsubmit): tanto el botón como Enter pasan por
  // ahí. Antes el botón tenía además un listener propio y cada clic entraba dos
  // veces: datos cargados en paralelo y cada contraseña mal escrita contada doble.
  document.getElementById('login-email')?.focus({ preventScroll: true });
}

let _authMode = 'login'; // 'login' | 'register'

function toggleAuthMode(e) {
  if (e) e.preventDefault();
  _authMode = _authMode === 'login' ? 'register' : 'login';
  const isReg = _authMode === 'register';

  const elTitle     = document.getElementById('auth-title');
  const elSub       = document.getElementById('auth-sub');
  const elLogin     = document.getElementById('login-form');
  const elRegister  = document.getElementById('register-form');
  const elToggleTxt = document.getElementById('auth-toggle-text');
  const elToggleLnk = document.getElementById('auth-toggle-link');
  const elLoginErr  = document.getElementById('login-error');
  const elRegErr    = document.getElementById('reg-error');
  const btn         = document.getElementById('btn-login');

  if (elTitle)     elTitle.textContent    = isReg ? 'Registrarse como chofer' : 'Iniciar sesión';
  if (elSub)       elSub.textContent      = isReg ? 'Tu cuenta quedará pendiente de aprobación.' : 'Ingresá con tu email y contraseña.';
  if (elLogin)     elLogin.style.display  = isReg ? 'none' : '';
  if (elRegister)  elRegister.style.display = isReg ? '' : 'none';
  if (elToggleTxt) elToggleTxt.textContent = isReg ? '¿Ya tenés cuenta?' : '¿Sos chofer y no tenés cuenta?';
  if (elToggleLnk) elToggleLnk.textContent = isReg ? 'Iniciá sesión' : 'Registrate acá';
  if (btn) {
    btn.textContent = isReg ? 'Solicitar acceso' : 'Ingresar';
    btn.setAttribute('form', isReg ? 'register-form' : 'login-form');
  }
  if (elLoginErr) elLoginErr.textContent = '';
  if (elRegErr)   elRegErr.textContent = '';
}

async function doRegister() {
  const name     = document.getElementById('reg-name')?.value?.trim();
  const email    = document.getElementById('reg-email')?.value?.trim();
  const password = document.getElementById('reg-password')?.value;
  const vehicle  = document.getElementById('reg-vehicle')?.value?.trim();
  const errDiv   = document.getElementById('reg-error');
  const okDiv    = document.getElementById('reg-success');
  const btn      = document.getElementById('btn-login');

  if (errDiv) errDiv.textContent = '';
  if (okDiv)  okDiv.style.display = 'none';

  if (!name || !email || !password) {
    if (errDiv) errDiv.textContent = 'Completá todos los campos obligatorios';
    return;
  }
  if (password.length < 8) {
    if (errDiv) errDiv.textContent = 'La contraseña debe tener al menos 8 caracteres';
    return;
  }

  if (btn?.disabled) return;
  if (btn) { btn.disabled = true; btn.textContent = 'Enviando solicitud...'; }
  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, vehicle_code: vehicle || null })
    });
    const data = await res.json();
    if (!res.ok) {
      if (errDiv) errDiv.textContent = data.error || 'Error al registrarse';
      if (btn) { btn.disabled = false; btn.textContent = 'Solicitar acceso'; }
      return;
    }
    if (okDiv) {
      okDiv.textContent = 'Solicitud enviada. El administrador debe aprobar tu cuenta antes de que puedas ingresar.';
      okDiv.style.display = 'block';
    }
    if (btn) btn.textContent = 'Solicitud enviada';
    setTimeout(() => { if (_authMode === 'register') toggleAuthMode(null); if (btn) btn.disabled = false; }, 4000);
  } catch(e) {
    if (errDiv) errDiv.textContent = 'Sin conexión: la solicitud no se envió. Revisá la señal y probá de nuevo.';
    if (btn) { btn.disabled = false; btn.textContent = 'Solicitar acceso'; }
  }
}

async function doLogin() {
  const email    = document.getElementById('login-email')?.value?.trim();
  const password = document.getElementById('login-password')?.value;
  const errorDiv = document.getElementById('login-error');
  const btn      = document.getElementById('btn-login');

  if (!email || !password) {
    if (errorDiv) errorDiv.textContent = 'Ingresá email y contraseña';
    return;
  }

  if (btn?.disabled) return; // ya hay un ingreso en curso
  if (btn) { btn.disabled = true; btn.textContent = 'Ingresando...'; }
  if (errorDiv) errorDiv.textContent = '';

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',   // <-- guarda la cookie refreshToken
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();

    if (!res.ok) {
      if (errorDiv) errorDiv.textContent = data.error || 'Error al iniciar sesión';
      if (btn) { btn.disabled = false; btn.textContent = 'Ingresar'; }
      return;
    }

    _saveToken(data.accessToken);

    const u = data.user;
    App.currentUser = {
      id:       u.id,
      name:     u.name,
      email:    u.email,
      role:     u.role,
      vehicle:  u.vehicle_code,
      sucursal: u.sucursal || null,
      area:     u.area || null,
      initials: u.name.split(' ').map(x=>x[0]).join('').slice(0,2).toUpperCase(),
      roleData: getRoleData(u.role),
    };

    const loginScreen = document.getElementById('login-screen');
    const appShell    = document.getElementById('app-shell');
    if (loginScreen) loginScreen.style.display = 'none';
    if (appShell)    appShell.style.display    = '';
    bootApp();

  } catch(err) {
    console.error('[doLogin]', err);
    if (errorDiv) errorDiv.textContent = 'Error de conexión. Intentá de nuevo.';
    if (btn) { btn.disabled = false; btn.textContent = 'Ingresar'; }
  }
}

// ── API HELPER con token ──
// ═══════════════════════════════════════════════════════════
//  apiFetch con auto-refresh de datos
//  Después de cualquier POST/PUT/DELETE/PATCH exitoso, recarga la data en segundo plano.
//  Esto elimina la necesidad de Ctrl+F5 después de cargar algo.
// ═══════════════════════════════════════════════════════════

// Variables de control del auto-refresh
window._autoRefreshEnabled = true;   // Se puede deshabilitar temporalmente si molesta
window._autoRefreshTimer   = null;   // Debounce: agrupa múltiples llamadas seguidas
window._autoRefreshSuppressPatterns = [
  // No auto-refresh para estos endpoints (son internos o no cambian data visible)
  '/api/auth/',         // login/refresh/logout
  '/api/gps/',          // sync GPS es automático
  '/api/push/',         // la suscripción se re-sincroniza al abrir Inicio: con refresh sería un loop
  '/api/admin/backup',  // streaming de backup
];

// Error de red con texto para la persona: así cualquier pantalla que muestre
// `err.message` dice algo entendible y no "Failed to fetch".
function _errorSinConexion() {
  const e = new Error('Sin conexión con el servidor. Revisá internet y probá de nuevo.');
  e.sinConexion = true;
  return e;
}

// Renueva la sesión con la cookie refreshToken. El token de refresco es de un
// solo uso, así que todos los pedidos que vencieron juntos comparten el intento.
// true = renovada · false = hay que volver a poner la contraseña.
let _renovandoSesion = null;
function _renovarSesion() {
  _renovandoSesion = _renovandoSesion || (async () => {
    let res;
    try { res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' }); }
    catch (_) { throw _errorSinConexion(); }
    if (res.status === 401) return false;
    if (!res.ok) throw new Error('El servidor no respondió. Probá de nuevo en un momento.');
    const data = await res.json().catch(() => ({}));
    if (!data.accessToken || String(data.user?.id) !== String(App.currentUser?.id)) return false;
    _saveToken(data.accessToken);
    return true;
  })().finally(() => { _renovandoSesion = null; });
  return _renovandoSesion;
}

// Sesión vencida de verdad: se pide la contraseña ENCIMA de lo que la persona
// estaba haciendo, sin borrarle el formulario. Al reingresar, el pedido sigue.
let _reingreso = null;
function _pedirReingreso() {
  _reingreso = _reingreso || new Promise(resolve => {
    const antes = document.activeElement;
    const capa = document.createElement('div');
    capa.className = 'reingreso';
    capa.innerHTML = `
      <form class="reingreso-caja" role="dialog" aria-modal="true" aria-labelledby="reingreso-titulo">
        <h2 id="reingreso-titulo">Tu sesión venció</h2>
        <p>Poné tu contraseña para seguir. Lo que estabas haciendo no se perdió.</p>
        <input type="email" class="form-input" autocomplete="username" aria-label="Email" readonly>
        <label class="form-label" for="reingreso-clave">Contraseña</label>
        <input type="password" class="form-input" id="reingreso-clave" autocomplete="current-password" required>
        <p class="reingreso-error" role="alert"></p>
        <div class="reingreso-acciones">
          <button type="button" class="btn btn-secondary">Salir</button>
          <button type="submit" class="btn btn-primary">Continuar</button>
        </div>
      </form>`;
    const [salir, seguir] = capa.querySelectorAll('button');
    const clave = capa.querySelector('#reingreso-clave');
    const error = capa.querySelector('.reingreso-error');
    const email = App.currentUser?.email || '';
    capa.querySelector('[type="email"]').value = email;
    const terminar = (ok) => {
      _reingreso = null;
      capa.remove();
      if (ok) antes?.focus?.({ preventScroll: true });
      resolve(ok);
    };
    salir.onclick = () => {
      if (!confirm('Si salís ahora se pierde lo que no guardaste. ¿Salir?')) return;
      terminar(false);
    };
    // El teclado queda adentro: atrás hay una ventana que también escucha Tab y Escape.
    capa.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key !== 'Tab') return;
      const f = [clave, salir, seguir];
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
    });
    capa.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      if (seguir.disabled) return;
      seguir.disabled = true; error.textContent = '';
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: clave.value }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.accessToken) { _saveToken(data.accessToken); terminar(true); return; }
        error.textContent = data.error || 'No se pudo ingresar. Probá de nuevo.';
      } catch (_) { error.textContent = _errorSinConexion().message; }
      seguir.disabled = false;
      clave.select();
    };
    document.body.appendChild(capa);
    clave.focus();
  });
  return _reingreso;
}

// Dos toques seguidos en "Guardar" mandan el mismo pedido: se envía uno solo y
// los dos reciben la misma respuesta.
const _escriturasEnCurso = new Map();
window.apiFetch = function(url, options = {}) {
  const metodo = (options.method || 'GET').toUpperCase();
  if (metodo === 'GET') return _apiPedir(url, options);
  const clave = `${metodo} ${url} ${typeof options.body === 'string' ? options.body : ''}`;
  if (!_escriturasEnCurso.has(clave)) {
    _escriturasEnCurso.set(clave, _apiPedir(url, options).finally(() => _escriturasEnCurso.delete(clave)));
  }
  return _escriturasEnCurso.get(clave).then(r => (r ? r.clone() : r));
};

async function _apiPedir(url, options) {
  const enviar = async () => {
    const token = window._getToken ? window._getToken() : null;
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    try { return { token, res: await fetch(url, { ...options, headers }) }; }
    catch (err) { if (err?.name === 'AbortError') throw err; throw _errorSinConexion(); }
  };
  let { token, res } = await enviar();
  if (res.status === 401) {
    if (!App.currentUser) return null;
    // Si otro pedido ya renovó el token mientras este viajaba, alcanza con repetirlo.
    const yaRenovado = token !== window._getToken?.();
    if (!yaRenovado && !(await _renovarSesion()) && !(await _pedirReingreso())) {
      logout();
      return null;
    }
    ({ res } = await enviar());
    // Con la sesión recién renovada, otro 401 ya no es la sesión: es la respuesta
    // del pedido (por ejemplo, "contraseña actual incorrecta").
  }

  // Auto-refresh después de acciones exitosas de modificación
  const method = (options.method || 'GET').toUpperCase();
  const isWrite = method === 'POST' || method === 'PUT' || method === 'DELETE' || method === 'PATCH';
  const isSuccess = res.ok;
  const shouldSkip = window._autoRefreshSuppressPatterns.some(p => url.startsWith(p));

  if (window._autoRefreshEnabled && isWrite && isSuccess && !shouldSkip) {
    // Debounce: si hay múltiples calls seguidos (ej: recibir OC que hace varios updates),
    // se agrupan y se hace UN solo refresh al final
    if (window._autoRefreshTimer) clearTimeout(window._autoRefreshTimer);
    window._autoRefreshTimer = setTimeout(async () => {
      try {
        if (typeof loadInitialData === 'function') {
          await loadInitialData();
        }
        // Re-renderizar la pantalla actual SOLO si no hay un modal abierto
        // (si el usuario tiene un modal abierto, no queremos interrumpirlo)
        const modalOpen = document.getElementById('modal-overlay')?.classList.contains('open');
        if (!modalOpen && typeof renderPage === 'function' && window.App && App.currentPage) {
          try { renderPage(App.currentPage); } catch(e) { /* silent */ }
        }
      } catch(e) { /* silent — el usuario verá el estado anterior */ }
      window._autoRefreshTimer = null;
    }, 300);
  }

  return res;
}

function logout() {
  _clearToken();
  App.data = {};
  App.currentUser = null;
  if (typeof closeModal === 'function') closeModal();
  if (window._keepaliveInterval) {
    clearInterval(window._keepaliveInterval);
    window._keepaliveInterval = null;
  }
  const appShell = document.getElementById('app-shell');
  if (appShell) appShell.style.display = 'none';
  const ls = document.getElementById('login-screen');
  if (ls) ls.style.display = '';
  const emailEl = document.getElementById('login-email');
  const passEl  = document.getElementById('login-password');
  const errEl   = document.getElementById('login-error');
  if (emailEl) emailEl.value = '';
  if (passEl)  passEl.value  = '';
  if (errEl)   errEl.textContent = '';
  const btn = document.getElementById('btn-login');
  if (btn) { btn.disabled = false; btn.textContent = 'Ingresar'; }
  // Llamar al servidor para invalidar refresh token
  fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
}

// Sección de aterrizaje: 'home', salvo que la URL traiga ?ir=<sección> y el rol
// tenga acceso a esa sección. El permiso se chequea acá y no en el service
// worker porque el SW no sabe quién está logueado: sin esto, un link armado a
// mano llevaría a cualquiera a cualquier pantalla (igual el backend rechaza,
// pero mostrar una pantalla vacía o de error es peor que no ir).
// La query se limpia después de usarla para que un F5 no repita el salto.
function _destinoInicial() {
  try {
    const q = new URLSearchParams(location.search);
    const ir = q.get('ir');
    if (!ir) return 'home';
    // Se guardan los parámetros ANTES de limpiar la URL: la sección de destino
    // los lee para saber, por ejemplo, en qué pestaña abrir.
    window._navParams = Object.fromEntries(q.entries());
    history.replaceState({}, '', location.pathname + location.hash);
    const rol = getRoleData(App.currentUser?.role);
    const permitido = rol && (rol.modules.includes(ir) || rol.modules.includes('all'));
    return permitido ? ir : 'home';
  } catch (_) { return 'home'; }
}

// ── ROLES y PERMISOS ──
function getRoleData(role) {
  const roles = {
    dueno:                 { label:'Dueño / Dirección',       badge:'role-dueno',      modules:['home','dashboard','fleet','flota','workorders','maintenance','fuel','tires','stock','purchase_orders','suppliers','assets','documents','costs','tiempos_panel','users','encargado_panel','contador_panel','auditor_panel','tesoreria_panel'], canEdit:['all'] },
    gerencia:              { label:'Gerencia operativa',       badge:'role-gerencia',   modules:['home','encargado_panel','dashboard','fleet','workorders','maintenance','fuel','tires','stock','purchase_orders','suppliers','assets','documents','costs','tiempos_panel','users','contador_panel','auditor_panel','tesoreria_panel'], canEdit:['all'] },
    jefe_mantenimiento:    { label:'Jefe de mantenimiento',    badge:'role-jefe',       modules:['home','fleet','workorders','maintenance','fuel','tires','stock','purchase_orders','suppliers','assets','encargado_panel'], canEdit:['workorders','fleet','assets'] },
    mecanico:              { label:'Mecánico',                 badge:'role-mecanico',   modules:['home','encargado_panel','workorders','fuel','tires','stock'], canEdit:['workorders','fuel'] },
    chofer:                { label:'Chofer',                   badge:'role-chofer',     modules:['home','chofer_panel'], canEdit:[] },
    encargado_combustible: { label:'Encargado combustible',    badge:'role-combustible',modules:['home','encargado_panel','fuel'], canEdit:['fuel'] },
    paniol:                { label:'Stock / Depósito',                 badge:'role-stock',      modules:['home','stock','purchase_orders'], canEdit:['stock'] },
    contador:              { label:'Administración',           badge:'role-contador',   modules:['home','stock','purchase_orders','suppliers','costs','documents','contador_panel','auditor_panel','tiempos_panel'], canEdit:['stock','purchase_orders'] },
    auditor:               { label:'Auditor',                  badge:'role-auditor',    modules:['home','auditor_panel','tiempos_panel'], canEdit:[] },
    compras:               { label:'Compras',                  badge:'role-compras',    modules:['home','purchase_orders','suppliers','fuel'], canEdit:['purchase_orders','fuel'] },
    tesoreria:             { label:'Tesorería',                badge:'role-tesoreria',  modules:['home','tesoreria_panel','purchase_orders'], canEdit:['purchase_orders'] },
    gerente_sucursal:      { label:'Gerente de sucursal',      badge:'role-gerencia',   modules:['home','fleet','workorders','maintenance','fuel','tires','stock','purchase_orders','documents','costs'], canEdit:['stock','purchase_orders'] },
    proveedores:           { label:'Proveedores',              badge:'role-proveedores',modules:['home','proveedor_panel','suppliers','purchase_orders','fuel'], canEdit:['suppliers','fuel'] },
  };
  return roles[role] || roles['auditor'];
}

function verClave(btn) {
  const campo = btn.previousElementSibling;
  const ver = campo.type === 'password';
  campo.type = ver ? 'text' : 'password';
  btn.setAttribute('aria-pressed', ver);
  btn.setAttribute('aria-label', ver ? 'Ocultar la contraseña' : 'Mostrar la contraseña');
}

// ── ARRANCAR APP ──
function bootApp() {
  if (typeof uiVideoIntro === 'function') uiVideoIntro();
  const u    = App.currentUser;
  const role = u.roleData;

  const un = document.querySelector('.user-info .user-name'); if(un) un.textContent = u.name;
  const ur = document.querySelector('.user-info .user-role'); if(ur) ur.textContent = role.label;
  const av = document.getElementById('user-avatar');
  if (av) {
    av.textContent = u.initials;
  }

  const logoutBtn = document.getElementById('btn-logout');
  if (logoutBtn) logoutBtn.onclick = logout;

  // La configuración de la cuenta es solo del dueño: al resto no se le ofrece.
  document.querySelectorAll('#btn-account-config, [data-solo-dueno]').forEach(x => { x.hidden = u.role !== 'dueno'; });

  buildNavForRole(role);

  // Keepalive: ping cada 10 min para que Render no duerma el servidor
  // Usa apiFetch para que si el token expira se haga logout automático
  if (!window._keepaliveInterval) {
    window._keepaliveInterval = setInterval(() => {
      if (window.apiFetch) {
        window.apiFetch('/api/auth/me').catch(() => {});
      }
    }, 10 * 60 * 1000);
  }

  // Cargar datos iniciales desde la API
  const inicio = document.getElementById('page-home');
  if (inicio && !inicio.innerHTML.trim()) inicio.innerHTML = '<p class="cargando" role="status">Cargando los datos…</p>';
  loadInitialData().then(() => {
    if (!App.currentUser) return; // salió mientras cargaba
    // Todos aterrizan en la pantalla de Inicio (logo EB, sin datos sensibles).
    // Desde ahí cada uno entra a su sección. El "Panel ejecutivo" (gastos/
    // totales) quedó solo para Dueño/Gerencia.
    // Excepción: si la URL trae ?ir=<sección>, se aterriza ahí. Es lo que abre
    // el service worker cuando se toca una notificación push — antes caía en
    // Inicio y había que buscar a mano de qué avisaba.
    navigate(_destinoInicial(), { reemplazar: true });

    // Aviso automático para Compras cuando la cisterna de gasoil queda baja.
    setTimeout(() => {
      if (typeof checkGasoilLowForCompras === 'function') checkGasoilLowForCompras();
    }, 350);
  });
}

// ── MAPPERS: API → Frontend ──
// Separados en funciones para poder reutilizar y testear individualmente

function _mapTire(t) {
  // vehicle: string artificial que usa el frontend para filtrar
  // - Código de vehículo si está montada (ej: "INT-23")
  // - 'STOCK' si está en stock
  // - 'RECAPADO' si está en recapado
  // - 'BAJA' si está dada de baja
  const vehicle = t.status === 'stock'    ? 'STOCK'
                : t.status === 'baja'     ? 'BAJA'
                : t.status === 'recapado' ? 'RECAPADO'
                : (t.vehicle_code || 'STOCK');

  // condition: estado de desgaste basado en profundidad
  const tread = parseFloat(t.tread_depth) || 0;
  const condition = tread >= 4 ? 'ok' : tread >= 2 ? 'warn' : 'danger';

  return {
    id:              t.id,
    serial:          t.serial_no,
    brand:           t.brand,
    model:           t.model,
    size:            t.size,
    vehicle:         vehicle,
    pos:             t.current_position || null,
    position:        t.current_position || '—',
    physical_status: t.status,         // montada/stock/recapado/baja (DB real)
    condition:       condition,        // ok/warn/danger (por desgaste)
    status:          condition,        // compat: código viejo espera ok/warn/danger
    tread:           tread,
    km:              parseFloat(t.km_total) || 0,
    price:           parseFloat(t.purchase_price) || 0,
    notes:           t.notes || '',
    _raw:            t
  };
}

function _mapTireMovement(m) {
  // Formato esperado por renderTireHistory en app.js:
  // { date, serial, fromPos, toPos, type, vehicle, km, user, obs }
  const dateStr = m.created_at
    ? (window.FleetTime?.displayAR(m.created_at) || String(m.created_at).slice(0,16).replace('T',' '))
    : '—';
  return {
    id:      m.id,
    date:    dateStr,
    serial:  m.serial_no || '[eliminada]',
    fromPos: m.from_pos || '—',
    toPos:   m.to_pos   || '—',
    type:    m.type     || 'Movimiento',
    vehicle: m.vehicle_code || '—',
    km:      parseFloat(m.km_at_move) || 0,
    user:    m.user_name || '—',
    obs:     m.notes || '',
    _raw:    m,
  };
}

function _mapVehicle(v) {
  const type = _rolesNormalizeVehicleType(v.type);
  const code = String(v.code || '').trim();
  return {
    id:          v.id,
    code:        code,
    plate:       v.plate || code || '—',
    brand:       v.brand || 'Sin marca',
    model:       v.model || (type === 'autoelevador' ? 'Autoelevador' : 'Sin modelo'),
    year:        parseInt(v.year, 10) || new Date().getFullYear(),
    type:        type,
    status:      v.status || 'ok',
    km:          parseInt(v.km_current, 10) || 0,
    base:        v.base || 'Central',
    driver:      v.driver_name || v.driver_name_joined || '—',
    cost_km:     parseFloat(v.cost_km) || 0,
    vin:         v.vin,
    engine_no:   v.engine_no,
    cost_center: v.cost_center,
    driver_id:   v.driver_id,
    gps_lat:     parseFloat(v.gps_lat)    || null,
    gps_lng:     parseFloat(v.gps_lng)    || null,
    gps_speed:   parseFloat(v.gps_speed)  || 0,
    gps_status:  v.gps_status || 'unknown',
    gps_updated: v.gps_updated_at || null,
    tech_spec:   v.tech_spec || {},
    docs_vencidos: v.docs_vencidos || [],
    ot_bloqueo:  v.ot_bloqueo || null,
  };
}

function _mapWorkOrder(o) {
  return {
    id:         o.code || o.id,
    vehicle:    o.vehicle_code || '—',
    vehicle_id: o.vehicle_id || null,
    ot_tipo:    o.asset_id ? 'activo' : 'vehiculo',
    asset:      [o.asset_code, o.asset_name].filter(Boolean).join(' — ') || null,
    plate:      o.plate || '—',
    type:       o.type || 'Correctivo',
    status:     o.status || 'Pendiente',
    priority:   o.priority || 'Normal',
    desc:       o.description || '—',
    mechanic:   o.mechanic_name || '—',
    due:        o.due_date ? String(o.due_date).slice(0, 10) : null,
    bloquea:    !!o.bloquea_salida,
    reporter:   o.reporter_name || '—',
    reporter_id:o.reporter_id || null,
    opened:     o.opened_at ? (window.FleetTime?.displayAR(o.opened_at) || String(o.opened_at).slice(0,16).replace('T',' ')) : '—',
    closed:     o.closed_at ? (window.FleetTime?.displayAR(o.closed_at) || String(o.closed_at).slice(0,16).replace('T',' ')) : null,
    causa_raiz: o.root_cause || '',
    parts:      [],
    parts_cost: parseFloat(o.parts_cost) || 0,
    labor_cost: parseFloat(o.labor_cost) || 0,
    closed_at:  o.closed_at || null,
    _id:        o.id,
    _uuid:      o.id,
  };
}

function _mapFuelLog(f) {
  return {
    id:           f.id,
    vehicle:      f.vehicle_code || '—',
    plate:        f.plate || '—',
    driver:       f.driver_name || '—',
    cargado_por:  f.cargado_por || '—',
    fuel_type:    f.fuel_type || 'diesel',
    liters:       parseFloat(f.liters) || 0,
    km:           f.odometer_km || 0,
    km_tramo:     (f.km_tramo !== undefined && f.km_tramo !== null) ? parseInt(f.km_tramo, 10) : null,
    ppu:          parseFloat(f.price_per_l) || 0,
    total:        Math.round(parseFloat(f.liters || 0) * parseFloat(f.price_per_l || 0) * 100) / 100,
    date:         f.logged_at ? (window.FleetTime?.displayAR(f.logged_at) || String(f.logged_at).slice(0,16).replace('T',' ')) : '—',
    place:        f.location || 'Cisterna',
    tank_id:      f.tank_id || null,
    notes:        f.notes || '',
    logged_at:    f.logged_at || null,
    status:       'OK',
    ticket_image: f.ticket_image || null,
    ticket_estado: f.ticket_estado || null,
    ticket_obs: f.ticket_obs || null,
  };
}

function _rolesFleetDisplayAR(value) {
  if (!value) return '—';
  const txt = String(value).trim();
  const m = txt.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (m && !/[zZ]|[+-]\d{2}:?\d{2}/.test(txt.slice(10))) return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`;
  return window.FleetTime?.displayAR ? window.FleetTime.displayAR(value) : txt.slice(0,16).replace('T',' ');
}

function _mapTankEntry(e) {
  return {
    id:              e.id,
    type:            e.type || 'gasoil',
    liters:          parseFloat(e.liters) || 0,
    price_per_l:     e.price_per_l === null || e.price_per_l === undefined ? null : parseFloat(e.price_per_l),
    supplier:        e.supplier || '',
    remito:          e.remito || '',
    notes:           e.notes || '',
    previous_l:      parseFloat(e.previous_l) || 0,
    new_l:           parseFloat(e.new_l) || 0,
    created_at:      e.created_at_ar || e.created_at || null,
    created_at_ar:   e.created_at_ar || null,
    date:            _rolesFleetDisplayAR(e.created_at_ar || e.created_at),
    tank_id:         e.tank_id || null,
    tank_location:   e.tank_location || 'Cisterna',
    created_by_name: e.created_by_name || '—',
    _raw:            e,
  };
}

function _mapFuelDispatch(d) {
  return {
    id:                 d.id,
    type:               d.type || 'gasoil',
    liters:             parseFloat(d.liters) || 0,
    destination:        d.destination || '',
    destination_detail: d.destination_detail || '',
    responsible:        d.responsible || '',
    transport_vehicle:  d.transport_vehicle || '',
    remito:             d.remito || '',
    notes:              d.notes || '',
    previous_l:         parseFloat(d.previous_l) || 0,
    new_l:              parseFloat(d.new_l) || 0,
    status:             d.status || 'despachado',
    received_by:        d.received_by || '',
    received_liters:    d.received_liters === null || d.received_liters === undefined ? null : parseFloat(d.received_liters),
    receive_notes:      d.receive_notes || '',
    received_at:        d.received_at_ar || d.received_at || null,
    received_at_ar:     d.received_at_ar || null,
    created_at:         d.created_at_ar || d.created_at || null,
    created_at_ar:      d.created_at_ar || null,
    date:               _rolesFleetDisplayAR(d.created_at_ar || d.created_at),
    tank_id:            d.tank_id || null,
    tank_location:      d.tank_location || 'Cisterna',
    destination_tank_id: d.destination_tank_id || null,
    destination_stock_applied: d.destination_stock_applied === true || d.destination_stock_applied === 'true',
    destination_stock_applied_at: d.destination_stock_applied_at_ar || d.destination_stock_applied_at || null,
    destination_stock_applied_at_ar: d.destination_stock_applied_at_ar || null,
    created_by_name:    d.created_by_name || '—',
    _raw:               d,
  };
}

function _mapStockItem(s) {
  const qty = parseFloat(s.qty_current ?? s.qty ?? 0) || 0;
  const min = parseFloat(s.qty_min ?? s.min ?? 1) || 1;
  const reorder = parseFloat(s.qty_reorder ?? s.reorder ?? 2) || 2;
  const cost = parseFloat(s.unit_cost ?? s.cost ?? 0) || 0;
  const sucursal = s.base_location || s.sucursal || 'Central';
  const area = s.area || 'Depósito';
  return {
    id:       s.id,
    code:     s.code,
    name:     s.name,
    cat:      s.category || s.cat || 'General',
    unit:     s.unit || 'un',
    qty,
    qty_current: qty,      // alias para búsquedas/autocompletados antiguos
    min,
    qty_min: min,
    reorder,
    qty_reorder: reorder,
    cost,
    unit_cost: cost,       // alias para evitar que OT/OC tomen costo $0
    supplier: s.supplier || '—',
    sucursal,
    base_location: sucursal,
    area,
    is_critical: s.is_critical === true || qty <= min,
  };
}

// Movimientos del pañol — formato esperado por renderStock (app.js:3137)
// Backend devuelve: sm.*, si.item_name, si.unit, u.user_name
// Render espera:    { date, name, type, qty, unit, motivo, user }
function _mapStockMovement(m) {
  const dateStr = m.created_at
    ? (window.FleetTime?.displayAR(m.created_at) || String(m.created_at).slice(0,16).replace('T',' '))
    : '—';
  return {
    id:     m.id,
    date:   dateStr,
    name:   m.item_name || '[ítem eliminado]',
    type:   m.type || 'Movimiento',
    qty:    parseFloat(m.qty) || 0,
    unit:   m.unit || 'un',
    motivo: m.reason || '—',
    user:   m.user_name || '—',
    sucursal: m.base_location || 'Central',
    area: m.area || 'Depósito',
  };
}

function _mapDocument(d) {
  const days = Math.ceil((new Date(d.expiry_date) - new Date()) / 86400000);
  const isUser = d.entity_type === 'user';

  // Etiqueta visible según el tipo de entidad
  let displayName, displaySub;
  if (isUser) {
    // Es un chofer/usuario
    displayName = d.user_name || '[Chofer eliminado]';
    displaySub  = d.user_vehicle_code || (d.user_role === 'chofer' ? 'Chofer' : (d.user_role || '—'));
  } else {
    // Es un vehículo (comportamiento histórico)
    displayName = d.vehicle_code || d.entity_label || '[Vehículo eliminado]';
    displaySub  = d.vehicle_plate || '—';
  }

  return {
    id:          d.id,
    entity_type: d.entity_type || 'vehicle',
    entity_id:   d.entity_id,
    // Campos compatibles con el render existente
    vehicle:     displayName,
    plate:       displaySub,
    // Info adicional para mostrar "chofer" vs "vehículo" en la UI
    isUser:      isUser,
    displayName: displayName,
    type:        d.doc_type,
    expiry:      d.expiry_date ? d.expiry_date.slice(0,10) : '',
    status:      days < 0 ? 'danger' : days < 30 ? 'warn' : 'ok',
    ref:         d.reference || '—',
  };
}

// Une dos listados del servidor sin repetir registros, del más nuevo al más
// viejo según `campo`. Se usa para sumar el mes completo a los últimos 100.
function _unirPorId(a, b, campo) {
  const vistos = new Set();
  return [...a, ...b]
    .filter(x => {
      if (x.id === undefined) return true;
      if (vistos.has(x.id)) return false;
      vistos.add(x.id);
      return true;
    })
    .sort((x, y) => String(y[campo] || '').localeCompare(String(x[campo] || ''))); // texto AAAA-MM-DD…
}

// ── CARGAR DATOS DESDE LA API ──
// Una sola carga a la vez. Dos cargas en paralelo escribían sobre los mismos
// listados y los duplicaban (64 órdenes donde había 36). Si se pide otra
// mientras hay una en curso, se hace una más al terminar: así incluye lo que se
// acaba de guardar. Devuelve true si llegó todo, false si algo falló.
let _cargaEnCurso = null;
let _cargaPendiente = null;
function loadInitialData() {
  if (window._autoRefreshTimer) { clearTimeout(window._autoRefreshTimer); window._autoRefreshTimer = null; }
  if (!_cargaEnCurso) {
    _cargaEnCurso = _cargarDatos().finally(() => { _cargaEnCurso = null; });
    return _cargaEnCurso;
  }
  _cargaPendiente = _cargaPendiente || _cargaEnCurso.then(() => { _cargaPendiente = null; return loadInitialData(); });
  return _cargaPendiente;
}

async function _cargarDatos() {
  const usuario = App.currentUser?.id;
  try {

    // /api/users solo lo puede consumir dueño/gerencia (requireRole en el backend).
    // Para otros roles devolvemos un response "vacío" en vez de disparar un 403 que ensucia la consola.
    const roleCode = App.currentUser?.role;
    const canLoadUsers = ['dueno','gerencia'].includes(roleCode);
    const canLoadSuppliers = ['dueno','gerencia','compras','proveedores','contador','jefe_mantenimiento','paniol'].includes(roleCode);
    const usersFetch     = canLoadUsers ? apiFetch('/api/users') : Promise.resolve({ ok: false, json: async () => [] });
    const suppliersFetch = canLoadSuppliers ? apiFetch('/api/suppliers') : Promise.resolve({ ok: false, json: async () => [] });
    // Planes de mantenimiento con su estado YA calculado por el servidor
    // (services/mantenimiento.js). Se cargan acá, una vez, para que el Panel
    // ejecutivo, el Inicio y la pantalla de Mantenimiento lean la MISMA lista.
    // Antes el panel estimaba "vencido" por múltiplos del kilometraje y la
    // pantalla usaba los planes cargados: una misma unidad salía VENCIDA en un
    // lado y "al día" en el otro. Solo lo piden los roles que ven alguna de
    // esas pantallas; para el resto queda `undefined` ("no se sabe"), que es
    // distinto de "no hay nada vencido".
    const modulosRol = App.currentUser?.roleData?.modules || [];
    const canLoadMant = ['maintenance', 'dashboard'].some((m) => modulosRol.includes(m));
    const mantFetch = canLoadMant ? apiFetch('/api/mantenimiento/planes').catch(() => null) : Promise.resolve(null);

    // Los listados traen los últimos 100. Para que los totales del mes y los
    // pendientes sean exactos se pide aparte el mes en curso ENTERO, más todo lo
    // que sigue abierto. null = no se pudo traer (se avisa más abajo).
    const mesActual = todayISO().slice(0, 7);
    const delMes = (url) => apiFetch(url).then(r => (r?.ok ? r.json() : null)).catch(() => null);
    const mesFetch = Promise.all([
      delMes(`/api/workorders?mes=${mesActual}&abiertas=1`),
      delMes(`/api/fuel?mes=${mesActual}`),
      delMes(`/api/purchase-orders?mes=${mesActual}&abiertas=1`),
    ]);

    const [vehiclesRes, workordersRes, fuelRes, catalogRes, stockRes, docsRes, configRes, tanksRes, usersRes, tiresRes, tireHistoryRes, suppliersRes, assetsRes, stockHistRes, tankEntriesRes, dispatchesRes, purchaseOrdersRes, mantRes] = await Promise.all([
      apiFetch('/api/vehicles'),
      apiFetch('/api/workorders?limit=100'),
      apiFetch('/api/fuel?limit=100'),
      apiFetch('/api/stock/catalog'),
      apiFetch('/api/stock'),
      apiFetch('/api/documents'),
      apiFetch('/api/config'),
      apiFetch('/api/fuel/tanks'),
      usersFetch,
      apiFetch('/api/tires'),
      apiFetch('/api/tires/history'),
      suppliersFetch,
      apiFetch('/api/assets'),
      apiFetch('/api/stock/movements?limit=50'),
      apiFetch('/api/fuel/tank-entries?limit=50'),
      apiFetch('/api/fuel/dispatches?limit=50'),
      apiFetch('/api/purchase-orders?limit=100'),
      mantFetch,
    ]);

    // Se arma todo aparte y se publica junto al final: mientras viaja la respuesta
    // las pantallas siguen leyendo los datos anteriores, ya normalizados. Lo que
    // falla conserva lo que había.
    const D = {};
    const tomar = async (res, campo, mapa) => {
      if (res?.ok) { const filas = await res.json(); D[campo] = mapa ? filas.map(mapa) : filas; }
      else D[campo] = App.data[campo] || [];
    };
    await tomar(vehiclesRes, 'vehicles', _mapVehicle);
    await tomar(usersRes, 'users');
    await tomar(tiresRes, 'tires', _mapTire);
    await tomar(tireHistoryRes, 'tireHistory', _mapTireMovement);
    await tomar(stockRes, 'stock', _mapStockItem);
    await tomar(docsRes, 'documents', _mapDocument);
    await tomar(tanksRes, 'tanks');
    await tomar(tankEntriesRes, 'tankEntries', _mapTankEntry);
    await tomar(dispatchesRes, 'fuelDispatches', _mapFuelDispatch);
    await tomar(suppliersRes, 'suppliers');
    await tomar(assetsRes, 'assets');
    // Historial de movimientos del pañol (Ingreso/Egreso/Ajuste/Baja)
    await tomar(stockHistRes, 'stockHistory', _mapStockMovement);
    // Artículos del catálogo: de acá sale "bajo el mínimo" en Inicio y en el
    // Panel. Antes leían la tabla vieja (/api/stock) y daban siempre 0.
    // `undefined` = no se pudo consultar.
    D.stockCatalogo = catalogRes?.ok ? await catalogRes.json() : App.data.stockCatalogo;

    // Si la llamada falló se conserva lo que había (si había): mostrar 0
    // vencidos por un error de red sería mentir; `undefined` se dibuja como "—".
    D.maintPlanes = App.data.maintPlanes;
    if (mantRes?.ok) {
      const planes = await mantRes.json().catch(() => null);
      if (Array.isArray(planes)) D.maintPlanes = planes;
    }
    if (configRes?.ok) {
      const cfg = await configRes.json();
      App.config = App.config || {};
      App.config.bases         = cfg.bases         || ['Central','Norte','Sur'];
      App.config.vehicle_types = _rolesMergeVehicleTypes(cfg.vehicle_types || DEFAULT_VEHICLE_TYPES_ROLES);
      App.config.labor_rate    = parseFloat(cfg.labor_rate) || 0;
      App.config.areas         = cfg.areas         || {};
      App.config.stock_categories = Array.isArray(cfg.stock_categories) ? cfg.stock_categories : [];
      App.config.sla_plazos    = cfg.sla_plazos && typeof cfg.sla_plazos === 'object' ? cfg.sla_plazos : {};
    }

    const [otsMes, cargasMes, ocsMes] = await mesFetch;
    // Últimos 100 + el mes entero, unidos por id ANTES de normalizar.
    const listado = async (res, delMesRows, campo, orden, mapa) => {
      if (!res?.ok) { D[campo] = App.data[campo] || []; return; }
      const filas = await res.json();
      const todas = delMesRows ? _unirPorId(filas, delMesRows, orden) : filas;
      D[campo] = mapa ? todas.map(mapa) : todas;
    };
    await listado(workordersRes, otsMes, 'workOrders', 'opened_at', _mapWorkOrder);
    await listado(fuelRes, cargasMes, 'fuelLogs', 'logged_at', _mapFuelLog);
    await listado(purchaseOrdersRes, ocsMes, 'purchaseOrders', 'created_at');
    D.fuel = D.fuelLogs; // alias usado por algunos renders

    // Cerró sesión (o entró otra persona) mientras viajaban los datos.
    if (App.currentUser?.id !== usuario) return false;
    Object.assign(App.data, D);

    // Si faltó algo, decirlo: un total corto parece correcto y no lo es.
    if ((workordersRes?.ok && !otsMes) || (fuelRes?.ok && !cargasMes) || (purchaseOrdersRes?.ok && !ocsMes)) {
      showToast('warn', 'No se pudo traer el mes completo: los totales pueden estar incompletos. Tocá Actualizar.');
    }
    App._otsMeses = new Set(otsMes ? [mesActual] : []); // meses de OT ya completos (Costos)
    // Se recargó la primera página de cargas (100): marcar que falta traer el resto,
    // para que Combustible/Costos vuelvan a cargar TODO antes de calcular rendimiento/km.
    if (fuelRes?.ok) window._fuelAllLoaded = false;

    if (!App.config) App.config = { bases: ['Central','Norte','Sur'], vehicle_types: _rolesMergeVehicleTypes(DEFAULT_VEHICLE_TYPES_ROLES), labor_rate: 0 };
    if (App.config.labor_rate === undefined) App.config.labor_rate = 0;

    // Actualizar contador de unidades en el sidebar
    const logoSub = document.querySelector('.logo-sub');
    if (logoSub) logoSub.textContent = `v2.0 · ${App.data.vehicles.length} unidades`;
    const logoSubApp = document.getElementById('sidebar-fleet-count');
    if (logoSubApp) logoSubApp.textContent = `${App.data.vehicles.length} unidades`;

    // Un 403 es un permiso que el rol no tiene, no una falla.
    const fallo = r => r && r.status && !r.ok && r.status !== 403;
    return ![vehiclesRes, workordersRes, fuelRes, catalogRes, docsRes, tanksRes, tiresRes, assetsRes, purchaseOrdersRes, mantRes, configRes].some(fallo);
  } catch(err) {
    console.error('[loadInitialData]', err.message || err, err.stack);
    if (App.currentUser?.id !== usuario) return false;
    showToast('error', err.sinConexion ? 'Sin conexión: los datos en pantalla pueden estar viejos.' : 'No se pudieron traer todos los datos. Tocá Actualizar.');
    // Inicializar vacíos para que la app no crashee
    App.data.vehicles    = App.data.vehicles    || [];
    App.data.workOrders  = App.data.workOrders  || [];
    App.data.fuelLogs    = App.data.fuelLogs    || [];
    App.data.stock       = App.data.stock       || [];
    App.data.documents   = App.data.documents   || [];
    App.data.tires       = App.data.tires       || [];
    App.data.tireHistory = App.data.tireHistory || [];
    App.data.stockHistory = App.data.stockHistory || [];
    App.data.fuelDispatches = App.data.fuelDispatches || [];
    return false;
  }
}

function buildNavForRole(role) {
  // Si el rol tiene 'proveedor_panel' en sus modules y todavía no existe el item, lo inyectamos
  if (role.modules.includes('proveedor_panel') && !document.querySelector('[data-page="proveedor_panel"]')) {
    const sidebar = document.querySelector('.sidebar');
    const firstSection = sidebar?.querySelector('.nav-section');
    if (firstSection) {
      const item = document.createElement('a');
      item.className = 'nav-item';
      item.dataset.page = 'proveedor_panel';
      item.style.cursor = 'pointer';
      item.innerHTML = '<span class="nav-icon"></span><span>Mis Órdenes de Compra</span>';
      item.onclick = () => navigate('proveedor_panel');
      firstSection.insertBefore(item, firstSection.firstChild);
    }
  }
  if (role.modules.includes('tesoreria_panel') && !document.querySelector('[data-page="tesoreria_panel"]')) {
    const sidebar = document.querySelector('.sidebar');
    // Buscar la última sección (Administración) para insertar el item ahí
    const sections = sidebar?.querySelectorAll('.nav-section');
    const lastSection = sections?.[sections.length - 1];
    if (lastSection) {
      const item = document.createElement('a');
      item.className = 'nav-item';
      item.dataset.page = 'tesoreria_panel';
      item.style.cursor = 'pointer';
      item.innerHTML = '<span class="nav-icon"></span><span>Pagos / Tesorería</span>';
      item.onclick = () => navigate('tesoreria_panel');
      lastSection.appendChild(item);
    }
  }
  document.querySelectorAll('.nav-item').forEach(item => {
    // En tablet el menú se achica a solo íconos: el nombre queda como tooltip
    // (y para lectores de pantalla), así no hay que adivinar qué es cada emoji.
    const label = item.querySelector('span:not(.nav-icon)')?.textContent?.trim();
    if (label && !item.title) { item.title = label; item.setAttribute('aria-label', label); }
    const page = item.dataset.page;
    if (!page) return;
    const allowed = role.modules.includes(page) || role.modules.includes('all');
    item.style.display = allowed ? '' : 'none';
  });
  if (typeof refreshModernNav === 'function') refreshModernNav();
}
