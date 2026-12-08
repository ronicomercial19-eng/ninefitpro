# Atribuição de treinos da base

Na ficha do aluno, abra **Atribuir Treino → Treinos da base**. A aba reúne todos os registros de `smart_treino_protocols`, `workout_models` e os templates aprovados de `ninefit_template_library`, com paginação das consultas, busca, categorias e quantidade por modelo.

Escolha uma janela de sete ou trinta dias, a data inicial e a fase do plano ativo. Cada unidade selecionada corresponde a uma sessão. As datas podem ser editadas para reservar dias de descanso; datas repetidas ou fora da janela são recusadas.

A adaptação usa o contrato anual de `ai-coach`, que carrega o modelo escolhido no servidor e usa o contexto autorizado do aluno: PDI, preferências, restrições e histórico disponível. Cada resposta deve confirmar a origem e a fase; prescrições inválidas são recusadas. Protocolos de tempo/distância exigem a unidade correspondente no bloco principal. O HTML dos templates é enviado como referência para adaptação, e sua versão é conferida por hash na publicação; o documento não é repetido no payload de cada sessão.

O lote é publicado em uma transação por `fn_professor_assign_base_workouts`, que usa o escritor canônico `fn_professor_publish_workout`. Os limites de 7/30, acesso do professor, datas, fase, versão do plano e versões dos modelos são conferidos no servidor. Treinos existentes são preservados. Conflitos desfazem o lote inteiro. Retentativas mantêm o mesmo payload e identificador de entrega. As sessões passam a aparecer no Train nas datas atribuídas.

## Publicação

1. Aplicar a migration `20261208105535_professor_base_workout_batch.sql`.
2. Publicar `ai-coach`, incluindo `_shared/baseWorkoutContract.ts`.
3. Publicar o frontend do PR. Os clientes anteriores continuam funcionando, pois o novo parâmetro de geração é opcional.

## Verificação

- Testes de contrato: `node --import tsx --test src/lib/__tests__/baseWorkoutContract.test.ts src/lib/__tests__/periodizationWorkout.test.ts`.
- Testes PostgreSQL: instalar `@electric-sql/pglite` em um diretório temporário e executar `node scripts/qa-base-workout-batch.mjs /caminho/para/@electric-sql/pglite/dist/index.js`. O teste usa a migration real e um escritor canônico simulado; verifica limites, atomicidade, idempotência, acesso, origem e versões.
- Interface verificada em 1366 × 900 e 390 × 844 com geração e publicação simuladas, incluindo seleção por categoria, limites, datas duplicadas e retentativa sem nova geração.
- A geração por IA e a entrega para um aluno real não foram executadas durante o desenvolvimento.
