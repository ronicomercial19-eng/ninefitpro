import { usePaidAccess } from "@/hooks/usePaidAccess";
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, ChevronRight, X } from 'lucide-react';
import { ContextualPaywall } from './ContextualPaywall';
import type { MonetizationContext } from '@/services/monetization';
import { trackMonetizationEvent } from '@/services/monetization';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { browserLocalStorage, readScopedItem, writeScopedItem } from '@/lib/userScopedStorage';

interface Props {
  context: MonetizationContext;
  storageKey: string;            // chave única para cooldown localStorage
  headline?: string;
  cta?: string;
  cooldownHours?: number;        // default 24h
  variant?: 'amber' | 'cyan' | 'primary';
  className?: string;
}

const primaryStyle = { border: 'rgba(239,122,69,0.25)', from: 'hsl(var(--primary)/0.102)', to: 'transparent', icon: 'hsl(var(--primary))' };
const VARIANT_STYLE: Record<NonNullable<Props['variant']>, typeof primaryStyle> = {
 primary: primaryStyle, amber: primaryStyle, cyan: primaryStyle,
};

/**
 * Banner glassmorphism contextual. Dismissable com cooldown via localStorage.
 * Abre ContextualPaywall ao clicar.
 */
export function UpsellBanner({
  context,
  storageKey,
  headline = 'Organize seus treinos e acompanhe sua evolução',
  cta = 'Conhecer a assinatura',
  cooldownHours = 24,
  variant = 'primary',
  className,
}: Props) {
  const { user, loading } = useAuth();
  const [visible, setVisible] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const style = VARIANT_STYLE[variant];
  // Cooldown isolado por conta: dispensar numa conta não silencia a oferta
  // para outra conta no mesmo aparelho. Sem conta, nada é lido/gravado.
  const fullKey = `9fit_upsell_${storageKey}_dismissed`;

  useEffect(() => {
    if (loading) return;
    const last = Number(readScopedItem(browserLocalStorage(), fullKey, user?.id) || 0);
    const elapsed = Date.now() - last;
    setVisible(elapsed > cooldownHours * 3600_000);
  }, [fullKey, cooldownHours, loading, user?.id]);

  const dismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    writeScopedItem(browserLocalStorage(), fullKey, user?.id, String(Date.now()));
    trackMonetizationEvent('dismiss_paywall', null, context);
    setVisible(false);
  };

  // Quem já paga não recebe upsell.
  const paidAccess = usePaidAccess();
  if (paidAccess.allowed) return null;
  if (!visible) return <ContextualPaywall open={paywallOpen} onClose={() => setPaywallOpen(false)} context={context} />;

  return (
    <>
      <AnimatePresence>
        <motion.div
          role="button"
          tabIndex={0}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          onClick={() => setPaywallOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setPaywallOpen(true);
            }
          }}
          className={cn(
            'w-full rounded-2xl p-3.5 flex items-center gap-3 backdrop-blur-xl text-left transition-all hover:scale-[1.01] active:scale-[0.99] relative overflow-hidden cursor-pointer select-none',
            className,
          )}
          style={{
            border: `1px solid ${style.border}`,
            background: 'hsl(var(--card))',
          }}
        >
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: `color-mix(in srgb, ${style.icon} 13%, transparent)`, border: `1px solid color-mix(in srgb, ${style.icon} 25%, transparent)` }}
          >
            <Sparkles className="w-4 h-4" style={{ color: style.icon }} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[9px] tracking-[0.3em] uppercase font-bold mb-0.5" style={{ color: style.icon }}>
              9FIT PRO
            </p>
            <p className="text-[13px] text-foreground font-semibold leading-snug truncate">{headline}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{cta}</p>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dispensar"
            className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full hover:bg-white/10 flex items-center justify-center text-muted-foreground z-10"
          >
            <X className="w-3 h-3" />
          </button>
        </motion.div>
      </AnimatePresence>
      <ContextualPaywall open={paywallOpen} onClose={() => setPaywallOpen(false)} context={context} />
    </>
  );
}
