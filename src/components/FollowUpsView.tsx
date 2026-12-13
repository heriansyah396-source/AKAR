import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  ListChecks,
  Pencil,
  Search,
  X,
} from 'lucide-react';
import { apiRequest } from '../api';
import type { FollowUpRow, FollowUpStatus, School, User } from '../types';
import { ImportExportModal } from './ImportExportModal';

interface FollowUpsViewProps {
  user: User;
  onOpenMonitoring: (monitoringId: number) => void;
}

const STATUS_TABS: Array<{ label: string; value: string }> = [
  { label: 'Semua Status', value: '' },
  { label: 'Belum Dilaksanakan', value: 'Belum Dilaksanakan' },
  { label: 'Proses', value: 'Proses' },
  { label: 'Selesai', value: 'Selesai' },
];

export const FollowUpsView: React.FC<FollowUpsViewProps> = ({ user, onOpenMonitoring }) => {
  const [items, setItems] = useState<FollowUpRow[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [importOpen, setImportOpen] = useState(false);

  const [editingRow, setEditingRow] = useState<FollowUpRow | null>(null);
  const [editStatus, setEditStatus] = useState<FollowUpStatus>('Belum Dilaksanakan');
  const [editDate, setEditDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{ schools: School[] }>('/schools')
      .then((res) => setSchools(res.schools))
      .catch(() => {});
  }, []);

  async function loadFollowUps() {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (schoolFilter) params.set('school_id', schoolFilter);
      if (query) params.set('q', query);
      const res = await apiRequest<{ followUps: FollowUpRow[] }>(
        `/follow-ups?${params.toString()}`
      );
      setItems(res.followUps);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar tindak lanjut.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFollowUps();
    }, 180);
    return () => clearTimeout(timer);
  }, [statusFilter, schoolFilter, query]);

  function openEdit(row: FollowUpRow) {
    setEditingRow(row);
    setEditStatus(row.status);
    setEditDate(row.follow_up_date || new Date().toISOString().slice(0, 10));
    setEditNotes(row.action_notes || '');
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRow) return;
    setSaving(true);
    setError('');
    try {
      await apiRequest(`/details/${editingRow.monitoring_detail_id}/follow-up`, {
        method: 'PUT',
        body: JSON.stringify({
          status: editStatus,
          follow_up_date: editDate,
          action_notes: editNotes.trim(),
        }),
      });
      setEditingRow(null);
      await loadFollowUps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan tindak lanjut.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pemantauan Tindak Lanjut</h2>
          <p className="text-sm text-slate-600 mt-1">
            Pantau realisasi rencana perbaikan pada setiap aspek PM dan KKA secara berkala.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setImportOpen(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileText className="w-4 h-4 text-[#15803D]" />
          <span>Format & Impor Word (.docx)</span>
        </button>
      </div>

      {/* Interactive Segmented Status Filter */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-lg w-fit">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.value;
          return (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white text-[#0F2942] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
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
                placeholder="Cari sekolah, guru, aspek, atau rencana..."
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
            Total item: <span className="font-semibold text-slate-800">{items.length}</span>
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border-b border-red-200 text-sm text-red-700">{error}</div>
        )}

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat tindak lanjut...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center">
            <ListChecks className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">
              Belum ada data tindak lanjut pada filter ini
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Item tindak lanjut otomatis terbentuk ketika pemantauan tujuh aspek dibuat.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Guru & Sekolah</th>
                  <th className="py-3 px-4">Aspek & Rencana Perbaikan</th>
                  <th className="py-3 px-4">Bukti</th>
                  <th className="py-3 px-4">Status & Tanggal</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {items.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 align-top">
                      <div className="font-semibold text-slate-900">{row.teacher_name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{row.school_name}</div>
                      <div className="text-xs font-mono tabular-nums text-slate-400 mt-0.5">
                        Obs: {row.monitoring_date}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top max-w-md">
                      <div className="font-semibold text-[#0F2942] text-xs">
                        {String(row.aspect_number).padStart(2, '0')}. {row.aspect_name}
                      </div>
                      <p className="text-xs text-slate-700 mt-1 line-clamp-2">
                        {row.improvement_plan || 'Belum ada rencana perbaikan tertulis.'}
                      </p>
                      {row.action_notes && (
                        <p className="text-xs text-slate-500 mt-1">
                          Realisasi: {row.action_notes}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top text-xs whitespace-nowrap">
                      <div className="font-medium text-slate-800">{row.has_evidence}</div>
                      <div className="text-slate-500 font-mono tabular-nums mt-0.5">
                        {row.evidence_count} berkas
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      <div
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          row.status === 'Selesai'
                            ? 'text-[#15803D]'
                            : row.status === 'Proses'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {row.status === 'Selesai' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{row.status}</span>
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                        {row.follow_up_date || 'Belum dijadwalkan'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0F2942] hover:bg-[#163859] text-white text-xs font-medium whitespace-nowrap cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Perbarui</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenMonitoring(row.monitoring_id)}
                          title="Lihat Laporan Pemantauan"
                          className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editingRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Perbarui Tindak Lanjut</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingRow.teacher_name} · Aspek {editingRow.aspect_number}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                <div className="font-semibold text-slate-900">{editingRow.aspect_name}</div>
                <p>
                  Rencana perbaikan: {editingRow.improvement_plan || 'Belum dicatat.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Status Tindak Lanjut
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as FollowUpStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  >
                    <option value="Belum Dilaksanakan">Belum Dilaksanakan</option>
                    <option value="Proses">Proses</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tanggal Tindak Lanjut
                  </label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Catatan Realisasi / Refleksi Perbaikan
                </label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Jelaskan tindakan perbaikan yang sudah dilakukan dan dampaknya di kelas..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Tindak Lanjut'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ImportExportModal
        open={importOpen}
        user={user}
        onClose={() => setImportOpen(false)}
        onImported={loadFollowUps}
      />
    </div>
  );
};
