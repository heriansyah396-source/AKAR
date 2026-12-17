import React, { useState } from 'react';
import {
  BookOpenCheck,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Sprout,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { hasPasswordProvider, setAccountPassword } from '../firebase';
import { ROLE_LABELS, type User } from '../types';

export type NavSection =
  | 'dashboard'
  | 'schools'
  | 'teachers'
  | 'monitoring'
  | 'followups'
  | 'coaching'
  | 'computational'
  | 'essential_mapping'
  | 'users';

interface LayoutProps {
  user: User;
  activeNav: NavSection;
  pageTitle: string;
  onNavigate: (section: NavSection) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  user,
  activeNav,
  pageTitle,
  onNavigate,
  onLogout,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [alreadyLinked, setAlreadyLinked] = useState(false);

  function openPasswordModal() {
    setNewPassword('');
    setConfirmPassword('');
    setShowPw(false);
    setPwError('');
    setPwSuccess('');
    setAlreadyLinked(hasPasswordProvider());
    setPwModalOpen(true);
  }

  async function handleSavePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');
    if (newPassword.length < 6) {
      setPwError('Kata sandi minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('Konfirmasi kata sandi tidak sama.');
      return;
    }
    setPwSaving(true);
    try {
      const outcome = await setAccountPassword(newPassword);
      setAlreadyLinked(true);
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess(
        outcome === 'linked'
          ? `Kata sandi berhasil dihubungkan ke ${user.email}. Sekarang Anda bisa masuk dengan Username/Email & Kata Sandi maupun Akun Google.`
          : `Kata sandi untuk ${user.email} berhasil diperbarui.`
      );
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Gagal menyimpan kata sandi.');
    } finally {
      setPwSaving(false);
    }
  }

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, visible: true },
    { id: 'schools', label: 'Data Sekolah', icon: Building2, visible: true },
    { id: 'teachers', label: 'Data Guru', icon: Users, visible: true },
    { id: 'monitoring', label: 'Pemantauan Akademik', icon: ClipboardCheck, visible: true },
    { id: 'followups', label: 'Tindak Lanjut', icon: ListChecks, visible: true },
    { id: 'coaching', label: 'Pembinaan & Refleksi', icon: BookOpenCheck, visible: true },
    {
      id: 'computational',
      label: 'Analisis Komputasional',
      icon: Cpu,
      visible: true,
    },
    {
      id: 'essential_mapping',
      label: 'Pemetaan Materi Esensial',
      icon: Layers,
      visible: true,
    },
    {
      id: 'users',
      label: 'Pengguna & Akses',
      icon: UserCog,
      visible: user.role === 'pengawas',
    },
  ];

  const handleNavClick = (id: NavSection) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0F2942] text-white">
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#15803D] flex items-center justify-center shrink-0">
            <Sprout className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-bold tracking-tight leading-none">AKAR</div>
            <div className="text-[11px] text-slate-300 mt-1 truncate">
              Supervisi PM & KKA
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Navigasi utama">
        {navItems
          .filter((item) => item.visible)
          .map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors text-left cursor-pointer ${
                  isActive
                    ? 'bg-[#15803D] text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
      </nav>

      <div className="p-4 border-t border-white/10 text-xs text-slate-300 space-y-1">
        <div className="font-medium text-white truncate">{user.name}</div>
        <div>{ROLE_LABELS[user.role]}</div>
        {user.school_name && <div className="text-slate-400 truncate">{user.school_name}</div>}
        <div className="pt-2 mt-2 border-t border-white/10 text-[10px] text-slate-400 leading-snug">
          Dibuat oleh Heriansyah, S.Si., S.Pd., M.Pd.
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 no-print sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-bold text-[#0F2942] whitespace-nowrap shrink-0">AKAR</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-800 truncate">{pageTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden sm:block text-right mr-1">
              <div className="text-sm font-medium text-slate-900 leading-tight">{user.name}</div>
              <div className="text-xs text-slate-500">
                {ROLE_LABELS[user.role]}
                {user.school_name ? ` · ${user.school_name}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={openPasswordModal}
              title="Atur atau Ubah Kata Sandi Login"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Atur Sandi</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
        <footer className="no-print px-4 sm:px-6 lg:px-8 py-4 border-t border-slate-200 bg-white/70 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2 max-w-7xl w-full mx-auto">
          <span>AKAR — Aktif, Kontekstual, Aplikatif, dan Reflektif</span>
          <span>
            Dikembangkan oleh{' '}
            <strong className="font-semibold text-slate-700">Heriansyah, S.Si., S.Pd., M.Pd.</strong>
          </span>
        </footer>
      </div>

      {pwModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#0F2942]" />
                <h3 className="text-base font-bold text-slate-900">
                  {alreadyLinked ? 'Ubah Kata Sandi Login' : 'Atur Kata Sandi Login'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPwModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePassword} className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Akun: <span className="font-semibold text-slate-900">{user.email}</span>.{' '}
                {alreadyLinked
                  ? 'Perbarui kata sandi untuk masuk langsung dengan email dan kata sandi.'
                  : 'Hubungkan kata sandi ke akun ini agar Anda bisa masuk dengan Username (Email) & Kata Sandi tanpa harus lewat Google.'}
              </p>

              {pwError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
                  {pwError}
                </div>
              )}

              {pwSuccess && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  <span>{pwSuccess}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kata Sandi Baru (minimal 6 karakter)
                </label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Masukkan kata sandi baru"
                    className="w-full px-3.5 py-2 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ulangi Kata Sandi Baru
                </label>
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang kata sandi"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2942]/20 focus:border-[#0F2942]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPwModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="px-4 py-2 rounded-lg bg-[#0F2942] hover:bg-[#163859] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {pwSaving ? 'Menyimpan...' : 'Simpan Kata Sandi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
