-- Conservar los decimales de los surtidores y el importe final al calcular $/L.
ALTER TABLE fuel_logs ALTER COLUMN liters TYPE NUMERIC(14,4);
ALTER TABLE fuel_logs ALTER COLUMN price_per_l TYPE NUMERIC(18,8);

CREATE TABLE IF NOT EXISTS fuel_import_batches (
  id TEXT PRIMARY KEY,
  checksum TEXT NOT NULL,
  imported_count INTEGER NOT NULL,
  skipped_count INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
