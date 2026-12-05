import { initializeApp } from 'firebase/app';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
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
export const auth = (() => {
  if (isCapacitorNative()) {
    try {
      return initializeAuth(app, { persistence: indexedDBLocalPersistence });
    } catch {
      return getAuth(app);
    }
  }
  return getAuth(app);
})();
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');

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

interface GoogleAccountsWindow {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (cfg: {
          client_id: string;
          scope: string;
          callback: (resp: { access_token?: string; error?: string; error_description?: string }) => void;
          error_callback?: (err: { type?: string; message?: string }) => void;
        }) => {
          requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
        };
      };
    };
  };
}

let gsiLoadPromise: Promise<boolean> | null = null;

export function preloadGoogleGsi(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined' || isCapacitorNative()) {
    return Promise.resolve(false);
  }
  const gWin = window as unknown as GoogleAccountsWindow;
  if (gWin.google?.accounts?.oauth2) {
    return Promise.resolve(true);
  }
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-freshly-gsi="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.freshlyGsi = '1';
    script.onload = () => resolve(Boolean((window as unknown as GoogleAccountsWindow).google?.accounts?.oauth2));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
  return gsiLoadPromise;
}

export async function signInWithGoogleGsiDirect(): Promise<{
  ok: boolean;
  accessToken?: string | null;
  errorCode?: string;
  errorMessage?: string;
}> {
  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId || '';
  if (!clientId) {
    return { ok: false, errorCode: 'auth/no-oauth-client', errorMessage: 'Missing OAuth client ID.' };
  }
  const loaded = await preloadGoogleGsi();
  const oauth2 = (window as unknown as GoogleAccountsWindow).google?.accounts?.oauth2;
  if (!loaded || !oauth2?.initTokenClient) {
    return {
      ok: false,
      errorCode: 'auth/network-request-failed',
      errorMessage: 'Could not load Google Identity Services.',
    };
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: {
      ok: boolean;
      accessToken?: string | null;
      errorCode?: string;
      errorMessage?: string;
    }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    };

    const timer = setTimeout(() => {
      finish({ ok: false, errorCode: 'auth/popup-closed-by-user', errorMessage: 'Timed out.' });
    }, 60000);

    try {
      const client = oauth2.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        callback: async (resp) => {
          if (resp.error || !resp.access_token) {
            finish({
              ok: false,
              errorCode: resp.error === 'popup_closed' ? 'auth/popup-closed-by-user' : 'auth/network-request-failed',
              errorMessage: resp.error_description || resp.error || 'OAuth sign-in failed.',
            });
            return;
          }
          const credRes = await signInWithGoogleCredential(null, resp.access_token);
          if (credRes.ok) {
            finish({ ok: true, accessToken: resp.access_token });
          } else {
            finish({
              ok: false,
              errorCode: credRes.errorCode || 'auth/network-request-failed',
              errorMessage: credRes.errorMessage,
            });
          }
        },
        error_callback: (err) => {
          const isClosed = err?.type === 'popup_closed';
          const isBlocked = err?.type === 'popup_failed_to_open';
          finish({
            ok: false,
            errorCode: isClosed
              ? 'auth/popup-closed-by-user'
              : isBlocked
              ? 'auth/popup-blocked'
              : 'auth/network-request-failed',
            errorMessage: err?.message || err?.type || 'OAuth popup error',
          });
        },
      });
      client.requestAccessToken({ prompt: 'select_account' });
    } catch (err) {
      finish({
        ok: false,
        errorCode: 'auth/network-request-failed',
        errorMessage: err instanceof Error ? err.message : String(err),
      });
    }
  });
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
    try {
      const nativeResult = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
      const idToken = nativeResult.credential?.idToken || null;
      if (!idToken) {
        return {
          ok: false,
          errorCode: 'auth/missing-token',
          errorMessage: 'Google did not return an ID token.',
        };
      }
      const credential = GoogleAuthProvider.credential(idToken);
      await signInWithCredential(auth, credential);
      return { ok: true, idToken, accessToken: null };
    } catch (err) {
      const rawCode =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const code = rawCode.toLowerCase().includes('cancel')
        ? 'auth/popup-closed-by-user'
        : rawCode.startsWith('auth/')
          ? rawCode
          : 'auth/network-request-failed';
      return {
        ok: false,
        errorCode: code,
        errorMessage: err instanceof Error ? err.message : String(err),
      };
    }
  }
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  let lastCode = '';
  let lastMessage = 'Network request failed';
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
      lastCode =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      lastMessage = err instanceof Error ? err.message : String(err);
      if (lastCode === 'auth/network-request-failed' && attempt === 0) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      break;
    }
  }

  if (
    (lastCode === 'auth/network-request-failed' || lastCode === 'auth/internal-error') &&
    (window as unknown as GoogleAccountsWindow).google?.accounts?.oauth2
  ) {
    const gsiRes = await signInWithGoogleGsiDirect();
    if (gsiRes.ok) {
      return { ok: true, accessToken: gsiRes.accessToken || null };
    }
    return {
      ok: false,
      errorCode: gsiRes.errorCode || lastCode,
      errorMessage: gsiRes.errorMessage || lastMessage,
    };
  }

  return { ok: false, errorCode: lastCode || 'auth/network-request-failed', errorMessage: lastMessage };
}

export async function signInWithGoogleCredential(
  idToken?: string | null,
  accessToken?: string | null
): Promise<{ ok: boolean; errorCode?: string; errorMessage?: string }> {
  if (!idToken && !accessToken) {
    return {
      ok: false,
      errorCode: 'auth/missing-token',
      errorMessage: 'Missing Google authentication token.',
    };
  }

  const attempts: Array<[string | null, string | null]> = idToken && accessToken
    ? [
        [idToken, null],
        [idToken, accessToken],
        [null, accessToken],
      ]
    : [[idToken || null, accessToken || null]];

  let lastCode = '';
  let lastMessage = 'Google sign-in failed.';

  for (const [tokId, tokAccess] of attempts) {
    for (let retry = 0; retry < 2; retry++) {
      try {
        const credential = GoogleAuthProvider.credential(tokId, tokAccess);
        await signInWithCredential(auth, credential);
        return { ok: true };
      } catch (err) {
        lastCode =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        lastMessage = err instanceof Error ? err.message : String(err);
        if (lastCode === 'auth/network-request-failed' && retry === 0) {
          await new Promise((r) => setTimeout(r, 550));
          continue;
        }
        break;
      }
    }
  }

  return {
    ok: false,
    errorCode: lastCode,
    errorMessage: lastMessage,
  };
}

export async function signOutAdmin() {
  if (isCapacitorNative()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // Keep clearing the JavaScript Firebase session even if native cleanup fails.
    }
  }
  return signOut(auth);
}
