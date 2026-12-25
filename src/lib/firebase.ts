import { initializeApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, User, signOut } from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocFromServer,
  getDocs,
  query,
  where,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import firebaseJson from '../../firebase.json';

export function resolveFirestoreDatabaseId(
  appletConfig: { firestoreDatabaseId?: string } = firebaseConfig,
  projectConfig: { firestore?: { database?: string } } = firebaseJson
): string | undefined {
  const fromAppletConfig = appletConfig?.firestoreDatabaseId?.trim();
  if (fromAppletConfig) return fromAppletConfig;
  const fromFirebaseJson = projectConfig?.firestore?.database?.trim();
  if (fromFirebaseJson) return fromFirebaseJson;
  return undefined;
}

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

export const configuredDbId = resolveFirestoreDatabaseId();
export const db = configuredDbId ? getFirestore(app, configuredDbId) : getFirestore(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('https://www.googleapis.com/auth/documents');
googleProvider.addScope('https://www.googleapis.com/auth/drive.file');
googleProvider.addScope('https://www.googleapis.com/auth/spreadsheets');

// OAuth access token retained strictly in JS module memory (never persisted to localStorage/sessionStorage)
let googleAccessTokenMemory: string | null = null;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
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

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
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
    const testRef = doc(db, 'test', 'connection');
    await getDocFromServer(testRef);
  } catch (error: unknown) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export const initAuth = (
  onAuthSuccess?: (user: User, token?: string | null) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      const token = await user.getIdToken().catch(() => null);
      if (onAuthSuccess) onAuthSuccess(user, token);
    } else {
      googleAccessTokenMemory = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const getAccessToken = async (): Promise<string | null> => {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch (err) {
    console.error('Failed to get token:', err);
    return null;
  }
};

export const getGoogleAccessToken = (): string | null => {
  return googleAccessTokenMemory;
};

export const clearGoogleAccessToken = (): void => {
  googleAccessTokenMemory = null;
};

export const mapAuthError = (err: unknown): { message: string; code?: string } => {
  const errObj = err as { code?: string; message?: string } | null;
  const code = String(errObj?.code || errObj?.message || '');
  if (code.includes('popup-blocked')) {
    return { code, message: 'A janela popup de login foi bloqueada pelo navegador. Permita popups para entrar.' };
  }
  if (code.includes('unauthorized-domain')) {
    return { code, message: 'O domínio do applet não está autorizado no console do Firebase.' };
  }
  if (code.includes('popup-closed-by-user')) {
    return { code, message: 'A janela de login foi fechada antes de concluir a autenticação.' };
  }
  return { code, message: 'Falha ao autenticar com o Google.' };
};

export const googleSignIn = async (): Promise<{ user: User; accessToken?: string | null } | null> => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const oauthAccessToken = credential?.accessToken || null;
    if (oauthAccessToken) {
      googleAccessTokenMemory = oauthAccessToken;
    }

    if (result.user) {
      try {
        await setDoc(
          doc(db, 'users', result.user.uid),
          {
            userId: result.user.uid,
            email: (result.user.email || '').slice(0, 254),
            displayName: (result.user.displayName || '').slice(0, 150),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (profileErr) {
        console.warn('Could not sync user profile document:', profileErr);
      }
    }
    return { user: result.user, accessToken: oauthAccessToken };
  } catch (error) {
    console.error('Sign-in error:', error);
    throw error;
  }
};

/**
 * Ensures a Google Workspace OAuth access token (Docs/Drive/Sheets) is present in memory,
 * prompting Google OAuth sign-in if not yet authorized in this session.
 */
export const ensureGoogleWorkspaceToken = async (): Promise<string | null> => {
  if (googleAccessTokenMemory) {
    return googleAccessTokenMemory;
  }
  const res = await googleSignIn();
  return res?.accessToken || googleAccessTokenMemory;
};

export const logoutUser = async () => {
  googleAccessTokenMemory = null;
  await signOut(auth);
};
export const logout = logoutUser;

/* =========================================================================
   FIRESTORE SECURE DATA HELPERS (user_plans, user_settings)
   ========================================================================= */

export interface SavedPlanRecord {
  id?: string;
  userId: string;
  title: string;
  subject: string;
  grade: string;
  bimester?: string;
  data: any;
  createdAt: any;
  updatedAt: any;
}

export interface TeacherSettingsRecord {
  userId: string;
  escola?: string;
  docente?: string;
  componente?: string;
  serie?: string;
  updatedAt: any;
}

/**
 * Saves or updates a lesson plan for the authenticated teacher.
 */
export async function saveUserLessonPlan(
  plan: Omit<SavedPlanRecord, 'userId' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Usuário não autenticado. Faça login para salvar seus planos de aula.');
  }

  const isUpdate = Boolean(plan.id);
  const rawPlanId = plan.id || `${currentUser.uid}_${Date.now()}`;
  const planId = rawPlanId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const planRef = doc(db, 'user_plans', planId);

  try {
    const existingDoc = isUpdate ? await getDoc(planRef) : null;
    const createdAt = existingDoc && existingDoc.exists() ? existingDoc.data()?.createdAt || serverTimestamp() : serverTimestamp();

    const payload = {
      userId: currentUser.uid,
      title: (plan.title || 'Plano de Ensino').slice(0, 200),
      subject: (plan.subject || 'Componente').slice(0, 100),
      grade: (plan.grade || 'Série/Ano').slice(0, 100),
      bimester: (plan.bimester || '1º Bimestre').slice(0, 100),
      data: plan.data && typeof plan.data === 'object' ? plan.data : {},
      createdAt,
      updatedAt: serverTimestamp(),
    };

    await setDoc(planRef, payload);
    return planId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `user_plans/${planId}`);
  }
}

/**
 * Fetches all saved lesson plans belonging exclusively to the authenticated teacher.
 */
export async function getUserLessonPlans(): Promise<SavedPlanRecord[]> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return [];
  }

  const plansQuery = query(collection(db, 'user_plans'), where('userId', '==', currentUser.uid));

  try {
    const snapshot = await getDocs(plansQuery);
    const plans: SavedPlanRecord[] = [];
    snapshot.forEach((docSnap) => {
      plans.push({ id: docSnap.id, ...docSnap.data() } as SavedPlanRecord);
    });

    return plans;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'user_plans');
  }
}

/**
 * Deletes a lesson plan ensuring it belongs to the authenticated teacher.
 */
export async function deleteUserLessonPlan(planId: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Usuário não autenticado.');
  }

  const safePlanId = planId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const planRef = doc(db, 'user_plans', safePlanId);

  try {
    const planSnap = await getDoc(planRef);
    if (!planSnap.exists()) {
      return;
    }

    if (planSnap.data()?.userId !== currentUser.uid) {
      throw new Error('Acesso negado: Você não tem permissão para excluir este plano.');
    }

    await deleteDoc(planRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `user_plans/${safePlanId}`);
  }
}

/**
 * Saves teacher settings in Firestore under /user_settings/{uid}
 */
export async function saveTeacherSettings(
  settings: Omit<TeacherSettingsRecord, 'userId' | 'updatedAt'>
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Usuário não autenticado.');
  }

  try {
    const settingsRef = doc(db, 'user_settings', currentUser.uid);
    await setDoc(
      settingsRef,
      {
        userId: currentUser.uid,
        escola: (settings.escola || '').slice(0, 200),
        docente: (settings.docente || '').slice(0, 200),
        componente: (settings.componente || '').slice(0, 120),
        serie: (settings.serie || '').slice(0, 80),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `user_settings/${currentUser.uid}`);
  }
}

/**
 * Retrieves teacher settings from Firestore
 */
export async function getTeacherSettings(): Promise<TeacherSettingsRecord | null> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return null;
  }

  try {
    const settingsRef = doc(db, 'user_settings', currentUser.uid);
    const snap = await getDoc(settingsRef);

    if (snap.exists()) {
      return snap.data() as TeacherSettingsRecord;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `user_settings/${currentUser.uid}`);
  }
}
