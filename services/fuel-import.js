// Los datos se entregan por configuración privada de Render, nunca en GitHub.
const { createHash } = require('node:crypto');

function ticketKey(value) {
  const m = String(value || '').match(/(?:Ticket\s+)?(\d+)-(\d+)/i);
  return m ? `${Number(m[1])}-${Number(m[2])}` : null;
}

function parseBatch(raw) {
  const batch = JSON.parse(raw);
  if (!batch || typeof batch.id !== 'string' || !batch.id || !Array.isArray(batch.rows) || !batch.rows.length || batch.rows.length > 1000) {
    throw new Error('Lote de combustible inválido');
  }
  const keys = new Set();
  for (const r of batch.rows) {
    const key = ticketKey(r.ticket);
    if (!key || keys.has(key)) throw new Error('Comprobante inválido o repetido en el lote');
    keys.add(key);
    if (!Number.isFinite(r.litros) || r.litros <= 0 || !Number.isFinite(r.total) || r.total <= 0 ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-03:00$/.test(r.fecha) || !Number.isFinite(Date.parse(r.fecha)) ||
        !r.estacion || !['diesel','nafta','urea'].includes(r.tipo) ||
        (r.km != null && (!Number.isSafeInteger(r.km) || r.km <= 0)) ||
        (r.code != null && (typeof r.code !== 'string' || !r.code))) {
      throw new Error('Datos incompletos en el lote de combustible');
    }
  }
  return batch;
}

async function importFuelBatch(client, raw, { dryRun = false } = {}) {
  if (!raw) return null;
  const batch = parseBatch(raw);
  const checksum = createHash('sha256').update(JSON.stringify(batch)).digest('hex');
  await client.query('BEGIN');
  try {
    // Serializa todas las importaciones, incluso si dos deploys se superponen.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('fleetos-fuel-import'))");
    const previous = await client.query('SELECT * FROM fuel_import_batches WHERE id=$1', [batch.id]);
    if (previous.rows.length) {
      if (previous.rows[0].checksum !== checksum) throw new Error('El lote ya existe con otros datos');
      await client.query('ROLLBACK');
      return { alreadyApplied: true, inserted: 0, skipped: batch.rows.length };
    }
    const vehicles = (await client.query('SELECT id, code, plate FROM vehicles')).rows;
    const existing = (await client.query(`SELECT id, vehicle_id, liters, price_per_l, fuel_type, notes,
      to_char(logged_at AT TIME ZONE 'America/Argentina/Buenos_Aires','YYYY-MM-DD') AS day
      FROM fuel_logs WHERE tank_id IS NULL`)).rows;
    let inserted = 0, skipped = 0;
    for (const r of batch.rows) {
      const vehicle = r.code ? vehicles.find(v => v.code === r.code || v.plate === r.code) : null;
      if (r.code && !vehicle) throw new Error('Una patente del lote no existe en vehículos');
      const key = ticketKey(r.ticket);
      const matches = existing.filter(e => ticketKey(e.notes) === key &&
        Math.abs(Date.parse(e.day) - Date.parse(r.fecha.slice(0,10))) <= 86400000);
      if (matches.length) { skipped++; continue; }
      // Una carga sin número puede corresponder al mismo papel: no adivinar ni duplicar.
      const possible = existing.some(e => !ticketKey(e.notes) && e.vehicle_id === (vehicle?.id || null) &&
        e.day === r.fecha.slice(0,10) && Math.abs(Number(e.liters) - r.litros) < 0.05 &&
        Math.abs(Number(e.liters) * Number(e.price_per_l) - r.total) < 5);
      if (possible) throw new Error('Hay una carga sin comprobante que requiere revisión antes de importar');
      const notes = `Ticket ${r.ticket} · importación ${batch.id} · total final ARS ${r.total.toFixed(2)} · ${r.code ? '' : 'Unidad no identificada · '}${r.nota || ''}`;
      if (!dryRun) {
        await client.query(`INSERT INTO fuel_logs
          (vehicle_id,driver_name,tank_id,fuel_type,liters,price_per_l,odometer_km,location,notes,logged_at,ticket_image,ticket_estado)
          VALUES ($1,'No informado',NULL,$2,$3,$4,$5,$6,$7,$8::timestamptz,NULL,'papel')`,
        [vehicle?.id || null,r.tipo,r.litros,r.total / r.litros,r.km,r.estacion,notes,r.fecha]);
      }
      // Son lecturas históricas: no se altera km_current, ni se descuenta cisterna.
      inserted++;
    }
    if (dryRun) {
      await client.query('ROLLBACK');
    } else {
      await client.query('INSERT INTO fuel_import_batches(id,checksum,imported_count,skipped_count) VALUES ($1,$2,$3,$4)',
        [batch.id,checksum,inserted,skipped]);
      await client.query('COMMIT');
    }
    return { inserted, skipped, dryRun };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

module.exports = { importFuelBatch, parseBatch, ticketKey };
