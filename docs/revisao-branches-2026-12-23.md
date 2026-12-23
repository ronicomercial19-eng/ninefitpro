# Revisão de branches de 23/12/2026

Data baseada no último commit de cada referência remota após fetch. Os trabalhos originais foram preservados.

| Branch | Resultado |
|---|---|
| feat/design-hub-graficos-modulos-perfil | Integrada por cherry-pick |
| feat/offline-pwa-dia | Pendente · armazenamento local de dados nutricionais e sincronização precisam de revisão específica |
| feat/push-preferencias-dispatch | Pendente · inclui função de envio e migração; validar permissões e ambiente de push |
| fix/ajuste-treino-hoje-honesto | Integrada por cherry-pick |
| fix/biblioteca-pro-dedupe-fonte-unica | Pendente · altera políticas de leitura no banco |
| fix/cache-sem-zero-falso | Sem diferença de arquivos em relação à base da branch |
| fix/comunidade-nativa-sem-embed | Fluxo implementado em bd7369f4; branch preservada |
| fix/dado-peso-imc-identidade | Pendente · conflito em OS.tsx e migração de dados |
| fix/diagnostico-cta-whatsapp-secundario | Integrada por cherry-pick |
| fix/l1b-fonte-unica-treinos-relogio | Pendente · conflito em três componentes de treino |
| fix/l2a-core-prescrever-sessao-concluida | Pendente · RPC e migração de conclusão pelo professor |
| fix/l2c-card-stories-gramatica | Integrada por cherry-pick |
| fix/padronizacao-visual-total | Integrada por cherry-pick |
| fix/ron-crash-boundary-local | Integrada por cherry-pick |
| fix/l3a-hub-estado-duplicados-vazios | Integrada por cherry-pick |
| fix/l3b-planejamento-fases-sessao | Integrada por cherry-pick |
| fix/l3c-staff-suporte-entrada-unica | Dois commits integrados por cherry-pick |

O fluxo da Comunidade abre a landing do FitPro e o botão Entrar direciona ao feed existente. A integração com o banco separado da Nine Comunidade permanece fora desse fluxo.

Validação do lote integrado com 301 testes automatizados. A validação no navegador do novo fluxo permanece pendente.

Na segunda revisão, a expectativa do teste do periodizador foi ajustada para a chave canônica planejamento.
