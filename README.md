# Brasa Burger — cardápio digital e gestão

Projeto demonstrativo em HTML, CSS e JavaScript, com Supabase (PostgreSQL, Auth e Realtime). O site continua compatível com Netlify e outros hosts estáticos.

## Visualizar e editar
- Clone o repositório e abra a pasta no VS Code.
- Use a extensão Live Server para abrir `index.html`; o painel fica em `/admin/`.
- `config.js`: número oficial de WhatsApp (55 + DDD + número). O número de teste publicado deve ser substituído antes da operação comercial.
- `backend-config.js`: URL e chave **publicável** do Supabase. Nunca coloque a chave secreta/service role no frontend.
- `admin/`: autenticação, pedidos, catálogo e configurações da loja.
- `assets/menu.png`: fotos ilustrativas em grade 3 × 3; o painel permite selecionar uma dessas fotos.
- `supabase/schema.sql`: esquema inicial do banco, políticas de acesso, cálculos, dados demonstrativos e Realtime. Já aplicado no projeto Brasa Burger; não execute novamente nesse projeto.

## Acesso administrativo
No painel do Supabase, em Authentication > Users, crie uma conta com e-mail e senha escolhida privadamente. Um gestor autorizado do banco deve inserir o UUID da conta em `public.admin_users`. Não existe cadastro público de administradores. A senha não pertence ao repositório.

## Fluxo do pedido
O cardápio consulta produtos ativos, adicionais e taxa de entrega no banco. O pedido é registrado com o valor recalculado pelo servidor antes de abrir o WhatsApp (o cliente ainda precisa enviar a mensagem). O painel recebe atualizações em tempo real, com atualização periódica de segurança, e exibe até os 200 pedidos mais recentes. Se a conexão falhar, o cliente pode confirmar envio somente pelo WhatsApp, sem garantia de registro no painel. Nenhum pagamento é processado no site. O ambiente é demonstrativo: antes da produção, adote proteção contra spam/abuso no checkout e política de privacidade/retenção.
