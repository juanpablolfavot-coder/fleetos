const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Ejecuta el UPDATE real de PUT /api/workorders/:id contra Postgres: un error de
// tipos en los parámetros solo aparece con una base de verdad.
test('cambiar el estado de una OT guarda la fecha de cierre', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const { Client } = require('pg');
  const src = fs.readFileSync(path.join(__dirname, '../routes/workorders.js'), 'utf8');
  const sql = src.match(/`(UPDATE work_orders SET status=COALESCE\(\$1[^`]*)`/)[1];
  const ddl = fs.readFileSync(path.join(__dirname, '../db/schema.sql'), 'utf8')
    .match(/CREATE TABLE IF NOT EXISTS work_orders \([\s\S]*?\n\);/)[0]
    .replace('CREATE TABLE IF NOT EXISTS', 'CREATE TEMP TABLE')
    .replace(/ REFERENCES \w+\(\w+\)/g, '')
    .replace('uuid_generate_v4()', 'gen_random_uuid()');
  const migracion = fs.readFileSync(path.join(__dirname, '../db/migrations/011-orden-trabajo-fecha-limite-y-bloqueo.sql'), 'utf8');
  const c = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await c.connect();
  try {
    await c.query(ddl); // tabla temporal: no toca los datos de la base
    await c.query(migracion); // la tabla temporal tapa a la real: la migración corre sobre ella
    const { rows: [{ id }] } = await c.query("INSERT INTO work_orders (code, status) VALUES ('OT-T', 'Pendiente') RETURNING id");
    const pasarA = async estado => (await c.query(sql, [estado, null, 'x', 'Normal', id, null, false, null, null, null, false, null, null])).rows[0];
    const proceso = await pasarA('En proceso');
    assert.equal(proceso.closed_at, null);
    assert.ok(proceso.started_at);
    const cerrada = await pasarA('Cerrada');
    assert.ok(cerrada.closed_at);
    const editada = await pasarA('Cerrada');
    assert.deepEqual(editada.closed_at, cerrada.closed_at, 'editar una OT cerrada no cambia su fecha');

    // Se guardan mecánico, tipo y fecha límite; y tocar solo la prioridad no los borra.
    const mec = '11111111-1111-4111-8111-111111111111';
    await c.query(sql, [null, mec, null, null, id, null, true, 'Ana Ruiz', 'Preventivo', null, true, '2027-01-15', true]);
    const soloPrioridad = (await c.query(sql, [null, null, null, 'Urgente', id, null, false, null, null, null, false, null, null])).rows[0];
    assert.equal(soloPrioridad.priority, 'Urgente');
    assert.equal(soloPrioridad.mechanic_id, mec);
    assert.equal(soloPrioridad.mechanic_nombre, 'Ana Ruiz');
    assert.equal(soloPrioridad.type, 'Preventivo');
    assert.ok(soloPrioridad.due_date);
    assert.equal(soloPrioridad.bloquea_salida, true);
    assert.equal(soloPrioridad.description, 'x');
  } finally {
    await c.end();
  }
});
