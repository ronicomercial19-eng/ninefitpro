# Handoff — Fase 7 · Painel do professor (primeiro passo)

Data: 2026-12-14
Repositório: ronicomercial19-eng/ninefitpro
Branch: main

## O que estava inconsistente

- Em `/app/nexus`, a primeira pintura e a primeira falha de `api_connectors` / `master_registry` usavam listas vazias.
- O card "Conectores Pendentes" ficava verde com "0 aguardando configuração". Zero pendente, antes da leitura, parecia fila resolvida.
- "0/0 configurados" e "0 eventos recentes" apareciam no mesmo lugar em que uma leitura vazia confirmada também aparece.
- A lista dizia "Nenhum conector cadastrado" e "Nenhum evento registrado ainda" quando a consulta nem tinha voltado, ou quando tinha falhado.
- Um refresh que falhava não dizia que a última leitura continuava na tela. O ponto verde de pendência resolvida também acendia durante "carregando...".

## O que foi feito

- A regra está em `src/lib/nexusRead.ts` e a tela em `src/pages/admin/NexusPage.tsx`.
- Antes da primeira resposta: "Consultando…". O ponto dos três cards de leitura fica neutro, não verde.
- Primeira falha: "Leitura não confirmada" nos cards e nas listas. O aviso diz que isso não significa ausência de conectores. Há "Tentar novamente".
- Leitura confirmada sem linhas continua "Nenhum conector cadastrado" e "Nenhum evento registrado ainda". Zero conectores confirmado não pinta pendência como resolvida.
- Com conectores lidos, "0 aguardando configuração" só fica verde se existir carteira de conectores e nenhum estiver pendente.
- Refresh que falha, depois de uma leitura confirmada, mantém conectores e eventos. O aviso é "Não foi possível atualizar. A última leitura confirmada continua na tela."
- Predictive Engine continua "sem endpoint externo ainda". Não foi inventada API.

## O que não foi mexido

- Hub, Train, Início, Perfil, RON e o catálogo do aluno (fases 1 a 6).
- Agenda, alunos, prescrição, HealthFlix, Comunidade, Postura Pro, SmartTreino, SmartPeriodizer, FitCopilot, Skills, monetização e migrações.
- Proxies, Vault, RLS e os repositórios externos. Eles continuam sendo a fonte de cada módulo; este passo só impede o Nexus de mentir o número antes da leitura.

## Como conferir

- Abrir `/app/nexus` sem resposta: sem "0/0", sem ponto verde em pendentes, sem "Nenhum conector cadastrado".
- Falha na primeira consulta: "Leitura não confirmada", não "0 aguardando configuração" em verde.
- Consulta vazia confirmada: "Nenhum conector cadastrado" e pendentes em atenção, não em verde.
- Com conectores já na tela, falhar a atualização não zera a lista.
- Teste: `node --import tsx --test src/lib/__tests__/nexusRead.test.ts`.

## O que a Fase 7 ainda não fecha

O painel do professor não está completo nesta entrega. Continuam abertos, sem reabrir o Nexus nem as fases 1 a 6:

- Operar cada módulo com a API do repositório correspondente (SmartTreino, SmartPeriodizer, HealthFlix, Comunidade, Postura Pro, Progress, FitCopilot), sem tratar provedor indisponível como catálogo vazio.
- Comunidade e Postura Pro seguem com a dependência externa de [auditoria-integracoes-professor-2026-11-01.md](auditoria-integracoes-professor-2026-11-01.md).
- Fase 8, o passo final aluno/professor, continua depois que o restante do painel estiver funcional.
