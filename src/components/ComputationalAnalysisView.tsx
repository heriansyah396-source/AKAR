import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Cpu,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Sprout,
  Trash2,
} from 'lucide-react';
import {
  apiRequest,
  downloadComputationalDocx,
} from '../api';
import {
  CT_REFLECTION_PROMPT,
  CT_STAGES_LIST,
  type ComputationalAnalysis,
  type MonitoringSummary,
  type School,
  type Teacher,
  type User,
} from '../types';
import { ComputationalImportModal } from './ComputationalImportModal';

interface ComputationalAnalysisViewProps {
  user: User;
}

type ViewMode =
  | { kind: 'list' }
  | { kind: 'create' }
  | { kind: 'edit'; id: number }
  | { kind: 'detail'; id: number };

export const ComputationalAnalysisView: React.FC<ComputationalAnalysisViewProps> = ({ user }) => {
  const [mode, setMode] = useState<ViewMode>({ kind: 'list' });
  const [items, setItems] = useState<ComputationalAnalysis[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [monitorings, setMonitorings] = useState<MonitoringSummary[]>([]);

  const [schoolFilter, setSchoolFilter] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [error, setError] = useState('');
  const [detailItem, setDetailItem] = useState<ComputationalAnalysis | null>(null);

  // Form state
  const [schoolId, setSchoolId] = useState(
    user.role === 'kepala_sekolah' && user.school_id ? String(user.school_id) : ''
  );
  const [teacherId, setTeacherId] = useState('');
  const [monitoringId, setMonitoringId] = useState('');
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [subjectName, setSubjectName] = useState('');
  const [className, setClassName] = useState('');
  const [supervisionCase, setSupervisionCase] = useState('');
  const [ctDecomposition, setCtDecomposition] = useState('');
  const [ctPatternRecognition, setCtPatternRecognition] = useState('');
  const [ctAbstraction, setCtAbstraction] = useState('');
  const [ctAlgorithmicThinking, setCtAlgorithmicThinking] = useState('');
  const [reflection, setReflection] = useState('');

  const canCreateOrEdit = user.role === 'pengawas' || user.role === 'kepala_sekolah';

  useEffect(() => {
    Promise.all([
      apiRequest<{ schools: School[] }>('/schools'),
      apiRequest<{ teachers: Teacher[] }>('/teachers'),
      apiRequest<{ monitoring: MonitoringSummary[] }>('/monitoring'),
    ])
      .then(([sRes, tRes, mRes]) => {
        setSchools(sRes.schools);
        setTeachers(tRes.teachers);
        setMonitorings(mRes.monitoring);
      })
      .catch(() => {});
  }, []);

  async function loadList(search = query, sch = schoolFilter) {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search) params.set('q', search);
      if (sch) params.set('school_id', sch);
      const res = await apiRequest<{ items: ComputationalAnalysis[] }>(
        `/computational?${params.toString()}`
      );
      setItems(res.items);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat data analisis komputasional.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (mode.kind !== 'list') return;
    const timer = setTimeout(() => {
      loadList(query, schoolFilter);
    }, 180);
    return () => clearTimeout(timer);
  }, [query, schoolFilter, mode.kind]);

  function resetForm() {
    setSchoolId(user.role === 'kepala_sekolah' && user.school_id ? String(user.school_id) : '');
    setTeacherId('');
    setMonitoringId('');
    setSessionDate(new Date().toISOString().slice(0, 10));
    setSubjectName('');
    setClassName('');
    setSupervisionCase('');
    setCtDecomposition('');
    setCtPatternRecognition('');
    setCtAbstraction('');
    setCtAlgorithmicThinking('');
    setReflection('');
    setError('');
  }

  function populateFormFromItem(item: ComputationalAnalysis) {
    setSchoolId(String(item.school_id));
    setTeacherId(String(item.teacher_id));
    setMonitoringId(item.monitoring_id ? String(item.monitoring_id) : '');
    setSessionDate(item.session_date);
    setSubjectName(item.subject_name);
    setClassName(item.class_name);
    setSupervisionCase(item.supervision_case);
    setCtDecomposition(item.ct_decomposition);
    setCtPatternRecognition(item.ct_pattern_recognition);
    setCtAbstraction(item.ct_abstraction);
    setCtAlgorithmicThinking(item.ct_algorithmic_thinking);
    setReflection(item.reflection);
    setError('');
  }

  function openCreate() {
    resetForm();
    setMode({ kind: 'create' });
  }

  async function openEdit(id: number) {
    setError('');
    try {
      const res = await apiRequest<{ item: ComputationalAnalysis }>(`/computational/${id}`);
      populateFormFromItem(res.item);
      setMode({ kind: 'edit', id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuka analisis.');
    }
  }

  async function openDetail(id: number) {
    setError('');
    try {
      const res = await apiRequest<{ item: ComputationalAnalysis }>(`/computational/${id}`);
      setDetailItem(res.item);
      setMode({ kind: 'detail', id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail analisis.');
    }
  }

  async function handleDelete(item: ComputationalAnalysis) {
    setError('');
    try {
      await apiRequest(`/computational/${item.id}`, { method: 'DELETE' });
      await loadList(query, schoolFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus analisis.');
    }
  }

  async function handleDownloadWord(id: number) {
    setDownloadingId(id);
    setError('');
    try {
      await downloadComputationalDocx(id);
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
    setMonitoringId('');
  }

  function handleTeacherChange(nextTeacher: string) {
    setTeacherId(nextTeacher);
    const found = teachers.find((t) => String(t.id) === nextTeacher);
    if (found) {
      if (!subjectName) setSubjectName(found.subject);
      if (!className && found.grade_level) setClassName(found.grade_level);
    }
    setMonitoringId('');
  }

  function handleMonitoringRefChange(nextMonId: string) {
    setMonitoringId(nextMonId);
    const mon = monitorings.find((m) => String(m.id) === nextMonId);
    if (mon) {
      if (!subjectName) setSubjectName(mon.subject_observed);
      if (!className && mon.class_name) setClassName(mon.class_name);
      if (!supervisionCase) {
        const parts = [
          mon.topic ? `Topik: ${mon.topic}` : '',
          mon.conclusion ? `Temuan / Kesimpulan: ${mon.conclusion}` : '',
          mon.priority_issues ? `Prioritas Masalah: ${mon.priority_issues}` : '',
        ].filter(Boolean);
        if (parts.length > 0) setSupervisionCase(parts.join('\n'));
      }
    }
  }

  function getStageValue(
    key:
      | 'ct_decomposition'
      | 'ct_pattern_recognition'
      | 'ct_abstraction'
      | 'ct_algorithmic_thinking'
  ): string {
    switch (key) {
      case 'ct_decomposition':
        return ctDecomposition;
      case 'ct_pattern_recognition':
        return ctPatternRecognition;
      case 'ct_abstraction':
        return ctAbstraction;
      case 'ct_algorithmic_thinking':
        return ctAlgorithmicThinking;
    }
  }

  function setStageValue(
    key:
      | 'ct_decomposition'
      | 'ct_pattern_recognition'
      | 'ct_abstraction'
      | 'ct_algorithmic_thinking',
    val: string
  ) {
    switch (key) {
      case 'ct_decomposition':
        setCtDecomposition(val);
        break;
      case 'ct_pattern_recognition':
        setCtPatternRecognition(val);
        break;
      case 'ct_abstraction':
        setCtAbstraction(val);
        break;
      case 'ct_algorithmic_thinking':
        setCtAlgorithmicThinking(val);
        break;
    }
  }

  async function submitAnalysis(afterSave: 'detail' | 'pdf' | 'word' = 'detail') {
    setError('');
    if (!schoolId || !teacherId || !sessionDate) {
      setError('Sekolah, guru di kelas, dan tanggal sesi wajib diisi.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        school_id: Number(schoolId),
        teacher_id: Number(teacherId),
        monitoring_id: monitoringId ? Number(monitoringId) : null,
        session_date: sessionDate,
        subject_name: subjectName.trim(),
        class_name: className.trim(),
        supervision_case: supervisionCase.trim(),
        ct_decomposition: ctDecomposition.trim(),
        ct_pattern_recognition: ctPatternRecognition.trim(),
        ct_abstraction: ctAbstraction.trim(),
        ct_algorithmic_thinking: ctAlgorithmicThinking.trim(),
        reflection: reflection.trim(),
      };

      let saved: ComputationalAnalysis;
      if (mode.kind === 'edit') {
        const res = await apiRequest<{ item: ComputationalAnalysis }>(
          `/computational/${mode.id}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload),
          }
        );
        saved = res.item;
      } else {
        const res = await apiRequest<{ item: ComputationalAnalysis }>('/computational', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        saved = res.item;
      }

      if (afterSave === 'word') {
        await downloadComputationalDocx(saved.id);
      }

      setDetailItem(saved);
      setMode({ kind: 'detail', id: saved.id });

      if (afterSave === 'pdf') {
        setTimeout(() => window.print(), 250);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan analisis komputasional.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    void submitAnalysis('detail');
  }

  const filteredTeachers = teachers.filter((t) =>
    schoolId ? String(t.school_id) === schoolId : true
  );
  const filteredMonitorings = monitorings.filter(
    (m) =>
      (!schoolId || String(m.school_id) === schoolId) &&
      (!teacherId || String(m.teacher_id) === teacherId)
  );

  // ---------- DETAIL / PRINT VIEW ----------
  if (mode.kind === 'detail' && detailItem) {
    const stageValues: Record<string, string> = {
      ct_decomposition: detailItem.ct_decomposition,
      ct_pattern_recognition: detailItem.ct_pattern_recognition,
      ct_abstraction: detailItem.ct_abstraction,
      ct_algorithmic_thinking: detailItem.ct_algorithmic_thinking,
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
                Laporan Analisis Pemecahan Masalah (CT)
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
                  SUPERVISI AKADEMIK AKAR — BERPIKIR KOMPUTASIONAL
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#0F2942] mt-0.5">
                  Analisis Pemecahan Masalah Menggunakan Keterampilan Komputasional Guru di Kelas
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Menguatkan Akar Pembelajaran, Menumbuhkan Dampak pada Murid.
                </p>
              </div>
            </div>
            <div className="text-right text-xs font-mono tabular-nums text-slate-600 shrink-0">
              <div>ID #{String(detailItem.id).padStart(4, '0')}</div>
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
                <dt className="text-slate-500">Guru di Kelas</dt>
                <dd className="col-span-2 font-semibold text-slate-900">
                  {detailItem.teacher_name}
                  {detailItem.teacher_nip ? ` · NIP ${detailItem.teacher_nip}` : ''}
                </dd>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <dt className="text-slate-500">Mapel / Kelas</dt>
                <dd className="col-span-2 text-slate-800">
                  {detailItem.subject_name || '—'}
                  {detailItem.class_name ? ` · Kelas ${detailItem.class_name}` : ''}
                </dd>
              </div>
            </dl>
          </section>

          {/* 1. Telaah Kasus Kepengawasan */}
          <section className="border border-slate-200 rounded-lg p-5 space-y-2 print-break-inside-avoid">
            <h2 className="text-base font-bold text-[#0F2942]">1. Telaah Kasus Kepengawasan</h2>
            <p className="text-sm text-slate-900 whitespace-pre-line leading-relaxed pt-1">
              {detailItem.supervision_case || 'Belum ada uraian telaah kasus kepengawasan.'}
            </p>
          </section>

          {/* 2. Tahapan Berpikir Komputasional */}
          <section className="space-y-3 print-break-inside-avoid">
            <div>
              <h2 className="text-base font-bold text-[#0F2942]">
                2. Rancangan Pemecahan Masalah Menggunakan Tahapan Berpikir Komputasional
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Berdasarkan kasus tersebut, rancangan pemecahan masalah melalui tahapan
                decomposition, pattern recognition, abstraction, dan algorithmic thinking:
              </p>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#0F2942]">
                    <th className="py-3 px-4 w-72">Tahapan</th>
                    <th className="py-3 px-4">Deskripsi Kegiatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {CT_STAGES_LIST.map((stage) => (
                    <tr key={stage.key} className="align-top">
                      <td className="py-3.5 px-4 font-semibold text-slate-900 bg-slate-50/50">
                        {stage.label}
                      </td>
                      <td className="py-3.5 px-4 text-slate-800 whitespace-pre-line leading-relaxed">
                        {stageValues[stage.key] || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* F. Refleksi */}
          <section className="border border-slate-200 rounded-lg p-5 space-y-2 print-break-inside-avoid">
            <h2 className="text-base font-bold text-[#0F2942]">F. Refleksi</h2>
            <p className="text-xs text-slate-600 leading-relaxed">{CT_REFLECTION_PROMPT}</p>
            <p className="text-sm text-slate-900 whitespace-pre-line leading-relaxed pt-1">
              {detailItem.reflection || 'Belum ada catatan refleksi.'}
            </p>
          </section>

          {/* Signature Block */}
          <section className="pt-8 border-t border-slate-200 grid grid-cols-2 gap-8 text-sm print-break-inside-avoid">
            <div>
              <div className="text-slate-600">Guru di Kelas,</div>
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
            Instrumen AKAR (Aktif, Kontekstual, Aplikatif, dan Reflektif) · Dikembangkan oleh Heriansyah, S.Si., S.Pd., M.Pd.
          </footer>
        </article>

        <ComputationalImportModal
          open={importOpen}
          user={user}
          analysisId={detailItem.id}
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
                {isEditing
                  ? 'Edit Analisis Pemecahan Masalah (CT)'
                  : 'Analisis Pemecahan Masalah Menggunakan Keterampilan Komputasional Guru di Kelas'}
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Telaah kasus kepengawasan, perancangan pemecahan masalah dengan 4 tahapan berpikir
                komputasional, dan refleksi terstruktur.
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
              onClick={() => void submitAnalysis('word')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-sm font-medium cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[#15803D]" />
              <span>Simpan &amp; Unduh Word</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitAnalysis('pdf')}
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
            <h3 className="text-base font-bold text-[#0F2942]">Identitas Sasaran &amp; Konteks Kelas</h3>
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
                Guru di Kelas <span className="text-red-600">*</span>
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
                placeholder="Contoh: Koding & Kecerdasan Artifisial / Matematika"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kelas</label>
              <input
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="Contoh: VIII-A / Fase D"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            {!isEditing && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Rujukan Pemantauan (Opsional)
                </label>
                <select
                  value={monitoringId}
                  onChange={(e) => handleMonitoringRefChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                >
                  <option value="">Tidak ditautkan</option>
                  {filteredMonitorings.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.monitoring_date} · {m.teacher_name} ({m.subject_observed})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </section>

        {/* 1. Telaah Kasus Kepengawasan */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942]">1. Telaah Kasus Kepengawasan</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Uraikan kasus nyata kepengawasan atau permasalahan pembelajaran guru di kelas yang
              menjadi dasar perancangan pemecahan masalah komputasional.
            </p>
          </div>
          <textarea
            rows={4}
            value={supervisionCase}
            onChange={(e) => setSupervisionCase(e.target.value)}
            placeholder="Tuliskan deskripsi kasus kepengawasan yang ditemukan di kelas..."
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
          />
        </section>

        {/* 2. Tahapan Berpikir Komputasional */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942]">
              2. Pemecahan Masalah Menggunakan Tahapan Berpikir Komputasional
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Berdasarkan kasus tersebut, rancanglah pemecahan masalah yang bisa dilakukan
              menggunakan tahapan berpikir komputasional (decomposition, pattern recognition,
              abstraction, dan algorithmic thinking).
            </p>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#0F2942]">
                  <th className="py-3 px-4 w-72">Tahapan</th>
                  <th className="py-3 px-4">Deskripsi Kegiatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {CT_STAGES_LIST.map((stage) => (
                  <tr key={stage.key} className="align-top">
                    <td className="py-3 px-4 font-semibold text-slate-900 bg-slate-50/40">
                      {stage.label}
                    </td>
                    <td className="py-2.5 px-3">
                      <textarea
                        rows={3}
                        value={getStageValue(stage.key)}
                        onChange={(e) => setStageValue(stage.key, e.target.value)}
                        placeholder={stage.placeholder}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* F. Refleksi */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942]">F. Refleksi</h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{CT_REFLECTION_PROMPT}</p>
          </div>
          <textarea
            rows={4}
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            placeholder="Tuliskan refleksi penerapan tahapan Computational Thinking dalam kepengawasan..."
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
            onClick={() => void submitAnalysis('word')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-sm font-medium cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#15803D]" />
            <span>Simpan &amp; Unduh Word (.docx)</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitAnalysis('pdf')}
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
            <span>{saving ? 'Menyimpan...' : 'Simpan Analisis'}</span>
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
          <h2 className="text-xl font-bold text-slate-900">
            Analisis Pemecahan Masalah Menggunakan Keterampilan Komputasional Guru di Kelas
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Telaah kasus kepengawasan serta rancangan pemecahan masalah berbasis Decomposition,
            Pattern Recognition, Abstraction, Algorithmic Thinking, dan Refleksi.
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
              <span>Buat Analisis Baru</span>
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
                placeholder="Cari sekolah, guru, mapel, atau kasus..."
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
            Total: <span className="font-semibold text-slate-800">{items.length}</span> sesi
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border-b border-red-200 text-sm text-red-700">{error}</div>
        )}

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Memuat data analisis komputasional...
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center">
            <Cpu className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">
              Belum ada analisis pemecahan masalah komputasional
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {canCreateOrEdit
                ? 'Mulai telaah kasus kepengawasan dan rancangan tahapan Computational Thinking di kelas.'
                : 'Belum ada hasil analisis komputasional untuk akun Anda.'}
            </p>
            {canCreateOrEdit && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Buat Analisis Pertama</span>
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
                  <th className="py-3 px-4">Mapel &amp; Telaah Kasus</th>
                  <th className="py-3 px-4 text-right">Tahapan CT</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {items.map((item) => {
                  const filledStages = [
                    item.ct_decomposition,
                    item.ct_pattern_recognition,
                    item.ct_abstraction,
                    item.ct_algorithmic_thinking,
                  ].filter((v) => v.trim() !== '').length;

                  return (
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
                          {item.class_name ? ` · Kelas ${item.class_name}` : ''}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 truncate">
                          {item.supervision_case || 'Belum ada telaah kasus tertulis'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {filledStages}/4 terisi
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ComputationalImportModal
        open={importOpen}
        user={user}
        onClose={() => setImportOpen(false)}
        onImported={(id) => openDetail(id)}
      />
    </div>
  );
};
