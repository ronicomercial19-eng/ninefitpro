import { RequireOnboarding } from '@/components/9fit/TrainingSetup';
import { CareReturnBanner } from "@/components/students/CareReturnBanner";
import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { NineFitTopBar } from "./NineFitTopBar";
import { RonBubble } from "./RonBubble";
import { BackButton } from "./BackButton";
import { useDailyContext } from '@/hooks/useDailyContext';
import { withTimeout } from "@/lib/withTimeout";
import { clearLocalSupabaseSession, getSessionWithBootRetry, isInvalidSessionError } from "@/lib/authRecovery";
import {PaidAccessGate} from './PaidAccessGate';
import { FirstClickOnboardingVideo } from './FirstClickOnboardingVideo';
import {isPublicOfferRoute} from '@/lib/publicEntryRoutes';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { reportClientError } from '@/lib/clientErrorReport';


interface NineFitLayoutProps {
  children: React.ReactNode;
}

/**
 * Guard de rotas /9fit/*  — ordem canônica:
 *  1. Não autenticado            → /9fit/login
 *  2. first_access pendente      → /9fit/first-access
 *  3. Autenticado                → renderiza; ativação é guiada no Perfil
 */
export function NineFitLayout({ children }: NineFitLayoutProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const cachedFirstAccess = user?.identities?.some(identity => identity.provider === 'google')
    ? true
    : user ? queryClient.getQueryData<boolean>(['first-access-gate', user.id]) : undefined;
  const context = useDailyContext();
  useEffect(()=>{document.documentElement.dataset.ninefitSurface='student';return()=>{if(document.documentElement.dataset.ninefitSurface==='student')delete document.documentElement.dataset.ninefitSurface;};},[]);
  useEffect(() => {
    document.documentElement.dataset.reducedMotion = context.data?.profile.preferences.reduced_motion ? 'true' : 'false';
    return () => { delete document.documentElement.dataset.reducedMotion; };
  }, [context.data?.profile.preferences.reduced_motion]);
  const [isLoading, setIsLoading] = useState(cachedFirstAccess === undefined);
  const [isAuthenticated, setIsAuthenticated] = useState(cachedFirstAccess === true);
  const [pendingFirstAccess, setPendingFirstAccess] = useState(false);
  const [isGuestOffer, setIsGuestOffer] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    let active = true;
    const go = (path: string) => { if (active) navigate(path, { replace: true }); };
    const checkAuth = async () => {
      setGateError(null);
      setIsLoading(cachedFirstAccess === undefined);
      setPendingFirstAccess(false);
      const session = await getSessionWithBootRetry();
      if (!active) return;

      if (!session || session.user.is_anonymous) {
        // Deslogado vê a oferta/planos; só a área do aluno exige login.
        if (isPublicOfferRoute(location.pathname)) {
          setIsGuestOffer(true);
          setIsAuthenticated(true);
          return;
        }
        go("/9fit/login");
        return;
      }
      setIsGuestOffer(false);

      const path = location.pathname;
      const onHome = path === '/9fit/hub';
      const onFirstAccess = path.includes('first-access');

      // --- 1. First-access gate ---
      // The server is authoritative; an old browser flag must not skip the gate.
      let firstAccessDone = !!session.user.identities?.some(identity => identity.provider === 'google');

      if (!firstAccessDone) {
        try {
          firstAccessDone = await queryClient.fetchQuery({
            queryKey: ['first-access-gate', session.user.id],
            staleTime: 5 * 60_000,
            retry: false,
            queryFn: async () => {
              const { data: profile, error: profileError } = await withTimeout(supabase
                .from('vw_current_identity' as any)
                .select('first_access_completed,athlete_id')
                .eq('user_id', session.user.id)
                .maybeSingle());
              if (profileError || !profile) throw profileError ?? new Error("identity_missing");
              if ((profile as { first_access_completed?: boolean } | null)?.first_access_completed === true) return true;

              const { data: athlete, error: athleteError } = await withTimeout(supabase
                .from('athletes')
                .select('password_changed')
                .eq('id', (profile as { athlete_id?: string } | null)?.athlete_id || '00000000-0000-0000-0000-000000000000')
                .maybeSingle());
              if (athleteError) throw athleteError;
              // Sem registro de athlete (coach/admin), ou senha já trocada: liberado.
              if ((profile as { athlete_id?: string } | null)?.athlete_id && !athlete) throw new Error("athlete_missing");
              return !athlete || athlete.password_changed === true;
            },
          });
        } catch {
          throw new Error("first_access_unavailable");
        }
      }

      if (!active) return;
      setPendingFirstAccess(!firstAccessDone);
      const onCommercial = ['/9fit/planos', '/9fit/primepass', '/9fit/billing', '/9fit/prime', '/9fit/premium'].includes(path);
      if (!firstAccessDone && !onFirstAccess && !onHome && !onCommercial) {
        go("/9fit/first-access");
        return;
      }
      if (firstAccessDone && onFirstAccess) {
        go("/9fit/os");
        return;
      }

      if (!active) return;
      setIsAuthenticated(true);
    };

    void checkAuth()
      .catch(async (err) => {
        if (!active) return;
        if (isInvalidSessionError(err)) {
          await clearLocalSupabaseSession();
          go("/9fit/login");
          return;
        }
        setGateError('Não foi possível carregar. Verifique sua conexão.');
        reportClientError('student_route_gate', crypto.randomUUID());
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if ((event === "SIGNED_OUT" || !session) && !isPublicOfferRoute(location.pathname)) {
          go("/9fit/login");
        }
      },
    );

    return () => { active = false; subscription.unsubscribe(); };
  }, [navigate, location.pathname, retryKey, queryClient, user?.id]);

  if (gateError) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="max-w-sm text-center space-y-4" role="alert">
          <p className="text-sm text-muted-foreground">{gateError}</p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setRetryKey((value) => value + 1)}
              className="rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold"
            >
              Tentar de novo
            </button>
            <button
              type="button"
              onClick={async () => {
                await clearLocalSupabaseSession();
                navigate("/9fit/login", { replace: true });
              }}
              className="rounded-full border border-border px-5 py-2.5 text-sm text-foreground"
            >
              Sair e entrar de novo
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <LoadingSpinner size="lg" />
          <p className="text-muted-foreground text-sm uppercase tracking-wider">
            Carregando...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) return null;

  // Oferta pública: sem TopBar/RON/gate de assinatura para quem não logou.
  if (isGuestOffer) return <>{children}</>;

  if (pendingFirstAccess && location.pathname === '/9fit/hub') {
    return <section className="mx-auto max-w-3xl p-4" role="status">
      <p>Bem-vindo! Conclua seu primeiro acesso para preparar seus treinos.</p>
      <button className="mt-2 underline" onClick={() => navigate('/9fit/first-access')}>Continuar configuração</button>
    </section>;
  }

  // Não monta TopBar/RonBubble nas telas isoladas (onboarding/first-access)
  const isOnboardingFlow =
    location.pathname.includes('onboarding') ||
    location.pathname.includes('first-access');

  return (
    <>
      {!isOnboardingFlow && <NineFitTopBar />}
      {!isOnboardingFlow && location.pathname !== "/9fit/modules" && <BackButton />}
      {!isOnboardingFlow && <CareReturnBanner />}
      <PaidAccessGate>
        {['/9fit/os', '/9fit/hub', '/9fit/train'].includes(location.pathname.toLowerCase().replace(/\/+$/, ''))
          ? <RequireOnboarding>{children}</RequireOnboarding>
          : children}
      </PaidAccessGate>
      {/* Primeiro clique em cada função: vídeo curto 1x, pulável.
          Só logado, pós first-access e fora do fluxo de onboarding. */}
      {!isOnboardingFlow && !pendingFirstAccess && <FirstClickOnboardingVideo />}
      {!isOnboardingFlow && <RonBubble />}
    </>
  );
}
