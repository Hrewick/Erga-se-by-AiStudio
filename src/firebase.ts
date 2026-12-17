import { Capacitor } from '@capacitor/core';
import { SocialLogin, type GoogleLoginResponse } from '@capgo/capacitor-social-login';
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
  const webClientId = (firebaseConfig.oAuthClientId || '').trim();
  if (!webClientId) {
    throw new Error('[init-native] MISSING_WEB_CLIENT_ID: oAuthClientId ausente em firebase-applet-config.json');
  }
  await SocialLogin.initialize({
    google: {
      webClientId,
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

interface ExtractedErrorInfo {
  stage: string;
  code: string;
  message: string;
  rawSummary: string;
}

function extractAuthErrorDetail(err: unknown, defaultStage: string): ExtractedErrorInfo {
  let stage = defaultStage;
  let code = '';
  let message = '';

  if (err && typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    if (typeof obj.stage === 'string' && obj.stage) stage = obj.stage;
    if (typeof obj.code === 'string' || typeof obj.code === 'number') code = String(obj.code);
    if (typeof obj.message === 'string' && obj.message) {
      message = obj.message;
    } else if (typeof obj.errorMessage === 'string' && obj.errorMessage) {
      message = obj.errorMessage;
    } else if (typeof obj.reason === 'string' && obj.reason) {
      message = obj.reason;
    }
    if (!message && obj.cause && typeof obj.cause === 'object') {
      const cause = obj.cause as Record<string, unknown>;
      if (typeof cause.message === 'string') message = cause.message;
      if (!code && (typeof cause.code === 'string' || typeof cause.code === 'number')) {
        code = String(cause.code);
      }
    }
    if (!message) {
      try {
        const serialized = JSON.stringify(obj);
        if (serialized && serialized !== '{}') message = serialized;
      } catch {
        // ignore serialization error
      }
    }
  } else if (typeof err === 'string') {
    message = err;
  } else if (err != null) {
    message = String(err);
  }

  const stageMatch = message.match(/^\[([a-z0-9_-]+)\]\s*(.*)$/i);
  if (stageMatch) {
    stage = stageMatch[1];
    message = stageMatch[2] || message;
  }

  const cleanCode = code.trim();
  const cleanMsg = (message || 'Erro desconhecido').trim();
  const rawSummary = [
    `[${stage}]`,
    cleanCode ? `${cleanCode}:` : '',
    cleanMsg
  ]
    .filter(Boolean)
    .join(' ');

  return {
    stage,
    code: cleanCode,
    message: cleanMsg,
    rawSummary
  };
}

function tagStageError(stage: string, err: unknown): Error {
  const detail = extractAuthErrorDetail(err, stage);
  const tagged = new Error(
    `[${stage}] ${detail.code ? `${detail.code}: ` : ''}${detail.message}`
  );
  (tagged as Error & { code?: string; stage?: string }).code = detail.code;
  (tagged as Error & { code?: string; stage?: string }).stage = stage;
  return tagged;
}

function isGoogleReauthError(err: unknown): boolean {
  const detail = extractAuthErrorDetail(err, 'google-picker');
  const combined = `${detail.code} ${detail.message}`.toLowerCase();
  return (
    combined.includes('reauth failed') ||
    combined.includes('[16]') ||
    /\b16\b/.test(combined)
  );
}

export async function signInWithGoogleAccount() {
  if (isNativeAndroidApk()) {
    try {
      await ensureNativeGoogleInitialized();
    } catch (err) {
      throw tagStageError('init-native', err);
    }

    let loginRes: Awaited<ReturnType<typeof SocialLogin.login>>;
    try {
      loginRes = await SocialLogin.login({
        provider: 'google',
        options: {
          style: 'standard'
        }
      });
    } catch (primaryErr) {
      if (isGoogleReauthError(primaryErr)) {
        // Clear any stale Android Credential Manager cache before attempting bottom-sheet fallback
        await SocialLogin.logout({ provider: 'google' }).catch(() => {});
        await new Promise((resolve) => window.setTimeout(resolve, 250));
        try {
          loginRes = await SocialLogin.login({
            provider: 'google',
            options: {
              style: 'bottom',
              filterByAuthorizedAccounts: false,
              autoSelectEnabled: false,
              forcePrompt: true
            }
          });
        } catch (fallbackErr) {
          await SocialLogin.logout({ provider: 'google' }).catch(() => {});
          throw tagStageError(
            'google-picker',
            isGoogleReauthError(fallbackErr) ? fallbackErr : primaryErr
          );
        }
      } else {
        throw tagStageError('google-picker', primaryErr);
      }
    }

    if (loginRes.provider !== 'google') {
      throw tagStageError(
        'token-google',
        `Provedor inesperado retornado: ${String(loginRes.provider)}`
      );
    }

    const googleResult = loginRes.result as GoogleLoginResponse;
    if (googleResult.responseType !== 'online' || !googleResult.idToken) {
      throw tagStageError(
        'token-google',
        `ID Token não retornado pelo Google (responseType=${String(googleResult.responseType)})`
      );
    }

    try {
      // Authenticate Firebase exclusively with Google's OpenID idToken (avoids secondary accessToken mismatch)
      const credential = GoogleAuthProvider.credential(googleResult.idToken);
      return await signInWithCredential(auth, credential);
    } catch (err) {
      throw tagStageError('firebase-auth', err);
    }
  }

  try {
    return await signInWithPopup(auth, googleProvider);
  } catch (err) {
    throw tagStageError('web-popup', err);
  }
}

export function formatGoogleAuthErrorMessage(err: unknown, isNative: boolean): string {
  const detail = extractAuthErrorDetail(err, isNative ? 'android-google' : 'web-popup');
  const combined = `${detail.code} ${detail.message}`.toLowerCase();

  if (
    combined.includes('popup-closed-by-user') ||
    combined.includes('cancelled') ||
    combined.includes('canceled')
  ) {
    return `Login cancelado. Toque novamente para entrar com sua Conta Google ou continue offline.\nDetalhe: ${detail.rawSummary}`;
  }

  if (
    combined.includes('network') ||
    combined.includes('internet') ||
    combined.includes('offline') ||
    combined.includes('timeout')
  ) {
    return `Sem conexão com a internet no momento. Verifique sua rede ou jogue no modo offline.\nDetalhe: ${detail.rawSummary}`;
  }

  if (isNative) {
    if (
      combined.includes('reauth failed') ||
      combined.includes('[16]') ||
      /\b16\b/.test(combined)
    ) {
      return `Não foi possível reautenticar sua Conta Google no Android (código 16). Confira se sua conta Google está ativa nas Configurações do aparelho, se o app com.ergase.workout possui a assinatura SHA-1 / SHA-256 correta no Firebase Console (${firebaseConfig.projectId}) e se seu e-mail tem acesso na Tela de Consentimento OAuth. Você pode tentar novamente ou jogar no modo offline com backup .JSON.\nDetalhe: ${detail.rawSummary}`;
    }

    if (
      combined.includes('28444') ||
      combined.includes('developer console') ||
      combined.includes('developer_error') ||
      combined.includes('10:') ||
      combined.includes('sha') ||
      combined.includes('failed to authorize') ||
      combined.includes('getauthorizationresultfromintent') ||
      combined.includes('nocredential') ||
      combined.includes('no credentials') ||
      combined.includes('caller not whitelisted')
    ) {
      return `Pendência de configuração Android no Firebase/Google Cloud para o pacote com.ergase.workout (verifique app Android + SHA-1/SHA-256 do APK e o Web Client ID no Firebase Console). Você pode jogar normalmente no modo offline (.JSON).\nDetalhe: ${detail.rawSummary}`;
    }

    if (
      combined.includes('invalid-credential') ||
      combined.includes('invalid-idp-response') ||
      combined.includes('operation-not-allowed') ||
      combined.includes('audience') ||
      combined.includes('client_id') ||
      combined.includes('client id')
    ) {
      return `O token Google foi recusado pelo Firebase Auth (verifique se o login Google está ativo e se o Web Client ID / oAuthClientId corresponde ao projeto ${firebaseConfig.projectId}).\nDetalhe: ${detail.rawSummary}`;
    }

    return `Falha ao conectar com a Conta Google no Android. Você pode tentar novamente ou continuar no modo offline (.JSON).\nDetalhe: ${detail.rawSummary}`;
  }

  if (combined.includes('popup-blocked')) {
    return `O navegador bloqueou a janela de login Google. Permita pop-ups para este site ou jogue offline.\nDetalhe: ${detail.rawSummary}`;
  }

  if (combined.includes('unauthorized-domain')) {
    return `Domínio não autorizado no Firebase Authentication. Use o modo offline com backup .JSON.\nDetalhe: ${detail.rawSummary}`;
  }

  return `Não foi possível conectar sua Conta Google agora. Tente novamente ou continue offline.\nDetalhe: ${detail.rawSummary}`;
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
