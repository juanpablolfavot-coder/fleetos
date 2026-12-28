const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('"Cerradas (mes)" cuenta solo las OT cerradas en el mes en curso', () => {
  const src = fs.readFileSync(path.join(__dirname, '../public/js/app.js'), 'utf8');
  const ctx = vm.createContext({ todayISO: () => '2026-12-28' });
  vm.runInContext(src.slice(src.indexOf('function otsCerradasDelMes'), src.indexOf('function renderWorkOrders()')), ctx);
  const r = ctx.otsCerradasDelMes([
    { id: 'este-mes', status: 'Cerrada', closed: '2026-12-01 00:05' },
    { id: 'mes-pasado', status: 'Cerrada', closed: '2026-11-30 23:59' },
    { id: 'otro-anio', status: 'Cerrada', closed: '2025-12-15 10:00' },
    { id: 'sin-fecha', status: 'Cerrada', closed: null },
    { id: 'reabierta', status: 'En proceso', closed: '2026-12-10 10:00' },
  ]);
  assert.deepEqual(Array.from(r, o => o.id), ['este-mes']);
});
