import React, { useEffect, useState } from 'react';
import { ClipboardPlus, Pencil, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { apiRequest } from '../api';
import type { School, Teacher, User } from '../types';

interface TeachersViewProps {
  user: User;
  initialSchoolFilter?: number | null;
  onCreateMonitoringForTeacher: (schoolId: number, teacherId: number) => void;
}

export const TeachersView: React.FC<TeachersViewProps> = ({
  user,
  initialSchoolFilter = null,
  onCreateMonitoringForTeacher,
}) => {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [schoolFilter, setSchoolFilter] = useState<string>(
    initialSchoolFilter ? String(initialSchoolFilter) : ''
  );
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [schoolId, setSchoolId] = useState('');
  const [nip, setNip] = useState('');
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  const canManage = user.role === 'pengawas' || user.role === 'kepala_sekolah';

  useEffect(() => {
    if (initialSchoolFilter) {
      setSchoolFilter(String(initialSchoolFilter));
    }
  }, [initialSchoolFilter]);

  useEffect(() => {
    apiRequest<{ schools: School[] }>('/schools')
      .then((res) => setSchools(res.schools))
      .catch(() => {});
  }, []);

  async function loadTeachers(search = query, sch = schoolFilter) {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search) params.set('q', search);
      if (sch) params.set('school_id', sch);
      const res = await apiRequest<{ teachers: Teacher[] }>(`/teachers?${params.toString()}`);
      setTeachers(res.teachers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data guru.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      loadTeachers(query, schoolFilter);
    }, 180);
    return () => clearTimeout(timer);
  }, [query, schoolFilter]);

  function openCreateModal() {
    setEditing(null);
    setSchoolId(
      user.role === 'kepala_sekolah' && user.school_id
        ? String(user.school_id)
        : schoolFilter || (schools[0] ? String(schools[0].id) : '')
    );
    setNip('');
    setName('');
    setSubject('');
    setGradeLevel('');
    setEmail('');
    setPhone('');
    setFormError('');
    setModalOpen(true);
  }

  function openEditModal(t: Teacher) {
    setEditing(t);
    setSchoolId(String(t.school_id));
    setNip(t.nip);
    setName(t.name);
    setSubject(t.subject);
    setGradeLevel(t.grade_level);
    setEmail(t.email);
    setPhone(t.phone);
    setFormError('');
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!schoolId || !name.trim() || !subject.trim()) {
      setFormError('Sekolah, nama guru, dan mata pelajaran wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        school_id: Number(schoolId),
        nip: nip.trim(),
        name: name.trim(),
        subject: subject.trim(),
        grade_level: gradeLevel.trim(),
        email: email.trim(),
        phone: phone.trim(),
      };
      if (editing) {
        await apiRequest(`/teachers/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/teachers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadTeachers(query, schoolFilter);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data guru.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(t: Teacher) {
    try {
      await apiRequest(`/teachers/${t.id}`, { method: 'DELETE' });
      await loadTeachers(query, schoolFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data guru.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Data Guru</h2>
          <p className="text-sm text-slate-600 mt-1">
            Daftar guru yang terhubung dengan satuan pendidikan untuk pelaksanaan supervisi PM dan KKA.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            disabled={schools.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2942] hover:bg-[#163859] disabled:opacity-50 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Guru</span>
          </button>
        )}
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
                placeholder="Cari nama guru, NIP, atau mapel..."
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
            Total ditampilkan: <span className="font-semibold text-slate-800">{teachers.length}</span>{' '}
            guru
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border-b border-red-200 text-sm text-red-700">{error}</div>
        )}

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat data guru...</div>
        ) : teachers.length === 0 ? (
          <div className="p-10 text-center">
            <Users className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">Belum ada data guru</p>
            <p className="text-xs text-slate-500 mt-1">
              {schools.length === 0
                ? 'Tambahkan data sekolah terlebih dahulu sebelum mendaftarkan guru.'
                : canManage
                ? 'Tambahkan guru agar Anda dapat membuat jadwal dan instrumen pemantauan.'
                : 'Belum ada profil guru yang terhubung ke akun Anda.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nama Guru & NIP</th>
                  <th className="py-3 px-4">Sekolah</th>
                  <th className="py-3 px-4">Mata Pelajaran / Kelas</th>
                  <th className="py-3 px-4 text-right">Pemantauan</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {teachers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{t.name}</div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {t.nip ? `NIP ${t.nip}` : 'Tanpa NIP'}
                        {t.email ? ` · ${t.email}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">{t.school_name}</td>
                    <td className="py-3.5 px-4 text-slate-700">
                      <div>{t.subject}</div>
                      {t.grade_level && (
                        <div className="text-xs text-slate-500 mt-0.5">Kelas {t.grade_level}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800">
                      {t.monitoring_count}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => onCreateMonitoringForTeacher(t.school_id, t.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium whitespace-nowrap cursor-pointer"
                            >
                              <ClipboardPlus className="w-3.5 h-3.5" />
                              <span>Pantau</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(t)}
                              title="Edit Guru"
                              className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(t)}
                              title="Hapus Guru"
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? 'Edit Data Guru' : 'Tambah Data Guru'}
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

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Sekolah <span className="text-red-600">*</span>
                </label>
                <select
                  required
                  value={schoolId}
                  disabled={user.role === 'kepala_sekolah'}
                  onChange={(e) => setSchoolId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                >
                  <option value="">Pilih Sekolah</option>
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Lengkap Guru <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Budi Santoso, S.Pd."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">NIP</label>
                  <input
                    type="text"
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    placeholder="198801152014021002"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mata Pelajaran <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Informatika / Matematika / IPAS"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kelas / Fase
                  </label>
                  <input
                    type="text"
                    value={gradeLevel}
                    onChange={(e) => setGradeLevel(e.target.value)}
                    placeholder="Contoh: VII / Fase D"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email Guru
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="guru@sekolah.sch.id"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nomor Telepon
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812..."
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>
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
                  {saving ? 'Menyimpan...' : 'Simpan Guru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
