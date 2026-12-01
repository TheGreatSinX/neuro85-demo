import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_DIMENSIONS,
  DEFAULT_QUESTIONS,
  DEFAULT_SCORING_CONFIG,
} from '../src/shared/framework.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'facet64.db');
export const db = new DatabaseSync(DB_PATH);

export function initDatabase(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      consent_accepted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS dimensions (
      id TEXT PRIMARY KEY,
      order_index INTEGER NOT NULL,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      summary TEXT NOT NULL,
      pole_a_code TEXT NOT NULL,
      pole_a_label TEXT NOT NULL,
      pole_a_description TEXT NOT NULL,
      pole_b_code TEXT NOT NULL,
      pole_b_label TEXT NOT NULL,
      pole_b_description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      prompt TEXT NOT NULL,
      dimension_id TEXT NOT NULL,
      polarity TEXT NOT NULL,
      weight REAL NOT NULL DEFAULT 1.0,
      order_index INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      is_anchor INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (dimension_id) REFERENCES dimensions(id)
    );

    CREATE TABLE IF NOT EXISTS scoring_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      version_id TEXT NOT NULL,
      version_name TEXT NOT NULL,
      threshold INTEGER NOT NULL DEFAULT 50,
      tie_breaker TEXT NOT NULL DEFAULT 'primary-item',
      likert_points INTEGER NOT NULL DEFAULT 7,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assessments (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      access_secret_hash TEXT NOT NULL,
      share_token TEXT UNIQUE,
      is_shared INTEGER NOT NULL DEFAULT 0,
      version_id TEXT NOT NULL,
      answers_json TEXT NOT NULL,
      result_code TEXT NOT NULL,
      cluster_id TEXT NOT NULL,
      scores_json TEXT NOT NULL,
      clarity_index INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS profile_overrides (
      code TEXT PRIMARY KEY,
      archetype_name TEXT,
      tagline TEXT,
      overview TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      email TEXT,
      category TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT,
      actor_email TEXT,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      details_json TEXT,
      created_at TEXT NOT NULL
    );
  `);

  const userColumns = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!userColumns.some((col) => col.name === 'firebase_uid')) {
    db.exec('ALTER TABLE users ADD COLUMN firebase_uid TEXT;');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_firebase_uid ON users(firebase_uid);');

  seedDefaults();
}

function seedDefaults(): void {
  const dimCount = db.prepare('SELECT COUNT(*) as count FROM dimensions').get() as { count: number };
  if (dimCount.count === 0) {
    const insertDim = db.prepare(`
      INSERT INTO dimensions (
        id, order_index, name, short_name, summary,
        pole_a_code, pole_a_label, pole_a_description,
        pole_b_code, pole_b_label, pole_b_description
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const d of DEFAULT_DIMENSIONS) {
      insertDim.run(
        d.id,
        d.orderIndex,
        d.name,
        d.shortName,
        d.summary,
        d.poleACode,
        d.poleALabel,
        d.poleADescription,
        d.poleBCode,
        d.poleBLabel,
        d.poleBDescription
      );
    }
  }

  const qCount = db.prepare('SELECT COUNT(*) as count FROM questions').get() as { count: number };
  if (qCount.count === 0) {
    const insertQ = db.prepare(`
      INSERT INTO questions (
        id, prompt, dimension_id, polarity, weight, order_index, active, is_anchor
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const q of DEFAULT_QUESTIONS) {
      insertQ.run(
        q.id,
        q.prompt,
        q.dimensionId,
        q.polarity,
        q.weight,
        q.orderIndex,
        q.active ? 1 : 0,
        q.isAnchor ? 1 : 0
      );
    }
  }

  const cfgCount = db.prepare('SELECT COUNT(*) as count FROM scoring_config').get() as { count: number };
  if (cfgCount.count === 0) {
    db.prepare(`
      INSERT INTO scoring_config (
        id, version_id, version_name, threshold, tie_breaker, likert_points, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?)
    `).run(
      DEFAULT_SCORING_CONFIG.versionId,
      DEFAULT_SCORING_CONFIG.versionName,
      DEFAULT_SCORING_CONFIG.threshold,
      DEFAULT_SCORING_CONFIG.tieBreaker,
      DEFAULT_SCORING_CONFIG.likertPoints,
      new Date().toISOString()
    );
  }

  const settingsDefaults: Array<[string, string]> = [
    ['platformName', 'Neuro85'],
    ['privacyJurisdictionNotice', 'Compliant with RA 10173 (Data Privacy Act of 2012) & international privacy-by-design principles.'],
    ['announcementBanner', ''],
    ['allowGuestAssessments', 'true'],
  ];

  const insertSetting = db.prepare('INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, ?)');
  for (const [key, val] of settingsDefaults) {
    insertSetting.run(key, val);
  }
  db.prepare("UPDATE site_settings SET value = 'Neuro85' WHERE key = 'platformName' AND value = 'Facet64'").run();
}
