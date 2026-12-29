const router = require('express').Router();
const { query } = require('../db/pool');
const { authenticate, requireRole, auditAction } = require('../middleware/auth');
const { auditChange } = require('../middleware/audit');
const { validateUUID, sensitiveLimiter } = require('../middleware/security');
const { isUuid, validateDriverAssignment } = require('../services/driver-assignment');

const VEHICLE_TYPES = ['camion','tractor','semirremolque','acoplado','utilitario','autoelevador','furgon','moto','otro'];
let vehicleSchemaReady = false;

function cleanText(v) {
  return String(v ?? '').trim();
}

function cleanNullable(v) {
  const s = cleanText(v);
  return s ? s : null;
}

function normalizeVehicleType(value) {
  const raw = cleanText(value)
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s_-]+/g, ' ');

  if (!raw) return 'camion';
  if (raw === 'camion') return 'camion';
  if (raw === 'tractor') return 'tractor';
  if (['semi','semirremolque','semi remolque'].includes(raw)) return 'semirremolque';
  if (raw === 'acoplado') return 'acoplado';
  if (raw === 'utilitario') return 'utilitario';
  if (['autoelevador','auto elevador'].includes(raw)) return 'autoelevador';
  if (raw === 'furgon') return 'furgon';
  if (raw === 'moto') return 'moto';
  return VEHICLE_TYPES.includes(raw) ? raw : 'otro';
}

function toIntOrNull(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
}

function toIntOrZero(v) {
  const n = toIntOrNull(v);
  return n === null ? 0 : n;
}

async function ensureVehicleSchema() {
  if (vehicleSchemaReady) return;

  await query(`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS driver_name TEXT`).catch(()=>{});
  await query(`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS tech_spec JSONB DEFAULT '{}'::jsonb`).catch(()=>{});

  // Columnas que el código usa (alta/edición de vehículos, JOIN con users, filtro por
  // sucursal) pero que no estaban en el esquema base. Sin esto, una base recién creada
  // rompía al abrir flota o al dar de alta un vehículo.
  await query(`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS base        VARCHAR(200)`).catch(()=>{});
  await query(`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS driver_id   UUID REFERENCES users(id)`).catch(()=>{});
  await query(`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS vin         VARCHAR(100)`).catch(()=>{});
  await query(`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS engine_no   VARCHAR(100)`).catch(()=>{});
  await query(`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS cost_center VARCHAR(100)`).catch(()=>{});

  // La base vieja tenía un CHECK que no aceptaba autoelevador/semirremolque/acoplado.
  // Normalizamos valores antiguos y recreamos el constraint con todos los tipos válidos.
  await query(`
    UPDATE vehicles
       SET type = CASE
         WHEN type IS NULL OR BTRIM(type) = '' THEN 'camion'
         WHEN REPLACE(LOWER(BTRIM(type)), 'ó', 'o') = 'camion' THEN 'camion'
         WHEN LOWER(BTRIM(type)) = 'tractor' THEN 'tractor'
         WHEN LOWER(BTRIM(type)) IN ('semi','semirremolque','semi remolque','semi-remolque','semi_remolque') THEN 'semirremolque'
         WHEN LOWER(BTRIM(type)) = 'acoplado' THEN 'acoplado'
         WHEN LOWER(BTRIM(type)) = 'utilitario' THEN 'utilitario'
         WHEN LOWER(BTRIM(type)) IN ('autoelevador','auto elevador','auto-elevador','auto_elevador') THEN 'autoelevador'
         WHEN REPLACE(LOWER(BTRIM(type)), 'ó', 'o') = 'furgon' THEN 'furgon'
         WHEN LOWER(BTRIM(type)) = 'moto' THEN 'moto'
         WHEN LOWER(BTRIM(type)) = 'otro' THEN 'otro'
         ELSE 'otro'
       END
  `).catch(()=>{});

  await query(`ALTER TABLE vehicles DROP CONSTRAINT IF EXISTS vehicles_type_check`).catch(()=>{});
  await query(`
    ALTER TABLE vehicles
    ADD CONSTRAINT vehicles_type_check
    CHECK (type IN ('camion','tractor','semirremolque','acoplado','utilitario','autoelevador','furgon','moto','otro'))
  `).catch((e)=>{
    if (e.code !== '42710') throw e;
  });

  vehicleSchemaReady = true;
}

function assignmentVehicle(row, prefix) {
  const id = row[`${prefix}_id`];
  if (!id) return null;
  return {
    id,
    code: row[`${prefix}_code`],
    plate: row[`${prefix}_plate`],
    type: row[`${prefix}_type`],
    brand: row[`${prefix}_brand`],
    model: row[`${prefix}_model`],
  };
}

async function getDriverAssignment(userId) {
  const result = await query(
    `SELECT
       COALESCE(cv.id, legacy.id) AS primary_id,
       COALESCE(cv.code, legacy.code) AS primary_code,
       COALESCE(cv.plate, legacy.plate) AS primary_plate,
       COALESCE(cv.type, legacy.type) AS primary_type,
       COALESCE(cv.brand, legacy.brand) AS primary_brand,
       COALESCE(cv.model, legacy.model) AS primary_model,
       tv.id AS trailer_id, tv.code AS trailer_code, tv.plate AS trailer_plate,
       tv.type AS trailer_type, tv.brand AS trailer_brand, tv.model AS trailer_model,
       u.current_vehicle_id IS NULL AND legacy.id IS NOT NULL AS inherited_from_usual
     FROM users u
     LEFT JOIN vehicles cv ON cv.id = u.current_vehicle_id AND cv.active = TRUE
     LEFT JOIN vehicles tv ON tv.id = u.current_trailer_id AND tv.active = TRUE
     LEFT JOIN vehicles legacy
       ON u.current_vehicle_id IS NULL AND legacy.code = u.vehicle_code AND legacy.active = TRUE
     WHERE u.id = $1`,
    [userId]
  );
  if (!result.rows[0]) return null;
  return {
    vehicle: assignmentVehicle(result.rows[0], 'primary'),
    trailer: assignmentVehicle(result.rows[0], 'trailer'),
    inherited_from_usual: result.rows[0].inherited_from_usual === true,
  };
}

// GET /api/vehicles
router.get('/', authenticate, async (req, res) => {
  try {
    await ensureVehicleSchema();
    const { status, type, base } = req.query;
    let sql = `
      SELECT v.*, COALESCE(v.driver_name, u.name, '—') AS driver_name,
             -- Lo que impide salir además del estado mecánico (ver uiPuedeSalir en
             -- el front). Se calcula acá para que todos los roles vean lo mismo,
             -- aunque no puedan abrir Documentación u Órdenes de trabajo.
             (SELECT COALESCE(json_agg(DISTINCT d.doc_type), '[]') FROM documents d
               WHERE d.entity_type = 'vehicle' AND d.entity_id = v.id
                 AND d.expiry_date < (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date) AS docs_vencidos,
             (SELECT wo.code FROM work_orders wo
               WHERE wo.vehicle_id = v.id AND wo.bloquea_salida AND wo.status <> 'Cerrada'
               ORDER BY wo.opened_at DESC LIMIT 1) AS ot_bloqueo
      FROM vehicles v
      LEFT JOIN users u ON u.id = v.driver_id
      WHERE v.active = TRUE
    `;
    const params = [];
    const sucursalAsignada = String(req.user?.sucursal || '').trim();
    if (req.user?.role === 'gerente_sucursal' && sucursalAsignada) {
      params.push(sucursalAsignada);
      sql += ` AND v.base = $${params.length}`;
    }
    if (status) { params.push(status); sql += ` AND v.status = $${params.length}`; }
    if (type)   { params.push(normalizeVehicleType(type)); sql += ` AND v.type = $${params.length}`; }
    if (base && !(req.user?.role === 'gerente_sucursal' && sucursalAsignada)) { params.push(base);   sql += ` AND v.base = $${params.length}`; }
    sql += ' ORDER BY v.code';
    const result = await query(sql, params);
    res.json(result.rows);
  } catch (err) {
    console.error('GET vehicles error:', err.message);
    res.status(500).json({ error: 'Error al obtener vehículos' });
  }
});

// Unidad operativa del viaje actual. Es independiente de vehicle_code, que se
// conserva como asignación habitual para compatibilidad con cuentas existentes.
router.get('/my-assignment', authenticate, requireRole('chofer'), async (req, res) => {
  try {
    const assignment = await getDriverAssignment(req.user.id);
    if (!assignment) return res.status(404).json({ error: 'Chofer no encontrado' });
    res.json(assignment);
  } catch (err) {
    console.error('GET driver assignment error:', err.message);
    res.status(500).json({ error: 'Error al obtener la asignación del viaje' });
  }
});

router.put('/my-assignment', authenticate, requireRole('chofer'), async (req, res) => {
  try {
    const vehicleId = req.body.vehicle_id || null;
    const trailerId = req.body.trailer_id || null;
    if (vehicleId && !isUuid(vehicleId)) return res.status(400).json({ error: 'Unidad principal inválida' });
    if (trailerId && !isUuid(trailerId)) return res.status(400).json({ error: 'Remolcado inválido' });

    const ids = [...new Set([vehicleId, trailerId].filter(Boolean))];
    const found = ids.length
      ? await query('SELECT id, type FROM vehicles WHERE id = ANY($1::uuid[]) AND active = TRUE', [ids])
      : { rows: [] };
    const byId = new Map(found.rows.map((v) => [String(v.id), v]));
    const primary = vehicleId ? byId.get(String(vehicleId)) : null;
    const trailer = trailerId ? byId.get(String(trailerId)) : null;
    if (vehicleId && !primary) return res.status(404).json({ error: 'Unidad principal no encontrada o inactiva' });
    if (trailerId && !trailer) return res.status(404).json({ error: 'Remolcado no encontrado o inactivo' });

    const validationError = validateDriverAssignment(primary, trailer);
    if (validationError) return res.status(400).json({ error: validationError });

    await query(
      `UPDATE users
       SET current_vehicle_id = $1, current_trailer_id = $2, updated_at = NOW()
       WHERE id = $3 AND role = 'chofer'`,
      [vehicleId, trailerId, req.user.id]
    );
    res.json(await getDriverAssignment(req.user.id));
  } catch (err) {
    console.error('PUT driver assignment error:', err.message);
    res.status(500).json({ error: 'Error al guardar la asignación del viaje' });
  }
});

// GET /api/vehicles/:id
router.get('/:id', authenticate, validateUUID('id'), async (req, res) => {
  try {
    await ensureVehicleSchema();
    const v = await query(
      `SELECT v.*, u.name AS driver_name, vs.*
       FROM vehicles v
       LEFT JOIN users u ON u.id = v.driver_id
       LEFT JOIN vehicle_specs vs ON vs.vehicle_id = v.id
       WHERE v.id = $1 AND v.active = TRUE`,
      [req.params.id]
    );
    if (!v.rows[0]) return res.status(404).json({ error: 'Vehículo no encontrado' });
    // Gerente de sucursal: solo puede ver vehículos de su sucursal (mismo criterio
    // que el listado, que filtra por v.base = su sucursal).
    const sucursalAsignada = String(req.user?.sucursal || '').trim();
    if (req.user?.role === 'gerente_sucursal' && sucursalAsignada && v.rows[0].base !== sucursalAsignada) {
      return res.status(403).json({ error: 'Solo podés ver vehículos de tu sucursal' });
    }
    res.json(v.rows[0]);
  } catch (err) {
    console.error('GET vehicle error:', err.message);
    res.status(500).json({ error: 'Error al obtener vehículo' });
  }
});

// POST /api/vehicles
router.post('/', authenticate, requireRole('dueno','gerencia','jefe_mantenimiento'), auditAction('CREATE','vehicles'), async (req, res) => {
  try {
    await ensureVehicleSchema();

    const type = normalizeVehicleType(req.body.type);
    const code = cleanText(req.body.code).toUpperCase();
    const plateInput = cleanText(req.body.plate).toUpperCase();
    const plate = plateInput || code; // Autoelevador, semi o acoplado pueden no tener patente: usamos código interno.
    const brand = cleanText(req.body.brand);
    const model = cleanText(req.body.model);
    const year = toIntOrNull(req.body.year);

    if (!code || !brand || !model || !year || !type) {
      return res.status(400).json({ error: 'Campos requeridos: código, marca, modelo, año y tipo' });
    }

    const result = await query(
      `INSERT INTO vehicles (code,plate,brand,model,year,type,base,driver_id,km_current,vin,engine_no,cost_center,driver_name,status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [
        code,
        plate,
        brand,
        model,
        year,
        type,
        cleanNullable(req.body.base),
        req.body.driver_id || null,
        toIntOrZero(req.body.km_current),
        cleanNullable(req.body.vin),
        cleanNullable(req.body.engine_no),
        cleanNullable(req.body.cost_center),
        cleanNullable(req.body.driver),
        cleanNullable(req.body.status) || 'ok'
      ]
    );
    res.locals.recordId = result.rows[0].id;
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Código o patente ya existe' });
    console.error('POST vehicle error:', err.message, err.detail || '');
    res.status(500).json({ error: 'Error al crear vehículo' });
  }
});

// PUT /api/vehicles/:id
router.put('/:id', authenticate, requireRole('dueno','gerencia','jefe_mantenimiento'), validateUUID('id'), auditAction('UPDATE','vehicles'), async (req, res) => {
  try {
    await ensureVehicleSchema();

    const type = normalizeVehicleType(req.body.type);
    const code = cleanText(req.body.code).toUpperCase();
    const plateInput = cleanText(req.body.plate).toUpperCase();
    const plate = plateInput || code;

    const result = await query(
      `UPDATE vehicles SET brand=$1,model=$2,year=$3,type=$4,status=$5,base=$6,
       driver_id=$7,km_current=$8,vin=$9,engine_no=$10,cost_center=$11,plate=$12,
       driver_name=$13,code=$14
       WHERE id=$15 AND active=TRUE RETURNING *`,
      [
        cleanText(req.body.brand),
        cleanText(req.body.model),
        toIntOrNull(req.body.year),
        type,
        cleanNullable(req.body.status) || 'ok',
        cleanNullable(req.body.base),
        req.body.driver_id || null,
        toIntOrZero(req.body.km_current),
        cleanNullable(req.body.vin),
        cleanNullable(req.body.engine_no),
        cleanNullable(req.body.cost_center),
        plate,
        cleanNullable(req.body.driver),
        code,
        req.params.id
      ]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Vehículo no encontrado' });
    res.locals.recordId = result.rows[0].id;
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Código o patente ya existe' });
    console.error('PUT vehicle error:', err.message, err.detail || '');
    res.status(500).json({ error: 'Error al actualizar vehículo' });
  }
});

// PATCH /api/vehicles/:id/km — actualizar odómetro / horas
router.patch('/:id/km', authenticate, requireRole('dueno','gerencia','jefe_mantenimiento','mecanico'), validateUUID('id'), async (req, res) => {
  try {
    const km = toIntOrNull(req.body.km);
    if (km === null) return res.status(400).json({ error: 'Km / horas inválido' });
    // Auditoría fuerte: guardamos el km anterior para dejar rastro de DE QUÉ a qué cambió.
    const prev = await query('SELECT km_current FROM vehicles WHERE id = $1', [req.params.id]);
    if (!prev.rows[0]) return res.status(404).json({ error: 'Vehículo no encontrado' });
    const kmAnterior = prev.rows[0].km_current;
    const result = await query(
      'UPDATE vehicles SET km_current = $1 WHERE id = $2 RETURNING id, code, km_current',
      [km, req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Vehículo no encontrado' });
    await auditChange(req, res, {
      action: 'km_update', table: 'vehicles', recordId: req.params.id,
      oldValue: { km_current: kmAnterior }, newValue: { km_current: km },
    });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error al actualizar km / horas' });
  }
});

// DELETE /api/vehicles/:id — baja lógica, solo dueño
router.delete('/:id', authenticate, requireRole('dueno'), sensitiveLimiter, validateUUID('id'), auditAction('DEACTIVATE','vehicles'), async (req, res) => {
  try {
    await query('UPDATE vehicles SET active = FALSE WHERE id = $1', [req.params.id]);
    res.json({ message: 'Vehículo dado de baja' });
  } catch (err) {
    res.status(500).json({ error: 'Error al dar de baja vehículo' });
  }
});

// PATCH /api/vehicles/:id/techspec — guardar ficha técnica editable
router.patch('/:id/techspec', authenticate, requireRole('dueno','gerencia','jefe_mantenimiento'), validateUUID('id'), async (req, res) => {
  try {
    await ensureVehicleSchema();
    const result = await query(
      `UPDATE vehicles SET tech_spec = $1 WHERE id = $2 AND active = TRUE RETURNING id, tech_spec`,
      [JSON.stringify(req.body), req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Vehículo no encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error('techspec error:', err.message);
    res.status(500).json({ error: 'Error al guardar ficha técnica' });
  }
});

module.exports = router;
