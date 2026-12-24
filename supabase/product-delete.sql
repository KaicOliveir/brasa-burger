-- Somente administradores autorizados podem excluir produtos.
-- Os itens dos pedidos são snapshots em JSON; não dependem do produto original.
grant delete on public.products to authenticated;
create policy products_admin_delete on public.products
  for delete to authenticated using (
    exists(select 1 from public.admin_users a where a.user_id=(select auth.uid()))
  );
