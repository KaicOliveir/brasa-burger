# Brasa Burger — cardápio digital e gestão

Projeto demonstrativo em HTML, CSS e JavaScript, com Supabase (PostgreSQL, Auth e Realtime). O site continua compatível com Netlify e outros hosts estáticos.

## Visualizar e editar
- Clone o repositório e abra a pasta no VS Code.
- Use a extensão Live Server para abrir `index.html`; o painel fica em `/admin/`.
- `config.js`: taxa de entrega padrão. O número de teste previamente configurado não é utilizado no novo checkout.
- `backend-config.js`: URL e chave **publicável** do Supabase. Nunca coloque a chave secreta/service role no frontend.
- `admin/`: autenticação, pedidos, catálogo e configurações da loja.
- `assets/menu.png`: fotos ilustrativas em grade 3 × 3; o painel permite selecionar uma dessas fotos ou enviar fotos próprias (JPG, PNG, WebP, até 5 MB). As imagens próprias são armazenadas no bucket público `product-images` do Supabase, com envio restrito aos administradores. Fotos anteriores não são apagadas automaticamente.
- `supabase/schema.sql`: esquema inicial do banco, políticas de acesso, cálculos, dados demonstrativos e Realtime. Já aplicado no projeto Brasa Burger; não execute novamente nesse projeto. Para uma instalação nova, aplique também `supabase/customer-whatsapp.sql` `supabase/product-images.sql` `supabase/product-categories.sql` e `supabase/product-delete.sql` após o esquema inicial.

## Acesso administrativo
No painel do Supabase, em Authentication > Users, crie uma conta com e-mail e senha escolhida privadamente. Um gestor autorizado do banco deve inserir o UUID da conta em `public.admin_users`. Não existe cadastro público de administradores. A senha não pertence ao repositório.

## Fluxo do pedido
O cardápio consulta produtos ativos, adicionais e taxa de entrega no banco. O pedido é registrado diretamente, com o valor recalculado pelo servidor e WhatsApp obrigatório do cliente. A confirmação só aparece após o registro; no painel o estabelecimento pode abrir uma conversa com o cliente pelo WhatsApp. O painel recebe atualizações em tempo real, com atualização periódica de segurança, e exibe até os 200 pedidos mais recentes. Se a conexão falhar, o carrinho é mantido para nova tentativa; não há redirecionamento automático para WhatsApp. Nenhum pagamento é processado no site. O ambiente é demonstrativo: antes da produção, adote proteção contra spam/abuso no checkout e política de privacidade/retenção.

Categorias próprias: no cadastro de produto escolha “+ Nova categoria” e informe um nome de 2 a 40 caracteres. As categorias são derivadas dos produtos cadastrados e aparecem no cardápio quando houver itens ativos. Os adicionais atuais continuam disponíveis apenas para Hambúrgueres e Combos.

Exclusão de produtos: apenas administradores podem excluir, com confirmação no painel. Os pedidos anteriores guardam as informações dos itens e são preservados; imagens enviadas anteriormente não são apagadas automaticamente.
