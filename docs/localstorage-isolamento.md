# localStorage: isolamento por conta

Item F do checklist desligado: chave sem `userId` vazava estado entre contas
no mesmo aparelho, a intenção pré-login não tinha expiração clara e o
marcador `ads-revoked` era gravado e nunca lido na abertura.

## Regra

Dado pessoal no `localStorage` vive em `<base>:<ownerId>`
(`src/lib/userScopedStorage.ts`). Sem dono identificado, nada pessoal é lido
nem gravado. Chave legada sem dono tem dono desconhecido: **não é adotada**
pela conta atual (vazaria dado de outra pessoa) e **não é apagada** (não se
apaga dado alheio sem prova de dono). Ela fica inerte — nenhum código volta
a lê-la. Onde há fonte canônica na conta, ela repovoa o espelho; onde era
só cooldown/marca de exibição, o efeito é reexibir uma vez.

## Auditoria (front, base `629ed18`)

Já isoladas por dono, sem mudança: fila offline e treino offline
(`offlineQueue`, `workoutOffline`), cache do dia da dieta (`dayCache`, por
atleta+data), fase da sessão (`WorkoutExecution`, por usuário+atleta+execução),
assistência (`useWorkoutAssistance`, por atleta), hábitos legados
(`useStudentHabits`, por usuário), histórico Move (por usuário), tour do
professor (por usuário), primeiro plano (`Planejamento`, por atleta),
Prime claimed (por atleta), seleção de aluno do professor
(`ProfessorWorkspace`, sessionStorage por usuário), checkout request
(sessionStorage por usuário+período) e convite Google (`googleReferral`:
pré-login com expiração do servidor, migrado para chave da conta ao logar).

Isoladas neste PR (antes vazavam entre contas):

| Chave legada | Dono agora | Efeito da troca de conta |
|---|---|---|
| `9fit:meu-app-onboarding` | `user.id` | "visto" de uma conta não marca a outra; conta repovoa via `activation_events` |
| `9fit_weekly_recap_shown` | `athleteId` | recap da semana não é consumido pela conta anterior |
| `9fit_upsell_<ctx>_dismissed` | `user.id` | dispensar oferta não silencia para outra conta; sem conta, cooldown só em memória |
| `9fit:emoji_quiz_date` | `athleteId` | data do check-in não atravessa contas |
| `9fit_first_plan_marked` (escrita legada) | removida | só resta a marca por atleta, que já existia |
| `9fit:ads-revoked` | `user.id` | ver abaixo |

De aparelho, não pessoais, mantidas sem dono de propósito:
`9fit:pwa-install-dismissed-at` (prompt de instalação do aparelho),
splash de sessão e recuperação de render (sessionStorage).

## ads-revoked lido no fluxo de medição

Antes: gravado ao recusar/retirar, ouvido só via evento `storage` de outra
aba, nunca lido na abertura e nunca limpo ao aceitar — e sem dono, então
uma leitura ingênua bloquearia a conta seguinte no mesmo aparelho.

Agora (`MeasurementChoice` + helpers puros): marcador
`9fit:ads-revoked:<user.id>`. O servidor (`fn_ads_choice`) continua
canônico; o marcador é veto local da própria conta — retirada feita neste
aparelho cuja confirmação no servidor falhou/não voltou bloqueia
PageView/ViewContent/InitiateCheckout (via `allowed`) e Purchase
(`recordPaidOrder`) até a pessoa aceitar de novo neste aparelho, o que
limpa o marcador. Evento de outra aba só derruba a medição se for o
marcador da própria conta.

Relação com o PR #201 (Pixel/CAPI com consentimento): o desenho é o mesmo
(consentimento antes de medir, atribuição por conta); #201 mantém o
marcador legado sem dono e sem leitura na abertura. Este PR toca as mesmas
linhas de `MeasurementChoice.tsx` — quem mergear depois rebasa mantendo
`forgetAttribution(owner)` do #201 e a chave isolada daqui.

## Intenção pré-login: 24h claras

`9fit:entry-intent:v1` e `9fit:purchase-plan:v1` (`customerEntry.ts`):
expiram **24h após o primeiro registro**. Reler/revisitar a entrada não
renova o prazo (antes cada visita regravava o relógio — expiração
deslizante infinita); trocar a intenção/plano reinicia; valor vencido,
inválido ou futuro é **apagado na leitura**, não fica guardado no aparelho.
Intenção só orienta navegação: nunca confere acesso nem pagamento (inalterado).

## Aceite

Mesmo aparelho/navegador, duas contas:

1. Conta A marca módulos do Meu App, dispensa o upsell, vê o recap da
   semana e retira a medição de anúncios. Sai.
2. Conta B entra: Meu App reflete só a conta B, upsell aparece para B,
   recap pode aparecer para B, medição de B segue a escolha de B.
3. Volta para A: estado de A intacto; medição de A continua recusada até
   aceitar de novo (aceitar limpa o veto local).
4. Intenção pré-login: registrar compra, voltar >24h depois — entrada não
   desvia mais para planos/checkout pela intenção vencida.
