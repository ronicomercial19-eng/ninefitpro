/**
 * Espera de rota/boot como skeleton da casca do app (item 5.8).
 * Antes era tela preta com "Abrindo tela…" — troca de rota parecia travamento.
 * Agora a estrutura da tela aparece (cabeçalho, destaque, cards, navegação)
 * e só o conteúdo está carregando. Com prefetch das vizinhas, este estado
 * deve ser raro e curto; quando aparece, não apaga a noção de onde está.
 */
export function AppBootScreen({ message = 'Preparando sua experiência…', brand = true }: { message?: string; brand?: boolean }) {
  const block = 'animate-pulse rounded-2xl bg-white/[0.06] motion-reduce:animate-none';
  return (
    <div className="min-h-screen bg-background px-4 pb-28 pt-6 text-foreground" role="status" aria-live="polite" aria-busy="true">
      <div className="mx-auto w-full max-w-md space-y-4">
        <div className="flex items-center justify-between">
          {brand
            ? <span className="font-display text-xl font-black tracking-tight">9<span className="text-primary">FIT</span> PRO</span>
            : <div className={`${block} h-5 w-28`} aria-hidden="true" />}
          <div className={`${block} h-9 w-9 rounded-full`} aria-hidden="true" />
        </div>
        <div className={`${block} h-44 w-full`} aria-hidden="true" />
        <div className="grid grid-cols-2 gap-3" aria-hidden="true">
          <div className={`${block} h-28`} />
          <div className={`${block} h-28`} />
        </div>
        <div className="space-y-2" aria-hidden="true">
          <div className={`${block} h-16 w-full`} />
          <div className={`${block} h-16 w-full`} />
          <div className={`${block} h-16 w-2/3`} />
        </div>
        <p className="pt-2 text-center text-sm text-muted-foreground">{message}</p>
      </div>
      <div className="fixed bottom-3 left-3 right-3" aria-hidden="true">
        <div className="mx-auto h-[68px] max-w-md animate-pulse rounded-[22px] border border-white/10 bg-white/[0.04] motion-reduce:animate-none" />
      </div>
    </div>
  );
}
