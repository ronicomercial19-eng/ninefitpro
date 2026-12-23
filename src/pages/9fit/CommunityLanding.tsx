import { Link } from 'react-router-dom';
import communityImage from '@/assets/images/community_athletes_tribe_1790011163765.jpg';

export default function CommunityLanding() {
  return <main className="min-h-screen bg-black text-white">
    <section className="relative isolate flex min-h-[75vh] flex-col justify-between overflow-hidden px-6 py-8 sm:px-12">
      <img src={communityImage} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-35" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/60 to-black/30" />
      <header className="flex items-center justify-between gap-4">
        <Link to="/9fit/os" className="text-sm text-white/80">Voltar ao FitPro</Link>
        <span className="font-bold">9FIT Community</span>
        <Link to="/9fit/community" className="font-semibold text-orange-400">Entrar</Link>
      </header>
      <div className="max-w-2xl py-16">
        <p className="text-xs font-semibold uppercase tracking-widest text-orange-400">Comunidade 9FIT</p>
        <h1 className="mt-4 text-4xl font-bold sm:text-6xl">Treino sozinho é treino que para.</h1>
        <p className="mt-5 text-lg text-white/80">Compartilhe conquistas e acompanhe as publicações da comunidade.</p>
        <Link to="/9fit/community" className="mt-8 inline-flex min-h-12 items-center rounded-xl bg-orange-500 px-6 font-semibold text-black">Entrar no feed</Link>
      </div>
    </section>
  </main>;
}
