import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Printer,
  Save,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, downloadImportTemplate } from '../api';
import type {
  EvidenceItem,
  EvidenceStatus,
  FollowUpStatus,
  InstrumentAspect,
  MonitoringFull,
  School,
  Teacher,
  User,
} from '../types';
import { EvidencePreviewModal } from './EvidenceModal';

type SavePostAction = 'detail' | 'pdf' | 'word';

interface MonitoringFormViewProps {
  user: User;
  monitoringId?: number | null;
  presetSchoolId?: number | null;
  presetTeacherId?: number | null;
  onCancel: () => void;
  onSaved: (monitoringId: number, afterSave?: SavePostAction) => void;
}

interface AspectDraftState {
  detailId?: number;
  aspect_number: number;
  aspect_name: string;
  short_title: string;
  focus_area: string;
  guiding_questions: string[];
  guiding_questions_checked: number[];
  critical_notes: string;
  improvement_plan: string;
  has_evidence: EvidenceStatus;
  follow_up_status: FollowUpStatus;
  follow_up_date: string;
  action_notes: string;
  evidence: EvidenceItem[];
  pendingFiles: Array<{ file: File; caption: string }>;
}

export const MonitoringFormView: React.FC<MonitoringFormViewProps> = ({
  user,
  monitoringId = null,
  presetSchoolId = null,
  presetTeacherId = null,
  onCancel,
  onSaved,
}) => {
  const isEditing = Boolean(monitoringId);

  const [schools, setSchools] = useState<School[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [uploadingAspect, setUploadingAspect] = useState<number | null>(null);
  const [previewItem, setPreviewItem] = useState<EvidenceItem | null>(null);

  const [schoolId, setSchoolId] = useState<string>(
    user.role === 'kepala_sekolah' && user.school_id
      ? String(user.school_id)
      : presetSchoolId
      ? String(presetSchoolId)
      : ''
  );
  const [teacherId, setTeacherId] = useState<string>(presetTeacherId ? String(presetTeacherId) : '');
  const [monitoringDate, setMonitoringDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [semester, setSemester] = useState('Ganjil');
  const [subjectObserved, setSubjectObserved] = useState('');
  const [topic, setTopic] = useState('');
  const [className, setClassName] = useState('');
  const [generalNotes, setGeneralNotes] = useState('');
  const [conclusion, setConclusion] = useState('');
  const [priorityIssues, setPriorityIssues] = useState('');
  const [aspects, setAspects] = useState<AspectDraftState[]>([]);

  const [captionDrafts, setCaptionDrafts] = useState<Record<number, string>>({});

  useEffect(() => {
    async function init() {
      setLoading(true);
      setError('');
      try {
        const [sRes, tRes, iRes] = await Promise.all([
          apiRequest<{ schools: School[] }>('/schools'),
          apiRequest<{ teachers: Teacher[] }>('/teachers'),
          apiRequest<{ aspects: InstrumentAspect[] }>('/instruments'),
        ]);
        setSchools(sRes.schools);
        setTeachers(tRes.teachers);

        if (monitoringId) {
          const mRes = await apiRequest<{ monitoring: MonitoringFull }>(
            `/monitoring/${monitoringId}`
          );
          const m = mRes.monitoring;
          setSchoolId(String(m.school_id));
          setTeacherId(String(m.teacher_id));
          setMonitoringDate(m.monitoring_date);
          setAcademicYear(m.academic_year);
          setSemester(m.semester);
          setSubjectObserved(m.subject_observed);
          setTopic(m.topic);
          setClassName(m.class_name);
          setGeneralNotes(m.general_notes);
          setConclusion(m.conclusion || '');
          setPriorityIssues(m.priority_issues || '');
          setAspects(
            m.details.map((d) => ({
              detailId: d.id,
              aspect_number: d.aspect_number,
              aspect_name: d.aspect_name,
              short_title: d.short_title,
              focus_area: d.focus_area,
              guiding_questions: d.guiding_questions,
              guiding_questions_checked: d.guiding_questions_checked,
              critical_notes: d.critical_notes,
              improvement_plan: d.improvement_plan,
              has_evidence: d.has_evidence,
              follow_up_status: d.follow_up.status,
              follow_up_date: d.follow_up.follow_up_date,
              action_notes: d.follow_up.action_notes,
              evidence: d.evidence,
              pendingFiles: [],
            }))
          );
        } else {
          setAspects(
            iRes.aspects.map((a) => ({
              aspect_number: a.aspectNumber,
              aspect_name: a.aspectName,
              short_title: a.shortTitle,
              focus_area: a.focusArea,
              guiding_questions: a.guidingQuestions,
              guiding_questions_checked: [],
              critical_notes: '',
              improvement_plan: '',
              has_evidence: 'Belum Ada',
              follow_up_status: 'Belum Dilaksanakan',
              follow_up_date: '',
              action_notes: '',
              evidence: [],
              pendingFiles: [],
            }))
          );

          if (presetTeacherId) {
            const t = tRes.teachers.find((item) => item.id === presetTeacherId);
            if (t) {
              setSchoolId(String(t.school_id));
              setTeacherId(String(t.id));
              setSubjectObserved(t.subject);
              setClassName(t.grade_level);
            }
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat formulir pemantauan.');
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [monitoringId, presetSchoolId, presetTeacherId]);

  const filteredTeachers = teachers.filter((t) =>
    schoolId ? String(t.school_id) === schoolId : true
  );

  function handleSchoolChange(nextSchoolId: string) {
    setSchoolId(nextSchoolId);
    const currentTeacher = teachers.find((t) => String(t.id) === teacherId);
    if (currentTeacher && String(currentTeacher.school_id) !== nextSchoolId) {
      setTeacherId('');
    }
  }

  function handleTeacherChange(nextTeacherId: string) {
    setTeacherId(nextTeacherId);
    const found = teachers.find((t) => String(t.id) === nextTeacherId);
    if (found) {
      if (!subjectObserved) setSubjectObserved(found.subject);
      if (!className && found.grade_level) setClassName(found.grade_level);
    }
  }

  function toggleGuidingQuestion(aspectNum: number, qIdx: number) {
    setAspects((prev) =>
      prev.map((a) => {
        if (a.aspect_number !== aspectNum) return a;
        const exists = a.guiding_questions_checked.includes(qIdx);
        const nextChecked = exists
          ? a.guiding_questions_checked.filter((i) => i !== qIdx)
          : [...a.guiding_questions_checked, qIdx].sort((x, y) => x - y);
        return { ...a, guiding_questions_checked: nextChecked };
      })
    );
  }

  function updateAspectField<K extends keyof AspectDraftState>(
    aspectNum: number,
    field: K,
    value: AspectDraftState[K]
  ) {
    setAspects((prev) =>
      prev.map((a) => (a.aspect_number === aspectNum ? { ...a, [field]: value } : a))
    );
  }

  async function handleFileSelect(aspectNum: number, fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const file = fileList[0];
    const caption = (captionDrafts[aspectNum] || '').trim();
    const target = aspects.find((a) => a.aspect_number === aspectNum);
    if (!target) return;

    if (target.detailId) {
      // Upload immediately to backend
      setUploadingAspect(aspectNum);
      setError('');
      try {
        const fd = new FormData();
        fd.append('file', file);
        if (caption) fd.append('caption', caption);
        const res = await apiRequest<{ evidence: EvidenceItem }>(
          `/details/${target.detailId}/evidence`,
          { method: 'POST', body: fd }
        );
        setAspects((prev) =>
          prev.map((a) =>
            a.aspect_number === aspectNum
              ? {
                  ...a,
                  has_evidence: 'Ada',
                  evidence: [res.evidence, ...a.evidence],
                }
              : a
          )
        );
        setCaptionDrafts((prev) => ({ ...prev, [aspectNum]: '' }));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal mengunggah bukti.');
      } finally {
        setUploadingAspect(null);
      }
    } else {
      // Queue for upload immediately after creating monitoring
      setAspects((prev) =>
        prev.map((a) =>
          a.aspect_number === aspectNum
            ? {
                ...a,
                has_evidence: 'Ada',
                pendingFiles: [...a.pendingFiles, { file, caption }],
              }
            : a
        )
      );
      setCaptionDrafts((prev) => ({ ...prev, [aspectNum]: '' }));
    }
  }

  function removePendingFile(aspectNum: number, idx: number) {
    setAspects((prev) =>
      prev.map((a) => {
        if (a.aspect_number !== aspectNum) return a;
        const nextPending = a.pendingFiles.filter((_, i) => i !== idx);
        const hasAny = nextPending.length > 0 || a.evidence.length > 0;
        return {
          ...a,
          pendingFiles: nextPending,
          has_evidence: hasAny ? 'Ada' : a.has_evidence,
        };
      })
    );
  }

  async function deleteUploadedEvidence(aspectNum: number, evidenceId: number) {
    try {
      const res = await apiRequest<{ ok: boolean; remainingCount: number }>(
        `/evidence/${evidenceId}`,
        { method: 'DELETE' }
      );
      setAspects((prev) =>
        prev.map((a) =>
          a.aspect_number === aspectNum
            ? {
                ...a,
                evidence: a.evidence.filter((e) => e.id !== evidenceId),
                has_evidence: res.remainingCount === 0 ? 'Belum Ada' : 'Ada',
              }
            : a
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus berkas bukti.');
    }
  }

  async function submitMonitoring(afterSave: SavePostAction = 'detail') {
    setError('');

    if (!schoolId || !teacherId || !monitoringDate || !subjectObserved.trim()) {
      setError('Sekolah, guru, tanggal pemantauan, dan mata pelajaran wajib diisi.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        school_id: Number(schoolId),
        teacher_id: Number(teacherId),
        monitoring_date: monitoringDate,
        academic_year: academicYear.trim(),
        semester,
        subject_observed: subjectObserved.trim(),
        topic: topic.trim(),
        class_name: className.trim(),
        general_notes: generalNotes.trim(),
        conclusion: conclusion.trim(),
        priority_issues: priorityIssues.trim(),
        status: 'completed',
        aspects: aspects.map((a) => ({
          aspect_number: a.aspect_number,
          guiding_questions_checked: a.guiding_questions_checked,
          critical_notes: a.critical_notes.trim(),
          improvement_plan: a.improvement_plan.trim(),
          has_evidence: a.has_evidence,
          follow_up_status: a.follow_up_status,
          follow_up_date: a.follow_up_date,
          action_notes: a.action_notes.trim(),
        })),
      };

      let savedMonitoring: MonitoringFull;
      if (isEditing && monitoringId) {
        const res = await apiRequest<{ monitoring: MonitoringFull }>(
          `/monitoring/${monitoringId}`,
          { method: 'PUT', body: JSON.stringify(payload) }
        );
        savedMonitoring = res.monitoring;
      } else {
        const res = await apiRequest<{ monitoring: MonitoringFull }>('/monitoring', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        savedMonitoring = res.monitoring;

        // Upload any queued files per aspect
        for (const a of aspects) {
          if (a.pendingFiles.length === 0) continue;
          const detailMatch = savedMonitoring.details.find(
            (d) => d.aspect_number === a.aspect_number
          );
          if (!detailMatch) continue;
          for (const pf of a.pendingFiles) {
            const fd = new FormData();
            fd.append('file', pf.file);
            if (pf.caption) fd.append('caption', pf.caption);
            await apiRequest(`/details/${detailMatch.id}/evidence`, {
              method: 'POST',
              body: fd,
            });
          }
        }
      }

      if (afterSave === 'word') {
        await downloadImportTemplate(savedMonitoring.id);
      }
      onSaved(savedMonitoring.id, afterSave);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pemantauan.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitMonitoring('detail');
  }

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
        Memuat instrumen pemantauan akademik...
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
            aria-label="Kembali"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {isEditing ? 'Edit Pemantauan Akademik' : 'Formulir Pemantauan Akademik Baru'}
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Observasi tujuh aspek Pembelajaran Mendalam (PM) dan Koding & Kecerdasan Artifisial
              (KKA) tanpa skor penghakiman.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitMonitoring('word')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-sm font-medium cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#15803D]" />
            <span>Simpan &amp; Unduh Word</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitMonitoring('pdf')}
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

      {/* Identitas Pelaksanaan Pemantauan */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-[#0F2942]">
            Identitas Sasaran & Konteks Pembelajaran
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Setiap sesi pemantauan terhubung dengan satu sekolah dan satu guru.
          </p>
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
              Guru yang Diamati <span className="text-red-600">*</span>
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
              Tanggal Pemantauan <span className="text-red-600">*</span>
            </label>
            <input
              type="date"
              required
              value={monitoringDate}
              onChange={(e) => setMonitoringDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Mata Pelajaran Diamati <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              value={subjectObserved}
              onChange={(e) => setSubjectObserved(e.target.value)}
              placeholder="Contoh: Informatika / IPAS"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Topik / Materi Pembelajaran
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Contoh: Algoritma Percabangan & Etika AI"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kelas</label>
              <input
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="VII-A"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Semester</label>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="w-full px-2 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tahun Ajar</label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Ringkasan Konteks Observasi Kelas (Opsional)
          </label>
          <textarea
            rows={2}
            value={generalNotes}
            onChange={(e) => setGeneralNotes(e.target.value)}
            placeholder="Catat situasi awal kelas, jumlah murid hadir, dan suasana pembelajaran..."
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
          />
        </div>
      </section>

      {/* Tujuh Aspek Pemantauan */}
      <div className="space-y-5">
        {aspects.map((aspect) => (
          <section
            key={aspect.aspect_number}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-[#0F2942]">
                  {String(aspect.aspect_number).padStart(2, '0')}. {aspect.aspect_name}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{aspect.focus_area}</p>
              </div>
              <div className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                Pemantik teramati: {aspect.guiding_questions_checked.length}/
                {aspect.guiding_questions.length}
              </div>
            </div>

            {/* Pertanyaan Pemantik */}
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2.5">
                Pertanyaan Pemantik Observasi (PM & KKA)
              </div>
              <div className="space-y-2">
                {aspect.guiding_questions.map((qText, idx) => {
                  const checked = aspect.guiding_questions_checked.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => toggleGuidingQuestion(aspect.aspect_number, idx)}
                      className={`w-full flex items-start gap-2.5 text-left p-2.5 rounded-lg transition-colors cursor-pointer ${
                        checked
                          ? 'bg-emerald-50/70 text-slate-900'
                          : 'bg-slate-50 hover:bg-slate-100/80 text-slate-700'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <span className="text-sm leading-snug">{qText}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Catatan Kritis & Rencana Perbaikan */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-4 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Catatan Kritis Pengawas / Kepala Sekolah
                </label>
                <textarea
                  rows={4}
                  value={aspect.critical_notes}
                  onChange={(e) =>
                    updateAspectField(aspect.aspect_number, 'critical_notes', e.target.value)
                  }
                  placeholder="Tuliskan temuan faktual, praktik baik yang terlihat, dan celah pembelajaran yang perlu diperkuat..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Rencana Perbaikan Kolaboratif
                </label>
                <textarea
                  rows={4}
                  value={aspect.improvement_plan}
                  onChange={(e) =>
                    updateAspectField(aspect.aspect_number, 'improvement_plan', e.target.value)
                  }
                  placeholder="Rumuskan langkah perbaikan konkret bersama guru beserta dukungan yang dibutuhkan..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
              </div>
            </div>

            {/* Bukti Empiris & Status Tindak Lanjut */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4 border-t border-slate-100">
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <label className="text-xs font-semibold text-slate-700">Bukti Empiris</label>
                  <select
                    value={aspect.has_evidence}
                    onChange={(e) =>
                      updateAspectField(
                        aspect.aspect_number,
                        'has_evidence',
                        e.target.value as EvidenceStatus
                      )
                    }
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  >
                    <option value="Belum Ada">Belum Ada</option>
                    <option value="Ada">Ada</option>
                  </select>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={captionDrafts[aspect.aspect_number] || ''}
                    onChange={(e) =>
                      setCaptionDrafts((prev) => ({
                        ...prev,
                        [aspect.aspect_number]: e.target.value,
                      }))
                    }
                    placeholder="Keterangan bukti (opsional)"
                    className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingAspect === aspect.aspect_number
                        ? 'Mengunggah...'
                        : 'Unggah Bukti'}
                    </span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx"
                      disabled={uploadingAspect === aspect.aspect_number}
                      onChange={(e) => {
                        handleFileSelect(aspect.aspect_number, e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
                <p className="text-[11px] text-slate-500">
                  Format: Foto (JPG/PNG/WEBP), PDF, DOC, atau DOCX. Maksimal 10 MB per berkas.
                </p>

                {(aspect.evidence.length > 0 || aspect.pendingFiles.length > 0) && (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {aspect.evidence.map((ev) => (
                      <li
                        key={ev.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {ev.file_type === 'image' ? (
                            <ImageIcon className="w-3.5 h-3.5 text-[#0F2942] shrink-0" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                          )}
                          <span className="truncate font-medium text-slate-800">
                            {ev.original_name}
                          </span>
                          {ev.caption && (
                            <span className="text-slate-400 truncate hidden sm:inline">
                              · {ev.caption}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(ev)}
                            className="p-1 rounded text-slate-600 hover:bg-slate-100"
                            title="Lihat Bukti"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteUploadedEvidence(aspect.aspect_number, ev.id)}
                            className="p-1 rounded text-red-600 hover:bg-red-50"
                            title="Hapus Bukti"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}

                    {aspect.pendingFiles.map((pf, idx) => (
                      <li
                        key={`pending-${idx}`}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-slate-50"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Paperclip className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="truncate text-slate-700">
                            {pf.file.name} (siap diunggah saat simpan)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removePendingFile(aspect.aspect_number, idx)}
                          className="p-1 rounded text-red-600 hover:bg-red-50 shrink-0"
                          title="Batalkan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="lg:col-span-6 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Status Tindak Lanjut
                    </label>
                    <select
                      value={aspect.follow_up_status}
                      onChange={(e) =>
                        updateAspectField(
                          aspect.aspect_number,
                          'follow_up_status',
                          e.target.value as FollowUpStatus
                        )
                      }
                      className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                    >
                      <option value="Belum Dilaksanakan">Belum Dilaksanakan</option>
                      <option value="Proses">Proses</option>
                      <option value="Selesai">Selesai</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tanggal Tindak Lanjut
                    </label>
                    <input
                      type="date"
                      value={aspect.follow_up_date}
                      onChange={(e) =>
                        updateAspectField(aspect.aspect_number, 'follow_up_date', e.target.value)
                      }
                      className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Catatan Realisasi Tindak Lanjut (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={aspect.action_notes}
                    onChange={(e) =>
                      updateAspectField(aspect.aspect_number, 'action_notes', e.target.value)
                    }
                    placeholder="Catat perkembangan implementasi perbaikan..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>
              </div>
            </div>
          </section>
        ))}
      </div>

      {/* Poin 5 & 6: Kesimpulan & Prioritas Masalah */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-[#0F2942]">
            Kesimpulan & Prioritas Masalah Satuan Pendidikan
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Sintesis temuan tujuh aspek untuk menentukan masalah dan prioritas pembenahan yang berdampak langsung pada murid.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              5. Kesimpulan berdasarkan temuan tersebut untuk menentukan masalah yang dihadapi satuan pendidikan
            </label>
            <textarea
              rows={3}
              value={conclusion}
              onChange={(e) => setConclusion(e.target.value)}
              placeholder="Tuliskan kesimpulan utama dan akar masalah yang dihadapi satuan pendidikan..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              6. Prioritas masalah yang perlu segera dibenahi agar implementasi PM dan KKA berdampak langsung pada murid
            </label>
            <textarea
              rows={3}
              value={priorityIssues}
              onChange={(e) => setPriorityIssues(e.target.value)}
              placeholder="Tuliskan prioritas masalah utama yang harus segera ditindaklanjuti..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
            />
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Batal
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void submitMonitoring('word')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-sm font-medium cursor-pointer"
        >
          <Download className="w-4 h-4 text-[#15803D]" />
          <span>Simpan &amp; Unduh Word (.docx)</span>
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void submitMonitoring('pdf')}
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
          <span>{saving ? 'Menyimpan...' : 'Simpan Pemantauan'}</span>
        </button>
      </div>

      <EvidencePreviewModal item={previewItem} onClose={() => setPreviewItem(null)} />
    </form>
  );
};
