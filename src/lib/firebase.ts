import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { isCapacitorNative } from '../utils/capacitorBridge';

const app = initializeApp(firebaseConfig);

function createFirestoreInstance() {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const ADMIN_EMAIL = 'okamel441@gmail.com';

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

export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
        // Server responded cleanly (connection is healthy)
        return true;
      }
      if (msg.includes('the client is offline')) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
        if (typeof navigator === 'undefined' || navigator.onLine !== false) {
          console.warn('Firestore backend unreachable on startup; operating with local cache until reconnected.');
        }
      }
      return false;
    }
  }
  return false;
}

export async function signInWithGoogle() {
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithGoogleSafe(): Promise<{
  ok: boolean;
  needsExternalAuth?: boolean;
  idToken?: string | null;
  accessToken?: string | null;
  errorCode?: string;
  errorMessage?: string;
}> {
  if (isCapacitorNative()) {
    return { ok: false, needsExternalAuth: true };
  }
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      return {
        ok: true,
        idToken: credential?.idToken || null,
        accessToken: credential?.accessToken || null,
      };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const message = err instanceof Error ? err.message : String(err);
      if (code === 'auth/network-request-failed' && attempt === 0) {
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      return { ok: false, errorCode: code, errorMessage: message };
    }
  }
  return { ok: false, errorCode: 'auth/network-request-failed', errorMessage: 'Network request failed' };
}

export async function signInWithGoogleCredential(
  idToken?: string | null,
  accessToken?: string | null
): Promise<{ ok: boolean; errorMessage?: string }> {
  if (!idToken && !accessToken) {
    return { ok: false, errorMessage: 'Missing Google authentication token.' };
  }
  try {
    const credential = GoogleAuthProvider.credential(idToken || null, accessToken || null);
    await signInWithCredential(auth, credential);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function signOutAdmin() {
  return signOut(auth);
}
