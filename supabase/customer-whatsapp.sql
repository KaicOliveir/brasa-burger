-- Preserva pedidos antigos sem telefone; novos pedidos exigem WhatsApp válido.
alter table public.orders add column customer_whatsapp text
  check (customer_whatsapp is null or customer_whatsapp ~ '^55[1-9][0-9][0-9]{8,9}$');
grant insert (customer_whatsapp) on public.orders to anon, authenticated;
alter policy orders_public_insert on public.orders
  with check (status='recebido' and customer_whatsapp is not null);
