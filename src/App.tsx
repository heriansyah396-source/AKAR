import { useEffect, useState } from 'react';
import { Sprout } from 'lucide-react';
import {
  logOut,
  reloadCurrentUser,
  resolveOrProvisionCurrentUser,
  subscribeAuthState,
  UninvitedGoogleAccountError,
  UnverifiedEmailError,
} from './firebase';
import type { User } from './types';
import { AuthScreen } from './components/AuthScreen';
import { Layout, type NavSection } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { SchoolsView } from './components/SchoolsView';
import { TeachersView } from './components/TeachersView';
import { UsersView } from './components/UsersView';
import { MonitoringListView } from './components/MonitoringListView';
import { MonitoringFormView } from './components/MonitoringFormView';
import { MonitoringDetailReportView } from './components/MonitoringDetailReportView';
import { FollowUpsView } from './components/FollowUpsView';
import { CoachingReflectionsView } from './components/CoachingReflectionsView';
import { ComputationalAnalysisView } from './components/ComputationalAnalysisView';
import { EssentialMappingView } from './components/EssentialMappingView';

type MonitoringSubView =
  | { mode: 'list' }
  | { mode: 'create'; presetSchoolId?: string | null; presetTeacherId?: string | null }
  | { mode: 'edit'; monitoringId: string }
  | { mode: 'detail'; monitoringId: string; autoPrint?: boolean };

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState('');

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [teacherSchoolFilter, setTeacherSchoolFilter] = useState<string | null>(null);
  const [monitoringView, setMonitoringView] = useState<MonitoringSubView>({ mode: 'list' });

  async function syncAuthenticatedFirebaseUser(
    firebaseUser: NonNullable<Parameters<Parameters<typeof subscribeAuthState>[0]>[0]>
  ) {
    setAuthLoading(true);
    setAuthError('');
    try {
      const profile = await resolveOrProvisionCurrentUser(firebaseUser);
      setPendingVerificationEmail('');
      setUser(profile);
      setActiveNav('dashboard');
      setMonitoringView({ mode: 'list' });
    } catch (err) {
      if (err instanceof UnverifiedEmailError) {
        setPendingVerificationEmail(err.email);
        setUser(null);
      } else {
        setPendingVerificationEmail('');
        if (err instanceof UninvitedGoogleAccountError) {
          setAuthError(err.message);
        } else {
          setAuthError(
            err instanceof Error
              ? err.message
              : 'Gagal menghubungkan akun dengan database cloud.'
          );
        }
        setUser(null);
        try {
          await logOut();
        } catch {
          // ignore
        }
      }
    } finally {
      setAuthLoading(false);
    }
  }

  useEffect(() => {
    const unsubscribe = subscribeAuthState(async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setPendingVerificationEmail('');
        setAuthLoading(false);
        return;
      }
      await syncAuthenticatedFirebaseUser(firebaseUser);
    });

    return () => unsubscribe();
  }, []);

  async function handleRecheckVerification() {
    const refreshed = await reloadCurrentUser();
    if (!refreshed) {
      setPendingVerificationEmail('');
      return;
    }
    await syncAuthenticatedFirebaseUser(refreshed);
  }

  async function handleLogout() {
    try {
      await logOut();
    } catch {
      // ignore
    }
    setUser(null);
    setPendingVerificationEmail('');
    setAuthError('');
  }

  function handleNavigate(section: NavSection) {
    setActiveNav(section);
    if (section === 'monitoring') {
      setMonitoringView({ mode: 'list' });
    }
    if (section !== 'teachers') {
      setTeacherSchoolFilter(null);
    }
  }

  function getPageTitle(): string {
    switch (activeNav) {
      case 'dashboard':
        return 'Dashboard';
      case 'schools':
        return 'Data Sekolah';
      case 'teachers':
        return 'Data Guru';
      case 'followups':
        return 'Tindak Lanjut';
      case 'coaching':
        return 'Pembinaan & Refleksi';
      case 'computational':
        return 'Analisis Pemecahan Masalah (CT)';
      case 'essential_mapping':
        return 'Pemetaan Materi Esensial';
      case 'users':
        return 'Pengguna & Hak Akses';
      case 'monitoring':
        if (monitoringView.mode === 'create') return 'Buat Pemantauan Baru';
        if (monitoringView.mode === 'edit') return 'Edit Pemantauan';
        if (monitoringView.mode === 'detail') return 'Detail & Laporan PDF';
        return 'Pemantauan Akademik';
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-xl bg-[#0F2942] flex items-center justify-center mb-4">
          <Sprout className="w-6 h-6 text-emerald-400 animate-pulse" />
        </div>
        <h2 className="text-base font-bold text-[#0F2942]">Menghubungkan Database Cloud AKAR...</h2>
        <p className="text-xs text-slate-500 mt-1">
          Memverifikasi sesi akun Google dan menyinkronkan data online.
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        externalError={authError}
        pendingVerificationEmail={pendingVerificationEmail}
        onRecheckVerification={handleRecheckVerification}
        onCancelVerification={handleLogout}
        onClearExternalError={() => setAuthError('')}
      />
    );
  }

  return (
    <Layout
      user={user}
      activeNav={activeNav}
      pageTitle={getPageTitle()}
      onNavigate={handleNavigate}
      onLogout={handleLogout}
    >
      {activeNav === 'dashboard' && (
        <DashboardView
          user={user}
          onCreateMonitoring={() => {
            setActiveNav('monitoring');
            setMonitoringView({ mode: 'create' });
          }}
          onGoToSchools={() => setActiveNav('schools')}
          onGoToTeachers={() => setActiveNav('teachers')}
          onGoToFollowUps={() => setActiveNav('followups')}
          onViewMonitoring={(id) => {
            setActiveNav('monitoring');
            setMonitoringView({ mode: 'detail', monitoringId: id });
          }}
        />
      )}

      {activeNav === 'schools' && (
        <SchoolsView
          user={user}
          onSelectSchoolTeachers={(schoolId) => {
            setTeacherSchoolFilter(schoolId);
            setActiveNav('teachers');
          }}
          onCreateMonitoringForSchool={(schoolId) => {
            setActiveNav('monitoring');
            setMonitoringView({ mode: 'create', presetSchoolId: schoolId });
          }}
        />
      )}

      {activeNav === 'teachers' && (
        <TeachersView
          user={user}
          initialSchoolFilter={teacherSchoolFilter}
          onCreateMonitoringForTeacher={(schoolId, teacherId) => {
            setActiveNav('monitoring');
            setMonitoringView({
              mode: 'create',
              presetSchoolId: schoolId,
              presetTeacherId: teacherId,
            });
          }}
        />
      )}

      {activeNav === 'monitoring' && monitoringView.mode === 'list' && (
        <MonitoringListView
          user={user}
          onCreateNew={() => setMonitoringView({ mode: 'create' })}
          onViewDetail={(id) => setMonitoringView({ mode: 'detail', monitoringId: id })}
          onEdit={(id) => setMonitoringView({ mode: 'edit', monitoringId: id })}
        />
      )}

      {activeNav === 'monitoring' &&
        (monitoringView.mode === 'create' || monitoringView.mode === 'edit') && (
          <MonitoringFormView
            user={user}
            monitoringId={
              monitoringView.mode === 'edit' ? monitoringView.monitoringId : null
            }
            presetSchoolId={
              monitoringView.mode === 'create' ? monitoringView.presetSchoolId : null
            }
            presetTeacherId={
              monitoringView.mode === 'create' ? monitoringView.presetTeacherId : null
            }
            onCancel={() => setMonitoringView({ mode: 'list' })}
            onSaved={(savedId, afterSave) =>
              setMonitoringView({
                mode: 'detail',
                monitoringId: savedId,
                autoPrint: afterSave === 'pdf',
              })
            }
          />
        )}

      {activeNav === 'monitoring' && monitoringView.mode === 'detail' && (
        <MonitoringDetailReportView
          user={user}
          monitoringId={monitoringView.monitoringId}
          autoPrint={monitoringView.autoPrint}
          onBack={() => setMonitoringView({ mode: 'list' })}
          onEdit={(id) => setMonitoringView({ mode: 'edit', monitoringId: id })}
        />
      )}

      {activeNav === 'followups' && (
        <FollowUpsView
          user={user}
          onOpenMonitoring={(monitoringId) => {
            setActiveNav('monitoring');
            setMonitoringView({ mode: 'detail', monitoringId });
          }}
        />
      )}

      {activeNav === 'coaching' && <CoachingReflectionsView user={user} />}

      {activeNav === 'computational' && <ComputationalAnalysisView user={user} />}

      {activeNav === 'essential_mapping' && <EssentialMappingView user={user} />}

      {activeNav === 'users' && user.role === 'pengawas' && (
        <UsersView currentUser={user} />
      )}
    </Layout>
  );
}
