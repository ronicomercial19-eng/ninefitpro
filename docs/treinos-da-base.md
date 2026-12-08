# Atribuição de treinos da base

Na ficha do aluno, abra **Atribuir Treino → Treinos da base**. A aba reúne todos os registros de `smart_treino_protocols`, `workout_models` e os templates aprovados de `ninefit_template_library`, com paginação das consultas, busca, categorias e quantidade por modelo.

Escolha uma janela de sete ou trinta dias, a data inicial e a fase do plano ativo. Cada unidade selecionada corresponde a uma sessão. As datas podem ser editadas para reservar dias de descanso; datas repetidas ou fora da janela são recusadas.

A adaptação usa o contrato anual de `ai-coach`, que carrega o modelo escolhido no servidor e usa o contexto autorizado do aluno: PDI, preferências, restrições e histórico disponível. Cada resposta deve confirmar a origem e a fase; prescrições inválidas são recusadas. Protocolos de tempo/distância exigem a unidade correspondente no bloco principal. O HTML dos templates é enviado como referência para adaptação, e sua versão é conferida por hash na publicação; o documento não é repetido no payload de cada sessão.

O lote é publicado em uma transação por `fn_professor_assign_base_workouts`, que usa o escritor canônico `fn_professor_publish_workout`. Os limites de 7/30, acesso do professor, datas, fase, versão do plano e versões dos modelos são conferidos no servidor. Treinos existentes são preservados. Conflitos desfazem o lote inteiro. Retentativas mantêm o mesmo payload e identificador de entrega. As sessões passam a aparecer no Train nas datas atribuídas.

## Técnicas da base

O arquivo fornecido `Treinos & Técnicas.html` originou cinco referências na tabela `smart_treino_techniques`, no mesmo banco do SmartTreino: Bi-Set/Super-Set, Drop-Set, Rest-Pause, Ponto Zero/Isometria e Cadência Lenta. O cadastro mantém o SHA-256 do arquivo, as descrições, parâmetros de origem e exemplos por exercício. O HTML não é executado nem tratado como instrução do sistema. Os três treinos do arquivo são exemplos da origem das técnicas, sem atribuição automática a alunos.

A seleção aparece na prescrição, na geração por fase e na atribuição da base. Sem seleção explícita, a IA considera o catálogo ativo como referências; selecionando técnicas, o professor as prioriza conforme contexto. As instruções e parâmetros aplicados/adaptados devem aparecer nas notas dos exercícios. As doses de origem não são obrigatórias; a fase, preferências, PDI, restrições e histórico continuam prevalecendo. A geração deve confirmar a origem das técnicas explicitamente selecionadas antes de seguir para atribuição.

A migration `20261208112011_smartreino_technique_library.sql` já foi aplicada no projeto `mfrydtrzjxscbkaiwfnw`, e as cinco referências foram verificadas por consulta. RLS permite apenas leitura autenticada das técnicas ativas e recusa sessões anônimas; clientes não têm permissão para editar o catálogo.

## Revisão diária do ciclo

Em **Ciclo atual**, o botão **Atribuir e revisar treinos do ciclo** abre a preparação semanal com a fase e uma janela de revisão. A janela mostra somente um dia por vez, com navegação anterior/próximo. O professor pode gerar pela fase, carregar um modelo ajustado da base ou editar a prescrição e as técnicas, depois marcar a revisão e clicar em **Salvar e aprovar este dia**. O editor desse fluxo salva rascunhos e não oferece publicação individual.

Descansos exigem confirmação explícita. Definir descanso remove somente o rascunho do professor para a data e confere sua versão; uma sessão já publicada impede essa confirmação. Cada aprovação corresponde ao conteúdo e à versão do rascunho. Alterações posteriores e inclusão/remoção de treino invalidam a aprovação do dia. Trocar a semana ou a fase exige nova revisão diária; alterar o nome ou a duração do ciclo exige nova confirmação final.

Após sete dias aprovados, a janela fecha e o resumo apresenta todos os treinos e descansos. A confirmação inferior e o botão **Autorizar e publicar ciclo no planejamento do aluno** liberam a entrega. Uma consulta atualizada verifica novamente os rascunhos antes da chamada canônica `fn_professor_publish_cycle`, que mantém seus controles de versão, idempotência e preservação de sessões existentes.

Os quatro testes de `src/lib/__tests__/cycleReview.test.ts` cobrem calendário, descanso explícito e invalidação por mudanças de versão/conteúdo. A interface foi exercitada com dados simulados em desktop e celular, verificando aprovação por dia sem publicação, retorno ao resumo, autorização final e bloqueio após alteração de um rascunho.

## Publicação

1. A migration `20261208114627_professor_base_workout_batch.sql` já foi aplicada em produção. O nome foi alinhado à versão registrada pelo servidor.
2. Em outros ambientes, aplicar também a migration de técnicas. Ela já está aplicada no banco de produção mencionado acima.
3. Publicar `ai-coach`, incluindo `_shared/baseWorkoutContract.ts` e `_shared/trainingTechniqueContract.ts`.
4. Publicar o frontend do PR. Os novos parâmetros de geração são opcionais para os clientes anteriores.

## Verificação

- Testes de contrato: `node --import tsx --test src/lib/__tests__/baseWorkoutContract.test.ts src/lib/__tests__/periodizationWorkout.test.ts`.
- Testes PostgreSQL: instalar `@electric-sql/pglite` em um diretório temporário e executar `node scripts/qa-base-workout-batch.mjs /caminho/para/@electric-sql/pglite/dist/index.js`. O teste usa a migration real e um escritor canônico simulado; verifica limites, atomicidade, idempotência, acesso, origem e versões.
- Interface verificada em 1366 × 900 e 390 × 844 com geração e publicação simuladas, incluindo seleção por categoria, limites, datas duplicadas e retentativa sem nova geração.
- A geração por IA e a entrega para um aluno real não foram executadas durante o desenvolvimento.
- Técnicas: `node --import tsx --test src/lib/__tests__/trainingTechniqueContract.test.ts`; banco/RLS: `node scripts/qa-technique-library.mjs /caminho/para/@electric-sql/pglite/dist/index.js`.
