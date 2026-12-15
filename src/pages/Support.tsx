import {NavigationFitEvolution} from '@/components/shared/NavigationFitEvolution';
import {Helmet} from 'react-helmet-async';
import {Link} from 'react-router-dom';
import {Mail,LifeBuoy} from 'lucide-react';
import {useAuth} from '@/contexts/AuthContext';
import {AppSupport} from '@/components/9fit/AppSupport';
import {SUPPORT_EMAIL} from '@/config/commercialOffer';

const faqs=[
 ['Como atribuir um treino?','No Nine Core, abra Alunos, selecione a ficha e entre em Treino. Use Criar treino, Atribuir treino ou Atribuir treino por periodização quando houver um plano ativo. Revise os dias e autorize a publicação.'],
 ['Onde o aluno encontra a sessão?','No Nine Pro, abra Treino. Confira a prescrição disponível e inicie a sessão guiada. Protocolos sem exercícios confirmados ficam disponíveis para consulta.'],
 ['Como recuperar minha senha?','Use Esqueceu a senha? na tela de login. Abra o link recebido por e-mail e salve a nova senha. Se o link expirar, solicite outro.'],
 ['Como falar com a equipe?','Quem já tem conta pode enviar uma solicitação pelo formulário abaixo. Se não conseguir entrar, use o e-mail de suporte. O envio pelo app só é confirmado quando o servidor registra a solicitação.'],
] as const;
export default function Support(){
 const {user}=useAuth();
 return <div className="min-h-screen bg-background text-foreground">
  <Helmet><title>Central de Ajuda — 9FIT PRO</title><meta name="description" content="Ajuda para acessar sua conta, treinar e acompanhar seus alunos no Nine Pro e Nine Core."/></Helmet>
  <NavigationFitEvolution/>
  <main className="container mx-auto max-w-4xl space-y-6 px-4 py-8">
   <header><p className="text-xs font-semibold uppercase tracking-widest text-primary">NINE PRO · NINE CORE</p><h1 className="mt-2 text-3xl font-bold">Central de ajuda</h1><p className="mt-2 text-muted-foreground">Escolha um canal real de atendimento ou consulte as orientações.</p></header>
   <div className="grid gap-4 sm:grid-cols-2">
    <section className="space-y-3 rounded-2xl border bg-card p-5"><Mail className="text-primary" aria-hidden="true"/><h2 className="font-semibold">Suporte por e-mail</h2><p className="text-sm text-muted-foreground">Use também se não conseguir entrar na conta.</p><a className="inline-flex min-h-11 items-center text-primary underline" href={`mailto:${SUPPORT_EMAIL}`}>Enviar e-mail para {SUPPORT_EMAIL}</a></section>
    <section className="space-y-3 rounded-2xl border bg-card p-5"><LifeBuoy className="text-primary" aria-hidden="true"/><h2 className="font-semibold">Solicitação pelo app</h2><p className="text-sm text-muted-foreground">Acompanhe a confirmação do registro e receba o retorno por e-mail.</p>{user?<a className="inline-flex min-h-11 items-center text-primary underline" href="#suporte">Abrir formulário de suporte</a>:<Link className="inline-flex min-h-11 items-center text-primary underline" to="/auth">Entrar para enviar pelo app</Link>}</section>
   </div>
   <section className="space-y-3"><h2 className="text-xl font-semibold">Perguntas frequentes</h2>{faqs.map(([question,answer])=><details key={question} className="rounded-xl border bg-card p-4"><summary className="cursor-pointer font-medium">{question}</summary><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{answer}</p></details>)}</section>
   <nav aria-label="Ajuda de acesso" className="flex flex-wrap gap-4 text-sm"><Link className="min-h-11 py-3 text-primary underline" to="/forgot-password">Recuperar minha senha</Link><Link className="min-h-11 py-3 text-primary underline" to="/auth">Entrar na minha conta</Link></nav>
   {user&&<AppSupport/>}
  </main>
 </div>;
}
