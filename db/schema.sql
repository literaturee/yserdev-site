CREATE TABLE IF NOT EXISTS license_keys (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  key_hash CHAR(64) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NULL,
  device_id VARCHAR(200) NULL,
  first_used_at TIMESTAMPTZ NULL,
  revoked_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS license_keys_expires_at_idx ON license_keys (expires_at);
CREATE INDEX IF NOT EXISTS license_keys_device_id_idx ON license_keys (device_id);
