-- Encarte Studio: banco da plataforma (Fase 1)
-- Rode uma vez no Supabase: SQL Editor > New query > colar este arquivo > Run.
-- Pode rodar de novo sem problema (só cria o que falta).

create extension if not exists pg_trgm;

-- ---------- lojas e quem pode entrar nelas ----------
create table if not exists public.lojas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 1 and 80),
  dados jsonb not null default '{}'::jsonb,          -- logotipo, cor, contato, endereço, pagamentos
  criado_em timestamptz not null default now()
);

create table if not exists public.membros (
  loja_id uuid not null references public.lojas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  papel text not null default 'editor' check (papel in ('dono', 'editor')),
  criado_em timestamptz not null default now(),
  primary key (loja_id, user_id)
);
create index if not exists membros_user_idx on public.membros(user_id);

-- true se o usuário logado faz parte da loja
create or replace function public.e_membro(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros m where m.loja_id = l and m.user_id = auth.uid());
$$;
create or replace function public.e_dono(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros m where m.loja_id = l and m.user_id = auth.uid() and m.papel = 'dono');
$$;

-- cria a loja e coloca quem chamou como dono (usado no primeiro login)
create or replace function public.criar_loja(nome text) returns uuid
language plpgsql security definer set search_path = public as $$
declare novo uuid;
begin
  if auth.uid() is null then raise exception 'precisa estar logado'; end if;
  insert into public.lojas(nome) values (coalesce(nullif(trim(nome), ''), 'Minha loja')) returning id into novo;
  insert into public.membros(loja_id, user_id, papel) values (novo, auth.uid(), 'dono');
  return novo;
end $$;
revoke all on function public.criar_loja(text) from public, anon;
grant execute on function public.criar_loja(text) to authenticated;

-- ---------- catálogo comum (28 mil produtos) ----------
create table if not exists public.catalogo_produtos (
  ean text primary key,
  nome text not null,
  marca text not null default '',
  peso text not null default '',
  categoria text not null default '',
  foto text not null default '',                       -- caminho no armazenamento de fotos (R2)
  busca text generated always as (lower(nome || ' ' || marca || ' ' || peso)) stored
);
create index if not exists catalogo_busca_trgm on public.catalogo_produtos using gin (busca gin_trgm_ops);

-- endpoint de busca: POST /rest/v1/rpc/buscar_catalogo {"q": "coca 2l", "limite": 20}
create or replace function public.buscar_catalogo(q text, limite int default 20)
returns setof public.catalogo_produtos
language sql stable set search_path = public as $$
  select c.* from public.catalogo_produtos c
  where c.ean = trim(q) or c.busca % lower(q) or c.busca like '%' || lower(trim(q)) || '%'
  order by (c.ean = trim(q)) desc, similarity(c.busca, lower(q)) desc
  limit least(greatest(limite, 1), 50);
$$;

-- ---------- dados de cada loja ----------
create table if not exists public.produtos_loja (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas(id) on delete cascade,
  ean text references public.catalogo_produtos(ean) on delete set null,
  nome text not null,
  marca text not null default '',
  unidade text not null default '',
  foto text not null default '',
  criado_em timestamptz not null default now()
);
create index if not exists produtos_loja_idx on public.produtos_loja(loja_id);

create table if not exists public.artes (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid references public.lojas(id) on delete cascade,   -- vazio = arte da plataforma, para todos
  nome text not null,
  formato text not null default 'Feed',               -- Feed, Story, A4, Banner...
  url text not null,
  largura int, altura int,
  areas jsonb not null default '[]'::jsonb,           -- áreas livres já detectadas
  criado_em timestamptz not null default now()
);
create index if not exists artes_loja_idx on public.artes(loja_id);

create table if not exists public.campanhas (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas(id) on delete cascade,
  titulo text not null default 'Ofertas da semana',
  inicio date, fim date,
  ofertas jsonb not null default '[]'::jsonb,         -- [{nome, unidade, de, por, destaque, ean}]
  criado_em timestamptz not null default now()
);
create index if not exists campanhas_loja_idx on public.campanhas(loja_id);

create table if not exists public.encartes (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas(id) on delete cascade,
  campanha_id uuid references public.campanhas(id) on delete set null,
  nome text not null default 'Encarte sem nome' check (char_length(nome) between 1 and 120),
  dados jsonb not null,                               -- o mesmo conteúdo do "Salvar projeto"
  criado_por uuid references auth.users(id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists encartes_loja_idx on public.encartes(loja_id, atualizado_em desc);

create or replace function public.tocar_atualizado() returns trigger language plpgsql as $$
begin new.atualizado_em = now(); return new; end $$;
drop trigger if exists encartes_atualizado on public.encartes;
create trigger encartes_atualizado before update on public.encartes
  for each row execute function public.tocar_atualizado();

create table if not exists public.exportacoes (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas(id) on delete cascade,
  encarte_id uuid references public.encartes(id) on delete cascade,
  url text not null,
  codigo_publico text unique,                         -- para o link público (Fase 2)
  criado_em timestamptz not null default now()
);

-- ---------- regras de acesso: cada loja só vê o que é dela ----------
alter table public.lojas enable row level security;
alter table public.membros enable row level security;
alter table public.catalogo_produtos enable row level security;
alter table public.produtos_loja enable row level security;
alter table public.artes enable row level security;
alter table public.campanhas enable row level security;
alter table public.encartes enable row level security;
alter table public.exportacoes enable row level security;

drop policy if exists lojas_ler on public.lojas;
create policy lojas_ler on public.lojas for select to authenticated using (public.e_membro(id));
drop policy if exists lojas_editar on public.lojas;
create policy lojas_editar on public.lojas for update to authenticated using (public.e_dono(id)) with check (public.e_dono(id));

drop policy if exists membros_ler on public.membros;
create policy membros_ler on public.membros for select to authenticated using (user_id = auth.uid() or public.e_membro(loja_id));
drop policy if exists membros_dono on public.membros;
create policy membros_dono on public.membros for all to authenticated using (public.e_dono(loja_id)) with check (public.e_dono(loja_id));

drop policy if exists catalogo_ler on public.catalogo_produtos;
create policy catalogo_ler on public.catalogo_produtos for select to anon, authenticated using (true);

drop policy if exists artes_ler on public.artes;
create policy artes_ler on public.artes for select to authenticated using (loja_id is null or public.e_membro(loja_id));
drop policy if exists artes_escrever on public.artes;
create policy artes_escrever on public.artes for all to authenticated using (public.e_membro(loja_id)) with check (public.e_membro(loja_id));

do $$ declare t text; begin
  foreach t in array array['produtos_loja', 'campanhas', 'encartes', 'exportacoes'] loop
    execute format('drop policy if exists %1$s_membros on public.%1$s', t);
    execute format('create policy %1$s_membros on public.%1$s for all to authenticated using (public.e_membro(loja_id)) with check (public.e_membro(loja_id))', t);
  end loop;
end $$;

-- ---------- arquivos da loja (logotipo, artes, fotos próprias) ----------
-- Pasta = id da loja. Leitura pública (o PNG exportado precisa ler a imagem); os nomes são códigos longos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('arquivos', 'arquivos', true, 15728640, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists arquivos_enviar on storage.objects;
create policy arquivos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'arquivos' and public.e_membro(((storage.foldername(name))[1])::uuid));
drop policy if exists arquivos_trocar on storage.objects;
create policy arquivos_trocar on storage.objects for update to authenticated
  using (bucket_id = 'arquivos' and public.e_membro(((storage.foldername(name))[1])::uuid));
drop policy if exists arquivos_apagar on storage.objects;
create policy arquivos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'arquivos' and public.e_membro(((storage.foldername(name))[1])::uuid));
