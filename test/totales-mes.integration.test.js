const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

// Los totales del mes salían de los últimos 100 registros. Se levantan las rutas
// reales contra la base de prueba y se pide un mes con 130.
const SKIP = !process.env.TEST_DATABASE_URL;
const MES = '2021-03';
let pool, server, base, token, userId;

const pedir = async (ruta) => {
  const r = await fetch(base + ruta, { headers: { Authorization: `Bearer ${token}` } });
  return { status: r.status, filas: await r.json() };
};

before(async () => {
  if (SKIP) return;
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'solo-para-tests-0123456789abcdef0123';
  ({ pool } = require('../db/pool'));
  userId = (await pool.query(
    "INSERT INTO users (name, email, password_hash, role) VALUES ('Test mes', 'totales-mes@test.invalid', 'x', 'dueno') RETURNING id"
  )).rows[0].id;
  token = require('jsonwebtoken').sign({ id: userId }, process.env.JWT_SECRET);

  // 130 dentro del mes, y los bordes en hora argentina: uno justo adentro
  // (31/3 23:30, que en UTC ya es abril) y dos justo afuera.
  const dentro = `SELECT '2021-03-02 08:00-03'::timestamptz + n * INTERVAL '5 hours' FROM generate_series(1, 129) n
                  UNION ALL SELECT '2021-03-31 23:30-03'::timestamptz`;
  const afuera = `SELECT '2021-02-28 23:59-03'::timestamptz UNION ALL SELECT '2021-04-01 00:00-03'::timestamptz`;
  for (const fechas of [dentro, afuera]) {
    await pool.query(`INSERT INTO fuel_logs (driver_id, fuel_type, liters, price_per_l, logged_at) SELECT $1, 'fuel', 10, 1, f FROM (${fechas}) t(f)`, [userId]);
    await pool.query(`INSERT INTO work_orders (reporter_id, status, opened_at, closed_at) SELECT $1, 'Cerrada', '2021-01-05', f FROM (${fechas}) t(f)`, [userId]);
    await pool.query(`INSERT INTO purchase_orders (code, status, requested_by, created_at) SELECT 'TM-' || to_char(f, 'MMDDHH24MI'), 'cerrada', $1, f FROM (${fechas}) t(f)`, [userId]);
  }
  // Una OT abierta hace mucho: no es del mes, pero sigue pendiente.
  await pool.query("INSERT INTO work_orders (reporter_id, status, opened_at) VALUES ($1, 'Pendiente', '2020-06-01')", [userId]);

  const express = require('express');
  const app = express();
  app.use('/api/fuel', require('../routes/others').fuelRouter);
  app.use('/api/workorders', require('../routes/workorders'));
  app.use('/api/purchase-orders', require('../routes/purchase_orders'));
  await new Promise(ok => { server = app.listen(0, '127.0.0.1', ok); });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (SKIP) return;
  if (server) await new Promise(ok => server.close(ok));
  if (userId) {
    await pool.query('DELETE FROM fuel_logs WHERE driver_id = $1', [userId]);
    await pool.query('DELETE FROM work_orders WHERE reporter_id = $1', [userId]);
    await pool.query('DELETE FROM purchase_orders WHERE requested_by = $1', [userId]);
    await pool.query('DELETE FROM users WHERE id = $1', [userId]);
  }
  await pool.end();
});

for (const [ruta, duenio] of [['/api/fuel', 'driver_id'], ['/api/workorders', 'reporter_id'], ['/api/purchase-orders', 'requested_by']]) {
  test(`${ruta}?mes= devuelve el mes entero, sin tope y con bordes en hora argentina`, { skip: SKIP }, async () => {
    const { status, filas } = await pedir(`${ruta}?mes=${MES}`);
    assert.equal(status, 200);
    assert.equal(filas.filter(f => f[duenio] === userId).length, 130);
    assert.equal((await pedir(`${ruta}?mes=2021-13`)).status, 400);
  });

  test(`${ruta} sin mes sigue paginando`, { skip: SKIP }, async () => {
    const { filas } = await pedir(`${ruta}?limit=100`);
    assert.equal(filas.length, 100);
  });
}

test('con abiertas=1 se suman las OT pendientes de otros meses', { skip: SKIP }, async () => {
  const { filas } = await pedir(`/api/workorders?mes=${MES}&abiertas=1`);
  const mias = filas.filter(f => f.reporter_id === userId);
  assert.equal(mias.length, 131);
  assert.equal(mias.filter(f => f.status === 'Pendiente').length, 1);
});
