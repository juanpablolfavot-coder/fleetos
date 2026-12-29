const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const app = fs.readFileSync(path.join(__dirname, '../public/js/app.js'), 'utf8');

// Historial mínimo. Cada paso recuerda si se agregó al abrir algo (con un toque)
// o al volver: Chrome saltea estos últimos y "atrás" termina saliendo de la app.
function navegador() {
  const pasos = [{ pagina: 'home' }];
  let i = 0, volviendo = false, alVolver, ventana = false;
  const clases = { contains: c => c === 'open' && ventana };
  const mover = n => {
    if (i + n < 0) { ctx.salio = true; return; }
    i += n; volviendo = true; alVolver({ state: pasos[i] }); volviendo = false;
  };
  const ctx = {
    salio: false, agregadosAlVolver: 0,
    App: { currentUser: {}, currentPage: 'home' },
    history: {
      get state() { return pasos[i]; },
      pushState(s) { if (volviendo) ctx.agregadosAlVolver++; pasos.splice(++i, Infinity, s); },
      replaceState(s) { pasos[i] = s; },
      back: () => mover(-1),
    },
    window: { addEventListener: (_, f) => { alVolver = f; } },
    document: { querySelector: () => null, getElementById: () => ({ classList: clases }) },
    pedirCerrarModal: () => { if (!ctx.hayCambios) ventana = false; },
    uiAllowed: () => true, uiCloseMenu() {},
    navigate(p, { reemplazar = false } = {}) {
      if (reemplazar || (ctx.history.state?.capa && p !== ctx.App.currentPage)) ctx.history.replaceState({ pagina: p });
      else ctx.history.pushState({ pagina: p });
      ctx.App.currentPage = p;
    },
    abrir() { ventana = true; ctx.historialCapa(); },
    cerrar() { ventana = false; },
    ventana: () => ventana,
  };
  const desde = app.indexOf('function historialCapa');
  vm.runInNewContext(app.slice(desde, app.indexOf("window.addEventListener('beforeunload'", desde)), ctx);
  return ctx;
}

test('atrás cierra la ficha y el siguiente vuelve a la pantalla anterior', () => {
  const n = navegador();
  n.navigate('fleet'); n.abrir();
  n.history.back();
  assert.equal(n.ventana(), false);
  assert.equal(n.App.currentPage, 'fleet');
  assert.equal(n.agregadosAlVolver, 0);
  n.history.back();
  assert.equal(n.App.currentPage, 'home');
  assert.equal(n.salio, false);
});

test('una ficha cerrada con su botón no gasta un atrás de más', () => {
  const n = navegador();
  n.navigate('fleet');
  for (let k = 0; k < 3; k++) { n.abrir(); n.cerrar(); }
  n.history.back();
  assert.equal(n.App.currentPage, 'home');
});

test('si hay datos sin guardar y no se quiere cerrar, la ventana queda', () => {
  const n = navegador();
  n.navigate('fleet'); n.abrir();
  n.hayCambios = true; n.history.back();
  assert.equal(n.ventana(), true);
  n.hayCambios = false; n.history.back();
  assert.equal(n.ventana(), false);
  assert.equal(n.App.currentPage, 'fleet');
});
