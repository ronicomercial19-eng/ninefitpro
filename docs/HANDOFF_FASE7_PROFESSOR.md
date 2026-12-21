# Handoff — Fase 7 · Painel do professor

Data: 2026-12-14
Revisão: 2026-12-21
Repositório: ronicomercial19-eng/ninefitpro
Branch: main

## O que estava inconsistente

- Em `/app/nexus`, a primeira pintura e a primeira falha de `api_connectors` / `master_registry` usavam listas vazias.
- O card "Conectores Pendentes" ficava verde com "0 aguardando configuração". Zero pendente, antes da leitura, parecia fila resolvida.
- "0/0 configurados" e "0 eventos recentes" apareciam no mesmo lugar em que uma leitura vazia confirmada também aparece.
- A lista dizia "Nenhum conector cadastrado" e "Nenhum evento registrado ainda" quando a consulta nem tinha voltado, ou quando tinha falhado.
- Um refresh que falhava não dizia que a última leitura continuava na tela. O ponto verde de pendência resolvida também acendia durante "carregando...".
- Em `/app/healthflix`, provedor indisponível caía em "0 conteúdos locais disponíveis" e em "Nenhum vídeo disponível no catálogo." Ausência confirmada e HealthFlix fora do ar eram a mesma frase.
- Uma atualização que falhava escondia o catálogo já confirmado e trocava a grade pelo erro.
- No SmartTreino, a primeira falha da janela de 7, 30 ou 365 dias e do histórico de cargas trocava a lista por um botão seco. Um refresh que falhava escondia rascunhos e o gráfico já lidos. O checkbox ainda podia dizer "0 rascunhos" antes da confirmação.
- No editor usado pelo SmartTreino, a falha da nova busca de exercícios escondia o acervo já confirmado. A primeira falha dizia só "Catálogo indisponível", no mesmo lugar em que uma busca vazia confirmada diz "Nenhum exercício encontrado."
- No SmartPeriodizer, a primeira falha de periodizações, plano anual, plano em uso, ciclos publicados ou modelos caía no mesmo lugar do vazio confirmado, ou só num botão seco. Um refresh que falhava escondia a lista e o plano já lidos. A consulta de modelos ignorava o erro e gravava lista vazia, então a aba dizia "Nenhum modelo cadastrado."

## O que foi feito

- A regra do Nexus está em `src/lib/nexusRead.ts` e a tela em `src/pages/admin/NexusPage.tsx`.
- Antes da primeira resposta: "Consultando…". O ponto dos três cards de leitura fica neutro, não verde.
- Primeira falha: "Leitura não confirmada" nos cards e nas listas. O aviso diz que isso não significa ausência de conectores. Há "Tentar novamente".
- Leitura confirmada sem linhas continua "Nenhum conector cadastrado" e "Nenhum evento registrado ainda". Zero conectores confirmado não pinta pendência como resolvida.
- Com conectores lidos, "0 aguardando configuração" só fica verde se existir carteira de conectores e nenhum estiver pendente.
- Refresh que falha, depois de uma leitura confirmada, mantém conectores e eventos. O aviso é "Não foi possível atualizar. A última leitura confirmada continua na tela."
- Predictive Engine continua "sem endpoint externo ainda". Não foi inventada API.
- Em 18/12/2026 a mesma regra entrou no HealthFlix do professor. A regra está em `src/lib/healthflixAdminRead.ts` e a tela em `src/pages/admin/HealthFlixAdminPage.tsx`.
- Antes da primeira resposta: "Lendo o catálogo HealthFlix…". Não aparece "0 conteúdos" nem "Nenhum vídeo".
- Primeira falha: "Leitura do catálogo não confirmada." O aviso diz que isso não significa que o catálogo está vazio.
- Catálogo confirmado vazio, com o provedor disponível, continua "Nenhum vídeo disponível no catálogo."
- Provedor indisponível, sem itens locais confirmados, não usa essa frase e não conta "0 conteúdos locais".
- Refresh que falha mantém a grade, os ocultos e a contagem já confirmados.
- Publicar, ocultar, atribuir e o conector administrativo continuam iguais. A biblioteca local não substitui o catálogo quando a HealthFlix falha. O serviço que consulta o proxy não foi alterado.
- Em 20/12/2026 a mesma separação entrou no SmartTreino do professor. A regra está em `src/lib/smartTreinoRead.ts`.
- Janela revisada (`ReviewedTrainingWindow`): antes da primeira resposta, "Carregando rascunhos…". Primeira falha: "Leitura dos rascunhos não confirmada", sem "Nenhum rascunho" e sem "0 rascunhos". Janela confirmada vazia continua "Nenhum rascunho nessa janela". Refresh que falha mantém a lista. Publicar continua bloqueado enquanto a atualização não volta.
- Histórico de cargas: primeira falha não diz que o aluno não tem séries. Refresh que falha mantém o gráfico e a lista de exercícios. Zero confirmado continua "Este aluno ainda não tem séries concluídas com carga registrada."
- Busca de exercício no editor: primeira falha diz que o catálogo indisponível não significa acervo vazio. Refresh que falha mantém os exercícios já lidos. "Nenhum exercício encontrado" só depois de uma busca confirmada vazia. Gravar, gerar rascunho e publicar a sessão não mudaram. O mesmo editor abre em outros módulos; só a leitura do acervo mudou.
- Em 21/12/2026 a mesma separação entrou no SmartPeriodizer. A regra está em `src/lib/periodizerRead.ts`.
- Plano em uso, plano anual, periodizações atribuídas e ciclos publicados: antes da primeira resposta, o texto continua de carga. Primeira falha diz que a leitura não foi confirmada e que isso não significa ausência. Vazio confirmado continua "Nenhum planejamento ativo", "Nenhum plano anual ativo", "Nenhuma periodização atribuída" e "Nenhum ciclo nativo publicado". Refresh que falha mantém a última leitura. Sincronizar, atribuir PDF/HTML e publicar o ciclo não mudaram. O botão de revisar o ciclo só aparece com um plano já lido.
- Modelos da atribuição: erro da consulta não grava lista vazia. "Nenhum modelo cadastrado." só depois de uma leitura confirmada vazia. Modelos já lidos permanecem se a consulta seguinte falha. A frase de ciclo vazio no planejamento do aluno não mudou; o que mudou é a falha não esconder um ciclo já mostrado.

## O que não foi mexido

- Hub, Train do aluno, Início, Perfil, RON e o catálogo do aluno (fases 1 a 6). A página `/9fit/healthflix` não foi reaberta. O player e a publicação de sessão do Train não mudaram. O Hub foi revisto em 21/12/2026 e o selo, o brief e o resumo semanal continuam fechados.
- Agenda, alunos, prescrição além da leitura do acervo, Comunidade, Postura Pro, FitCopilot, Skills, monetização e migrações. O editor de semana do ciclo (`ProfessorCycleBuilder`) não foi reaberto: publicar e aprovar o dia continuam como estavam.
- Proxies, Vault, RLS e os repositórios externos. `smartreino-proxy` continua igual. Eles continuam sendo a fonte de cada módulo.

## Como conferir

- Abrir `/app/nexus` sem resposta: sem "0/0", sem ponto verde em pendentes, sem "Nenhum conector cadastrado".
- Falha na primeira consulta: "Leitura não confirmada", não "0 aguardando configuração" em verde.
- Consulta vazia confirmada: "Nenhum conector cadastrado" e pendentes em atenção, não em verde.
- Com conectores já na tela, falhar a atualização não zera a lista.
- Teste do Nexus: `node --import tsx --test src/lib/__tests__/nexusRead.test.ts`.
- Abrir `/app/healthflix` sem resposta: "Lendo o catálogo HealthFlix…", sem "Nenhum vídeo" e sem "0 conteúdos locais".
- Falha na primeira consulta: "Leitura do catálogo não confirmada", não "Nenhum vídeo disponível no catálogo."
- Provedor disponível e lista vazia confirmada: "Nenhum vídeo disponível no catálogo."
- Com vídeos já na tela, falhar a atualização não esconde a grade.
- Teste: `node --import tsx --test src/lib/__tests__/healthflixAdminRead.test.ts`.
- No SmartTreino, janela sem resposta: "Carregando rascunhos…", sem "Nenhum rascunho" e sem "0 rascunhos".
- Falha na primeira consulta da janela ou das cargas: leitura não confirmada, não "nenhum" e não "ainda não tem séries".
- Com rascunhos ou cargas já na tela, falhar a atualização não esconde a lista nem o gráfico. Publicar a janela continua desligado até a atualização voltar.
- Busca de exercício, antes da resposta: "Buscando…". Primeira falha não diz "Nenhum exercício encontrado." Com resultados já lidos, a falha da atualização não esconde a lista.
- Teste: `node --import tsx --test src/lib/__tests__/smartTreinoRead.test.ts`.
- No SmartPeriodizer, antes da resposta: "Carregando planejamento…", "Carregando plano anual…", "Carregando periodizações…" e "Carregando ciclos…", sem "Nenhum".
- Falha na primeira consulta: "Leitura … não confirmada", não "Nenhum planejamento", não "Nenhum plano anual", não "Nenhuma periodização" e não "Nenhum ciclo".
- Consulta vazia confirmada continua com essas frases de ausência.
- Com plano, lista ou ciclo já na tela, falhar a atualização não esconde o que já foi lido. Sincronizar continua disponível depois da primeira carga.
- Na aba de modelos, antes da resposta: "Carregando modelos...". Primeira falha não diz "Nenhum modelo cadastrado." Com modelos já lidos, a falha da atualização não esconde a lista.
- Teste: `node --import tsx --test src/lib/__tests__/periodizerRead.test.ts`.

## O que a Fase 7 ainda não fecha

O painel do professor não está completo nesta entrega. Continuam abertos, sem reabrir o Nexus, o HealthFlix do professor, o SmartTreino, o SmartPeriodizer nem as fases 1 a 6:

- Operar os módulos restantes com a API do repositório correspondente (Comunidade, Postura Pro, Progress, FitCopilot), sem tratar provedor indisponível como catálogo vazio.
- Comunidade e Postura Pro seguem com a dependência externa de [auditoria-integracoes-professor-2026-11-01.md](auditoria-integracoes-professor-2026-11-01.md).
- Fase 8, o passo final aluno/professor, continua depois que o restante do painel estiver funcional.
