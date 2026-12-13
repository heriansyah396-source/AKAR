import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  CheckSquare,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Sprout,
  Square,
  Trash2,
} from 'lucide-react';
import { apiRequest, downloadCoachingDocx } from '../api';
import { CoachingImportModal } from './CoachingImportModal';
import {
  COACHING_PRODUCTS_LIST,
  COACHING_TASK1_ASPECTS,
  type CoachingProductItem,
  type CoachingReflection,
  type CoachingTask1Row,
  type MonitoringSummary,
  type School,
  type Teacher,
  type User,
} from '../types';

interface CoachingReflectionsViewProps {
  user: User;
}

type ViewMode =
  | { kind: 'list' }
  | { kind: 'create' }
  | { kind: 'edit'; id: number }
  | { kind: 'detail'; id: number };

function buildDefaultTask1Rows(): CoachingTask1Row[] {
  return COACHING_TASK1_ASPECTS.map((a) => ({
    aspect_key: a.key,
    aspect_label: a.label,
    found_condition: '',
    expected_condition: '',
    gap: '',
  }));
}

function buildDefaultProducts(): CoachingProductItem[] {
  return COACHING_PRODUCTS_LIST.map((p) => ({
    key: p.key,
    label: p.label,
    completed: false,
    notes: '',
  }));
}

export const CoachingReflectionsView: React.FC<CoachingReflectionsViewProps> = ({ user }) => {
  const [mode, setMode] = useState<ViewMode>({ kind: 'list' });
  const [items, setItems] = useState<CoachingReflection[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [monitorings, setMonitorings] = useState<MonitoringSummary[]>([]);

  const [query, setQuery] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Form & detail states
  const [saving, setSaving] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [detailItem, setDetailItem] = useState<CoachingReflection | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const [schoolId, setSchoolId] = useState(
    user.role === 'kepala_sekolah' && user.school_id ? String(user.school_id) : ''
  );
  const [teacherId, setTeacherId] = useState('');
  const [monitoringId, setMonitoringId] = useState('');
  const [sessionDate, setSessionDate] = useState(new Date().toISOString().slice(0, 10));
  const [subjectName, setSubjectName] = useState('');
  const [topic, setTopic] = useState('');

  const [task1Rows, setTask1Rows] = useState<CoachingTask1Row[]>(buildDefaultTask1Rows());
  const [coachingOpening, setCoachingOpening] = useState('');
  const [coachingEvidenceProbe, setCoachingEvidenceProbe] = useState('');
  const [coachingGapProbe, setCoachingGapProbe] = useState('');
  const [coachingAlternatives, setCoachingAlternatives] = useState('');

  const [planPriority, setPlanPriority] = useState('');
  const [planAgreedSteps, setPlanAgreedSteps] = useState('');
  const [planSupportNeeded, setPlanSupportNeeded] = useState('');
  const [planSuccessIndicators, setPlanSuccessIndicators] = useState('');
  const [planEvidenceToCollect, setPlanEvidenceToCollect] = useState('');
  const [planNextMonitoringDate, setPlanNextMonitoringDate] = useState('');

  const [products, setProducts] = useState<CoachingProductItem[]>(buildDefaultProducts());
  const [individualReflection, setIndividualReflection] = useState('');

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
      const res = await apiRequest<{ items: CoachingReflection[] }>(
        `/coaching?${params.toString()}`
      );
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data pembinaan dan refleksi.');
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
  }, [mode.kind, query, schoolFilter]);

  function resetForm() {
    setSchoolId(user.role === 'kepala_sekolah' && user.school_id ? String(user.school_id) : '');
    setTeacherId('');
    setMonitoringId('');
    setSessionDate(new Date().toISOString().slice(0, 10));
    setSubjectName('');
    setTopic('');
    setTask1Rows(buildDefaultTask1Rows());
    setCoachingOpening('');
    setCoachingEvidenceProbe('');
    setCoachingGapProbe('');
    setCoachingAlternatives('');
    setPlanPriority('');
    setPlanAgreedSteps('');
    setPlanSupportNeeded('');
    setPlanSuccessIndicators('');
    setPlanEvidenceToCollect('');
    setPlanNextMonitoringDate('');
    setProducts(buildDefaultProducts());
    setIndividualReflection('');
    setError('');
  }

  function populateFormFromItem(item: CoachingReflection) {
    setSchoolId(String(item.school_id));
    setTeacherId(String(item.teacher_id));
    setMonitoringId(item.monitoring_id ? String(item.monitoring_id) : '');
    setSessionDate(item.session_date);
    setSubjectName(item.subject_name);
    setTopic(item.topic);
    setTask1Rows(item.task1_rows.length ? item.task1_rows : buildDefaultTask1Rows());
    setCoachingOpening(item.coaching_opening);
    setCoachingEvidenceProbe(item.coaching_evidence_probe);
    setCoachingGapProbe(item.coaching_gap_probe);
    setCoachingAlternatives(item.coaching_alternatives);
    setPlanPriority(item.plan_priority);
    setPlanAgreedSteps(item.plan_agreed_steps);
    setPlanSupportNeeded(item.plan_support_needed);
    setPlanSuccessIndicators(item.plan_success_indicators);
    setPlanEvidenceToCollect(item.plan_evidence_to_collect);
    setPlanNextMonitoringDate(item.plan_next_monitoring_date);
    setProducts(item.products.length ? item.products : buildDefaultProducts());
    setIndividualReflection(item.individual_reflection);
    setError('');
  }

  function openCreate() {
    resetForm();
    setMode({ kind: 'create' });
  }

  async function openEdit(id: number) {
    setError('');
    try {
      const res = await apiRequest<{ item: CoachingReflection }>(`/coaching/${id}`);
      populateFormFromItem(res.item);
      setMode({ kind: 'edit', id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuka lembar pembinaan.');
    }
  }

  async function openDetail(id: number) {
    setError('');
    try {
      const res = await apiRequest<{ item: CoachingReflection }>(`/coaching/${id}`);
      setDetailItem(res.item);
      setMode({ kind: 'detail', id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail pembinaan.');
    }
  }

  async function handleDelete(item: CoachingReflection) {
    setError('');
    try {
      await apiRequest(`/coaching/${item.id}`, { method: 'DELETE' });
      await loadList(query, schoolFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus lembar pembinaan.');
    }
  }

  async function handleDownloadWord(id: number) {
    setDownloadingId(id);
    setError('');
    try {
      await downloadCoachingDocx(id);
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
    if (found && !subjectName) {
      setSubjectName(found.subject);
    }
    setMonitoringId('');
  }

  function handleMonitoringRefChange(nextMonId: string) {
    setMonitoringId(nextMonId);
    const mon = monitorings.find((m) => String(m.id) === nextMonId);
    if (mon) {
      if (!subjectName) setSubjectName(mon.subject_observed);
      if (!topic && mon.topic) setTopic(mon.topic);
    }
  }

  function updateTask1Cell(
    aspectKey: string,
    field: 'found_condition' | 'expected_condition' | 'gap',
    value: string
  ) {
    setTask1Rows((prev) =>
      prev.map((r) => (r.aspect_key === aspectKey ? { ...r, [field]: value } : r))
    );
  }

  function toggleProduct(key: string) {
    setProducts((prev) =>
      prev.map((p) => (p.key === key ? { ...p, completed: !p.completed } : p))
    );
  }

  function updateProductNotes(key: string, notes: string) {
    setProducts((prev) => prev.map((p) => (p.key === key ? { ...p, notes } : p)));
  }

  async function submitCoaching(afterSave: 'detail' | 'pdf' | 'word' = 'detail') {
    setError('');
    if (!schoolId || !teacherId || !sessionDate) {
      setError('Sekolah, guru yang dibina, dan tanggal sesi wajib diisi.');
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
        topic: topic.trim(),
        task1_rows: task1Rows,
        coaching_opening: coachingOpening.trim(),
        coaching_evidence_probe: coachingEvidenceProbe.trim(),
        coaching_gap_probe: coachingGapProbe.trim(),
        coaching_alternatives: coachingAlternatives.trim(),
        plan_priority: planPriority.trim(),
        plan_agreed_steps: planAgreedSteps.trim(),
        plan_support_needed: planSupportNeeded.trim(),
        plan_success_indicators: planSuccessIndicators.trim(),
        plan_evidence_to_collect: planEvidenceToCollect.trim(),
        plan_next_monitoring_date: planNextMonitoringDate.trim(),
        products,
        individual_reflection: individualReflection.trim(),
      };

      let saved: CoachingReflection;
      if (mode.kind === 'edit') {
        const res = await apiRequest<{ item: CoachingReflection }>(`/coaching/${mode.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        saved = res.item;
      } else {
        const res = await apiRequest<{ item: CoachingReflection }>('/coaching', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        saved = res.item;
      }

      if (afterSave === 'word') {
        await downloadCoachingDocx(saved.id);
      }

      setDetailItem(saved);
      setMode({ kind: 'detail', id: saved.id });

      if (afterSave === 'pdf') {
        setTimeout(() => window.print(), 250);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan lembar pembinaan.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    void submitCoaching('detail');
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
                Laporan Pembinaan & Refleksi Pengawas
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
              <span>Format & Impor Word</span>
            </button>
            <button
              type="button"
              disabled={downloadingId === detailItem.id}
              onClick={() => handleDownloadWord(detailItem.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[#15803D]" />
              <span>{downloadingId === detailItem.id ? 'Menyiapkan...' : 'Unduh Word (.docx)'}</span>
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
                  SUPERVISI AKADEMIK AKAR — PEMBINAAN & REFLEKSI
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#0F2942] mt-0.5">
                  Pemantauan, Pembinaan Reflektif & Rencana Tindak Lanjut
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
                <dt className="text-slate-500">Guru yang Dibina</dt>
                <dd className="col-span-2 font-semibold text-slate-900">
                  {detailItem.teacher_name}
                  {detailItem.teacher_nip ? ` · NIP ${detailItem.teacher_nip}` : ''}
                </dd>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <dt className="text-slate-500">Mapel / Topik</dt>
                <dd className="col-span-2 text-slate-800">
                  {detailItem.subject_name || '—'}
                  {detailItem.topic ? ` · ${detailItem.topic}` : ''}
                </dd>
              </div>
            </dl>
          </section>

          {/* Tugas 1 */}
          <section className="space-y-3 print-break-inside-avoid">
            <div>
              <h2 className="text-base font-bold text-[#0F2942]">
                Tugas 1. Pemantauan dan Penilaian
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Identifikasilah kondisi pembelajaran berdasarkan informasi yang tersedia.
              </p>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#0F2942]">
                    <th className="py-3 px-4 w-56">Aspek yang diamati</th>
                    <th className="py-3 px-4">Kondisi yang ditemukan</th>
                    <th className="py-3 px-4">Kondisi yang diharapkan</th>
                    <th className="py-3 px-4">Kesenjangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {detailItem.task1_rows.map((row) => (
                    <tr key={row.aspect_key} className="align-top">
                      <td className="py-3 px-4 font-semibold text-slate-900 bg-slate-50/50">
                        {row.aspect_label}
                      </td>
                      <td className="py-3 px-4 text-slate-800 whitespace-pre-line">
                        {row.found_condition || '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-800 whitespace-pre-line">
                        {row.expected_condition || '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-800 whitespace-pre-line">
                        {row.gap || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Tugas 2 */}
          <section className="space-y-4 print-break-inside-avoid">
            <div>
              <h2 className="text-base font-bold text-[#0F2942]">Tugas 2. Pembinaan</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Pertanyaan reflektif untuk membantu guru mengevaluasi pembelajarannya.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              {[
                {
                  title: '1. Pertanyaan pembuka untuk membangun dialog',
                  value: detailItem.coaching_opening,
                },
                {
                  title: '2. Pertanyaan untuk menggali bukti pemahaman murid',
                  value: detailItem.coaching_evidence_probe,
                },
                {
                  title: '3. Pertanyaan untuk membantu guru menemukan kesenjangan',
                  value: detailItem.coaching_gap_probe,
                },
                {
                  title: '4. Alternatif perbaikan yang dapat didiskusikan bersama',
                  value: detailItem.coaching_alternatives,
                },
              ].map((q) => (
                <div key={q.title} className="border border-slate-200 rounded-lg p-4 space-y-1.5">
                  <div className="text-xs font-semibold text-[#0F2942]">{q.title}</div>
                  <p className="text-slate-800 whitespace-pre-line leading-relaxed">
                    {q.value || 'Belum diisi.'}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Tugas 3 */}
          <section className="space-y-3 print-break-inside-avoid">
            <h2 className="text-base font-bold text-[#0F2942]">Tugas 3. Rencana Tindak Lanjut</h2>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#0F2942]">
                    <th className="py-3 px-4 w-72">Komponen</th>
                    <th className="py-3 px-4">Rencana kelompok / Tindak lanjut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {[
                    ['Prioritas perbaikan', detailItem.plan_priority],
                    ['Langkah yang disepakati bersama guru', detailItem.plan_agreed_steps],
                    ['Dukungan yang diperlukan', detailItem.plan_support_needed],
                    ['Indikator keberhasilan', detailItem.plan_success_indicators],
                    ['Bukti perubahan yang akan dikumpulkan', detailItem.plan_evidence_to_collect],
                    ['Waktu pemantauan berikutnya', detailItem.plan_next_monitoring_date],
                  ].map(([label, val]) => (
                    <tr key={label} className="align-top">
                      <td className="py-3 px-4 font-semibold text-slate-900 bg-slate-50/50">
                        {label}
                      </td>
                      <td className="py-3 px-4 text-slate-800 whitespace-pre-line">
                        {val || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* E. Produk yang Dihasilkan */}
          <section className="space-y-3 print-break-inside-avoid">
            <h2 className="text-base font-bold text-[#0F2942]">E. Produk yang Dihasilkan</h2>
            <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-sm">
              {detailItem.products.map((p) => (
                <li key={p.key} className="p-3.5 flex items-start gap-3">
                  {p.completed ? (
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900">{p.label}</div>
                    {p.notes && <p className="text-xs text-slate-600 mt-1">{p.notes}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* F. Refleksi Individu */}
          <section className="border border-slate-200 rounded-lg p-5 space-y-2 print-break-inside-avoid">
            <h2 className="text-base font-bold text-[#0F2942]">F. Refleksi Individu</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Bagaimana pengawas sekolah memastikan bahwa suasana pembelajaran yang dilakukan guru
              selain menggembirakan juga mendorong murid memahami, mengaplikasi, dan merefleksi
              proses belajarnya?
            </p>
            <p className="text-sm text-slate-900 whitespace-pre-line leading-relaxed pt-1">
              {detailItem.individual_reflection || 'Belum ada catatan refleksi individu.'}
            </p>
          </section>

          {/* Signature Block */}
          <section className="pt-8 border-t border-slate-200 grid grid-cols-2 gap-8 text-sm print-break-inside-avoid">
            <div>
              <div className="text-slate-600">Guru yang Dibina,</div>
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

        <CoachingImportModal
          open={importOpen}
          user={user}
          coachingId={detailItem.id}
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
                  ? 'Edit Lembar Pembinaan & Refleksi'
                  : 'Buat Pembinaan & Refleksi Baru'}
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Analisis kesenjangan (Tugas 1), pertanyaan pembinaan (Tugas 2), rencana tindak
                lanjut (Tugas 3), produk yang dihasilkan, dan refleksi individu.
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
              onClick={() => void submitCoaching('word')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-sm font-medium cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[#15803D]" />
              <span>Simpan &amp; Unduh Word</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitCoaching('pdf')}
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
            <h3 className="text-base font-bold text-[#0F2942]">Identitas Sasaran Pembinaan</h3>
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
                Guru yang Dibina <span className="text-red-600">*</span>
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
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tautkan Sesi Pemantauan (Opsional)
              </label>
              <select
                disabled={isEditing}
                value={monitoringId}
                onChange={(e) => handleMonitoringRefChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              >
                <option value="">Tanpa tautan khusus</option>
                {filteredMonitorings.map((m) => (
                  <option key={m.id} value={m.id}>
                    #{m.id} · {m.monitoring_date} · {m.teacher_name} ({m.subject_observed})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mata Pelajaran
              </label>
              <input
                type="text"
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="Contoh: Informatika / Matematika"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Topik Pembelajaran
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Contoh: Pemecahan Masalah & Refleksi"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>
          </div>
        </section>

        {/* Tugas 1. Pemantauan dan Penilaian */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942]">
              Tugas 1. Pemantauan dan Penilaian
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Identifikasilah kondisi pembelajaran berdasarkan informasi yang tersedia.
            </p>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#0F2942]">
                  <th className="py-3 px-4 w-56">Aspek yang diamati</th>
                  <th className="py-3 px-4">Kondisi yang ditemukan</th>
                  <th className="py-3 px-4">Kondisi Yang diharapkan</th>
                  <th className="py-3 px-4">Kesenjangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {task1Rows.map((row) => (
                  <tr key={row.aspect_key} className="align-top">
                    <td className="py-3 px-4 font-semibold text-slate-900 bg-slate-50/50">
                      {row.aspect_label}
                    </td>
                    <td className="p-2.5">
                      <textarea
                        rows={3}
                        value={row.found_condition}
                        onChange={(e) =>
                          updateTask1Cell(row.aspect_key, 'found_condition', e.target.value)
                        }
                        placeholder="Kondisi faktual di kelas..."
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                      />
                    </td>
                    <td className="p-2.5">
                      <textarea
                        rows={3}
                        value={row.expected_condition}
                        onChange={(e) =>
                          updateTask1Cell(row.aspect_key, 'expected_condition', e.target.value)
                        }
                        placeholder="Kondisi ideal sesuai PM..."
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                      />
                    </td>
                    <td className="p-2.5">
                      <textarea
                        rows={3}
                        value={row.gap}
                        onChange={(e) => updateTask1Cell(row.aspect_key, 'gap', e.target.value)}
                        placeholder="Kesenjangan yang muncul..."
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Tugas 2. Pembinaan */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942]">Tugas 2. Pembinaan</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Rancanglah pertanyaan reflektif untuk membantu guru mengevaluasi pembelajarannya.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                1. Pertanyaan pembuka untuk membangun dialog:
              </label>
              <textarea
                rows={3}
                value={coachingOpening}
                onChange={(e) => setCoachingOpening(e.target.value)}
                placeholder="Contoh: Bagaimana perasaan Bapak/Ibu setelah memfasilitasi pembelajaran hari ini, dan bagian mana yang paling berkesan?"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                2. Pertanyaan untuk menggali bukti pemahaman murid:
              </label>
              <textarea
                rows={3}
                value={coachingEvidenceProbe}
                onChange={(e) => setCoachingEvidenceProbe(e.target.value)}
                placeholder="Contoh: Bukti konkret apa dari respon atau hasil kerja murid yang menunjukkan mereka benar-benar memahami konsep?"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                3. Pertanyaan untuk membantu guru menemukan kesenjangan:
              </label>
              <textarea
                rows={3}
                value={coachingGapProbe}
                onChange={(e) => setCoachingGapProbe(e.target.value)}
                placeholder="Contoh: Jika melihat kembali tujuan pembelajaran dan aktivitas murid, bagian mana yang masih berbeda dari harapan awal?"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                4. Alternatif perbaikan yang dapat didiskusikan bersama:
              </label>
              <textarea
                rows={3}
                value={coachingAlternatives}
                onChange={(e) => setCoachingAlternatives(e.target.value)}
                placeholder="Contoh: Strategi atau aktivitas apa yang bisa dicoba pada pertemuan berikutnya untuk memperdalam pengalaman memahami dan merefleksi?"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>
          </div>
        </section>

        {/* Tugas 3. Rencana Tindak Lanjut */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942]">Tugas 3. Rencana Tindak Lanjut</h3>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#0F2942]">
                  <th className="py-3 px-4 w-72">Komponen</th>
                  <th className="py-3 px-4">Rencana kelompok</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                <tr className="align-top">
                  <td className="py-3 px-4 font-semibold text-slate-900 bg-slate-50/50">
                    Prioritas perbaikan
                  </td>
                  <td className="p-2.5">
                    <textarea
                      rows={2}
                      value={planPriority}
                      onChange={(e) => setPlanPriority(e.target.value)}
                      placeholder="Tuliskan prioritas utama yang perlu dibenahi..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                    />
                  </td>
                </tr>
                <tr className="align-top">
                  <td className="py-3 px-4 font-semibold text-slate-900 bg-slate-50/50">
                    Langkah yang disepakati bersama guru
                  </td>
                  <td className="p-2.5">
                    <textarea
                      rows={2}
                      value={planAgreedSteps}
                      onChange={(e) => setPlanAgreedSteps(e.target.value)}
                      placeholder="Uraikan langkah konkret yang disepakati..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                    />
                  </td>
                </tr>
                <tr className="align-top">
                  <td className="py-3 px-4 font-semibold text-slate-900 bg-slate-50/50">
                    Dukungan yang diperlukan
                  </td>
                  <td className="p-2.5">
                    <textarea
                      rows={2}
                      value={planSupportNeeded}
                      onChange={(e) => setPlanSupportNeeded(e.target.value)}
                      placeholder="Pendampingan pengawas, komunitas belajar, sumber ajar, dll..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                    />
                  </td>
                </tr>
                <tr className="align-top">
                  <td className="py-3 px-4 font-semibold text-slate-900 bg-slate-50/50">
                    Indikator keberhasilan
                  </td>
                  <td className="p-2.5">
                    <textarea
                      rows={2}
                      value={planSuccessIndicators}
                      onChange={(e) => setPlanSuccessIndicators(e.target.value)}
                      placeholder="Kriteria terukur perubahan pada proses belajar murid..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                    />
                  </td>
                </tr>
                <tr className="align-top">
                  <td className="py-3 px-4 font-semibold text-slate-900 bg-slate-50/50">
                    Bukti perubahan yang akan dikumpulkan
                  </td>
                  <td className="p-2.5">
                    <textarea
                      rows={2}
                      value={planEvidenceToCollect}
                      onChange={(e) => setPlanEvidenceToCollect(e.target.value)}
                      placeholder="RPP/modul ajar revisi, karya murid, catatan refleksi murid, video/foto..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                    />
                  </td>
                </tr>
                <tr className="align-top">
                  <td className="py-3 px-4 font-semibold text-slate-900 bg-slate-50/50">
                    Waktu pemantauan berikutnya
                  </td>
                  <td className="p-2.5">
                    <input
                      type="text"
                      value={planNextMonitoringDate}
                      onChange={(e) => setPlanNextMonitoringDate(e.target.value)}
                      placeholder="Contoh: 2026-12-27 atau Pekan ke-4 Desember"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* E. Produk yang Dihasilkan */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942]">E. Produk yang Dihasilkan</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Tandai produk yang telah dihasilkan beserta ringkasannya.
            </p>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
            {products.map((p) => (
              <div key={p.key} className="p-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => toggleProduct(p.key)}
                  className="flex items-center gap-2.5 text-left cursor-pointer"
                >
                  {p.completed ? (
                    <CheckSquare className="w-4 h-4 text-[#15803D] shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className="text-sm font-semibold text-slate-900">{p.label}</span>
                </button>
                <input
                  type="text"
                  value={p.notes}
                  onChange={(e) => updateProductNotes(p.key, e.target.value)}
                  placeholder="Ringkasan atau tautan keterangan produk (opsional)..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
              </div>
            ))}
          </div>
        </section>

        {/* F. Refleksi Individu */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-[#0F2942]">F. Refleksi Individu</h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Bagaimana pengawas sekolah memastikan bahwa suasana pembelajaran yang dilakukan guru
              selain menggembirakan juga mendorong murid memahami, mengaplikasi, dan merefleksi
              proses belajarnya?
            </p>
          </div>
          <textarea
            rows={4}
            value={individualReflection}
            onChange={(e) => setIndividualReflection(e.target.value)}
            placeholder="Tuliskan refleksi individu pengawas sekolah..."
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
            onClick={() => void submitCoaching('word')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-sm font-medium cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#15803D]" />
            <span>Simpan &amp; Unduh Word (.docx)</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitCoaching('pdf')}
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
            <span>{saving ? 'Menyimpan...' : 'Simpan Lembar Pembinaan'}</span>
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
            Pembinaan, Rencana Tindak Lanjut & Refleksi
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Pemetaan kesenjangan belajar (Tugas 1), pembinaan reflektif (Tugas 2), rencana tindak
            lanjut (Tugas 3), produk pendampingan, dan refleksi individu pengawas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#0F2942]" />
            <span>Format & Impor Word</span>
          </button>
          {canCreateOrEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Pembinaan Baru</span>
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
                placeholder="Cari sekolah, guru, mapel, atau prioritas..."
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
            Memuat data pembinaan dan refleksi...
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center">
            <BookOpenCheck className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">
              Belum ada lembar pembinaan dan refleksi
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {canCreateOrEdit
                ? 'Mulai analisis kondisi pembelajaran, pertanyaan pembinaan reflektif, dan rencana tindak lanjut guru.'
                : 'Belum ada hasil pembinaan untuk akun Anda.'}
            </p>
            {canCreateOrEdit && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Buat Pembinaan Pertama</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Guru & Sekolah</th>
                  <th className="py-3 px-4">Mapel & Prioritas Perbaikan</th>
                  <th className="py-3 px-4 text-right">Produk</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {items.map((item) => {
                  const doneProducts = item.products.filter((p) => p.completed).length;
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
                        <div className="text-slate-800">{item.subject_name || '—'}</div>
                        <div className="text-xs text-slate-500 mt-0.5 truncate">
                          {item.plan_priority || item.topic || 'Belum ada prioritas tertulis'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {doneProducts}/4 selesai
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
                            className="p-1.5 rounded-md border border-slate-200 text-[#15803D] hover:bg-emerald-50 cursor-pointer"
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

      <CoachingImportModal
        open={importOpen}
        user={user}
        onClose={() => setImportOpen(false)}
        onImported={() => loadList(query, schoolFilter)}
      />
    </div>
  );
};
