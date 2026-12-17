import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Sprout,
} from 'lucide-react';
import {
  resendVerificationEmail,
  resetPasswordWithEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../firebase';

interface AuthScreenProps {
  externalError?: string;
  pendingVerificationEmail?: string;
  onRecheckVerification?: () => Promise<void>;
  onCancelVerification?: () => Promise<void>;
  onClearExternalError?: () => void;
}

type AuthMode = 'login' | 'reset';

function mapAuthErrorMessage(err: unknown, mode: AuthMode): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (raw.includes('popup-closed-by-user')) {
    return 'Jendela masuk Google ditutup sebelum selesai. Silakan coba lagi.';
  }
  if (raw.includes('operation-not-allowed') || raw.includes('configuration-not-found')) {
    return 'Login Email/Password belum diaktifkan di Firebase Console. Aktifkan penyedia Email/Password di Authentication > Sign-in method, atau gunakan Masuk dengan Akun Google.';
  }
  if (
    raw.includes('invalid-credential') ||
    raw.includes('wrong-password') ||
    raw.includes('user-not-found')
  ) {
    return 'Email atau kata sandi tidak cocok. Jika akun ini sebelumnya login lewat Google, klik "Masuk dengan Akun Google" lalu tekan tombol "Atur Sandi" di pojok kanan atas untuk menyetel kata sandi Anda — atau gunakan "Lupa Kata Sandi".';
  }
  if (raw.includes('email-already-in-use')) {
    return 'Email ini sudah terdaftar. Silakan masuk langsung, gunakan "Lupa Kata Sandi" bila belum punya password, atau klik Masuk dengan Akun Google.';
  }
  if (raw.includes('weak-password')) {
    return 'Kata sandi terlalu pendek. Gunakan minimal 6 karakter.';
  }
  if (raw.includes('invalid-email')) {
    return 'Format alamat email tidak valid.';
  }
  if (raw.includes('too-many-requests')) {
    return 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.';
  }
  if (raw.includes('network-request-failed')) {
    return 'Koneksi internet bermasalah. Periksa jaringan Anda lalu coba lagi.';
  }
  if (mode === 'reset') {
    return raw || 'Gagal mengirim email atur ulang kata sandi.';
  }
  return raw || 'Gagal masuk ke aplikasi.';
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  externalError = '',
  pendingVerificationEmail = '',
  onRecheckVerification,
  onCancelVerification,
  onClearExternalError,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  const displayError = externalError || localError;

  function switchMode(next: AuthMode) {
    setMode(next);
    setLocalError('');
    setInfoMessage('');
    onClearExternalError?.();
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError('');
    setInfoMessage('');
    onClearExternalError?.();

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setLocalError('Masukkan alamat email yang valid.');
      return;
    }

    if (mode !== 'reset' && password.length < 6) {
      setLocalError('Kata sandi minimal 6 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(cleanEmail, password);
      } else {
        await resetPasswordWithEmail(cleanEmail);
        setInfoMessage(
          `Tautan atur ulang kata sandi telah dikirim ke ${cleanEmail}. Periksa kotak masuk atau folder spam Anda.`
        );
        setMode('login');
        setPassword('');
      }
    } catch (err) {
      setLocalError(mapAuthErrorMessage(err, mode));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
    setLocalError('');
    setInfoMessage('');
    onClearExternalError?.();
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setLocalError(mapAuthErrorMessage(err, 'login'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendVerification() {
    setLocalError('');
    setInfoMessage('');
    setSubmitting(true);
    try {
      await resendVerificationEmail();
      setInfoMessage(
        `Email verifikasi baru telah dikirim ke ${pendingVerificationEmail}. Periksa kotak masuk atau folder spam.`
      );
    } catch (err) {
      setLocalError(mapAuthErrorMessage(err, 'login'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRecheck() {
    if (!onRecheckVerification) return;
    setLocalError('');
    setInfoMessage('');
    setSubmitting(true);
    try {
      await onRecheckVerification();
    } catch (err) {
      setLocalError(mapAuthErrorMessage(err, 'login'));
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
                Supervisi Akademik PM &amp; KKA
              </span>
            </div>
          </div>

          <div className="mt-12 max-w-md">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
              Menguatkan Akar Pembelajaran, Menumbuhkan Dampak pada Murid.
            </h1>
            <p className="mt-5 text-slate-300 text-sm sm:text-base leading-relaxed">
              Platform supervisi akademik online bagi Pengawas Sekolah, Kepala Sekolah, dan Guru
              untuk mengubah hasil observasi Pembelajaran Mendalam (PM) serta Koding dan Kecerdasan
              Artifisial (KKA) menjadi catatan kritis, pembinaan reflektif, analisis
              komputasional, bukti empiris, dan tindak lanjut yang tersimpan aman di cloud.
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
            <p className="text-slate-300 text-xs mt-0.5">Berbasis catatan kritis &amp; tindak lanjut</p>
          </div>
          <div className="col-span-2 pt-3 border-t border-white/10 text-xs text-slate-300">
            Dikembangkan oleh{' '}
            <span className="font-semibold text-white">Heriansyah, S.Si., S.Pd., M.Pd.</span>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          {pendingVerificationEmail ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                  <MailCheck className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Verifikasi Email Diperlukan</h2>
                  <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                    Firebase telah mengirimkan tautan verifikasi ke{' '}
                    <span className="font-semibold text-slate-900">{pendingVerificationEmail}</span>{' '}
                    (periksa Kotak Masuk atau Spam). Klik tautan tersebut satu kali lalu tekan tombol
                    di bawah ini.
                  </p>
                </div>
              </div>

              {displayError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 leading-relaxed"
                >
                  {displayError}
                </div>
              )}

              {infoMessage && (
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-start gap-2 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  <span>{infoMessage}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleRecheck}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#0F2942] hover:bg-[#163859] disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${submitting ? 'animate-spin' : ''}`} />
                  <span>Saya Sudah Verifikasi, Lanjutkan Masuk</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleResendVerification}
                  className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-sm font-medium transition-colors cursor-pointer"
                >
                  Kirim Ulang Email Verifikasi
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onCancelVerification?.()}
                  className="w-full py-2 px-4 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Ganti Akun atau Masuk dengan Google
                </button>
              </div>
            </div>
          ) : (
            <>
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Masuk ke Aplikasi AKAR</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Masuk menggunakan Username (Email) &amp; Kata Sandi atau Akun Google Anda agar
                  data tersimpan aman di cloud lintas laptop.
                </p>
              </div>

              {displayError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 leading-relaxed"
                >
                  {displayError}
                </div>
              )}

              {infoMessage && (
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-start gap-2 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  <span>{infoMessage}</span>
                </div>
              )}

              <form onSubmit={handleEmailSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Username (Email)
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@gmail.com"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-700">Kata Sandi</label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="text-xs font-medium text-[#0F2942] hover:underline cursor-pointer"
                        >
                          Lupa Kata Sandi?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan kata sandi"
                        className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#0F2942] hover:bg-[#163859] disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Memproses...'
                      : mode === 'login'
                        ? 'Masuk'
                        : 'Kirim Tautan Reset Kata Sandi'}
                  </span>
                </button>

                {mode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="w-full text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Kembali ke form Masuk
                  </button>
                )}
              </form>

              <div className="relative flex items-center py-1">
                <div className="grow border-t border-slate-200" />
                <span className="shrink mx-3 text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                  atau
                </span>
                <div className="grow border-t border-slate-200" />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleLogin}
                className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-sm font-semibold transition-colors flex items-center justify-center gap-3 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                  />
                </svg>
                <span>Masuk dengan Akun Google</span>
              </button>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-700">
                <ShieldCheck className="w-4 h-4 text-[#0F2942] shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  Akun Kepala Sekolah &amp; Guru cukup didaftarkan alamat email-nya oleh Pengawas
                  melalui menu <span className="font-semibold text-slate-900">Pengguna &amp; Hak Akses</span>.
                </div>
              </div>
            </>
          )}

          <p className="pt-3 border-t border-slate-100 text-[11px] text-slate-400">
            AKAR &copy; {new Date().getFullYear()} · Pencipta &amp; Pengembang: Heriansyah, S.Si.,
            S.Pd., M.Pd.
          </p>
        </div>
      </div>
    </div>
  );
};
