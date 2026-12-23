/**
 * Google Agenda (Firebase Auth) — inicialização preguiçosa e isolada.
 *
 * Antes este módulo inicializava o Firebase no import (initializeApp +
 * getAuth no topo). Como o RonConciergeSheet importava daqui, qualquer
 * falha de configuração/avaliação do Firebase derrubava o chunk inteiro
 * do RON antes do primeiro render — o boundary local aparecia e o retry
 * reimportava o mesmo grafo quebrado, repetindo o erro. O mesmo valia
 * para qualquer tela que importasse getAccessToken.
 *
 * Agora importar este módulo não executa nada: o Firebase só é carregado
 * (import dinâmico) quando alguém pede conexão/listener, e falha aí vira
 * erro tratável de "conectar agenda", nunca da abertura do chat.
 * A integração continua a mesma: mesmos escopos, mesmo popup, token só
 * em memória.
 */
import type { User } from 'firebase/auth';

let isSigningIn = false;
let cachedAccessToken: string | null = null;

async function loadFirebaseAuth() {
  const [{ initializeApp, getApps, getApp }, authModule, configModule] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('../../firebase-applet-config.json'),
  ]);
  const firebaseConfig = (configModule as { default: Record<string, string> }).default;
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  const auth = authModule.getAuth(app);
  const provider = new authModule.GoogleAuthProvider();
  // Scopes for Google Calendar
  provider.addScope('https://www.googleapis.com/auth/calendar');
  provider.addScope('https://www.googleapis.com/auth/calendar.events');
  provider.setCustomParameters({ prompt: 'select_account' });
  return { ...authModule, auth, provider };
}

/**
 * Initializes Google OAuth state listener.
 * Cached access token is kept strictly in-memory per security guidelines.
 * Nunca lança para quem chama: se o Firebase falhar ao carregar, o
 * listener simplesmente não existe e o restante da tela segue.
 */
export const initGoogleAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  let unsubscribe: (() => void) | null = null;
  let cancelled = false;
  loadFirebaseAuth()
    .then(({ auth, onAuthStateChanged }) => {
      if (cancelled) return;
      unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
        if (user && cachedAccessToken) {
          if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
        } else if (!isSigningIn && onAuthFailure) {
          onAuthFailure();
        }
      });
    })
    .catch((error) => {
      console.warn('[GoogleAuth] listener indisponível', error);
      if (!cancelled && onAuthFailure) onAuthFailure();
    });
  return () => {
    cancelled = true;
    if (unsubscribe) unsubscribe();
  };
};

/**
 * Trigger Google OAuth popup with Google Calendar scopes.
 */
export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const { auth, provider, signInWithPopup, GoogleAuthProvider } = await loadFirebaseAuth();
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Não foi possível obter o token de acesso da conta Google.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('[GoogleAuth] Erro ao autenticar:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

/**
 * Retrieves the currently active in-memory access token.
 * Seguro chamar na abertura de qualquer tela: não inicializa nada.
 */
export const getAccessToken = (): string | null => cachedAccessToken;

/**
 * Signs the user out from Google Auth and clears the in-memory token.
 */
export const googleSignOut = async (): Promise<void> => {
  const { auth, signOut } = await loadFirebaseAuth();
  await signOut(auth);
  cachedAccessToken = null;
};
