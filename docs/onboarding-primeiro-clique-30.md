# Onboarding primeiro clique — 30 vídeos

Regra do Roni (25/dez/2026): pagou, entrou, respondeu a ficha básica;
no primeiro clique em cada função, vídeo curto guiando. 1x por função,
pulável, nunca repete. Assinatura: **Treinador Rony** em treino/guia,
**Rony Napoleão** em negócio (17 Store e planos, 28 Nexus, 29 Aulas e
créditos). RON = o Rony te guiando, nunca assistente.

## O que este PR faz (sem merge — aceite é print logado do Roni)

- `src/config/onboardingVideos.ts` — catálogo dos 30 (número, função,
  rota do primeiro clique, arquivo, assinatura) + resolução de env.
- `src/components/9fit/FirstClickOnboardingVideo.tsx` — dialog no
  primeiro clique: vídeo 4/5, botão **Pular e entrar**, fechar/pular/
  terminar marca visto.
- Montado no `NineFitLayout`: só logado, pós first-access, fora do
  fluxo de onboarding e da oferta pública (guest não vê).
- "Visto" na conta: `activation_events` chave `tour_<id>` (a mesma do
  Meu App — 01–06 não duplicam) + espelho local isolado por conta.
  Troca de aparelho não repete; troca de conta não herda.
- Sem env publicada na rota: **nada aparece**. Nunca card vazio,
  nunca "em breve" interrompendo.
- `/9fit/os` é fila: 01 Início e SYNC, depois 02 Registros (próxima
  entrada). Protocolos casa sub-rotas; Habit Flow casa o alias antigo.

## O que falta para ligar de verdade (fora deste PR)

Os 30 MP4 (~9,6 MB) **não** entraram no repo. Para publicar:

1. Subir os arquivos para storage/CDN (bucket público Supabase ou
   equivalente) mantendo os nomes `01-inicio-sync.mp4` …
   `30-colecoes.mp4` (05 é `05-ron-v2.mp4`).
2. Definir no deploy, por vídeo: `VITE_ONBOARDING_VIDEO_<ID>` com a
   URL https do arquivo (nomes completos em `.env.example`).
   Os 01–06 aceitam também a env legada `VITE_MEU_APP_VIDEO_<ID>`.
3. Deploy + prova logada: conta nova entra numa função → vídeo abre →
   pula → reentra → não repete. Repetir em 2–3 funções e no /9fit/os.

## Mapa rota → vídeo

01 Início e SYNC `/9fit/os` · 02 Registros `/9fit/os` (fila) ·
03 Treino `/9fit/train` · 04 Hub `/9fit/hub` · 05 RON `/9fit/ron` ·
06 Progresso `/9fit/progresso` · 07 Dieta `/9fit/dieta` ·
08 Move `/9fit/move` · 09 Comunidade `/9fit/community` ·
10 Biblioteca `/9fit/biblioteca` · 11 HealthFlix `/9fit/healthflix` ·
12 Postura Pro `/9fit/postura-pro` · 13 Avaliação
`/9fit/avaliacao-guiada` · 14 Ajuste `/9fit/ajuste-treino` ·
15 Pós-treino `/9fit/pos-treino` · 16 Compartilhar
`/9fit/compartilhar` · 17 Store e planos `/9fit/planos` ·
18 Perfil `/9fit/profile` · 19 Mensagens `/9fit/mensagens` ·
20 Notificações `/9fit/notificacoes` · 21 Acompanhamento
`/9fit/acompanhamento` · 22 Recovery `/9fit/recovery` ·
23 Elite Bio `/9fit/elite-bio` · 24 Habit Flow `/9fit/habit-flow` ·
25 Planejamento `/9fit/planejamento` · 26 Ativação `/9fit/ativacao` ·
27 Protocolos `/9fit/protocols` · 28 Nexus `/9fit/nexus` ·
29 Aulas e créditos `/9fit/aulas-creditos` · 30 Coleções
`/9fit/collections`
