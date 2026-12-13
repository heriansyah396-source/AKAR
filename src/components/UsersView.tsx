import React, { useEffect, useState } from 'react';
import { Clock, Plus, Trash2, UserCheck, UserCog, X } from 'lucide-react';
import {
  createUserInvite,
  deleteUserInvite,
  deleteUserProfile,
  listSchools,
  listTeachers,
  listUsersAndInvites,
} from '../services/firestoreService';
import {
  ROLE_LABELS,
  type School,
  type Teacher,
  type User,
  type UserInvite,
  type UserRole,
} from '../types';

interface UsersViewProps {
  currentUser: User;
}

export const UsersView: React.FC<UsersViewProps> = ({ currentUser }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [invites, setInvites] = useState<UserInvite[]>([]);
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

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [uiRes, sRes, tRes] = await Promise.all([
        listUsersAndInvites(),
        listSchools(currentUser),
        listTeachers(currentUser),
      ]);
      setUsers(uiRes.users);
      setInvites(uiRes.invites);
      setSchools(sRes);
      setTeachers(tRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data pengguna.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [currentUser]);

  function openModal() {
    setName('');
    setEmail('');
    setNip('');
    setRole('kepala_sekolah');
    setSchoolId(schools[0] ? schools[0].id : '');
    setTeacherId('');
    setFormError('');
    setModalOpen(true);
  }

  const teachersInSelectedSchool = teachers.filter((t) => t.school_id === schoolId);

  function handleSelectTeacherLink(tId: string) {
    setTeacherId(tId);
    const found = teachers.find((t) => t.id === tId);
    if (found) {
      if (!name) setName(found.name);
      if (!email && found.email) setEmail(found.email);
      if (!nip && found.nip) setNip(found.nip);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!name.trim() || !email.trim() || !email.includes('@')) {
      setFormError('Nama lengkap dan alamat email Google yang valid wajib diisi.');
      return;
    }
    if ((role === 'kepala_sekolah' || role === 'guru') && !schoolId) {
      setFormError('Pilih sekolah untuk akun Kepala Sekolah atau Guru.');
      return;
    }

    setSaving(true);
    try {
      const selectedSchool = schools.find((s) => s.id === schoolId);
      await createUserInvite(currentUser, {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        nip: nip.trim(),
        role,
        school_id: role === 'pengawas' ? '' : schoolId,
        school_name: role === 'pengawas' ? '' : selectedSchool?.name || '',
        teacher_id: role === 'guru' ? teacherId : '',
      });
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menambahkan undangan akun.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteUser(u: User) {
    try {
      await deleteUserProfile(u.id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pengguna.');
    }
  }

  async function handleDeleteInvite(inv: UserInvite) {
    try {
      await deleteUserInvite(inv.id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus undangan akses.');
    }
  }

  const activeEmailSet = new Set(users.map((u) => u.email.toLowerCase()));
  const pendingInvites = invites.filter((inv) => !activeEmailSet.has(inv.email.toLowerCase()));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pengguna & Hak Akses</h2>
          <p className="text-sm text-slate-600 mt-1">
            Daftarkan alamat email Pengawas, Kepala Sekolah, dan Guru agar dapat masuk melalui Akun
            Google maupun Email &amp; Kata Sandi ke database cloud AKAR.
          </p>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2942] hover:bg-[#163859] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Daftarkan Email Google</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Active Google Users */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2 bg-slate-50/70">
          <UserCheck className="w-4 h-4 text-[#15803D]" />
          <h3 className="text-sm font-bold text-slate-900">
            Akun Pengguna Aktif ({users.length})
          </h3>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat daftar pengguna...</div>
        ) : users.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            <UserCog className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            Belum ada akun aktif.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/40 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nama & Email Google</th>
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
                          onClick={() => handleDeleteUser(u)}
                          title="Cabut Akses Akun"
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

      {/* Pending Invites */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2 bg-slate-50/70">
          <Clock className="w-4 h-4 text-amber-700" />
          <h3 className="text-sm font-bold text-slate-900">
            Menunggu Login Google Pertama ({pendingInvites.length})
          </h3>
        </div>

        {pendingInvites.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Semua email yang didaftarkan sudah aktif atau belum ada undangan baru.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/40 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nama & Email Google</th>
                  <th className="py-3 px-4">Peran</th>
                  <th className="py-3 px-4">Sekolah Terkait</th>
                  <th className="py-3 px-4">NIP</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {pendingInvites.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{inv.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{inv.email}</div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">{ROLE_LABELS[inv.role]}</td>
                    <td className="py-3.5 px-4 text-slate-700">
                      {inv.school_name || (inv.role === 'pengawas' ? 'Semua Sekolah Binaan' : '—')}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-slate-600">
                      {inv.nip || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteInvite(inv)}
                        title="Hapus Undangan"
                        className="p-1.5 rounded-md border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
              <h3 className="text-base font-bold text-slate-900">Daftarkan Akses Email Google</h3>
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
                  Alamat Email Google <span className="text-red-600">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@gmail.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Pengguna dapat langsung masuk memakai &ldquo;Masuk dengan Akun Google&rdquo; atau
                  Email &amp; Kata Sandi yang telah dibuatkan untuk email ini.
                </p>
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
                  {saving ? 'Menyimpan...' : 'Daftarkan Akses'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
