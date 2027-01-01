CREATE TABLE IF NOT EXISTS rl_installation (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 namespace uuid UNIQUE NOT NULL DEFAULT gen_random_uuid()
);
INSERT INTO rl_installation DEFAULT VALUES ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS rl_rides (
 id uuid PRIMARY KEY,
 share_id text UNIQUE NOT NULL CHECK(share_id ~ '^[a-f0-9]{48}$'),
 request_id uuid UNIQUE NOT NULL,
 fingerprint text NOT NULL,
 owner_key text NOT NULL CHECK(owner_key='local-operator'),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),
 description text NOT NULL CHECK(length(description)<=1000),
 created_at timestamptz NOT NULL,
 published_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL,
 CHECK(created_at<=published_at AND expires_at>published_at AND expires_at<=published_at+interval '2160 hours')
);
CREATE INDEX IF NOT EXISTS rl_expiry ON rl_rides(expires_at);

-- Exactly one active file pair per ride. Replacement swaps this row.
CREATE TABLE IF NOT EXISTS rl_artifacts (
 ride_id uuid PRIMARY KEY REFERENCES rl_rides ON DELETE CASCADE,
 object_id uuid UNIQUE NOT NULL,
 allow_original boolean NOT NULL DEFAULT false,
 source_app text NOT NULL,
 creator text,
 preview jsonb NOT NULL,
 validation jsonb NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS rl_downloads (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 ride_id uuid NOT NULL REFERENCES rl_rides ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('clean','original')),
 finished_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS rl_download_ride ON rl_downloads(ride_id,finished_at);
