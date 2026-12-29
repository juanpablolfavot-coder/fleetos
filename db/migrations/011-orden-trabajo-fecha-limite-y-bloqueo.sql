-- Datos que el formulario de OT pedía y no se guardaban en ningún lado.
-- due_date:        "Fecha límite" de la OT.
-- mechanic_nombre: responsable escrito a mano cuando no es un usuario del
--                  sistema (si lo es, además queda mechanic_id).
-- bloquea_salida:  la novedad es crítica: la unidad no sale hasta resolverla.
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS mechanic_nombre VARCHAR(150);
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS bloquea_salida BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_work_orders_bloquea ON work_orders(vehicle_id) WHERE bloquea_salida AND status <> 'Cerrada';
