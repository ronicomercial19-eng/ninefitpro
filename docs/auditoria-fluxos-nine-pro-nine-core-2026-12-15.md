# Auditoria dos fluxos Nine Pro e Nine Core — 15/12/2026

Inventário do código e correção das interrupções confirmadas nos fluxos existentes. A base inicial foi `85e0e7d` (main). O inventário reproduzível está em `scripts/audit-flow-actions.mjs`, que gera `output/existing-flows-audit.json`.

Na revisão final foram analisados 490 arquivos de código, 118 rotas declaradas e 923 elementos JSX `button`/`Button` alcançáveis a partir do app. São ocorrências no código, não 923 testes manuais. O rastreamento considera imports, páginas lazy, botões de formulário e controles de diálogos. Depois da revisão manual e das correções, não restaram candidatos a botão sem ação ou destino local inexistente nessa triagem.

`Index.tsx` e `Register.tsx` são páginas legadas sem uso no grafo atual. A rota `/register` abre `Auth.tsx`; por isso corrigir somente o formulário legado não resolvia o convite. Prefixos de autorização como `/9fit/checkout` não foram confundidos com links de navegação.

## Interrupções encontradas e corrigidas

| Área | Ação ou etapa | Problema confirmado | Correção |
|---|---|---|---|
| Ambos | Salvar nova senha | O e-mail direcionava para `/reset-password`, sem rota ou formulário correspondente | Tela com validação da sessão, confirmação de senha, erro recuperável e retorno ao acesso |
| Ambos | Abrir link de recuperação | O bootstrap podia consumir o token e desviar para a página inicial | Preserva a tela de recuperação; token inválido não libera o formulário |
| Nine Core | Recuperar acesso do aluno | O professor saía da ficha e abria uma solicitação genérica de recuperação | Copia um link para o aluno com o e-mail preenchido, sem alterar a senha pelo professor |
| Nine Pro | Abrir cadastro pelo convite | `/register` abria a aba Entrar e o formulário ativo ignorava o código | Abre Criar conta e transmite o código ao cadastro real |
| Nine Pro | Cadastrar com Google pelo convite | O retorno OAuth perdia a atribuição do convite | Intenção emitida antes do Google e concluída na conta nova e confirmada |
| Nine Pro | Retomar confirmação do convite | Falha de rede podia interromper a conclusão | Fila vinculada ao usuário, tentativa ao reconectar e botão de nova tentativa |
| Nine Pro | Conferir amigos e bônus | Faltava atualização explícita da lista e do saldo | Botão Atualizar convites e saldo |
| Nine Pro | RON → Nutrição | Destino `/9fit/diet` inexistente | `/9fit/dieta` |
| Nine Pro | RON → Evolução | Destino `/9fit/progress` inexistente | `/9fit/progresso` |
| Nine Pro | RON → Perfil | Destino `/9fit/perfil` inexistente | `/9fit/profile` |
| Nine Core | Referências do RON a Alunos/Ajustes | O mapa usava caminhos antigos sem rota | Referências corrigidas para `/app/alunos` e `/app/ajustes-treino` |
| Nine Pro | Referência do RON ao ecossistema | O mapa usava `/ecosystem` sem rota | `/9fit/modules` |
| Ambos | Enviar ticket na página pública | Uma espera simulada mostrava sucesso sem registrar solicitação | Usa o componente real `AppSupport` e confirmação do backend |
| Ambos | Iniciar chat / ligar no suporte | Botões sem ação e telefone de exemplo | A página oferece os canais existentes: solicitação pelo app e e-mail oficial |
| Ambos | Enviar e-mail no suporte | Botão sem destino e endereço diferente do canal oficial | Link `mailto:9fit.nine@gmail.com` |
| Nine Core | Ver detalhes da anamnese | Botão sem ação | Abre perguntas, respostas, categoria e data da ficha selecionada |
| Nine Core | Ver detalhes do histórico | Botão sem ação | Abre detalhes da atividade e do treino registrados |
| Nine Core | Ver detalhes das medidas | Botão sem ação | Abre medidas completas, unidades, observações e data |
| Nine Core | Ampliar foto | Ícone sem ação; informações dependiam de hover | Modal com URL privada renovada, nova tentativa e controles visíveis no celular |
| Nine Core | Criar com IA na ficha vazia | Botão sem ação | Abre a prescrição com o aluno preservado na navegação |
| Nine Core | Ver treino estruturado | Redirecionava para a ficha sem mostrar a atribuição escolhida | Prévia do treino selecionado no visualizador existente |
| Nine Core | Editar treino | Ícone sem ação | Editor preenchido para a mesma atribuição, sem criar outra; verifica revisão e preserva campos adicionais |
| Nine Core | Editar protocolo HTML | Faltava continuidade entre a ação da atribuição e o editor da biblioteca | Edição de informações e botão para abrir o conteúdo HTML correspondente |
| Nine Core | Salvar HTML após falha de leitura | O editor podia ficar vazio e permitir salvamento | Bloqueia salvar durante leitura, falha ou conteúdo vazio; oferece nova tentativa |
| Nine Core | Ativar/desativar atribuição | Atualização podia informar sucesso sem confirmar uma linha afetada | Confirma o registro do aluno antes de atualizar a interface |
| Nine Core | Excluir atribuição | Apagava o arquivo antes da confirmação e podia afetar outras atribuições | Confirma a exclusão da atribuição; preserva o arquivo compartilhado |
| Nine Core | Atualizar biblioteca após alterações | A lista podia continuar mostrando o estado anterior | Atualiza pelo evento de alteração de treino |
| Nine Core | Alterar foto nas configurações | Botão sem ação | Seleção, validação de formato/tamanho, gravação no bucket existente e confirmação do perfil |
| Nine Core | Observações na ficha de acompanhamento | As notas estavam na ficha de Alunos, mas não na ficha compartilhada de acompanhamento | Aba Observações também na ficha compartilhada |
| Nine Pro | Recarregar preferências | Uma falha de leitura escondia o formulário sem recuperação | Mensagem de erro e botão Tentar carregar preferências novamente |
| Nine Pro | Abrir recordes a partir do progresso | A exportação estava acessível pelo Perfil, mas pouco exposta no próprio Progresso | Acesso direto a cards e vídeo dos recordes |
| Nine Core | TAVE / Video AI Engineer | Destino não configurado no build; endereço do README antigo retornava 404 | URL oficial fornecida pelo usuário: `https://nientave.lovable.app` |
| Nine Core | HTML PDF | Destino não configurado no build | `https://html-to-pdf-portal.lovable.app`, conferido com o título do repositório |

## Famílias de fluxo conferidas no código

| Produto | Fluxo | Continuidade identificada |
|---|---|---|
| Ambos | Entrada e conta | Login, cadastro, Google, retorno, recuperação, confirmação e destino por perfil |
| Nine Pro | Início e Hub | Navegação inferior, registros rápidos, diário, resumos e links para módulos |
| Nine Pro | Treino | Prescrição disponível, prévia, início, séries, descanso, demonstração, conclusão e pós-treino |
| Nine Pro | Offline | Sessão previamente iniciada, retomada, fila de séries e sincronização; XP validado pelo servidor |
| Nine Pro | Planejamento | Consulta do ciclo, dias programados e acesso à sessão |
| Nine Pro | Progresso | Avaliações, medidas, capacidades, metas, histórico, fontes, reavaliação e recordes |
| Nine Pro | Nutrição e recuperação | Registros, consultas, check-ins e preferências; sem duplicar as fontes canônicas |
| Nine Pro | Staff e aulas | Escolha de atendimento, reservas, créditos, calendário e cancelamento no fluxo existente |
| Nine Pro | Conteúdo | Biblioteca, HealthFlix, coleções, atribuições e progresso de consumo |
| Nine Pro | Comunicação | RON, mensagens, notificações, suporte e convites |
| Nine Pro | Perfil e acesso | Ficha, PDI, preferências, assinatura, retorno de pagamento e loja original |
| Nine Core | Alunos | Cadastro, importação CSV, seleção, ficha, acesso e abas de acompanhamento |
| Nine Core | Periodização | Atribuir plano, abrir fase, preparar rascunhos, revisar cada dia e autorizar ciclo |
| Nine Core | Prescrição | Manual, IA, modelos da base, técnicas, revisão, publicação e janelas de treino |
| Nine Core | Ajustes | Recomendações, prontidão, revisão e retorno à sessão do aluno |
| Nine Core | Agenda | Créditos, compromissos, recorrência, estados e ligação ao aluno selecionado |
| Nine Core | Avaliações | Medidas, anamneses, fotos privadas, Postura Pro, documentos e histórico |
| Nine Core | Gestão | Conversas, relatórios, estatísticas, Skills, NEXUS e configurações |
| Nine Core | Ferramentas externas | TAVE e HTML PDF em nova aba, com destinos HTTPS e retorno ao painel |

## Convites com Google

O backend emite uma intenção com validade de 24 horas antes do redirecionamento. A conclusão exige sessão autenticada, identidade Google, e-mail confirmado e conta criada depois dessa intenção. Contas antigas, autoindicação, intenção usada por outra pessoa e repetição não geram novo bônus. A primeira atribuição é preservada. O saldo continua sendo **5 mensagens por amigo**, sem alterar os controles de acesso ao RON.

A preparação anterior ao login é uma RPC pública intencional: apenas valida o código, limita a emissão e retorna uma intenção aleatória. A tabela permanece privada, com RLS e sem leitura/escrita direta pelos clientes. A conclusão exige autenticação. Essas permissões e os casos negativos foram verificados.

## Evidências e limites da validação

- TypeScript, build/PWA, orçamento de entrega e testes existentes.
- Regressão PostgreSQL: conta nova, conta antiga, confirmação pendente, provedor incorreto, intenção expirada, replay, sessão anônima, primeira atribuição e limite de emissão.
- Interface em 390 px com dados controlados: convite no formulário canônico, detalhes das três fichas, foto privada, visualização/edição da atribuição sem duplicação, foto de perfil, suporte com confirmação e recuperação válida/inválida.
- Banco de produção: existência dos objetos, versões da migração e permissões. A migração não cria convites ou usuários reais.
- TAVE e HTML PDF: respostas HTTP 200 e títulos correspondentes; não foram alterados os repositórios desses sistemas.

Pagamentos, envios reais de e-mail, criação de contas reais e alterações em fichas de clientes não foram realizados como teste. A conferência de famílias e do inventário é de código; as evidências de interface usam serviços controlados e não equivalem a testar cada integração externa com uma conta real. O relatório cobre o app Nine Pro/Nine Core e os pontos de entrada dos sistemas externos.

## Inventário de rotas

O anexo abaixo é gerado das declarações do `App.tsx`, incluindo aliases e rotas parametrizadas. A rota de fallback 404 não é contada como um fluxo funcional.

| Área | Rota |
|---|---|
| Entrada / público | `/` |
| Nine Pro | `/9fit` |
| Nine Pro | `/9fit/academy` |
| Nine Pro | `/9fit/acompanhamento` |
| Nine Pro | `/9fit/ajuste-treino` |
| Nine Pro | `/9fit/ativacao` |
| Nine Pro | `/9fit/aulas` |
| Nine Pro | `/9fit/aulas-creditos` |
| Nine Pro | `/9fit/avaliacao` |
| Nine Pro | `/9fit/avaliacao-guiada` |
| Nine Pro | `/9fit/avaliacao/:id` |
| Nine Pro | `/9fit/avaliacao/:id/:section` |
| Nine Pro | `/9fit/biblioteca` |
| Nine Pro | `/9fit/billing` |
| Nine Pro | `/9fit/checkout/:offerId` |
| Nine Pro | `/9fit/checkout/success` |
| Nine Pro | `/9fit/collections` |
| Nine Pro | `/9fit/community` |
| Nine Pro | `/9fit/compartilhar` |
| Nine Pro | `/9fit/dieta` |
| Nine Pro | `/9fit/elite-bio` |
| Nine Pro | `/9fit/embed` |
| Nine Pro | `/9fit/entrada` |
| Nine Pro | `/9fit/events` |
| Nine Pro | `/9fit/first-access` |
| Nine Pro | `/9fit/foods` |
| Nine Pro | `/9fit/habit-flow` |
| Nine Pro | `/9fit/habitflow` |
| Nine Pro | `/9fit/healthflix` |
| Nine Pro | `/9fit/home` |
| Nine Pro | `/9fit/hub` |
| Nine Pro | `/9fit/kitchen` |
| Nine Pro | `/9fit/login` |
| Nine Pro | `/9fit/mensagens` |
| Nine Pro | `/9fit/modules` |
| Nine Pro | `/9fit/move` |
| Nine Pro | `/9fit/native-system` |
| Nine Pro | `/9fit/notificacoes` |
| Nine Pro | `/9fit/oferta/:offerId` |
| Nine Pro | `/9fit/onboarding` |
| Nine Pro | `/9fit/onboarding-pro` |
| Nine Pro | `/9fit/os` |
| Nine Pro | `/9fit/pagamento/retorno` |
| Nine Pro | `/9fit/perfil/fontes` |
| Nine Pro | `/9fit/planejamento` |
| Nine Pro | `/9fit/planos` |
| Nine Pro | `/9fit/pos-treino` |
| Nine Pro | `/9fit/postura-pro` |
| Nine Pro | `/9fit/premium` |
| Nine Pro | `/9fit/prime` |
| Nine Pro | `/9fit/primepass` |
| Nine Pro | `/9fit/profile` |
| Nine Pro | `/9fit/progresso` |
| Nine Pro | `/9fit/progresso/:view` |
| Nine Pro | `/9fit/progresso/recordes` |
| Nine Pro | `/9fit/protocolo` |
| Nine Pro | `/9fit/protocols` |
| Nine Pro | `/9fit/protocols/:category` |
| Nine Pro | `/9fit/protocols/:category/:id` |
| Nine Pro | `/9fit/recovery` |
| Nine Pro | `/9fit/ron` |
| Nine Pro | `/9fit/settings` |
| Nine Pro | `/9fit/social` |
| Nine Pro | `/9fit/staff` |
| Nine Pro | `/9fit/staff/fluxo` |
| Nine Pro | `/9fit/stats` |
| Nine Pro | `/9fit/store` |
| Nine Pro | `/9fit/train` |
| Nine Pro | `/9fit/treino-offline` |
| Entrada / público | `/api/zap/health` |
| Nine Core | `/app` |
| Nine Core | `/app/academy` |
| Nine Core | `/app/acompanhamento` |
| Nine Core | `/app/agenda` |
| Nine Core | `/app/ajustes-treino` |
| Nine Core | `/app/alunos` |
| Nine Core | `/app/alunos-assinaturas` |
| Nine Core | `/app/analise-ia` |
| Nine Core | `/app/assinatura` |
| Nine Core | `/app/assistente-ia` |
| Nine Core | `/app/avaliacoes` |
| Nine Core | `/app/avaliacoes/:view` |
| Nine Core | `/app/avaliacoes/detalhe/:id` |
| Nine Core | `/app/avaliacoes/detalhe/:id/:section` |
| Nine Core | `/app/community` |
| Nine Core | `/app/configuracao-webhook` |
| Nine Core | `/app/configuracoes` |
| Nine Core | `/app/estatisticas` |
| Nine Core | `/app/exercicios` |
| Nine Core | `/app/fit-copilot` |
| Nine Core | `/app/healthflix` |
| Nine Core | `/app/mensagens` |
| Nine Core | `/app/modelos-ninefit` |
| Nine Core | `/app/monetizacao` |
| Nine Core | `/app/nexus` |
| Nine Core | `/app/pagamento/retorno` |
| Nine Core | `/app/postura-pro` |
| Nine Core | `/app/relatorios` |
| Nine Core | `/app/roadmap` |
| Nine Core | `/app/ron` |
| Nine Core | `/app/series-referencia` |
| Nine Core | `/app/skills` |
| Nine Core | `/app/smart-periodizer` |
| Nine Core | `/app/smart-treino` |
| Nine Core | `/app/super-series` |
| Nine Core | `/app/treino-ia` |
| Entrada / público | `/assessment` |
| Entrada / público | `/auth` |
| Entrada / público | `/auth/callback` |
| Entrada / público | `/dashboard` |
| Entrada / público | `/forgot-password` |
| Entrada / público | `/login` |
| Entrada / público | `/register` |
| Entrada / público | `/reset-password` |
| Entrada / público | `/sales` |
| Entrada / público | `/suporte` |
| Entrada / público | `/treinar` |
| Entrada / público | `/whatsapp-redirect` |
