# Auditoria Nine Core / Nine Pro — correções de 25/dez/2026

Esta entrega responde à auditoria do usuário, inclusive o reteste de 5,5/10. Não substitui o censo logado nem atribui nova nota ao produto. Nenhum resíduo Teste foi apagado; nenhuma compra, mensagem ou conclusão real foi executada nesta validação.

## Correções implementadas

- **Prescrever / IA / phaseIndex:** a seleção inicial e o plano anual indefinidos comparavam como iguais e o efeito acessava `initialAnnualSelection.phaseIndex`. Agora ambos precisam existir antes da leitura. Regressão executa o componente real sem seleção inicial e com fases malformadas.
- **Guarda Core:** PrivateRoute exige papel profissional em `/app` e descendentes, preservando restrições explícitas de administrador. Offline exige identidade autenticada. Validação isolada nega aluno nas 32 rotas Core e aceita professor numa rota comum; isso não substitui teste de cada operação no backend.
- **Agenda → conclusão:** concluir compromisso abre confirmação das sessões prescritas do aluno naquela data. Só a ação explícita no RPC canônico registra execução; agenda sozinha não cria séries/duração/conclusão. Invalida Visão geral após confirmação. Datas futuras não podem ser concluídas.
- **Medidas:** adicionada exclusão com confirmação, filtro por aluno + registro e confirmação do servidor antes de retirar da tela. Data padrão usa dia de São Paulo, não UTC; gráfico preserva dia de registros YYYY-MM-DD.
- **Ajustes:** aceitar abre prévia, sem aplicar automaticamente; aplicar continua exigindo revisão/revisão de concorrência no servidor. Atualiza Visão geral e contexto. Texto distingue sugestões históricas de alunos/relatos do dia.
- **Menu:** cinco entradas de uso diário, ferramentas adicionais recolhidas em Mais ferramentas; camada desktop acima do conteúdo e abaixo dos modais. Breadcrumb SmartTreino corrigido; Copiloto identificado como RON · análise do treino.
- **Relatórios:** leitura com limite de espera, erro recuperável e resposta validada. Funil não apresenta razões acima de 100% como conversão; contagens independentes continuam visíveis e pagamentos sem atribuição não viram conversão.
- **Assinaturas:** alunos leem contratos canônicos de cobrança, com falha de consulta explícita. Contratos não são cadastros; monitor identifica que seu denominador inclui profissionais e administradores. Assinatura Core explicita acesso administrativo, que não comprova pagamento.
- **Dieta:** carregamento da identidade não vira pedido falso de conexão. Plano atribuído fica separado do consumo registrado; dia sem refeições não é mostrado como prescrição de zero kcal. Resultado anterior não é reaproveitado entre identidades/datas.
- **Foods:** janela externa renderiza no body, botão Fechar recebe foco, Escape fecha e foco retorna; não fica presa por ancestral transformado.
- **RON:** peso atual vem exclusivamente do snapshot canônico; peso declarado antigo é retirado do contexto diário. Ausência do peso atual não recupera peso antigo. Edge ai-coach v114 publicada e rejeita requisição não autenticada com 401; resposta real paga ainda precisa de reteste.
- **Store:** vitrine oficial com dados comerciais não definidos fica em revisão, mantendo links dos planos canônicos do app. Não inventamos razão social/CNPJ/endereço.
- **Deploy:** release.json passa a informar SHA completo quando disponível no build, além de horário, permitindo verificar correspondência com main.
- **SYNC:** modelo original preservado; cores equivalentes movidas para tokens sem alterar sua aparência.

## Evidência de dados (consultas somente leitura)

No recorte da conta auditada e dia de São Paulo 25/dez: RPC da carteira e Visão geral retornam **42 alunos**, e o painel retorna **340 prescrições / 0 conclusões válidas** nos últimos 30 dias. Não se converteu prescrição em execução. O resultado 33 nomes não foi reproduzido nessa consulta; homônimos não devem ser mesclados automaticamente.

A conta auditada tem papel **admin**. Acesso sem contrato Core vigente nessa conta não prova que um professor comum sem acesso deveria passar. Não foi introduzido bloqueio comercial indiscriminado sem distinguir administrador/acesso legado.

O cadastro de dieta auditado guarda referência de conteúdo (`source`, `content_size`), sem macros estruturados. Não há base para inventar meta calórica a partir desse JSON.

DELETE existe para authenticated nas três tabelas de exclusão. Policies consultadas restringem escopo; a policy de identidade é RESTRICTIVE. O gatilho de exclusão da agenda retorna OLD corretamente. Isso não reproduz nem resolve por si só a falha relatada ao excluir agenda/modelo.

## Validação e limites

- 441 testes automatizados passaram, inclusive autorização, fonte de peso e funil.
- Regressão Playwright usa componentes reais e backend simulado, sem tocar na sessão do usuário nem nos dados reais. Cobre guarda, prescrição, carregamento da nutrição, Fechar/Escape, vitrine e limite de espera do relatório; exclusão de medidas verifica confirmação e escopo. Aceitar → prévia → aplicar verifica que aceitar não aplica e que a aplicação envia a revisão esperada.
- Checagem TypeScript, build de produção e orçamento de entrega passaram.
- Consultas de segurança não autorizam declarar ambiente sem alertas: permanecem avisos de privilégios de funções, configuração Auth/OTP/senhas, extensões/versão do banco. Não foram removidos controles para fazer o fluxo passar.

## Pendências explícitas / reteste necessário

1. **Agenda e modelos: exclusão real** ainda sem causa reproduzida; preservar resíduos Teste até exclusão autorizada pelo usuário na UI. Medidas recebeu ação que faltava; precisa de reteste logado após deploy.
2. **IA completa:** componente monta sem phaseIndex; gerar → revisar → publicar precisa de execução logada com provedor, não apenas montagem simulada.
3. **Conclusão presencial e ajustes:** executar confirmar → painel / aceitar → prévia → aplicar → aluno com sessões reais e comprovar proveniência. Não foi fabricada conclusão para elevar indicador.
4. **Carteira:** divergência 42/33 e paginação 40/42 relatadas precisam de reprodução no filtro/conta exatos; nenhuma mescla automática por nome foi feita.
5. **Comunidade:** erro de configuração fica explícito e leitura deixa de esperar indefinidamente; credenciais/configuração do provedor ainda não disponíveis. Não está declarada funcionando.
6. **Foods e Academy:** SSO depende do contrato/autenticação do provedor; fechar foi corrigido, SSO não foi implementado por exposição de JWT em URL.
7. **Assinatura Core:** validar professor não administrador sem acesso vigente e política comercial de acessos legados antes de afirmar bloqueio total.
8. **Store/legal:** razão social, CNPJ, endereço e termos válidos ainda precisam ser definidos. Vitrine fica em revisão.
9. **Push/offline:** notificação com app fechado, retomada offline, sincronização e cache do PWA precisam de prova no aparelho real.
10. **Mobile:** testes isolados em viewport 390px não equivalem ao censo completo em aparelho. Retestar menu, agenda e publicação no celular após a nova release.
11. **Pagamento/webhook:** compra real, liberação e revogação não executadas nesta entrega.

A entrega não declara todas as 105 telas nem os 76 itens aprovados e não altera a nota fornecida pelo usuário sem novo censo.
