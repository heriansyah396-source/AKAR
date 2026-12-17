import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  GitFork,
  Layers,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Sprout,
  Trash2,
} from 'lucide-react';
import {
  deleteEssentialMapping,
  getEssentialMapping,
  listEssentialMappings,
  listSchools,
  listTeachers,
  saveEssentialMapping,
} from '../services/firestoreService';
import { downloadEssentialMappingDocx } from '../utils/wordDocx';
import {
  ESSENTIAL_CONCEPT_CATEGORIES,
  type EssentialMaterialMapping,
  type EssentialMindmapBranch,
  type School,
  type Teacher,
  type User,
} from '../types';
import { EssentialMappingImportModal } from './EssentialMappingImportModal';

interface EssentialMappingViewProps {
  user: User;
}

type ViewMode =
  | { kind: 'list' }
  | { kind: 'create' }
  | { kind: 'edit'; id: string }
  | { kind: 'detail'; id: string };

const BRANCH_PALETTE = [
  { border: 'border-emerald-300', bg: 'bg-emerald-50/70', badge: 'bg-[#15803D] text-white' },
  { border: 'border-sky-300', bg: 'bg-sky-50/70', badge: 'bg-[#0F2942] text-white' },
  { border: 'border-amber-300', bg: 'bg-amber-50/70', badge: 'bg-amber-700 text-white' },
  { border: 'border-indigo-300', bg: 'bg-indigo-50/70', badge: 'bg-indigo-700 text-white' },
  { border: 'border-rose-300', bg: 'bg-rose-50/70', badge: 'bg-rose-700 text-white' },
  { border: 'border-teal-300', bg: 'bg-teal-50/70', badge: 'bg-teal-700 text-white' },
];

const MindmapPreview: React.FC<{
  center: string;
  branches: EssentialMindmapBranch[];
}> = ({ center, branches }) => {
  const activeBranches = branches.filter((b) => b.topic.trim() || b.subtopics.trim());
  const displayCenter = center.trim() || 'Konsep Utama Materi Esensial';

  return (
    <div className="border border-slate-200 rounded-xl p-5 bg-slate-50/60 space-y-5 print-break-inside-avoid">
      <div className="flex flex-col items-center">
        <div className="px-5 py-3 rounded-xl bg-[#0F2942] text-white text-center max-w-md shadow-xs">
          <div className="text-[10px] uppercase tracking-wider text-emerald-300 font-semibold">
            Konsep Utama (Pusat Mindmap)
          </div>
          <div className="text-sm sm:text-base font-bold mt-0.5 leading-snug">{displayCenter}</div>
        </div>
        {activeBranches.length > 0 && (
          <div className="w-0.5 h-5 bg-slate-300" aria-hidden="true" />
        )}
      </div>

      {activeBranches.length === 0 ? (
        <div className="text-center text-xs text-slate-500 py-3">
          Isi pusat mindmap dan cabang-cabang materi untuk melihat visualisasi peta konsep.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {activeBranches.map((branch, idx) => {
            const palette = BRANCH_PALETTE[idx % BRANCH_PALETTE.length];
            const subItems = branch.subtopics
              .split(/\n|,|;/)
              .map((s) => s.trim())
              .filter(Boolean);

            return (
              <div
                key={idx}
                className={`rounded-xl border ${palette.border} ${palette.bg} p-3.5 space-y-2.5`}
              >
                <div className="flex items-start gap-2">
                  <span
                    className={`w-5 h-5 rounded-md text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 ${palette.badge}`}
                  >
                    {idx + 1}
                  </span>
                  <div className="text-sm font-bold text-slate-900 leading-snug">
                    {branch.topic.trim() || `Cabang ${idx + 1}`}
                  </div>
                </div>
                {subItems.length > 0 && (
                  <ul className="space-y-1 pl-7">
                    {subItems.map((sub, sIdx) => (
                      <li
                        key={sIdx}
                        className="text-xs text-slate-700 leading-relaxed list-disc marker:text-slate-400"
                      >
                        {sub}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const EssentialMappingView: React.FC<EssentialMappingViewProps> = ({ user }) => {
  const [mode, setMode] = useState<ViewMode>({ kind: 'list' });
  const [items, setItems] = useState<EssentialMaterialMapping[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);

  const [schoolFilter, setSchoolFilter] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [error, setError] = useState('');
  const [detailItem, setDetailItem] = useState<EssentialMaterialMapping | null>(null);

  // Form state
  const [schoolId, setSchoolId] = useState(
    user.role === 'kepala_sekolah' && user.school_id ? user.school_id : ''
  );
  const [teacherId, setTeacherId] = useState('');
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [subjectName, setSubjectName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');

  const [cpText, setCpText] = useState('');
  const [cpCompetencies, setCpCompetencies] = useState('');
  const [cpScope, setCpScope] = useState('');

  const [tp1, setTp1] = useState('');
  const [tp2, setTp2] = useState('');
  const [tp3, setTp3] = useState('');
  const [selectedTpKey, setSelectedTpKey] = useState('TP 1');
  const [selectedTpText, setSelectedTpText] = useState('');

  const [mainUrgency, setMainUrgency] = useState('');
  const [mainContinuity, setMainContinuity] = useState('');
  const [mainRelevance, setMainRelevance] = useState('');
  const [mainConclusion, setMainConclusion] = useState('');

  const [mindmapCenter, setMindmapCenter] = useState('');
  const [mindmapBranches, setMindmapBranches] = useState<EssentialMindmapBranch[]>([
    { topic: '', subtopics: '' },
    { topic: '', subtopics: '' },
    { topic: '', subtopics: '' },
  ]);

  const [conceptFactual, setConceptFactual] = useState('');
  const [conceptConceptual, setConceptConceptual] = useState('');
  const [conceptProcedural, setConceptProcedural] = useState('');
  const [conceptMetacognitive, setConceptMetacognitive] = useState('');

  const [guideConfirmed, setGuideConfirmed] = useState(false);
  const [guideNotes, setGuideNotes] = useState('');

  const canCreateOrEdit = user.role === 'pengawas' || user.role === 'kepala_sekolah';

  useEffect(() => {
    Promise.all([listSchools(user), listTeachers(user)])
      .then(([sRes, tRes]) => {
        setSchools(sRes);
        setTeachers(tRes);
      })
      .catch(() => {});
  }, [user]);

  async function loadList(search = query, sch = schoolFilter) {
    setLoading(true);
    setError('');
    try {
      const res = await listEssentialMappings(user, search);
      setItems(sch ? res.filter((item) => item.school_id === sch) : res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat data pemetaan materi esensial.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (mode.kind !== 'list') return;
    const timer = setTimeout(() => {
      void loadList(query, schoolFilter);
    }, 180);
    return () => clearTimeout(timer);
  }, [query, schoolFilter, mode.kind, user]);

  function resetForm() {
    setSchoolId(user.role === 'kepala_sekolah' && user.school_id ? String(user.school_id) : '');
    setTeacherId('');
    setSessionDate(new Date().toISOString().slice(0, 10));
    setSubjectName('');
    setGradeLevel('');
    setCpText('');
    setCpCompetencies('');
    setCpScope('');
    setTp1('');
    setTp2('');
    setTp3('');
    setSelectedTpKey('TP 1');
    setSelectedTpText('');
    setMainUrgency('');
    setMainContinuity('');
    setMainRelevance('');
    setMainConclusion('');
    setMindmapCenter('');
    setMindmapBranches([
      { topic: '', subtopics: '' },
      { topic: '', subtopics: '' },
      { topic: '', subtopics: '' },
    ]);
    setConceptFactual('');
    setConceptConceptual('');
    setConceptProcedural('');
    setConceptMetacognitive('');
    setGuideConfirmed(false);
    setGuideNotes('');
    setError('');
  }

  function populateFormFromItem(item: EssentialMaterialMapping) {
    setSchoolId(String(item.school_id));
    setTeacherId(String(item.teacher_id));
    setSessionDate(item.session_date);
    setSubjectName(item.subject_name);
    setGradeLevel(item.grade_level);
    setCpText(item.cp_text);
    setCpCompetencies(item.cp_competencies);
    setCpScope(item.cp_scope);
    setTp1(item.tp_1);
    setTp2(item.tp_2);
    setTp3(item.tp_3);
    setSelectedTpKey(item.selected_tp_key || 'TP 1');
    setSelectedTpText(item.selected_tp_text);
    setMainUrgency(item.main_concept_urgency);
    setMainContinuity(item.main_concept_continuity);
    setMainRelevance(item.main_concept_relevance);
    setMainConclusion(item.main_concept_conclusion);
    setMindmapCenter(item.mindmap_center);
    setMindmapBranches(
      item.mindmap_branches.length > 0
        ? item.mindmap_branches.map((b) => ({ ...b }))
        : [{ topic: '', subtopics: '' }]
    );
    setConceptFactual(item.concept_factual);
    setConceptConceptual(item.concept_conceptual);
    setConceptProcedural(item.concept_procedural);
    setConceptMetacognitive(item.concept_metacognitive);
    setGuideConfirmed(Boolean(item.guide_confirmed));
    setGuideNotes(item.guide_notes);
    setError('');
  }

  function openCreate() {
    resetForm();
    setMode({ kind: 'create' });
  }

  async function openEdit(id: string) {
    setError('');
    try {
      const item = await getEssentialMapping(id);
      populateFormFromItem(item);
      setMode({ kind: 'edit', id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuka pemetaan materi esensial.');
    }
  }

  async function openDetail(id: string) {
    setError('');
    try {
      const item = await getEssentialMapping(id);
      setDetailItem(item);
      setMode({ kind: 'detail', id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail pemetaan.');
    }
  }

  async function handleDelete(item: EssentialMaterialMapping) {
    setError('');
    try {
      await deleteEssentialMapping(item.id);
      await loadList(query, schoolFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pemetaan.');
    }
  }

  async function handleDownloadWord(id: string) {
    setDownloadingId(id);
    setError('');
    try {
      const item = await getEssentialMapping(id);
      await downloadEssentialMappingDocx(item);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh dokumen Word.');
    } finally {
      setDownloadingId(null);
    }
  }

  function handleSchoolChange(nextSchool: string) {
    setSchoolId(nextSchool);
    const currentT = teachers.find((t) => String(t.id) === teacherId);
    if (currentT && String(currentT.school_id) !== nextSchool) {
      setTeacherId('');
    }
  }

  function handleTeacherChange(nextTeacher: string) {
    setTeacherId(nextTeacher);
    const found = teachers.find((t) => String(t.id) === nextTeacher);
    if (found) {
      if (!subjectName) setSubjectName(found.subject);
      if (!gradeLevel && found.grade_level) setGradeLevel(found.grade_level);
    }
  }

  function handleSelectTpPreset(key: 'TP 1' | 'TP 2' | 'TP 3') {
    setSelectedTpKey(key);
    if (key === 'TP 1' && tp1.trim()) setSelectedTpText(tp1.trim());
    if (key === 'TP 2' && tp2.trim()) setSelectedTpText(tp2.trim());
    if (key === 'TP 3' && tp3.trim()) setSelectedTpText(tp3.trim());
  }

  function addBranch() {
    if (mindmapBranches.length >= 8) return;
    setMindmapBranches((prev) => [...prev, { topic: '', subtopics: '' }]);
  }

  function removeBranch(index: number) {
    if (mindmapBranches.length <= 1) return;
    setMindmapBranches((prev) => prev.filter((_, idx) => idx !== index));
  }

  function updateBranch(index: number, field: 'topic' | 'subtopics', value: string) {
    setMindmapBranches((prev) =>
      prev.map((b, idx) => (idx === index ? { ...b, [field]: value } : b))
    );
  }

  function getConceptValue(
    key: 'concept_factual' | 'concept_conceptual' | 'concept_procedural' | 'concept_metacognitive'
  ): string {
    switch (key) {
      case 'concept_factual':
        return conceptFactual;
      case 'concept_conceptual':
        return conceptConceptual;
      case 'concept_procedural':
        return conceptProcedural;
      case 'concept_metacognitive':
        return conceptMetacognitive;
    }
  }

  function setConceptValue(
    key: 'concept_factual' | 'concept_conceptual' | 'concept_procedural' | 'concept_metacognitive',
    val: string
  ) {
    switch (key) {
      case 'concept_factual':
        setConceptFactual(val);
        break;
      case 'concept_conceptual':
        setConceptConceptual(val);
        break;
      case 'concept_procedural':
        setConceptProcedural(val);
        break;
      case 'concept_metacognitive':
        setConceptMetacognitive(val);
        break;
    }
  }

  async function submitMapping(afterSave: 'detail' | 'pdf' | 'word' = 'detail') {
    setError('');
    if (!schoolId || !teacherId || !sessionDate) {
      setError('Sekolah, guru binaan, dan tanggal sesi wajib diisi.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSaving(true);
    try {
      const saved = await saveEssentialMapping(user, {
        id: mode.kind === 'edit' ? mode.id : null,
        school_id: schoolId,
        teacher_id: teacherId,
        session_date: sessionDate,
        subject_name: subjectName.trim(),
        grade_level: gradeLevel.trim(),
        cp_text: cpText.trim(),
        cp_competencies: cpCompetencies.trim(),
        cp_scope: cpScope.trim(),
        tp_1: tp1.trim(),
        tp_2: tp2.trim(),
        tp_3: tp3.trim(),
        selected_tp_key: selectedTpKey.trim() || 'TP 1',
        selected_tp_text: selectedTpText.trim(),
        main_concept_urgency: mainUrgency.trim(),
        main_concept_continuity: mainContinuity.trim(),
        main_concept_relevance: mainRelevance.trim(),
        main_concept_conclusion: mainConclusion.trim(),
        mindmap_center: mindmapCenter.trim() || mainConclusion.trim(),
        mindmap_branches: mindmapBranches,
        concept_factual: conceptFactual.trim(),
        concept_conceptual: conceptConceptual.trim(),
        concept_procedural: conceptProcedural.trim(),
        concept_metacognitive: conceptMetacognitive.trim(),
        guide_confirmed: guideConfirmed,
        guide_notes: guideNotes.trim(),
      });

      if (afterSave === 'word') {
        await downloadEssentialMappingDocx(saved);
      }

      setDetailItem(saved);
      setMode({ kind: 'detail', id: saved.id });

      if (afterSave === 'pdf') {
        setTimeout(() => window.print(), 250);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan pemetaan materi esensial.'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    void submitMapping('detail');
  }

  const filteredTeachers = teachers.filter((t) =>
    schoolId ? String(t.school_id) === schoolId : true
  );

  // ---------- DETAIL / PRINT VIEW ----------
  if (mode.kind === 'detail' && detailItem) {
    const conceptValues: Record<string, string> = {
      concept_factual: detailItem.concept_factual,
      concept_conceptual: detailItem.concept_conceptual,
      concept_procedural: detailItem.concept_procedural,
      concept_metacognitive: detailItem.concept_metacognitive,
    };

    return (
      <div className="space-y-6">
        <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMode({ kind: 'list' })}
              className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
              aria-label="Kembali ke daftar"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Laporan Pemetaan Materi Esensial
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {detailItem.school_name} · {detailItem.teacher_name} · {detailItem.session_date}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-[#0F2942]" />
              <span>Format &amp; Impor Word</span>
            </button>
            <button
              type="button"
              disabled={downloadingId === detailItem.id}
              onClick={() => handleDownloadWord(detailItem.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[#15803D]" />
              <span>
                {downloadingId === detailItem.id ? 'Menyiapkan...' : 'Unduh Word (.docx)'}
              </span>
            </button>
            {canCreateOrEdit && (
              <button
                type="button"
                onClick={() => openEdit(detailItem.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 cursor-pointer whitespace-nowrap"
              >
                <Pencil className="w-4 h-4" />
                <span>Edit</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2942] hover:bg-[#163859] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / Simpan PDF</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="no-print p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 print:border-0 print:p-0 space-y-8">
          <header className="border-b-2 border-[#0F2942] pb-5 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-lg bg-[#0F2942] flex items-center justify-center shrink-0">
                <Sprout className="w-6 h-6 text-emerald-400" />
              </div>
              <div>
                <div className="text-xs font-semibold tracking-wide text-[#15803D]">
                  SUPERVISI AKADEMIK AKAR — PEMBINAAN KURIKULUM &amp; CP
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#0F2942] mt-0.5">
                  Pemetaan Materi Esensial Berdasarkan Capaian Pembelajaran (CP)
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Memetakan materi esensial secara sistematis sesuai tahapan perkembangan kognitif
                  murid.
                </p>
              </div>
            </div>
            <div className="text-right text-xs font-mono tabular-nums text-slate-600 shrink-0">
              <div>ID {detailItem.id.slice(0, 8).toUpperCase()}</div>
              <div className="mt-0.5">{detailItem.session_date}</div>
            </div>
          </header>

          {/* Identity */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm border-b border-slate-200 pb-6">
            <dl className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <dt className="text-slate-500">Sekolah</dt>
                <dd className="col-span-2 font-semibold text-slate-900">
                  {detailItem.school_name}
                  {detailItem.school_npsn ? ` (${detailItem.school_npsn})` : ''}
                </dd>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <dt className="text-slate-500">Kepala Sekolah</dt>
                <dd className="col-span-2 text-slate-800">{detailItem.principal_name || '—'}</dd>
              </div>
            </dl>
            <dl className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <dt className="text-slate-500">Guru Binaan</dt>
                <dd className="col-span-2 font-semibold text-slate-900">
                  {detailItem.teacher_name}
                  {detailItem.teacher_nip ? ` · NIP ${detailItem.teacher_nip}` : ''}
                </dd>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <dt className="text-slate-500">Mapel / Jenjang</dt>
                <dd className="col-span-2 text-slate-800">
                  {detailItem.subject_name || '—'}
                  {detailItem.grade_level ? ` · ${detailItem.grade_level}` : ''}
                </dd>
              </div>
            </dl>
          </section>

          {/* 1. Analisis CP */}
          <section className="space-y-3 print-break-inside-avoid">
            <h2 className="text-base font-bold text-[#0F2942]">
              1. Analisis Capaian Pembelajaran (CP)
            </h2>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#0F2942]">
                    <th className="py-3 px-4 w-1/3">CP</th>
                    <th className="py-3 px-4 w-1/3">Kompetensi</th>
                    <th className="py-3 px-4 w-1/3">Lingkup Materi</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="align-top">
                    <td className="py-3.5 px-4 text-slate-800 whitespace-pre-line leading-relaxed border-r border-slate-200">
                      {detailItem.cp_text || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-800 whitespace-pre-line leading-relaxed border-r border-slate-200">
                      {detailItem.cp_competencies || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-800 whitespace-pre-line leading-relaxed">
                      {detailItem.cp_scope || '—'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 2 & 3. Menentukan TP & TP Terpilih */}
          <section className="space-y-3 print-break-inside-avoid">
            <h2 className="text-base font-bold text-[#0F2942]">
              2. Menentukan Tujuan Pembelajaran (TP) &amp; 3. TP Terpilih untuk Dianalisis
            </h2>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3.5">
                <div className="font-semibold text-[#0F2942]">a. TP 1</div>
                <div className="sm:col-span-3 text-slate-800 whitespace-pre-line">
                  {detailItem.tp_1 || '—'}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3.5">
                <div className="font-semibold text-[#0F2942]">b. TP 2</div>
                <div className="sm:col-span-3 text-slate-800 whitespace-pre-line">
                  {detailItem.tp_2 || '—'}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3.5">
                <div className="font-semibold text-[#0F2942]">c. TP 3</div>
                <div className="sm:col-span-3 text-slate-800 whitespace-pre-line">
                  {detailItem.tp_3 || '—'}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3.5 bg-emerald-50/70">
                <div className="font-bold text-[#15803D]">
                  3. TP Dianalisis ({detailItem.selected_tp_key || 'TP 1'})
                </div>
                <div className="sm:col-span-3 font-medium text-slate-900 whitespace-pre-line">
                  {detailItem.selected_tp_text || '—'}
                </div>
              </div>
            </div>
          </section>

          {/* 4. Identifikasi Materi Utama */}
          <section className="space-y-3 print-break-inside-avoid">
            <h2 className="text-base font-bold text-[#0F2942]">
              4. Identifikasi Materi Utama (Konsep Utama)
            </h2>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#0F2942]">
                    <th className="py-3 px-4 w-1/4">Urgensi (Mengapa penting?)</th>
                    <th className="py-3 px-4 w-1/4">Kontinuitas (Kaitannya dengan materi lain)</th>
                    <th className="py-3 px-4 w-1/4">Relevansi (Kaitannya dengan dunia nyata)</th>
                    <th className="py-3 px-4 w-1/4">Kesimpulan Materi Utama</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="align-top">
                    <td className="py-3.5 px-4 text-slate-800 whitespace-pre-line leading-relaxed border-r border-slate-200">
                      {detailItem.main_concept_urgency || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-800 whitespace-pre-line leading-relaxed border-r border-slate-200">
                      {detailItem.main_concept_continuity || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-800 whitespace-pre-line leading-relaxed border-r border-slate-200">
                      {detailItem.main_concept_relevance || '—'}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#0F2942] bg-slate-50/40 whitespace-pre-line leading-relaxed">
                      {detailItem.main_concept_conclusion || '—'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 5. Mindmap */}
          <section className="space-y-3 print-break-inside-avoid">
            <h2 className="text-base font-bold text-[#0F2942]">
              5. Pemetaan Materi Esensial dalam Bentuk Mindmap
            </h2>
            <MindmapPreview
              center={detailItem.mindmap_center}
              branches={detailItem.mindmap_branches}
            />
          </section>

          {/* 6. Pemecahan Submateri Berdasarkan Jenis Konsep */}
          <section className="space-y-3 print-break-inside-avoid">
            <h2 className="text-base font-bold text-[#0F2942]">
              6. Pemecahan Submateri Berdasarkan Jenis Konsep
            </h2>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#0F2942]">
                    {ESSENTIAL_CONCEPT_CATEGORIES.map((cat) => (
                      <th key={cat.key} className="py-3 px-4 w-1/4">
                        {cat.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="align-top">
                    {ESSENTIAL_CONCEPT_CATEGORIES.map((cat, idx) => (
                      <td
                        key={cat.key}
                        className={`py-3.5 px-4 text-slate-800 whitespace-pre-line leading-relaxed ${
                          idx < ESSENTIAL_CONCEPT_CATEGORIES.length - 1
                            ? 'border-r border-slate-200'
                            : ''
                        }`}
                      >
                        {conceptValues[cat.key] || '—'}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 7. Konfirmasi dengan Panduan Mata Pelajaran */}
          <section className="border border-slate-200 rounded-lg p-5 space-y-2.5 print-break-inside-avoid">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0F2942]">
                7. Konfirmasi Hasil Analisis dengan Panduan Mata Pelajaran
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold ${
                  detailItem.guide_confirmed
                    ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {detailItem.guide_confirmed
                    ? 'Sudah Dikonfirmasi dengan Panduan Mapel'
                    : 'Menunggu Konfirmasi Panduan Mapel'}
                </span>
              </span>
            </div>
            <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
              {detailItem.guide_notes || 'Belum ada catatan penyelarasan panduan mata pelajaran.'}
            </p>
          </section>

          {/* Signature Block */}
          <section className="pt-8 border-t border-slate-200 grid grid-cols-2 gap-8 text-sm print-break-inside-avoid">
            <div>
              <div className="text-slate-600">Guru Binaan,</div>
              <div className="h-16" />
              <div className="font-bold text-slate-900 underline underline-offset-4">
                {detailItem.teacher_name}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                NIP. {detailItem.teacher_nip || '—'}
              </div>
            </div>

            <div className="text-right">
              <div className="text-slate-600">
                {detailItem.supervisor_role === 'kepala_sekolah'
                  ? 'Kepala Sekolah'
                  : 'Pengawas Sekolah'}
                ,
              </div>
              <div className="h-16" />
              <div className="font-bold text-slate-900 underline underline-offset-4">
                {detailItem.supervisor_name}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                NIP. {detailItem.supervisor_nip || '—'}
              </div>
            </div>
          </section>

          <footer className="pt-4 border-t border-slate-100 text-center text-[11px] text-slate-400">
            Instrumen AKAR (Aktif, Kontekstual, Aplikatif, dan Reflektif) · Dikembangkan oleh
            Heriansyah, S.Si., S.Pd., M.Pd.
          </footer>
        </article>

        <EssentialMappingImportModal
          open={importOpen}
          user={user}
          mappingId={detailItem.id}
          onClose={() => setImportOpen(false)}
          onImported={(id) => openDetail(id)}
        />
      </div>
    );
  }

  // ---------- CREATE / EDIT FORM VIEW ----------
  if (mode.kind === 'create' || mode.kind === 'edit') {
    const isEditing = mode.kind === 'edit';
    return (
      <form onSubmit={handleSave} className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMode({ kind: 'list' })}
              className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
              aria-label="Kembali"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {isEditing ? 'Edit Pemetaan Materi Esensial' : 'Pemetaan Materi Esensial'}
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Pembinaan kepada guru dalam memetakan materi esensial secara sistematis berdasarkan
                CP sesuai perkembangan kognitif murid.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMode({ kind: 'list' })}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitMapping('word')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-sm font-medium cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[#15803D]" />
              <span>Simpan &amp; Unduh Word</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitMapping('pdf')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F2942] hover:bg-[#163859] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Simpan &amp; Cetak PDF</span>
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan'}</span>
            </button>
          </div>
        </div>

        {/* Instruksi */}
        <div className="rounded-xl border border-slate-200 bg-slate-100/70 px-5 py-4 text-xs text-slate-700 space-y-1 leading-relaxed">
          <div className="font-bold text-[#0F2942] uppercase tracking-wide text-[11px]">
            Instruksi Pemetaan Materi Esensial
          </div>
          <p>
            1. Pilihlah salah satu Capaian Pembelajaran (CP) dari mata pelajaran pada jenjang
            sekolah Bapak/Ibu Pengawas Sekolah.
          </p>
          <p>
            2. Lakukan pemetaan materi esensial dengan mengisi format langkah sistematis di bawah
            ini (rujuk Lampiran 1 pada Bahan Bacaan sebagai contoh).
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {/* Identitas Sasaran */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942]">
              Identitas Sasaran Pembinaan &amp; Mata Pelajaran
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Sekolah <span className="text-red-600">*</span>
              </label>
              <select
                required
                disabled={isEditing || user.role === 'kepala_sekolah'}
                value={schoolId}
                onChange={(e) => handleSchoolChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              >
                <option value="">Pilih Sekolah</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.npsn})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Guru Binaan <span className="text-red-600">*</span>
              </label>
              <select
                required
                disabled={isEditing || !schoolId}
                value={teacherId}
                onChange={(e) => handleTeacherChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              >
                <option value="">
                  {schoolId ? 'Pilih Guru' : 'Pilih sekolah terlebih dahulu'}
                </option>
                {filteredTeachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} — {t.subject}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tanggal Sesi <span className="text-red-600">*</span>
              </label>
              <input
                type="date"
                required
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mata Pelajaran
              </label>
              <input
                type="text"
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="Contoh: IPA / Matematika / Informatika / Bahasa Indonesia"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            <div className="md:col-span-2 lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Jenjang / Fase / Kelas
              </label>
              <input
                type="text"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                placeholder="Contoh: SMP / Fase D / Kelas VIII"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>
          </div>
        </section>

        {/* 1. Analisis Capaian Pembelajaran (CP) */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942]">
              1. Analisis Capaian Pembelajaran (CP)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Tuliskan CP secara utuh, lalu identifikasi kompetensi dan lingkup materinya!
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F2942] mb-1.5">CP</label>
              <textarea
                rows={5}
                value={cpText}
                onChange={(e) => setCpText(e.target.value)}
                placeholder="Salin atau tuliskan teks Capaian Pembelajaran (CP) secara utuh..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F2942] mb-1.5">
                Kompetensi
              </label>
              <textarea
                rows={5}
                value={cpCompetencies}
                onChange={(e) => setCpCompetencies(e.target.value)}
                placeholder="Identifikasi kata kerja operasional / kemampuan kognitif yang dituju pada CP..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F2942] mb-1.5">
                Lingkup Materi
              </label>
              <textarea
                rows={5}
                value={cpScope}
                onChange={(e) => setCpScope(e.target.value)}
                placeholder="Identifikasi topik, konsep, atau konten utama yang tercakup dalam CP..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>
          </div>
        </section>

        {/* 2. Menentukan TP & 3. Pilihan Satu TP */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942]">
              2. Menentukan Tujuan Pembelajaran (TP)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Turunkan CP di atas menjadi tujuan yang memuat kompetensi dan konten.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">a. TP 1</label>
              <textarea
                rows={2}
                value={tp1}
                onChange={(e) => setTp1(e.target.value)}
                placeholder="Rumuskan Tujuan Pembelajaran 1 (memuat kompetensi + konten)..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">b. TP 2</label>
              <textarea
                rows={2}
                value={tp2}
                onChange={(e) => setTp2(e.target.value)}
                placeholder="Rumuskan Tujuan Pembelajaran 2 (memuat kompetensi + konten)..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">c. TP 3</label>
              <textarea
                rows={2}
                value={tp3}
                onChange={(e) => setTp3(e.target.value)}
                placeholder="Rumuskan Tujuan Pembelajaran 3 (memuat kompetensi + konten)..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-[#0F2942]">
                  3. Pilihlah satu TP untuk dianalisis materi dan/atau submaterinya
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Klik salah satu tombol TP di samping untuk menyalin rumusannya secara cepat.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {(['TP 1', 'TP 2', 'TP 3'] as const).map((tpKey) => (
                  <button
                    key={tpKey}
                    type="button"
                    onClick={() => handleSelectTpPreset(tpKey)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      selectedTpKey === tpKey
                        ? 'bg-[#0F2942] text-white border-[#0F2942]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {tpKey}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={2}
              value={selectedTpText}
              onChange={(e) => setSelectedTpText(e.target.value)}
              placeholder="Tuliskan atau pilih satu Tujuan Pembelajaran (TP) yang akan dipetakan materi esensialnya..."
              className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 bg-emerald-50/40 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
            />
          </div>
        </section>

        {/* 4. Identifikasi Materi Utama */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942]">4. Identifikasi Materi Utama</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Tentukan &ldquo;KONSEP UTAMA&rdquo; dari materi tersebut dengan mempertimbangkan
              urgensi, kontinuitas, dan relevansi!
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F2942] mb-1.5">
                Urgensi <span className="font-normal text-slate-500">(Mengapa penting?)</span>
              </label>
              <textarea
                rows={4}
                value={mainUrgency}
                onChange={(e) => setMainUrgency(e.target.value)}
                placeholder="Mengapa materi ini mendesak/mendasar dikuasai murid..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F2942] mb-1.5">
                Kontinuitas{' '}
                <span className="font-normal text-slate-500">(Kaitannya dengan materi lain)</span>
              </label>
              <textarea
                rows={4}
                value={mainContinuity}
                onChange={(e) => setMainContinuity(e.target.value)}
                placeholder="Keterkaitan materi ini sebagai prasyarat/kelanjutan materi lain..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F2942] mb-1.5">
                Relevansi{' '}
                <span className="font-normal text-slate-500">(Kaitannya dengan dunia nyata)</span>
              </label>
              <textarea
                rows={4}
                value={mainRelevance}
                onChange={(e) => setMainRelevance(e.target.value)}
                placeholder="Penerapan kontekstual dalam kehidupan sehari-hari murid..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#15803D] mb-1.5">
                Kesimpulan Materi Utama
              </label>
              <textarea
                rows={4}
                value={mainConclusion}
                onChange={(e) => setMainConclusion(e.target.value)}
                placeholder="Rumuskan KONSEP UTAMA / materi esensial inti..."
                className="w-full px-3 py-2 text-xs border border-emerald-300 bg-emerald-50/40 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
              />
            </div>
          </div>
        </section>

        {/* 5. Petakan materi esensial dalam bentuk mindmap */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#0F2942] flex items-center gap-2">
                <GitFork className="w-4 h-4 text-[#15803D]" />
                <span>5. Petakan Materi Esensial dalam Bentuk Mindmap</span>
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Tentukan pusat mindmap (Konsep Utama) lalu tambahkan cabang dan submateri (pisahkan
                tiap submateri dengan baris baru atau koma).
              </p>
            </div>
            {mindmapBranches.length < 8 && (
              <button
                type="button"
                onClick={addBranch}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0F2942] cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Cabang ({mindmapBranches.length}/8)</span>
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pusat Mindmap (Konsep Utama)
              </label>
              <input
                type="text"
                value={mindmapCenter}
                onChange={(e) => setMindmapCenter(e.target.value)}
                placeholder="Contoh: Sistem Pencernaan Manusia / Konsep Pecahan & Persentase"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>
            {mainConclusion.trim() && mindmapCenter.trim() !== mainConclusion.trim() && (
              <button
                type="button"
                onClick={() => setMindmapCenter(mainConclusion.trim())}
                className="px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-semibold text-[#15803D] hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
              >
                Salin dari Kesimpulan Materi Utama
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {mindmapBranches.map((branch, idx) => (
              <div
                key={idx}
                className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F2942]">Cabang {idx + 1}</span>
                  {mindmapBranches.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeBranch(idx)}
                      className="text-xs text-red-600 hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={branch.topic}
                  onChange={(e) => updateBranch(idx, 'topic', e.target.value)}
                  placeholder={`Nama Cabang ${idx + 1}...`}
                  className="w-full px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
                <textarea
                  rows={3}
                  value={branch.subtopics}
                  onChange={(e) => updateBranch(idx, 'subtopics', e.target.value)}
                  placeholder="Sub-cabang / rincian materi (pisahkan per baris atau koma)..."
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-600">Pratinjau Visual Mindmap:</div>
            <MindmapPreview center={mindmapCenter || mainConclusion} branches={mindmapBranches} />
          </div>
        </section>

        {/* 6. Pemecahan Submateri Berdasarkan Jenis Konsep */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942]">
              6. Pemecahan Submateri Berdasarkan Jenis Konsep
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Kelompokkan semua submateri ke dalam 4 kategori jenis konsep.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {ESSENTIAL_CONCEPT_CATEGORIES.map((cat) => (
              <div key={cat.key} className="space-y-1.5">
                <label className="block text-xs font-bold text-[#0F2942]">{cat.label}</label>
                <p className="text-[11px] text-slate-500 leading-snug min-h-8">{cat.hint}</p>
                <textarea
                  rows={5}
                  value={getConceptValue(cat.key)}
                  onChange={(e) => setConceptValue(cat.key, e.target.value)}
                  placeholder={`Tuliskan submateri kategori ${cat.label}...`}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
              </div>
            ))}
          </div>
        </section>

        {/* 7. Konfirmasi dengan Panduan Mata Pelajaran */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942] flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#15803D]" />
              <span>7. Konfirmasi dengan Panduan Mata Pelajaran</span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Silakan Bapak/Ibu konfirmasi hasil analisis ini dengan Panduan Mata Pelajaran.
            </p>
          </div>

          <label className="inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
            <input
              type="checkbox"
              checked={guideConfirmed}
              onChange={(e) => setGuideConfirmed(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-[#15803D] focus:ring-[#15803D]"
            />
            <span className="text-sm font-medium text-slate-800">
              Hasil pemetaan materi esensial sudah dikonfirmasi dan selaras dengan Panduan Mata
              Pelajaran
            </span>
          </label>

          <textarea
            rows={3}
            value={guideNotes}
            onChange={(e) => setGuideNotes(e.target.value)}
            placeholder="Catat hasil konfirmasi, penyesuaian, atau catatan pembinaan bersama guru setelah memeriksa Panduan Mata Pelajaran..."
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
          />
        </section>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => setMode({ kind: 'list' })}
            className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitMapping('word')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-sm font-medium cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#15803D]" />
            <span>Simpan &amp; Unduh Word (.docx)</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitMapping('pdf')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2942] hover:bg-[#163859] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Simpan &amp; Cetak PDF</span>
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pemetaan'}</span>
          </button>
        </div>
      </form>
    );
  }

  // ---------- LIST VIEW ----------
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pemetaan Materi Esensial</h2>
          <p className="text-sm text-slate-600 mt-1">
            Pembinaan kepada guru dalam memetakan materi esensial secara sistematis berdasarkan
            Capaian Pembelajaran (CP) sesuai tahapan perkembangan kognitif murid.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#0F2942]" />
            <span>Format &amp; Impor Word</span>
          </button>
          {canCreateOrEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Pemetaan Baru</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row gap-3 flex-1">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari sekolah, guru, mapel, atau CP..."
                className="w-full pl-10 pr-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            {user.role === 'pengawas' && (
              <select
                value={schoolFilter}
                onChange={(e) => setSchoolFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              >
                <option value="">Semua Sekolah</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            Total: <span className="font-semibold text-slate-800">{items.length}</span> pemetaan
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border-b border-red-200 text-sm text-red-700">{error}</div>
        )}

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Memuat data pemetaan materi esensial...
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center">
            <Layers className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">
              Belum ada pemetaan materi esensial
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {canCreateOrEdit
                ? 'Mulai pembinaan guru memetakan materi esensial dari CP, TP, konsep utama, mindmap, hingga 4 kategori konsep.'
                : 'Belum ada data pemetaan materi esensial untuk akun Anda.'}
            </p>
            {canCreateOrEdit && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Buat Pemetaan Pertama</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Guru &amp; Sekolah</th>
                  <th className="py-3 px-4">Mapel &amp; Materi Utama</th>
                  <th className="py-3 px-4 text-right">Panduan Mapel</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {item.session_date}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{item.teacher_name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{item.school_name}</div>
                    </td>
                    <td className="py-3.5 px-4 max-w-md">
                      <div className="text-slate-800">
                        {item.subject_name || '—'}
                        {item.grade_level ? ` · ${item.grade_level}` : ''}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {item.main_concept_conclusion ||
                          item.mindmap_center ||
                          item.cp_text ||
                          'Belum ada ringkasan materi utama'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                          item.guide_confirmed
                            ? 'bg-emerald-50 text-[#15803D]'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {item.guide_confirmed ? 'Terkonfirmasi' : 'Belum'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetail(item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Detail / PDF</span>
                        </button>
                        <button
                          type="button"
                          disabled={downloadingId === item.id}
                          onClick={() => handleDownloadWord(item.id)}
                          title="Unduh Word (.docx)"
                          className="p-1.5 rounded-md border border-slate-200 text-[#15803D] hover:bg-emerald-50 disabled:opacity-60 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {canCreateOrEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(item.id)}
                              title="Edit"
                              className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              title="Hapus"
                              className="p-1.5 rounded-md border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <EssentialMappingImportModal
        open={importOpen}
        user={user}
        onClose={() => setImportOpen(false)}
        onImported={(id) => openDetail(id)}
      />
    </div>
  );
};
