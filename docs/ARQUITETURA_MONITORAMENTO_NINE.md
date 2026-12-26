# Arquitetura de implementação — Monitoramento NINE

## Objetivo e escopo

Integrar as capacidades úteis do Fit360 ao ecossistema existente. O aluno usa Monitoramento dentro do FitPro. O profissional usa a visão autorizada no Nine Core ou no FitCopilot comercializado de forma independente. Cada interface utiliza os mesmos contratos de domínio, respeitando seu público e suas permissões.

Base de análise em 17/12/2026. Repositório principal `ronicomercial19-eng/ninefitpro`, commit `6a24508`, igual ao projeto Lovable consultado. Referência funcional `fit360-copilot-health-13`, commit `2c6adb4`. O repositório com hífen é uma base anterior e fica fora desta implementação. A disponibilidade em produção precisa ser verificada em ambiente autorizado.

## Decisões de arquitetura

- Manter o app e a identidade visual atuais. Criar uma central nativa de Monitoramento em `/9fit/recovery`, com entrada no Hub, e preservar os destinos existentes de treino, dieta, progresso e acompanhamento.
- Reutilizar o RON para o aluno e o FitCopilot para o profissional. Reaproveitar a experiência e os resultados estruturados do HealthCopilot como referência funcional. Evitar copiar seus cálculos e armazenamento local para o domínio do FitPro.
- Nine Core concentra gestão e acompanhamento da carteira. FitCopilot independente compartilha a camada de análise profissional e oferece somente as funções licenciadas. Seu acesso independente e sua cobrança são propostas a validar no backend.
- SmartTreino continua responsável pela prescrição e periodização conforme contrato confirmado na integração. FitPro registra a execução. Alterações exigem revisão conforme vínculo e regras vigentes.
- 9ZAP atende à comunicação humana pelo contrato existente. RON mantém sua conversa de IA. HealthFlix fornece conteúdo autorizado por atribuição e consumo. Nine Living mantém seus serviços próprios. Não compartilhar dados entre esses produtos sem finalidade e autorização.
- Uma camada de leitura por domínio, contratos versionados e eventos de atualização conectam as interfaces. Não criar um segundo banco de registros de saúde.

## Mapa da experiência

### FitPro / Hub / Monitoramento

| Área | Conteúdo e ações | Reutilização |
|---|---|---|
| Visão geral | Estado do dia, Sync, check-in, cobertura dos registros, próxima ação | Hub, HeroSyncSection, useAthleteScores, useDailyContext |
| Copilot | Insight explicado, prioridades, tendências disponíveis, dicas e links de ação | RON, RonConciergeSheet, ronChat, regras contextuais |
| Dispositivos | Conectar sensor compatível, leitura ao vivo, desconectar, estado e origem | WearableConnectBox, hoje usado em WorkoutExecution |
| Recuperação | Sono, energia, humor, dor e revisão quando necessária | Check-in, useReadiness, ReadinessCard e ajuste de treino |
| Sessão | Prescrição vigente, séries, carga, RPE, descanso, modo foco e feedback | WorkoutExecution, FocusMode, WorkoutRonAssistance e pós-treino |
| Nutrição | Refeições, scanner, hidratação e histórico | NutritionLogForm, FoodScannerModal, Dieta, registros existentes |
| Evolução | Tendências por período, avaliações, medidas e recordes | Progresso, gráficos, avaliações e histórico de execuções |
| Acompanhamento | Orientação do profissional, solicitação e resposta | CareWorkspace, mensagens autorizadas e fluxo de revisão |

Abrir com resumo e navegação acessível por teclado e celular. Cada indicador mostra unidade, período, fonte, data e estado. Mostrar ausência, erro, leitura antiga e offline de forma distinta. Um valor zero confirmado permanece zero. Declarações do aluno, medidas de dispositivo e sugestões de IA têm identificação própria.

### Nine Core / Mesa de trabalho

Mostrar carteira autorizada e fila de revisões relevantes. A ficha abre o aluno selecionado com sinais, prescrição, execução, histórico e devolutivas. O professor revisa o contexto, aceita ou modifica a proposta e acompanha a execução posterior. Reutilizar CoreWorkdayView, CoachReadinessInbox, CoachStudentPanel e useCoachStudentContext. Evitar alertar a cada registro rotineiro.

### FitCopilot independente

Entrada própria para profissional autenticado, seleção de aluno vinculado, análise contextual, fontes, limitações, proposta e histórico de revisão. Reutilizar FitCopilotPage, ProfessorConversation, ProfessorPrescription e o serviço professorAI. Acesso independente requer onboarding, vínculo, permissões e entitlement no servidor. A inclusão no Nine Core concede o mesmo módulo conforme o plano. Não habilitar carteira inteira, prescrição ou dados de terceiros apenas por ter créditos de IA.

## Dados e contratos existentes

| Domínio | Leitura ou fluxo existente | Regra de integração |
|---|---|---|
| Identidade | auth.uid, athletes, athlete_auth_link | Resolver no servidor. Confirmar vínculo do profissional e organização em toda leitura ou escrita. Não usar e-mail como autorização. |
| Estado do aluno | fn_get_hub_snapshot, fn_get_daily_context, useAthleteScores, useDailyContext | Preservar contrato e fonte de Sync. Não inferir um novo score a partir de valores ausentes. |
| Profissional | fn_coach_student_context, fn_coach_readiness_alerts, useCoachStudentContext | Retornar somente alunos autorizados; validar versão e id do aluno. |
| Prontidão | fn_get_daily_readiness, fn_refresh_daily_readiness, useReadiness | Distinguir sinais declarados, decisão calculada e ajuste aplicado. Revisão humana em sinais de atenção. |
| Prescrição | vw_athlete_periodizacao_ativa, daily_workouts, workout_exercises | Prescrição publicada e sessão executável mantêm identidade e versão. |
| Execução | workout_executions, workout_exercise_sets | Conclusão válida, duração e carga efetivamente registradas alimentam histórico. |
| Nutrição e água | nutrition_logs, hydration_logs | Reutilizar gravação e consultas existentes; não duplicar entradas. |
| Sinais vitais | bio_hrv_logs, bio_heart_rate_logs e contrato do Hub | Preservar unidade, fonte e data; dados medidos dependem de origem verificável. |
| Comunicação | RON, zap-proxy e core-os-dispatch | Sessões e mensagens humanas separadas da IA. Validar assinatura, idempotência e fila. |

As fontes acima foram identificadas no código e migrações versionadas. A presença e as permissões no ambiente de destino precisam ser confirmadas antes de liberar a integração. Revisar também os contratos reais de HealthFlix e SmartTreino antes de conectar seus endpoints.

## Camada de apresentação e serviços

1. Extrair um modelo de leitura tipado para o Monitoramento com métricas, status, origem, data, unidade, período e referências aos registros. Usar adaptadores dos hooks existentes. Agregações e geometria de gráficos ficam em funções puras com testes.
2. Criar componentes de resumo, sinais, tendência, ações e dispositivos. Reutilizar cabeçalhos, navegação e tokens visuais do FitPro. Carregar painéis secundários sob demanda.
3. Usar os serviços de domínio para salvar. Após confirmação, disparar os eventos existentes, como `9fit:workout-updated`, `9fit:nutrition-updated`, `9fit:water-updated` e `9fit:sync_updated`. Invalidar consultas por usuário e aluno. Não tratar evento de interface como prova de persistência.
4. Usar as consultas autorizadas de histórico para 7, 30 e 90 dias quando houver suporte. Exibir lacunas e amostras. Adicionar contrato versionado para períodos ainda não cobertos, após revisar fontes e RLS.
5. Compartilhar componentes de análise com o profissional por meio de um adaptador de contexto autorizado. O contexto do professor deve vir do servidor, nunca do payload arbitrário do navegador.

## Copilot e decisões

O RON recebe contexto do aluno autenticado pelo serviço existente. O FitCopilot recebe contexto do aluno selecionado após autorização. Reutilizar `ai-coach`, `requestRonChat`, `professorAI` e regras de `contextualAdjustment` onde adequados. Validar o contrato de resposta antes de exibir ações.

Contrato proposto para respostas de análise, sujeito a revisão do serviço existente

- Identificador da análise, versão, instante e referências aos registros utilizados.
- Insight principal e limitações dos dados.
- Recomendações com categoria, prioridade, justificativa e destino permitido.
- Tendências apenas quando há séries comparáveis, com período e amostras.
- Ação sugerida separada da execução confirmada e do autor da decisão.

Nenhuma sugestão altera automaticamente prescrição, diagnóstico ou tratamento. Dor e sinais de alerta encaminham para revisão adequada. Alterações aceitas preservam a versão original, autoria, data e associação à sessão. A chamada de IA deve respeitar créditos, finalidade, limites de contexto e política de retenção. Nunca enviar dados de saúde desnecessários.

## Dispositivos

A conexão Bluetooth de frequência cardíaca já aparece no treino. O componente usa Web Bluetooth quando disponível e recebe leituras do serviço de frequência cardíaca. Ele expõe callbacks de sessão, mas a montagem observada no treino não fornece esses callbacks. Persistência e recuperação da sessão precisam ser implementadas e testadas.

- Extrair a lógica de conexão para um serviço reutilizável, com ciclo de vida e encerramento explícitos. Evitar duas conexões simultâneas ao navegar entre Monitoramento e treino.
- Exibir compatibilidade, consentimento, nome do dispositivo quando disponível, conexão, desconexão e erro. Não transformar ausência em bpm zero.
- Registrar uma sessão somente após confirmação, com identificador idempotente, timestamps, origem e relação com a execução quando confirmada. Não inventar zonas individuais.
- Apple Health e Health Connect exigem adaptadores nativos, permissões específicas e testes reais em iOS/Android. Avaliar suporte, revogação e sincronização incremental. A interface web informa indisponibilidade quando não suportada.
- Deduplicar por identificador de origem e dispositivo. Definir política de conflito, fuso, unidade e exclusão. Dados nativos só entram no acompanhamento após consentimento e validação do contrato.

## Segurança e comercial

- Papéis de aluno, profissional e administrador devem ter escopos verificados no servidor. RLS e funções autorizadas protegem cada registro. Testar isolamento entre organizações e vínculos encerrados.
- Definir consentimento granular para dados de saúde e compartilhamento com profissionais. Acesso por finalidade e período. Registrar revogação e auditoria de decisões sem expor conteúdo sensível em logs.
- Proposta de direitos comerciais separa produto, organização, usuário, vigência e capacidades. Verificar as estruturas de assinatura e créditos existentes antes de criar qualquer tabela. Conferir direitos no servidor em cada operação; a interface reflete a decisão.
- FitCopilot independente precisa permitir vincular alunos com autorização própria. O acesso ao Nine Core e a funcionalidades adicionais depende de direitos específicos. Cancelamento e expiração não apagam registros de acompanhamento. Validar condições comerciais com o responsável.
- Pagamentos e provisionamento são confirmados pelo backend. Eventos repetidos não concedem créditos duas vezes. Não incluir valores ou promessas comerciais sem validação.

## Etapas de implementação

1. **Contratos e inventário** — confirmar schema, permissões e rotas no ambiente de teste. Registrar fontes oficiais, diferenças e lacunas. Cobrir identidade e estados ausentes com testes.
2. **Central do aluno** — substituir o embed em Recovery, acrescentar entrada no Hub e montar as áreas nativas. Integrar ações reais e leitura de histórico. Validar navegação e acessibilidade.
3. **Copilot** — conectar RON ao contexto permitido e montar cartões com referências. Reutilizar ações validadas. Implementar análise profissional equivalente no FitCopilot e Nine Core.
4. **Dispositivos** — reutilizar Bluetooth, adicionar ciclo de vida e persistência validada. Implementar conectores nativos após validar dependências e consentimento.
5. **Acompanhamento profissional** — integrar fila, ficha, revisão, devolutiva e confirmação ao aluno. Preservar a relação entre prescrição e execução.
6. **Oferta independente** — validar onboarding, vínculo, direitos, cobrança e expiração do FitCopilot. Separar permissões de produto e créditos de IA.
7. **Aceite e liberação** — executar testes integrados em ambiente de teste com contas sintéticas. Revisar migrações necessárias, observabilidade e plano de reversão. Liberar gradualmente após aprovação.

## Critérios de aceite

- Aluno vê o mesmo registro e a mesma data no Hub, Monitoramento e histórico. Alterações confirmadas atualizam as leituras.
- Não há acesso cruzado entre alunos ou organizações, inclusive por chamadas diretas às funções. Vínculo revogado perde acesso.
- Falha de rede, resposta incompleta, ausência de sensor e valor zero têm estados verificáveis. Não há dados fictícios.
- Um alerta gera revisão profissional rastreável. Uma sugestão de IA não altera a sessão sem o fluxo autorizado.
- Reconexão e repetição de eventos não duplicam medições, créditos ou execuções.
- Bluetooth é validado em navegador compatível e em dispositivo real. Conectores nativos exigem testes de permissão negada e revogada.
- Testar direitos do FitCopilot independente, incluído no Nine Core, expirado e sem vínculo.
- Executar typecheck, testes e build no repositório correto. Verificar regressões de autenticação, treino, dieta, RON, histórico e painel profissional.

## Limites desta entrega

Este documento define a arquitetura e o plano. A implementação completa, a integração nativa de dispositivos e a venda independente do FitCopilot ainda exigem desenvolvimento e validação. Nenhuma alteração em produção ou nos dados pessoais faz parte desta entrega.
