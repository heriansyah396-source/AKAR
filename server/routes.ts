import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express, { type Response } from 'express';
import multer from 'multer';
import { db, UPLOADS_DIR } from './db.ts';
import {
  createSession,
  deleteSession,
  hashPassword,
  requireAuth,
  requireRole,
  verifyPassword,
  type AuthenticatedRequest,
  type AuthUser,
} from './auth.ts';
import {
  EVIDENCE_STATUSES,
  FOLLOW_UP_STATUSES,
  MONITORING_ASPECTS,
  USER_ROLES,
  type UserRole,
} from './instruments.ts';
import importRouter from './importExport.ts';
import coachingRouter from './coaching.ts';

const router = express.Router();
router.use('/import', importRouter);
router.use('/coaching', coachingRouter);

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf', '.doc', '.docx']);
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, UPLOADS_DIR);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeName = `${crypto.randomUUID()}${ALLOWED_EXTENSIONS.has(ext) ? ext : ''}`;
      cb(null, safeName);
    },
  }),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Format berkas tidak didukung. Gunakan JPG, PNG, WEBP, PDF, DOC, atau DOCX.'));
      return;
    }
    cb(null, true);
  },
});

function detectFileCategory(ext: string): 'image' | 'pdf' | 'doc' {
  if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) return 'image';
  if (ext === '.pdf') return 'pdf';
  return 'doc';
}

function cleanStr(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function parsePositiveInt(val: unknown): number | null {
  const num = Number(val);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function canAccessSchool(user: AuthUser, schoolId: number): boolean {
  if (user.role === 'pengawas') return true;
  return user.school_id === schoolId;
}

interface MonitoringScopeRow {
  id: number;
  school_id: number;
  teacher_id: number;
  teacher_user_id: number | null;
  teacher_email: string;
}

function getMonitoringScope(monitoringId: number): MonitoringScopeRow | undefined {
  return db
    .prepare(
      `SELECT m.id, m.school_id, m.teacher_id, t.user_id AS teacher_user_id, t.email AS teacher_email
       FROM monitoring m
       JOIN teachers t ON t.id = m.teacher_id
       WHERE m.id = ?`
    )
    .get(monitoringId) as MonitoringScopeRow | undefined;
}

function canReadMonitoring(user: AuthUser, scope: MonitoringScopeRow): boolean {
  if (user.role === 'pengawas') return true;
  if (user.role === 'kepala_sekolah') return user.school_id === scope.school_id;
  if (user.role === 'guru') {
    return (
      scope.teacher_user_id === user.id ||
      (scope.teacher_email !== '' && scope.teacher_email.toLowerCase() === user.email.toLowerCase())
    );
  }
  return false;
}

function canEditMonitoring(user: AuthUser, scope: MonitoringScopeRow): boolean {
  if (user.role === 'pengawas') return true;
  if (user.role === 'kepala_sekolah') return user.school_id === scope.school_id;
  return false;
}

function safeUnlinkUpload(fileName: string): void {
  const resolved = path.resolve(UPLOADS_DIR, path.basename(fileName));
  if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
}

// ---------- AUTH & FIRST-RUN SETUP ----------

router.get('/auth/bootstrap-status', (_req, res: Response) => {
  const row = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  res.json({ needsSetup: row.count === 0 });
});

router.post('/auth/bootstrap', (req, res: Response) => {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (existing.count > 0) {
    res.status(409).json({ error: 'Akun pengawas utama sudah diaktifkan sebelumnya.' });
    return;
  }

  const name = cleanStr(req.body?.name, 120);
  const email = cleanStr(req.body?.email, 150).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const nip = cleanStr(req.body?.nip, 40);

  if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Nama lengkap dan email yang valid wajib diisi.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Kata sandi minimal 8 karakter.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const result = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, school_id, nip)
       VALUES (?, ?, ?, 'pengawas', NULL, ?)`
    )
    .run(name, email, passwordHash, nip);

  const userId = Number(result.lastInsertRowid);
  const token = createSession(userId);
  const user = db
    .prepare('SELECT id, name, email, role, school_id, nip FROM users WHERE id = ?')
    .get(userId) as unknown as AuthUser;

  res.status(201).json({ token, user });
});

router.post('/auth/login', (req, res: Response) => {
  const email = cleanStr(req.body?.email, 150).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
    return;
  }

  const userRow = db
    .prepare(
      'SELECT id, name, email, password_hash, role, school_id, nip FROM users WHERE lower(email) = ?'
    )
    .get(email) as (AuthUser & { password_hash: string }) | undefined;

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
    return;
  }

  const token = createSession(userRow.id);
  res.json({
    token,
    user: {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      role: userRow.role,
      school_id: userRow.school_id,
      nip: userRow.nip,
    },
  });
});

router.post('/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.tokenHash) {
    deleteSession(req.tokenHash);
  }
  res.json({ ok: true });
});

router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  let schoolName: string | null = null;
  if (user.school_id) {
    const s = db.prepare('SELECT name FROM schools WHERE id = ?').get(user.school_id) as
      | { name: string }
      | undefined;
    schoolName = s?.name ?? null;
  }
  res.json({ user: { ...user, school_name: schoolName } });
});

// ---------- USER MANAGEMENT (PENGAWAS ONLY) ----------

router.get(
  '/users',
  requireAuth,
  requireRole('pengawas'),
  (_req: AuthenticatedRequest, res: Response) => {
    const users = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.role, u.school_id, u.nip, u.created_at,
                s.name AS school_name
         FROM users u
         LEFT JOIN schools s ON s.id = u.school_id
         ORDER BY u.created_at DESC`
      )
      .all();
    res.json({ users });
  }
);

router.post(
  '/users',
  requireAuth,
  requireRole('pengawas'),
  (req: AuthenticatedRequest, res: Response) => {
    const name = cleanStr(req.body?.name, 120);
    const email = cleanStr(req.body?.email, 150).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role as UserRole;
    const schoolId = req.body?.school_id ? parsePositiveInt(req.body.school_id) : null;
    const teacherId = req.body?.teacher_id ? parsePositiveInt(req.body.teacher_id) : null;
    const nip = cleanStr(req.body?.nip, 40);

    if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Nama lengkap dan email yang valid wajib diisi.' });
      return;
    }
    if (!USER_ROLES.includes(role)) {
      res.status(400).json({ error: 'Peran pengguna tidak valid.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Kata sandi minimal 8 karakter.' });
      return;
    }
    if ((role === 'kepala_sekolah' || role === 'guru') && !schoolId) {
      res.status(400).json({ error: 'Kepala Sekolah dan Guru wajib terhubung ke salah satu sekolah.' });
      return;
    }
    if (schoolId) {
      const schoolExists = db.prepare('SELECT id FROM schools WHERE id = ?').get(schoolId);
      if (!schoolExists) {
        res.status(400).json({ error: 'Sekolah yang dipilih tidak ditemukan.' });
        return;
      }
    }

    const dup = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
    if (dup) {
      res.status(409).json({ error: 'Email sudah terdaftar pada akun lain.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const result = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, school_id, nip)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(name, email, passwordHash, role, schoolId, nip);

    const newUserId = Number(result.lastInsertRowid);
    if (role === 'guru' && teacherId) {
      db.prepare('UPDATE teachers SET user_id = ? WHERE id = ? AND school_id = ?').run(
        newUserId,
        teacherId,
        schoolId
      );
    }

    const created = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.role, u.school_id, u.nip, u.created_at,
                s.name AS school_name
         FROM users u
         LEFT JOIN schools s ON s.id = u.school_id
         WHERE u.id = ?`
      )
      .get(newUserId);

    res.status(201).json({ user: created });
  }
);

router.delete(
  '/users/:id',
  requireAuth,
  requireRole('pengawas'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID pengguna tidak valid.' });
      return;
    }
    if (id === req.user!.id) {
      res.status(400).json({ error: 'Anda tidak dapat menghapus akun yang sedang digunakan.' });
      return;
    }
    const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    res.json({ ok: true });
  }
);

// ---------- INSTRUMENTS ----------

router.get('/instruments', requireAuth, (_req, res: Response) => {
  res.json({ aspects: MONITORING_ASPECTS });
});

// ---------- DASHBOARD (100% REAL DATABASE METRICS) ----------

router.get('/dashboard', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;

  let schoolFilterSql = '';
  let monitoringFilterSql = '';
  const params: (string | number)[] = [];

  if (user.role === 'kepala_sekolah') {
    schoolFilterSql = ' WHERE id = ?';
    monitoringFilterSql = ' WHERE m.school_id = ?';
    params.push(user.school_id ?? -1);
  } else if (user.role === 'guru') {
    schoolFilterSql = ' WHERE id = ?';
    monitoringFilterSql = ' WHERE (t.user_id = ? OR lower(t.email) = ?)';
  }

  const totalSchools =
    user.role === 'pengawas'
      ? (db.prepare('SELECT COUNT(*) AS c FROM schools').get() as { c: number }).c
      : user.school_id
      ? (db.prepare('SELECT COUNT(*) AS c FROM schools WHERE id = ?').get(user.school_id) as { c: number }).c
      : 0;

  let totalTeachers = 0;
  if (user.role === 'pengawas') {
    totalTeachers = (db.prepare('SELECT COUNT(*) AS c FROM teachers').get() as { c: number }).c;
  } else if (user.role === 'kepala_sekolah') {
    totalTeachers = (
      db
        .prepare('SELECT COUNT(*) AS c FROM teachers WHERE school_id = ?')
        .get(user.school_id ?? -1) as { c: number }
    ).c;
  } else {
    totalTeachers = (
      db
        .prepare('SELECT COUNT(*) AS c FROM teachers WHERE user_id = ? OR lower(email) = ?')
        .get(user.id, user.email.toLowerCase()) as { c: number }
    ).c;
  }

  let totalMonitoring = 0;
  let followUpCompleted = 0;
  let followUpPending = 0;

  const monParams: (string | number)[] =
    user.role === 'pengawas'
      ? []
      : user.role === 'kepala_sekolah'
      ? [user.school_id ?? -1]
      : [user.id, user.email.toLowerCase()];

  totalMonitoring = (
    db
      .prepare(
        `SELECT COUNT(*) AS c
         FROM monitoring m
         JOIN teachers t ON t.id = m.teacher_id
         ${monitoringFilterSql}`
      )
      .get(...monParams) as { c: number }
  ).c;

  const followStats = db
    .prepare(
      `SELECT
         SUM(CASE WHEN f.status = 'Selesai' THEN 1 ELSE 0 END) AS completed,
         SUM(CASE WHEN f.status IN ('Belum Dilaksanakan', 'Proses') THEN 1 ELSE 0 END) AS pending
       FROM follow_ups f
       JOIN monitoring_details md ON md.id = f.monitoring_detail_id
       JOIN monitoring m ON m.id = md.monitoring_id
       JOIN teachers t ON t.id = m.teacher_id
       ${monitoringFilterSql}`
    )
    .get(...monParams) as { completed: number | null; pending: number | null };

  followUpCompleted = followStats.completed ?? 0;
  followUpPending = followStats.pending ?? 0;

  const aspectRows = db
    .prepare(
      `SELECT
         md.aspect_number,
         COUNT(md.id) AS total_observations,
         SUM(CASE WHEN trim(md.critical_notes) != '' THEN 1 ELSE 0 END) AS with_notes,
         SUM(CASE WHEN md.has_evidence = 'Ada' THEN 1 ELSE 0 END) AS with_evidence,
         SUM(CASE WHEN f.status = 'Selesai' THEN 1 ELSE 0 END) AS fu_done,
         SUM(CASE WHEN f.status = 'Proses' THEN 1 ELSE 0 END) AS fu_process,
         SUM(CASE WHEN f.status = 'Belum Dilaksanakan' THEN 1 ELSE 0 END) AS fu_pending
       FROM monitoring_details md
       JOIN monitoring m ON m.id = md.monitoring_id
       JOIN teachers t ON t.id = m.teacher_id
       LEFT JOIN follow_ups f ON f.monitoring_detail_id = md.id
       ${monitoringFilterSql}
       GROUP BY md.aspect_number`
    )
    .all(...monParams) as Array<{
    aspect_number: number;
    total_observations: number;
    with_notes: number;
    with_evidence: number;
    fu_done: number;
    fu_process: number;
    fu_pending: number;
  }>;

  const aspectMap = new Map(aspectRows.map((r) => [r.aspect_number, r]));
  const aspectSummary = MONITORING_ASPECTS.map((aspect) => {
    const stat = aspectMap.get(aspect.aspectNumber);
    return {
      aspectNumber: aspect.aspectNumber,
      aspectName: aspect.aspectName,
      shortTitle: aspect.shortTitle,
      totalObservations: stat?.total_observations ?? 0,
      withNotes: stat?.with_notes ?? 0,
      withEvidence: stat?.with_evidence ?? 0,
      followUpDone: stat?.fu_done ?? 0,
      followUpProcess: stat?.fu_process ?? 0,
      followUpPending: stat?.fu_pending ?? 0,
    };
  });

  const recentMonitoring = db
    .prepare(
      `SELECT
         m.id,
         m.monitoring_date,
         m.subject_observed,
         m.topic,
         m.class_name,
         m.status,
         s.name AS school_name,
         t.name AS teacher_name,
         u.name AS supervisor_name,
         (SELECT COUNT(*) FROM monitoring_details md2
          JOIN follow_ups f2 ON f2.monitoring_detail_id = md2.id
          WHERE md2.monitoring_id = m.id AND f2.status = 'Selesai') AS follow_up_done_count,
         (SELECT COUNT(*) FROM monitoring_details md3
          WHERE md3.monitoring_id = m.id AND md3.has_evidence = 'Ada') AS evidence_count
       FROM monitoring m
       JOIN schools s ON s.id = m.school_id
       JOIN teachers t ON t.id = m.teacher_id
       JOIN users u ON u.id = m.supervisor_id
       ${monitoringFilterSql}
       ORDER BY m.monitoring_date DESC, m.id DESC
       LIMIT 8`
    )
    .all(...monParams);

  void schoolFilterSql;
  void params;

  res.json({
    stats: {
      totalSchools,
      totalTeachers,
      totalMonitoring,
      followUpCompleted,
      followUpPending,
    },
    aspectSummary,
    recentMonitoring,
  });
});

// ---------- SCHOOLS CRUD ----------

router.get('/schools', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const q = cleanStr(req.query.q, 100);
  const like = `%${q}%`;

  let sql = `
    SELECT s.*,
      (SELECT COUNT(*) FROM teachers t WHERE t.school_id = s.id) AS teacher_count,
      (SELECT COUNT(*) FROM monitoring m WHERE m.school_id = s.id) AS monitoring_count
    FROM schools s
    WHERE (s.name LIKE ? OR s.npsn LIKE ? OR s.district LIKE ?)
  `;
  const params: (string | number)[] = [like, like, like];

  if (user.role !== 'pengawas') {
    sql += ' AND s.id = ?';
    params.push(user.school_id ?? -1);
  }

  sql += ' ORDER BY s.name ASC';
  const schools = db.prepare(sql).all(...params);
  res.json({ schools });
});

router.post(
  '/schools',
  requireAuth,
  requireRole('pengawas'),
  (req: AuthenticatedRequest, res: Response) => {
    const npsn = cleanStr(req.body?.npsn, 20);
    const name = cleanStr(req.body?.name, 160);
    const level = cleanStr(req.body?.level, 30);
    const address = cleanStr(req.body?.address, 300);
    const district = cleanStr(req.body?.district, 120);
    const principalName = cleanStr(req.body?.principal_name, 120);
    const phone = cleanStr(req.body?.phone, 40);

    if (!npsn || !name || !level || !address) {
      res.status(400).json({ error: 'NPSN, nama sekolah, jenjang, dan alamat wajib diisi.' });
      return;
    }

    const dup = db.prepare('SELECT id FROM schools WHERE npsn = ?').get(npsn);
    if (dup) {
      res.status(409).json({ error: 'NPSN sudah terdaftar pada sekolah lain.' });
      return;
    }

    const result = db
      .prepare(
        `INSERT INTO schools (npsn, name, level, address, district, principal_name, phone, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(npsn, name, level, address, district, principalName, phone, req.user!.id);

    const school = db
      .prepare(
        `SELECT s.*, 0 AS teacher_count, 0 AS monitoring_count FROM schools s WHERE s.id = ?`
      )
      .get(Number(result.lastInsertRowid));

    res.status(201).json({ school });
  }
);

router.put(
  '/schools/:id',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID sekolah tidak valid.' });
      return;
    }
    if (!canAccessSchool(req.user!, id)) {
      res.status(403).json({ error: 'Anda hanya dapat mengubah data sekolah Anda sendiri.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM schools WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'Sekolah tidak ditemukan.' });
      return;
    }

    const npsn = cleanStr(req.body?.npsn, 20);
    const name = cleanStr(req.body?.name, 160);
    const level = cleanStr(req.body?.level, 30);
    const address = cleanStr(req.body?.address, 300);
    const district = cleanStr(req.body?.district, 120);
    const principalName = cleanStr(req.body?.principal_name, 120);
    const phone = cleanStr(req.body?.phone, 40);

    if (!npsn || !name || !level || !address) {
      res.status(400).json({ error: 'NPSN, nama sekolah, jenjang, dan alamat wajib diisi.' });
      return;
    }

    const dup = db.prepare('SELECT id FROM schools WHERE npsn = ? AND id != ?').get(npsn, id);
    if (dup) {
      res.status(409).json({ error: 'NPSN sudah digunakan sekolah lain.' });
      return;
    }

    db.prepare(
      `UPDATE schools
       SET npsn = ?, name = ?, level = ?, address = ?, district = ?, principal_name = ?, phone = ?
       WHERE id = ?`
    ).run(npsn, name, level, address, district, principalName, phone, id);

    const school = db
      .prepare(
        `SELECT s.*,
           (SELECT COUNT(*) FROM teachers t WHERE t.school_id = s.id) AS teacher_count,
           (SELECT COUNT(*) FROM monitoring m WHERE m.school_id = s.id) AS monitoring_count
         FROM schools s WHERE s.id = ?`
      )
      .get(id);

    res.json({ school });
  }
);

router.delete(
  '/schools/:id',
  requireAuth,
  requireRole('pengawas'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID sekolah tidak valid.' });
      return;
    }
    const existing = db.prepare('SELECT id FROM schools WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'Sekolah tidak ditemukan.' });
      return;
    }

    const files = db
      .prepare(
        `SELECT e.file_name
         FROM evidence e
         JOIN monitoring_details md ON md.id = e.monitoring_detail_id
         JOIN monitoring m ON m.id = md.monitoring_id
         WHERE m.school_id = ?`
      )
      .all(id) as Array<{ file_name: string }>;

    db.prepare('DELETE FROM schools WHERE id = ?').run(id);
    for (const f of files) safeUnlinkUpload(f.file_name);

    res.json({ ok: true });
  }
);

// ---------- TEACHERS CRUD ----------

router.get('/teachers', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const q = cleanStr(req.query.q, 100);
  const like = `%${q}%`;
  const schoolFilter = parsePositiveInt(req.query.school_id);

  let sql = `
    SELECT t.*, s.name AS school_name,
      (SELECT COUNT(*) FROM monitoring m WHERE m.teacher_id = t.id) AS monitoring_count
    FROM teachers t
    JOIN schools s ON s.id = t.school_id
    WHERE (t.name LIKE ? OR t.nip LIKE ? OR t.subject LIKE ? OR s.name LIKE ?)
  `;
  const params: (string | number)[] = [like, like, like, like];

  if (user.role === 'kepala_sekolah') {
    sql += ' AND t.school_id = ?';
    params.push(user.school_id ?? -1);
  } else if (user.role === 'guru') {
    sql += ' AND (t.user_id = ? OR lower(t.email) = ?)';
    params.push(user.id, user.email.toLowerCase());
  } else if (schoolFilter) {
    sql += ' AND t.school_id = ?';
    params.push(schoolFilter);
  }

  sql += ' ORDER BY s.name ASC, t.name ASC';
  const teachers = db.prepare(sql).all(...params);
  res.json({ teachers });
});

router.post(
  '/teachers',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const schoolId =
      user.role === 'kepala_sekolah'
        ? user.school_id
        : parsePositiveInt(req.body?.school_id);
    const nip = cleanStr(req.body?.nip, 40);
    const name = cleanStr(req.body?.name, 140);
    const subject = cleanStr(req.body?.subject, 120);
    const gradeLevel = cleanStr(req.body?.grade_level, 40);
    const email = cleanStr(req.body?.email, 150).toLowerCase();
    const phone = cleanStr(req.body?.phone, 40);

    if (!schoolId || !name || !subject) {
      res.status(400).json({ error: 'Sekolah, nama guru, dan mata pelajaran wajib diisi.' });
      return;
    }

    const school = db.prepare('SELECT id FROM schools WHERE id = ?').get(schoolId);
    if (!school) {
      res.status(400).json({ error: 'Sekolah yang dipilih tidak ditemukan.' });
      return;
    }

    let linkedUserId: number | null = null;
    if (email) {
      const matchedUser = db
        .prepare("SELECT id FROM users WHERE lower(email) = ? AND role = 'guru'")
        .get(email) as { id: number } | undefined;
      linkedUserId = matchedUser?.id ?? null;
    }

    const result = db
      .prepare(
        `INSERT INTO teachers (school_id, nip, name, subject, grade_level, email, phone, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(schoolId, nip, name, subject, gradeLevel, email, phone, linkedUserId);

    const teacher = db
      .prepare(
        `SELECT t.*, s.name AS school_name, 0 AS monitoring_count
         FROM teachers t
         JOIN schools s ON s.id = t.school_id
         WHERE t.id = ?`
      )
      .get(Number(result.lastInsertRowid));

    res.status(201).json({ teacher });
  }
);

router.put(
  '/teachers/:id',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID guru tidak valid.' });
      return;
    }

    const existing = db
      .prepare('SELECT id, school_id FROM teachers WHERE id = ?')
      .get(id) as { id: number; school_id: number } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Data guru tidak ditemukan.' });
      return;
    }

    const user = req.user!;
    if (!canAccessSchool(user, existing.school_id)) {
      res.status(403).json({ error: 'Anda tidak dapat mengubah data guru di sekolah lain.' });
      return;
    }

    const schoolId =
      user.role === 'kepala_sekolah'
        ? user.school_id!
        : parsePositiveInt(req.body?.school_id) ?? existing.school_id;
    const nip = cleanStr(req.body?.nip, 40);
    const name = cleanStr(req.body?.name, 140);
    const subject = cleanStr(req.body?.subject, 120);
    const gradeLevel = cleanStr(req.body?.grade_level, 40);
    const email = cleanStr(req.body?.email, 150).toLowerCase();
    const phone = cleanStr(req.body?.phone, 40);

    if (!name || !subject) {
      res.status(400).json({ error: 'Nama guru dan mata pelajaran wajib diisi.' });
      return;
    }

    db.prepare(
      `UPDATE teachers
       SET school_id = ?, nip = ?, name = ?, subject = ?, grade_level = ?, email = ?, phone = ?
       WHERE id = ?`
    ).run(schoolId, nip, name, subject, gradeLevel, email, phone, id);

    const teacher = db
      .prepare(
        `SELECT t.*, s.name AS school_name,
           (SELECT COUNT(*) FROM monitoring m WHERE m.teacher_id = t.id) AS monitoring_count
         FROM teachers t
         JOIN schools s ON s.id = t.school_id
         WHERE t.id = ?`
      )
      .get(id);

    res.json({ teacher });
  }
);

router.delete(
  '/teachers/:id',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID guru tidak valid.' });
      return;
    }
    const existing = db
      .prepare('SELECT id, school_id FROM teachers WHERE id = ?')
      .get(id) as { id: number; school_id: number } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Data guru tidak ditemukan.' });
      return;
    }
    if (!canAccessSchool(req.user!, existing.school_id)) {
      res.status(403).json({ error: 'Anda tidak berwenang menghapus guru sekolah lain.' });
      return;
    }

    const files = db
      .prepare(
        `SELECT e.file_name
         FROM evidence e
         JOIN monitoring_details md ON md.id = e.monitoring_detail_id
         JOIN monitoring m ON m.id = md.monitoring_id
         WHERE m.teacher_id = ?`
      )
      .all(id) as Array<{ file_name: string }>;

    db.prepare('DELETE FROM teachers WHERE id = ?').run(id);
    for (const f of files) safeUnlinkUpload(f.file_name);

    res.json({ ok: true });
  }
);

// ---------- MONITORING & 7 ASPECTS ----------

router.get('/monitoring', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const q = cleanStr(req.query.q, 100);
  const like = `%${q}%`;
  const schoolId = parsePositiveInt(req.query.school_id);
  const teacherId = parsePositiveInt(req.query.teacher_id);

  let sql = `
    SELECT m.*,
           s.name AS school_name, s.npsn AS school_npsn,
           t.name AS teacher_name, t.nip AS teacher_nip, t.subject AS teacher_subject,
           u.name AS supervisor_name,
           (SELECT COUNT(*) FROM monitoring_details md
            JOIN follow_ups f ON f.monitoring_detail_id = md.id
            WHERE md.monitoring_id = m.id AND f.status = 'Selesai') AS follow_up_done_count,
           (SELECT COUNT(*) FROM monitoring_details md
            WHERE md.monitoring_id = m.id AND md.has_evidence = 'Ada') AS evidence_count
    FROM monitoring m
    JOIN schools s ON s.id = m.school_id
    JOIN teachers t ON t.id = m.teacher_id
    JOIN users u ON u.id = m.supervisor_id
    WHERE (s.name LIKE ? OR t.name LIKE ? OR m.subject_observed LIKE ? OR m.topic LIKE ?)
  `;
  const params: (string | number)[] = [like, like, like, like];

  if (user.role === 'kepala_sekolah') {
    sql += ' AND m.school_id = ?';
    params.push(user.school_id ?? -1);
  } else if (user.role === 'guru') {
    sql += ' AND (t.user_id = ? OR lower(t.email) = ?)';
    params.push(user.id, user.email.toLowerCase());
  }

  if (schoolId) {
    sql += ' AND m.school_id = ?';
    params.push(schoolId);
  }
  if (teacherId) {
    sql += ' AND m.teacher_id = ?';
    params.push(teacherId);
  }

  sql += ' ORDER BY m.monitoring_date DESC, m.id DESC';
  const records = db.prepare(sql).all(...params);
  res.json({ monitoring: records });
});

function loadFullMonitoring(monitoringId: number) {
  const header = db
    .prepare(
      `SELECT m.*,
              s.name AS school_name, s.npsn AS school_npsn, s.level AS school_level,
              s.address AS school_address, s.district AS school_district, s.principal_name,
              t.name AS teacher_name, t.nip AS teacher_nip, t.subject AS teacher_subject,
              t.grade_level AS teacher_grade_level,
              u.name AS supervisor_name, u.nip AS supervisor_nip, u.role AS supervisor_role
       FROM monitoring m
       JOIN schools s ON s.id = m.school_id
       JOIN teachers t ON t.id = m.teacher_id
       JOIN users u ON u.id = m.supervisor_id
       WHERE m.id = ?`
    )
    .get(monitoringId);

  if (!header) return null;

  const detailRows = db
    .prepare(
      `SELECT md.*,
              f.id AS follow_up_id, f.status AS follow_up_status,
              f.follow_up_date, f.action_notes, f.updated_at AS follow_up_updated_at
       FROM monitoring_details md
       LEFT JOIN follow_ups f ON f.monitoring_detail_id = md.id
       WHERE md.monitoring_id = ?
       ORDER BY md.aspect_number ASC`
    )
    .all(monitoringId) as Array<Record<string, unknown>>;

  const details = detailRows.map((row) => {
    const detailId = Number(row.id);
    const evidenceList = db
      .prepare(
        `SELECT e.id, e.monitoring_detail_id, e.file_name, e.original_name,
                e.file_type, e.mime_type, e.file_size, e.caption, e.created_at,
                u.name AS uploaded_by_name
         FROM evidence e
         JOIN users u ON u.id = e.uploaded_by
         WHERE e.monitoring_detail_id = ?
         ORDER BY e.created_at DESC`
      )
      .all(detailId);

    let checkedPrompts: number[] = [];
    try {
      const parsed = JSON.parse(String(row.guiding_questions_checked || '[]'));
      if (Array.isArray(parsed)) {
        checkedPrompts = parsed.filter((x) => typeof x === 'number');
      }
    } catch {
      checkedPrompts = [];
    }

    const meta = MONITORING_ASPECTS.find((a) => a.aspectNumber === Number(row.aspect_number));

    return {
      id: detailId,
      monitoring_id: Number(row.monitoring_id),
      aspect_number: Number(row.aspect_number),
      aspect_name: String(row.aspect_name),
      short_title: meta?.shortTitle ?? String(row.aspect_name),
      focus_area: meta?.focusArea ?? '',
      guiding_questions: meta?.guidingQuestions ?? [],
      guiding_questions_checked: checkedPrompts,
      critical_notes: String(row.critical_notes || ''),
      improvement_plan: String(row.improvement_plan || ''),
      has_evidence: String(row.has_evidence || 'Belum Ada'),
      evidence_notes: String(row.evidence_notes || ''),
      updated_at: String(row.updated_at || ''),
      evidence: evidenceList,
      follow_up: {
        id: row.follow_up_id ? Number(row.follow_up_id) : null,
        status: String(row.follow_up_status || 'Belum Dilaksanakan'),
        follow_up_date: String(row.follow_up_date || ''),
        action_notes: String(row.action_notes || ''),
        updated_at: String(row.follow_up_updated_at || ''),
      },
    };
  });

  return { ...header, details };
}

router.get('/monitoring/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID pemantauan tidak valid.' });
    return;
  }
  const scope = getMonitoringScope(id);
  if (!scope) {
    res.status(404).json({ error: 'Data pemantauan tidak ditemukan.' });
    return;
  }
  if (!canReadMonitoring(req.user!, scope)) {
    res.status(403).json({ error: 'Anda tidak berwenang melihat data pemantauan ini.' });
    return;
  }

  const monitoring = loadFullMonitoring(id);
  res.json({ monitoring });
});

interface AspectInputPayload {
  aspect_number: number;
  guiding_questions_checked?: number[];
  critical_notes?: string;
  improvement_plan?: string;
  has_evidence?: string;
  follow_up_status?: string;
  follow_up_date?: string;
  action_notes?: string;
}

router.post(
  '/monitoring',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const schoolId =
      user.role === 'kepala_sekolah'
        ? user.school_id
        : parsePositiveInt(req.body?.school_id);
    const teacherId = parsePositiveInt(req.body?.teacher_id);
    const monitoringDate = cleanStr(req.body?.monitoring_date, 20);
    const academicYear = cleanStr(req.body?.academic_year, 30) || '2026/2027';
    const semester = cleanStr(req.body?.semester, 20) || 'Ganjil';
    const subjectObserved = cleanStr(req.body?.subject_observed, 140);
    const topic = cleanStr(req.body?.topic, 250);
    const className = cleanStr(req.body?.class_name, 50);
    const generalNotes = cleanStr(req.body?.general_notes, 2000);
    const conclusion = cleanStr(req.body?.conclusion, 4000);
    const priorityIssues = cleanStr(req.body?.priority_issues, 4000);
    const status = req.body?.status === 'draft' ? 'draft' : 'completed';

    if (!schoolId || !teacherId || !monitoringDate || !subjectObserved) {
      res.status(400).json({
        error: 'Sekolah, guru, tanggal pemantauan, dan mata pelajaran wajib diisi.',
      });
      return;
    }

    const teacherRow = db
      .prepare('SELECT id, school_id FROM teachers WHERE id = ?')
      .get(teacherId) as { id: number; school_id: number } | undefined;

    if (!teacherRow || teacherRow.school_id !== schoolId) {
      res.status(400).json({
        error: 'Guru yang dipilih tidak terdaftar di sekolah tersebut.',
      });
      return;
    }

    const aspectInputs: AspectInputPayload[] = Array.isArray(req.body?.aspects)
      ? req.body.aspects
      : [];
    const inputMap = new Map(aspectInputs.map((a) => [Number(a.aspect_number), a]));

    db.exec('BEGIN');
    try {
      const mRes = db
        .prepare(
          `INSERT INTO monitoring
           (school_id, teacher_id, supervisor_id, monitoring_date, academic_year, semester,
            subject_observed, topic, class_name, general_notes, conclusion, priority_issues, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          schoolId,
          teacherId,
          user.id,
          monitoringDate,
          academicYear,
          semester,
          subjectObserved,
          topic,
          className,
          generalNotes,
          conclusion,
          priorityIssues,
          status
        );

      const monitoringId = Number(mRes.lastInsertRowid);

      const insertDetail = db.prepare(
        `INSERT INTO monitoring_details
         (monitoring_id, aspect_number, aspect_name, guiding_questions_checked,
          critical_notes, improvement_plan, has_evidence)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      const insertFollowUp = db.prepare(
        `INSERT INTO follow_ups
         (monitoring_detail_id, status, follow_up_date, action_notes, updated_by)
         VALUES (?, ?, ?, ?, ?)`
      );

      for (const aspect of MONITORING_ASPECTS) {
        const input = inputMap.get(aspect.aspectNumber);
        const checkedArr = Array.isArray(input?.guiding_questions_checked)
          ? input!.guiding_questions_checked.filter(
              (idx) => Number.isInteger(idx) && idx >= 0 && idx < aspect.guidingQuestions.length
            )
          : [];
        const criticalNotes = cleanStr(input?.critical_notes, 4000);
        const improvementPlan = cleanStr(input?.improvement_plan, 4000);
        const hasEvidence = EVIDENCE_STATUSES.includes(
          input?.has_evidence as (typeof EVIDENCE_STATUSES)[number]
        )
          ? input!.has_evidence!
          : 'Belum Ada';

        const dRes = insertDetail.run(
          monitoringId,
          aspect.aspectNumber,
          aspect.aspectName,
          JSON.stringify(checkedArr),
          criticalNotes,
          improvementPlan,
          hasEvidence
        );

        const detailId = Number(dRes.lastInsertRowid);
        const fuStatus = FOLLOW_UP_STATUSES.includes(
          input?.follow_up_status as (typeof FOLLOW_UP_STATUSES)[number]
        )
          ? input!.follow_up_status!
          : 'Belum Dilaksanakan';
        const fuDate = cleanStr(input?.follow_up_date, 20);
        const actionNotes = cleanStr(input?.action_notes, 2000);

        insertFollowUp.run(detailId, fuStatus, fuDate, actionNotes, user.id);
      }

      db.exec('COMMIT');
      const created = loadFullMonitoring(monitoringId);
      res.status(201).json({ monitoring: created });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
);

router.put(
  '/monitoring/:id',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID pemantauan tidak valid.' });
      return;
    }
    const scope = getMonitoringScope(id);
    if (!scope) {
      res.status(404).json({ error: 'Data pemantauan tidak ditemukan.' });
      return;
    }
    if (!canEditMonitoring(req.user!, scope)) {
      res.status(403).json({ error: 'Anda tidak berwenang mengubah pemantauan sekolah lain.' });
      return;
    }

    const monitoringDate = cleanStr(req.body?.monitoring_date, 20);
    const academicYear = cleanStr(req.body?.academic_year, 30) || '2026/2027';
    const semester = cleanStr(req.body?.semester, 20) || 'Ganjil';
    const subjectObserved = cleanStr(req.body?.subject_observed, 140);
    const topic = cleanStr(req.body?.topic, 250);
    const className = cleanStr(req.body?.class_name, 50);
    const generalNotes = cleanStr(req.body?.general_notes, 2000);
    const conclusion = cleanStr(req.body?.conclusion, 4000);
    const priorityIssues = cleanStr(req.body?.priority_issues, 4000);
    const status = req.body?.status === 'draft' ? 'draft' : 'completed';

    if (!monitoringDate || !subjectObserved) {
      res.status(400).json({ error: 'Tanggal pemantauan dan mata pelajaran wajib diisi.' });
      return;
    }

    const aspectInputs: AspectInputPayload[] = Array.isArray(req.body?.aspects)
      ? req.body.aspects
      : [];

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE monitoring
         SET monitoring_date = ?, academic_year = ?, semester = ?,
             subject_observed = ?, topic = ?, class_name = ?, general_notes = ?,
             conclusion = ?, priority_issues = ?,
             status = ?, updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(
        monitoringDate,
        academicYear,
        semester,
        subjectObserved,
        topic,
        className,
        generalNotes,
        conclusion,
        priorityIssues,
        status,
        id
      );

      for (const input of aspectInputs) {
        const aspectNumber = Number(input.aspect_number);
        const aspectMeta = MONITORING_ASPECTS.find((a) => a.aspectNumber === aspectNumber);
        if (!aspectMeta) continue;

        const checkedArr = Array.isArray(input.guiding_questions_checked)
          ? input.guiding_questions_checked.filter(
              (idx) => Number.isInteger(idx) && idx >= 0 && idx < aspectMeta.guidingQuestions.length
            )
          : [];
        const criticalNotes = cleanStr(input.critical_notes, 4000);
        const improvementPlan = cleanStr(input.improvement_plan, 4000);
        const hasEvidence = EVIDENCE_STATUSES.includes(
          input.has_evidence as (typeof EVIDENCE_STATUSES)[number]
        )
          ? input.has_evidence!
          : 'Belum Ada';

        db.prepare(
          `UPDATE monitoring_details
           SET guiding_questions_checked = ?, critical_notes = ?, improvement_plan = ?,
               has_evidence = ?, updated_at = datetime('now', 'localtime')
           WHERE monitoring_id = ? AND aspect_number = ?`
        ).run(
          JSON.stringify(checkedArr),
          criticalNotes,
          improvementPlan,
          hasEvidence,
          id,
          aspectNumber
        );

        if (input.follow_up_status || input.follow_up_date !== undefined || input.action_notes !== undefined) {
          const detailRow = db
            .prepare(
              'SELECT id FROM monitoring_details WHERE monitoring_id = ? AND aspect_number = ?'
            )
            .get(id, aspectNumber) as { id: number } | undefined;

          if (detailRow) {
            const fuStatus = FOLLOW_UP_STATUSES.includes(
              input.follow_up_status as (typeof FOLLOW_UP_STATUSES)[number]
            )
              ? input.follow_up_status!
              : 'Belum Dilaksanakan';
            const fuDate = cleanStr(input.follow_up_date, 20);
            const actionNotes = cleanStr(input.action_notes, 2000);

            db.prepare(
              `UPDATE follow_ups
               SET status = ?, follow_up_date = ?, action_notes = ?,
                   updated_by = ?, updated_at = datetime('now', 'localtime')
               WHERE monitoring_detail_id = ?`
            ).run(fuStatus, fuDate, actionNotes, req.user!.id, detailRow.id);
          }
        }
      }

      db.exec('COMMIT');
      const updated = loadFullMonitoring(id);
      res.json({ monitoring: updated });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
);

router.delete(
  '/monitoring/:id',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID pemantauan tidak valid.' });
      return;
    }
    const scope = getMonitoringScope(id);
    if (!scope) {
      res.status(404).json({ error: 'Data pemantauan tidak ditemukan.' });
      return;
    }
    if (!canEditMonitoring(req.user!, scope)) {
      res.status(403).json({ error: 'Anda tidak berwenang menghapus pemantauan sekolah lain.' });
      return;
    }

    const files = db
      .prepare(
        `SELECT e.file_name
         FROM evidence e
         JOIN monitoring_details md ON md.id = e.monitoring_detail_id
         WHERE md.monitoring_id = ?`
      )
      .all(id) as Array<{ file_name: string }>;

    db.prepare('DELETE FROM monitoring WHERE id = ?').run(id);
    for (const f of files) safeUnlinkUpload(f.file_name);

    res.json({ ok: true });
  }
);

// ---------- EVIDENCE UPLOAD & STREAMING ----------

router.post(
  '/details/:detailId/evidence',
  requireAuth,
  (req: AuthenticatedRequest, res: Response, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Gagal mengunggah berkas.' });
        return;
      }
      next();
    });
  },
  (req: AuthenticatedRequest, res: Response) => {
    const detailId = parsePositiveInt(req.params.detailId);
    if (!detailId) {
      if (req.file) safeUnlinkUpload(req.file.filename);
      res.status(400).json({ error: 'ID aspek pemantauan tidak valid.' });
      return;
    }

    const detailScope = db
      .prepare(
        `SELECT md.id, m.id AS monitoring_id
         FROM monitoring_details md
         JOIN monitoring m ON m.id = md.monitoring_id
         WHERE md.id = ?`
      )
      .get(detailId) as { id: number; monitoring_id: number } | undefined;

    if (!detailScope) {
      if (req.file) safeUnlinkUpload(req.file.filename);
      res.status(404).json({ error: 'Detail aspek tidak ditemukan.' });
      return;
    }

    const monScope = getMonitoringScope(detailScope.monitoring_id);
    if (!monScope || !canReadMonitoring(req.user!, monScope)) {
      if (req.file) safeUnlinkUpload(req.file.filename);
      res.status(403).json({ error: 'Anda tidak berwenang mengunggah bukti pada aspek ini.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Pilih berkas foto atau dokumen terlebih dahulu.' });
      return;
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    const fileType = detectFileCategory(ext);
    const caption = cleanStr(req.body?.caption, 250);
    const storedRelPath = path.basename(req.file.filename);

    const insertRes = db
      .prepare(
        `INSERT INTO evidence
         (monitoring_detail_id, file_name, original_name, file_path, file_type, mime_type, file_size, caption, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        detailId,
        req.file.filename,
        req.file.originalname.slice(0, 200),
        storedRelPath,
        fileType,
        req.file.mimetype,
        req.file.size,
        caption,
        req.user!.id
      );

    db.prepare(
      `UPDATE monitoring_details
       SET has_evidence = 'Ada', updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(detailId);

    const created = db
      .prepare(
        `SELECT e.id, e.monitoring_detail_id, e.file_name, e.original_name,
                e.file_type, e.mime_type, e.file_size, e.caption, e.created_at,
                u.name AS uploaded_by_name
         FROM evidence e
         JOIN users u ON u.id = e.uploaded_by
         WHERE e.id = ?`
      )
      .get(Number(insertRes.lastInsertRowid));

    res.status(201).json({ evidence: created });
  }
);

router.get('/evidence/:id/file', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID bukti tidak valid.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT e.*, md.monitoring_id
       FROM evidence e
       JOIN monitoring_details md ON md.id = e.monitoring_detail_id
       WHERE e.id = ?`
    )
    .get(id) as
    | {
        id: number;
        file_name: string;
        original_name: string;
        mime_type: string;
        monitoring_id: number;
      }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Berkas bukti tidak ditemukan.' });
    return;
  }

  const monScope = getMonitoringScope(row.monitoring_id);
  if (!monScope || !canReadMonitoring(req.user!, monScope)) {
    res.status(403).json({ error: 'Anda tidak berwenang mengakses berkas ini.' });
    return;
  }

  const resolvedPath = path.resolve(UPLOADS_DIR, path.basename(row.file_name));
  if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'Berkas fisik tidak ditemukan di penyimpanan.' });
    return;
  }

  res.setHeader('Content-Type', row.mime_type);
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${encodeURIComponent(row.original_name)}"`
  );
  res.sendFile(resolvedPath);
});

router.delete('/evidence/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID bukti tidak valid.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT e.id, e.file_name, e.uploaded_by, e.monitoring_detail_id, md.monitoring_id
       FROM evidence e
       JOIN monitoring_details md ON md.id = e.monitoring_detail_id
       WHERE e.id = ?`
    )
    .get(id) as
    | {
        id: number;
        file_name: string;
        uploaded_by: number;
        monitoring_detail_id: number;
        monitoring_id: number;
      }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Berkas bukti tidak ditemukan.' });
    return;
  }

  const monScope = getMonitoringScope(row.monitoring_id);
  const allowed =
    monScope &&
    (canEditMonitoring(req.user!, monScope) ||
      (canReadMonitoring(req.user!, monScope) && row.uploaded_by === req.user!.id));

  if (!allowed) {
    res.status(403).json({ error: 'Anda tidak berwenang menghapus berkas bukti ini.' });
    return;
  }

  db.prepare('DELETE FROM evidence WHERE id = ?').run(id);
  safeUnlinkUpload(row.file_name);

  const remaining = db
    .prepare('SELECT COUNT(*) AS c FROM evidence WHERE monitoring_detail_id = ?')
    .get(row.monitoring_detail_id) as { c: number };

  if (remaining.c === 0) {
    db.prepare(
      `UPDATE monitoring_details SET has_evidence = 'Belum Ada' WHERE id = ?`
    ).run(row.monitoring_detail_id);
  }

  res.json({ ok: true, remainingCount: remaining.c });
});

// ---------- FOLLOW-UPS ----------

router.get('/follow-ups', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const statusFilter = cleanStr(req.query.status, 40);
  const schoolId = parsePositiveInt(req.query.school_id);
  const q = cleanStr(req.query.q, 120);
  const like = `%${q}%`;

  let sql = `
    SELECT
      f.id,
      f.monitoring_detail_id,
      f.status,
      f.follow_up_date,
      f.action_notes,
      f.updated_at,
      md.aspect_number,
      md.aspect_name,
      md.critical_notes,
      md.improvement_plan,
      md.has_evidence,
      m.id AS monitoring_id,
      m.monitoring_date,
      m.subject_observed,
      s.id AS school_id,
      s.name AS school_name,
      t.id AS teacher_id,
      t.name AS teacher_name,
      (SELECT COUNT(*) FROM evidence e WHERE e.monitoring_detail_id = md.id) AS evidence_count
    FROM follow_ups f
    JOIN monitoring_details md ON md.id = f.monitoring_detail_id
    JOIN monitoring m ON m.id = md.monitoring_id
    JOIN schools s ON s.id = m.school_id
    JOIN teachers t ON t.id = m.teacher_id
    WHERE (s.name LIKE ? OR t.name LIKE ? OR md.aspect_name LIKE ? OR md.improvement_plan LIKE ?)
  `;
  const params: (string | number)[] = [like, like, like, like];

  if (user.role === 'kepala_sekolah') {
    sql += ' AND m.school_id = ?';
    params.push(user.school_id ?? -1);
  } else if (user.role === 'guru') {
    sql += ' AND (t.user_id = ? OR lower(t.email) = ?)';
    params.push(user.id, user.email.toLowerCase());
  }

  if (schoolId) {
    sql += ' AND m.school_id = ?';
    params.push(schoolId);
  }

  if (FOLLOW_UP_STATUSES.includes(statusFilter as (typeof FOLLOW_UP_STATUSES)[number])) {
    sql += ' AND f.status = ?';
    params.push(statusFilter);
  }

  sql += ' ORDER BY m.monitoring_date DESC, m.id DESC, md.aspect_number ASC';
  const items = db.prepare(sql).all(...params);
  res.json({ followUps: items });
});

router.put('/details/:detailId/follow-up', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const detailId = parsePositiveInt(req.params.detailId);
  if (!detailId) {
    res.status(400).json({ error: 'ID aspek pemantauan tidak valid.' });
    return;
  }

  const detailRow = db
    .prepare('SELECT id, monitoring_id FROM monitoring_details WHERE id = ?')
    .get(detailId) as { id: number; monitoring_id: number } | undefined;

  if (!detailRow) {
    res.status(404).json({ error: 'Detail aspek tidak ditemukan.' });
    return;
  }

  const monScope = getMonitoringScope(detailRow.monitoring_id);
  if (!monScope || !canReadMonitoring(req.user!, monScope)) {
    res.status(403).json({ error: 'Anda tidak berwenang memperbarui tindak lanjut ini.' });
    return;
  }

  const status = req.body?.status;
  if (!FOLLOW_UP_STATUSES.includes(status)) {
    res.status(400).json({ error: 'Status tindak lanjut tidak valid.' });
    return;
  }
  const followUpDate = cleanStr(req.body?.follow_up_date, 20);
  const actionNotes = cleanStr(req.body?.action_notes, 2000);

  db.prepare(
    `UPDATE follow_ups
     SET status = ?, follow_up_date = ?, action_notes = ?,
         updated_by = ?, updated_at = datetime('now', 'localtime')
     WHERE monitoring_detail_id = ?`
  ).run(status, followUpDate, actionNotes, req.user!.id, detailId);

  const updated = db
    .prepare('SELECT * FROM follow_ups WHERE monitoring_detail_id = ?')
    .get(detailId);
  res.json({ followUp: updated });
});

export default router;
