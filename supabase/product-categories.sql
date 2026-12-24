-- Categorias livres, sem alterar os produtos existentes.
alter table public.products
  drop constraint products_category_check,
  add constraint products_category_check check (
    char_length(category) between 2 and 40
    and category = btrim(category)
    and category !~ '[[:cntrl:]]'
    and lower(category) not in ('todos','__new__')
    and category ~ '[[:alnum:]]'
  );
