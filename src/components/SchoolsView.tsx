import React, { useEffect, useState } from 'react';
import { Building2, ClipboardPlus, Pencil, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { apiRequest } from '../api';
import type { School, User } from '../types';

interface SchoolsViewProps {
  user: User;
  onSelectSchoolTeachers: (schoolId: number) => void;
  onCreateMonitoringForSchool: (schoolId: number) => void;
}

const LEVELS = ['SD', 'SMP', 'SMA', 'SMK', 'MI', 'MTs', 'MA'];

export const SchoolsView: React.FC<SchoolsViewProps> = ({
  user,
  onSelectSchoolTeachers,
  onCreateMonitoringForSchool,
}) => {
  const [schools, setSchools] = useState<School[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<School | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [npsn, setNpsn] = useState('');
  const [name, setName] = useState('');
  const [level, setLevel] = useState('SD');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('');
  const [principalName, setPrincipalName] = useState('');
  const [phone, setPhone] = useState('');

  const canCreateOrDelete = user.role === 'pengawas';
  const canEdit = user.role === 'pengawas' || user.role === 'kepala_sekolah';

  async function loadSchools(search = query) {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ schools: School[] }>(
        `/schools?q=${encodeURIComponent(search)}`
      );
      setSchools(res.schools);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data sekolah.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      loadSchools(query);
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  function openCreateModal() {
    setEditing(null);
    setNpsn('');
    setName('');
    setLevel('SD');
    setAddress('');
    setDistrict('');
    setPrincipalName('');
    setPhone('');
    setFormError('');
    setModalOpen(true);
  }

  function openEditModal(school: School) {
    setEditing(school);
    setNpsn(school.npsn);
    setName(school.name);
    setLevel(school.level);
    setAddress(school.address);
    setDistrict(school.district);
    setPrincipalName(school.principal_name);
    setPhone(school.phone);
    setFormError('');
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!npsn.trim() || !name.trim() || !address.trim()) {
      setFormError('NPSN, nama sekolah, dan alamat wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        npsn: npsn.trim(),
        name: name.trim(),
        level,
        address: address.trim(),
        district: district.trim(),
        principal_name: principalName.trim(),
        phone: phone.trim(),
      };
      if (editing) {
        await apiRequest(`/schools/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/schools', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadSchools(query);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data sekolah.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(school: School) {
    try {
      await apiRequest(`/schools/${school.id}`, { method: 'DELETE' });
      await loadSchools(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data sekolah.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Data Sekolah Binaan</h2>
          <p className="text-sm text-slate-600 mt-1">
            Kelola daftar satuan pendidikan yang menjadi sasaran pemantauan PM dan KKA.
          </p>
        </div>
        {canCreateOrDelete && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2942] hover:bg-[#163859] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Sekolah</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama sekolah, NPSN, atau kecamatan..."
              className="w-full pl-10 pr-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
            />
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            Total ditampilkan: <span className="font-semibold text-slate-800">{schools.length}</span>{' '}
            sekolah
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border-b border-red-200 text-sm text-red-700">{error}</div>
        )}

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat data sekolah...</div>
        ) : schools.length === 0 ? (
          <div className="p-10 text-center">
            <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">Belum ada data sekolah</p>
            <p className="text-xs text-slate-500 mt-1">
              {canCreateOrDelete
                ? 'Tambahkan sekolah pertama untuk mulai mendaftarkan guru dan melakukan pemantauan.'
                : 'Belum ada sekolah yang ditautkan ke akun Anda.'}
            </p>
            {canCreateOrDelete && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Sekolah Pertama</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">NPSN</th>
                  <th className="py-3 px-4">Sekolah & Alamat</th>
                  <th className="py-3 px-4">Kepala Sekolah</th>
                  <th className="py-3 px-4 text-right">Guru</th>
                  <th className="py-3 px-4 text-right">Pemantauan</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {schools.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {s.npsn}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">
                        {s.name}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {s.level}
                        {s.district ? ` · Kec. ${s.district}` : ''} · {s.address}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      <div>{s.principal_name || '—'}</div>
                      {s.phone && (
                        <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                          {s.phone}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800">
                      {s.teacher_count}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800">
                      {s.monitoring_count}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectSchoolTeachers(s.id)}
                          title="Lihat Data Guru"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>Guru</span>
                        </button>
                        {(user.role === 'pengawas' || user.role === 'kepala_sekolah') && (
                          <button
                            type="button"
                            onClick={() => onCreateMonitoringForSchool(s.id)}
                            title="Buat Pemantauan"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium whitespace-nowrap cursor-pointer"
                          >
                            <ClipboardPlus className="w-3.5 h-3.5" />
                            <span>Pantau</span>
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            title="Edit Sekolah"
                            className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canCreateOrDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(s)}
                            title="Hapus Sekolah"
                            className="p-1.5 rounded-md border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? 'Edit Data Sekolah' : 'Tambah Data Sekolah'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    NPSN <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={npsn}
                    onChange={(e) => setNpsn(e.target.value)}
                    placeholder="20219876"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jenjang <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  >
                    {LEVELS.map((lv) => (
                      <option key={lv} value={lv}>
                        {lv}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Sekolah <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: SMP Negeri 1 Harapan"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Alamat Lengkap <span className="text-red-600">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Jl. Pendidikan No. 12..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kecamatan
                  </label>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="Contoh: Sukajadi"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Telepon Sekolah
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="022-7201234"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Kepala Sekolah
                </label>
                <input
                  type="text"
                  value={principalName}
                  onChange={(e) => setPrincipalName(e.target.value)}
                  placeholder="Contoh: Hj. Siti Aminah, M.Pd."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#0F2942] hover:bg-[#163859] disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Sekolah'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
