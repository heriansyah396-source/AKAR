import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type QueryConstraint,
} from 'firebase/firestore';
import { MONITORING_ASPECTS } from '../data/instruments';
import { db, handleFirestoreError, mapUserDoc, OperationType } from '../firebase';
import {
  COACHING_PRODUCTS_LIST,
  COACHING_TASK1_ASPECTS,
  type CoachingProductItem,
  type CoachingReflection,
  type CoachingTask1Row,
  type ComputationalAnalysis,
  type DashboardData,
  type EssentialMaterialMapping,
  type EssentialMindmapBranch,
  type EvidenceItem,
  type EvidenceStatus,
  type FollowUpRow,
  type FollowUpStatus,
  type MonitoringDetail,
  type MonitoringFull,
  type MonitoringSummary,
  type School,
  type Teacher,
  type User,
  type UserInvite,
  type UserRole,
} from '../types';
import {
  parseCoachingDocxFile,
  parseComputationalDocxFile,
  parseEssentialMappingDocxFile,
  parseMonitoringDocxFile,
} from '../utils/wordDocx';

const LIST_LIMIT = 200;

function trimMax(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function toIso(val: unknown): string {
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function normalizeFollowUpStatus(val: unknown): FollowUpStatus {
  if (val === 'Proses' || val === 'Selesai') return val;
  return 'Belum Dilaksanakan';
}

function normalizeEvidenceStatus(val: unknown): EvidenceStatus {
  return val === 'Ada' ? 'Ada' : 'Belum Ada';
}

// ---------- SCHOOLS ----------

export async function listSchools(
  user: User,
  options?: { q?: string; includeCounts?: boolean }
): Promise<School[]> {
  const path = 'schools';
  let schools: School[] = [];

  if (user.role === 'pengawas') {
    try {
      const snap = await getDocs(query(collection(db, path), limit(LIST_LIMIT)));
      schools = snap.docs.map((d) => mapSchoolDoc(d.id, d.data() as Record<string, unknown>));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  } else if (user.school_id) {
    try {
      const sDoc = await getDoc(doc(db, path, user.school_id));
      if (sDoc.exists()) {
        schools = [mapSchoolDoc(sDoc.id, sDoc.data() as Record<string, unknown>)];
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `${path}/${user.school_id}`);
    }
  }

  if (options?.includeCounts) {
    const [teachers, monitorings] = await Promise.all([
      listTeachers(user),
      listMonitoring(user),
    ]);
    const tCountMap = new Map<string, number>();
    const mCountMap = new Map<string, number>();
    for (const t of teachers) {
      tCountMap.set(t.school_id, (tCountMap.get(t.school_id) || 0) + 1);
    }
    for (const m of monitorings) {
      mCountMap.set(m.school_id, (mCountMap.get(m.school_id) || 0) + 1);
    }
    schools = schools.map((s) => ({
      ...s,
      teacher_count: tCountMap.get(s.id) || 0,
      monitoring_count: mCountMap.get(s.id) || 0,
    }));
  }

  const needle = (options?.q || '').trim().toLowerCase();
  if (needle) {
    schools = schools.filter(
      (s) =>
        s.name.toLowerCase().includes(needle) ||
        s.npsn.toLowerCase().includes(needle) ||
        s.district.toLowerCase().includes(needle)
    );
  }

  return schools.sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

function mapSchoolDoc(id: string, data: Record<string, unknown>): School {
  return {
    id,
    npsn: String(data.npsn || ''),
    name: String(data.name || ''),
    level: String(data.level || 'SMP'),
    address: String(data.address || ''),
    district: String(data.district || ''),
    principal_name: String(data.principal_name || ''),
    phone: String(data.phone || ''),
    teacher_count: 0,
    monitoring_count: 0,
    created_at: toIso(data.createdAt),
  };
}

export async function saveSchool(
  user: User,
  payload: {
    id?: string | null;
    npsn: string;
    name: string;
    level: string;
    address: string;
    district: string;
    principal_name: string;
    phone: string;
  }
): Promise<School> {
  const path = 'schools';
  const cleanName = trimMax(payload.name, 160);
  const cleanNpsn = trimMax(payload.npsn, 30);
  const cleanLevel = trimMax(payload.level, 20) || 'SMP';
  const cleanAddress = trimMax(payload.address, 400);
  const cleanDistrict = trimMax(payload.district, 100);
  const cleanPrincipal = trimMax(payload.principal_name, 120);
  const cleanPhone = trimMax(payload.phone, 40);

  if (!cleanNpsn || !cleanName || !cleanAddress) {
    throw new Error('NPSN, nama sekolah, dan alamat wajib diisi.');
  }

  if (payload.id) {
    const docPath = `${path}/${payload.id}`;
    try {
      const updates: Record<string, unknown> = {
        name: cleanName,
        level: cleanLevel,
        address: cleanAddress,
        district: cleanDistrict,
        principal_name: cleanPrincipal,
        phone: cleanPhone,
        updatedAt: serverTimestamp(),
      };
      if (user.role === 'pengawas') {
        updates.npsn = cleanNpsn;
      }
      await updateDoc(doc(db, path, payload.id), updates);
      const snap = await getDoc(doc(db, path, payload.id));
      return mapSchoolDoc(snap.id, (snap.data() || {}) as Record<string, unknown>);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      const ref = await addDoc(collection(db, path), {
        npsn: cleanNpsn,
        name: cleanName,
        level: cleanLevel,
        address: cleanAddress,
        district: cleanDistrict,
        principal_name: cleanPrincipal,
        phone: cleanPhone,
        createdBy: user.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(ref);
      return mapSchoolDoc(snap.id, (snap.data() || {}) as Record<string, unknown>);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }
}

export async function deleteSchool(schoolId: string): Promise<void> {
  const path = `schools/${schoolId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- TEACHERS ----------

function mapTeacherDoc(id: string, data: Record<string, unknown>): Teacher {
  return {
    id,
    school_id: String(data.school_id || ''),
    school_name: String(data.school_name || ''),
    nip: String(data.nip || ''),
    name: String(data.name || ''),
    subject: String(data.subject || ''),
    grade_level: String(data.grade_level || ''),
    email: String(data.email || ''),
    phone: String(data.phone || ''),
    user_id: data.user_id ? String(data.user_id) : null,
    monitoring_count: 0,
    created_at: toIso(data.createdAt),
  };
}

export async function listTeachers(
  user: User,
  options?: { schoolId?: string; q?: string; includeCounts?: boolean }
): Promise<Teacher[]> {
  const path = 'teachers';
  const constraints: QueryConstraint[] = [];

  if (user.role === 'kepala_sekolah') {
    if (!user.school_id) return [];
    constraints.push(where('school_id', '==', user.school_id));
  } else if (user.role === 'guru') {
    constraints.push(where('email', '==', user.email.trim().toLowerCase()));
  } else if (options?.schoolId) {
    constraints.push(where('school_id', '==', options.schoolId));
  }

  constraints.push(limit(LIST_LIMIT));

  let teachers: Teacher[] = [];
  try {
    const snap = await getDocs(query(collection(db, path), ...constraints));
    teachers = snap.docs.map((d) => mapTeacherDoc(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  if (options?.includeCounts) {
    const monitorings = await listMonitoring(user);
    const mMap = new Map<string, number>();
    for (const m of monitorings) {
      mMap.set(m.teacher_id, (mMap.get(m.teacher_id) || 0) + 1);
    }
    teachers = teachers.map((t) => ({
      ...t,
      monitoring_count: mMap.get(t.id) || 0,
    }));
  }

  if (options?.schoolId && user.role !== 'pengawas') {
    teachers = teachers.filter((t) => t.school_id === options.schoolId);
  }

  const needle = (options?.q || '').trim().toLowerCase();
  if (needle) {
    teachers = teachers.filter(
      (t) =>
        t.name.toLowerCase().includes(needle) ||
        t.nip.toLowerCase().includes(needle) ||
        t.subject.toLowerCase().includes(needle) ||
        t.school_name.toLowerCase().includes(needle)
    );
  }

  return teachers.sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

export async function saveTeacher(
  user: User,
  payload: {
    id?: string | null;
    school_id: string;
    school_name?: string;
    nip: string;
    name: string;
    subject: string;
    grade_level: string;
    email: string;
    phone: string;
  }
): Promise<Teacher> {
  const path = 'teachers';
  const resolvedSchoolId =
    user.role === 'kepala_sekolah' ? user.school_id || '' : trimMax(payload.school_id, 128);
  const cleanName = trimMax(payload.name, 120);
  const cleanSubject = trimMax(payload.subject, 120);
  const cleanNip = trimMax(payload.nip, 40);
  const cleanGrade = trimMax(payload.grade_level, 60);
  const cleanEmail = trimMax(payload.email, 150).toLowerCase();
  const cleanPhone = trimMax(payload.phone, 40);

  if (!resolvedSchoolId || !cleanName || !cleanSubject) {
    throw new Error('Sekolah, nama guru, dan mata pelajaran wajib diisi.');
  }

  let resolvedSchoolName = trimMax(payload.school_name, 160);
  if (!resolvedSchoolName) {
    try {
      const sSnap = await getDoc(doc(db, 'schools', resolvedSchoolId));
      if (sSnap.exists()) {
        resolvedSchoolName = trimMax((sSnap.data() as Record<string, unknown>).name, 160);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `schools/${resolvedSchoolId}`);
    }
  }

  if (payload.id) {
    const docPath = `${path}/${payload.id}`;
    try {
      await updateDoc(doc(db, path, payload.id), {
        school_name: resolvedSchoolName,
        nip: cleanNip,
        name: cleanName,
        subject: cleanSubject,
        grade_level: cleanGrade,
        email: cleanEmail,
        phone: cleanPhone,
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(doc(db, path, payload.id));
      return mapTeacherDoc(snap.id, (snap.data() || {}) as Record<string, unknown>);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      const ref = await addDoc(collection(db, path), {
        school_id: resolvedSchoolId,
        school_name: resolvedSchoolName,
        nip: cleanNip,
        name: cleanName,
        subject: cleanSubject,
        grade_level: cleanGrade,
        email: cleanEmail,
        phone: cleanPhone,
        user_id: '',
        createdBy: user.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(ref);
      return mapTeacherDoc(snap.id, (snap.data() || {}) as Record<string, unknown>);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }
}

export async function deleteTeacher(teacherId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'teachers', teacherId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `teachers/${teacherId}`);
  }
}

// ---------- USERS & INVITES ----------

function mapInviteDoc(id: string, data: Record<string, unknown>): UserInvite {
  const roleRaw = String(data.role || 'guru');
  const role: UserRole =
    roleRaw === 'pengawas' || roleRaw === 'kepala_sekolah' || roleRaw === 'guru'
      ? roleRaw
      : 'guru';
  return {
    id,
    email: String(data.email || ''),
    name: String(data.name || ''),
    nip: String(data.nip || ''),
    role,
    school_id: String(data.school_id || ''),
    school_name: String(data.school_name || ''),
    teacher_id: String(data.teacher_id || ''),
    created_at: toIso(data.createdAt),
  };
}

export async function listUsersAndInvites(): Promise<{
  users: User[];
  invites: UserInvite[];
}> {
  let users: User[] = [];
  let invites: UserInvite[] = [];

  try {
    const [uSnap, iSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(LIST_LIMIT))),
      getDocs(query(collection(db, 'user_invites'), limit(LIST_LIMIT))),
    ]);
    users = uSnap.docs.map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>));
    invites = iSnap.docs.map((d) => mapInviteDoc(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }

  return {
    users: users.sort((a, b) => a.name.localeCompare(b.name, 'id')),
    invites: invites.sort((a, b) => a.name.localeCompare(b.name, 'id')),
  };
}

export async function createUserInvite(
  currentUser: User,
  payload: {
    name: string;
    email: string;
    nip: string;
    role: UserRole;
    school_id: string;
    school_name: string;
    teacher_id: string;
  }
): Promise<UserInvite> {
  const cleanEmail = trimMax(payload.email, 150).toLowerCase();
  const cleanName = trimMax(payload.name, 120);
  if (!cleanEmail || !cleanName || !cleanEmail.includes('@')) {
    throw new Error('Nama lengkap dan alamat email Google yang valid wajib diisi.');
  }
  if (payload.role !== 'pengawas' && !payload.school_id) {
    throw new Error('Pilih sekolah untuk akun Kepala Sekolah atau Guru.');
  }

  try {
    const existingSnap = await getDocs(
      query(collection(db, 'user_invites'), where('email', '==', cleanEmail), limit(1))
    );
    if (!existingSnap.empty) {
      throw new Error(`Email ${cleanEmail} sudah terdaftar di daftar akses.`);
    }

    const ref = await addDoc(collection(db, 'user_invites'), {
      email: cleanEmail,
      name: cleanName,
      nip: trimMax(payload.nip, 40),
      role: payload.role,
      school_id: payload.role === 'pengawas' ? '' : trimMax(payload.school_id, 128),
      school_name: payload.role === 'pengawas' ? '' : trimMax(payload.school_name, 160),
      teacher_id: payload.role === 'guru' ? trimMax(payload.teacher_id, 128) : '',
      createdBy: currentUser.id,
      createdAt: serverTimestamp(),
    });
    const created = await getDoc(ref);
    return mapInviteDoc(created.id, (created.data() || {}) as Record<string, unknown>);
  } catch (err) {
    if (err instanceof Error && err.message.includes('sudah terdaftar')) throw err;
    handleFirestoreError(err, OperationType.CREATE, 'user_invites');
  }
}

export async function deleteUserProfile(userId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', userId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${userId}`);
  }
}

export async function deleteUserInvite(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'user_invites', inviteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `user_invites/${inviteId}`);
  }
}

// ---------- MONITORING & FOLLOW-UPS & EVIDENCES ----------

function buildDefaultMonitoringDetails(monitoringId = ''): MonitoringDetail[] {
  const now = new Date().toISOString();
  return MONITORING_ASPECTS.map((aspect) => ({
    id: `${monitoringId || 'new'}_a${aspect.aspectNumber}`,
    monitoring_id: monitoringId,
    aspect_number: aspect.aspectNumber,
    aspect_name: aspect.aspectName,
    short_title: aspect.shortTitle,
    focus_area: aspect.focusArea,
    guiding_questions: aspect.guidingQuestions,
    guiding_questions_checked: [],
    critical_notes: '',
    improvement_plan: '',
    has_evidence: 'Belum Ada',
    evidence_notes: '',
    updated_at: now,
    evidence: [],
    follow_up: {
      id: `${monitoringId || 'new'}_fu${aspect.aspectNumber}`,
      status: 'Belum Dilaksanakan',
      follow_up_date: '',
      action_notes: '',
      updated_at: now,
    },
  }));
}

function normalizeDetailsForFirestore(
  detailsInput: Array<{
    aspect_number: number;
    guiding_questions_checked?: number[];
    critical_notes?: string;
    improvement_plan?: string;
    has_evidence?: EvidenceStatus;
    evidence_notes?: string;
    evidence_count?: number;
    follow_up_status?: FollowUpStatus;
    follow_up_date?: string;
    action_notes?: string;
  }>,
  existingDetails?: MonitoringDetail[],
  monitoringId = ''
) {
  const byNum = new Map(detailsInput.map((d) => [Number(d.aspect_number), d]));
  const existingMap = new Map((existingDetails || []).map((d) => [d.aspect_number, d]));
  const now = new Date().toISOString();

  return MONITORING_ASPECTS.map((aspect) => {
    const incoming = byNum.get(aspect.aspectNumber);
    const prev = existingMap.get(aspect.aspectNumber);

    const fuStatus = normalizeFollowUpStatus(
      incoming?.follow_up_status ?? prev?.follow_up?.status ?? 'Belum Dilaksanakan'
    );
    const fuDate = trimMax(
      incoming?.follow_up_date ?? prev?.follow_up?.follow_up_date ?? '',
      20
    );
    const actionNotes = trimMax(
      incoming?.action_notes ?? prev?.follow_up?.action_notes ?? '',
      3000
    );

    const checked = Array.isArray(incoming?.guiding_questions_checked)
      ? incoming!.guiding_questions_checked.filter((n) => Number.isInteger(n) && n >= 0 && n < 10)
      : prev?.guiding_questions_checked || [];

    return {
      id: `${monitoringId || 'detail'}_a${aspect.aspectNumber}`,
      aspect_number: aspect.aspectNumber,
      aspect_name: aspect.aspectName,
      guiding_questions_checked: checked,
      critical_notes: trimMax(incoming?.critical_notes ?? prev?.critical_notes ?? '', 4000),
      improvement_plan: trimMax(incoming?.improvement_plan ?? prev?.improvement_plan ?? '', 4000),
      has_evidence: normalizeEvidenceStatus(
        incoming?.has_evidence ?? prev?.has_evidence ?? 'Belum Ada'
      ),
      evidence_notes: trimMax(incoming?.evidence_notes ?? prev?.evidence_notes ?? '', 1000),
      evidence_count:
        typeof incoming?.evidence_count === 'number'
          ? incoming.evidence_count
          : prev?.evidence?.length || 0,
      follow_up_status: fuStatus,
      follow_up_date: fuDate,
      action_notes: actionNotes,
      updated_at: now,
    };
  });
}

function hydrateMonitoringDoc(
  id: string,
  data: Record<string, unknown>,
  evidences: EvidenceItem[] = []
): MonitoringFull {
  const rawDetails = Array.isArray(data.details)
    ? (data.details as Array<Record<string, unknown>>)
    : [];
  const rawMap = new Map(rawDetails.map((d) => [Number(d.aspect_number), d]));

  const evByAspect = new Map<number, EvidenceItem[]>();
  for (const ev of evidences) {
    const list = evByAspect.get(ev.aspect_number) || [];
    list.push(ev);
    evByAspect.set(ev.aspect_number, list);
  }

  const now = new Date().toISOString();
  const details: MonitoringDetail[] = MONITORING_ASPECTS.map((aspect) => {
    const d = rawMap.get(aspect.aspectNumber) || {};
    const aspectEv = evByAspect.get(aspect.aspectNumber) || [];
    return {
      id: String(d.id || `${id}_a${aspect.aspectNumber}`),
      monitoring_id: id,
      aspect_number: aspect.aspectNumber,
      aspect_name: aspect.aspectName,
      short_title: aspect.shortTitle,
      focus_area: aspect.focusArea,
      guiding_questions: aspect.guidingQuestions,
      guiding_questions_checked: Array.isArray(d.guiding_questions_checked)
        ? (d.guiding_questions_checked as number[])
        : [],
      critical_notes: String(d.critical_notes || ''),
      improvement_plan: String(d.improvement_plan || ''),
      has_evidence: normalizeEvidenceStatus(d.has_evidence),
      evidence_notes: String(d.evidence_notes || ''),
      updated_at: String(d.updated_at || now),
      evidence: aspectEv,
      follow_up: {
        id: `${id}_fu${aspect.aspectNumber}`,
        status: normalizeFollowUpStatus(d.follow_up_status),
        follow_up_date: String(d.follow_up_date || ''),
        action_notes: String(d.action_notes || ''),
        updated_at: String(d.updated_at || now),
      },
    };
  });

  const doneCount =
    typeof data.follow_up_done_count === 'number'
      ? data.follow_up_done_count
      : details.filter((d) => d.follow_up.status === 'Selesai').length;

  const statusRaw = String(data.status || 'active');
  const status: 'draft' | 'active' | 'archived' =
    statusRaw === 'draft' || statusRaw === 'archived' ? statusRaw : 'active';

  const roleRaw = String(data.supervisor_role || 'pengawas');
  const supervisorRole: UserRole =
    roleRaw === 'kepala_sekolah' || roleRaw === 'guru' ? roleRaw : 'pengawas';

  return {
    id,
    school_id: String(data.school_id || ''),
    teacher_id: String(data.teacher_id || ''),
    supervisor_id: String(data.supervisor_id || ''),
    monitoring_date: String(data.monitoring_date || ''),
    academic_year: String(data.academic_year || '2026/2027'),
    semester: String(data.semester || 'Ganjil'),
    subject_observed: String(data.subject_observed || ''),
    topic: String(data.topic || ''),
    class_name: String(data.class_name || ''),
    general_notes: String(data.general_notes || ''),
    conclusion: String(data.conclusion || ''),
    priority_issues: String(data.priority_issues || ''),
    status,
    school_name: String(data.school_name || ''),
    school_npsn: String(data.school_npsn || ''),
    school_level: String(data.school_level || ''),
    school_address: String(data.school_address || ''),
    school_district: String(data.school_district || ''),
    principal_name: String(data.principal_name || ''),
    teacher_name: String(data.teacher_name || ''),
    teacher_nip: String(data.teacher_nip || ''),
    teacher_subject: String(data.teacher_subject || ''),
    teacher_grade_level: String(data.teacher_grade_level || ''),
    teacher_email: String(data.teacher_email || ''),
    supervisor_name: String(data.supervisor_name || ''),
    supervisor_nip: String(data.supervisor_nip || ''),
    supervisor_role: supervisorRole,
    follow_up_done_count: doneCount,
    evidence_count:
      typeof data.evidence_count === 'number' ? data.evidence_count : evidences.length,
    details,
  };
}

export async function listMonitoring(
  user: User,
  options?: { schoolId?: string; q?: string }
): Promise<MonitoringFull[]> {
  const path = 'monitoring';
  const constraints: QueryConstraint[] = [];

  if (user.role === 'kepala_sekolah') {
    if (!user.school_id) return [];
    constraints.push(where('school_id', '==', user.school_id));
  } else if (user.role === 'guru') {
    constraints.push(where('teacher_email', '==', user.email.trim().toLowerCase()));
  } else if (options?.schoolId) {
    constraints.push(where('school_id', '==', options.schoolId));
  }

  constraints.push(limit(LIST_LIMIT));

  let items: MonitoringFull[] = [];
  try {
    const snap = await getDocs(query(collection(db, path), ...constraints));
    items = snap.docs.map((d) =>
      hydrateMonitoringDoc(d.id, d.data() as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  if (options?.schoolId && user.role !== 'pengawas') {
    items = items.filter((m) => m.school_id === options.schoolId);
  }

  const needle = (options?.q || '').trim().toLowerCase();
  if (needle) {
    items = items.filter(
      (m) =>
        m.school_name.toLowerCase().includes(needle) ||
        m.teacher_name.toLowerCase().includes(needle) ||
        m.subject_observed.toLowerCase().includes(needle) ||
        m.topic.toLowerCase().includes(needle)
    );
  }

  return items.sort((a, b) => b.monitoring_date.localeCompare(a.monitoring_date));
}

export async function getMonitoring(id: string): Promise<MonitoringFull> {
  const path = `monitoring/${id}`;
  let mSnap;
  try {
    mSnap = await getDoc(doc(db, 'monitoring', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!mSnap.exists()) {
    throw new Error('Data pemantauan tidak ditemukan.');
  }

  const evPath = `monitoring/${id}/evidences`;
  let evidences: EvidenceItem[] = [];
  try {
    const evSnap = await getDocs(query(collection(db, 'monitoring', id, 'evidences'), limit(100)));
    evidences = evSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        monitoring_detail_id: `${id}_a${Number(data.aspect_number || 1)}`,
        aspect_number: Number(data.aspect_number || 1),
        file_name: d.id,
        original_name: String(data.original_name || ''),
        file_type: (String(data.file_type || 'doc') as 'image' | 'pdf' | 'doc'),
        mime_type: String(data.mime_type || ''),
        file_size: Number(data.file_size || 0),
        data_url: String(data.data_url || ''),
        caption: String(data.caption || ''),
        uploaded_by_name: String(data.uploaded_by_name || ''),
        created_at: toIso(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, evPath);
  }

  return hydrateMonitoringDoc(mSnap.id, mSnap.data() as Record<string, unknown>, evidences);
}

export async function saveMonitoring(
  user: User,
  payload: {
    id?: string | null;
    school_id: string;
    teacher_id: string;
    monitoring_date: string;
    academic_year: string;
    semester: string;
    subject_observed: string;
    topic: string;
    class_name: string;
    general_notes: string;
    conclusion: string;
    priority_issues: string;
    status?: 'draft' | 'active' | 'archived';
    details: Array<{
      aspect_number: number;
      guiding_questions_checked: number[];
      critical_notes: string;
      improvement_plan: string;
      has_evidence: EvidenceStatus;
      evidence_notes?: string;
      evidence_count?: number;
      follow_up_status: FollowUpStatus;
      follow_up_date: string;
      action_notes: string;
    }>;
  }
): Promise<MonitoringFull> {
  const path = 'monitoring';
  const schoolId =
    user.role === 'kepala_sekolah' ? user.school_id || '' : trimMax(payload.school_id, 128);
  const teacherId = trimMax(payload.teacher_id, 128);
  const monDate = trimMax(payload.monitoring_date, 20);
  const subjectObserved = trimMax(payload.subject_observed, 140);

  if (!schoolId || !teacherId || !monDate || !subjectObserved) {
    throw new Error('Sekolah, guru, tanggal, dan mata pelajaran wajib diisi.');
  }

  let sSnap, tSnap;
  try {
    [sSnap, tSnap] = await Promise.all([
      getDoc(doc(db, 'schools', schoolId)),
      getDoc(doc(db, 'teachers', teacherId)),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `schools/${schoolId}`);
  }

  if (!sSnap.exists()) throw new Error('Data sekolah tidak ditemukan.');
  if (!tSnap.exists()) throw new Error('Data guru tidak ditemukan.');

  const sData = sSnap.data() as Record<string, unknown>;
  const tData = tSnap.data() as Record<string, unknown>;

  if (String(tData.school_id || '') !== schoolId) {
    throw new Error('Guru yang dipilih tidak terdaftar di sekolah tersebut.');
  }

  if (payload.id) {
    const existing = await getMonitoring(payload.id);
    const normalizedDetails = normalizeDetailsForFirestore(
      payload.details,
      existing.details,
      payload.id
    );
    const doneCount = normalizedDetails.filter((d) => d.follow_up_status === 'Selesai').length;
    const totalEvidence = normalizedDetails.reduce((acc, d) => acc + d.evidence_count, 0);

    try {
      await updateDoc(doc(db, path, payload.id), {
        school_name: trimMax(sData.name, 160),
        school_npsn: trimMax(sData.npsn, 30),
        school_level: trimMax(sData.level, 20),
        school_address: trimMax(sData.address, 400),
        school_district: trimMax(sData.district, 100),
        principal_name: trimMax(sData.principal_name, 120),
        teacher_name: trimMax(tData.name, 120),
        teacher_nip: trimMax(tData.nip, 40),
        teacher_subject: trimMax(tData.subject, 120),
        teacher_grade_level: trimMax(tData.grade_level, 60),
        teacher_email: trimMax(tData.email, 150).toLowerCase(),
        monitoring_date: monDate,
        academic_year: trimMax(payload.academic_year, 30),
        semester: trimMax(payload.semester, 20),
        subject_observed: subjectObserved,
        topic: trimMax(payload.topic, 250),
        class_name: trimMax(payload.class_name, 60),
        general_notes: trimMax(payload.general_notes, 4000),
        conclusion: trimMax(payload.conclusion, 4000),
        priority_issues: trimMax(payload.priority_issues, 4000),
        status: payload.status || 'active',
        details: normalizedDetails,
        follow_up_done_count: doneCount,
        evidence_count: Math.max(totalEvidence, existing.evidence_count),
        updatedAt: serverTimestamp(),
      });
      return await getMonitoring(payload.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${path}/${payload.id}`);
    }
  } else {
    const normalizedDetails = normalizeDetailsForFirestore(payload.details);
    const doneCount = normalizedDetails.filter((d) => d.follow_up_status === 'Selesai').length;

    try {
      const ref = await addDoc(collection(db, path), {
        school_id: schoolId,
        school_name: trimMax(sData.name, 160),
        school_npsn: trimMax(sData.npsn, 30),
        school_level: trimMax(sData.level, 20),
        school_address: trimMax(sData.address, 400),
        school_district: trimMax(sData.district, 100),
        principal_name: trimMax(sData.principal_name, 120),
        teacher_id: teacherId,
        teacher_name: trimMax(tData.name, 120),
        teacher_nip: trimMax(tData.nip, 40),
        teacher_subject: trimMax(tData.subject, 120),
        teacher_grade_level: trimMax(tData.grade_level, 60),
        teacher_email: trimMax(tData.email, 150).toLowerCase(),
        supervisor_id: user.id,
        supervisor_name: trimMax(user.name, 120),
        supervisor_nip: trimMax(user.nip, 40),
        supervisor_role: user.role,
        monitoring_date: monDate,
        academic_year: trimMax(payload.academic_year, 30),
        semester: trimMax(payload.semester, 20),
        subject_observed: subjectObserved,
        topic: trimMax(payload.topic, 250),
        class_name: trimMax(payload.class_name, 60),
        general_notes: trimMax(payload.general_notes, 4000),
        conclusion: trimMax(payload.conclusion, 4000),
        priority_issues: trimMax(payload.priority_issues, 4000),
        status: payload.status || 'active',
        details: normalizedDetails,
        follow_up_done_count: doneCount,
        evidence_count: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return await getMonitoring(ref.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }
}

export async function deleteMonitoring(id: string): Promise<void> {
  try {
    const evSnap = await getDocs(query(collection(db, 'monitoring', id, 'evidences'), limit(100)));
    await Promise.all(
      evSnap.docs.map((d) => deleteDoc(doc(db, 'monitoring', id, 'evidences', d.id)))
    );
    await deleteDoc(doc(db, 'monitoring', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `monitoring/${id}`);
  }
}

// ---------- FOLLOW UPS ----------

export async function listFollowUps(
  user: User,
  options?: { status?: string; q?: string }
): Promise<FollowUpRow[]> {
  const monitorings = await listMonitoring(user);
  const rows: FollowUpRow[] = [];

  for (const m of monitorings) {
    for (const d of m.details) {
      rows.push({
        id: `${m.id}_a${d.aspect_number}`,
        monitoring_detail_id: d.id,
        status: d.follow_up.status,
        follow_up_date: d.follow_up.follow_up_date,
        action_notes: d.follow_up.action_notes,
        updated_at: d.follow_up.updated_at,
        aspect_number: d.aspect_number,
        aspect_name: d.aspect_name,
        critical_notes: d.critical_notes,
        improvement_plan: d.improvement_plan,
        has_evidence: d.has_evidence,
        monitoring_id: m.id,
        monitoring_date: m.monitoring_date,
        subject_observed: m.subject_observed,
        school_id: m.school_id,
        school_name: m.school_name,
        teacher_id: m.teacher_id,
        teacher_name: m.teacher_name,
        evidence_count: d.evidence.length || 0,
      });
    }
  }

  let filtered = rows;
  if (options?.status && options.status !== 'Semua') {
    filtered = filtered.filter((r) => r.status === options.status);
  }
  const needle = (options?.q || '').trim().toLowerCase();
  if (needle) {
    filtered = filtered.filter(
      (r) =>
        r.school_name.toLowerCase().includes(needle) ||
        r.teacher_name.toLowerCase().includes(needle) ||
        r.aspect_name.toLowerCase().includes(needle) ||
        r.improvement_plan.toLowerCase().includes(needle)
    );
  }
  return filtered;
}

export async function updateFollowUp(
  monitoringId: string,
  aspectNumber: number,
  payload: {
    status: FollowUpStatus;
    follow_up_date: string;
    action_notes: string;
  }
): Promise<void> {
  const mon = await getMonitoring(monitoringId);
  const now = new Date().toISOString();

  const updatedDetails = normalizeDetailsForFirestore(
    mon.details.map((d) =>
      d.aspect_number === aspectNumber
        ? {
            aspect_number: d.aspect_number,
            guiding_questions_checked: d.guiding_questions_checked,
            critical_notes: d.critical_notes,
            improvement_plan: d.improvement_plan,
            has_evidence: d.has_evidence,
            evidence_notes: d.evidence_notes,
            evidence_count: d.evidence.length,
            follow_up_status: normalizeFollowUpStatus(payload.status),
            follow_up_date: trimMax(payload.follow_up_date, 20),
            action_notes: trimMax(payload.action_notes, 3000),
          }
        : {
            aspect_number: d.aspect_number,
            guiding_questions_checked: d.guiding_questions_checked,
            critical_notes: d.critical_notes,
            improvement_plan: d.improvement_plan,
            has_evidence: d.has_evidence,
            evidence_notes: d.evidence_notes,
            evidence_count: d.evidence.length,
            follow_up_status: d.follow_up.status,
            follow_up_date: d.follow_up.follow_up_date,
            action_notes: d.follow_up.action_notes,
          }
    ),
    mon.details,
    monitoringId
  );

  const doneCount = updatedDetails.filter((d) => d.follow_up_status === 'Selesai').length;
  try {
    await updateDoc(doc(db, 'monitoring', monitoringId), {
      details: updatedDetails.map((d) =>
        d.aspect_number === aspectNumber ? { ...d, updated_at: now } : d
      ),
      follow_up_done_count: doneCount,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `monitoring/${monitoringId}`);
  }
}

// ---------- DASHBOARD AGGREGATION ----------

export async function getDashboardData(user: User): Promise<DashboardData> {
  const [schools, teachers, monitorings] = await Promise.all([
    listSchools(user),
    listTeachers(user),
    listMonitoring(user),
  ]);

  let followUpCompleted = 0;
  let followUpPending = 0;

  const aspectBuckets = MONITORING_ASPECTS.map((a) => ({
    aspectNumber: a.aspectNumber,
    aspectName: a.aspectName,
    shortTitle: a.shortTitle,
    totalObservations: 0,
    withNotes: 0,
    withEvidence: 0,
    followUpDone: 0,
    followUpProcess: 0,
    followUpPending: 0,
  }));

  for (const m of monitorings) {
    for (const d of m.details) {
      const bucket = aspectBuckets[d.aspect_number - 1];
      if (!bucket) continue;
      bucket.totalObservations += 1;
      if (d.critical_notes.trim()) bucket.withNotes += 1;
      if (d.has_evidence === 'Ada') bucket.withEvidence += 1;
      if (d.follow_up.status === 'Selesai') {
        bucket.followUpDone += 1;
        followUpCompleted += 1;
      } else if (d.follow_up.status === 'Proses') {
        bucket.followUpProcess += 1;
        followUpPending += 1;
      } else {
        bucket.followUpPending += 1;
        followUpPending += 1;
      }
    }
  }

  return {
    stats: {
      totalSchools: schools.length,
      totalTeachers: teachers.length,
      totalMonitoring: monitorings.length,
      followUpCompleted,
      followUpPending,
    },
    aspectSummary: aspectBuckets,
    recentMonitoring: monitorings.slice(0, 8),
  };
}

// ---------- EVIDENCES (CLIENT COMPRESSION + SUBCOLLECTION) ----------

async function compressImageToDataUrl(
  file: File
): Promise<{ dataUrl: string; fileSize: number; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1280;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Gagal memproses gambar.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);

      let quality = 0.78;
      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length > 900000) {
        quality = 0.58;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      if (dataUrl.length > 940000) {
        reject(new Error('Ukuran foto terlalu besar setelah dikompres. Pilih foto di bawah 2 MB.'));
        return;
      }
      const approxBytes = Math.max(1, Math.floor((dataUrl.split(',')[1]?.length || 1) * 0.75));
      resolve({ dataUrl, fileSize: Math.min(approxBytes, 695000), mimeType: 'image/jpeg' });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gagal membaca berkas gambar.'));
    };
    img.src = url;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadMonitoringEvidence(
  user: User,
  monitoringId: string,
  aspectNumber: number,
  file: File,
  caption: string
): Promise<EvidenceItem> {
  const lowerName = file.name.toLowerCase();
  const isImage =
    file.type.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp)$/.test(lowerName);
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');

  let fileType: 'image' | 'pdf' | 'doc' = 'doc';
  let mimeType = file.type || 'application/octet-stream';
  let fileSize = file.size;
  let dataUrl = '';

  if (isImage) {
    fileType = 'image';
    const compressed = await compressImageToDataUrl(file);
    dataUrl = compressed.dataUrl;
    fileSize = compressed.fileSize;
    mimeType = compressed.mimeType;
  } else {
    fileType = isPdf ? 'pdf' : 'doc';
    if (file.size > 650 * 1024) {
      throw new Error(
        'Ukuran dokumen PDF/Word maksimal 650 KB agar tersimpan aman di database cloud. Untuk berkas besar, perkecil/kompres PDF terlebih dahulu.'
      );
    }
    dataUrl = await readFileAsDataUrl(file);
    if (dataUrl.length > 955000) {
      throw new Error('Ukuran dokumen melebihi batas penyimpanan cloud (650 KB).');
    }
  }

  const evPath = `monitoring/${monitoringId}/evidences`;
  let createdSnap;
  try {
    const ref = await addDoc(collection(db, 'monitoring', monitoringId, 'evidences'), {
      monitoring_id: monitoringId,
      aspect_number: aspectNumber,
      original_name: trimMax(file.name, 200) || 'bukti-empiris',
      file_type: fileType,
      mime_type: trimMax(mimeType, 120),
      file_size: Math.max(1, Math.min(700000, Math.round(fileSize))),
      data_url: dataUrl,
      caption: trimMax(caption, 300),
      uploaded_by: user.id,
      uploaded_by_name: trimMax(user.name, 120),
      createdAt: serverTimestamp(),
    });
    createdSnap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, evPath);
  }

  // Update evidence counters & status on parent monitoring document
  const mon = await getMonitoring(monitoringId);
  const totalEvidence = mon.details.reduce((sum, d) => sum + d.evidence.length, 0);
  const updatedDetails = normalizeDetailsForFirestore(
    mon.details.map((d) =>
      d.aspect_number === aspectNumber
        ? {
            aspect_number: d.aspect_number,
            guiding_questions_checked: d.guiding_questions_checked,
            critical_notes: d.critical_notes,
            improvement_plan: d.improvement_plan,
            has_evidence: 'Ada',
            evidence_notes: d.evidence_notes,
            evidence_count: d.evidence.length,
            follow_up_status: d.follow_up.status,
            follow_up_date: d.follow_up.follow_up_date,
            action_notes: d.follow_up.action_notes,
          }
        : {
            aspect_number: d.aspect_number,
            guiding_questions_checked: d.guiding_questions_checked,
            critical_notes: d.critical_notes,
            improvement_plan: d.improvement_plan,
            has_evidence: d.has_evidence,
            evidence_notes: d.evidence_notes,
            evidence_count: d.evidence.length,
            follow_up_status: d.follow_up.status,
            follow_up_date: d.follow_up.follow_up_date,
            action_notes: d.follow_up.action_notes,
          }
    ),
    mon.details,
    monitoringId
  );

  try {
    await updateDoc(doc(db, 'monitoring', monitoringId), {
      details: updatedDetails,
      evidence_count: totalEvidence,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `monitoring/${monitoringId}`);
  }

  const d = (createdSnap.data() || {}) as Record<string, unknown>;
  return {
    id: createdSnap.id,
    monitoring_detail_id: `${monitoringId}_a${aspectNumber}`,
    aspect_number: aspectNumber,
    file_name: createdSnap.id,
    original_name: String(d.original_name || ''),
    file_type: fileType,
    mime_type: mimeType,
    file_size: Number(d.file_size || fileSize),
    data_url: String(d.data_url || dataUrl),
    caption: String(d.caption || ''),
    uploaded_by_name: String(d.uploaded_by_name || user.name),
    created_at: toIso(d.createdAt),
  };
}

export async function deleteMonitoringEvidence(
  monitoringId: string,
  aspectNumber: number,
  evidenceId: string
): Promise<void> {
  const evPath = `monitoring/${monitoringId}/evidences/${evidenceId}`;
  try {
    await deleteDoc(doc(db, 'monitoring', monitoringId, 'evidences', evidenceId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, evPath);
  }

  const mon = await getMonitoring(monitoringId);
  const totalEvidence = mon.details.reduce((sum, d) => sum + d.evidence.length, 0);
  const updatedDetails = normalizeDetailsForFirestore(
    mon.details.map((d) => ({
      aspect_number: d.aspect_number,
      guiding_questions_checked: d.guiding_questions_checked,
      critical_notes: d.critical_notes,
      improvement_plan: d.improvement_plan,
      has_evidence:
        d.aspect_number === aspectNumber && d.evidence.length === 0 && !d.evidence_notes
          ? 'Belum Ada'
          : d.has_evidence,
      evidence_notes: d.evidence_notes,
      evidence_count: d.evidence.length,
      follow_up_status: d.follow_up.status,
      follow_up_date: d.follow_up.follow_up_date,
      action_notes: d.follow_up.action_notes,
    })),
    mon.details,
    monitoringId
  );

  try {
    await updateDoc(doc(db, 'monitoring', monitoringId), {
      details: updatedDetails,
      evidence_count: totalEvidence,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `monitoring/${monitoringId}`);
  }
}

// ---------- COACHING REFLECTIONS ----------

function normalizeTask1Rows(raw: unknown): CoachingTask1Row[] {
  const arr = Array.isArray(raw) ? raw : [];
  const map = new Map<string, Record<string, unknown>>();
  for (const item of arr) {
    if (item && typeof item === 'object' && 'aspect_key' in item) {
      map.set(String((item as Record<string, unknown>).aspect_key), item as Record<string, unknown>);
    }
  }
  return COACHING_TASK1_ASPECTS.map((def) => {
    const found = map.get(def.key);
    return {
      aspect_key: def.key,
      aspect_label: def.label,
      found_condition: trimMax(found?.found_condition, 2000),
      expected_condition: trimMax(found?.expected_condition, 2000),
      gap: trimMax(found?.gap, 2000),
    };
  });
}

function normalizeProducts(raw: unknown): CoachingProductItem[] {
  const arr = Array.isArray(raw) ? raw : [];
  const map = new Map<string, Record<string, unknown>>();
  for (const item of arr) {
    if (item && typeof item === 'object' && 'key' in item) {
      map.set(String((item as Record<string, unknown>).key), item as Record<string, unknown>);
    }
  }
  return COACHING_PRODUCTS_LIST.map((def) => {
    const found = map.get(def.key);
    return {
      key: def.key,
      label: def.label,
      completed: Boolean(found?.completed),
      notes: trimMax(found?.notes, 1000),
    };
  });
}

function mapCoachingDoc(id: string, data: Record<string, unknown>): CoachingReflection {
  const roleRaw = String(data.supervisor_role || 'pengawas');
  const supervisorRole: UserRole =
    roleRaw === 'kepala_sekolah' || roleRaw === 'guru' ? roleRaw : 'pengawas';

  return {
    id,
    school_id: String(data.school_id || ''),
    teacher_id: String(data.teacher_id || ''),
    supervisor_id: String(data.supervisor_id || ''),
    monitoring_id: data.monitoring_id ? String(data.monitoring_id) : null,
    session_date: String(data.session_date || ''),
    subject_name: String(data.subject_name || ''),
    topic: String(data.topic || ''),
    task1_rows: normalizeTask1Rows(data.task1_rows),
    coaching_opening: String(data.coaching_opening || ''),
    coaching_evidence_probe: String(data.coaching_evidence_probe || ''),
    coaching_gap_probe: String(data.coaching_gap_probe || ''),
    coaching_alternatives: String(data.coaching_alternatives || ''),
    plan_priority: String(data.plan_priority || ''),
    plan_agreed_steps: String(data.plan_agreed_steps || ''),
    plan_support_needed: String(data.plan_support_needed || ''),
    plan_success_indicators: String(data.plan_success_indicators || ''),
    plan_evidence_to_collect: String(data.plan_evidence_to_collect || ''),
    plan_next_monitoring_date: String(data.plan_next_monitoring_date || ''),
    products: normalizeProducts(data.products),
    individual_reflection: String(data.individual_reflection || ''),
    school_name: String(data.school_name || ''),
    school_npsn: String(data.school_npsn || ''),
    school_level: String(data.school_level || ''),
    school_address: String(data.school_address || ''),
    principal_name: String(data.principal_name || ''),
    teacher_name: String(data.teacher_name || ''),
    teacher_nip: String(data.teacher_nip || ''),
    teacher_email: String(data.teacher_email || ''),
    supervisor_name: String(data.supervisor_name || ''),
    supervisor_nip: String(data.supervisor_nip || ''),
    supervisor_role: supervisorRole,
    created_at: toIso(data.createdAt),
    updated_at: toIso(data.updatedAt),
  };
}

export async function listCoaching(user: User, q?: string): Promise<CoachingReflection[]> {
  const path = 'coaching_reflections';
  const constraints: QueryConstraint[] = [];
  if (user.role === 'kepala_sekolah') {
    if (!user.school_id) return [];
    constraints.push(where('school_id', '==', user.school_id));
  } else if (user.role === 'guru') {
    constraints.push(where('teacher_email', '==', user.email.trim().toLowerCase()));
  }
  constraints.push(limit(LIST_LIMIT));

  let items: CoachingReflection[] = [];
  try {
    const snap = await getDocs(query(collection(db, path), ...constraints));
    items = snap.docs.map((d) => mapCoachingDoc(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  const needle = (q || '').trim().toLowerCase();
  if (needle) {
    items = items.filter(
      (item) =>
        item.school_name.toLowerCase().includes(needle) ||
        item.teacher_name.toLowerCase().includes(needle) ||
        item.subject_name.toLowerCase().includes(needle) ||
        item.topic.toLowerCase().includes(needle) ||
        item.plan_priority.toLowerCase().includes(needle)
    );
  }
  return items.sort((a, b) => b.session_date.localeCompare(a.session_date));
}

export async function getCoaching(id: string): Promise<CoachingReflection> {
  try {
    const snap = await getDoc(doc(db, 'coaching_reflections', id));
    if (!snap.exists()) throw new Error('Data pembinaan & refleksi tidak ditemukan.');
    return mapCoachingDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (err) {
    if (err instanceof Error && err.message.includes('tidak ditemukan')) throw err;
    handleFirestoreError(err, OperationType.GET, `coaching_reflections/${id}`);
  }
}

export async function saveCoaching(
  user: User,
  payload: Omit<
    CoachingReflection,
    'id' | 'supervisor_id' | 'school_name' | 'teacher_name' | 'supervisor_name' | 'created_at' | 'updated_at'
  > & { id?: string | null }
): Promise<CoachingReflection> {
  const path = 'coaching_reflections';
  const schoolId =
    user.role === 'kepala_sekolah' ? user.school_id || '' : trimMax(payload.school_id, 128);
  const teacherId = trimMax(payload.teacher_id, 128);
  const sessionDate = trimMax(payload.session_date, 20);

  if (!schoolId || !teacherId || !sessionDate) {
    throw new Error('Sekolah, guru, dan tanggal sesi pembinaan wajib diisi.');
  }

  let sSnap, tSnap;
  try {
    [sSnap, tSnap] = await Promise.all([
      getDoc(doc(db, 'schools', schoolId)),
      getDoc(doc(db, 'teachers', teacherId)),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `schools/${schoolId}`);
  }

  if (!sSnap.exists()) throw new Error('Data sekolah tidak ditemukan.');
  if (!tSnap.exists()) throw new Error('Data guru tidak ditemukan.');

  const sData = sSnap.data() as Record<string, unknown>;
  const tData = tSnap.data() as Record<string, unknown>;
  if (String(tData.school_id || '') !== schoolId) {
    throw new Error('Guru yang dipilih tidak terdaftar di sekolah tersebut.');
  }

  const commonFields = {
    school_name: trimMax(sData.name, 160),
    school_npsn: trimMax(sData.npsn, 30),
    school_level: trimMax(sData.level, 20),
    school_address: trimMax(sData.address, 400),
    principal_name: trimMax(sData.principal_name, 120),
    teacher_name: trimMax(tData.name, 120),
    teacher_nip: trimMax(tData.nip, 40),
    teacher_email: trimMax(tData.email, 150).toLowerCase(),
    monitoring_id: trimMax(payload.monitoring_id || '', 128),
    session_date: sessionDate,
    subject_name: trimMax(payload.subject_name, 140),
    topic: trimMax(payload.topic, 250),
    task1_rows: normalizeTask1Rows(payload.task1_rows),
    coaching_opening: trimMax(payload.coaching_opening, 3000),
    coaching_evidence_probe: trimMax(payload.coaching_evidence_probe, 3000),
    coaching_gap_probe: trimMax(payload.coaching_gap_probe, 3000),
    coaching_alternatives: trimMax(payload.coaching_alternatives, 3000),
    plan_priority: trimMax(payload.plan_priority, 2000),
    plan_agreed_steps: trimMax(payload.plan_agreed_steps, 3000),
    plan_support_needed: trimMax(payload.plan_support_needed, 2000),
    plan_success_indicators: trimMax(payload.plan_success_indicators, 2000),
    plan_evidence_to_collect: trimMax(payload.plan_evidence_to_collect, 2000),
    plan_next_monitoring_date: trimMax(payload.plan_next_monitoring_date, 100),
    products: normalizeProducts(payload.products),
    individual_reflection: trimMax(payload.individual_reflection, 5000),
  };

  if (payload.id) {
    try {
      await updateDoc(doc(db, path, payload.id), {
        ...commonFields,
        updatedAt: serverTimestamp(),
      });
      return await getCoaching(payload.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${path}/${payload.id}`);
    }
  } else {
    try {
      const ref = await addDoc(collection(db, path), {
        school_id: schoolId,
        teacher_id: teacherId,
        supervisor_id: user.id,
        supervisor_name: trimMax(user.name, 120),
        supervisor_nip: trimMax(user.nip, 40),
        supervisor_role: user.role,
        ...commonFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return await getCoaching(ref.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }
}

export async function deleteCoaching(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'coaching_reflections', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `coaching_reflections/${id}`);
  }
}

// ---------- COMPUTATIONAL ANALYSES ----------

function mapComputationalDoc(id: string, data: Record<string, unknown>): ComputationalAnalysis {
  const roleRaw = String(data.supervisor_role || 'pengawas');
  const supervisorRole: UserRole =
    roleRaw === 'kepala_sekolah' || roleRaw === 'guru' ? roleRaw : 'pengawas';

  return {
    id,
    school_id: String(data.school_id || ''),
    teacher_id: String(data.teacher_id || ''),
    supervisor_id: String(data.supervisor_id || ''),
    monitoring_id: data.monitoring_id ? String(data.monitoring_id) : null,
    session_date: String(data.session_date || ''),
    subject_name: String(data.subject_name || ''),
    class_name: String(data.class_name || ''),
    supervision_case: String(data.supervision_case || ''),
    ct_decomposition: String(data.ct_decomposition || ''),
    ct_pattern_recognition: String(data.ct_pattern_recognition || ''),
    ct_abstraction: String(data.ct_abstraction || ''),
    ct_algorithmic_thinking: String(data.ct_algorithmic_thinking || ''),
    reflection: String(data.reflection || ''),
    school_name: String(data.school_name || ''),
    school_npsn: String(data.school_npsn || ''),
    school_level: String(data.school_level || ''),
    school_address: String(data.school_address || ''),
    principal_name: String(data.principal_name || ''),
    teacher_name: String(data.teacher_name || ''),
    teacher_nip: String(data.teacher_nip || ''),
    teacher_email: String(data.teacher_email || ''),
    supervisor_name: String(data.supervisor_name || ''),
    supervisor_nip: String(data.supervisor_nip || ''),
    supervisor_role: supervisorRole,
    created_at: toIso(data.createdAt),
    updated_at: toIso(data.updatedAt),
  };
}

export async function listComputational(
  user: User,
  q?: string
): Promise<ComputationalAnalysis[]> {
  const path = 'computational_analyses';
  const constraints: QueryConstraint[] = [];
  if (user.role === 'kepala_sekolah') {
    if (!user.school_id) return [];
    constraints.push(where('school_id', '==', user.school_id));
  } else if (user.role === 'guru') {
    constraints.push(where('teacher_email', '==', user.email.trim().toLowerCase()));
  }
  constraints.push(limit(LIST_LIMIT));

  let items: ComputationalAnalysis[] = [];
  try {
    const snap = await getDocs(query(collection(db, path), ...constraints));
    items = snap.docs.map((d) => mapComputationalDoc(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  const needle = (q || '').trim().toLowerCase();
  if (needle) {
    items = items.filter(
      (item) =>
        item.school_name.toLowerCase().includes(needle) ||
        item.teacher_name.toLowerCase().includes(needle) ||
        item.subject_name.toLowerCase().includes(needle) ||
        item.supervision_case.toLowerCase().includes(needle)
    );
  }
  return items.sort((a, b) => b.session_date.localeCompare(a.session_date));
}

export async function getComputational(id: string): Promise<ComputationalAnalysis> {
  try {
    const snap = await getDoc(doc(db, 'computational_analyses', id));
    if (!snap.exists()) throw new Error('Data analisis komputasional tidak ditemukan.');
    return mapComputationalDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (err) {
    if (err instanceof Error && err.message.includes('tidak ditemukan')) throw err;
    handleFirestoreError(err, OperationType.GET, `computational_analyses/${id}`);
  }
}

export async function saveComputational(
  user: User,
  payload: Omit<
    ComputationalAnalysis,
    'id' | 'supervisor_id' | 'school_name' | 'teacher_name' | 'supervisor_name' | 'created_at' | 'updated_at'
  > & { id?: string | null }
): Promise<ComputationalAnalysis> {
  const path = 'computational_analyses';
  const schoolId =
    user.role === 'kepala_sekolah' ? user.school_id || '' : trimMax(payload.school_id, 128);
  const teacherId = trimMax(payload.teacher_id, 128);
  const sessionDate = trimMax(payload.session_date, 20);

  if (!schoolId || !teacherId || !sessionDate) {
    throw new Error('Sekolah, guru, dan tanggal sesi wajib diisi.');
  }

  let sSnap, tSnap;
  try {
    [sSnap, tSnap] = await Promise.all([
      getDoc(doc(db, 'schools', schoolId)),
      getDoc(doc(db, 'teachers', teacherId)),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `schools/${schoolId}`);
  }

  if (!sSnap.exists()) throw new Error('Data sekolah tidak ditemukan.');
  if (!tSnap.exists()) throw new Error('Data guru tidak ditemukan.');

  const sData = sSnap.data() as Record<string, unknown>;
  const tData = tSnap.data() as Record<string, unknown>;
  if (String(tData.school_id || '') !== schoolId) {
    throw new Error('Guru tidak ditemukan pada sekolah yang dipilih.');
  }

  const commonFields = {
    school_name: trimMax(sData.name, 160),
    school_npsn: trimMax(sData.npsn, 30),
    school_level: trimMax(sData.level, 20),
    school_address: trimMax(sData.address, 400),
    principal_name: trimMax(sData.principal_name, 120),
    teacher_name: trimMax(tData.name, 120),
    teacher_nip: trimMax(tData.nip, 40),
    teacher_email: trimMax(tData.email, 150).toLowerCase(),
    monitoring_id: trimMax(payload.monitoring_id || '', 128),
    session_date: sessionDate,
    subject_name: trimMax(payload.subject_name, 140),
    class_name: trimMax(payload.class_name, 60),
    supervision_case: trimMax(payload.supervision_case, 5000),
    ct_decomposition: trimMax(payload.ct_decomposition, 4000),
    ct_pattern_recognition: trimMax(payload.ct_pattern_recognition, 4000),
    ct_abstraction: trimMax(payload.ct_abstraction, 4000),
    ct_algorithmic_thinking: trimMax(payload.ct_algorithmic_thinking, 4000),
    reflection: trimMax(payload.reflection, 5000),
  };

  if (payload.id) {
    try {
      await updateDoc(doc(db, path, payload.id), {
        ...commonFields,
        updatedAt: serverTimestamp(),
      });
      return await getComputational(payload.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${path}/${payload.id}`);
    }
  } else {
    try {
      const ref = await addDoc(collection(db, path), {
        school_id: schoolId,
        teacher_id: teacherId,
        supervisor_id: user.id,
        supervisor_name: trimMax(user.name, 120),
        supervisor_nip: trimMax(user.nip, 40),
        supervisor_role: user.role,
        ...commonFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return await getComputational(ref.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }
}

export async function deleteComputational(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'computational_analyses', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `computational_analyses/${id}`);
  }
}

// ---------- WORD IMPORT HELPERS ----------

async function resolveSchoolAndTeacherForImport(
  user: User,
  schoolField: { label: string; code: string },
  teacherField: { label: string; code: string }
): Promise<{ school: School; teacher: Teacher }> {
  const schools = await listSchools(user);
  const teachers = await listTeachers(user);

  let school: School | undefined;
  if (user.role === 'kepala_sekolah') {
    school = schools.find((s) => s.id === user.school_id);
  } else {
    if (schoolField.code) {
      school = schools.find((s) => s.npsn.trim() === schoolField.code.trim());
    }
    if (!school && schoolField.label) {
      const lbl = schoolField.label.toLowerCase();
      school = schools.find((s) => s.name.toLowerCase() === lbl);
    }
  }
  if (!school) {
    throw new Error(
      `Sekolah "${schoolField.label || schoolField.code || 'kosong'}" tidak ditemukan. Pastikan Nama Sekolah atau NPSN sesuai data AKAR.`
    );
  }

  const schoolTeachers = teachers.filter((t) => t.school_id === school!.id);
  let teacher: Teacher | undefined;
  if (teacherField.code) {
    teacher = schoolTeachers.find((t) => t.nip.trim() === teacherField.code.trim());
  }
  if (!teacher && teacherField.label) {
    const lbl = teacherField.label.toLowerCase();
    teacher = schoolTeachers.find((t) => t.name.toLowerCase() === lbl);
  }
  if (!teacher) {
    throw new Error(
      `Guru "${teacherField.label || teacherField.code || 'kosong'}" tidak ditemukan di sekolah tersebut.`
    );
  }

  return { school, teacher };
}

export async function importMonitoringFromDocx(
  user: User,
  file: File
): Promise<{ createdMonitoringCount: number; updatedDetailsCount: number }> {
  const parsed = await parseMonitoringDocxFile(file);

  if (parsed.monitoringId) {
    const existing = await getMonitoring(parsed.monitoringId);
    const parsedMap = new Map(parsed.parsedAspects.map((a) => [a.aspectNumber, a]));
    let updatedDetailsCount = 0;

    const mergedDetails = existing.details.map((d) => {
      const incoming = parsedMap.get(d.aspect_number);
      if (!incoming) {
        return {
          aspect_number: d.aspect_number,
          guiding_questions_checked: d.guiding_questions_checked,
          critical_notes: d.critical_notes,
          improvement_plan: d.improvement_plan,
          has_evidence: d.has_evidence,
          evidence_notes: d.evidence_notes,
          evidence_count: d.evidence.length,
          follow_up_status: d.follow_up.status,
          follow_up_date: d.follow_up.follow_up_date,
          action_notes: d.follow_up.action_notes,
        };
      }
      updatedDetailsCount++;
      const nextStatus: FollowUpStatus =
        d.follow_up.status === 'Belum Dilaksanakan' && incoming.hasEvidence === 'Ada'
          ? 'Proses'
          : d.follow_up.status;
      return {
        aspect_number: d.aspect_number,
        guiding_questions_checked: d.guiding_questions_checked,
        critical_notes:
          user.role === 'guru'
            ? d.critical_notes
            : incoming.criticalNotes || d.critical_notes,
        improvement_plan: incoming.improvementPlan || d.improvement_plan,
        has_evidence: incoming.hasEvidence || d.has_evidence,
        evidence_notes: incoming.evidenceNotes || d.evidence_notes,
        evidence_count: d.evidence.length,
        follow_up_status: nextStatus,
        follow_up_date: d.follow_up.follow_up_date,
        action_notes: incoming.evidenceNotes || d.follow_up.action_notes,
      };
    });

    const normalized = normalizeDetailsForFirestore(
      mergedDetails,
      existing.details,
      existing.id
    );
    const doneCount = normalized.filter((d) => d.follow_up_status === 'Selesai').length;

    try {
      const updatePayload: Record<string, unknown> = {
        details: normalized,
        follow_up_done_count: doneCount,
        conclusion: parsed.conclusion || existing.conclusion || '',
        priority_issues: parsed.priorityIssues || existing.priority_issues || '',
        updatedAt: serverTimestamp(),
      };
      await updateDoc(doc(db, 'monitoring', existing.id), updatePayload);
      return { createdMonitoringCount: 0, updatedDetailsCount };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `monitoring/${existing.id}`);
    }
  } else {
    if (user.role === 'guru') {
      throw new Error(
        'Guru tidak dapat membuat sesi pemantauan baru dari Word. Sertakan ID Pemantauan yang dibuat oleh Pengawas atau Kepala Sekolah.'
      );
    }

    const { school, teacher } = await resolveSchoolAndTeacherForImport(
      user,
      parsed.schoolField,
      parsed.teacherField
    );

    const parsedMap = new Map(parsed.parsedAspects.map((a) => [a.aspectNumber, a]));
    const detailsPayload = MONITORING_ASPECTS.map((aspect) => {
      const incoming = parsedMap.get(aspect.aspectNumber);
      const hasEv: EvidenceStatus = incoming?.hasEvidence || 'Belum Ada';
      return {
        aspect_number: aspect.aspectNumber,
        guiding_questions_checked: [],
        critical_notes: incoming?.criticalNotes || '',
        improvement_plan: incoming?.improvementPlan || '',
        has_evidence: hasEv,
        evidence_notes: incoming?.evidenceNotes || '',
        evidence_count: 0,
        follow_up_status: (hasEv === 'Ada' ? 'Proses' : 'Belum Dilaksanakan') as FollowUpStatus,
        follow_up_date: hasEv === 'Ada' ? parsed.monitoringDate : '',
        action_notes: incoming?.evidenceNotes || '',
      };
    });

    await saveMonitoring(user, {
      school_id: school.id,
      teacher_id: teacher.id,
      monitoring_date: parsed.monitoringDate,
      academic_year: '2026/2027',
      semester: 'Ganjil',
      subject_observed: parsed.subjectObserved || teacher.subject || 'Pembelajaran Umum',
      topic: parsed.topic,
      class_name: parsed.className || teacher.grade_level,
      general_notes: 'Diimpor dari dokumen Microsoft Word (.docx).',
      conclusion: parsed.conclusion,
      priority_issues: parsed.priorityIssues,
      status: 'active',
      details: detailsPayload,
    });

    return { createdMonitoringCount: 1, updatedDetailsCount: parsed.parsedAspects.length };
  }
}

export async function importCoachingFromDocx(
  user: User,
  file: File
): Promise<{ id: string; createdCount: number; updatedCount: number }> {
  const parsed = await parseCoachingDocxFile(file);

  if (parsed.coachingId) {
    const existing = await getCoaching(parsed.coachingId);
    if (user.role === 'guru') {
      const mergedProducts = existing.products.map((ep, i) => ({
        ...ep,
        notes: parsed.products[i]?.notes || ep.notes,
      }));
      try {
        await updateDoc(doc(db, 'coaching_reflections', existing.id), {
          plan_agreed_steps: parsed.planAgreedSteps || existing.plan_agreed_steps,
          plan_evidence_to_collect:
            parsed.planEvidenceToCollect || existing.plan_evidence_to_collect,
          products: mergedProducts,
          updatedAt: serverTimestamp(),
        });
        return { id: existing.id, createdCount: 0, updatedCount: 1 };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `coaching_reflections/${existing.id}`);
      }
    }

    const updated = await saveCoaching(user, {
      id: existing.id,
      school_id: existing.school_id,
      teacher_id: existing.teacher_id,
      monitoring_id: existing.monitoring_id,
      session_date: parsed.sessionDate || existing.session_date,
      subject_name: parsed.subjectName || existing.subject_name,
      topic: parsed.topic || existing.topic,
      task1_rows: parsed.task1Rows,
      coaching_opening: parsed.coachingOpening || existing.coaching_opening,
      coaching_evidence_probe:
        parsed.coachingEvidenceProbe || existing.coaching_evidence_probe,
      coaching_gap_probe: parsed.coachingGapProbe || existing.coaching_gap_probe,
      coaching_alternatives: parsed.coachingAlternatives || existing.coaching_alternatives,
      plan_priority: parsed.planPriority || existing.plan_priority,
      plan_agreed_steps: parsed.planAgreedSteps || existing.plan_agreed_steps,
      plan_support_needed: parsed.planSupportNeeded || existing.plan_support_needed,
      plan_success_indicators:
        parsed.planSuccessIndicators || existing.plan_success_indicators,
      plan_evidence_to_collect:
        parsed.planEvidenceToCollect || existing.plan_evidence_to_collect,
      plan_next_monitoring_date:
        parsed.planNextMonitoringDate || existing.plan_next_monitoring_date,
      products: parsed.products,
      individual_reflection:
        parsed.individualReflection || existing.individual_reflection,
    });
    return { id: updated.id, createdCount: 0, updatedCount: 1 };
  }

  if (user.role === 'guru') {
    throw new Error(
      'Guru tidak dapat membuat sesi pembinaan baru secara mandiri. Sertakan ID Pembinaan dari Pengawas atau Kepala Sekolah.'
    );
  }

  const { school, teacher } = await resolveSchoolAndTeacherForImport(
    user,
    parsed.schoolField,
    parsed.teacherField
  );

  const created = await saveCoaching(user, {
    school_id: school.id,
    teacher_id: teacher.id,
    monitoring_id: null,
    session_date: parsed.sessionDate,
    subject_name: parsed.subjectName || teacher.subject,
    topic: parsed.topic,
    task1_rows: parsed.task1Rows,
    coaching_opening: parsed.coachingOpening,
    coaching_evidence_probe: parsed.coachingEvidenceProbe,
    coaching_gap_probe: parsed.coachingGapProbe,
    coaching_alternatives: parsed.coachingAlternatives,
    plan_priority: parsed.planPriority,
    plan_agreed_steps: parsed.planAgreedSteps,
    plan_support_needed: parsed.planSupportNeeded,
    plan_success_indicators: parsed.planSuccessIndicators,
    plan_evidence_to_collect: parsed.planEvidenceToCollect,
    plan_next_monitoring_date: parsed.planNextMonitoringDate,
    products: parsed.products,
    individual_reflection: parsed.individualReflection,
  });

  return { id: created.id, createdCount: 1, updatedCount: 0 };
}

export async function importComputationalFromDocx(
  user: User,
  file: File
): Promise<{ id: string; createdCount: number; updatedCount: number }> {
  if (user.role === 'guru') {
    throw new Error('Hanya Pengawas atau Kepala Sekolah yang dapat mengimpor Analisis Komputasional.');
  }

  const parsed = await parseComputationalDocxFile(file);

  if (parsed.analysisId) {
    const existing = await getComputational(parsed.analysisId);
    const updated = await saveComputational(user, {
      id: existing.id,
      school_id: existing.school_id,
      teacher_id: existing.teacher_id,
      monitoring_id: existing.monitoring_id,
      session_date: parsed.sessionDate || existing.session_date,
      subject_name: parsed.subjectName || existing.subject_name,
      class_name: parsed.className || existing.class_name,
      supervision_case: parsed.supervisionCase || existing.supervision_case,
      ct_decomposition: parsed.ctDecomposition || existing.ct_decomposition,
      ct_pattern_recognition: parsed.ctPatternRecognition || existing.ct_pattern_recognition,
      ct_abstraction: parsed.ctAbstraction || existing.ct_abstraction,
      ct_algorithmic_thinking: parsed.ctAlgorithmicThinking || existing.ct_algorithmic_thinking,
      reflection: parsed.reflection || existing.reflection,
    });
    return { id: updated.id, createdCount: 0, updatedCount: 1 };
  }

  const { school, teacher } = await resolveSchoolAndTeacherForImport(
    user,
    parsed.schoolField,
    parsed.teacherField
  );

  const created = await saveComputational(user, {
    school_id: school.id,
    teacher_id: teacher.id,
    monitoring_id: null,
    session_date: parsed.sessionDate,
    subject_name: parsed.subjectName || teacher.subject,
    class_name: parsed.className || teacher.grade_level,
    supervision_case: parsed.supervisionCase,
    ct_decomposition: parsed.ctDecomposition,
    ct_pattern_recognition: parsed.ctPatternRecognition,
    ct_abstraction: parsed.ctAbstraction,
    ct_algorithmic_thinking: parsed.ctAlgorithmicThinking,
    reflection: parsed.reflection,
  });

  return { id: created.id, createdCount: 1, updatedCount: 0 };
}

// ---------- ESSENTIAL MATERIAL MAPPINGS ----------

function normalizeMindmapBranches(raw: unknown): EssentialMindmapBranch[] {
  const arr = Array.isArray(raw) ? raw : [];
  const cleaned = arr
    .slice(0, 8)
    .map((item) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        topic: trimMax(obj.topic, 200),
        subtopics: trimMax(obj.subtopics, 800),
      };
    });
  return cleaned.length > 0 ? cleaned : [{ topic: '', subtopics: '' }];
}

function mapEssentialMappingDoc(
  id: string,
  data: Record<string, unknown>
): EssentialMaterialMapping {
  const roleRaw = String(data.supervisor_role || 'pengawas');
  const supervisorRole: UserRole =
    roleRaw === 'kepala_sekolah' || roleRaw === 'guru' ? roleRaw : 'pengawas';

  return {
    id,
    school_id: String(data.school_id || ''),
    teacher_id: String(data.teacher_id || ''),
    supervisor_id: String(data.supervisor_id || ''),
    session_date: String(data.session_date || ''),
    subject_name: String(data.subject_name || ''),
    grade_level: String(data.grade_level || ''),
    cp_text: String(data.cp_text || ''),
    cp_competencies: String(data.cp_competencies || ''),
    cp_scope: String(data.cp_scope || ''),
    tp_1: String(data.tp_1 || ''),
    tp_2: String(data.tp_2 || ''),
    tp_3: String(data.tp_3 || ''),
    selected_tp_key: String(data.selected_tp_key || 'TP 1'),
    selected_tp_text: String(data.selected_tp_text || ''),
    main_concept_urgency: String(data.main_concept_urgency || ''),
    main_concept_continuity: String(data.main_concept_continuity || ''),
    main_concept_relevance: String(data.main_concept_relevance || ''),
    main_concept_conclusion: String(data.main_concept_conclusion || ''),
    mindmap_center: String(data.mindmap_center || ''),
    mindmap_branches: normalizeMindmapBranches(data.mindmap_branches),
    concept_factual: String(data.concept_factual || ''),
    concept_conceptual: String(data.concept_conceptual || ''),
    concept_procedural: String(data.concept_procedural || ''),
    concept_metacognitive: String(data.concept_metacognitive || ''),
    guide_confirmed: Boolean(data.guide_confirmed),
    guide_notes: String(data.guide_notes || ''),
    school_name: String(data.school_name || ''),
    school_npsn: String(data.school_npsn || ''),
    school_level: String(data.school_level || ''),
    school_address: String(data.school_address || ''),
    principal_name: String(data.principal_name || ''),
    teacher_name: String(data.teacher_name || ''),
    teacher_nip: String(data.teacher_nip || ''),
    teacher_email: String(data.teacher_email || ''),
    supervisor_name: String(data.supervisor_name || ''),
    supervisor_nip: String(data.supervisor_nip || ''),
    supervisor_role: supervisorRole,
    created_at: toIso(data.createdAt),
    updated_at: toIso(data.updatedAt),
  };
}

export async function listEssentialMappings(
  user: User,
  q?: string
): Promise<EssentialMaterialMapping[]> {
  const path = 'essential_material_mappings';
  const constraints: QueryConstraint[] = [];
  if (user.role === 'kepala_sekolah') {
    if (!user.school_id) return [];
    constraints.push(where('school_id', '==', user.school_id));
  } else if (user.role === 'guru') {
    constraints.push(where('teacher_email', '==', user.email.trim().toLowerCase()));
  }
  constraints.push(limit(LIST_LIMIT));

  let items: EssentialMaterialMapping[] = [];
  try {
    const snap = await getDocs(query(collection(db, path), ...constraints));
    items = snap.docs.map((d) => mapEssentialMappingDoc(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  const needle = (q || '').trim().toLowerCase();
  if (needle) {
    items = items.filter(
      (item) =>
        item.school_name.toLowerCase().includes(needle) ||
        item.teacher_name.toLowerCase().includes(needle) ||
        item.subject_name.toLowerCase().includes(needle) ||
        item.cp_text.toLowerCase().includes(needle) ||
        item.main_concept_conclusion.toLowerCase().includes(needle)
    );
  }
  return items.sort((a, b) => b.session_date.localeCompare(a.session_date));
}

export async function getEssentialMapping(id: string): Promise<EssentialMaterialMapping> {
  try {
    const snap = await getDoc(doc(db, 'essential_material_mappings', id));
    if (!snap.exists()) throw new Error('Data pemetaan materi esensial tidak ditemukan.');
    return mapEssentialMappingDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (err) {
    if (err instanceof Error && err.message.includes('tidak ditemukan')) throw err;
    handleFirestoreError(err, OperationType.GET, `essential_material_mappings/${id}`);
  }
}

export async function saveEssentialMapping(
  user: User,
  payload: Omit<
    EssentialMaterialMapping,
    | 'id'
    | 'supervisor_id'
    | 'school_name'
    | 'teacher_name'
    | 'supervisor_name'
    | 'created_at'
    | 'updated_at'
  > & { id?: string | null }
): Promise<EssentialMaterialMapping> {
  const path = 'essential_material_mappings';
  const schoolId =
    user.role === 'kepala_sekolah' ? user.school_id || '' : trimMax(payload.school_id, 128);
  const teacherId = trimMax(payload.teacher_id, 128);
  const sessionDate = trimMax(payload.session_date, 20);

  if (!schoolId || !teacherId || !sessionDate) {
    throw new Error('Sekolah, guru, dan tanggal sesi wajib diisi.');
  }

  let sSnap, tSnap;
  try {
    [sSnap, tSnap] = await Promise.all([
      getDoc(doc(db, 'schools', schoolId)),
      getDoc(doc(db, 'teachers', teacherId)),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `schools/${schoolId}`);
  }

  if (!sSnap.exists()) throw new Error('Data sekolah tidak ditemukan.');
  if (!tSnap.exists()) throw new Error('Data guru tidak ditemukan.');

  const sData = sSnap.data() as Record<string, unknown>;
  const tData = tSnap.data() as Record<string, unknown>;
  if (String(tData.school_id || '') !== schoolId) {
    throw new Error('Guru tidak ditemukan pada sekolah yang dipilih.');
  }

  const commonFields = {
    school_name: trimMax(sData.name, 160),
    school_npsn: trimMax(sData.npsn, 30),
    school_level: trimMax(sData.level, 20),
    school_address: trimMax(sData.address, 400),
    principal_name: trimMax(sData.principal_name, 120),
    teacher_name: trimMax(tData.name, 120),
    teacher_nip: trimMax(tData.nip, 40),
    teacher_email: trimMax(tData.email, 150).toLowerCase(),
    session_date: sessionDate,
    subject_name: trimMax(payload.subject_name, 140),
    grade_level: trimMax(payload.grade_level, 80),
    cp_text: trimMax(payload.cp_text, 4000),
    cp_competencies: trimMax(payload.cp_competencies, 3000),
    cp_scope: trimMax(payload.cp_scope, 3000),
    tp_1: trimMax(payload.tp_1, 2000),
    tp_2: trimMax(payload.tp_2, 2000),
    tp_3: trimMax(payload.tp_3, 2000),
    selected_tp_key: trimMax(payload.selected_tp_key || 'TP 1', 40),
    selected_tp_text: trimMax(payload.selected_tp_text, 2000),
    main_concept_urgency: trimMax(payload.main_concept_urgency, 2500),
    main_concept_continuity: trimMax(payload.main_concept_continuity, 2500),
    main_concept_relevance: trimMax(payload.main_concept_relevance, 2500),
    main_concept_conclusion: trimMax(payload.main_concept_conclusion, 2500),
    mindmap_center: trimMax(payload.mindmap_center, 300),
    mindmap_branches: normalizeMindmapBranches(payload.mindmap_branches),
    concept_factual: trimMax(payload.concept_factual, 3000),
    concept_conceptual: trimMax(payload.concept_conceptual, 3000),
    concept_procedural: trimMax(payload.concept_procedural, 3000),
    concept_metacognitive: trimMax(payload.concept_metacognitive, 3000),
    guide_confirmed: Boolean(payload.guide_confirmed),
    guide_notes: trimMax(payload.guide_notes, 3000),
  };

  if (payload.id) {
    try {
      await updateDoc(doc(db, path, payload.id), {
        ...commonFields,
        updatedAt: serverTimestamp(),
      });
      return await getEssentialMapping(payload.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${path}/${payload.id}`);
    }
  } else {
    try {
      const ref = await addDoc(collection(db, path), {
        school_id: schoolId,
        teacher_id: teacherId,
        supervisor_id: user.id,
        supervisor_name: trimMax(user.name, 120),
        supervisor_nip: trimMax(user.nip, 40),
        supervisor_role: user.role,
        ...commonFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return await getEssentialMapping(ref.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }
}

export async function deleteEssentialMapping(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'essential_material_mappings', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `essential_material_mappings/${id}`);
  }
}

export async function importEssentialMappingFromDocx(
  user: User,
  file: File
): Promise<{ id: string; createdCount: number; updatedCount: number }> {
  if (user.role === 'guru') {
    throw new Error(
      'Hanya Pengawas atau Kepala Sekolah yang dapat mengimpor Pemetaan Materi Esensial.'
    );
  }

  const parsed = await parseEssentialMappingDocxFile(file);

  if (parsed.mappingId) {
    const existing = await getEssentialMapping(parsed.mappingId);
    const updated = await saveEssentialMapping(user, {
      id: existing.id,
      school_id: existing.school_id,
      teacher_id: existing.teacher_id,
      session_date: parsed.sessionDate || existing.session_date,
      subject_name: parsed.subjectName || existing.subject_name,
      grade_level: parsed.gradeLevel || existing.grade_level,
      cp_text: parsed.cpText || existing.cp_text,
      cp_competencies: parsed.cpCompetencies || existing.cp_competencies,
      cp_scope: parsed.cpScope || existing.cp_scope,
      tp_1: parsed.tp1 || existing.tp_1,
      tp_2: parsed.tp2 || existing.tp_2,
      tp_3: parsed.tp3 || existing.tp_3,
      selected_tp_key: parsed.selectedTpKey || existing.selected_tp_key,
      selected_tp_text: parsed.selectedTpText || existing.selected_tp_text,
      main_concept_urgency: parsed.mainConceptUrgency || existing.main_concept_urgency,
      main_concept_continuity:
        parsed.mainConceptContinuity || existing.main_concept_continuity,
      main_concept_relevance: parsed.mainConceptRelevance || existing.main_concept_relevance,
      main_concept_conclusion:
        parsed.mainConceptConclusion || existing.main_concept_conclusion,
      mindmap_center: parsed.mindmapCenter || existing.mindmap_center,
      mindmap_branches: parsed.mindmapBranches,
      concept_factual: parsed.conceptFactual || existing.concept_factual,
      concept_conceptual: parsed.conceptConceptual || existing.concept_conceptual,
      concept_procedural: parsed.conceptProcedural || existing.concept_procedural,
      concept_metacognitive: parsed.conceptMetacognitive || existing.concept_metacognitive,
      guide_confirmed: parsed.guideConfirmed,
      guide_notes: parsed.guideNotes || existing.guide_notes,
    });
    return { id: updated.id, createdCount: 0, updatedCount: 1 };
  }

  const { school, teacher } = await resolveSchoolAndTeacherForImport(
    user,
    parsed.schoolField,
    parsed.teacherField
  );

  const created = await saveEssentialMapping(user, {
    school_id: school.id,
    teacher_id: teacher.id,
    session_date: parsed.sessionDate,
    subject_name: parsed.subjectName || teacher.subject,
    grade_level: parsed.gradeLevel || teacher.grade_level,
    cp_text: parsed.cpText,
    cp_competencies: parsed.cpCompetencies,
    cp_scope: parsed.cpScope,
    tp_1: parsed.tp1,
    tp_2: parsed.tp2,
    tp_3: parsed.tp3,
    selected_tp_key: parsed.selectedTpKey,
    selected_tp_text: parsed.selectedTpText,
    main_concept_urgency: parsed.mainConceptUrgency,
    main_concept_continuity: parsed.mainConceptContinuity,
    main_concept_relevance: parsed.mainConceptRelevance,
    main_concept_conclusion: parsed.mainConceptConclusion,
    mindmap_center: parsed.mindmapCenter,
    mindmap_branches: parsed.mindmapBranches,
    concept_factual: parsed.conceptFactual,
    concept_conceptual: parsed.conceptConceptual,
    concept_procedural: parsed.conceptProcedural,
    concept_metacognitive: parsed.conceptMetacognitive,
    guide_confirmed: parsed.guideConfirmed,
    guide_notes: parsed.guideNotes,
  });

  return { id: created.id, createdCount: 1, updatedCount: 0 };
}

export { buildDefaultMonitoringDetails };

