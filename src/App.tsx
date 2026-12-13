import { useState } from 'react';
import { apiRequest, setAuthToken } from './api';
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

type MonitoringSubView =
  | { mode: 'list' }
  | { mode: 'create'; presetSchoolId?: number | null; presetTeacherId?: number | null }
  | { mode: 'edit'; monitoringId: number }
  | { mode: 'detail'; monitoringId: number; autoPrint?: boolean };

export default function App() {
  const [user, setUser] = useState<User | null>(null);

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [teacherSchoolFilter, setTeacherSchoolFilter] = useState<number | null>(null);
  const [monitoringView, setMonitoringView] = useState<MonitoringSubView>({ mode: 'list' });

  function handleAuthenticated(loggedInUser: User) {
    setUser(loggedInUser);
    setActiveNav('dashboard');
    setMonitoringView({ mode: 'list' });
  }

  async function handleLogout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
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
      case 'users':
        return 'Pengguna & Hak Akses';
      case 'monitoring':
        if (monitoringView.mode === 'create') return 'Buat Pemantauan Baru';
        if (monitoringView.mode === 'edit') return 'Edit Pemantauan';
        if (monitoringView.mode === 'detail') return 'Detail & Laporan PDF';
        return 'Pemantauan Akademik';
    }
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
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

      {activeNav === 'users' && user.role === 'pengawas' && (
        <UsersView currentUser={user} />
      )}
    </Layout>
  );
}
