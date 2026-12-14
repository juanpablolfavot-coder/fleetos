-- Algunas instalaciones antiguas aún exigen una unidad aunque schema.sql ya
-- permite NULL. Una carga con comprobante sin patente debe existir por sí sola.
ALTER TABLE fuel_logs ALTER COLUMN vehicle_id DROP NOT NULL;
