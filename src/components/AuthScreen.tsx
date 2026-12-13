import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, Sprout, User as UserIcon, IdCard } from 'lucide-react';
import { apiRequest, setAuthToken } from '../api';
import type { User } from '../types';

interface AuthScreenProps {
  needsSetup: boolean;
  onAuthenticated: (user: User) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ needsSetup, onAuthenticated }) => {
  const [name, setName] = useState('');
  const [nip, setNip] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (needsSetup) {
      if (!name.trim() || !email.trim() || password.length < 8) {
        setError('Lengkapi nama, email valid, dan kata sandi minimal 8 karakter.');
        return;
      }
    } else if (!email.trim() || !password) {
      setError('Masukkan email dan kata sandi Anda.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup ? '/auth/bootstrap' : '/auth/login';
      const payload = needsSetup
        ? { name: name.trim(), nip: nip.trim(), email: email.trim(), password }
        : { email: email.trim(), password };
      const res = await apiRequest<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses autentikasi.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50">
      <div className="lg:col-span-5 bg-[#0F2942] text-white p-8 sm:p-12 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#15803D] flex items-center justify-center shrink-0">
              <Sprout className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight block leading-none">AKAR</span>
              <span className="text-xs text-slate-300 block mt-1">
                Supervisi Akademik PM & KKA
              </span>
            </div>
          </div>

          <div className="mt-12 max-w-md">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
              Menguatkan Akar Pembelajaran, Menumbuhkan Dampak pada Murid.
            </h1>
            <p className="mt-5 text-slate-300 text-sm sm:text-base leading-relaxed">
              Platform supervisi akademik bagi Pengawas Sekolah, Kepala Sekolah, dan Guru untuk
              mengubah hasil observasi Pembelajaran Mendalam (PM) serta Koding dan Kecerdasan
              Artifisial (KKA) menjadi catatan kritis, rencana perbaikan, bukti empiris, dan tindak
              lanjut yang terpantau.
            </p>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-white/15 grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="font-semibold text-emerald-400">Aktif</p>
            <p className="text-slate-300 text-xs mt-0.5">Mendorong partisipasi murid bermakna</p>
          </div>
          <div>
            <p className="font-semibold text-emerald-400">Kontekstual</p>
            <p className="text-slate-300 text-xs mt-0.5">Terhubung dengan realitas belajar</p>
          </div>
          <div>
            <p className="font-semibold text-emerald-400">Aplikatif</p>
            <p className="text-slate-300 text-xs mt-0.5">Berorientasi karya dan pemecahan masalah</p>
          </div>
          <div>
            <p className="font-semibold text-emerald-400">Reflektif</p>
            <p className="text-slate-300 text-xs mt-0.5">Berbasis catatan kritis & tindak lanjut</p>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-900">
              {needsSetup ? 'Aktivasi Akun Pengawas Utama' : 'Masuk ke Aplikasi AKAR'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              {needsSetup
                ? 'Belum ada akun terdaftar. Buat akun Pengawas Sekolah pertama untuk mulai mengelola sekolah, guru, dan instrumen supervisi.'
                : 'Gunakan email dan kata sandi yang terdaftar sesuai peran Anda.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {needsSetup && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Nama Lengkap Pengawas
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Contoh: Drs. Ahmad Fauzi, M.Pd."
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    NIP (Opsional)
                  </label>
                  <div className="relative">
                    <IdCard className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={nip}
                      onChange={(e) => setNip(e.target.value)}
                      placeholder="197504122000121001"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@sekolah.sch.id"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={needsSetup ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsSetup ? 'Minimal 8 karakter' : 'Masukkan kata sandi'}
                  className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 py-2.5 px-4 rounded-lg bg-[#0F2942] hover:bg-[#163859] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {submitting
                ? 'Memproses...'
                : needsSetup
                ? 'Aktifkan Akun & Masuk'
                : 'Masuk'}
            </button>
          </form>

          {!needsSetup && (
            <p className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
              Akun Kepala Sekolah dan Guru dibuat oleh Pengawas Sekolah melalui menu{' '}
              <span className="font-medium text-slate-700">Pengguna & Hak Akses</span> agar akses
              data sekolah tetap terjaga.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
