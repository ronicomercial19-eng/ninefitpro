# Revisão de branches de 23/12/2026

25 branches de hoje conferidas. As referências originais foram preservadas.

| Branch | Resultado |
|---|---|
| feat/design-hub-graficos-modulos-perfil | Integrada e conciliada com a main |
| feat/offline-pwa-dia | Integrada e conciliada com a main |
| feat/periodizacao-uso-no-app | Integrada e conciliada com a main |
| feat/push-preferencias-dispatch | Integrada e conciliada com a main |
| fix/ajuste-treino-hoje-honesto | Integrada e conciliada com a main |
| fix/biblioteca-pro-dedupe-fonte-unica | Integrada e conciliada com a main |
| fix/cache-sem-zero-falso | Já incorporada |
| fix/comunidade-nativa-sem-embed | Substituída pelo fluxo de landing e feed nativo em bd7369f4 |
| fix/core-alunos-duplicados-contagem | Integrada e conciliada com a main |
| fix/dado-peso-imc-identidade | Integrada e conciliada com a main |
| fix/diagnostico-cta-whatsapp-secundario | Integrada e conciliada com a main |
| fix/dieta-zeros-scanner-metas | Integrada e conciliada com a main |
| fix/escalas-perfil-error-boundary | Integrada e conciliada com a main |
| fix/hex-hardcoded-icones-linha | Integrada e conciliada com a main |
| fix/l1b-fonte-unica-treinos-relogio | Integrada e conciliada com a main |
| fix/l2a-core-prescrever-sessao-concluida | Integrada e conciliada com a main |
| fix/l2c-card-stories-gramatica | Integrada e conciliada com a main |
| fix/l3a-hub-estado-duplicados-vazios | Integrada e conciliada com a main |
| fix/l3b-planejamento-fases-sessao | Integrada e conciliada com a main |
| fix/l3c-staff-suporte-entrada-unica | Integrada e conciliada com a main |
| fix/landing-fotos-svg | Recebida pela main no PR 170 |
| fix/padronizacao-visual-total | Integrada e conciliada com a main |
| fix/performance-rotas-imagens | Integrada e conciliada com a main |
| fix/planejamento-fases-sessao | Integrada e conciliada com a main |
| fix/ron-crash-boundary-local | Integrada e conciliada com a main |

364 testes automatizados aprovados. Conflitos conciliados preservando o modo offline, as preferências de push, o carregamento de telas e as correções de nomenclatura.

As quatro migrações foram aplicadas após revisão e verificação transacional. A confirmação do professor teve teste isolado de autoria. A sincronização de peso vale para novos registros, sem reconciliação em massa de dados históricos.

A função send-push foi publicada. O recebimento de push em dispositivo real e os fluxos completos com contas de teste ainda precisam de validação integrada.
