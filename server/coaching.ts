import express, { type Response } from 'express';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { db } from './db.ts';
import {
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
  type AuthUser,
} from './auth.ts';

const coachingRouter = express.Router();

export const TASK1_ASPECT_DEFINITIONS = [
  { key: 'tujuan_pembelajaran', label: 'Tujuan pembelajaran' },
  { key: 'pengalaman_belajar', label: 'Pengalaman belajar murid' },
  {
    key: 'prinsip_bbm',
    label: 'Prinsip berkesadaran, bermakna, dan menggembirakan',
  },
  { key: 'pengalaman_memahami', label: 'Pengalaman memahami' },
  { key: 'pengalaman_mengaplikasi', label: 'Pengalaman mengaplikasi' },
  { key: 'pengalaman_merefleksi', label: 'Pengalaman merefleksi' },
  { key: 'asesmen_pembelajaran', label: 'Asesmen pembelajaran' },
] as const;

export const COACHING_PRODUCT_DEFINITIONS = [
  { key: 'analisis_bukti', label: 'Analisis bukti pembelajaran.' },
  { key: 'identifikasi_kesenjangan', label: 'Identifikasi kekuatan dan kesenjangan.' },
  { key: 'rekomendasi_pembinaan', label: 'Rekomendasi pembinaan reflektif.' },
  { key: 'rencana_tindak_lanjut', label: 'Rencana tindak lanjut yang terukur.' },
] as const;

interface Task1Row {
  aspect_key: string;
  aspect_label: string;
  found_condition: string;
  expected_condition: string;
  gap: string;
}

interface ProductItem {
  key: string;
  label: string;
  completed: boolean;
  notes: string;
}

function cleanStr(val: unknown, maxLen = 4000): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function parsePositiveInt(val: unknown): number | null {
  const num = Number(val);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function normalizeTask1Rows(input: unknown): Task1Row[] {
  const incoming = Array.isArray(input) ? input : [];
  const byKey = new Map<string, Record<string, unknown>>();
  for (const item of incoming) {
    if (item && typeof item === 'object' && 'aspect_key' in item) {
      byKey.set(String((item as Record<string, unknown>).aspect_key), item as Record<string, unknown>);
    }
  }
  return TASK1_ASPECT_DEFINITIONS.map((def) => {
    const found = byKey.get(def.key);
    return {
      aspect_key: def.key,
      aspect_label: def.label,
      found_condition: cleanStr(found?.found_condition, 2000),
      expected_condition: cleanStr(found?.expected_condition, 2000),
      gap: cleanStr(found?.gap, 2000),
    };
  });
}

function normalizeProducts(input: unknown): ProductItem[] {
  const incoming = Array.isArray(input) ? input : [];
  const byKey = new Map<string, Record<string, unknown>>();
  for (const item of incoming) {
    if (item && typeof item === 'object' && 'key' in item) {
      byKey.set(String((item as Record<string, unknown>).key), item as Record<string, unknown>);
    }
  }
  return COACHING_PRODUCT_DEFINITIONS.map((def) => {
    const found = byKey.get(def.key);
    return {
      key: def.key,
      label: def.label,
      completed: Boolean(found?.completed),
      notes: cleanStr(found?.notes, 1000),
    };
  });
}

function hydrateRow(row: Record<string, unknown>) {
  let task1Raw: unknown = [];
  let productsRaw: unknown = [];
  try {
    task1Raw = JSON.parse(String(row.task1_rows_json || '[]'));
  } catch {
    task1Raw = [];
  }
  try {
    productsRaw = JSON.parse(String(row.products_json || '[]'));
  } catch {
    productsRaw = [];
  }

  return {
    id: Number(row.id),
    school_id: Number(row.school_id),
    teacher_id: Number(row.teacher_id),
    supervisor_id: Number(row.supervisor_id),
    monitoring_id: row.monitoring_id ? Number(row.monitoring_id) : null,
    session_date: String(row.session_date || ''),
    subject_name: String(row.subject_name || ''),
    topic: String(row.topic || ''),
    task1_rows: normalizeTask1Rows(task1Raw),
    coaching_opening: String(row.coaching_opening || ''),
    coaching_evidence_probe: String(row.coaching_evidence_probe || ''),
    coaching_gap_probe: String(row.coaching_gap_probe || ''),
    coaching_alternatives: String(row.coaching_alternatives || ''),
    plan_priority: String(row.plan_priority || ''),
    plan_agreed_steps: String(row.plan_agreed_steps || ''),
    plan_support_needed: String(row.plan_support_needed || ''),
    plan_success_indicators: String(row.plan_success_indicators || ''),
    plan_evidence_to_collect: String(row.plan_evidence_to_collect || ''),
    plan_next_monitoring_date: String(row.plan_next_monitoring_date || ''),
    products: normalizeProducts(productsRaw),
    individual_reflection: String(row.individual_reflection || ''),
    school_name: String(row.school_name || ''),
    school_npsn: row.school_npsn ? String(row.school_npsn) : undefined,
    school_level: row.school_level ? String(row.school_level) : undefined,
    school_address: row.school_address ? String(row.school_address) : undefined,
    principal_name: row.principal_name ? String(row.principal_name) : undefined,
    teacher_name: String(row.teacher_name || ''),
    teacher_nip: row.teacher_nip ? String(row.teacher_nip) : undefined,
    supervisor_name: String(row.supervisor_name || ''),
    supervisor_nip: row.supervisor_nip ? String(row.supervisor_nip) : undefined,
    supervisor_role: row.supervisor_role ? String(row.supervisor_role) : undefined,
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
  };
}

interface CoachingScopeRow {
  id: number;
  school_id: number;
  teacher_user_id: number | null;
  teacher_email: string;
}

function getCoachingScope(id: number): CoachingScopeRow | undefined {
  return db
    .prepare(
      `SELECT c.id, c.school_id, t.user_id AS teacher_user_id, t.email AS teacher_email
       FROM coaching_reflections c
       JOIN teachers t ON t.id = c.teacher_id
       WHERE c.id = ?`
    )
    .get(id) as CoachingScopeRow | undefined;
}

function canReadCoaching(user: AuthUser, scope: CoachingScopeRow): boolean {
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

function canEditCoaching(user: AuthUser, scope: CoachingScopeRow): boolean {
  if (user.role === 'pengawas') return true;
  if (user.role === 'kepala_sekolah') return user.school_id === scope.school_id;
  return false;
}

function fetchFullCoaching(id: number) {
  const row = db
    .prepare(
      `SELECT c.*,
              s.name AS school_name, s.npsn AS school_npsn, s.level AS school_level,
              s.address AS school_address, s.principal_name,
              t.name AS teacher_name, t.nip AS teacher_nip,
              u.name AS supervisor_name, u.nip AS supervisor_nip, u.role AS supervisor_role
       FROM coaching_reflections c
       JOIN schools s ON s.id = c.school_id
       JOIN teachers t ON t.id = c.teacher_id
       JOIN users u ON u.id = c.supervisor_id
       WHERE c.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;

  return row ? hydrateRow(row) : null;
}

coachingRouter.get('/', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const q = cleanStr(req.query.q, 120);
  const like = `%${q}%`;
  const schoolId = parsePositiveInt(req.query.school_id);

  let sql = `
    SELECT c.*,
           s.name AS school_name, s.npsn AS school_npsn,
           t.name AS teacher_name, t.nip AS teacher_nip,
           u.name AS supervisor_name
    FROM coaching_reflections c
    JOIN schools s ON s.id = c.school_id
    JOIN teachers t ON t.id = c.teacher_id
    JOIN users u ON u.id = c.supervisor_id
    WHERE (s.name LIKE ? OR t.name LIKE ? OR c.subject_name LIKE ? OR c.topic LIKE ? OR c.plan_priority LIKE ?)
  `;
  const params: (string | number)[] = [like, like, like, like, like];

  if (user.role === 'kepala_sekolah') {
    sql += ' AND c.school_id = ?';
    params.push(user.school_id ?? -1);
  } else if (user.role === 'guru') {
    sql += ' AND (t.user_id = ? OR lower(t.email) = ?)';
    params.push(user.id, user.email.toLowerCase());
  }

  if (schoolId) {
    sql += ' AND c.school_id = ?';
    params.push(schoolId);
  }

  sql += ' ORDER BY c.session_date DESC, c.id DESC';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({ items: rows.map(hydrateRow) });
});

coachingRouter.get('/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID lembar pembinaan tidak valid.' });
    return;
  }
  const scope = getCoachingScope(id);
  if (!scope) {
    res.status(404).json({ error: 'Data pembinaan dan refleksi tidak ditemukan.' });
    return;
  }
  if (!canReadCoaching(req.user!, scope)) {
    res.status(403).json({ error: 'Anda tidak berwenang melihat lembar pembinaan ini.' });
    return;
  }
  const item = fetchFullCoaching(id);
  res.json({ item });
});

coachingRouter.post(
  '/',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const schoolId =
      user.role === 'kepala_sekolah'
        ? user.school_id
        : parsePositiveInt(req.body?.school_id);
    const teacherId = parsePositiveInt(req.body?.teacher_id);
    const monitoringId = req.body?.monitoring_id ? parsePositiveInt(req.body.monitoring_id) : null;
    const sessionDate = cleanStr(req.body?.session_date, 20);
    const subjectName = cleanStr(req.body?.subject_name, 140);
    const topic = cleanStr(req.body?.topic, 250);

    if (!schoolId || !teacherId || !sessionDate) {
      res.status(400).json({ error: 'Sekolah, guru, dan tanggal sesi pembinaan wajib diisi.' });
      return;
    }

    const teacherRow = db
      .prepare('SELECT id, school_id FROM teachers WHERE id = ?')
      .get(teacherId) as { id: number; school_id: number } | undefined;

    if (!teacherRow || teacherRow.school_id !== schoolId) {
      res.status(400).json({ error: 'Guru yang dipilih tidak terdaftar di sekolah tersebut.' });
      return;
    }

    if (monitoringId) {
      const monRow = db
        .prepare('SELECT id, school_id FROM monitoring WHERE id = ?')
        .get(monitoringId) as { id: number; school_id: number } | undefined;
      if (!monRow || monRow.school_id !== schoolId) {
        res.status(400).json({ error: 'Referensi sesi pemantauan tidak sesuai sekolah.' });
        return;
      }
    }

    const task1Rows = normalizeTask1Rows(req.body?.task1_rows);
    const products = normalizeProducts(req.body?.products);

    const result = db
      .prepare(
        `INSERT INTO coaching_reflections (
          school_id, teacher_id, supervisor_id, monitoring_id, session_date, subject_name, topic,
          task1_rows_json, coaching_opening, coaching_evidence_probe, coaching_gap_probe, coaching_alternatives,
          plan_priority, plan_agreed_steps, plan_support_needed, plan_success_indicators,
          plan_evidence_to_collect, plan_next_monitoring_date, products_json, individual_reflection
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        schoolId,
        teacherId,
        user.id,
        monitoringId,
        sessionDate,
        subjectName,
        topic,
        JSON.stringify(task1Rows),
        cleanStr(req.body?.coaching_opening, 3000),
        cleanStr(req.body?.coaching_evidence_probe, 3000),
        cleanStr(req.body?.coaching_gap_probe, 3000),
        cleanStr(req.body?.coaching_alternatives, 3000),
        cleanStr(req.body?.plan_priority, 2000),
        cleanStr(req.body?.plan_agreed_steps, 3000),
        cleanStr(req.body?.plan_support_needed, 2000),
        cleanStr(req.body?.plan_success_indicators, 2000),
        cleanStr(req.body?.plan_evidence_to_collect, 2000),
        cleanStr(req.body?.plan_next_monitoring_date, 100),
        JSON.stringify(products),
        cleanStr(req.body?.individual_reflection, 5000)
      );

    const created = fetchFullCoaching(Number(result.lastInsertRowid));
    res.status(201).json({ item: created });
  }
);

coachingRouter.put(
  '/:id',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID lembar pembinaan tidak valid.' });
      return;
    }
    const scope = getCoachingScope(id);
    if (!scope) {
      res.status(404).json({ error: 'Data pembinaan dan refleksi tidak ditemukan.' });
      return;
    }
    if (!canEditCoaching(req.user!, scope)) {
      res.status(403).json({ error: 'Anda tidak berwenang mengubah lembar pembinaan sekolah lain.' });
      return;
    }

    const sessionDate = cleanStr(req.body?.session_date, 20);
    if (!sessionDate) {
      res.status(400).json({ error: 'Tanggal sesi pembinaan wajib diisi.' });
      return;
    }

    const task1Rows = normalizeTask1Rows(req.body?.task1_rows);
    const products = normalizeProducts(req.body?.products);

    db.prepare(
      `UPDATE coaching_reflections SET
        session_date = ?, subject_name = ?, topic = ?,
        task1_rows_json = ?, coaching_opening = ?, coaching_evidence_probe = ?,
        coaching_gap_probe = ?, coaching_alternatives = ?,
        plan_priority = ?, plan_agreed_steps = ?, plan_support_needed = ?,
        plan_success_indicators = ?, plan_evidence_to_collect = ?, plan_next_monitoring_date = ?,
        products_json = ?, individual_reflection = ?,
        updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      sessionDate,
      cleanStr(req.body?.subject_name, 140),
      cleanStr(req.body?.topic, 250),
      JSON.stringify(task1Rows),
      cleanStr(req.body?.coaching_opening, 3000),
      cleanStr(req.body?.coaching_evidence_probe, 3000),
      cleanStr(req.body?.coaching_gap_probe, 3000),
      cleanStr(req.body?.coaching_alternatives, 3000),
      cleanStr(req.body?.plan_priority, 2000),
      cleanStr(req.body?.plan_agreed_steps, 3000),
      cleanStr(req.body?.plan_support_needed, 2000),
      cleanStr(req.body?.plan_success_indicators, 2000),
      cleanStr(req.body?.plan_evidence_to_collect, 2000),
      cleanStr(req.body?.plan_next_monitoring_date, 100),
      JSON.stringify(products),
      cleanStr(req.body?.individual_reflection, 5000),
      id
    );

    const updated = fetchFullCoaching(id);
    res.json({ item: updated });
  }
);

coachingRouter.delete(
  '/:id',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID lembar pembinaan tidak valid.' });
      return;
    }
    const scope = getCoachingScope(id);
    if (!scope) {
      res.status(404).json({ error: 'Data pembinaan dan refleksi tidak ditemukan.' });
      return;
    }
    if (!canEditCoaching(req.user!, scope)) {
      res.status(403).json({ error: 'Anda tidak berwenang menghapus lembar pembinaan sekolah lain.' });
      return;
    }

    db.prepare('DELETE FROM coaching_reflections WHERE id = ?').run(id);
    res.json({ ok: true });
  }
);

// ---------- WORD (.DOCX) EXPORT ----------

const TABLE_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '475569' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '475569' },
};

function makeCellParagraphs(text: string, bold = false, color = '0F172A', size = 19): Paragraph[] {
  const lines = (text || '').split(/\r?\n/);
  return lines.map(
    (line) =>
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [new TextRun({ text: line, bold, color, size, font: 'Calibri' })],
      })
  );
}

coachingRouter.get('/:id/docx', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID lembar pembinaan tidak valid.' });
    return;
  }
  const scope = getCoachingScope(id);
  if (!scope) {
    res.status(404).json({ error: 'Data pembinaan tidak ditemukan.' });
    return;
  }
  if (!canReadCoaching(req.user!, scope)) {
    res.status(403).json({ error: 'Anda tidak berwenang mengunduh lembar pembinaan ini.' });
    return;
  }

  const item = fetchFullCoaching(id);
  if (!item) {
    res.status(404).json({ error: 'Data pembinaan tidak ditemukan.' });
    return;
  }

  const identityTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      ['Sekolah / NPSN', `${item.school_name}${item.school_npsn ? ` (${item.school_npsn})` : ''}`],
      ['Guru yang Dibina', `${item.teacher_name}${item.teacher_nip ? ` (${item.teacher_nip})` : ''}`],
      ['Tanggal Sesi', item.session_date],
      ['Mata Pelajaran / Topik', `${item.subject_name || '-'}${item.topic ? ` — ${item.topic}` : ''}`],
      ['Pengawas / Observer', item.supervisor_name],
    ].map(
      ([k, v]) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 32, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
              children: makeCellParagraphs(k, true, '0F2942'),
            }),
            new TableCell({
              width: { size: 68, type: WidthType.PERCENTAGE },
              children: makeCellParagraphs(v, false, '0F172A'),
            }),
          ],
        })
    ),
  });

  const task1Table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          { label: 'Aspek yang diamati', pct: 24 },
          { label: 'Kondisi yang ditemukan', pct: 26 },
          { label: 'Kondisi yang diharapkan', pct: 26 },
          { label: 'Kesenjangan', pct: 24 },
        ].map(
          (col) =>
            new TableCell({
              width: { size: col.pct, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, fill: '0F2942' },
              children: makeCellParagraphs(col.label, true, 'FFFFFF', 19),
            })
        ),
      }),
      ...item.task1_rows.map(
        (r) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: 24, type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
                children: makeCellParagraphs(r.aspect_label, true, '0F2942', 19),
              }),
              new TableCell({
                width: { size: 26, type: WidthType.PERCENTAGE },
                children: makeCellParagraphs(r.found_condition || ' ', false, '0F172A', 19),
              }),
              new TableCell({
                width: { size: 26, type: WidthType.PERCENTAGE },
                children: makeCellParagraphs(r.expected_condition || ' ', false, '0F172A', 19),
              }),
              new TableCell({
                width: { size: 24, type: WidthType.PERCENTAGE },
                children: makeCellParagraphs(r.gap || ' ', false, '0F172A', 19),
              }),
            ],
          })
      ),
    ],
  });

  const task4Table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          new TableCell({
            width: { size: 34, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0F2942' },
            children: makeCellParagraphs('Komponen', true, 'FFFFFF', 19),
          }),
          new TableCell({
            width: { size: 66, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0F2942' },
            children: makeCellParagraphs('Rencana kelompok / Tindak lanjut', true, 'FFFFFF', 19),
          }),
        ],
      }),
      ...[
        ['Prioritas perbaikan', item.plan_priority],
        ['Langkah yang disepakati bersama guru', item.plan_agreed_steps],
        ['Dukungan yang diperlukan', item.plan_support_needed],
        ['Indikator keberhasilan', item.plan_success_indicators],
        ['Bukti perubahan yang akan dikumpulkan', item.plan_evidence_to_collect],
        ['Waktu pemantauan berikutnya', item.plan_next_monitoring_date],
      ].map(
        ([label, val]) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: 34, type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
                children: makeCellParagraphs(label, true, '0F2942', 19),
              }),
              new TableCell({
                width: { size: 66, type: WidthType.PERCENTAGE },
                children: makeCellParagraphs(val || ' ', false, '0F172A', 19),
              }),
            ],
          })
      ),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: { margin: { top: 720, bottom: 720, left: 720, right: 720 } },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: 'PEMBINAAN, RENCANA TINDAK LANJUT & REFLEKSI PENGAWAS — AKAR',
                bold: true,
                size: 24,
                color: '0F2942',
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 180 },
            children: [
              new TextRun({
                text: 'Menguatkan Akar Pembelajaran, Menumbuhkan Dampak pada Murid',
                italics: true,
                size: 18,
                color: '15803D',
                font: 'Calibri',
              }),
            ],
          }),
          identityTable,
          new Paragraph({
            spacing: { before: 220, after: 80 },
            children: [
              new TextRun({
                text: 'Tugas 1. Pemantauan dan Penilaian',
                bold: true,
                size: 22,
                color: '0F2942',
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 100 },
            children: [
              new TextRun({
                text: 'Identifikasilah kondisi pembelajaran berdasarkan informasi yang tersedia.',
                size: 19,
                color: '475569',
                font: 'Calibri',
              }),
            ],
          }),
          task1Table,
          new Paragraph({
            spacing: { before: 240, after: 80 },
            children: [
              new TextRun({
                text: 'Tugas 2. Pembinaan',
                bold: true,
                size: 22,
                color: '0F2942',
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 100 },
            children: [
              new TextRun({
                text: 'Pertanyaan reflektif untuk membantu guru mengevaluasi pembelajarannya:',
                size: 19,
                color: '475569',
                font: 'Calibri',
              }),
            ],
          }),
          ...[
            ['1. Pertanyaan pembuka untuk membangun dialog:', item.coaching_opening],
            ['2. Pertanyaan untuk menggali bukti pemahaman murid:', item.coaching_evidence_probe],
            ['3. Pertanyaan untuk membantu guru menemukan kesenjangan:', item.coaching_gap_probe],
            ['4. Alternatif perbaikan yang dapat didiskusikan bersama:', item.coaching_alternatives],
          ].flatMap(([q, ans]) => [
            new Paragraph({
              spacing: { before: 100, after: 40 },
              children: [new TextRun({ text: q, bold: true, size: 19, color: '0F2942', font: 'Calibri' })],
            }),
            new Paragraph({
              spacing: { after: 80 },
              children: [new TextRun({ text: ans || '-', size: 19, color: '0F172A', font: 'Calibri' })],
            }),
          ]),
          new Paragraph({
            spacing: { before: 220, after: 100 },
            children: [
              new TextRun({
                text: 'Tugas 3. Rencana Tindak Lanjut',
                bold: true,
                size: 22,
                color: '0F2942',
                font: 'Calibri',
              }),
            ],
          }),
          task4Table,
          new Paragraph({
            spacing: { before: 240, after: 80 },
            children: [
              new TextRun({
                text: 'E. Produk yang Dihasilkan',
                bold: true,
                size: 22,
                color: '0F2942',
                font: 'Calibri',
              }),
            ],
          }),
          ...item.products.map(
            (p) =>
              new Paragraph({
                spacing: { before: 40, after: 40 },
                children: [
                  new TextRun({
                    text: `${p.completed ? '[Selesai]' : '[Proses]'} ${p.label}${p.notes ? ` — ${p.notes}` : ''}`,
                    size: 19,
                    color: '0F172A',
                    font: 'Calibri',
                  }),
                ],
              })
          ),
          new Paragraph({
            spacing: { before: 240, after: 80 },
            children: [
              new TextRun({
                text: 'F. Refleksi Individu',
                bold: true,
                size: 22,
                color: '0F2942',
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: 'Bagaimana pengawas sekolah memastikan bahwa suasana pembelajaran yang dilakukan guru selain menggembirakan juga mendorong murid memahami, mengaplikasi, dan merefleksi proses belajarnya?',
                italics: true,
                size: 19,
                color: '334155',
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: item.individual_reflection || '-',
                size: 19,
                color: '0F172A',
                font: 'Calibri',
              }),
            ],
          }),
        ],
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader('Content-Disposition', `attachment; filename="pembinaan-refleksi-akar-${id}.docx"`);
  res.send(buffer);
});

export default coachingRouter;
