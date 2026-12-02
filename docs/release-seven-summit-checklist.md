# NINE CORE / NINE PRO — checklist de apresentação

Data: 2 de dezembro de 2026. Escopo: jornada web publicada a partir do repositório `ninefitpro`.

## Visitante, investidor e comprador

- [x] `/` apresenta NINE PRO, planos, acesso e caminho para o NINE CORE.
- [x] `/sales` apresenta NINE CORE, o fluxo professor → aluno e os caminhos de entrada.
- [x] As imagens da galeria comercial existem em `public/nine-pro`.
- [x] Os botões comerciais levam a rotas existentes ou a contatos explícitos.
- [x] Metadados de compartilhamento apresentam as duas personas; fontes são solicitadas em uma folha única.
- [ ] Revisar no dispositivo de apresentação as imagens, preços, textos comerciais e links externos.

## Aluno NINE PRO

- [x] Login único (`/auth`, `/login`, `/9fit/login`) e redirecionamento por papel para `/9fit/os`.
- [x] Início, Train, Hub e Perfil têm rotas protegidas, navegação inferior e estados de carregamento/erro.
- [x] O Hub adia o gráfico 3D; Início adia modais e histórico. O bundle foi compilado em produção.
- [x] Contexto diário compartilhado, eventos de atualização agrupados e conteúdo anterior preservado durante refresh.
- [x] Testes de login, pagamento, sessão, prescrição e atualização durante treino passaram.
- [x] A conferência inicial da sessão mostra uma abertura com marca e estado legível.
- [ ] Validar visualmente no celular com uma conta de demonstração, inclusive rede lenta e sessão retomada.

## Professor NINE CORE

- [x] `/app` e módulos usam `PrivateRoute` e `AppLayout`; o layout exige papel profissional.
- [x] Menu diário e grupos de treinamento, análise, conteúdo e ferramentas apontam para rotas registradas.
- [x] Testes de sessão e provisão profissional e integração CORE passaram.
- [x] Tela de espera da rota profissional segue a direção visual NINE CORE.
- [ ] Validar no navegador de apresentação a seleção de aluno, planejamento, prescrição, envio e histórico realizado com dados de demonstração.

## Admin e operação

- [x] Monetização, assinaturas de alunos e configuração de webhook exigem admin ou super admin na rota.
- [x] Estados de falha oferecem nova tentativa ou saída; build e typecheck passam.
- [ ] Conferir credenciais, conexão e serviços externos no ambiente publicado sem modificar dados reais.

## Gates de release

- [x] Testes gerais: 167/167.
- [x] Testes de integração CORE: 7/7.
- [x] Typecheck e build de produção.
- [x] ESLint sem erros; há 83 avisos preexistentes.
- [x] Publicação inicial confirmada pelo novo pacote NINE CORE servido em produção.
- [x] Rotas públicas `/`, `/sales`, `/9fit/login`, `/app` e `/9fit/os` responderam HTTP 200.
- [ ] Confirmar o próximo pacote de refinamentos em produção após o novo deploy.

Este checklist distingue verificações no código de QA visual/autenticado. Nenhum dado real de aluno deve ser alterado para teste.

## Revisão fina dos pontos de acesso

| Persona | Entrada → primeira ação útil | Cliques após entrar | Estado alternativo |
| --- | --- | ---: | --- |
| Visitante | `/` → planos ou `/sales` | 1 | Login e suporte visíveis |
| Aluno | `/9fit/os` → Train, Hub ou Perfil pela barra inferior | 1 | Acesso, contexto e ciclo mostram espera, erro ou nova tentativa |
| Professor | `/app` → revisões do dia ou Alunos pelo menu | 1 | Carteira e contexto do aluno preservam erro e nova tentativa |
| Admin | `/app` → grupo de ferramentas ou monetização | 2–3 | Rotas restritas devolvem a pessoa à área do papel correto |

**Regra dos três cliques:** as tarefas primárias devem começar em até três ações a partir da página inicial da persona. Busca, seleção de aluno, escolha de módulo ou confirmação fazem parte da contagem; preencher formulário não é contado como navegação. A atribuição completa de uma prescrição continua exigindo validação autenticada com dados de demonstração.

**Regra do splash:** a marca acompanha apenas a inicialização real. Não há espera artificial no fluxo publicado; `BrandSplash.tsx` é legado e não está montado. Navegar entre páginas usa estado de rota, e atualizar dados deve manter o conteúdo anterior quando disponível. Erro de leitura deve oferecer nova tentativa no mesmo contexto.

### Achados e correções desta revisão

- [x] Login móvel prioriza o formulário; a apresentação editorial completa fica no desktop.
- [x] Falha de login ou cadastro aparece junto ao formulário, preservando os campos preenchidos.
- [x] Sessão criada com falha ao descobrir destino apresenta nova tentativa e saída, sem repetir o formulário.
- [x] Login e entrada de cliente leem a mesma identidade canônica e normalizam papéis com um helper.
- [x] Botão Voltar respeita a área segura superior em dispositivos com notch.
- [x] Verificação de acesso pago tem um estado de espera legível dentro do app.
- [ ] Confirmar em iPhone e Android de demonstração as larguras de 320–430 px, teclado aberto, notch e barra inferior.
- [ ] Percorrer com contas de demonstração aluno com acesso, aluno sem acesso, professor e admin, inclusive erro de rede e sessão retomada.
