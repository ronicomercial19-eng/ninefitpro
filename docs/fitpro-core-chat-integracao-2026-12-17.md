# Integração FitPro ↔ Core OS

## Diagnóstico em 17/12/2026

A consulta somente leitura ao projeto FitPro confirmou funções `zap-proxy` e `core-os-dispatch` ativas. Na janela de 24 horas dos logs consultados, houve cerca de 1.440 chamadas ao dispatcher com HTTP 200 e nenhuma ao `zap-proxy`. O p95 do dispatcher foi aproximadamente 5,3 s. Isso mede a execução da função, incluindo o trabalho do worker, e não a latência do chat.

A fila continha 16 eventos bloqueados por `student_identity_or_phone_required` (11 de inatividade e 5 de cadastro). Havia 37 entregues nos grupos consultados. O último status registrado do worker era 200. Esses dados não comprovam que o navegador publicado chama o proxy.

## Alterações locais

- O chat da aba Equipe usa o Core para as respostas. A aba RON continua separada.
- O servidor valida a sessão e resolve o atleta antes de assinar. O segredo permanece no servidor.
- O proxy e o worker compartilham a resolução de conversas. Mapeamentos existentes e chaves legadas são preservados. A rota tenta recuperar uma conversa ausente uma vez.
- Mensagens pendentes ficam no IndexedDB, separadas por usuário, com identificador estável. O envio é retomado quando a aba Equipe está visível e há conexão. Falhas permanentes ou cinco tentativas exigem ação manual. A fila contém texto local até o envio, portanto exige cuidado em dispositivos compartilhados.
- A tela consulta respostas a cada 7 segundos quando visível e pausa a consulta em segundo plano.
- Eventos usam o cabeçalho Idempotency-Key. O cursor do outbox é persistido por página, com até 10 páginas por ciclo.
- A migração local adiciona o evento de início a partir de uma execução em andamento com data registrada e enriquece o evento de sessão pulada. Não há reprocessamento histórico.

## Cobertura dos eventos

A infraestrutura entrega somente tipos aceitos pelo Core. Eventos já previstos no projeto incluem cadastro, primeiro treino concluído, sessão concluída ou pulada, check-in semanal, inatividade e pagamento aprovado. A nova migração prepara o início de treino.

Sequência perdida, desafios, teste gratuito, 30 dias ativos, metas, vencimento e renovação, falha ou estorno de cobrança e leads ainda exigem confirmação das fontes canônicas e dos gatilhos específicos. Não se deve inferir uma recusa de pagamento por atraso, uma renovação por tela visitada ou uma meta por sugestão de IA. O estado dos 16 registros bloqueados exige correção de identidade ou telefone antes de uma eventual nova tentativa autorizada.

## Validação e publicação

O typecheck, os 10 testes específicos da integração e o build local passaram. A migração foi exercitada em PostgreSQL embarcado com tabelas sintéticas. O conjunto geral passou em 142 de 144 testes. Os dois restantes falharam em mocks da reconciliação de pagamentos, que precisam ser verificados separadamente.

A migração e as funções locais ainda não foram publicadas. A publicação exige validar o segredo NINEZAP_SHARED_SECRET nos dois servidores, revisar a migração em ambiente de teste e publicar o frontend e as funções correspondentes. Não copiar o segredo para o navegador.

O aceite integrado deve usar uma conta de teste autorizada. Validar criação e reutilização da conversa, envio com external_id repetido, resposta do Core, encaminhamento humano de relato de dor, falha de assinatura e retorno da fila após reconexão. Conferir o caminho no Core sem expor conteúdo pessoal nos logs. A resposta pode levar alguns minutos e algumas categorias dependem de aprovação humana.
