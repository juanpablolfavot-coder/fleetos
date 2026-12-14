const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseBatch, ticketKey, importFuelBatch } = require('../services/fuel-import');

const row = { ticket:'00001-00000001', code:'TEST', litros:123.4567, total:300000.03,
  tipo:'diesel', fecha:'2026-12-01T10:20:30-03:00', km:12345, estacion:'Estación de prueba' };
const raw = (id, rows) => JSON.stringify({id, rows});

test('normaliza comprobantes y rechaza duplicados con distintos ceros', () => {
  assert.equal(ticketKey('Ticket 00001-00000001 · físico'), '1-1');
  assert.throws(() => parseBatch(raw('a', [row,{...row,ticket:'1-1'}])));
  assert.throws(() => parseBatch(raw('a', [{...row, litros:-1}])));
});

test('importación real: precisión, sin unidad/foto, dedup y rollback', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const { Client } = require('pg');
  const c = new Client({connectionString:process.env.TEST_DATABASE_URL});
  await c.connect();
  // Tablas TEMP: nunca toca las tablas permanentes de la base usada en el test.
  await c.query(`CREATE TEMP TABLE vehicles (id uuid, code text, plate text);
    CREATE TEMP TABLE fuel_logs (id uuid DEFAULT gen_random_uuid(), vehicle_id uuid NOT NULL, driver_name text,
      tank_id uuid, fuel_type text, liters numeric(10,2), price_per_l numeric(12,2), odometer_km integer,
      location text, notes text, logged_at timestamptz, ticket_image text, ticket_estado text);
    CREATE TEMP TABLE fuel_import_batches(id text PRIMARY KEY, checksum text, imported_count integer,
      skipped_count integer, created_at timestamptz DEFAULT now());
    INSERT INTO vehicles VALUES ('00000000-0000-0000-0000-000000000001','TEST','TEST')`);
  await c.query(fs.readFileSync(path.join(__dirname,'../db/migrations/009-importacion-combustible.sql'),'utf8'));
  await c.query(fs.readFileSync(path.join(__dirname,'../db/migrations/010-combustible-unidad-no-identificada.sql'),'utf8'));
  try {
    const batch = raw('test', [row,{...row,ticket:'1-2',code:null,km:null,tipo:'nafta'}]);
    assert.deepEqual(await importFuelBatch(c,batch,{dryRun:true}),{inserted:2,skipped:0,dryRun:true});
    assert.equal((await c.query('SELECT count(*)::int n FROM fuel_logs')).rows[0].n,0);
    assert.equal((await importFuelBatch(c,batch)).inserted,2);
    const records = (await c.query('SELECT *, round(liters*price_per_l,2) AS total FROM fuel_logs ORDER BY notes')).rows;
    assert.equal(records[0].liters,'123.4567');
    assert.equal(records[0].total,'300000.03');
    assert.equal(records[1].vehicle_id,null);
    assert.equal(records[1].ticket_image,null);
    assert.equal(records[1].fuel_type,'nafta');
    assert.equal(records[1].ticket_estado,'papel');
    assert.equal((await importFuelBatch(c,batch)).alreadyApplied,true);
    assert.equal((await importFuelBatch(c,raw('other',[{...row,ticket:'1-1'}]))).skipped,1);
    await assert.rejects(importFuelBatch(c,raw('bad',[{...row,ticket:'1-3'},{...row,ticket:'1-4',code:'MISSING'}])));
    assert.equal((await c.query('SELECT count(*)::int n FROM fuel_logs')).rows[0].n,2);
    await assert.rejects(importFuelBatch(c,raw('test',[{...row,total:1}])));
  } finally { await c.end(); }
});
