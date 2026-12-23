# Push real — contrato de segurança

## Estado do código

- O cliente registra push_subscriptions.
- A Edge Function send-push existe no repositório, mas precisa ser implantada e testada no Supabase.
- A chave VAPID privada permanece exclusivamente nos secrets do Supabase.
- smart-notifications não pode mais ser chamado publicamente: exige SMART_NOTIFICATIONS_SECRET.

## Secrets necessários

- VAPID_PUBLIC_KEY
- VAPID_PRIVATE_KEY
- VAPID_SUBJECT (por exemplo, mailto:suporte@seudominio.com)
- PUSH_DISPATCH_SECRET: permite disparo interno entre jobs e send-push.
- SMART_NOTIFICATIONS_SECRET: protege o job que avalia todos os atletas.

## Regras de autorização

1. Uma chamada comum a send-push exige JWT válido e só pode entregar uma notificação cujo user_id seja o usuário do JWT.
2. Disparo para terceiros exige o header interno x-push-dispatch-secret e o secret correspondente.
3. smart-notifications só aceita POST com x-smart-notifications-secret.
4. O navegador nunca recebe secret de job, service-role ou VAPID privada.

## Antes de liberar

1. Implantar as duas funções no projeto correto.
2. Configurar os dois novos secrets.
3. Testar JWT do próprio usuário, tentativa cruzada entre usuários e job sem secret.
4. Confirmar remoção de subscriptions 404/410 e uma entrega real em dispositivo.

## Item 2 — 2026-12-23 (branch feat/push-preferencias-dispatch)

Causas provadas no código de por que push não saía da inbox:

1. `send-push` lia `push_subscriptions.auth_key`; a coluna real é `auth`
   (`src/integrations/supabase/types.ts`). Toda entrega falhava na leitura.
2. O trigger `fn_dispatch_push_on_notification` postava
   `{user_id,title,body,url}` sem Authorization; a função exige
   `{notification_id}` + JWT do destinatário ou `x-push-dispatch-secret`.
   Migration `20261223070000_push_dispatch_preferences.sql` corrige o
   trigger: lê o secret do Vault (`PUSH_DISPATCH_SECRET`) e posta só o id.
   Sem o secret no Vault, o trigger é no-op (inbox continua, nada vaza).
3. Não havia preferências: agora a tela Notificações tem ativar/desativar
   neste aparelho, categorias treino/refeição/água/mensagens, horário de
   silêncio e teste local. Persiste em
   `profiles.notification_preferences` (`push`, `pushCategories`,
   `quietHours`); `send-push` filtra com a mesma regra compartilhada em
   `supabase/functions/_shared/pushPreferences.ts`.

### O que falta para push de verdade (fora do código)

1. Secrets da Edge Function `send-push` no Supabase:
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`,
   `PUSH_DISPATCH_SECRET`. A pública precisa ser o par da privada **e**
   igual à `VAPID_PUBLIC_KEY` embutida em
   `src/hooks/usePushNotifications.ts`. Se o par atual não existir nos
   secrets, gerar um novo (`npx web-push generate-vapid-keys`), atualizar
   a constante no hook e cadastrar os dois secrets — nunca commitar a
   privada.
2. Criar no Vault um secret chamado `PUSH_DISPATCH_SECRET` com o mesmo
   valor do secret da função.
3. Aplicar a migration nova e implantar `send-push` atualizada.
4. Prova no celular (aceite): abrir Notificações logado, ativar push,
   fechar o app e disparar o auto-teste autenticado
   `POST /functions/v1/send-push {"test": true}` com o JWT da própria
   conta — só os aparelhos dessa conta recebem. CI verde não substitui.
