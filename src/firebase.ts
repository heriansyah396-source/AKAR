import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { User, UserRole } from './types';

export const PRIMARY_ADMIN_EMAIL = 'heriansyah396@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function subscribeAuthState(
  callback: (firebaseUser: FirebaseUser | null) => void
): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<FirebaseUser> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithEmail(email: string, password: string): Promise<FirebaseUser> {
  const result = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  return result.user;
}

export async function registerWithEmail(email: string, password: string): Promise<FirebaseUser> {
  const result = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  await sendEmailVerification(result.user);
  return result.user;
}

export async function resetPasswordWithEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Tidak ada sesi akun yang aktif.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function reloadCurrentUser(): Promise<FirebaseUser | null> {
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  await auth.currentUser.getIdToken(true);
  return auth.currentUser;
}

export async function logOut(): Promise<void> {
  await signOut(auth);
}

function toIsoDateTime(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function mapUserDoc(id: string, data: Record<string, unknown>): User {
  const roleRaw = String(data.role || 'guru');
  const role: UserRole =
    roleRaw === 'pengawas' || roleRaw === 'kepala_sekolah' || roleRaw === 'guru'
      ? roleRaw
      : 'guru';

  return {
    id,
    name: String(data.name || ''),
    email: String(data.email || ''),
    role,
    school_id: data.school_id ? String(data.school_id) : null,
    school_name: data.school_name ? String(data.school_name) : null,
    teacher_id: data.teacher_id ? String(data.teacher_id) : null,
    nip: String(data.nip || ''),
    inviteId: data.inviteId ? String(data.inviteId) : '',
    created_at: toIsoDateTime(data.createdAt),
  };
}

export class UninvitedGoogleAccountError extends Error {
  email: string;
  constructor(email: string) {
    super(
      `Email Anda (${email}) belum terdaftar di database AKAR. Hubungi Pengawas Sekolah (Heriansyah, S.Si., S.Pd., M.Pd.) untuk menambahkan email Anda melalui menu Pengguna & Hak Akses.`
    );
    this.email = email;
  }
}

export class UnverifiedEmailError extends Error {
  email: string;
  constructor(email: string) {
    super(
      `Email ${email} belum terverifikasi. Silakan buka kotak masuk email Anda dan klik tautan verifikasi dari Firebase sebelum melanjutkan.`
    );
    this.email = email;
  }
}

export async function resolveOrProvisionCurrentUser(
  firebaseUser: FirebaseUser
): Promise<User> {
  const uid = firebaseUser.uid;
  const email = (firebaseUser.email || '').trim().toLowerCase();

  if (!email) {
    throw new Error('Akun tidak memiliki alamat email yang valid.');
  }

  if (!firebaseUser.emailVerified) {
    throw new UnverifiedEmailError(email);
  }

  const userDocPath = `users/${uid}`;
  let existingSnap;
  try {
    existingSnap = await getDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userDocPath);
  }

  if (existingSnap.exists()) {
    return mapUserDoc(existingSnap.id, existingSnap.data() as Record<string, unknown>);
  }

  // Provision primary supervisor automatically
  if (email === PRIMARY_ADMIN_EMAIL) {
    const profilePayload = {
      uid,
      name: (firebaseUser.displayName || 'Heriansyah, S.Si., S.Pd., M.Pd.').slice(0, 120),
      email,
      role: 'pengawas' as UserRole,
      school_id: '',
      school_name: '',
      teacher_id: '',
      nip: '',
      inviteId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'users', uid), profilePayload);
      const created = await getDoc(doc(db, 'users', uid));
      if (created.exists()) {
        return mapUserDoc(created.id, created.data() as Record<string, unknown>);
      }
      return mapUserDoc(uid, profilePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, userDocPath);
    }
  }

  // Look up pre-authorized invite created by Pengawas Sekolah
  const invitesPath = 'user_invites';
  let inviteSnap;
  try {
    const q = query(
      collection(db, invitesPath),
      where('email', '==', email),
      limit(1)
    );
    inviteSnap = await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, invitesPath);
  }

  if (inviteSnap.empty) {
    throw new UninvitedGoogleAccountError(email);
  }

  const inviteDoc = inviteSnap.docs[0];
  const inv = inviteDoc.data() as Record<string, unknown>;
  const invitedRole = String(inv.role || 'guru') as UserRole;
  const invitedSchoolId = invitedRole === 'pengawas' ? '' : String(inv.school_id || '');
  const invitedSchoolName = invitedRole === 'pengawas' ? '' : String(inv.school_name || '');

  const invitedProfilePayload = {
    uid,
    name: String(inv.name || firebaseUser.displayName || email).slice(0, 120),
    email,
    role: invitedRole,
    school_id: invitedSchoolId,
    school_name: invitedSchoolName.slice(0, 160),
    teacher_id: String(inv.teacher_id || '').slice(0, 128),
    nip: String(inv.nip || '').slice(0, 40),
    inviteId: inviteDoc.id,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid), invitedProfilePayload);
    const created = await getDoc(doc(db, 'users', uid));
    if (created.exists()) {
      return mapUserDoc(created.id, created.data() as Record<string, unknown>);
    }
    return mapUserDoc(uid, invitedProfilePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userDocPath);
  }
}
