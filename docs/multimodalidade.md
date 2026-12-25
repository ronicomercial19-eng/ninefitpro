# Multimodalidade: implementação

Ideia central: modalidade é cadastro; código novo fica nos motores (carga, fluxo, rounds, endurance).

## Sprint 1 (este PR)
- Migração: `modalities`, `athlete_modalities`, `modality_key`/`metrics`.
- `useAthleteModalities` e barra do Treino. Sem a migração, a barra fica igual à de hoje.

## Sprint 2: pilates de ponta a ponta
- Professor: atribuir modalidade e publicar modelo em `ninefit_template_library`.
- Aluno: rota com player de fluxo; grava em `workout_executions` (RPE, duração, `metrics`).
- Só então marcar pilates como `active` e preencher `config.route`.
- Dor: reaproveitar `pain_reports`.

## Depois
Timer de rounds (funcional, cross training, boxe), muay thai e jiu-jitsu, Hyrox, ciclismo e natação, triatlo.

## Antes de aplicar a migração
Conferir se relatórios, Sync e contagens de treino devem filtrar por `modality_key` quando houver outras modalidades.
