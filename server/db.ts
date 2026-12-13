import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

const DB_PATH = path.resolve(process.cwd(), 'akar.db');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS schools (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    npsn TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    level TEXT NOT NULL,
    address TEXT NOT NULL,
    district TEXT NOT NULL DEFAULT '',
    principal_name TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    created_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('pengawas', 'kepala_sekolah', 'guru')),
    school_id INTEGER REFERENCES schools(id) ON DELETE SET NULL,
    nip TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS teachers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    nip TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    subject TEXT NOT NULL,
    grade_level TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS monitoring (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    supervisor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    monitoring_date TEXT NOT NULL,
    academic_year TEXT NOT NULL DEFAULT '2026/2027',
    semester TEXT NOT NULL DEFAULT 'Ganjil',
    subject_observed TEXT NOT NULL,
    topic TEXT NOT NULL DEFAULT '',
    class_name TEXT NOT NULL DEFAULT '',
    general_notes TEXT NOT NULL DEFAULT '',
    conclusion TEXT NOT NULL DEFAULT '',
    priority_issues TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('draft', 'completed')),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS monitoring_details (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    monitoring_id INTEGER NOT NULL REFERENCES monitoring(id) ON DELETE CASCADE,
    aspect_number INTEGER NOT NULL CHECK (aspect_number BETWEEN 1 AND 7),
    aspect_name TEXT NOT NULL,
    guiding_questions_checked TEXT NOT NULL DEFAULT '[]',
    critical_notes TEXT NOT NULL DEFAULT '',
    improvement_plan TEXT NOT NULL DEFAULT '',
    has_evidence TEXT NOT NULL DEFAULT 'Belum Ada' CHECK (has_evidence IN ('Ada', 'Belum Ada')),
    evidence_notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE (monitoring_id, aspect_number)
  );

  CREATE TABLE IF NOT EXISTS evidence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    monitoring_detail_id INTEGER NOT NULL REFERENCES monitoring_details(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    original_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_type TEXT NOT NULL CHECK (file_type IN ('image', 'pdf', 'doc')),
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    uploaded_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS follow_ups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    monitoring_detail_id INTEGER NOT NULL UNIQUE REFERENCES monitoring_details(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'Belum Dilaksanakan' CHECK (status IN ('Belum Dilaksanakan', 'Proses', 'Selesai')),
    follow_up_date TEXT NOT NULL DEFAULT '',
    action_notes TEXT NOT NULL DEFAULT '',
    updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS coaching_reflections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    supervisor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    monitoring_id INTEGER REFERENCES monitoring(id) ON DELETE SET NULL,
    session_date TEXT NOT NULL,
    subject_name TEXT NOT NULL DEFAULT '',
    topic TEXT NOT NULL DEFAULT '',
    task1_rows_json TEXT NOT NULL DEFAULT '[]',
    coaching_opening TEXT NOT NULL DEFAULT '',
    coaching_evidence_probe TEXT NOT NULL DEFAULT '',
    coaching_gap_probe TEXT NOT NULL DEFAULT '',
    coaching_alternatives TEXT NOT NULL DEFAULT '',
    plan_priority TEXT NOT NULL DEFAULT '',
    plan_agreed_steps TEXT NOT NULL DEFAULT '',
    plan_support_needed TEXT NOT NULL DEFAULT '',
    plan_success_indicators TEXT NOT NULL DEFAULT '',
    plan_evidence_to_collect TEXT NOT NULL DEFAULT '',
    plan_next_monitoring_date TEXT NOT NULL DEFAULT '',
    products_json TEXT NOT NULL DEFAULT '[]',
    individual_reflection TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS computational_analyses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    supervisor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    monitoring_id INTEGER REFERENCES monitoring(id) ON DELETE SET NULL,
    session_date TEXT NOT NULL,
    subject_name TEXT NOT NULL DEFAULT '',
    class_name TEXT NOT NULL DEFAULT '',
    supervision_case TEXT NOT NULL DEFAULT '',
    ct_decomposition TEXT NOT NULL DEFAULT '',
    ct_pattern_recognition TEXT NOT NULL DEFAULT '',
    ct_abstraction TEXT NOT NULL DEFAULT '',
    ct_algorithmic_thinking TEXT NOT NULL DEFAULT '',
    reflection TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
  CREATE INDEX IF NOT EXISTS idx_users_school ON users(school_id);
  CREATE INDEX IF NOT EXISTS idx_teachers_school ON teachers(school_id);
  CREATE INDEX IF NOT EXISTS idx_teachers_user ON teachers(user_id);
  CREATE INDEX IF NOT EXISTS idx_monitoring_school ON monitoring(school_id);
  CREATE INDEX IF NOT EXISTS idx_monitoring_teacher ON monitoring(teacher_id);
  CREATE INDEX IF NOT EXISTS idx_monitoring_date ON monitoring(monitoring_date);
  CREATE INDEX IF NOT EXISTS idx_details_monitoring ON monitoring_details(monitoring_id);
  CREATE INDEX IF NOT EXISTS idx_evidence_detail ON evidence(monitoring_detail_id);
  CREATE INDEX IF NOT EXISTS idx_follow_ups_status ON follow_ups(status);
  CREATE INDEX IF NOT EXISTS idx_coaching_school ON coaching_reflections(school_id);
  CREATE INDEX IF NOT EXISTS idx_coaching_teacher ON coaching_reflections(teacher_id);
  CREATE INDEX IF NOT EXISTS idx_coaching_date ON coaching_reflections(session_date);
  CREATE INDEX IF NOT EXISTS idx_ct_school ON computational_analyses(school_id);
  CREATE INDEX IF NOT EXISTS idx_ct_teacher ON computational_analyses(teacher_id);
  CREATE INDEX IF NOT EXISTS idx_ct_date ON computational_analyses(session_date);
`);

function ensureColumn(table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

ensureColumn('monitoring', 'conclusion', "TEXT NOT NULL DEFAULT ''");
ensureColumn('monitoring', 'priority_issues', "TEXT NOT NULL DEFAULT ''");
ensureColumn('monitoring_details', 'evidence_notes', "TEXT NOT NULL DEFAULT ''");

