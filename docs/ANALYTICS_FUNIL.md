# Analytics do funil — denominador visitas → checkout

Checklist nota 9, Bloco 7: "Analytics landing/Diagnóstico com denominador.
Prova: painel visitas → checkout."

## O que já existia (não duplicado)

- **Pixel/CAPI consentido** (`src/lib/metaPixel.ts`, `MeasurementChoice`,
  `private.ads_choices`/`attribution_context`/`meta_events_outbox`,
  migrations `20261221190100`/`20261221190200`): PageView/ViewContent/
  InitiateCheckout/Purchase só após aceite registrado e flags ligadas.
  O PR #201 (aberto) fecha hostname/`_fbp`/UTM/cron CAPI. **Este lote não
  toca pixel, consentimento de anúncios nem UTM.**
- **`monetization_events`**: eventos de paywall só de usuário logado
  (RLS insert/read own) — sem visita anônima, logo sem denominador.
- **`fn_ads_overview` + página `/app/anuncios`**: totais de campanha
  digitados à mão + pedidos pagos do dia. Sem visitas da landing.
- **Lovable analytics**: nada no código do repo (sem gtag/plausible/
  posthog); se existe no painel da Lovable, não alimenta denominador aqui.

Resultado: dava pra saber checkout/compra de quem consentiu ou logou,
mas não quantas sessões viram a landing — conversão sem denominador.

## O que este lote entrega

Contagem **agregada diária** por etapa/origem, sem identificador pessoal:

| Etapa | Onde dispara | Origem |
|---|---|---|
| `landing_view` | `/` (Home pública exibida) e `/treinar` | `landing` / `treinar` |
| `diagnostico_start` | **ainda sem disparo** — ver lacuna abaixo | `diagnostico` |
| `diagnostico_complete` | `/whatsapp-redirect` (resultado do Diagnóstico) | `diagnostico` |
| `buy_click` | CTA de plano na landing/`/treinar`; "Comprar" no resultado | `landing`/`treinar`/`diagnostico` |
| `checkout_view` | `/9fit/checkout/basic\|annual` (PurchaseCheckout) | `diagnostico` se veio do resultado, senão `checkout` |
| pago | `infinitepay_orders` confirmado (leitura, não evento novo) | todas |

- Cliente: `src/lib/funnelAnalytics.ts` (`trackFunnel`), fire-and-forget,
  **1× por etapa+origem por sessão** do navegador (sessionStorage) —
  denominador é sessão que chegou à etapa, refresh não infla.
  Do Not Track ligado não conta. Falha de medição nunca bloqueia a porta.
- Servidor: migration `20261224140000_funnel_daily_counts.sql` —
  `private.funnel_daily_counts(day, stage, source, hits)` (RLS, sem acesso
  direto), `fn_funnel_hit(stage, source)` com allowlist fechada (anon pode
  somar 1 numa célula, não lê nada) e `fn_funnel_overview(from, to)`
  só admin/super_admin, mesmo padrão de `fn_ads_overview`.
- Painel: seção "Funil — visitas até o checkout" em `/app/anuncios`
  (7/30 dias): sessões por etapa, % da etapa anterior, % das visitas,
  pago confirmado. Sem denominador a taxa mostra "—", nunca número inventado.

## Consentimento / LGPD — por que não depende do aceite de anúncios

O padrão do repo separa: dado que identifica ou atribui (pixel, `_fbp`,
UTM, pedido) exige aceite registrado (`ads_choices`). Esta contagem não
grava user_id, sessão, IP, user-agent, UTM nem qualquer identificador —
só "+1" numa célula dia×etapa×origem, impossível singularizar uma pessoa
a partir dela. É o mesmo espírito dos totais agregados de
`ads_snapshots` ("No student identifiers are returned"). Quem recusar
anúncios continua sem pixel/cookie/atribuição; a contagem agregada não
reidentifica ninguém. Se o Roni quiser mesmo assim um aviso na landing,
é decisão de produto — o desenho não precisa mudar.

Limites honestos:

- Chamada direta à RPC pode inflar contagem (anon escreve). É número
  direcional de funil; dinheiro continua vindo só de pedido confirmado.
- Sessão ≠ pessoa: mesma pessoa em 2 navegadores conta 2; aba nova na
  mesma sessão não reconta. Comparar períodos/etapas, não cravar absoluto.
- `buy_click`/`checkout_view` não são InitiateCheckout: esse continua só
  no pixel consentido em tentativa real de pedido (`recordCheckout`).

## Lacuna: início do Diagnóstico

O questionário de 7 perguntas não vive neste repo (só o resultado em
`/whatsapp-redirect`). A etapa `diagnostico_start` já existe na allowlist
(cliente + migration); quando a 1ª pergunta entrar no repo, é uma linha:
`trackFunnel("diagnostico_start", "diagnostico")`. Até lá o painel mostra
0 nessa etapa e a conversão "início → fim" fica sem denominador — não
estimar esse número a partir de outra etapa.

## Queries (SQL editor do Supabase, pós-migration)

Conversão por etapa nos últimos 7 dias:

```sql
with totals as (
  select stage, sum(hits) as hits
    from private.funnel_daily_counts
   where day >= (now() at time zone 'America/Sao_Paulo')::date - 6
   group by stage
)
select stage, hits,
       round(100.0 * hits / nullif((select hits from totals where stage='landing_view'),0), 1)
         as pct_das_visitas
  from totals
 order by array_position(array['landing_view','diagnostico_start','diagnostico_complete','buy_click','checkout_view'], stage);
```

Por origem (de onde o clique/checkout veio):

```sql
select source, stage, sum(hits) as hits
  from private.funnel_daily_counts
 where day >= (now() at time zone 'America/Sao_Paulo')::date - 6
 group by source, stage
 order by source, stage;
```

Pago no mesmo período (denominador final, todas as origens):

```sql
select count(*) as pagos
  from public.infinitepay_orders
 where status='paid' and verification_state='confirmed'
   and period in ('basic','annual') and subscription_id is not null
   and paid_at >= now() - interval '7 days';
```

## Pós-merge / aceite

1. Aplicar a migration `20261224140000_funnel_daily_counts.sql` no Supabase.
2. Deploy do front.
3. Teste com números reais: abrir `/` deslogado (1 visita), `/treinar`,
   `/whatsapp-redirect`, clicar "Comprar" até o checkout — em
   `/app/anuncios` (admin) cada etapa sobe 1 na sessão de teste;
   refresh não sobe de novo; aba anônima nova sobe.
4. Conferir que recusar anúncios não dispara pixel (comportamento atual,
   intocado) e que InitiateCheckout continua só no clique de pagamento
   consentido.
