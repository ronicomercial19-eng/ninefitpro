import { CHECKOUT_PRODUCTS } from '../lib/checkoutProducts';
// One product, two billing periods. A click never confirms payment.
export const SUPPORT_EMAIL = '9fit.nine@gmail.com';
// Enable only after a verified payment creates the correct subscription.
export const CHECKOUT_READY = true;
export const OFFER_BENEFITS = [
  'Planejamento e execução dos treinos no app',
  'Registro de sessões, cargas e evolução',
  'Avaliação guiada e histórico das suas medidas',
  'Ajustes de treino conforme o contexto informado',
  'Suporte pelo app e por e-mail, com registro em protocolo e sem prazo garantido de resposta',
];
function studentPlan<T extends 'basic' | 'annual'>(id: T, link: string) {
  const { amountCents, currency, months } = CHECKOUT_PRODUCTS[id];
  const price = (amountCents / 100).toLocaleString('pt-BR', { style: 'currency', currency }).replace(/\s/g, ' ');
  return {
    id, amountCents, currency, months, link, price,
    name: id === 'basic' ? '9FIT PRO · Mensal' : '9FIT PRO · Anual',
    period: months === 1 ? '/1 mês de acesso' : `/${months} meses de acesso`,
  } as const;
}

export const COMMERCIAL_PLANS = [
  studentPlan('basic', 'https://checkout.infinitepay.io/ronynapoleao/2utdwtAthR'),
  studentPlan('annual', 'https://checkout.infinitepay.io/ronynapoleao/y7bJTioTMm'),
] as const;
export const OFFER_SCOPE = 'Profissionais são contratados separadamente via Staff, conforme disponibilidade e condições de cada serviço. A assinatura não inclui consultas, acompanhamento individual humano ou atendimento de urgência.';

export type CommercialPlan = typeof COMMERCIAL_PLANS[number];
export function commercialPlanHref(plan: CommercialPlan) {
  return CHECKOUT_READY ? `/9fit/checkout/${plan.id}` : `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Interesse em ${plan.name} — ${plan.price}${plan.period}`)}`;
}

// Paywall visual: 3 benefícios curtos. A lista completa continua em OFFER_BENEFITS
// e aparece em "Ver tudo que está incluído".
export const PAYWALL_BENEFITS = [
  'Treinos planejados e executados no app',
  'Registro de cargas, sessões e evolução',
  'Avaliação guiada com histórico de medidas',
] as const;

const priceValue = (plan: CommercialPlan) => plan.amountCents / 100;
const brl = (value: number) => `R$ ${Math.round(value).toLocaleString('pt-BR')}`;

/** Rótulos derivados do preço do plano: nada de valor duplicado à mão. */
export function planInsights(plan: CommercialPlan) {
  const months = plan.months;
  const base = COMMERCIAL_PLANS.find(p => p.id === 'basic')!;
  const savings = priceValue(base) * months - priceValue(plan);
  return {
    shortName: months === 1 ? 'Mensal' : 'Anual',
    periodLabel: plan.period.replace(/^\//, ''),
    perMonth: months > 1 ? `${brl(priceValue(plan) / months)}/mês` : null,
    savings: savings > 0 ? `Economize ${brl(savings)}` : null,
    /** Preço cheio (meses × mensal) para mostrar riscado; só quando há economia real. */
    regularPrice: savings > 0 ? brl(priceValue(base) * months) : null,
    bestValue: savings > 0,
  };
}
