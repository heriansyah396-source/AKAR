import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Pencil,
  Printer,
  Sprout,
  Upload,
} from 'lucide-react';
import {
  getMonitoring,
  updateFollowUp,
  uploadMonitoringEvidence,
} from '../services/firestoreService';
import { downloadMonitoringDocx } from '../utils/wordDocx';
import type { EvidenceItem, FollowUpStatus, MonitoringFull, User } from '../types';
import { EvidencePreviewModal } from './EvidenceModal';
import { ImportExportModal } from './ImportExportModal';

interface MonitoringDetailReportViewProps {
  user: User;
  monitoringId: string;
  autoPrint?: boolean;
  onBack: () => void;
  onEdit: (id: string) => void;
}

export const MonitoringDetailReportView: React.FC<MonitoringDetailReportViewProps> = ({
  user,
  monitoringId,
  autoPrint = false,
  onBack,
  onEdit,
}) => {
  const [data, setData] = useState<MonitoringFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [previewItem, setPreviewItem] = useState<EvidenceItem | null>(null);
  const [savingDetailId, setSavingDetailId] = useState<string | null>(null);
  const [uploadingDetailId, setUploadingDetailId] = useState<string | null>(null);
  const [downloadingWord, setDownloadingWord] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const canEdit = user.role === 'pengawas' || user.role === 'kepala_sekolah';

  async function loadDetail() {
    setLoading(true);
    setError('');
    try {
      const res = await getMonitoring(monitoringId);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail pemantauan.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDetail();
  }, [monitoringId]);

  useEffect(() => {
    if (autoPrint && data && !loading) {
      const timer = setTimeout(() => window.print(), 250);
      return () => clearTimeout(timer);
    }
  }, [autoPrint, data, loading]);

  async function handleDownloadWord() {
    if (!data) return;
    setDownloadingWord(true);
    setError('');
    try {
      await downloadMonitoringDocx({ monitoring: data, user });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh dokumen Word.');
    } finally {
      setDownloadingWord(false);
    }
  }

  async function handleQuickFollowUpUpdate(
    detailId: string,
    aspectNumber: number,
    status: FollowUpStatus,
    followUpDate: string,
    actionNotes: string
  ) {
    if (!data) return;
    setSavingDetailId(detailId);
    try {
      await updateFollowUp(data.id, aspectNumber, {
        status,
        follow_up_date: followUpDate,
        action_notes: actionNotes,
      });
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui tindak lanjut.');
    } finally {
      setSavingDetailId(null);
    }
  }

  async function handleQuickUpload(
    detailId: string,
    aspectNumber: number,
    fileList: FileList | null
  ) {
    if (!data || !fileList || fileList.length === 0) return;
    setUploadingDetailId(detailId);
    setError('');
    try {
      await uploadMonitoringEvidence(user, data.id, aspectNumber, fileList[0], '');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah bukti.');
    } finally {
      setUploadingDetailId(null);
    }
  }

  function handlePrintPdf() {
    window.print();
  }

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
        Memuat laporan pemantauan...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <p className="text-sm text-red-600">{error || 'Data tidak ditemukan.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 cursor-pointer"
        >
          Kembali
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Action bar (hidden when printing) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Laporan Hasil Pemantauan Akademik
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {data.school_name} · {data.teacher_name} · {data.monitoring_date}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#0F2942]" />
            <span>Format &amp; Impor Word</span>
          </button>
          <button
            type="button"
            disabled={downloadingWord}
            onClick={handleDownloadWord}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-sm font-medium text-slate-700 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#15803D]" />
            <span>{downloadingWord ? 'Menyiapkan...' : 'Unduh Word (.docx)'}</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => onEdit(data.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 cursor-pointer"
            >
              <Pencil className="w-4 h-4" />
              <span>Edit Instrumen</span>
            </button>
          )}
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2942] hover:bg-[#163859] text-white text-sm font-semibold cursor-pointer"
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

      {/* Printable Formal Report Surface */}
      <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 print:border-0 print:p-0 space-y-8">
        {/* Formal Kop / Header */}
        <header className="border-b-2 border-[#0F2942] pb-5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-lg bg-[#0F2942] flex items-center justify-center shrink-0">
              <Sprout className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <div className="text-xs font-semibold tracking-wide text-[#15803D]">
                INSTRUMEN SUPERVISI AKADEMIK AKAR (AKTIF, KONTEKSTUAL, APLIKATIF, REFLEKTIF)
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#0F2942] mt-0.5">
                Laporan Pemantauan Pembelajaran Mendalam & KKA
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Menguatkan Akar Pembelajaran, Menumbuhkan Dampak pada Murid.
              </p>
            </div>
          </div>
          <div className="text-right text-xs font-mono tabular-nums text-slate-600 shrink-0">
            <div>ID {data.id.slice(0, 8).toUpperCase()}</div>
            <div className="mt-0.5">{data.monitoring_date}</div>
          </div>
        </header>

        {/* Identity Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm border-b border-slate-200 pb-6">
          <dl className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <dt className="text-slate-500">Sekolah</dt>
              <dd className="col-span-2 font-semibold text-slate-900">
                {data.school_name} ({data.school_level})
              </dd>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <dt className="text-slate-500">NPSN</dt>
              <dd className="col-span-2 font-mono tabular-nums text-slate-800">{data.school_npsn}</dd>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <dt className="text-slate-500">Kepala Sekolah</dt>
              <dd className="col-span-2 text-slate-800">{data.principal_name || '—'}</dd>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <dt className="text-slate-500">Alamat</dt>
              <dd className="col-span-2 text-slate-700">{data.school_address}</dd>
            </div>
          </dl>

          <dl className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <dt className="text-slate-500">Nama Guru</dt>
              <dd className="col-span-2 font-semibold text-slate-900">{data.teacher_name}</dd>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <dt className="text-slate-500">NIP Guru</dt>
              <dd className="col-span-2 font-mono tabular-nums text-slate-800">
                {data.teacher_nip || '—'}
              </dd>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <dt className="text-slate-500">Mapel / Kelas</dt>
              <dd className="col-span-2 text-slate-800">
                {data.subject_observed}
                {data.class_name ? ` · Kelas ${data.class_name}` : ''}
              </dd>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <dt className="text-slate-500">Topik & Periode</dt>
              <dd className="col-span-2 text-slate-700">
                {data.topic || '—'} · Sem. {data.semester} {data.academic_year}
              </dd>
            </div>
          </dl>
        </section>

        {data.general_notes && (
          <section className="text-sm bg-slate-50 p-4 rounded-lg border border-slate-200">
            <div className="text-xs font-semibold text-slate-700 mb-1">
              Konteks Umum Observasi Kelas
            </div>
            <p className="text-slate-700 whitespace-pre-line">{data.general_notes}</p>
          </section>
        )}

        {/* 7 Aspects Detail */}
        <section className="space-y-5">
          <h2 className="text-base font-bold text-[#0F2942]">
            Hasil Observasi Tujuh Aspek Pembelajaran Mendalam & KKA
          </h2>

          <div className="space-y-4">
            {data.details.map((d) => {
              const statusColor =
                d.follow_up.status === 'Selesai'
                  ? 'text-[#15803D]'
                  : d.follow_up.status === 'Proses'
                  ? 'text-amber-700'
                  : 'text-slate-600';

              return (
                <div
                  key={d.id}
                  className="border border-slate-200 rounded-xl p-5 space-y-4 print-break-inside-avoid"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <h3 className="text-sm font-bold text-[#0F2942]">
                      {String(d.aspect_number).padStart(2, '0')}. {d.aspect_name}
                    </h3>
                    <div className="flex items-center gap-3 text-xs whitespace-nowrap shrink-0">
                      <span className="text-slate-600">
                        Bukti: <strong className="text-slate-900">{d.has_evidence}</strong>
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className={`inline-flex items-center gap-1 font-semibold ${statusColor}`}>
                        {d.follow_up.status === 'Selesai' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{d.follow_up.status}</span>
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div>
                      <div className="text-xs font-semibold text-slate-500 mb-1">
                        Catatan Kritis
                      </div>
                      <p className="text-slate-800 whitespace-pre-line leading-relaxed">
                        {d.critical_notes || 'Belum ada catatan kritis.'}
                      </p>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-500 mb-1">
                        Rencana Perbaikan
                      </div>
                      <p className="text-slate-800 whitespace-pre-line leading-relaxed">
                        {d.improvement_plan || 'Belum ada rencana perbaikan.'}
                      </p>
                    </div>
                  </div>

                  {/* Evidence List */}
                  <div className="pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-slate-600">
                        Lampiran Bukti Empiris ({d.evidence.length})
                      </span>
                      <label className="no-print inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>
                          {uploadingDetailId === d.id ? 'Mengunggah...' : 'Tambah Bukti'}
                        </span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx"
                          disabled={uploadingDetailId === d.id}
                          onChange={(e) => {
                            void handleQuickUpload(d.id, d.aspect_number, e.target.files);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {d.evidence_notes && (
                      <p className="text-xs text-slate-700 mb-2">
                        Catatan bukti empiris: {d.evidence_notes}
                      </p>
                    )}

                    {d.evidence.length === 0 ? (
                      <p className="text-xs text-slate-400">Tidak ada berkas terlampir.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {d.evidence.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => setPreviewItem(ev)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs text-slate-800 cursor-pointer"
                          >
                            {ev.file_type === 'image' ? (
                              <ImageIcon className="w-3.5 h-3.5 text-[#0F2942]" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-[#15803D]" />
                            )}
                            <span className="max-w-[200px] truncate">{ev.original_name}</span>
                            <Eye className="w-3 h-3 text-slate-400 no-print" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Follow-up Summary & Inline Quick Update */}
                  <div className="pt-3 border-t border-slate-100 text-xs text-slate-600">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-700">Tindak Lanjut:</span>{' '}
                        {d.follow_up.action_notes || 'Belum ada catatan realisasi.'}
                        {d.follow_up.follow_up_date && (
                          <span className="font-mono tabular-nums text-slate-500">
                            {' '}
                            · Target/Realisasi: {d.follow_up.follow_up_date}
                          </span>
                        )}
                      </div>

                      <div className="no-print flex items-center gap-2 shrink-0">
                        <select
                          aria-label={`Ubah status tindak lanjut aspek ${d.aspect_number}`}
                          disabled={savingDetailId === d.id}
                          value={d.follow_up.status}
                          onChange={(e) =>
                            void handleQuickFollowUpUpdate(
                              d.id,
                              d.aspect_number,
                              e.target.value as FollowUpStatus,
                              d.follow_up.follow_up_date || new Date().toISOString().slice(0, 10),
                              d.follow_up.action_notes
                            )
                          }
                          className="px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-800"
                        >
                          <option value="Belum Dilaksanakan">Belum Dilaksanakan</option>
                          <option value="Proses">Proses</option>
                          <option value="Selesai">Selesai</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {(data.conclusion || data.priority_issues) && (
          <section className="space-y-4 pt-2 print-break-inside-avoid">
            <div className="border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="text-xs font-bold text-[#0F2942]">
                5. Kesimpulan Berdasarkan Temuan (Masalah yang Dihadapi Satuan Pendidikan)
              </div>
              <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                {data.conclusion || 'Belum ada kesimpulan.'}
              </p>
            </div>

            <div className="border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="text-xs font-bold text-[#0F2942]">
                6. Prioritas Masalah yang Perlu Segera Dibenahi (Dampak Langsung pada Murid)
              </div>
              <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                {data.priority_issues || 'Belum ada prioritas masalah.'}
              </p>
            </div>
          </section>
        )}

        {/* Formal Signature Block for Print/PDF */}
        <section className="pt-8 border-t border-slate-200 grid grid-cols-2 gap-8 text-sm print-break-inside-avoid">
          <div>
            <div className="text-slate-600">Guru yang Diamati,</div>
            <div className="h-16" />
            <div className="font-bold text-slate-900 underline underline-offset-4">
              {data.teacher_name}
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
              NIP. {data.teacher_nip || '—'}
            </div>
          </div>

          <div className="text-right">
            <div className="text-slate-600">
              Observer ({data.supervisor_role === 'pengawas' ? 'Pengawas Sekolah' : 'Kepala Sekolah'}),
            </div>
            <div className="h-16" />
            <div className="font-bold text-slate-900 underline underline-offset-4">
              {data.supervisor_name}
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
              NIP. {data.supervisor_nip || '—'}
            </div>
          </div>
        </section>

        <footer className="pt-4 border-t border-slate-100 text-center text-[11px] text-slate-400">
          Instrumen AKAR (Aktif, Kontekstual, Aplikatif, dan Reflektif) · Dikembangkan oleh Heriansyah, S.Si., S.Pd., M.Pd.
        </footer>
      </article>

      <EvidencePreviewModal item={previewItem} onClose={() => setPreviewItem(null)} />
      <ImportExportModal
        open={importOpen}
        user={user}
        monitoringId={data.id}
        onClose={() => setImportOpen(false)}
        onImported={loadDetail}
      />
    </div>
  );
};
