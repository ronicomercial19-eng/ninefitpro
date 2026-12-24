-- Crons semanais/diários INATIVOS — checklist desligado, itens C:
--   1. weekly-training-orchestrator sem cron (semana não nasce sozinha)
--   2. smart-notifications (resgate + alerta RPE) sem cron
--   3. fitpro-core-weekly-checkin nasceu desativado (20261109135911)
--
-- NADA aqui liga sozinho: os três jobs nascem com active = false, no
-- mesmo padrão do weekly-checkin original (cron.schedule + alter_job
-- active := false) e do agendador do PR #198 (cron -> net.http_post,
-- secret lido do Vault POR NOME, nenhum valor neste arquivo).
--
-- ATIVAÇÃO: só pós-merge e com palavra do Roni, job a job:
--   select cron.alter_job(
--     (select jobid from cron.job where jobname = '<job>'), active := true);
-- Antes de ativar, conferir POR NOME (sem ler valor) que o secret do
-- Vault é o mesmo cadastrado nas Edge Function secrets:
--   WEEKLY_TRAINING_SCHEDULER_SECRET  (weekly-training-orchestrator)
--   SMART_NOTIFICATIONS_SECRET        (smart-notifications)
-- E deploy das duas Edge Functions com o código deste PR.
--
-- Resgate tem UM dono: o push-scheduler do PR #198 já resgata sumido
-- 1/3/7/14 dias. O smart-notifications tem dedupe contra ele
-- (event_type push_schedule:resgate_* nos últimos 7 dias suprime o
-- resgate daqui), mas ativar os dois continua sendo decisão do Roni.
--
-- Horários em UTC (pg_cron roda em UTC no Supabase):
--   weekly-training-orchestrator: domingo 09:00 UTC = 06:00 BRT,
--     gera a semana que começa na segunda (nextMonday da função).
--   smart-notifications: diário 13:00 UTC = 10:00 BRT, mesma hora do
--     resgate do mapa push; a função ainda barra 22h-06h BRT sozinha.
--   fitpro-core-weekly-checkin: segunda 12:00 UTC = 09:00 BRT
--     (horário original de 20261109135911, mantido).

-- 1. Weekly training orchestrator (inativo).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'nine-weekly-training-orchestrator') THEN
    PERFORM cron.unschedule('nine-weekly-training-orchestrator');
  END IF;
END $$;
SELECT cron.schedule('nine-weekly-training-orchestrator', '0 9 * * 0', $job$
  SELECT net.http_post(
    url := 'https://mfrydtrzjxscbkaiwfnw.supabase.co/functions/v1/weekly-training-orchestrator',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-weekly-training-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets
        WHERE name = 'WEEKLY_TRAINING_SCHEDULER_SECRET' LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$job$);
SELECT cron.alter_job(
  (SELECT jobid FROM cron.job WHERE jobname = 'nine-weekly-training-orchestrator'),
  active := false
);

-- 2. Smart notifications: resgate + alerta de sobrecarga (inativo).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'nine-smart-notifications') THEN
    PERFORM cron.unschedule('nine-smart-notifications');
  END IF;
END $$;
SELECT cron.schedule('nine-smart-notifications', '0 13 * * *', $job$
  SELECT net.http_post(
    url := 'https://mfrydtrzjxscbkaiwfnw.supabase.co/functions/v1/smart-notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-smart-notifications-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets
        WHERE name = 'SMART_NOTIFICATIONS_SECRET' LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$job$);
SELECT cron.alter_job(
  (SELECT jobid FROM cron.job WHERE jobname = 'nine-smart-notifications'),
  active := false
);

-- 3. Weekly checkin do Core: já nasceu inativo em 20261109135911.
-- Reafirma o estado (recria inativo se o job tiver sumido) sem ativar:
-- ligar continua dependendo do health check assinado + piloto e da
-- palavra do Roni.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'fitpro-core-weekly-checkin') THEN
    PERFORM cron.schedule(
      'fitpro-core-weekly-checkin',
      '0 12 * * 1',
      $job$SELECT public.fn_core_weekly_checkins();$job$
    );
  END IF;
END $$;
SELECT cron.alter_job(
  (SELECT jobid FROM cron.job WHERE jobname = 'fitpro-core-weekly-checkin'),
  active := false
);
