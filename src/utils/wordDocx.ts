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
import {
  COACHING_PRODUCTS_LIST,
  COACHING_TASK1_ASPECTS,
  CT_REFLECTION_PROMPT,
  type CoachingProductItem,
  type CoachingReflection,
  type CoachingTask1Row,
  type ComputationalAnalysis,
  type EvidenceStatus,
  type MonitoringFull,
  type School,
  type Teacher,
  type User,
} from '../types';

const TABLE_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '475569' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '475569' },
};

const WORD_ASPECT_LABELS: Record<number, string> = {
  1: 'Pembelajaran Mendalam',
  2: 'Pembelajaran KKA',
  3: 'Materi esensial mata pelajaran dalam perencanaan pembelajaran dan Bahan Ajar (Analisis CP, TP, ATP)',
  4: 'Perencanaan dan Asesmen Pembelajaran',
  5: 'Pengelolaan Kelas dalam konteks Pembelajaran Mendalam dan KKA',
  6: 'Dukungan psikologis murid dalam konteks Pembelajaran Mendalam dan KKA',
  7: 'Metode/strategi pembelajaran dalam konteks Pembelajaran Mendalam dan KKA',
};

function makeCellParagraphs(text: string, bold = false, color = '0F172A', size = 20): Paragraph[] {
  const lines = (text || '').split(/\r?\n/);
  if (lines.length === 0) {
    return [new Paragraph({ children: [new TextRun({ text: ' ', size, font: 'Calibri' })] })];
  }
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

function makeBoxTable(content: string): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 100, type: WidthType.PERCENTAGE },
            children: content
              ? makeCellParagraphs(content, false, '0F172A', 19)
              : [
                  new Paragraph({
                    spacing: { before: 80, after: 80 },
                    children: [new TextRun({ text: ' ', size: 19, font: 'Calibri' })],
                  }),
                  new Paragraph({
                    spacing: { before: 80, after: 80 },
                    children: [new TextRun({ text: ' ', size: 19, font: 'Calibri' })],
                  }),
                ],
          }),
        ],
      }),
    ],
  });
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

// ---------- XML & PARSER HELPERS ----------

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

async function readDocxXml(file: File): Promise<string> {
  if (!file.name.toLowerCase().endsWith('.docx')) {
    throw new Error('Format berkas impor harus berupa Microsoft Word (.docx).');
  }
  try {
    const buffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);
    const entry = zip.file('word/document.xml');
    if (!entry) {
      throw new Error('Berkas .docx tidak valid (word/document.xml tidak ditemukan).');
    }
    return await entry.async('string');
  } catch (err) {
    if (err instanceof Error && err.message.includes('.docx')) throw err;
    throw new Error('Gagal membuka berkas .docx. Pastikan format dokumen Word valid.');
  }
}

export function stripParenCode(val: string): { label: string; code: string } {
  const m = val.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (m) return { label: m[1].trim(), code: m[2].trim() };
  return { label: val.trim(), code: '' };
}

export function normalizeDateInput(val: string): string {
  const t = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const dmy = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return '';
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
    notes:
      strippedNotes ||
      (cleaned.toLowerCase() !== 'ada' && cleaned.toLowerCase() !== 'belum ada' ? cleaned : ''),
  };
}

// ---------- 1. MONITORING AKADEMIK DOCX EXPORT & PARSE ----------

export async function downloadMonitoringDocx(options: {
  monitoring?: MonitoringFull | null;
  user: User;
  schools?: School[];
  teachers?: Teacher[];
}): Promise<void> {
  const { monitoring, user, schools = [], teachers = [] } = options;

  let monitoringId = '';
  let schoolDisplay = '';
  let teacherDisplay = '';
  let monitoringDate = new Date().toISOString().slice(0, 10);
  let subjectAndClass = '';
  let topic = '';
  let conclusion = '';
  let priorityIssues = '';
  let rows = [1, 2, 3, 4, 5, 6, 7].map((num) => ({
    aspectNumber: num,
    aspectLabel: WORD_ASPECT_LABELS[num],
    criticalNotes: '',
    improvementPlan: '',
    evidenceText: '',
  }));

  if (monitoring) {
    monitoringId = monitoring.id;
    schoolDisplay = monitoring.school_npsn
      ? `${monitoring.school_name} (${monitoring.school_npsn})`
      : monitoring.school_name;
    teacherDisplay = monitoring.teacher_nip
      ? `${monitoring.teacher_name} (${monitoring.teacher_nip})`
      : monitoring.teacher_name;
    monitoringDate = monitoring.monitoring_date || monitoringDate;
    subjectAndClass = `${monitoring.subject_observed || ''}${monitoring.class_name ? ` / ${monitoring.class_name}` : ''}`;
    topic = monitoring.topic || '';
    conclusion = monitoring.conclusion || '';
    priorityIssues = monitoring.priority_issues || '';

    const detailMap = new Map(monitoring.details.map((d) => [d.aspect_number, d]));
    rows = [1, 2, 3, 4, 5, 6, 7].map((num) => {
      const d = detailMap.get(num);
      const hasEv = d?.has_evidence || 'Belum Ada';
      const evNotes = d?.evidence_notes || '';
      const evidenceText = evNotes
        ? `${hasEv === 'Ada' ? 'Ada' : 'Tidak ada'} - ${evNotes}`
        : hasEv === 'Ada'
        ? 'Ada'
        : '';
      return {
        aspectNumber: num,
        aspectLabel: WORD_ASPECT_LABELS[num],
        criticalNotes: d?.critical_notes || '',
        improvementPlan: d?.improvement_plan || '',
        evidenceText,
      };
    });
  } else if (user.role === 'guru') {
    const t = teachers.find(
      (item) => item.id === user.teacher_id || item.email.toLowerCase() === user.email.toLowerCase()
    );
    const s = schools.find((item) => item.id === (t?.school_id || user.school_id));
    if (s) schoolDisplay = `${s.name} (${s.npsn})`;
    teacherDisplay = t ? `${t.name}${t.nip ? ` (${t.nip})` : ''}` : user.name;
    subjectAndClass = t ? `${t.subject || ''}${t.grade_level ? ` / ${t.grade_level}` : ''}` : '';
  } else if (user.role === 'kepala_sekolah' && user.school_id) {
    const s = schools.find((item) => item.id === user.school_id);
    if (s) schoolDisplay = `${s.name} (${s.npsn})`;
  }

  const identityTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      ['ID Pemantauan', monitoringId || '(Kosongkan jika baru)'],
      ['Sekolah / NPSN', schoolDisplay],
      ['Nama Guru / NIP', teacherDisplay],
      ['Tanggal Pemantauan (YYYY-MM-DD)', monitoringDate],
      ['Mata Pelajaran / Kelas', subjectAndClass],
      ['Topik / Materi', topic],
    ].map(
      ([label, val]) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 34, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
              children: makeCellParagraphs(label, true, '0F2942', 19),
            }),
            new TableCell({
              width: { size: 66, type: WidthType.PERCENTAGE },
              children: makeCellParagraphs(val || ' ', false, '0F172A', 19),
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

  const aspectRows = rows.map(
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
            children: makeCellParagraphs(r.aspectLabel, false, '0F172A', 19),
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            children: makeCellParagraphs(r.criticalNotes || ' ', false, '0F172A', 19),
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            children: makeCellParagraphs(r.improvementPlan || ' ', false, '0F172A', 19),
          }),
          new TableCell({
            width: { size: 18, type: WidthType.PERCENTAGE },
            children: makeCellParagraphs(r.evidenceText || ' ', false, '0F172A', 19),
          }),
        ],
      })
  );

  const aspectTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [aspectHeaderRow, ...aspectRows],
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
          makeBoxTable(conclusion),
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
          makeBoxTable(priorityIssues),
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

  const blob = await Packer.toBlob(doc);
  const filename = monitoring
    ? `format-impor-akar-pemantauan-${monitoring.id.slice(0, 8)}.docx`
    : 'format-impor-hasil-akar.docx';
  triggerBlobDownload(blob, filename);
}

export interface ParsedMonitoringDocx {
  monitoringId: string;
  schoolField: { label: string; code: string };
  teacherField: { label: string; code: string };
  monitoringDate: string;
  subjectObserved: string;
  className: string;
  topic: string;
  conclusion: string;
  priorityIssues: string;
  parsedAspects: Array<{
    aspectNumber: number;
    criticalNotes: string;
    improvementPlan: string;
    hasEvidence: EvidenceStatus;
    evidenceNotes: string;
  }>;
}

export async function parseMonitoringDocxFile(file: File): Promise<ParsedMonitoringDocx> {
  const docXml = await readDocxXml(file);
  const tables = extractTablesFromDocumentXml(docXml);
  const bodyParagraphs = extractBodyParagraphsOutsideTables(docXml);

  const aspectTable = tables.find(
    (tbl) =>
      tbl.length >= 2 &&
      tbl[0].length >= 5 &&
      tbl[0][0].toLowerCase().includes('no') &&
      tbl[0][1].toLowerCase().includes('aspek')
  );

  if (!aspectTable) {
    throw new Error(
      'Tabel 7 aspek pemantauan tidak ditemukan dalam berkas Word. Gunakan Format Impor Word (.docx) resmi dari AKAR.'
    );
  }

  const idTable = tables.find(
    (tbl) =>
      tbl !== aspectTable &&
      tbl.some((r) => r.length >= 2 && r[0].toLowerCase().includes('id pemantauan'))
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

  const rawMonId = getIdField('id pemantauan');
  const monitoringId =
    rawMonId && !rawMonId.toLowerCase().includes('kosongkan') ? rawMonId.trim() : '';
  const schoolField = stripParenCode(getIdField('sekolah'));
  const teacherField = stripParenCode(getIdField('guru'));
  const monitoringDate =
    normalizeDateInput(getIdField('tanggal')) || new Date().toISOString().slice(0, 10);
  const subjectClassRaw = getIdField('mata pelajaran');
  const [subjectObserved = '', className = ''] = subjectClassRaw.split('/').map((s) => s.trim());
  const topic = getIdField('topik');

  const parsedAspects: ParsedMonitoringDocx['parsedAspects'] = [];
  for (let i = 1; i < aspectTable.length; i++) {
    const row = aspectTable[i];
    const numMatch = (row[0] || '').match(/\d+/);
    if (!numMatch) continue;
    const aspectNumber = Number(numMatch[0]);
    if (aspectNumber < 1 || aspectNumber > 7) continue;

    const emp = parseEmpiricalCell(row[4] || '');
    parsedAspects.push({
      aspectNumber,
      criticalNotes: (row[2] || '').trim().slice(0, 4000),
      improvementPlan: (row[3] || '').trim().slice(0, 4000),
      hasEvidence: emp.hasEvidence,
      evidenceNotes: emp.notes.slice(0, 1000),
    });
  }

  if (parsedAspects.length === 0) {
    throw new Error('Tidak ada baris aspek 1–7 yang terbaca dari tabel Word.');
  }

  const singleCellTables = tables
    .filter((t) => t !== aspectTable && t !== idTable && t.length === 1 && t[0].length === 1)
    .map((t) => t[0][0].trim());

  let conclusion = singleCellTables[0] || '';
  let priorityIssues = singleCellTables[1] || '';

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

  return {
    monitoringId,
    schoolField,
    teacherField,
    monitoringDate,
    subjectObserved,
    className,
    topic,
    conclusion: conclusion.slice(0, 4000),
    priorityIssues: priorityIssues.slice(0, 4000),
    parsedAspects,
  };
}

// ---------- 2. COACHING & REFLECTION DOCX EXPORT & PARSE ----------

export interface CoachingDocxPayload {
  id?: string;
  schoolDisplay: string;
  teacherDisplay: string;
  sessionDate: string;
  subjectName: string;
  topic: string;
  supervisorName: string;
  task1Rows: CoachingTask1Row[];
  coachingOpening: string;
  coachingEvidenceProbe: string;
  coachingGapProbe: string;
  coachingAlternatives: string;
  planPriority: string;
  planAgreedSteps: string;
  planSupportNeeded: string;
  planSuccessIndicators: string;
  planEvidenceToCollect: string;
  planNextMonitoringDate: string;
  products: CoachingProductItem[];
  individualReflection: string;
}

export async function downloadCoachingDocx(
  payload: CoachingDocxPayload | CoachingReflection,
  isTemplate = false
): Promise<void> {
  const data: CoachingDocxPayload =
    'task1_rows' in payload
      ? {
          id: payload.id,
          schoolDisplay: payload.school_npsn
            ? `${payload.school_name} (${payload.school_npsn})`
            : payload.school_name,
          teacherDisplay: payload.teacher_nip
            ? `${payload.teacher_name} (${payload.teacher_nip})`
            : payload.teacher_name,
          sessionDate: payload.session_date,
          subjectName: payload.subject_name,
          topic: payload.topic,
          supervisorName: payload.supervisor_name,
          task1Rows: payload.task1_rows,
          coachingOpening: payload.coaching_opening,
          coachingEvidenceProbe: payload.coaching_evidence_probe,
          coachingGapProbe: payload.coaching_gap_probe,
          coachingAlternatives: payload.coaching_alternatives,
          planPriority: payload.plan_priority,
          planAgreedSteps: payload.plan_agreed_steps,
          planSupportNeeded: payload.plan_support_needed,
          planSuccessIndicators: payload.plan_success_indicators,
          planEvidenceToCollect: payload.plan_evidence_to_collect,
          planNextMonitoringDate: payload.plan_next_monitoring_date,
          products: payload.products,
          individualReflection: payload.individual_reflection,
        }
      : payload;

  const identityTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      ['ID Pembinaan', data.id || '(Kosongkan jika baru)'],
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
          makeBoxTable(data.individualReflection),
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

  const blob = await Packer.toBlob(doc);
  const filename = data.id
    ? `${isTemplate ? 'format-impor-' : ''}pembinaan-refleksi-akar-${data.id.slice(0, 8)}.docx`
    : 'format-impor-pembinaan-refleksi-akar.docx';
  triggerBlobDownload(blob, filename);
}

export interface ParsedCoachingDocx {
  coachingId: string;
  schoolField: { label: string; code: string };
  teacherField: { label: string; code: string };
  sessionDate: string;
  subjectName: string;
  topic: string;
  task1Rows: CoachingTask1Row[];
  coachingOpening: string;
  coachingEvidenceProbe: string;
  coachingGapProbe: string;
  coachingAlternatives: string;
  planPriority: string;
  planAgreedSteps: string;
  planSupportNeeded: string;
  planSuccessIndicators: string;
  planEvidenceToCollect: string;
  planNextMonitoringDate: string;
  products: CoachingProductItem[];
  individualReflection: string;
}

export async function parseCoachingDocxFile(file: File): Promise<ParsedCoachingDocx> {
  const docXml = await readDocxXml(file);
  const tables = extractTablesFromDocumentXml(docXml);

  const task1Table = tables.find(
    (tbl) =>
      tbl.length >= 2 &&
      tbl[0].length >= 4 &&
      tbl[0][0].toLowerCase().includes('aspek') &&
      tbl[0][1].toLowerCase().includes('ditemukan')
  );

  if (!task1Table) {
    throw new Error(
      'Tabel Tugas 1 (Aspek yang diamati) tidak ditemukan dalam berkas Word. Gunakan Format Impor Word resmi dari menu Pembinaan & Refleksi.'
    );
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
  const coachingId = rawId && !rawId.toLowerCase().includes('kosongkan') ? rawId.trim() : '';
  const schoolField = stripParenCode(getIdField('sekolah'));
  const teacherField = stripParenCode(getIdField('guru'));
  const sessionDate =
    normalizeDateInput(getIdField('tanggal')) || new Date().toISOString().slice(0, 10);
  const subjectName = getIdField('mata pelajaran').slice(0, 140);
  const topic = getIdField('topik').slice(0, 250);

  const task1Rows: CoachingTask1Row[] = COACHING_TASK1_ASPECTS.map((def, idx) => {
    const matched =
      task1Table
        .slice(1)
        .find((row) => (row[0] || '').toLowerCase().includes(def.label.toLowerCase().slice(0, 14))) ||
      task1Table[idx + 1];
    return {
      aspect_key: def.key,
      aspect_label: def.label,
      found_condition: (matched?.[1] || '').trim().slice(0, 2000),
      expected_condition: (matched?.[2] || '').trim().slice(0, 2000),
      gap: (matched?.[3] || '').trim().slice(0, 2000),
    };
  });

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
    return (found?.[1] || '').trim().slice(0, 3000);
  };

  const task3Table = tables.find(
    (tbl) =>
      tbl !== task1Table &&
      tbl !== idTable &&
      tbl !== task2Table &&
      tbl.length >= 2 &&
      tbl[0].length >= 2 &&
      tbl.some((r) => r[0].toLowerCase().includes('prioritas perbaikan'))
  );
  const getT3 = (needle: string, maxLen = 2000): string => {
    if (!task3Table) return '';
    const found = task3Table.find((r) => (r[0] || '').toLowerCase().includes(needle));
    return (found?.[1] || '').trim().slice(0, maxLen);
  };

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

  const products: CoachingProductItem[] = COACHING_PRODUCTS_LIST.map((def, idx) => {
    const matched =
      productsTable
        ?.slice(1)
        .find((row) =>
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
      notes: (matched?.[2] || '').trim().slice(0, 1000),
    };
  });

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

  return {
    coachingId,
    schoolField,
    teacherField,
    sessionDate,
    subjectName,
    topic,
    task1Rows,
    coachingOpening: getT2('pembuka'),
    coachingEvidenceProbe: getT2('menggali bukti'),
    coachingGapProbe: getT2('menemukan kesenjangan'),
    coachingAlternatives: getT2('alternatif perbaikan'),
    planPriority: getT3('prioritas perbaikan', 2000),
    planAgreedSteps: getT3('langkah yang disepakati', 3000),
    planSupportNeeded: getT3('dukungan yang diperlukan', 2000),
    planSuccessIndicators: getT3('indikator keberhasilan', 2000),
    planEvidenceToCollect: getT3('bukti perubahan', 2000),
    planNextMonitoringDate: getT3('waktu pemantauan', 100),
    products,
    individualReflection: (boxTable?.[0]?.[0] || '').trim().slice(0, 5000),
  };
}

// ---------- 3. COMPUTATIONAL THINKING DOCX EXPORT & PARSE ----------

export interface ComputationalDocxPayload {
  id?: string;
  schoolDisplay: string;
  teacherDisplay: string;
  sessionDate: string;
  subjectName: string;
  className: string;
  supervisorName: string;
  supervisionCase: string;
  ctDecomposition: string;
  ctPatternRecognition: string;
  ctAbstraction: string;
  ctAlgorithmicThinking: string;
  reflection: string;
}

export async function downloadComputationalDocx(
  payload: ComputationalDocxPayload | ComputationalAnalysis,
  isTemplate = false
): Promise<void> {
  const data: ComputationalDocxPayload =
    'supervision_case' in payload
      ? {
          id: payload.id,
          schoolDisplay: payload.school_npsn
            ? `${payload.school_name} (${payload.school_npsn})`
            : payload.school_name,
          teacherDisplay: payload.teacher_nip
            ? `${payload.teacher_name} (${payload.teacher_nip})`
            : payload.teacher_name,
          sessionDate: payload.session_date,
          subjectName: payload.subject_name,
          className: payload.class_name,
          supervisorName: payload.supervisor_name,
          supervisionCase: payload.supervision_case,
          ctDecomposition: payload.ct_decomposition,
          ctPatternRecognition: payload.ct_pattern_recognition,
          ctAbstraction: payload.ct_abstraction,
          ctAlgorithmicThinking: payload.ct_algorithmic_thinking,
          reflection: payload.reflection,
        }
      : payload;

  const identityTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      ['ID Analisis', data.id || '(Kosongkan jika baru)'],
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

  const blob = await Packer.toBlob(doc);
  const filename = data.id
    ? `${isTemplate ? 'format-impor-' : ''}analisis-komputasional-akar-${data.id.slice(0, 8)}.docx`
    : 'format-impor-analisis-komputasional-akar.docx';
  triggerBlobDownload(blob, filename);
}

export interface ParsedComputationalDocx {
  analysisId: string;
  schoolField: { label: string; code: string };
  teacherField: { label: string; code: string };
  sessionDate: string;
  subjectName: string;
  className: string;
  supervisionCase: string;
  ctDecomposition: string;
  ctPatternRecognition: string;
  ctAbstraction: string;
  ctAlgorithmicThinking: string;
  reflection: string;
}

export async function parseComputationalDocxFile(
  file: File
): Promise<ParsedComputationalDocx> {
  const docXml = await readDocxXml(file);
  const tables = extractTablesFromDocumentXml(docXml);

  const ctTable = tables.find(
    (tbl) =>
      tbl.length >= 2 &&
      tbl[0].length >= 2 &&
      (tbl[0][0].toLowerCase().includes('tahapan') ||
        tbl.some((r) => r[0].toLowerCase().includes('decomposition')))
  );

  if (!ctTable) {
    throw new Error(
      'Tabel Tahapan Berpikir Komputasional (Decomposition, Pattern recognition, Abstraction, Algorithmic thinking) tidak ditemukan. Gunakan Format Impor Word resmi.'
    );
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
  const analysisId = rawId && !rawId.toLowerCase().includes('kosongkan') ? rawId.trim() : '';
  const schoolField = stripParenCode(getIdField('sekolah'));
  const teacherField = stripParenCode(getIdField('guru'));
  const sessionDate =
    normalizeDateInput(getIdField('tanggal')) || new Date().toISOString().slice(0, 10);
  const subjectName = getIdField('mata pelajaran').slice(0, 140);
  const className = getIdField('kelas').slice(0, 60);

  const singleBoxes = tables
    .filter((tbl) => tbl !== ctTable && tbl !== idTable && tbl.length === 1 && tbl[0].length === 1)
    .map((tbl) => (tbl[0][0] || '').trim().slice(0, 5000));

  const getCtDesc = (needle: string): string => {
    const found = ctTable.find((r) => (r[0] || '').toLowerCase().includes(needle));
    return (found?.[1] || '').trim().slice(0, 4000);
  };

  return {
    analysisId,
    schoolField,
    teacherField,
    sessionDate,
    subjectName,
    className,
    supervisionCase: singleBoxes[0] || '',
    ctDecomposition: getCtDesc('decomposition'),
    ctPatternRecognition: getCtDesc('pattern'),
    ctAbstraction: getCtDesc('abstraction'),
    ctAlgorithmicThinking: getCtDesc('algorithmic'),
    reflection: singleBoxes[1] || '',
  };
}
