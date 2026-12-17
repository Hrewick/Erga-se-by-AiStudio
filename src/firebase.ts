import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isNativeAndroidApk(): boolean {
  return Capacitor.isNativePlatform();
}

let nativeGoogleInitialized = false;

async function ensureNativeGoogleInitialized(): Promise<void> {
  if (nativeGoogleInitialized) return;
  await SocialLogin.initialize({
    google: {
      webClientId: firebaseConfig.oAuthClientId,
      mode: 'online'
    }
  });
  nativeGoogleInitialized = true;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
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
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

export async function signInWithGoogleAccount() {
  if (isNativeAndroidApk()) {
    await ensureNativeGoogleInitialized();
    const res = await SocialLogin.login({
      provider: 'google',
      options: {
        style: 'standard'
      }
    });
    if (res.result.responseType !== 'online' || !res.result.idToken) {
      throw new Error('GOOGLE_NATIVE_NO_TOKEN');
    }
    const credential = GoogleAuthProvider.credential(
      res.result.idToken,
      res.result.accessToken?.token ?? undefined
    );
    return signInWithCredential(auth, credential);
  }
  return signInWithPopup(auth, googleProvider);
}

export function formatGoogleAuthErrorMessage(err: unknown, isNative: boolean): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('popup-closed-by-user') ||
    lower.includes('cancelled') ||
    lower.includes('canceled')
  ) {
    return 'Login cancelado. Toque novamente para entrar com sua Conta Google ou continue offline.';
  }

  if (lower.includes('network') || lower.includes('internet') || lower.includes('offline')) {
    return 'Sem conexão com a internet no momento. Verifique sua rede ou jogue no modo offline.';
  }

  if (isNative) {
    if (
      lower.includes('nocredential') ||
      lower.includes('no credentials') ||
      lower.includes('developer_error') ||
      lower.includes('10:') ||
      lower.includes('sha') ||
      lower.includes('authorize')
    ) {
      return 'Não foi possível concluir o login Google nativo neste .APK (verifique se há uma Conta Google ativa no aparelho e se a assinatura SHA-1 do APK está autorizada no Firebase). Você pode jogar normalmente no modo offline com backup .JSON.';
    }
    return 'Falha ao conectar com a Conta Google no Android. Você pode tentar novamente ou continuar no modo offline (.JSON).';
  }

  if (lower.includes('popup-blocked')) {
    return 'O navegador bloqueou a janela de login Google. Permita pop-ups para este site ou jogue offline.';
  }

  if (lower.includes('unauthorized-domain')) {
    return 'Domínio não autorizado no Firebase Authentication. Use o modo offline com backup .JSON.';
  }

  return 'Não foi possível conectar sua Conta Google agora. Tente novamente ou continue offline.';
}

export async function signOutFirebase() {
  if (isNativeAndroidApk()) {
    try {
      await ensureNativeGoogleInitialized();
      await SocialLogin.logout({ provider: 'google' });
    } catch {
      // Ignore native logout errors when signing out
    }
  }
  return signOut(auth);
}

testConnection();
