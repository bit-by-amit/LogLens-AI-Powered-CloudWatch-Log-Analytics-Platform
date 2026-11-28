CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS investigations (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'mock',
  region TEXT NOT NULL,
  log_group TEXT NOT NULL,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  progress_message TEXT NOT NULL DEFAULT 'Waiting for a worker',
  cloudwatch_query_id TEXT,
  total_logs INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  report JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_investigations_user_created
  ON investigations(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_investigations_status_created
  ON investigations(status, created_at ASC);

CREATE TABLE IF NOT EXISTS investigation_events (
  id BIGSERIAL PRIMARY KEY,
  investigation_id UUID NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  message TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_investigation_events_investigation
  ON investigation_events(investigation_id, created_at ASC);
