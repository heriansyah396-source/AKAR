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

const computationalRouter = express.Router();

const uploadComputationalDocx = multer({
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

export const CT_STAGE_DEFINITIONS = [
  {
    key: 'ct_decomposition',
    label: 'Decomposition (memecah masalah)',
  },
  {
    key: 'ct_pattern_recognition',
    label: 'Pattern recognition (mengenal pola)',
  },
  {
    key: 'ct_abstraction',
    label: 'Abstraction (Menyaring informasi yg relevan)',
  },
  {
    key: 'ct_algorithmic_thinking',
    label: 'Algorithmic thinking (Berfikir menggunakan langkah logis)',
  },
] as const;

export const CT_REFLECTION_PROMPT =
  'Bagaimana penerapan tahapan Computational Thinking ini membantu Bapak/Ibu melihat pola masalah kepengawasan secara lebih terstruktur dibandingkan dengan pendekatan yang biasa Anda gunakan selama ini?';

function cleanStr(val: unknown, maxLen = 4000): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function parsePositiveInt(val: unknown): number | null {
  const num = Number(val);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

interface ComputationalScopeRow {
  id: number;
  school_id: number;
  teacher_user_id: number | null;
  teacher_email: string;
}

function getComputationalScope(id: number): ComputationalScopeRow | undefined {
  return db
    .prepare(
      `SELECT ca.id, ca.school_id, t.user_id AS teacher_user_id, t.email AS teacher_email
       FROM computational_analyses ca
       JOIN teachers t ON t.id = ca.teacher_id
       WHERE ca.id = ?`
    )
    .get(id) as ComputationalScopeRow | undefined;
}

function canReadComputational(user: AuthUser, scope: ComputationalScopeRow): boolean {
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

function canEditComputational(user: AuthUser, scope: ComputationalScopeRow): boolean {
  if (user.role === 'pengawas') return true;
  if (user.role === 'kepala_sekolah') return user.school_id === scope.school_id;
  return false;
}

function hydrateRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    school_id: Number(row.school_id),
    teacher_id: Number(row.teacher_id),
    supervisor_id: Number(row.supervisor_id),
    monitoring_id: row.monitoring_id ? Number(row.monitoring_id) : null,
    session_date: String(row.session_date || ''),
    subject_name: String(row.subject_name || ''),
    class_name: String(row.class_name || ''),
    supervision_case: String(row.supervision_case || ''),
    ct_decomposition: String(row.ct_decomposition || ''),
    ct_pattern_recognition: String(row.ct_pattern_recognition || ''),
    ct_abstraction: String(row.ct_abstraction || ''),
    ct_algorithmic_thinking: String(row.ct_algorithmic_thinking || ''),
    reflection: String(row.reflection || ''),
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

function fetchFullComputational(id: number) {
  const row = db
    .prepare(
      `SELECT ca.*,
              s.name AS school_name, s.npsn AS school_npsn, s.level AS school_level,
              s.address AS school_address, s.principal_name,
              t.name AS teacher_name, t.nip AS teacher_nip,
              u.name AS supervisor_name, u.nip AS supervisor_nip, u.role AS supervisor_role
       FROM computational_analyses ca
       JOIN schools s ON s.id = ca.school_id
       JOIN teachers t ON t.id = ca.teacher_id
       JOIN users u ON u.id = ca.supervisor_id
       WHERE ca.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;
  return row ? hydrateRow(row) : null;
}

const TABLE_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '475569' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '475569' },
};

function makeCellParagraphs(text: string, bold = false, color = '0F172A', size = 20) {
  const lines = (text || '').split(/\r?\n/);
  return lines.map(
    (line) =>
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [
          new TextRun({
            text: line || ' ',
            bold,
            color,
            size,
            font: 'Calibri',
          }),
        ],
      })
  );
}

function makeBoxTable(text: string) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 100, type: WidthType.PERCENTAGE },
            children: text
              ? makeCellParagraphs(text, false, '0F172A', 19)
              : [
                  new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun({ text: ' ', size: 19 })] }),
                  new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun({ text: ' ', size: 19 })] }),
                ],
          }),
        ],
      }),
    ],
  });
}

function resolveTemplateData(user: AuthUser, itemId: number | null) {
  if (itemId) {
    const full = fetchFullComputational(itemId);
    if (full) {
      return {
        analysisId: String(full.id),
        schoolDisplay: full.school_npsn ? `${full.school_name} (${full.school_npsn})` : full.school_name,
        teacherDisplay: full.teacher_nip ? `${full.teacher_name} (${full.teacher_nip})` : full.teacher_name,
        sessionDate: full.session_date,
        subjectName: full.subject_name,
        className: full.class_name,
        supervisorName: full.supervisor_name,
        supervisionCase: full.supervision_case,
        ctDecomposition: full.ct_decomposition,
        ctPatternRecognition: full.ct_pattern_recognition,
        ctAbstraction: full.ct_abstraction,
        ctAlgorithmicThinking: full.ct_algorithmic_thinking,
        reflection: full.reflection,
      };
    }
  }

  let schoolDisplay = '';
  let teacherDisplay = '';
  if (user.role === 'kepala_sekolah' && user.school_id) {
    const s = db.prepare('SELECT name, npsn FROM schools WHERE id = ?').get(user.school_id) as
      | { name: string; npsn: string }
      | undefined;
    if (s) schoolDisplay = `${s.name} (${s.npsn})`;
  } else if (user.role === 'guru') {
    const t = db
      .prepare(
        `SELECT t.name, t.nip, s.name AS school_name, s.npsn
         FROM teachers t JOIN schools s ON s.id = t.school_id
         WHERE t.user_id = ? OR lower(t.email) = ? LIMIT 1`
      )
      .get(user.id, user.email.toLowerCase()) as
      | { name: string; nip: string; school_name: string; npsn: string }
      | undefined;
    if (t) {
      schoolDisplay = `${t.school_name} (${t.npsn})`;
      teacherDisplay = t.nip ? `${t.name} (${t.nip})` : t.name;
    }
  }

  return {
    analysisId: '',
    schoolDisplay,
    teacherDisplay,
    sessionDate: new Date().toISOString().slice(0, 10),
    subjectName: '',
    className: '',
    supervisorName: user.name,
    supervisionCase: '',
    ctDecomposition: '',
    ctPatternRecognition: '',
    ctAbstraction: '',
    ctAlgorithmicThinking: '',
    reflection: '',
  };
}

async function buildComputationalDocxBuffer(data: ReturnType<typeof resolveTemplateData>) {
  const identityTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      ['ID Analisis', data.analysisId || '(Kosongkan jika baru)'],
      ['Sekolah / NPSN', data.schoolDisplay],
      ['Nama Guru / NIP', data.teacherDisplay],
      ['Tanggal Sesi (YYYY-MM-DD)', data.sessionDate],
      ['Mata Pelajaran', data.subjectName],
      ['Kelas', data.className],
      ['Pengawas / Observer', data.supervisorName],
    ].map(
      ([k, v]) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 34, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
              children: makeCellParagraphs(k, true, '0F2942', 19),
            }),
            new TableCell({
              width: { size: 66, type: WidthType.PERCENTAGE },
              children: makeCellParagraphs(v || ' ', false, '0F172A', 19),
            }),
          ],
        })
    ),
  });

  const ctTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          new TableCell({
            width: { size: 36, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0F2942' },
            children: makeCellParagraphs('Tahapan', true, 'FFFFFF', 19),
          }),
          new TableCell({
            width: { size: 64, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0F2942' },
            children: makeCellParagraphs('Deskripsi Kegiatan', true, 'FFFFFF', 19),
          }),
        ],
      }),
      ...[
        ['Decomposition (memecah masalah)', data.ctDecomposition],
        ['Pattern recognition (mengenal pola)', data.ctPatternRecognition],
        ['Abstraction (Menyaring informasi yg relevan)', data.ctAbstraction],
        ['Algorithmic thinking (Berfikir menggunakan langkah logis)', data.ctAlgorithmicThinking],
      ].map(
        ([stage, desc]) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: 36, type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
                children: makeCellParagraphs(stage, true, '0F2942', 19),
              }),
              new TableCell({
                width: { size: 64, type: WidthType.PERCENTAGE },
                children: makeCellParagraphs(desc || ' ', false, '0F172A', 19),
              }),
            ],
          })
      ),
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
                text: 'ANALISIS PEMECAHAN MASALAH MENGGUNAKAN KETERAMPILAN KOMPUTASIONAL GURU DI KELAS — AKAR',
                bold: true,
                size: 22,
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
                text: '1. Telaah Kasus Kepengawasan',
                bold: true,
                size: 21,
                color: '0F2942',
                font: 'Calibri',
              }),
            ],
          }),
          makeBoxTable(data.supervisionCase),
          new Paragraph({
            spacing: { before: 220, after: 80 },
            children: [
              new TextRun({
                text: '2. Berdasarkan kasus tersebut, rancanglah pemecahan masalah yang bisa dilakukan menggunakan tahapan berpikir komputasional (decomposition, pattern recognition, abstraction, dan algorithmic thinking).',
                bold: true,
                size: 20,
                color: '0F2942',
                font: 'Calibri',
              }),
            ],
          }),
          ctTable,
          new Paragraph({
            spacing: { before: 220, after: 60 },
            children: [
              new TextRun({
                text: 'F. Refleksi',
                bold: true,
                size: 21,
                color: '0F2942',
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 100 },
            children: [
              new TextRun({
                text: CT_REFLECTION_PROMPT,
                italics: true,
                size: 19,
                color: '334155',
                font: 'Calibri',
              }),
            ],
          }),
          makeBoxTable(data.reflection),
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

// ---------- ROUTES (STATIC PATHS BEFORE /:id) ----------

computationalRouter.get('/', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const q = cleanStr(req.query.q, 120);
  const like = `%${q}%`;
  const schoolId = parsePositiveInt(req.query.school_id);

  let sql = `
    SELECT ca.*,
           s.name AS school_name, s.npsn AS school_npsn,
           t.name AS teacher_name, t.nip AS teacher_nip,
           u.name AS supervisor_name
    FROM computational_analyses ca
    JOIN schools s ON s.id = ca.school_id
    JOIN teachers t ON t.id = ca.teacher_id
    JOIN users u ON u.id = ca.supervisor_id
    WHERE (s.name LIKE ? OR t.name LIKE ? OR ca.subject_name LIKE ? OR ca.supervision_case LIKE ?)
  `;
  const params: (string | number)[] = [like, like, like, like];

  if (user.role === 'kepala_sekolah') {
    sql += ' AND ca.school_id = ?';
    params.push(user.school_id ?? -1);
  } else if (user.role === 'guru') {
    sql += ' AND (t.user_id = ? OR lower(t.email) = ?)';
    params.push(user.id, user.email.toLowerCase());
  }

  if (schoolId) {
    sql += ' AND ca.school_id = ?';
    params.push(schoolId);
  }

  sql += ' ORDER BY ca.session_date DESC, ca.id DESC';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({ items: rows.map(hydrateRow) });
});

computationalRouter.get('/template', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const idRaw = Number(req.query.id);
  const analysisId = Number.isInteger(idRaw) && idRaw > 0 ? idRaw : null;

  if (analysisId) {
    const scope = getComputationalScope(analysisId);
    if (!scope) {
      res.status(404).json({ error: 'Data analisis komputasional tidak ditemukan.' });
      return;
    }
    if (!canReadComputational(user, scope)) {
      res.status(403).json({ error: 'Anda tidak berwenang mengunduh format ini.' });
      return;
    }
  }

  const data = resolveTemplateData(user, analysisId);
  const buffer = await buildComputationalDocxBuffer(data);
  const filename = analysisId
    ? `format-impor-analisis-komputasional-${analysisId}.docx`
    : 'format-impor-analisis-komputasional-akar.docx';

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
});

computationalRouter.post(
  '/import',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response, next) => {
    uploadComputationalDocx.single('file')(req, res, (err) => {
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

    const ctTable = tables.find(
      (tbl) =>
        tbl.length >= 2 &&
        tbl[0].length >= 2 &&
        (tbl[0][0].toLowerCase().includes('tahapan') ||
          tbl.some((r) => r[0].toLowerCase().includes('decomposition')))
    );

    if (!ctTable) {
      res.status(400).json({
        error:
          'Tabel Tahapan Berpikir Komputasional (Decomposition, Pattern recognition, Abstraction, Algorithmic thinking) tidak ditemukan. Gunakan Format Impor Word resmi.',
      });
      return;
    }

    const idTable = tables.find(
      (tbl) =>
        tbl !== ctTable &&
        tbl.some((r) => r.length >= 2 && r[0].toLowerCase().includes('id analisis'))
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

    const rawId = getIdField('id analisis');
    const parsedId = /^\d+$/.test(rawId) ? Number(rawId) : null;
    const schoolField = stripParenCode(getIdField('sekolah'));
    const teacherField = stripParenCode(getIdField('guru'));
    const sessionDate = normalizeDateInput(getIdField('tanggal')) || new Date().toISOString().slice(0, 10);
    const subjectName = getIdField('mata pelajaran');
    const className = getIdField('kelas');

    const singleBoxes = tables
      .filter((tbl) => tbl !== ctTable && tbl !== idTable && tbl.length === 1 && tbl[0].length === 1)
      .map((tbl) => cleanStr(tbl[0][0] || '', 5000));

    const supervisionCase = singleBoxes[0] || '';
    const reflection = singleBoxes[1] || '';

    const getCtDesc = (needle: string): string => {
      const found = ctTable.find((r) => (r[0] || '').toLowerCase().includes(needle));
      return cleanStr(found?.[1] || '', 4000);
    };

    const ctDecomposition = getCtDesc('decomposition');
    const ctPatternRecognition = getCtDesc('pattern');
    const ctAbstraction = getCtDesc('abstraction');
    const ctAlgorithmicThinking = getCtDesc('algorithmic');

    const user = req.user!;
    let createdCount = 0;
    let updatedCount = 0;
    let targetId = 0;

    db.exec('BEGIN');
    try {
      if (parsedId) {
        const scope = getComputationalScope(parsedId);
        if (!scope) {
          throw new Error(`ID Analisis ${parsedId} tidak ditemukan di database.`);
        }
        if (!canEditComputational(user, scope)) {
          throw new Error('Anda tidak berwenang memperbarui data analisis ini.');
        }

        const existing = fetchFullComputational(parsedId)!;
        db.prepare(
          `UPDATE computational_analyses SET
            session_date = ?, subject_name = ?, class_name = ?,
            supervision_case = ?, ct_decomposition = ?, ct_pattern_recognition = ?,
            ct_abstraction = ?, ct_algorithmic_thinking = ?, reflection = ?,
            updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(
          sessionDate || existing.session_date,
          subjectName || existing.subject_name,
          className || existing.class_name,
          supervisionCase || existing.supervision_case,
          ctDecomposition || existing.ct_decomposition,
          ctPatternRecognition || existing.ct_pattern_recognition,
          ctAbstraction || existing.ct_abstraction,
          ctAlgorithmicThinking || existing.ct_algorithmic_thinking,
          reflection || existing.reflection,
          parsedId
        );
        targetId = parsedId;
        updatedCount = 1;
      } else {
        let resolvedSchoolId: number;
        if (user.role === 'kepala_sekolah') {
          if (!user.school_id) throw new Error('Akun Kepala Sekolah tidak tertaut ke sekolah.');
          resolvedSchoolId = user.school_id;
        } else {
          let schoolRow: { id: number } | undefined;
          if (schoolField.code) {
            schoolRow = db.prepare('SELECT id FROM schools WHERE npsn = ?').get(schoolField.code) as
              | { id: number }
              | undefined;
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

        let teacherRow: { id: number; subject: string; grade_level: string } | undefined;
        if (teacherField.code) {
          teacherRow = db
            .prepare('SELECT id, subject, grade_level FROM teachers WHERE school_id = ? AND nip = ?')
            .get(resolvedSchoolId, teacherField.code) as
            | { id: number; subject: string; grade_level: string }
            | undefined;
        }
        if (!teacherRow && teacherField.label) {
          teacherRow = db
            .prepare(
              'SELECT id, subject, grade_level FROM teachers WHERE school_id = ? AND lower(name) = lower(?)'
            )
            .get(resolvedSchoolId, teacherField.label) as
            | { id: number; subject: string; grade_level: string }
            | undefined;
        }
        if (!teacherRow) {
          throw new Error(
            `Guru "${teacherField.label || teacherField.code || 'kosong'}" tidak ditemukan di sekolah tersebut.`
          );
        }

        const insertRes = db
          .prepare(
            `INSERT INTO computational_analyses (
              school_id, teacher_id, supervisor_id, monitoring_id,
              session_date, subject_name, class_name,
              supervision_case, ct_decomposition, ct_pattern_recognition,
              ct_abstraction, ct_algorithmic_thinking, reflection
            ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            resolvedSchoolId,
            teacherRow.id,
            user.id,
            sessionDate,
            subjectName || teacherRow.subject,
            className || teacherRow.grade_level,
            supervisionCase,
            ctDecomposition,
            ctPatternRecognition,
            ctAbstraction,
            ctAlgorithmicThinking,
            reflection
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

computationalRouter.get('/:id/docx', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID analisis tidak valid.' });
    return;
  }
  const scope = getComputationalScope(id);
  if (!scope) {
    res.status(404).json({ error: 'Data analisis komputasional tidak ditemukan.' });
    return;
  }
  if (!canReadComputational(req.user!, scope)) {
    res.status(403).json({ error: 'Anda tidak berwenang mengunduh dokumen ini.' });
    return;
  }
  const data = resolveTemplateData(req.user!, id);
  const buffer = await buildComputationalDocxBuffer(data);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="analisis-komputasional-akar-${id}.docx"`
  );
  res.send(buffer);
});

computationalRouter.get('/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'ID analisis tidak valid.' });
    return;
  }
  const scope = getComputationalScope(id);
  if (!scope) {
    res.status(404).json({ error: 'Data analisis komputasional tidak ditemukan.' });
    return;
  }
  if (!canReadComputational(req.user!, scope)) {
    res.status(403).json({ error: 'Anda tidak berwenang melihat analisis ini.' });
    return;
  }
  res.json({ item: fetchFullComputational(id) });
});

computationalRouter.post(
  '/',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const schoolId =
      user.role === 'kepala_sekolah' ? user.school_id : parsePositiveInt(req.body?.school_id);
    const teacherId = parsePositiveInt(req.body?.teacher_id);
    const monitoringId = parsePositiveInt(req.body?.monitoring_id);
    const sessionDate = cleanStr(req.body?.session_date, 20);

    if (!schoolId || !teacherId || !sessionDate) {
      res.status(400).json({ error: 'Sekolah, guru, dan tanggal sesi wajib diisi.' });
      return;
    }

    const teacherRow = db
      .prepare('SELECT id, school_id FROM teachers WHERE id = ?')
      .get(teacherId) as { id: number; school_id: number } | undefined;
    if (!teacherRow || teacherRow.school_id !== schoolId) {
      res.status(400).json({ error: 'Guru tidak ditemukan pada sekolah yang dipilih.' });
      return;
    }

    if (monitoringId) {
      const monRow = db
        .prepare('SELECT id, school_id FROM monitoring WHERE id = ?')
        .get(monitoringId) as { id: number; school_id: number } | undefined;
      if (!monRow || monRow.school_id !== schoolId) {
        res.status(400).json({ error: 'Rujukan pemantauan tidak sesuai dengan sekolah.' });
        return;
      }
    }

    const result = db
      .prepare(
        `INSERT INTO computational_analyses (
          school_id, teacher_id, supervisor_id, monitoring_id,
          session_date, subject_name, class_name,
          supervision_case, ct_decomposition, ct_pattern_recognition,
          ct_abstraction, ct_algorithmic_thinking, reflection
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        schoolId,
        teacherId,
        user.id,
        monitoringId ?? null,
        sessionDate,
        cleanStr(req.body?.subject_name, 140),
        cleanStr(req.body?.class_name, 60),
        cleanStr(req.body?.supervision_case, 5000),
        cleanStr(req.body?.ct_decomposition, 4000),
        cleanStr(req.body?.ct_pattern_recognition, 4000),
        cleanStr(req.body?.ct_abstraction, 4000),
        cleanStr(req.body?.ct_algorithmic_thinking, 4000),
        cleanStr(req.body?.reflection, 5000)
      );

    res.status(201).json({ item: fetchFullComputational(Number(result.lastInsertRowid)) });
  }
);

computationalRouter.put(
  '/:id',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID analisis tidak valid.' });
      return;
    }
    const scope = getComputationalScope(id);
    if (!scope) {
      res.status(404).json({ error: 'Data analisis komputasional tidak ditemukan.' });
      return;
    }
    if (!canEditComputational(req.user!, scope)) {
      res.status(403).json({ error: 'Anda tidak berwenang mengubah analisis ini.' });
      return;
    }

    const sessionDate = cleanStr(req.body?.session_date, 20);
    if (!sessionDate) {
      res.status(400).json({ error: 'Tanggal sesi wajib diisi.' });
      return;
    }

    db.prepare(
      `UPDATE computational_analyses SET
        session_date = ?, subject_name = ?, class_name = ?,
        supervision_case = ?, ct_decomposition = ?, ct_pattern_recognition = ?,
        ct_abstraction = ?, ct_algorithmic_thinking = ?, reflection = ?,
        updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      sessionDate,
      cleanStr(req.body?.subject_name, 140),
      cleanStr(req.body?.class_name, 60),
      cleanStr(req.body?.supervision_case, 5000),
      cleanStr(req.body?.ct_decomposition, 4000),
      cleanStr(req.body?.ct_pattern_recognition, 4000),
      cleanStr(req.body?.ct_abstraction, 4000),
      cleanStr(req.body?.ct_algorithmic_thinking, 4000),
      cleanStr(req.body?.reflection, 5000),
      id
    );

    res.json({ item: fetchFullComputational(id) });
  }
);

computationalRouter.delete(
  '/:id',
  requireAuth,
  requireRole('pengawas', 'kepala_sekolah'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID analisis tidak valid.' });
      return;
    }
    const scope = getComputationalScope(id);
    if (!scope) {
      res.status(404).json({ error: 'Data analisis komputasional tidak ditemukan.' });
      return;
    }
    if (!canEditComputational(req.user!, scope)) {
      res.status(403).json({ error: 'Anda tidak berwenang menghapus analisis ini.' });
      return;
    }
    db.prepare('DELETE FROM computational_analyses WHERE id = ?').run(id);
    res.json({ ok: true });
  }
);

export default computationalRouter;
