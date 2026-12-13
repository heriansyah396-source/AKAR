import React, { useEffect, useState } from 'react';
import {
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { apiRequest, downloadImportTemplate } from '../api';
import type { MonitoringSummary, School, User } from '../types';
import { ImportExportModal } from './ImportExportModal';

interface MonitoringListViewProps {
  user: User;
  onCreateNew: () => void;
  onViewDetail: (id: number) => void;
  onEdit: (id: number) => void;
}

export const MonitoringListView: React.FC<MonitoringListViewProps> = ({
  user,
  onCreateNew,
  onViewDetail,
  onEdit,
}) => {
  const [records, setRecords] = useState<MonitoringSummary[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [schoolFilter, setSchoolFilter] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const canCreateOrEdit = user.role === 'pengawas' || user.role === 'kepala_sekolah';

  useEffect(() => {
    apiRequest<{ schools: School[] }>('/schools')
      .then((res) => setSchools(res.schools))
      .catch(() => {});
  }, []);

  async function loadRecords(search = query, sch = schoolFilter) {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search) params.set('q', search);
      if (sch) params.set('school_id', sch);
      const res = await apiRequest<{ monitoring: MonitoringSummary[] }>(
        `/monitoring?${params.toString()}`
      );
      setRecords(res.monitoring);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat pemantauan.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      loadRecords(query, schoolFilter);
    }, 180);
    return () => clearTimeout(timer);
  }, [query, schoolFilter]);

  async function handleDelete(item: MonitoringSummary) {
    try {
      await apiRequest(`/monitoring/${item.id}`, { method: 'DELETE' });
      await loadRecords(query, schoolFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pemantauan.');
    }
  }

  async function handleDownloadWord(id: number) {
    setDownloadingId(id);
    setError('');
    try {
      await downloadImportTemplate(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh dokumen Word.');
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pemantauan Akademik</h2>
          <p className="text-sm text-slate-600 mt-1">
            Catatan pengamatan tujuh aspek PM dan KKA, rencana perbaikan, bukti empiris, dan laporan.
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
              onClick={onCreateNew}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Pemantauan</span>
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
                placeholder="Cari sekolah, guru, mapel, atau topik..."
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
            Total: <span className="font-semibold text-slate-800">{records.length}</span> sesi
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border-b border-red-200 text-sm text-red-700">{error}</div>
        )}

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat data pemantauan...</div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center">
            <ClipboardCheck className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">Belum ada catatan pemantauan</p>
            <p className="text-xs text-slate-500 mt-1">
              {canCreateOrEdit
                ? 'Mulai observasi baru dengan memilih sekolah, guru, dan mengisi tujuh aspek PM & KKA.'
                : 'Belum ada hasil pemantauan untuk akun Anda.'}
            </p>
            {canCreateOrEdit && (
              <button
                type="button"
                onClick={onCreateNew}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Buat Pemantauan Pertama</span>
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
                  <th className="py-3 px-4">Mapel & Topik</th>
                  <th className="py-3 px-4 text-right">Bukti</th>
                  <th className="py-3 px-4 text-right">Tindak Lanjut</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {records.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {m.monitoring_date}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{m.teacher_name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{m.school_name}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-slate-800">{m.subject_observed}</div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate max-w-xs">
                        {m.topic || 'Tanpa topik spesifik'}
                        {m.class_name ? ` · Kelas ${m.class_name}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                      {m.evidence_count}/7 aspek
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span
                        className={
                          m.follow_up_done_count === 7
                            ? 'text-[#15803D] font-semibold'
                            : 'text-amber-700 font-medium'
                        }
                      >
                        {m.follow_up_done_count}/7 selesai
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onViewDetail(m.id)}
                          title="Detail & Laporan PDF"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Detail / PDF</span>
                        </button>
                        <button
                          type="button"
                          disabled={downloadingId === m.id}
                          onClick={() => handleDownloadWord(m.id)}
                          title="Unduh Word (.docx)"
                          className="p-1.5 rounded-md border border-slate-200 text-[#15803D] hover:bg-emerald-50 disabled:opacity-60 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {canCreateOrEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => onEdit(m.id)}
                              title="Edit Pemantauan"
                              className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(m)}
                              title="Hapus Pemantauan"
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

      <ImportExportModal
        open={importOpen}
        user={user}
        onClose={() => setImportOpen(false)}
        onImported={() => loadRecords(query, schoolFilter)}
      />
    </div>
  );
};
