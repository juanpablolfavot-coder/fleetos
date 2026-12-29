const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Ejecuta el render real con DOM mínimo: comprueba la fuente del estado,
// el caso de datos no disponibles y actualizaciones de la lista compartida.
function dashboard(plans) {
  const nodes = new Map();
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, { innerHTML:'', textContent:'', appendChild() {} });
    return nodes.get(id);
  };
  const context = vm.createContext({
    App: { currentUser:{id:'user-1', role:'auditor', roleData:{modules:['all']}}, data:{
      vehicles:[{code:'TEST-1', km:14900, status:'ok', tech_spec:{maint_interval_km:15000}}],
      documents:[], workOrders:[], stock:[], purchaseOrders:[], fuelLogs:[], maintPlanes:plans,
    } },
    document: { getElementById:node, createElement:() => ({ addEventListener() {} }), addEventListener() {} },
    console, setTimeout,
    escapeHtml: s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),
    _dashQuickAccess: () => '', _ocEstadoBadge: () => '', fechaCorta: s => String(s), mesDe: s => String(s ?? '').slice(0, 7), todayISO: () => '2026-12-28', _renderDailyActivityInto: () => {},
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../public/js/ui-shell.js'),'utf8'), context);
  const source = fs.readFileSync(path.join(__dirname,'../public/js/app.js'),'utf8');
  vm.runInContext(source.slice(source.indexOf('function maintResumen()'), source.indexOf('function getPageTitle')), context);
  vm.runInContext(source.slice(source.indexOf('function _cargas('), source.indexOf('// ── FLOTA ──')), context);
  return {render:context.renderDashboard, nodes, context};
}

test('panel usa los planes del servidor aunque el odómetro sugiera otro estado', async () => {
  const d = dashboard([
    {unidad:'TEST-1', nombre:'Aceite', estado:'ok', restante:23000, unidad_medida:'km'},
    {unidad:'TEST-2', nombre:'<Engrase>', estado:'vencido', restante:-25, unidad_medida:'h'},
    {unidad:'TEST-3', nombre:'VTV', estado:'proximo', restante:4, unidad_medida:'días'},
  ]);
  await d.render();
  const alerts = d.nodes.get('dash-alerts').innerHTML;
  assert.doesNotMatch(alerts,/TEST-1/);
  assert.match(alerts,/TEST-2.*&lt;Engrase&gt;.*pasado por 25 h/);
  assert.match(alerts,/TEST-3.*faltan 4 días/);
});

test('API de planes caída no presenta estado saludable ni cero confirmado', async () => {
  const d = dashboard(null);
  await d.render();
  assert.match(d.nodes.get('page-dashboard').innerHTML,/Mantenimiento no disponible/);
  assert.match(d.nodes.get('dash-alerts').innerHTML,/Su estado no está confirmado/);
  assert.doesNotMatch(d.nodes.get('dash-alerts').innerHTML,/Sin alertas críticas/);
});

test('actualizar un plan compartido actualiza las alertas del panel', async () => {
  const d = dashboard([{unidad:'TEST-2', nombre:'Aceite', estado:'vencido', restante:-25, unidad_medida:'km'}]);
  await d.render();
  assert.match(d.nodes.get('dash-alerts').innerHTML,/TEST-2/);
  d.context.App.data.maintPlanes[0].estado = 'ok';
  await d.render();
  assert.doesNotMatch(d.nodes.get('dash-alerts').innerHTML,/TEST-2/);
});

test('el total de pendientes coincide con la suma de los renglones visibles', async () => {
  const d = dashboard([{unidad:'TEST-2', nombre:'Aceite', estado:'vencido', restante:-25, unidad_medida:'km'}]);
  d.context.App.data.stockCatalogo = [{is_critical:true, qty_min:'2'}, {is_critical:true, qty_min:'2'}, {is_critical:false, qty_min:'2'}];
  d.context.App.data.purchaseOrders = [{status:'en_cotizacion', code:'OC-1'}];
  const panel = () => {
    const html = d.nodes.get('page-dashboard').innerHTML;
    return {
      total: Number(html.match(/<p>(\d+) pendientes? en tus secciones/)[1]),
      filas: [...html.matchAll(/attention-n">(\d+)</g)].map(m => Number(m[1])),
    };
  };
  await d.render();
  assert.deepEqual(panel(), { total: 4, filas: [1, 2, 1] });
  // Un rol sin Stock ni Compras no ve esos renglones ni los suma.
  d.context.App.currentUser.roleData.modules = ['dashboard', 'maintenance'];
  await d.render();
  assert.deepEqual(panel(), { total: 1, filas: [1] });
});

test('"puede salir" exige estado mecánico, papeles al día y ningún aviso crítico', () => {
  const { uiNoPuedeSalir } = dashboard([]).context;
  const motivos = v => [...uiNoPuedeSalir(v)];
  assert.deepEqual(motivos({ status:'ok', docs_vencidos:[], ot_bloqueo:null }), []);
  assert.deepEqual(motivos({ status:'warn' }), []);
  assert.deepEqual(motivos({ status:'taller' }), ['En taller']);
  assert.deepEqual(motivos({ status:'ok', docs_vencidos:['Seguro', 'VTV'] }), ['Vencido: Seguro, VTV']);
  assert.deepEqual(motivos({ status:'ok', ot_bloqueo:'OT-00040' }), ['Aviso crítico (OT-00040)']);
});

test('el patio muestra todas las unidades y el motivo de las paradas, sin inyectar HTML', () => {
  const { uiPatio } = dashboard([]).context;
  const html = uiPatio([
    { code:'INT-01', type:'tractor', status:'ok', plate:'AE201QP' },
    { code:'INT-02', type:'semirremolque', status:'taller' },
    { code:'<b>', type:'moto', status:'ok', docs_vencidos:['<i>'] },
  ]);
  assert.equal((html.match(/<li>/g) || []).length, 3);
  assert.equal((html.match(/unidad-patio parada/g) || []).length, 2);
  assert.match(html, /AE201QP/);
  assert.match(html, /En taller/);
  assert.doesNotMatch(html, /<b>|<i>/);
});
