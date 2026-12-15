# Handoff — Fase 7 · Painel do professor

Data do primeiro passo: 2026-12-14
Data deste passo: 2026-12-15
Repositório: ronicomercial19-eng/ninefitpro
Branch: main

## Passo 1 — Nexus (14/12/2026)

### O que estava inconsistente

- Em `/app/nexus`, a primeira pintura e a primeira falha de `api_connectors` / `master_registry` usavam listas vazias.
- O card "Conectores Pendentes" ficava verde com "0 aguardando configuração". Zero pendente, antes da leitura, parecia fila resolvida.
- "0/0 configurados" e "0 eventos recentes" apareciam no mesmo lugar em que uma leitura vazia confirmada também aparece.
- A lista dizia "Nenhum conector cadastrado" e "Nenhum evento registrado ainda" quando a consulta nem tinha voltado, ou quando tinha falhado.
- Um refresh que falhava não dizia que a última leitura continuava na tela. O ponto verde de pendência resolvida também acendia durante "carregando...".

### O que foi feito

- A regra está em `src/lib/nexusRead.ts` e a tela em `src/pages/admin/NexusPage.tsx`.
- Antes da primeira resposta: "Consultando…". O ponto dos três cards de leitura fica neutro, não verde.
- Primeira falha: "Leitura não confirmada" nos cards e nas listas. O aviso diz que isso não significa ausência de conectores. Há "Tentar novamente".
- Leitura confirmada sem linhas continua "Nenhum conector cadastrado" e "Nenhum evento registrado ainda". Zero conectores confirmado não pinta pendência como resolvida.
- Com conectores lidos, "0 aguardando configuração" só fica verde se existir carteira de conectores e nenhum estiver pendente.
- Refresh que falha, depois de uma leitura confirmada, mantém conectores e eventos. O aviso é "Não foi possível atualizar. A última leitura confirmada continua na tela."
- Predictive Engine continua "sem endpoint externo ainda". Não foi inventada API.

## Passo 2 — HealthFlix do professor (15/12/2026)

### O que estava inconsistente

- Em `/app/healthflix`, a leitura do professor usava o mesmo carregador do aluno. Se a API HealthFlix falhava, a tela inteira caía em erro e as publicações locais sumiam.
- O texto de reserva dizia "Catálogo externo indisponível · 0 conteúdos locais disponíveis" e "Nenhum vídeo disponível no catálogo" no mesmo lugar em que uma falha da API também podia cair.
- Provedor indisponível parecia catálogo vazio. A Biblioteca local não substitui a HealthFlix para o aluno, mas o professor precisa continuar editando a publicação local sem essa mentira.
- Um refresh que falhava descartava a lista já confirmada.

### O que foi feito

- A regra está em `src/lib/professorHealthFlixRead.ts`. A leitura do painel está em `src/services/professorHealthFlixCatalog.ts`. A tela é `src/pages/admin/HealthFlixAdminPage.tsx`.
- O catálogo do aluno (`loadHealthFlixHomeCatalog`) não mudou: a API continua sendo a HealthFlix, e a Biblioteca não vira streaming quando a API falha.
- Antes da primeira resposta: "Consultando o catálogo HealthFlix…". Sem "0 conteúdos" e sem "Nenhum vídeo".
- Primeira falha da API e das publicações locais: "Leitura do catálogo não confirmada." O aviso diz que isso não significa ausência de vídeos.
- API fora e publicações locais confirmadas: o professor vê e edita só essas publicações. O texto diz que elas não substituem a HealthFlix para o aluno. Não diz "Nenhum vídeo disponível no catálogo".
- API e publicações locais confirmadas vazias: aí sim "Nenhum vídeo disponível no catálogo" e "0 conteúdos disponíveis".
- Se a API volta e as publicações locais não, a lista externa não é mostrada como catálogo final, porque ocultar e corrigir dependem dessa leitura.
- Refresh que falha, depois de uma leitura confirmada, mantém a última lista. O aviso é "Não foi possível atualizar. A última leitura confirmada continua na tela."

### O que não foi mexido neste passo

- Hub, Train, Início, Perfil, RON e o catálogo do aluno (fases 1 a 6).
- Nexus, agenda, alunos, prescrição, Comunidade, Postura Pro, SmartTreino, SmartPeriodizer, FitCopilot, Skills, monetização e migrações.
- Proxies, Vault, RLS e o repositório externo da HealthFlix. Nenhuma API nova foi inventada.

## Como conferir

- Abrir `/app/nexus` sem resposta: sem "0/0", sem ponto verde em pendentes, sem "Nenhum conector cadastrado".
- Falha na primeira consulta do Nexus: "Leitura não confirmada", não "0 aguardando configuração" em verde.
- Abrir `/app/healthflix` sem resposta: "Consultando o catálogo HealthFlix…", sem "Nenhum vídeo" e sem "0 conteúdos locais".
- API HealthFlix fora na primeira vez, com publicação local já gravada: a publicação aparece como local e o texto diz que ela não substitui a HealthFlix para o aluno.
- Com a lista já na tela, falhar a atualização não esvazia os vídeos.
- Testes: `node --import tsx --test src/lib/__tests__/nexusRead.test.ts src/lib/__tests__/professorHealthFlixRead.test.ts`.

## O que a Fase 7 ainda não fecha

O painel do professor não está completo nesta entrega. Continuam abertos, sem reabrir o Nexus, o HealthFlix do professor nem as fases 1 a 6:

- Operar os módulos restantes com a API do repositório correspondente (SmartTreino, SmartPeriodizer, Comunidade, Postura Pro, Progress, FitCopilot), sem tratar provedor indisponível como catálogo vazio.
- Comunidade e Postura Pro seguem com a dependência externa de [auditoria-integracoes-professor-2026-11-01.md](auditoria-integracoes-professor-2026-11-01.md).
- Fase 8, o passo final aluno/professor, continua depois que o restante do painel estiver funcional.
