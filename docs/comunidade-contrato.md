# Comunidade Nine Pro — contrato

A comunidade do aluno é a rota nativa `/9fit/community`, na mesma sessão
Supabase do Nine Pro (SSO por construção: nenhum login próprio, nenhum
token na URL). Feed, publicação, comentários e apoios leem/gravam
`community_posts`, `community_comments` e `community_cheers` com RLS de
autenticado.

O app externo (`ninecomunidade.lovable.app`, antes também citado como
`ninefitcommunity.lovable.app`, morto) não tem SSO com o Nine Pro: abrir
ele entra com a sessão dele, que pode ser outra pessoa. Por isso ele não
é mais porta do aluno — nem embed no Início, nem link na tela da
comunidade. `COMMUNITY_URL` segue só para superfícies administrativas/
ecossistema até decisão de aposentar o app externo.

Se um dia o externo voltar como porta, o contrato mínimo é: mesmo
projeto Supabase ou troca de sessão assinada no servidor, nunca token em
query string, e aceite logado como aluno provando identidade, feed e
fechar/voltar.
