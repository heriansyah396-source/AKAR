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
import { requireAuth, type AuthenticatedRequest, type AuthUser } from './auth.ts';
import {
  MONITORING_ASPECTS,
  type EvidenceStatus,
} from './instruments.ts';

const importRouter = express.Router();

const uploadDocx = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.docx') {
      cb(new Error('Format berkas impor harus berupa Microsoft Word (.docx).'));
      return;
    }
    cb(null, true);
  },
});

const WORD_ASPECT_LABELS: Record<number, string> = {
  1: 'Pembelajaran Mendalam',
  2: 'Pembelajaran KKA',
  3: 'Materi esensial mata pelajaran dalam perencanaan pembelajaran dan Bahan Ajar (Analisis CP, TP, ATP)',
  4: 'Perencanaan dan Asesmen Pembelajaran',
  5: 'Pengelolaan Kelas dalam konteks Pembelajaran Mendalam dan KKA',
  6: 'Dukungan psikologis murid dalam konteks Pembelajaran Mendalam dan KKA',
  7: 'Metode/strategi pembelajaran dalam konteks Pembelajaran Mendalam dan KKA',
};

const TABLE_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '475569' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '475569' },
};

function makeParagraphs(text: string, bold = false, color = '0F172A', size = 20): Paragraph[] {
  const lines = (text || '').split(/\r?\n/);
  if (lines.length === 0) {
    return [new Paragraph({ children: [new TextRun({ text: '', size, font: 'Calibri' })] })];
  }
  return lines.map(
    (line) =>
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [
          new TextRun({
            text: line,
            bold,
            color,
            size,
            font: 'Calibri',
          }),
        ],
      })
  );
}

interface TemplateData {
  monitoringId: string;
  schoolDisplay: string;
  teacherDisplay: string;
  monitoringDate: string;
  subjectAndClass: string;
  topic: string;
  conclusion: string;
  priorityIssues: string;
  rows: Array<{
    aspectNumber: number;
    aspectLabel: string;
    criticalNotes: string;
    improvementPlan: string;
    evidenceText: string;
  }>;
}

function resolveTemplateData(user: AuthUser, monitoringId: number | null): TemplateData {
  if (monitoringId) {
    const mon = db
      .prepare(
        `SELECT m.*, s.npsn, s.name AS school_name, t.nip AS teacher_nip, t.name AS teacher_name
         FROM monitoring m
         JOIN schools s ON s.id = m.school_id
         JOIN teachers t ON t.id = m.teacher_id
         WHERE m.id = ?`
      )
      .get(monitoringId) as Record<string, unknown> | undefined;

    if (mon) {
      const details = db
        .prepare(
          `SELECT aspect_number, critical_notes, improvement_plan, has_evidence, evidence_notes
           FROM monitoring_details
           WHERE monitoring_id = ?
           ORDER BY aspect_number ASC`
        )
        .all(monitoringId) as Array<Record<string, unknown>>;
      const detailMap = new Map(details.map((d) => [Number(d.aspect_number), d]));

      return {
        monitoringId: String(mon.id),
        schoolDisplay: `${mon.school_name} (${mon.npsn})`,
        teacherDisplay: `${mon.teacher_name}${mon.teacher_nip ? ` (${mon.teacher_nip})` : ''}`,
        monitoringDate: String(mon.monitoring_date || ''),
        subjectAndClass: `${mon.subject_observed || ''}${mon.class_name ? ` / ${mon.class_name}` : ''}`,
        topic: String(mon.topic || ''),
        conclusion: String(mon.conclusion || ''),
        priorityIssues: String(mon.priority_issues || ''),
        rows: [1, 2, 3, 4, 5, 6, 7].map((num) => {
          const d = detailMap.get(num);
          const hasEv = String(d?.has_evidence || 'Belum Ada');
          const evNotes = String(d?.evidence_notes || '');
          const evidenceText = evNotes
            ? `${hasEv === 'Ada' ? 'Ada' : 'Tidak ada'} - ${evNotes}`
            : hasEv === 'Ada'
            ? 'Ada'
            : '';
          return {
            aspectNumber: num,
            aspectLabel: WORD_ASPECT_LABELS[num],
            criticalNotes: String(d?.critical_notes || ''),
            improvementPlan: String(d?.improvement_plan || ''),
            evidenceText,
          };
        }),
      };
    }
  }

  if (user.role === 'guru') {
    const latestMon = db
      .prepare(
        `SELECT m.id
         FROM monitoring m
         JOIN teachers t ON t.id = m.teacher_id
         WHERE t.user_id = ? OR lower(t.email) = ?
         ORDER BY m.monitoring_date DESC, m.id DESC
         LIMIT 1`
      )
      .get(user.id, user.email.toLowerCase()) as { id: number } | undefined;

    if (latestMon) {
      return resolveTemplateData(user, latestMon.id);
    }

    const teacherInfo = db
      .prepare(
        `SELECT t.nip, t.name, t.subject, t.grade_level, s.npsn, s.name AS school_name
         FROM teachers t
         JOIN schools s ON s.id = t.school_id
         WHERE t.user_id = ? OR lower(t.email) = ?
         LIMIT 1`
      )
      .get(user.id, user.email.toLowerCase()) as Record<string, string> | undefined;

    return {
      monitoringId: '',
      schoolDisplay: teacherInfo
        ? `${teacherInfo.school_name} (${teacherInfo.npsn})`
        : '',
      teacherDisplay: teacherInfo
        ? `${teacherInfo.name}${teacherInfo.nip ? ` (${teacherInfo.nip})` : ''}`
        : user.name,
      monitoringDate: new Date().toISOString().slice(0, 10),
      subjectAndClass: teacherInfo
        ? `${teacherInfo.subject || ''}${teacherInfo.grade_level ? ` / ${teacherInfo.grade_level}` : ''}`
        : '',
      topic: '',
      conclusion: '',
      priorityIssues: '',
      rows: [1, 2, 3, 4, 5, 6, 7].map((num) => ({
        aspectNumber: num,
        aspectLabel: WORD_ASPECT_LABELS[num],
        criticalNotes: '',
        improvementPlan: '',
        evidenceText: '',
      })),
    };
  }

  let schoolDisplay = '';
  if (user.role === 'kepala_sekolah' && user.school_id) {
    const sch = db
      .prepare('SELECT npsn, name FROM schools WHERE id = ?')
      .get(user.school_id) as { npsn: string; name: string } | undefined;
    if (sch) schoolDisplay = `${sch.name} (${sch.npsn})`;
  }

  return {
    monitoringId: '',
    schoolDisplay,
    teacherDisplay: '',
    monitoringDate: new Date().toISOString().slice(0, 10),
    subjectAndClass: '',
    topic: '',
    conclusion: '',
    priorityIssues: '',
    rows: [1, 2, 3, 4, 5, 6, 7].map((num) => ({
      aspectNumber: num,
      aspectLabel: WORD_ASPECT_LABELS[num],
      criticalNotes: '',
      improvementPlan: '',
      evidenceText: '',
    })),
  };
}

importRouter.get('/template', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const monIdRaw = Number(req.query.monitoring_id);
  const monitoringId = Number.isInteger(monIdRaw) && monIdRaw > 0 ? monIdRaw : null;

  if (monitoringId) {
    const scope = db
      .prepare(
        `SELECT m.id, m.school_id, t.user_id AS teacher_user_id, t.email AS teacher_email
         FROM monitoring m
         JOIN teachers t ON t.id = m.teacher_id
         WHERE m.id = ?`
      )
      .get(monitoringId) as
      | { id: number; school_id: number; teacher_user_id: number | null; teacher_email: string }
      | undefined;

    if (!scope) {
      res.status(404).json({ error: 'Data pemantauan tidak ditemukan.' });
      return;
    }
    const allowed =
      user.role === 'pengawas' ||
      (user.role === 'kepala_sekolah' && user.school_id === scope.school_id) ||
      (user.role === 'guru' &&
        (scope.teacher_user_id === user.id ||
          (scope.teacher_email && scope.teacher_email.toLowerCase() === user.email.toLowerCase())));
    if (!allowed) {
      res.status(403).json({ error: 'Anda tidak berwenang mengunduh format untuk pemantauan ini.' });
      return;
    }
  }

  const tpl = resolveTemplateData(user, monitoringId);

  const identityTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      ['ID Pemantauan', tpl.monitoringId || '(Kosongkan jika baru)'],
      ['Sekolah / NPSN', tpl.schoolDisplay],
      ['Nama Guru / NIP', tpl.teacherDisplay],
      ['Tanggal Pemantauan (YYYY-MM-DD)', tpl.monitoringDate],
      ['Mata Pelajaran / Kelas', tpl.subjectAndClass],
      ['Topik / Materi', tpl.topic],
    ].map(
      ([label, val]) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 34, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
              children: makeParagraphs(label, true, '0F2942', 19),
            }),
            new TableCell({
              width: { size: 66, type: WidthType.PERCENTAGE },
              children: makeParagraphs(val, false, '0F172A', 19),
            }),
          ],
        })
    ),
  });

  const aspectHeaderRow = new TableRow({
    tableHeader: true,
    children: [
      { text: 'No.', pct: 6 },
      { text: 'Aspek', pct: 26 },
      { text: 'Catatan Kritis', pct: 25 },
      { text: 'Rencana Perbaikan', pct: 25 },
      { text: 'Bukti empirik (ada/tidak disertai bukti )', pct: 18 },
    ].map(
      (col) =>
        new TableCell({
          width: { size: col.pct, type: WidthType.PERCENTAGE },
          shading: { type: ShadingType.CLEAR, fill: '0F2942' },
          children: [
            new Paragraph({
              alignment: col.text === 'No.' ? AlignmentType.CENTER : AlignmentType.LEFT,
              spacing: { before: 80, after: 80 },
              children: [
                new TextRun({
                  text: col.text,
                  bold: true,
                  color: 'FFFFFF',
                  size: 19,
                  font: 'Calibri',
                }),
              ],
            }),
          ],
        })
    ),
  });

  const aspectRows = tpl.rows.map(
    (r) =>
      new TableRow({
        children: [
          new TableCell({
            width: { size: 6, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 60, after: 60 },
                children: [
                  new TextRun({ text: `${r.aspectNumber}.`, bold: true, size: 19, font: 'Calibri' }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 26, type: WidthType.PERCENTAGE },
            children: makeParagraphs(r.aspectLabel, false, '0F172A', 19),
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            children: makeParagraphs(r.criticalNotes || ' ', false, '0F172A', 19),
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            children: makeParagraphs(r.improvementPlan || ' ', false, '0F172A', 19),
          }),
          new TableCell({
            width: { size: 18, type: WidthType.PERCENTAGE },
            children: makeParagraphs(r.evidenceText || ' ', false, '0F172A', 19),
          }),
        ],
      })
  );

  const aspectTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [aspectHeaderRow, ...aspectRows],
  });

  const makeBoxTable = (content: string) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 100, type: WidthType.PERCENTAGE },
              children: content
                ? makeParagraphs(content, false, '0F172A', 20)
                : [
                    new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun({ text: '', size: 20 })] }),
                    new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun({ text: '', size: 20 })] }),
                  ],
            }),
          ],
        }),
      ],
    });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, bottom: 720, left: 720, right: 720 },
          },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: 'INSTRUMEN PEMANTAUAN AKADEMIK AKAR (PM & KKA)',
                bold: true,
                size: 26,
                color: '0F2942',
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: 'Menguatkan Akar Pembelajaran, Menumbuhkan Dampak pada Murid',
                italics: true,
                size: 19,
                color: '15803D',
                font: 'Calibri',
              }),
            ],
          }),
          identityTable,
          new Paragraph({ spacing: { before: 180, after: 80 }, children: [] }),
          aspectTable,
          new Paragraph({
            spacing: { before: 220, after: 80 },
            children: [
              new TextRun({
                text: '5. Buat kesimpulan berdasarkan temuan tersebut, sehingga dapat ditentukan masalah yang dihadapi satuan pendidikan.',
                bold: true,
                size: 20,
                color: '0F2942',
                font: 'Calibri',
              }),
            ],
          }),
          makeBoxTable(tpl.conclusion),
          new Paragraph({
            spacing: { before: 220, after: 80 },
            children: [
              new TextRun({
                text: '6. Tentukan prioritas masalah yang perlu segera dibenahi oleh pengawas agar implementasi PM dan KKA dapat berdampak langsung pada murid.',
                bold: true,
                size: 20,
                color: '0F2942',
                font: 'Calibri',
              }),
            ],
          }),
          makeBoxTable(tpl.priorityIssues),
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

  const buffer = await Packer.toBuffer(doc);
  const filename = monitoringId
    ? `format-impor-akar-pemantauan-${monitoringId}.docx`
    : 'format-impor-hasil-akar.docx';

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
});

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

function extractBodyParagraphsOutsideTables(docXml: string): string[] {
  const withoutTables = docXml.replace(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g, '\n<!--TBL-->\n');
  return extractParagraphsFromXml(withoutTables);
}

function parseEmpiricalCell(raw: string): { hasEvidence: EvidenceStatus; notes: string } {
  const cleaned = raw.trim();
  if (!cleaned) return { hasEvidence: 'Belum Ada', notes: '' };
  const lower = cleaned.toLowerCase();
  const isNegative =
    lower.startsWith('tidak') ||
    lower.startsWith('belum') ||
    /\bbelum ada\b/.test(lower) ||
    /\btidak ada\b/.test(lower);
  const isPositive = !isNegative && /\bada\b/.test(lower);
  const strippedNotes = cleaned
    .replace(/^(ada|tidak ada|belum ada|tidak)\s*[-:–]?\s*/i, '')
    .trim();
  return {
    hasEvidence: isPositive ? 'Ada' : 'Belum Ada',
    notes: strippedNotes || (cleaned.toLowerCase() !== 'ada' && cleaned.toLowerCase() !== 'belum ada' ? cleaned : ''),
  };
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

function stripParenCode(val: string): { label: string; code: string } {
  const m = val.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (m) return { label: m[1].trim(), code: m[2].trim() };
  return { label: val.trim(), code: '' };
}

importRouter.post(
  '/results',
  requireAuth,
  (req: AuthenticatedRequest, res: Response, next) => {
    uploadDocx.single('file')(req, res, (err) => {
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
    const bodyParagraphs = extractBodyParagraphsOutsideTables(docXml);

    // Find 5-column aspect table
    const aspectTable = tables.find(
      (tbl) =>
        tbl.length >= 2 &&
        tbl[0].length >= 5 &&
        tbl[0][0].toLowerCase().includes('no') &&
        tbl[0][1].toLowerCase().includes('aspek')
    );

    if (!aspectTable) {
      res.status(400).json({
        error:
          'Tabel 7 aspek pemantauan tidak ditemukan dalam berkas Word. Gunakan Format Impor Word (.docx) resmi dari AKAR.',
      });
      return;
    }

    // Parse identity table if present
    const idTable = tables.find(
      (tbl) =>
        tbl !== aspectTable &&
        tbl.some((r) => r.length >= 2 && r[0].toLowerCase().includes('id pemantauan'))
    );

    const idMap = new Map<string, string>();
    if (idTable) {
      for (const r of idTable) {
        if (r.length >= 2) {
          idMap.set(r[0].toLowerCase(), r[1].trim());
        }
      }
    }

    const getIdField = (prefix: string): string => {
      for (const [k, v] of idMap.entries()) {
        if (k.includes(prefix)) return v;
      }
      return '';
    };

    const rawMonId = getIdField('id pemantauan');
    const parsedMonId = /^\d+$/.test(rawMonId) ? Number(rawMonId) : null;
    const schoolField = stripParenCode(getIdField('sekolah'));
    const teacherField = stripParenCode(getIdField('guru'));
    const rawDate = getIdField('tanggal');
    const monitoringDate = normalizeDateInput(rawDate) || new Date().toISOString().slice(0, 10);
    const subjectClassRaw = getIdField('mata pelajaran');
    const [subjectObserved, className] = subjectClassRaw.split('/').map((s) => s.trim());
    const topic = getIdField('topik');

    // Parse 7 aspect rows
    const parsedAspects: Array<{
      aspectNumber: number;
      criticalNotes: string;
      improvementPlan: string;
      hasEvidence: EvidenceStatus;
      evidenceNotes: string;
    }> = [];

    for (let i = 1; i < aspectTable.length; i++) {
      const row = aspectTable[i];
      const numMatch = (row[0] || '').match(/\d+/);
      if (!numMatch) continue;
      const aspectNumber = Number(numMatch[0]);
      if (aspectNumber < 1 || aspectNumber > 7) continue;

      const criticalNotes = (row[2] || '').trim().slice(0, 4000);
      const improvementPlan = (row[3] || '').trim().slice(0, 4000);
      const emp = parseEmpiricalCell(row[4] || '');

      parsedAspects.push({
        aspectNumber,
        criticalNotes,
        improvementPlan,
        hasEvidence: emp.hasEvidence,
        evidenceNotes: emp.notes.slice(0, 1000),
      });
    }

    if (parsedAspects.length === 0) {
      res.status(400).json({ error: 'Tidak ada baris aspek 1–7 yang terbaca dari tabel Word.' });
      return;
    }

    // Extract section 5 & 6 boxes (1-column tables after aspectTable)
    const singleCellTables = tables
      .filter((t) => t !== aspectTable && t !== idTable && t.length === 1 && t[0].length === 1)
      .map((t) => t[0][0].trim());

    let conclusion = singleCellTables[0] || '';
    let priorityIssues = singleCellTables[1] || '';

    // Fallback if user typed under paragraph 5 & 6 outside the box
    if (!conclusion || !priorityIssues) {
      const idx5 = bodyParagraphs.findIndex((p) => /^5\.\s*buat kesimpulan/i.test(p));
      const idx6 = bodyParagraphs.findIndex((p) => /^6\.\s*tentukan prioritas/i.test(p));
      if (!conclusion && idx5 >= 0) {
        const end = idx6 > idx5 ? idx6 : bodyParagraphs.length;
        conclusion = bodyParagraphs.slice(idx5 + 1, end).join('\n').trim();
      }
      if (!priorityIssues && idx6 >= 0) {
        priorityIssues = bodyParagraphs.slice(idx6 + 1).join('\n').trim();
      }
    }

    const user = req.user!;
    let updatedDetailsCount = 0;
    let createdMonitoringCount = 0;

    db.exec('BEGIN');
    try {
      if (parsedMonId) {
        const scope = db
          .prepare(
            `SELECT m.id, m.school_id, m.conclusion, m.priority_issues,
                    t.user_id AS teacher_user_id, t.email AS teacher_email
             FROM monitoring m
             JOIN teachers t ON t.id = m.teacher_id
             WHERE m.id = ?`
          )
          .get(parsedMonId) as
          | {
              id: number;
              school_id: number;
              conclusion: string;
              priority_issues: string;
              teacher_user_id: number | null;
              teacher_email: string;
            }
          | undefined;

        if (!scope) {
          throw new Error(`ID Pemantauan ${parsedMonId} tidak ditemukan di database.`);
        }

        const canRead =
          user.role === 'pengawas' ||
          (user.role === 'kepala_sekolah' && user.school_id === scope.school_id) ||
          (user.role === 'guru' &&
            (scope.teacher_user_id === user.id ||
              (scope.teacher_email &&
                scope.teacher_email.toLowerCase() === user.email.toLowerCase())));

        if (!canRead) {
          throw new Error('Anda tidak berwenang mengimpor hasil untuk pemantauan ini.');
        }

        if (conclusion || priorityIssues) {
          db.prepare(
            `UPDATE monitoring
             SET conclusion = ?, priority_issues = ?, updated_at = datetime('now', 'localtime')
             WHERE id = ?`
          ).run(
            conclusion || scope.conclusion,
            priorityIssues || scope.priority_issues,
            parsedMonId
          );
        }

        for (const a of parsedAspects) {
          const detail = db
            .prepare(
              `SELECT id, critical_notes, improvement_plan, has_evidence, evidence_notes
               FROM monitoring_details
               WHERE monitoring_id = ? AND aspect_number = ?`
            )
            .get(parsedMonId, a.aspectNumber) as
            | {
                id: number;
                critical_notes: string;
                improvement_plan: string;
                has_evidence: string;
                evidence_notes: string;
              }
            | undefined;

          if (!detail) continue;

          const nextCritical =
            user.role === 'guru'
              ? detail.critical_notes
              : a.criticalNotes !== ''
              ? a.criticalNotes
              : detail.critical_notes;
          const nextPlan =
            a.improvementPlan !== '' ? a.improvementPlan : detail.improvement_plan;
          const nextEv = a.hasEvidence || (detail.has_evidence as EvidenceStatus);
          const nextEvNotes =
            a.evidenceNotes !== '' ? a.evidenceNotes : detail.evidence_notes;

          db.prepare(
            `UPDATE monitoring_details
             SET critical_notes = ?, improvement_plan = ?, has_evidence = ?, evidence_notes = ?,
                 updated_at = datetime('now', 'localtime')
             WHERE id = ?`
          ).run(nextCritical, nextPlan, nextEv, nextEvNotes, detail.id);

          if (a.improvementPlan !== '' || a.evidenceNotes !== '') {
            const fu = db
              .prepare('SELECT status, action_notes FROM follow_ups WHERE monitoring_detail_id = ?')
              .get(detail.id) as { status: string; action_notes: string } | undefined;
            const nextStatus =
              fu?.status === 'Belum Dilaksanakan' && a.hasEvidence === 'Ada'
                ? 'Proses'
                : fu?.status || 'Belum Dilaksanakan';
            const nextActionNotes =
              a.evidenceNotes !== '' ? a.evidenceNotes : fu?.action_notes || '';
            db.prepare(
              `UPDATE follow_ups
               SET status = ?, action_notes = ?, updated_by = ?, updated_at = datetime('now', 'localtime')
               WHERE monitoring_detail_id = ?`
            ).run(nextStatus, nextActionNotes, user.id, detail.id);
          }

          updatedDetailsCount++;
        }
      } else {
        // Create new monitoring record from Word document
        let resolvedSchoolId: number | null = null;
        let resolvedTeacherId: number | null = null;
        let resolvedSubject = subjectObserved || '';

        if (user.role === 'guru') {
          const ownTeacher = db
            .prepare(
              `SELECT id, school_id, subject
               FROM teachers
               WHERE user_id = ? OR lower(email) = ?
               LIMIT 1`
            )
            .get(user.id, user.email.toLowerCase()) as
            | { id: number; school_id: number; subject: string }
            | undefined;

          if (!ownTeacher) {
            throw new Error(
              'Akun guru Anda belum tertaut ke data guru. Hubungi Pengawas atau Kepala Sekolah.'
            );
          }
          resolvedSchoolId = ownTeacher.school_id;
          resolvedTeacherId = ownTeacher.id;
          if (!resolvedSubject) resolvedSubject = ownTeacher.subject;
        } else {
          let schoolRow: { id: number } | undefined;
          if (user.role === 'kepala_sekolah') {
            if (!user.school_id) throw new Error('Akun Kepala Sekolah tidak tertaut ke sekolah.');
            schoolRow = { id: user.school_id };
          } else {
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
          }

          if (!schoolRow) {
            throw new Error(
              `Sekolah "${schoolField.label || schoolField.code || 'kosong'}" tidak ditemukan. Pastikan Nama Sekolah atau NPSN sesuai data AKAR.`
            );
          }
          resolvedSchoolId = schoolRow.id;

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
          resolvedTeacherId = teacherRow.id;
          if (!resolvedSubject) resolvedSubject = teacherRow.subject;
        }

        const mRes = db
          .prepare(
            `INSERT INTO monitoring
             (school_id, teacher_id, supervisor_id, monitoring_date, academic_year, semester,
              subject_observed, topic, class_name, general_notes, conclusion, priority_issues, status)
             VALUES (?, ?, ?, ?, '2026/2027', 'Ganjil', ?, ?, ?, ?, ?, ?, 'completed')`
          )
          .run(
            resolvedSchoolId,
            resolvedTeacherId,
            user.id,
            monitoringDate,
            resolvedSubject || 'Pembelajaran Umum',
            topic,
            className || '',
            'Diimpor dari dokumen Microsoft Word (.docx).',
            conclusion.slice(0, 4000),
            priorityIssues.slice(0, 4000)
          );

        const newMonitoringId = Number(mRes.lastInsertRowid);
        const aspectMap = new Map(parsedAspects.map((a) => [a.aspectNumber, a]));

        for (const aspect of MONITORING_ASPECTS) {
          const a = aspectMap.get(aspect.aspectNumber);
          const critical = user.role === 'guru' ? '' : a?.criticalNotes || '';
          const plan = a?.improvementPlan || '';
          const hasEv: EvidenceStatus = a?.hasEvidence || 'Belum Ada';
          const evNotes = a?.evidenceNotes || '';

          const dRes = db
            .prepare(
              `INSERT INTO monitoring_details
               (monitoring_id, aspect_number, aspect_name, guiding_questions_checked,
                critical_notes, improvement_plan, has_evidence, evidence_notes)
               VALUES (?, ?, ?, '[]', ?, ?, ?, ?)`
            )
            .run(newMonitoringId, aspect.aspectNumber, aspect.aspectName, critical, plan, hasEv, evNotes);

          const detailId = Number(dRes.lastInsertRowid);
          db.prepare(
            `INSERT INTO follow_ups
             (monitoring_detail_id, status, follow_up_date, action_notes, updated_by)
             VALUES (?, ?, ?, ?, ?)`
          ).run(
            detailId,
            hasEv === 'Ada' ? 'Proses' : 'Belum Dilaksanakan',
            hasEv === 'Ada' ? monitoringDate : '',
            evNotes,
            user.id
          );

          if (a) updatedDetailsCount++;
        }

        createdMonitoringCount++;
      }

      db.exec('COMMIT');
      res.json({
        ok: true,
        createdMonitoringCount,
        updatedDetailsCount,
      });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal mengimpor dokumen Word (.docx).',
      });
    }
  }
);

export default importRouter;
