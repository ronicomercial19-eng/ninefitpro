# Continuação após as correções do banco — 8 de dezembro de 2026

Base: `c206d774ea93deab27305c1f571322f54bab6559`, idêntica no GitHub e no Lovable ao iniciar. Projeto Supabase `mfrydtrzjxscbkaiwfnw`. As alterações de interface desta branch precisam ser integradas e publicadas; não estão automaticamente no site de produção.

## Implementação

- CT-01: recuperadas as nove migrações diretamente de `supabase_migrations.schema_migrations`, com seus IDs reais; send-push corresponde ao código ativo v69. Histórico com hashes impede edição silenciosa. Não reaplicar essas migrações no banco corrigido. Configuração de JWT da função agora também está no repositório.
- CT-02/03: recuperação de import dinâmico limitada por release e sessão; offline, storage indisponível, telas protegidas e login editado não recarregam automaticamente. Retry explícito usa o coordenador de atualização. Worker novo espera fechamento das abas, mantém cache de rotas e inclui o chunk de login no precache. Isso não faz o provedor reter assets antigos: a transição da versão antiga ainda precisa de homologação A→B em hospedagem real.
- CT-04: react-is fixado em 18.3.1, junto de React e React DOM 18.3.1. npm, pnpm e Bun refletem o ajuste, sem atualização indiscriminada de bibliotecas.
- CT-05: entrada pública de login renderiza antes da restauração de sessão; callbacks, tokens recebidos e retornos de pagamento continuam no fluxo anterior. Os guards privados continuam responsáveis pela autorização.
- CT-06: atribuição de LCP, INP e CLS por release, entrada, dispositivo e tipo de elemento. Buffer local limitado a 30 amostras em `window.__NINE_VITALS__` e evento `9fit:web-vital`. Não envia textos, valores de formulários, seletores ou URLs com identidade. Métricas são do documento; `report_route` não transforma a medição em CWV por navegação SPA. Coleta remota de campo permanece pendente: o Hub existente exige autenticação e associa identidade.
- CT-12: aplicada `ninepro_remaining_anonymous_function_grants`, versão remota 20261208232919. Removido EXECUTE de PUBLIC/anon em três funções; mantidos authenticated/service_role. Aviso de SECURITY DEFINER anônimo desapareceu. Não significa que todos os advisors estejam resolvidos.
- CT-16/17: erro permanente `cycle_dates_already_prescribed` recebe explicação na interface e desmarca a aprovação para exigir revisão. Testes SQL com ROLLBACK foram preservados em `supabase/tests`.

## Evidências do banco

- Ciclo de 84 sessões: sucesso e repetição idempotente, 792 ms; conflito recusado sem ciclo parcial, 38 ms. Gravações desfeitas por ROLLBACK.
- Identidade sem vínculo não visualiza activation_events nem dashboard_students_overview.
- Três funções: anon=false, authenticated=true, service_role=true após a migração.
- Janela observada às 23:24 UTC: 14 conexões, zero esperas por lock; 189 execuções de cron concluídas na última hora. Consulta separada encontrou 125 respostas HTTP 200 e sem timeout na última hora.
- Banco ~290 MB. `_http_response` aloca ~151 MB, mas contém 751 respostas e nenhuma além do TTL de seis horas. Não apagar essa tabela por seu tamanho: a retenção nativa está funcionando.
- Histórico cron: 175.350 linhas desde setembro, 40.526 com mais de 30 dias e nenhum job explícito de limpeza. Retenção requer definir janela e preservar evidência necessária antes de remover registros.

## Validação de código e conta de teste

- Suíte principal: 195 testes passaram; teste adicional de compatibilidade Recharts/React passou com dados e sem dados.
- Integração do Core: sete testes passaram. ESLint dos arquivos novos passou. Histórico de 605 migrações passou.
- Build e typecheck: em andamento na preparação desta versão; consultar a atualização final/CI antes de publicar.
- Conta de teste Fernanda autorizada: identidade, contexto diário e Hub disponíveis sob o papel authenticated. Nenhuma assinatura push registrada na consulta; iPhone informado, ativação pendente. Nenhuma notificação enviada.
- O ambiente Windows precisou recompor binários opcionais esbuild/Rollup. A primeira falha dos testes ocorreu antes da execução por falta do binário; após recompô-lo os testes passaram. Não confundir falha de instalação com falha funcional.

## Pendências para o aceite completo

| Itens | O que falta |
|---|---|
| CT-01–05 | Integrar a branch, publicar e validar atualização A→B com duas abas, PWA, formulário e treino ativos; confirmar políticas de retenção de assets do provedor. |
| CT-06–08 | Trace mobile comparável e coleta de campo sanitizada; corrigir INP/CLS apenas após atribuição. Não há alegação de meta atingida. |
| CT-09 | Medir e consolidar canais Realtime e leituras compartilhadas do aluno. |
| CT-10/11 | RAM/swap/IO em janela comparável; retenção cron e dimensionamento. SQL não oferece Committed_AS/CommitLimit da máquina. Não houve upgrade pago nem limpeza destrutiva. |
| CT-12 | Revisar funções autenticadas, políticas sobrepostas, OTP, proteção contra senhas vazadas, extensões e exceções intencionais. |
| CT-13 | Migrar todos os consumidores de arquivos de treino/dieta e testar acesso por vínculo antes de tornar buckets privados. |
| CT-14 | Confirmar backup restaurável, versão destino, extensões e janela de upgrade. |
| CT-15/16 | Conta e dispositivo de teste autorizados para push e jornadas; sandbox de pagamentos. |
| CT-17/18 | Concluir regressão integrada após publicação e observar tráfego real. |

## Reversão

Reverter mudanças de frontend pode ser feito por commit/publicação, mas exige testar o worker e os chunks da versão restaurada. Não reverter os arquivos das migrações já aplicadas nem redeployar o push antigo. A revogação de acesso anônimo não exige rollback de dados; qualquer mudança nas permissões deve manter os guards e ser testada por papel. Nenhum downgrade de PostgreSQL é presumido.
