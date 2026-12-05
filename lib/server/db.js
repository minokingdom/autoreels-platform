'use strict';
// Postgres 연결 (Vercel의 Neon/Postgres 연결 주소 DATABASE_URL 사용).
// 첫 요청 때 필요한 표를 자동으로 만듭니다 (이미 있으면 그대로).
const { Pool } = require('pg');

let pool = null;
let migrated = null;

function connectionString(env = process.env) {
  return String(env.DATABASE_URL || env.POSTGRES_URL || '').trim();
}

function getPool() {
  if (pool) return pool;
  const cs = connectionString();
  if (!cs) {
    const e = new Error('DATABASE_URL is not configured');
    e.code = 'DB_NOT_CONFIGURED';
    e.status = 503;
    throw e;
  }
  const local = /localhost|127\.0\.0\.1|host=\/tmp/.test(cs);
  pool = new Pool({
    connectionString: cs,
    max: 3,
    idleTimeoutMillis: 10000,
    ssl: local ? false : { rejectUnauthorized: false }
  });
  return pool;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS ar_users (
  id BIGSERIAL PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  industry TEXT NOT NULL DEFAULT 'auto',
  promo TEXT NOT NULL DEFAULT '',
  session_version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE ar_users ADD COLUMN IF NOT EXISTS contact_phone TEXT;
ALTER TABLE ar_users ADD COLUMN IF NOT EXISTS registration_pending BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE ar_users ADD COLUMN IF NOT EXISTS verified_contact_email TEXT;
CREATE TABLE IF NOT EXISTS ar_personal_voices (
 user_id BIGINT PRIMARY KEY REFERENCES ar_users(id) ON DELETE CASCADE,
 revision UUID NOT NULL, audio BYTEA NOT NULL, transcript TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ar_private_remix (
 id UUID PRIMARY KEY,
 user_id BIGINT NOT NULL REFERENCES ar_users(id) ON DELETE CASCADE,
 url TEXT,
 status TEXT NOT NULL DEFAULT 'queued',
 scenes JSONB,
 lease UUID,
 leased_at TIMESTAMPTZ,
 attempts INTEGER NOT NULL DEFAULT 0,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '1 hour')
);
ALTER TABLE ar_private_remix ADD COLUMN IF NOT EXISTS context JSONB;
ALTER TABLE ar_private_remix ADD COLUMN IF NOT EXISTS source_id UUID;
ALTER TABLE ar_private_remix ADD COLUMN IF NOT EXISTS requested_change TEXT;
ALTER TABLE ar_private_remix ADD COLUMN IF NOT EXISTS draft JSONB;
CREATE INDEX IF NOT EXISTS ar_private_remix_owner_idx ON ar_private_remix(user_id,created_at);
CREATE TABLE IF NOT EXISTS ar_subscriptions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE REFERENCES ar_users(id),
  plan TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'incomplete',
  recurring_id TEXT,
  card_last4 TEXT NOT NULL DEFAULT '',
  card_issuer TEXT NOT NULL DEFAULT '',
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  retry_count INT NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ar_card_registrations (
  track_id TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES ar_users(id),
  plan TEXT NOT NULL,
  state_digest TEXT NOT NULL,
  provider_trx_id TEXT,
  status TEXT NOT NULL DEFAULT 'ready',
  failure_code TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ar_payments (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES ar_users(id),
  subscription_id BIGINT REFERENCES ar_subscriptions(id),
  track_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'charge',
  plan TEXT NOT NULL,
  amount INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  provider_trx_id TEXT,
  provider_trx_date TEXT,
  result_code TEXT,
  failure_message TEXT,
  period_start TIMESTAMPTZ,
  period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ar_usage (
  subject TEXT NOT NULL,
  period TEXT NOT NULL,
  tts_chars INT NOT NULL DEFAULT 0,
  ai_scripts INT NOT NULL DEFAULT 0,
  exports INT NOT NULL DEFAULT 0,
  PRIMARY KEY (subject, period)
);
CREATE TABLE IF NOT EXISTS ar_usage_requests (
  subject TEXT NOT NULL,
  request_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  result JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (subject, request_id)
);
CREATE TABLE IF NOT EXISTS ar_notifications (
  id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL,
  payload JSONB NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ar_sns_accounts (
  user_id BIGINT NOT NULL REFERENCES ar_users(id),
  provider TEXT NOT NULL,
  account_id TEXT NOT NULL DEFAULT '',
  account_name TEXT NOT NULL DEFAULT '',
  token_enc TEXT NOT NULL,
  refresh_enc TEXT,
  expires_at TIMESTAMPTZ,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, provider)
);
CREATE TABLE IF NOT EXISTS ar_oauth_states (
  state_digest TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES ar_users(id),
  provider TEXT NOT NULL,
  verifier TEXT,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS ar_publish_jobs (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES ar_users(id),
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  remote_id TEXT,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE ar_users ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ;
ALTER TABLE ar_users ADD COLUMN IF NOT EXISTS specialty TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS ar_specialty_trends (
 industry TEXT NOT NULL, specialty_key TEXT NOT NULL, attempted_day DATE NOT NULL,
 keywords JSONB NOT NULL DEFAULT '[]'::jsonb, updated_at TIMESTAMPTZ,
 PRIMARY KEY (industry, specialty_key)
);
ALTER TABLE ar_specialty_trends ADD COLUMN IF NOT EXISTS last_result TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS ar_specialty_trend_runs (
 run_date DATE PRIMARY KEY, status TEXT NOT NULL DEFAULT 'running',
 started_at TIMESTAMPTZ NOT NULL DEFAULT now(), finished_at TIMESTAMPTZ,
 attempted INTEGER NOT NULL DEFAULT 0, collected INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0
);
ALTER TABLE ar_users ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE ar_users ADD COLUMN IF NOT EXISTS login_email TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS ar_users_login_email_idx ON ar_users(login_email);
CREATE TABLE IF NOT EXISTS ar_email_codes (
 id UUID PRIMARY KEY, email TEXT NOT NULL, link_user_id BIGINT REFERENCES ar_users(id) ON DELETE CASCADE,
 code_hash TEXT NOT NULL, attempts INT NOT NULL DEFAULT 0, sent BOOLEAN NOT NULL DEFAULT false,
 expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS ar_email_codes_expiry_idx ON ar_email_codes(expires_at);
ALTER TABLE ar_email_codes ADD COLUMN IF NOT EXISTS contact_only BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS ar_email_deliveries (
  id UUID PRIMARY KEY, expires_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE ar_users ADD COLUMN IF NOT EXISTS comp_pro BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE ar_users ADD COLUMN IF NOT EXISTS trial_until TIMESTAMPTZ;
ALTER TABLE ar_users ADD COLUMN IF NOT EXISTS admin_note TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS ar_login_identities (
 provider TEXT NOT NULL, provider_user_id TEXT NOT NULL,
 user_id BIGINT NOT NULL REFERENCES ar_users(id), connected BOOLEAN NOT NULL DEFAULT true, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY (provider, provider_user_id), UNIQUE (provider, user_id)
);
ALTER TABLE ar_login_identities ADD COLUMN IF NOT EXISTS connected BOOLEAN NOT NULL DEFAULT true;
CREATE TABLE IF NOT EXISTS ar_login_states (
 state_digest TEXT PRIMARY KEY, browser_digest TEXT NOT NULL,
 user_id BIGINT REFERENCES ar_users(id), expires_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE ar_login_states ADD COLUMN IF NOT EXISTS admin_login BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE ar_login_states ADD COLUMN IF NOT EXISTS entry_path TEXT;
CREATE TABLE IF NOT EXISTS ar_auth_limits (
 key TEXT PRIMARY KEY, hits INT NOT NULL, expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS ar_phone_codes (
 id TEXT PRIMARY KEY, phone TEXT NOT NULL, purpose TEXT NOT NULL,
 code_hash TEXT NOT NULL, attempts INT NOT NULL DEFAULT 0, sent BOOLEAN NOT NULL DEFAULT false,
 consumed BOOLEAN NOT NULL DEFAULT false, expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS ar_projects (
 id UUID PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES ar_users(id),
 name TEXT NOT NULL, snapshot JSONB NOT NULL, revision INT NOT NULL DEFAULT 1,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ar_support_requests (
  id UUID PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES ar_users(id) ON DELETE CASCADE,
  device_hash TEXT NOT NULL, stage TEXT NOT NULL, project_id UUID REFERENCES ar_projects(id) ON DELETE SET NULL,
  state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting','assigned','approved')),
  operator_id BIGINT REFERENCES ar_users(id) ON DELETE CASCADE, operator_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '30 minutes',
  UNIQUE(user_id,device_hash)
);
ALTER TABLE ar_support_requests ADD COLUMN IF NOT EXISTS peer_id TEXT;
ALTER TABLE ar_support_requests ADD COLUMN IF NOT EXISTS handoff_hash TEXT;
ALTER TABLE ar_support_requests ADD COLUMN IF NOT EXISTS handoff_until TIMESTAMPTZ;
ALTER TABLE ar_support_requests ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE ar_support_requests ADD COLUMN IF NOT EXISTS call_code_hash TEXT;
ALTER TABLE ar_support_requests ADD COLUMN IF NOT EXISTS code_until TIMESTAMPTZ;
ALTER TABLE ar_support_requests ADD COLUMN IF NOT EXISTS redeemed_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS ar_support_agents(
  user_id BIGINT PRIMARY KEY REFERENCES ar_users(id) ON DELETE CASCADE,
  granted_by BIGINT REFERENCES ar_users(id) ON DELETE SET NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ar_support_call_code ON ar_support_requests(call_code_hash) WHERE call_code_hash IS NOT NULL;
ALTER TABLE ar_support_requests ADD COLUMN IF NOT EXISTS sharing_state TEXT;
ALTER TABLE ar_support_requests ADD COLUMN IF NOT EXISTS sharing_seen_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS ar_support_expiry ON ar_support_requests(expires_at);
CREATE INDEX IF NOT EXISTS ar_projects_user_idx ON ar_projects(user_id, updated_at);
CREATE TABLE IF NOT EXISTS ar_user_styles (
 user_id BIGINT PRIMARY KEY REFERENCES ar_users(id) ON DELETE CASCADE,
 styles JSONB NOT NULL DEFAULT '[]'::jsonb, revision INT NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS ar_worker_health (
 name TEXT PRIMARY KEY, last_success TIMESTAMPTZ NOT NULL, streak INT NOT NULL DEFAULT 1
);
ALTER TABLE ar_publish_jobs ADD COLUMN IF NOT EXISTS attempts INT NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS ar_sub_due_idx ON ar_subscriptions (status, current_period_end);
ALTER TABLE ar_publish_jobs ADD COLUMN IF NOT EXISTS request_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS ar_publish_request_idx ON ar_publish_jobs (user_id, request_key, provider);
ALTER TABLE ar_publish_jobs ADD COLUMN IF NOT EXISTS video_url TEXT;
ALTER TABLE ar_publish_jobs ADD COLUMN IF NOT EXISTS url TEXT;
ALTER TABLE ar_publish_jobs ADD COLUMN IF NOT EXISTS meta JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE ar_publish_jobs ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;
ALTER TABLE ar_publish_jobs ADD COLUMN IF NOT EXISTS caption TEXT;
ALTER TABLE ar_publish_jobs ADD COLUMN IF NOT EXISTS title TEXT;
CREATE INDEX IF NOT EXISTS ar_publish_user_idx ON ar_publish_jobs (user_id, created_at);
CREATE INDEX IF NOT EXISTS ar_publish_sched_idx ON ar_publish_jobs (status, scheduled_at);
CREATE TABLE IF NOT EXISTS ar_ig_dm_rules (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES ar_users(id) ON DELETE CASCADE,
  ig_account_id TEXT NOT NULL DEFAULT '',
  media_id TEXT NOT NULL DEFAULT '*',
  enabled BOOLEAN NOT NULL DEFAULT true,
  keywords TEXT NOT NULL DEFAULT '',
  match_mode TEXT NOT NULL DEFAULT 'contains',
  dm_text TEXT NOT NULL DEFAULT '',
  reply_text TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  sent_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ar_ig_dm_rules_ig_idx ON ar_ig_dm_rules (ig_account_id, media_id, enabled);
CREATE INDEX IF NOT EXISTS ar_ig_dm_rules_user_idx ON ar_ig_dm_rules (user_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS ar_ig_dm_logs (
  comment_id TEXT PRIMARY KEY,
  rule_id BIGINT REFERENCES ar_ig_dm_rules(id) ON DELETE SET NULL,
  user_id BIGINT NOT NULL REFERENCES ar_users(id) ON DELETE CASCADE,
  ig_account_id TEXT NOT NULL DEFAULT '',
  media_id TEXT NOT NULL DEFAULT '',
  commenter TEXT NOT NULL DEFAULT '',
  comment_text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'sent',
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ar_ig_dm_logs_user_idx ON ar_ig_dm_logs (user_id, created_at DESC);
`;

async function migrate() {
  if (!migrated) {
    migrated = getPool().query(SCHEMA).catch((e) => {
      migrated = null;
      throw e;
    });
  }
  return migrated;
}

async function query(text, params) {
  await migrate();
  return getPool().query(text, params);
}

// 트랜잭션: fn(client) 안에서 client.query 사용
async function tx(fn) {
  await migrate();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    throw e;
  } finally {
    client.release();
  }
}

// 테스트용: 연결 닫기
async function close() {
  if (pool) await pool.end();
  pool = null;
  migrated = null;
}

module.exports = { query, tx, migrate, close, connectionString };
