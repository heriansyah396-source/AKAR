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
import JSZip from 'jszip';
import multer from 'multer';
import path from 'node:path';
import { db } from './db.ts';
import {
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
  type AuthUser,
} from './auth.ts';

const coachingRouter = express.Router();

const uploadCoachingDocx = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() !== '.docx') {
      cb(new Error('Format berkas impor harus berupa Microsoft Word (.docx).'));
      return;
    }
    cb(null, true);
  },
});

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

function resolveCoachingTemplateData(user: AuthUser, coachingId: number | null) {
  if (coachingId) {
    const existing = fetchFullCoaching(coachingId);
    if (existing) {
      return {
        coachingId: String(existing.id),
        schoolDisplay: `${existing.school_name}${existing.school_npsn ? ` (${existing.school_npsn})` : ''}`,
        teacherDisplay: `${existing.teacher_name}${existing.teacher_nip ? ` (${existing.teacher_nip})` : ''}`,
        sessionDate: existing.session_date,
        subjectName: existing.subject_name,
        topic: existing.topic,
        supervisorName: existing.supervisor_name,
        task1Rows: existing.task1_rows,
        coachingOpening: existing.coaching_opening,
        coachingEvidenceProbe: existing.coaching_evidence_probe,
        coachingGapProbe: existing.coaching_gap_probe,
        coachingAlternatives: existing.coaching_alternatives,
        planPriority: existing.plan_priority,
        planAgreedSteps: existing.plan_agreed_steps,
        planSupportNeeded: existing.plan_support_needed,
        planSuccessIndicators: existing.plan_success_indicators,
        planEvidenceToCollect: existing.plan_evidence_to_collect,
        planNextMonitoringDate: existing.plan_next_monitoring_date,
        products: existing.products,
        individualReflection: existing.individual_reflection,
      };
    }
  }

  let schoolDisplay = '';
  let teacherDisplay = '';
  let subjectName = '';

  if (user.role === 'guru') {
    const teacherInfo = db
      .prepare(
        `SELECT t.nip, t.name, t.subject, s.npsn, s.name AS school_name
         FROM teachers t
         JOIN schools s ON s.id = t.school_id
         WHERE t.user_id = ? OR lower(t.email) = ?
         LIMIT 1`
      )
      .get(user.id, user.email.toLowerCase()) as Record<string, string> | undefined;
    if (teacherInfo) {
      schoolDisplay = `${teacherInfo.school_name} (${teacherInfo.npsn})`;
      teacherDisplay = `${teacherInfo.name}${teacherInfo.nip ? ` (${teacherInfo.nip})` : ''}`;
      subjectName = teacherInfo.subject || '';
    } else {
      teacherDisplay = user.name;
    }
  } else if (user.role === 'kepala_sekolah' && user.school_id) {
    const sch = db
      .prepare('SELECT npsn, name FROM schools WHERE id = ?')
      .get(user.school_id) as { npsn: string; name: string } | undefined;
    if (sch) schoolDisplay = `${sch.name} (${sch.npsn})`;
  }

  return {
    coachingId: '',
    schoolDisplay,
    teacherDisplay,
    sessionDate: new Date().toISOString().slice(0, 10),
    subjectName,
    topic: '',
    supervisorName: user.name,
    task1Rows: TASK1_ASPECT_DEFINITIONS.map((a) => ({
      aspect_key: a.key,
      aspect_label: a.label,
      found_condition: '',
      expected_condition: '',
      gap: '',
    })),
    coachingOpening: '',
    coachingEvidenceProbe: '',
    coachingGapProbe: '',
    coachingAlternatives: '',
    planPriority: '',
    planAgreedSteps: '',
    planSupportNeeded: '',
    planSuccessIndicators: '',
    planEvidenceToCollect: '',
    planNextMonitoringDate: '',
    products: COACHING_PRODUCT_DEFINITIONS.map((p) => ({
      key: p.key,
      label: p.label,
      completed: false,
      notes: '',
    })),
    individualReflection: '',
  };
}

async function buildCoachingDocxBuffer(data: ReturnType<typeof resolveCoachingTemplateData>) {
  const identityTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      ['ID Pembinaan', data.coachingId || '(Kosongkan jika baru)'],
      ['Sekolah / NPSN', data.schoolDisplay],
      ['Nama Guru / NIP', data.teacherDisplay],
      ['Tanggal Sesi (YYYY-MM-DD)', data.sessionDate],
      ['Mata Pelajaran', data.subjectName],
      ['Topik Pembelajaran', data.topic],
      ['Pengawas / Observer', data.supervisorName],
    ].map(
      ([k, v]) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 34, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
              children: makeCellParagraphs(k, true, '0F2942'),
            }),
            new TableCell({
              width: { size: 66, type: WidthType.PERCENTAGE },
              children: makeCellParagraphs(v || ' ', false, '0F172A'),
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
          { label: 'Kondisi Yang diharapkan', pct: 26 },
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
      ...data.task1Rows.map(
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

  const task2Table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          new TableCell({
            width: { size: 42, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0F2942' },
            children: makeCellParagraphs('Pertanyaan Reflektif Pembinaan', true, 'FFFFFF', 19),
          }),
          new TableCell({
            width: { size: 58, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0F2942' },
            children: makeCellParagraphs('Rumusan Pertanyaan / Catatan Dialog', true, 'FFFFFF', 19),
          }),
        ],
      }),
      ...[
        ['1. Pertanyaan pembuka untuk membangun dialog:', data.coachingOpening],
        ['2. Pertanyaan untuk menggali bukti pemahaman murid:', data.coachingEvidenceProbe],
        ['3. Pertanyaan untuk membantu guru menemukan kesenjangan:', data.coachingGapProbe],
        ['4. Alternatif perbaikan yang dapat didiskusikan bersama:', data.coachingAlternatives],
      ].map(
        ([label, val]) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: 42, type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
                children: makeCellParagraphs(label, true, '0F2942', 19),
              }),
              new TableCell({
                width: { size: 58, type: WidthType.PERCENTAGE },
                children: makeCellParagraphs(val || ' ', false, '0F172A', 19),
              }),
            ],
          })
      ),
    ],
  });

  const task3Table = new Table({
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
            children: makeCellParagraphs('Rencana kelompok', true, 'FFFFFF', 19),
          }),
        ],
      }),
      ...[
        ['Prioritas perbaikan', data.planPriority],
        ['Langkah yang disepakati bersama guru', data.planAgreedSteps],
        ['Dukungan yang diperlukan', data.planSupportNeeded],
        ['Indikator keberhasilan', data.planSuccessIndicators],
        ['Bukti perubahan yang akan dikumpulkan', data.planEvidenceToCollect],
        ['Waktu pemantauan berikutnya', data.planNextMonitoringDate],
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

  const productsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          new TableCell({
            width: { size: 20, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0F2942' },
            children: makeCellParagraphs('Status (Selesai/Proses)', true, 'FFFFFF', 19),
          }),
          new TableCell({
            width: { size: 42, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0F2942' },
            children: makeCellParagraphs('Produk yang Dihasilkan', true, 'FFFFFF', 19),
          }),
          new TableCell({
            width: { size: 38, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0F2942' },
            children: makeCellParagraphs('Keterangan / Ringkasan', true, 'FFFFFF', 19),
          }),
        ],
      }),
      ...data.products.map(
        (p) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: 20, type: WidthType.PERCENTAGE },
                children: makeCellParagraphs(p.completed ? 'Selesai' : 'Proses', false, '0F172A', 19),
              }),
              new TableCell({
                width: { size: 42, type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
                children: makeCellParagraphs(p.label, true, '0F2942', 19),
              }),
              new TableCell({
                width: { size: 38, type: WidthType.PERCENTAGE },
                children: makeCellParagraphs(p.notes || ' ', false, '0F172A', 19),
              }),
            ],
          })
      ),
    ],
  });

  const reflectionBox = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 100, type: WidthType.PERCENTAGE },
            children: data.individualReflection
              ? makeCellParagraphs(data.individualReflection, false, '0F172A', 19)
              : [
                  new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun({ text: ' ', size: 19 })] }),
                  new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun({ text: ' ', size: 19 })] }),
                ],
          }),
        ],
      }),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 720, bottom: 720, left: 720, right: 720 } } },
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
            spacing: { before: 220, after: 60 },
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
            spacing: { before: 240, after: 60 },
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
                text: 'Rancanglah pertanyaan reflektif untuk membantu guru mengevaluasi pembelajarannya.',
                size: 19,
                color: '475569',
                font: 'Calibri',
              }),
            ],
          }),
          task2Table,
          new Paragraph({
            spacing: { before: 240, after: 100 },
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
          task3Table,
          new Paragraph({
            spacing: { before: 240, after: 100 },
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
          productsTable,
          new Paragraph({
            spacing: { before: 240, after: 60 },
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
            spacing: { after: 100 },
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
          reflectionBox,
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 240, after: 40 },
            children: [
              new TextRun({
                text: 'AKAR (Aktif, Kontekstual, Aplikatif, dan Reflektif) · Dikembangkan oleh Heriansyah, S.Si., S.Pd., M.Pd.',
                italics: true,
                size: 16,
                color: '64748B',
                font: 'Calibri',
              }),
            ],
          }),
        ],
      },
    ],
  });

  return Packer.toBuffer(doc);
}

// ---------- DOCX PARSER HELPERS ----------

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractParagraphsFromXml(xmlFragment: string): string[] {
  const paragraphs: string[] = [];
  const pMatches = xmlFragment.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>|<w:p\/>/g) || [];
  for (const pXml of pMatches) {
    const withBreaks = pXml.replace(/<w:br\b[^>]*\/>/g, '\n').replace(/<w:tab\b[^>]*\/>/g, '\t');
    const tMatches = withBreaks.match(/<w:t\b[^>]*>[\s\S]*?<\/w:t>|\n|\t/g) || [];
    let line = '';
    for (const token of tMatches) {
      if (token === '\n' || token === '\t') {
        line += token;
      } else {
        const inner = token.replace(/^<w:t\b[^>]*>/, '').replace(/<\/w:t>$/, '');
        line += decodeXmlEntities(inner);
      }
    }
    const cleaned = line.trim();
    if (cleaned !== '') paragraphs.push(cleaned);
  }
  return paragraphs;
}

function extractTablesFromDocumentXml(docXml: string): string[][][] {
  const tables: string[][][] = [];
  const tblMatches = docXml.match(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g) || [];
  for (const tblXml of tblMatches) {
    const rows: string[][] = [];
    const trMatches = tblXml.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g) || [];
    for (const trXml of trMatches) {
      const cells: string[] = [];
      const tcMatches = trXml.match(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g) || [];
      for (const tcXml of tcMatches) {
        cells.push(extractParagraphsFromXml(tcXml).join('\n').trim());
      }
      if (cells.length > 0) rows.push(cells);
    }
    if (rows.length > 0) tables.push(rows);
  }
  return tables;
}

function stripParenCode(val: string): { label: string; code: string } {
  const m = val.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (m) return { label: m[1].trim(), code: m[2].trim() };
  return { label: val.trim(), code: '' };
}

function normalizeDateInput(val: string): string {
  const t = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const dmy = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return '';
}

coachingRouter.get('/template', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const idRaw = Number(req.query.id);
  const coachingId = Number.isInteger(idRaw) && idRaw > 0 ? idRaw : null;

  if (coachingId) {
    const scope = getCoachingScope(coachingId);
    if (!scope) {
      res.status(404).json({ error: 'Data pembinaan dan refleksi tidak ditemukan.' });
      return;
    }
    if (!canReadCoaching(user, scope)) {
      res.status(403).json({ error: 'Anda tidak berwenang mengunduh format pembinaan ini.' });
      return;
    }
  }

  const data = resolveCoachingTemplateData(user, coachingId);
  const buffer = await buildCoachingDocxBuffer(data);
  const filename = coachingId
    ? `format-impor-pembinaan-${coachingId}.docx`
    : 'format-impor-pembinaan-refleksi-akar.docx';

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
});

coachingRouter.post(
  '/import',
  requireAuth,
  (req: AuthenticatedRequest, res: Response, next) => {
    uploadCoachingDocx.single('file')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Gagal membaca berkas Word (.docx).' });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.file) {
      res.status(400).json({ error: 'Pilih berkas Microsoft Word (.docx) terlebih dahulu.' });
      return;
    }

    let docXml = '';
    try {
      const zip = await JSZip.loadAsync(req.file.buffer);
      const entry = zip.file('word/document.xml');
      if (!entry) {
        res.status(400).json({ error: 'Berkas .docx tidak valid (word/document.xml tidak ditemukan).' });
        return;
      }
      docXml = await entry.async('string');
    } catch {
      res.status(400).json({ error: 'Gagal membuka berkas .docx. Pastikan format dokumen Word valid.' });
      return;
    }

    const tables = extractTablesFromDocumentXml(docXml);

    const task1Table = tables.find(
      (tbl) =>
        tbl.length >= 2 &&
        tbl[0].length >= 4 &&
        tbl[0][0].toLowerCase().includes('aspek') &&
        tbl[0][1].toLowerCase().includes('ditemukan')
    );

    if (!task1Table) {
      res.status(400).json({
        error:
          'Tabel Tugas 1 (Aspek yang diamati) tidak ditemukan dalam berkas Word. Gunakan Format Impor Word resmi dari menu Pembinaan & Refleksi.',
      });
      return;
    }

    const idTable = tables.find(
      (tbl) =>
        tbl !== task1Table &&
        tbl.some((r) => r.length >= 2 && r[0].toLowerCase().includes('id pembinaan'))
    );
    const idMap = new Map<string, string>();
    if (idTable) {
      for (const r of idTable) {
        if (r.length >= 2) idMap.set(r[0].toLowerCase(), r[1].trim());
      }
    }
    const getIdField = (prefix: string): string => {
      for (const [k, v] of idMap.entries()) {
        if (k.includes(prefix)) return v;
      }
      return '';
    };

    const rawId = getIdField('id pembinaan');
    const parsedId = /^\d+$/.test(rawId) ? Number(rawId) : null;
    const schoolField = stripParenCode(getIdField('sekolah'));
    const teacherField = stripParenCode(getIdField('guru'));
    const sessionDate = normalizeDateInput(getIdField('tanggal')) || new Date().toISOString().slice(0, 10);
    const subjectName = getIdField('mata pelajaran');
    const topic = getIdField('topik');

    // Parse Tugas 1 rows
    const parsedTask1 = TASK1_ASPECT_DEFINITIONS.map((def, idx) => {
      const matched =
        task1Table.slice(1).find((row) =>
          (row[0] || '').toLowerCase().includes(def.label.toLowerCase().slice(0, 14))
        ) || task1Table[idx + 1];
      return {
        aspect_key: def.key,
        aspect_label: def.label,
        found_condition: cleanStr(matched?.[1] || '', 2000),
        expected_condition: cleanStr(matched?.[2] || '', 2000),
        gap: cleanStr(matched?.[3] || '', 2000),
      };
    });

    // Parse Tugas 2 table (2 columns)
    const task2Table = tables.find(
      (tbl) =>
        tbl !== task1Table &&
        tbl !== idTable &&
        tbl.length >= 2 &&
        tbl[0].length >= 2 &&
        tbl.some((r) => r[0].toLowerCase().includes('pertanyaan pembuka'))
    );
    const getT2 = (needle: string): string => {
      if (!task2Table) return '';
      const found = task2Table.find((r) => (r[0] || '').toLowerCase().includes(needle));
      return cleanStr(found?.[1] || '', 3000);
    };
    const coachingOpening = getT2('pembuka');
    const coachingEvidenceProbe = getT2('menggali bukti');
    const coachingGapProbe = getT2('menemukan kesenjangan');
    const coachingAlternatives = getT2('alternatif perbaikan');

    // Parse Tugas 3 table (2 columns)
    const task3Table = tables.find(
      (tbl) =>
        tbl !== task1Table &&
        tbl !== idTable &&
        tbl !== task2Table &&
        tbl.length >= 2 &&
        tbl[0].length >= 2 &&
        tbl.some((r) => r[0].toLowerCase().includes('prioritas perbaikan'))
    );
    const getT3 = (needle: string): string => {
      if (!task3Table) return '';
      const found = task3Table.find((r) => (r[0] || '').toLowerCase().includes(needle));
      return cleanStr(found?.[1] || '', 3000);
    };
    const planPriority = getT3('prioritas perbaikan');
    const planAgreedSteps = getT3('langkah yang disepakati');
    const planSupportNeeded = getT3('dukungan yang diperlukan');
    const planSuccessIndicators = getT3('indikator keberhasilan');
    const planEvidenceToCollect = getT3('bukti perubahan');
    const planNextMonitoringDate = cleanStr(getT3('waktu pemantauan'), 100);

    // Parse E. Produk yang Dihasilkan (3-column table)
    const productsTable = tables.find(
      (tbl) =>
        tbl !== task1Table &&
        tbl !== idTable &&
        tbl !== task2Table &&
        tbl !== task3Table &&
        tbl.length >= 2 &&
        tbl[0].length >= 3 &&
        tbl[0][1].toLowerCase().includes('produk')
    );
    const parsedProducts = COACHING_PRODUCT_DEFINITIONS.map((def, idx) => {
      const matched =
        productsTable?.slice(1).find((row) =>
          (row[1] || '').toLowerCase().includes(def.label.toLowerCase().slice(0, 14))
        ) || productsTable?.[idx + 1];
      const statusText = (matched?.[0] || '').toLowerCase();
      const completed =
        /\b(selesai|ada|ya|sudah)\b/.test(statusText) ||
        statusText.includes('[v]') ||
        statusText.includes('[x]');
      return {
        key: def.key,
        label: def.label,
        completed,
        notes: cleanStr(matched?.[2] || '', 1000),
      };
    });

    // Parse F. Refleksi Individu (single-cell table)
    const boxTable = tables.find(
      (tbl) =>
        tbl !== task1Table &&
        tbl !== idTable &&
        tbl !== task2Table &&
        tbl !== task3Table &&
        tbl !== productsTable &&
        tbl.length === 1 &&
        tbl[0].length === 1
    );
    const individualReflection = cleanStr(boxTable?.[0]?.[0] || '', 5000);

    const user = req.user!;
    let createdCount = 0;
    let updatedCount = 0;
    let targetId = 0;

    db.exec('BEGIN');
    try {
      if (parsedId) {
        const scope = getCoachingScope(parsedId);
        if (!scope) {
          throw new Error(`ID Pembinaan ${parsedId} tidak ditemukan di database.`);
        }
        if (!canReadCoaching(user, scope)) {
          throw new Error('Anda tidak berwenang mengimpor hasil untuk sesi pembinaan ini.');
        }

        const existing = fetchFullCoaching(parsedId)!;

        if (user.role === 'guru') {
          // Guru may only add collaborative plan notes / product notes without overwriting supervisor's reflective fields
          db.prepare(
            `UPDATE coaching_reflections SET
              plan_agreed_steps = ?, plan_evidence_to_collect = ?, products_json = ?,
              updated_at = datetime('now', 'localtime')
             WHERE id = ?`
          ).run(
            planAgreedSteps || existing.plan_agreed_steps,
            planEvidenceToCollect || existing.plan_evidence_to_collect,
            JSON.stringify(
              existing.products.map((ep, i) => ({
                ...ep,
                notes: parsedProducts[i]?.notes || ep.notes,
              }))
            ),
            parsedId
          );
        } else {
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
            sessionDate || existing.session_date,
            subjectName || existing.subject_name,
            topic || existing.topic,
            JSON.stringify(parsedTask1),
            coachingOpening || existing.coaching_opening,
            coachingEvidenceProbe || existing.coaching_evidence_probe,
            coachingGapProbe || existing.coaching_gap_probe,
            coachingAlternatives || existing.coaching_alternatives,
            planPriority || existing.plan_priority,
            planAgreedSteps || existing.plan_agreed_steps,
            planSupportNeeded || existing.plan_support_needed,
            planSuccessIndicators || existing.plan_success_indicators,
            planEvidenceToCollect || existing.plan_evidence_to_collect,
            planNextMonitoringDate || existing.plan_next_monitoring_date,
            JSON.stringify(parsedProducts),
            individualReflection || existing.individual_reflection,
            parsedId
          );
        }

        targetId = parsedId;
        updatedCount = 1;
      } else {
        if (user.role === 'guru') {
          throw new Error(
            'Guru tidak dapat membuat sesi pembinaan baru secara mandiri. Sertakan ID Pembinaan dari Pengawas atau Kepala Sekolah.'
          );
        }

        let resolvedSchoolId: number | null = null;
        if (user.role === 'kepala_sekolah') {
          if (!user.school_id) throw new Error('Akun Kepala Sekolah tidak tertaut ke sekolah.');
          resolvedSchoolId = user.school_id;
        } else {
          let schoolRow: { id: number } | undefined;
          if (schoolField.code) {
            schoolRow = db
              .prepare('SELECT id FROM schools WHERE npsn = ?')
              .get(schoolField.code) as { id: number } | undefined;
          }
          if (!schoolRow && schoolField.label) {
            schoolRow = db
              .prepare('SELECT id FROM schools WHERE lower(name) = lower(?)')
              .get(schoolField.label) as { id: number } | undefined;
          }
          if (!schoolRow) {
            throw new Error(
              `Sekolah "${schoolField.label || schoolField.code || 'kosong'}" tidak ditemukan. Pastikan Nama Sekolah atau NPSN sesuai data AKAR.`
            );
          }
          resolvedSchoolId = schoolRow.id;
        }

        let teacherRow: { id: number; subject: string } | undefined;
        if (teacherField.code) {
          teacherRow = db
            .prepare('SELECT id, subject FROM teachers WHERE school_id = ? AND nip = ?')
            .get(resolvedSchoolId, teacherField.code) as { id: number; subject: string } | undefined;
        }
        if (!teacherRow && teacherField.label) {
          teacherRow = db
            .prepare(
              'SELECT id, subject FROM teachers WHERE school_id = ? AND lower(name) = lower(?)'
            )
            .get(resolvedSchoolId, teacherField.label) as { id: number; subject: string } | undefined;
        }
        if (!teacherRow) {
          throw new Error(
            `Guru "${teacherField.label || teacherField.code || 'kosong'}" tidak ditemukan di sekolah tersebut.`
          );
        }

        const insertRes = db
          .prepare(
            `INSERT INTO coaching_reflections (
              school_id, teacher_id, supervisor_id, monitoring_id, session_date, subject_name, topic,
              task1_rows_json, coaching_opening, coaching_evidence_probe, coaching_gap_probe, coaching_alternatives,
              plan_priority, plan_agreed_steps, plan_support_needed, plan_success_indicators,
              plan_evidence_to_collect, plan_next_monitoring_date, products_json, individual_reflection
            ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            resolvedSchoolId,
            teacherRow.id,
            user.id,
            sessionDate,
            subjectName || teacherRow.subject,
            topic,
            JSON.stringify(parsedTask1),
            coachingOpening,
            coachingEvidenceProbe,
            coachingGapProbe,
            coachingAlternatives,
            planPriority,
            planAgreedSteps,
            planSupportNeeded,
            planSuccessIndicators,
            planEvidenceToCollect,
            planNextMonitoringDate,
            JSON.stringify(parsedProducts),
            individualReflection
          );

        targetId = Number(insertRes.lastInsertRowid);
        createdCount = 1;
      }

      db.exec('COMMIT');
      res.json({
        ok: true,
        id: targetId,
        createdCount,
        updatedCount,
      });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal mengimpor dokumen Word (.docx).',
      });
    }
  }
);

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

  const buffer = await buildCoachingDocxBuffer(resolveCoachingTemplateData(req.user!, id));
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader('Content-Disposition', `attachment; filename="pembinaan-refleksi-akar-${id}.docx"`);
  res.send(buffer);
});

export default coachingRouter;
