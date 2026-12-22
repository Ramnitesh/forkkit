DROP INDEX IF EXISTS users_biometric_pin_idx;
ALTER TABLE users DROP COLUMN IF EXISTS "biometricPin";
DROP TABLE IF EXISTS attendance_punches;
DROP TABLE IF EXISTS attendance_devices;
