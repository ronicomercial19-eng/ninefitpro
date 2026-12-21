# 9FIT PRO • Validação e ativação por ambiente

O código da main pode chegar ao site antes das funções e do banco. Verifique as versões de cada ambiente. Enviar uma revisão ao GitHub não comprova que ela foi implantada.

## Ordem de implantação

1. Em homologação, aplicar 20261221190000_ron_reply_receipts, 20261221190100_ads_overview e 20261221190200_optional_attribution em ordem. Validar funções e permissões com os papéis de teste. Nenhuma tabela privada deve aceitar leitura direta pelo navegador.
2. Implantar ai-coach e infinitepay-checkout compatíveis. Manter os sinalizadores desligados durante a atualização. As variáveis VITE são públicas e entram na compilação. Tokens e credenciais ficam exclusivamente no servidor.
3. Confirmar que os clientes anteriores continuam funcionando. Testar em janela privada, PWA instalado e dispositivo físico.
4. Liberar cada funcionalidade separadamente e registrar a revisão, o ambiente, o horário, o responsável e o resultado. Não guardar tokens, fotos, conteúdo de chat ou dados de saúde nas evidências.

## Fichas do RON

Com VITE_RON_RECEIPTS ausente, a conversa principal preserva a cobrança anterior à resposta. Uma falha da IA pode deixar a ficha debitada. A chamada de concessão de crédito é restrita ao servidor.

Com VITE_RON_RECEIPTS=true na nova compilação, o chat principal envia identificador de pedido e perfil. A função autentica o titular e solicita o débito após gerar o texto. A mesma chave não deve gerar dois lançamentos. Uma resposta gerada e perdida na rede ainda pode ser cobrada. O recibo não armazena a resposta. O bônus de indicação e a cota da API têm controles próprios. Chamadas antigas sem identificador não usam o novo recibo.

- Testar saldo insuficiente, resposta vazia, interrupção de rede, duas chamadas concorrentes com a mesma chave, troca de usuário e renovação diária. Comparar com o extrato antes e depois.
- A função não deve aceitar identificador de outro perfil. Verificar também vínculo, organização e limites do bônus.
- Para reverter, desligar a opção no cliente e publicar a compilação anterior. Preservar a função e os recibos até não haver clientes novos dependentes deles.

## Pagamento

O Checkout Integrado da InfinitePay gera pedidos avulsos. A indicação comercial de cobrança recorrente mensal a R$ 97 depende de provedor compatível e de testes de adesão, cancelamento, renovação, inadimplência e recuperação. Não converter assinantes existentes automaticamente. Não alterar o anual ou os planos profissionais com base nessa escolha.

- Conferir os planos do aluno em /treinar#planos e a compatibilidade com /sales#planos. A entrada /sales continua profissional.
- Simular pedido pendente, pedido estranho à conta, retorno duplicado, pagamento verificado e revisão manual. Verificar valor integral do pedido e exatamente uma assinatura. Teste com dinheiro depende de autorização própria.
- Verificar que o PWA adia a recarga enquanto o pagamento está aberto.

## Medição opcional

Todas as opções abaixo começam desligadas. Validar aviso, política de privacidade, escopo dos dados, prazo de retenção e identidade da conta de anúncios com os responsáveis antes de ativar. O aviso da interface não substitui a política. Não usar condições clínicas, nomes, contatos ou atributos de alunos em campanhas ou UTMs.

| Configuração | Local | Efeito |
|---|---|---|
| VITE_ADS_MEASUREMENT=true | Web | Exibe escolha na tela autenticada de planos e no checkout. |
| VITE_META_PIXEL_ENABLED=true e VITE_META_PIXEL_ID | Web | Autoriza imagens de medição após aceite em ninefitpro.lovable.app. Conferir eventos no teste da Meta. |
| ADS_MEASUREMENT=true | Servidor de checkout e envio | Permite associação do pedido e processamento da fila. |
| ADS_DISPATCH=true | Função ads-dispatch | Habilita envio quando invocada por agendador privado. |
| META_DATASET_ID, META_GRAPH_VERSION, META_CAPI_TOKEN | Servidor | Conjunto, versão aprovada e token da Meta. |
| META_TEST_EVENT_CODE | Servidor de teste | Roteia eventos de teste. Não usar dados reais para validar. |
| ADS_DISPATCH_SECRET | Servidor e agendador | Segredo aleatório de pelo menos 32 caracteres no cabeçalho x-dispatch-secret. Manter a autenticação do gateway. |

O agendamento externo não está configurado pelo código. Cada chamada POST privada processa no máximo um item. Dimensionar a frequência antes da campanha. O primeiro teste deve usar um ambiente isolado e o modo de testes da Meta. Não apontar o teste para pedidos reais.

- Sem escolha ou com recusa, verificar que não sai requisição para a Meta. Testar retirada em outra aba. A retirada elimina a atribuição pendente, mas não consegue desfazer eventos já enviados ou em trânsito.
- Usar a URL de teste /9fit/checkout/basic?utm_source=meta&utm_medium=paid_social&utm_campaign=fitpro_teste&utm_content=feed com sessão autenticada. O clique da Meta precisa fornecer fbclid válido para entrar na fila. Atribuição anterior ao login ou após fechar o navegador não está garantida.
- Conferir PageView e ViewContent apenas nas superfícies comerciais previstas. InitiateCheckout requer pedido identificado. Purchase requer confirmação do servidor. Comparar purchase- seguido do mesmo UUID no navegador e no servidor. Verificar deduplicação no Events Manager antes de usar os números.
- O transporte do navegador usa imagem sem referenciador. Verificar aceitação desse formato pela conta. Não carregar o SDK publicitário nas páginas de saúde.
- Revisar a fila por status e atraso usando somente totais. O trabalho de limpeza no consumo da fila remove atribuições de mais de 30 dias. Se o envio estiver desligado, configurar limpeza independente. O prazo do registro de escolhas ainda depende de decisão.
- Em /app/anuncios, cadastrar um registro por campanha por dia, horário de São Paulo. O total pago do FitPro inclui vendas orgânicas. Não o somar às compras informadas pela Meta. Verificar bloqueio de professor, aluno e visitante.

## Interrupção e acompanhamento

Pausar a campanha na conta aprovada. Desligar o agendador e ADS_DISPATCH, depois ADS_MEASUREMENT. Desabilitar VITE_META_PIXEL_ENABLED e recompilar a web. A versão já aberta do PWA pode continuar ativa até recarregar. Preservar um meio de retirar o consentimento. Verificar tráfego e fila antes de declarar concluída a interrupção. Cronometrar em homologação antes de assumir uma meta de cinco minutos.

Diariamente, revisar erros de checkout, verificação atrasada e falhas de entrega. Semanalmente, confrontar gasto, início de checkout, compras verificadas e custo por venda. Mensalmente, revisar retenção, consentimento, criativos e orçamento. Nenhum anúncio ou publicação automática é iniciado por estes procedimentos.

## Regressão local

Executar node scripts/qa-migration-history.mjs, npm run typecheck, npm test, node --import tsx --test src/config/commercialOffer.test.ts e npm run build. Com PGLITE_MODULE apontando para o pacote local @electric-sql/pglite, executar node scripts/qa-ron-ads-db.mjs. O teste usa tabelas mínimas, simula papéis e identidade, executa o SQL de consumo e as três novas migrações em banco efêmero. Não valida a configuração Supabase de produção.
