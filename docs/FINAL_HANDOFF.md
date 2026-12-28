# Handoff final — NineFitPro

A main contém os blocos 1–6 executados.
Última correção de consistência: Comunidade e Postura Pro do professor não mentem mais o vazio, 28/12/2026. A Fase 1 está em [HANDOFF_FASE1_HUB.md](HANDOFF_FASE1_HUB.md). A Fase 2 permanece em [HANDOFF_FASE2_TRAIN.md](HANDOFF_FASE2_TRAIN.md). A Fase 3 está em [HANDOFF_FASE3_INICIO.md](HANDOFF_FASE3_INICIO.md). A Fase 4 está em [HANDOFF_FASE4_PERFIL.md](HANDOFF_FASE4_PERFIL.md). A Fase 5 está em [HANDOFF_FASE5_RON.md](HANDOFF_FASE5_RON.md). A Fase 6 está em [HANDOFF_FASE6_ECOSSISTEMA.md](HANDOFF_FASE6_ECOSSISTEMA.md). A Fase 7 está em [HANDOFF_FASE7_PROFESSOR.md](HANDOFF_FASE7_PROFESSOR.md): Nexus, HealthFlix, SmartTreino, SmartPeriodizer, Comunidade e Postura Pro do professor não mentem mais o zero. Progress e FitCopilot ainda não fecham.

## Publicação Lovable
1. Sincronizar a branch main.
2. Executar build.
3. Validar login e perfil Fernanda.
4. Validar /9fit/hub, /9fit/os, /9fit/dieta, /9fit/ron e cards do ecossistema.
5. Validar iframe interno e compartilhamentos.
6. No Hub e no Início, com a leitura do plano falhando, o selo não pode dizer "SEM CICLO ATIVO".
7. No Hub, antes do snapshot, o brief não pode dizer "Sem treino registrado" nem mostrar 0/5, e a barra de consistência não pode pintar preenchimento. Com snapshot vazio, esse texto e o 0/5 continuam válidos.
8. No Hub e no Perfil, "professor ainda não vinculou" só depois que a consulta confirma que não há ficha. Falha de leitura pede nova tentativa e não desenha cartão com nível 1 ou 0 XP.
9. No RON, falha ao ler o histórico não pode abrir a saudação de conversa vazia. Sem texto do coach, o balão não pode dizer "Entendido! Processando diretrizes."
10. No registro rápido do Hub, antes da primeira leitura, não pode aparecer "0 de 7 dias". Falha do plano alimentar não pode virar "Escolher refeição".
11. No card "Sua alimentação hoje", antes da leitura, não pode aparecer "sem meta prescrita". Se a leitura já tinha voltado e um refresh falha, kcal e plano não somem. O texto ao RON não pode dizer "nenhum" plano nem "0 refeições" enquanto o dia não foi confirmado.
12. No card do RON dentro do Hub, SYNC carregando ou em erro não pode dizer "Comece contando como você está hoje." nem abrir a calibração. Uma falha ao reler os resultados não pode apagar os cards da semana já mostrados.
13. No ritmo de 7 dias, uma semana já confirmada não pode virar "Curva indisponível" só porque o refresh falhou.
14. No Hub, ciclo ou biblioteca já confirmados não podem sumir só porque o refresh falhou. Sem leitura anterior, falha do plano continua "CICLO NÃO CONFIRMADO" e não "SEM CICLO ATIVO".
15. Em `/9fit/modules`, falha ao ler o catálogo não pode dizer "Catálogo em modo de reserva", "temporariamente indisponível" nem "0 destinos configurados". Uma atualização que falha não apaga o catálogo já confirmado.

16. No console do Hub, sessões da semana, peso, sequência e engajamento seguem o snapshot. SYNC já lido não pode fazer a semana dizer "Semana não confirmada" nem o peso dizer "Não confirmado" enquanto o snapshot ainda está em leitura. Snapshot já confirmado, inclusive zero, não some se a atualização falha.
17. No radar "Cobertura dos registros", antes do snapshot, o texto não pode pedir para registrar treino, alimentação, sono, mobilidade e hidratação. Falha sem leitura anterior diz "Cobertura da semana não confirmada". Com snapshot, o gráfico permanece. Eixo sem valor não vira 0.
18. No resumo semanal do Hub, falha ao contar treinos, recordes ou scores não pode abrir um card como se a semana estivesse vazia ou incompleta com zero. Também não pode gravar `9fit_weekly_recap_shown` nessa falha. Score nulo não entra na média como 0.
19. Em `/app/healthflix`, antes da leitura e na primeira falha, não pode aparecer "Nenhum vídeo disponível no catálogo." nem "0 conteúdos locais". Provedor indisponível não confirma catálogo vazio. Com vídeos já lidos, uma atualização que falha não esconde a grade.
20. No SmartTreino, antes da leitura e na primeira falha, a janela não pode dizer "Nenhum rascunho" nem "0 rascunhos", e as cargas não podem dizer que o aluno ainda não tem séries. Com lista já lida, uma atualização que falha não esconde rascunhos nem o gráfico. "Nenhum exercício encontrado" só depois de uma busca confirmada vazia.
21. No SmartPeriodizer, antes da leitura e na primeira falha, não pode aparecer "Nenhum planejamento ativo", "Nenhum plano anual ativo", "Nenhuma periodização atribuída", "Nenhum ciclo nativo publicado" nem "Nenhum modelo cadastrado." Com leitura já confirmada, uma atualização que falha não esconde o plano, a lista nem os modelos.

22. No Hub, no Início, em Compartilhar e no Ajuste, voltar para a tela não pode apagar o snapshot já confirmado nem mostrar zero no lugar dele. Sem cache, a primeira leitura continua loading. Trocar de atleta não pode mostrar o snapshot de outra pessoa.
23. No Hub, o bloco de módulos aparece uma vez. Ranking, Coleções e Pós-treino seguem fora do painel. "Abrir módulos" não pode montar duas grades.
24. Em `/app/community`, antes da leitura e na primeira falha, o feed não pode dizer "Nenhuma publicação disponível." Integração não configurada continua pedindo um administrador. Com publicações já lidas, uma atualização que falha não esconde o feed.
25. Em `/app/postura-pro`, sem aluno e antes da leitura, o histórico não pode dizer "Nenhuma avaliação ainda." A primeira falha diz "Leitura do histórico não confirmada". Com avaliações já lidas, uma atualização que falha não esconde o histórico do mesmo aluno nem mostra o de outro.

## O que entrou em 28/12/2026 no painel do professor
- `communityFeedAfterRead` separa a primeira falha de uma atualização que falha no feed da Comunidade.
- `posturaHistoryView` separa aluno ausente, primeira falha e histórico já confirmado no Postura Pro. A consulta deixa de apagar a lista antes da resposta.
- Abrir a gestão externa, o proxy, o upload das 4 fotos e a análise postural não mudaram.

## O que entrou em 25/12/2026 no Hub
- A segunda cópia de "Módulos" saiu de `src/pages/9fit/Hub.tsx`. Os ids `ecosystem-grid` e `hub-modules-panel` ficaram únicos. As entradas de 1 toque e o painel recolhido continuam.

## O que entrou em 23/12/2026 no Hub
- `resolveHubScoreStatus` e a query `hub-snapshot` separam a primeira leitura de um retorno com cache.
- Início, Hub, Compartilhar e Ajuste compartilham a mesma leitura. Um refresh que falha mantém o snapshot. Zero confirmado continua zero.

## O que entrou em 21/12/2026 no painel do professor
- `confirmedRead` e `modelCatalogAfterRead` separam a primeira falha de uma atualização que falha no SmartPeriodizer.
- Plano em uso, plano anual, periodizações, ciclos e modelos mantêm a última leitura. Sincronizar e atribuir PDF ou HTML continuam iguais. Publicar o ciclo não foi reaberto.

## O que entrou em 20/12/2026 no painel do professor
- `confirmedRead` separa a primeira falha de uma atualização que falha no SmartTreino.
- A janela revisada, o histórico de cargas e a busca de exercício do editor mantêm a última leitura. Publicar a janela continua bloqueado até a atualização voltar.

## O que entrou em 18/12/2026 no painel do professor
- `healthflixAdminAfterRead` separa a primeira falha de uma atualização que falha.
- "Nenhum vídeo disponível no catálogo." só aparece com o provedor disponível e a lista confirmada vazia.
- A grade já confirmada permanece quando a consulta seguinte falha. Publicar, ocultar e atribuir não mudaram.

## O que entrou em 11/12/2026 no Hub
- `weeklyRecapFromReads` separa falha, semana vazia confirmada e card pronto.
- O convite de compartilhar só abre com as três leituras confirmadas e alguma atividade real. Uma exceção não marca a semana.

## O que entrou em 03/12/2026 no Hub
- `radarCoverage` separa a cobertura ainda não lida do gráfico já confirmado.
- Sem snapshot, o diálogo não usa o texto de semana vazia. Com snapshot, eixo faltante continua em — dentro do radar.

## O que entrou em 01/12/2026 no Hub
- `consoleWeekLine` separa a semana do snapshot do status do SYNC.
- O console e os fatos de peso, sequência e engajamento usam `useAthleteScores`. O anel, o card do RON e o check-in continuam em `useSyncScore`.

## O que entrou em 27/11/2026 nos módulos
- `catalogAfterRead` separa a primeira falha de uma atualização que falha.
- A primeira falha mantém os módulos conhecidos abríveis e diz "Leitura do módulo não confirmada".
- Status, lista e iframe já confirmados permanecem quando a consulta seguinte falha no mesmo escopo.

## O que entrou em 25/11/2026 no Hub
- `planAfterRead` e `libraryAfterRead` separam a primeira falha de uma atualização que falha.
- O selo, o nome do plano e a contagem da biblioteca permanecem quando a consulta seguinte falha para o mesmo atleta.
- O aviso de atualização não diz que os dados deixaram de existir. A linha "Carregando seus dados…" não cobre uma leitura que já voltou.

## O que entrou em 18/11/2026 no Hub
- `weekSessionSuffix` e a barra do `FitOSConsoleDock` só desenham N/5 com a semana confirmada.
- Cobertura de 7 dias do registro rápido distingue lendo, não confirmado e zero real.
- Falha de `vw_fitpro_diet_context` não apaga um plano já lido e trava o atalho de nutrição com "Plano não confirmado".

## O que entrou em 20/11/2026 no Hub
- `nutritionRead` distingue lendo, não confirmado, pronto e leitura anterior com refresh falho.
- O card compacto e o resumo de alimentação usam essa regra. Uma falha de `useNutritionToday` não apaga o dia já lido e uma exceção não deixa o loading preso.

## O que entrou em 24/11/2026 no Hub
- `ronTodayCopy` separa leitura em curso e falha do convite de calibração. Offline, leitura desatualizada e dia ainda sem SYNC continuam iguais.
- `useRonResultCards` deixa os slides confirmados no lugar quando a consulta seguinte falha.
- `coverageReadState` mantém o ritmo de 7 dias já lido durante um refresh que falha.

## Pendências conhecidas
- Fase 7 segue aberta depois do Nexus (14/12/2026), do HealthFlix do professor (18/12/2026), do SmartTreino (20/12/2026), do SmartPeriodizer (21/12/2026), da Comunidade e do Postura Pro (28/12/2026). Progress e FitCopilot ainda não podem tratar provedor indisponível como lista vazia. A Fase 8 desta rodada também continua aberta.
- O redesign Nine Core do painel do professor (05/11/2026) não foi reaberto aqui.
- 5 módulos em atenção/configuração.
- 5 tabelas RLS sem política.
- QA visual depende do preview do Lovable.
- SmartTreino, SmartPeriodizer, Progress, Postura Pro e HealthFlix devem manter seus frontends próprios.
- Comunidade e Postura Pro seguem com dependência externa documentada em [auditoria-integracoes-professor-2026-11-01.md](auditoria-integracoes-professor-2026-11-01.md).
