import { useEffect } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { trackFunnel } from '@/lib/funnelAnalytics';
import { Helmet } from 'react-helmet-async';
import { ArrowRight, BarChart3, Briefcase, Dumbbell, RefreshCw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { loginDestination } from '@/lib/loginDestination';
import { COMMERCIAL_PLANS, OFFER_SCOPE, SUPPORT_EMAIL, commercialPlanHref } from '@/config/commercialOffer';
import { PaywallPlans } from '@/components/9fit/PaywallPlans';
import { AppBootScreen } from '@/components/system/AppBootScreen';

const benefits = [
  { Icon: Dumbbell, title: 'Saiba o que treinar', text: 'Planeje a sessão e registre séries, cargas e repetições no app.' },
  { Icon: BarChart3, title: 'Enxergue sua evolução', text: 'Acompanhe seus registros de treino, medidas e hábitos ao longo do tempo.' },
  { Icon: RefreshCw, title: 'Ajuste à sua rotina', text: 'Registre como você está antes de treinar e acompanhe os ajustes da sessão.' },
];

const runFeatures = ['GPS', 'Ritmo e distância', 'Trajeto no mapa'];

/** Foto real da campanha. Os arquivos ficam em public/landing; se faltar um, o painel escuro permanece. */
function Photo({ src, alt, className, eager = false }: { src: string; alt: string; className: string; eager?: boolean }) {
  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      className={className}
      onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }}
    />
  );
}

/** Public student offer; professional acquisition has its own route and contract. */
export default function Home() {
  const { user, userRole, roleStatus, loading } = useAuth();
  const location = useLocation();
  const [params] = useSearchParams();
  // Denominador do funil: só conta quando a landing pública é de fato exibida
  // (logado é redirecionado antes e não vira "visita").
  const showLanding = !loading && !user;
  useEffect(() => { if (showLanding) trackFunnel('landing_view', 'landing'); }, [showLanding]);
  const authReturn = /[?&](entry|code|token_hash|error)=/.test(location.search) || /access_token|error_description/.test(location.hash);
  if (authReturn) return <Navigate to={`/auth${location.search}${location.hash}`} replace />;
  if (user && roleStatus === 'ready') return <Navigate to={loginDestination(userRole)} replace />;
  if (user && roleStatus === 'error') return <Navigate to="/auth" replace />;
  if (loading || (user && roleStatus !== 'ready')) return <AppBootScreen message="Conferindo seu acesso…" />;

  return (
    <main className="relative isolate min-h-screen overflow-x-hidden bg-background text-white">
      <Helmet>
        <title>9FIT PRO | Seu treino organizado. Sua evolução registrada.</title>
        <meta name="description" content="Treine no 9FIT PRO: planejamento, registro de cargas, medidas e hábitos. Conheça os planos de 1 e 12 meses para o aluno." />
      </Helmet>
      <header className="relative z-10 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <span className="font-display text-2xl font-black tracking-tight">9<span className="text-primary">FIT</span> PRO</span>
        <nav aria-label="Acessos" className="flex items-center gap-4 text-sm">
          <Link to="/sales" className="text-neutral-300 underline-offset-4 hover:text-white hover:underline">Sou profissional</Link>
          <Link to="/auth" className="inline-flex min-h-11 items-center rounded-xl border border-white/20 bg-black/30 px-4 backdrop-blur hover:bg-white/10">Entrar</Link>
        </nav>
      </header>

      {/* 1. Hero: foto real + promessa */}
      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-8 px-5 pb-14 pt-4 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:pt-12">
        <div className="order-2 space-y-6 lg:order-1">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary">NINE PRO · App do aluno</p>
          <h1 className="max-w-2xl font-display text-[clamp(2.25rem,5vw,4.25rem)] font-black italic leading-[1.04] tracking-tight">Seu treino organizado.<br /><span className="text-primary">Sua evolução registrada.</span></h1>
          <p className="max-w-lg text-lg leading-relaxed text-neutral-300">Planeje, treine e acompanhe o que você fez. Seus treinos, medidas e hábitos juntos no app.</p>
          <a href="#planos" className="inline-flex min-h-12 items-center gap-3 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground hover:brightness-110">Escolher meu plano <ArrowRight size={18} aria-hidden="true" /></a>
        </div>
        <figure className="order-1 overflow-hidden rounded-3xl border border-white/10 bg-card lg:order-2">
          <Photo eager src="/landing/hero.svg" alt="Aluno sentado em um banco consultando o treino no celular" className="h-[420px] w-full object-cover object-[50%_28%] lg:h-[580px]" />
        </figure>
      </section>

      {/* 2. Momento: evolução registrada na prática (corrida com GPS) */}
      <section aria-label="Corrida com GPS" className="relative z-10 mx-auto grid max-w-6xl items-center gap-8 px-5 pb-14 sm:px-8 md:grid-cols-2 md:gap-14">
        <figure className="overflow-hidden rounded-3xl border border-white/10 bg-card">
          <Photo src="/landing/corrida.svg" alt="Aluno correndo em uma trilha arborizada" className="h-[360px] w-full object-cover object-[50%_38%] md:h-[480px]" />
        </figure>
        <div className="space-y-4">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary">Move · Corrida</p>
          <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">Corra. Registre. <span className="italic text-primary">Acompanhe.</span></h2>
          <p className="max-w-md text-base leading-relaxed text-neutral-300">Grave sua corrida com GPS e veja distância, ritmo e trajeto no mesmo lugar dos seus treinos.</p>
          <ul className="flex flex-wrap gap-2">
            {runFeatures.map((item) => <li key={item} className="inline-flex min-h-11 items-center rounded-full border border-white/15 px-4 text-sm font-semibold">{item}</li>)}
          </ul>
        </div>
      </section>

      {/* 3. Momento: direção (o que o app entrega) */}
      <section aria-label="O que você acompanha no app" className="relative z-10 mx-auto grid max-w-6xl items-center gap-8 px-5 pb-14 sm:px-8 md:grid-cols-2 md:gap-14">
        <div className="order-2 md:order-1">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary">Treine com direção</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">Evolua com <span className="italic text-primary">clareza.</span></h2>
          <ul className="mt-6 divide-y divide-white/10 border-t border-white/10">
            {benefits.map(({ Icon, title, text }) => (
              <li key={title} className="flex items-start gap-4 py-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-card"><Icon className="h-5 w-5 text-primary" aria-hidden="true" /></span>
                <div><h3 className="text-base font-bold">{title}</h3><p className="mt-1 text-sm leading-relaxed text-neutral-400">{text}</p></div>
              </li>
            ))}
          </ul>
        </div>
        <figure className="order-1 overflow-hidden rounded-3xl border border-white/10 bg-card md:order-2">
          <Photo src="/landing/direcao.svg" alt="Aluno tocando a tela do celular com o app de treino aberto" className="h-[360px] w-full object-cover object-[62%_68%] md:h-[480px]" />
        </figure>
      </section>

      {/* 4. Planos */}
      <section id="planos" className="relative z-10 mx-auto max-w-2xl scroll-mt-6 px-5 pb-14 sm:px-8" aria-labelledby="student-plans-title">
        <div className="min-w-0 rounded-[1.5rem] border border-white/15 bg-card/95 p-5 shadow-2xl shadow-black/30 sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Seu acesso ao app</p>
          <h2 id="student-plans-title" className="mb-2 mt-3 font-display text-3xl font-extrabold tracking-tight">Escolha seu ritmo.</h2>
          <p className="mb-6 text-sm text-neutral-400">Os mesmos recursos, por 1 ou 12 meses.</p>
          <PaywallPlans plans={COMMERCIAL_PLANS} initialPlanId={params.get('plan')} hrefFor={commercialPlanHref} onContinue={() => trackFunnel('buy_click', 'landing')} />
          <p className="mt-4 text-center text-xs leading-relaxed text-neutral-400">Escolha o plano → entre ou crie sua conta → pague com segurança.</p>
        </div>
      </section>

      {/* 5. Profissional */}
      <section className="relative z-10 mx-auto max-w-6xl px-5 pb-14 sm:px-8">
        <p className="max-w-3xl text-xs leading-relaxed text-neutral-400">{OFFER_SCOPE}</p>
        <aside className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-card" aria-label="Para profissionais">
          <Photo src="/landing/profissional.svg" alt="Profissional consultando o painel do NINE CORE no celular" className="h-40 w-full object-cover object-[50%_52%] sm:h-60" />
          <div className="flex flex-wrap items-center justify-between gap-5 p-6">
            <div className="flex items-start gap-4"><Briefcase className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><div><h2 className="font-bold">Você prescreve e acompanha alunos?</h2><p className="mt-1 text-sm text-neutral-400">Conheça o NINE CORE, o espaço de trabalho do profissional.</p></div></div>
            <Link to="/sales" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-primary/40 px-4 text-sm font-semibold text-primary">Conhecer NINE CORE <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </aside>
      </section>
      <footer className="relative z-10 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-6 text-xs text-neutral-400 sm:px-8">
        <span>© {new Date().getFullYear()} 9FIT PRO</span><span className="flex flex-wrap gap-4"><Link to="/suporte">Suporte</Link><a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></span>
      </footer>
    </main>
  );
}
