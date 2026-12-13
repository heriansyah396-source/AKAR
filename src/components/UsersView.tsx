import React, { useEffect, useState } from 'react';
import { Plus, Trash2, UserCog, X } from 'lucide-react';
import { apiRequest } from '../api';
import { ROLE_LABELS, type School, type Teacher, type User, type UserRole } from '../types';

interface UsersViewProps {
  currentUser: User;
}

export const UsersView: React.FC<UsersViewProps> = ({ currentUser }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [nip, setNip] = useState('');
  const [role, setRole] = useState<UserRole>('kepala_sekolah');
  const [schoolId, setSchoolId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [password, setPassword] = useState('');

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [uRes, sRes, tRes] = await Promise.all([
        apiRequest<{ users: User[] }>('/users'),
        apiRequest<{ schools: School[] }>('/schools'),
        apiRequest<{ teachers: Teacher[] }>('/teachers'),
      ]);
      setUsers(uRes.users);
      setSchools(sRes.schools);
      setTeachers(tRes.teachers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data pengguna.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function openModal() {
    setName('');
    setEmail('');
    setNip('');
    setRole('kepala_sekolah');
    setSchoolId(schools[0] ? String(schools[0].id) : '');
    setTeacherId('');
    setPassword('');
    setFormError('');
    setModalOpen(true);
  }

  const teachersInSelectedSchool = teachers.filter(
    (t) => String(t.school_id) === schoolId
  );

  function handleSelectTeacherLink(tId: string) {
    setTeacherId(tId);
    const found = teachers.find((t) => String(t.id) === tId);
    if (found) {
      if (!name) setName(found.name);
      if (!email && found.email) setEmail(found.email);
      if (!nip && found.nip) setNip(found.nip);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!name.trim() || !email.trim() || password.length < 8) {
      setFormError('Nama, email valid, dan kata sandi minimal 8 karakter wajib diisi.');
      return;
    }
    if ((role === 'kepala_sekolah' || role === 'guru') && !schoolId) {
      setFormError('Pilih sekolah untuk akun Kepala Sekolah atau Guru.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          nip: nip.trim(),
          role,
          school_id: role === 'pengawas' ? null : Number(schoolId),
          teacher_id: role === 'guru' && teacherId ? Number(teacherId) : null,
          password,
        }),
      });
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal membuat akun pengguna.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(u: User) {
    try {
      await apiRequest(`/users/${u.id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pengguna.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pengguna & Hak Akses</h2>
          <p className="text-sm text-slate-600 mt-1">
            Kelola akun Pengawas Sekolah, Kepala Sekolah, dan Guru sesuai kewenangan akses data.
          </p>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2942] hover:bg-[#163859] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Akun</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat daftar pengguna...</div>
        ) : users.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            <UserCog className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            Belum ada akun terdaftar.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nama & Email</th>
                  <th className="py-3 px-4">Peran</th>
                  <th className="py-3 px-4">Sekolah Terkait</th>
                  <th className="py-3 px-4">NIP</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{u.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{u.email}</div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">{ROLE_LABELS[u.role]}</td>
                    <td className="py-3.5 px-4 text-slate-700">
                      {u.school_name || (u.role === 'pengawas' ? 'Semua Sekolah Binaan' : '—')}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-slate-600">
                      {u.nip || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {u.id !== currentUser.id ? (
                        <button
                          type="button"
                          onClick={() => handleDelete(u)}
                          title="Hapus Akun"
                          className="p-1.5 rounded-md border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Akun aktif</span>
                      )}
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
              <h3 className="text-base font-bold text-slate-900">Tambah Akun Pengguna</h3>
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
                    Peran Pengguna <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  >
                    <option value="kepala_sekolah">Kepala Sekolah</option>
                    <option value="guru">Guru</option>
                    <option value="pengawas">Pengawas Sekolah</option>
                  </select>
                </div>

                {role !== 'pengawas' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Sekolah <span className="text-red-600">*</span>
                    </label>
                    <select
                      required
                      value={schoolId}
                      onChange={(e) => {
                        setSchoolId(e.target.value);
                        setTeacherId('');
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                    >
                      <option value="">Pilih Sekolah</option>
                      {schools.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {role === 'guru' && schoolId && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tautkan ke Data Guru (Opsional)
                  </label>
                  <select
                    value={teacherId}
                    onChange={(e) => handleSelectTeacherLink(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  >
                    <option value="">Pilih profil guru jika sudah terdaftar</option>
                    {teachersInSelectedSchool.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.subject})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Lengkap <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">NIP</label>
                  <input
                    type="text"
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email <span className="text-red-600">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kata Sandi <span className="text-red-600">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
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
                  {saving ? 'Menyimpan...' : 'Buat Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
