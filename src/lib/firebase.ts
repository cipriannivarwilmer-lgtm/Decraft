import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  EMAIL_MAX_LENGTH,
  MAX_AGE,
  MIN_AGE,
  NAME_MAX_LENGTH,
  PROVIDER_MAX_LENGTH,
  sanitizeName,
  type AuthMethod,
  type OnboardingProfile,
} from '../utils/onboardingLogic';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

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
  path: string | null,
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

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export async function signInWithGooglePopup(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signInWithOAuthProviderPopup(
  providerId: 'apple.com' | 'microsoft.com',
): Promise<User> {
  const provider = new OAuthProvider(providerId);
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function fetchUserProfile(
  uid: string,
): Promise<OnboardingProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const age = typeof data.age === 'number' ? Math.floor(data.age) : 0;
    const name = typeof data.name === 'string' ? sanitizeName(data.name) : '';
    if (
      !name ||
      age < MIN_AGE ||
      age > MAX_AGE ||
      data.acceptedPrivacy !== true ||
      data.isOver15 !== true
    ) {
      return null;
    }

    const rawProvider = String(data.authProvider ?? 'google');
    const authProvider: AuthMethod =
      rawProvider === 'apple' ||
      rawProvider === 'microsoft' ||
      rawProvider === 'email'
        ? rawProvider
        : 'google';

    return {
      uid,
      name,
      age,
      acceptedPrivacy: true,
      isOver15: true,
      authProvider,
      email: typeof data.email === 'string' ? data.email : undefined,
      completed: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserProfile(
  uid: string,
  profile: Omit<OnboardingProfile, 'completed' | 'uid'>,
): Promise<void> {
  const path = `users/${uid}`;
  const docRef = doc(db, 'users', uid);

  const safeName = sanitizeName(profile.name).slice(0, NAME_MAX_LENGTH);
  const safeAge = Math.min(MAX_AGE, Math.max(MIN_AGE, Math.floor(profile.age)));
  const safeProvider = String(profile.authProvider || 'google').slice(
    0,
    PROVIDER_MAX_LENGTH,
  );
  const safeEmail = profile.email?.trim().slice(0, EMAIL_MAX_LENGTH);

  let exists = false;
  try {
    const existingSnap = await getDoc(docRef);
    exists = existingSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (exists) {
    try {
      await updateDoc(docRef, {
        name: safeName,
        age: safeAge,
        acceptedPrivacy: true,
        isOver15: true,
        authProvider: safeProvider,
        ...(safeEmail ? { email: safeEmail } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  try {
    await setDoc(docRef, {
      uid,
      name: safeName,
      age: safeAge,
      acceptedPrivacy: true,
      isOver15: true,
      authProvider: safeProvider,
      ...(safeEmail ? { email: safeEmail } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
