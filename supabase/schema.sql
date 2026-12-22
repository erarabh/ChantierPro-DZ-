-- ============================================================
-- ChantierPro DZ — Schéma Supabase (PostgreSQL + Storage)
-- À exécuter dans l'éditeur SQL de votre projet Supabase.
-- ============================================================

create extension if not exists pgcrypto;

-- 1. Table des utilisateurs (Artisan, Particulier, Super Admin)
create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  phone text not null,
  password_hash text not null,
  role text not null check (role in ('artisan', 'particulier', 'super_admin')),
  subscription_status text not null default 'free_test'
    check (subscription_status in ('free_test', 'pending_verification', 'active_pro', 'expired')),
  plan_code text,
  full_name text,
  specialty text,
  wilaya text,
  avatar_url text,
  bio text,
  expires_at text,
  activated_at text,
  activated_by text
);

create index if not exists idx_app_users_role on public.app_users (role);
create index if not exists idx_app_users_status on public.app_users (subscription_status);

-- 2. Table des preuves / demandes de paiement CCP & BaridiMob
create table if not exists public.ccp_payments (
  id text primary key,
  user_id uuid not null references public.app_users(id) on delete cascade,
  username text not null,
  user_name text,
  user_phone text not null,
  user_email text,
  plan_days text not null,
  amount_dzd integer not null,
  ccp_reference text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  admin_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists idx_ccp_payments_status on public.ccp_payments (status);
create index if not exists idx_ccp_payments_user_id on public.ccp_payments (user_id);

-- 3. Table des réalisations portfolio (photos stockées dans le bucket "portfolios")
create table if not exists public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.app_users(id) on delete cascade,
  title text not null,
  category text not null
    check (category in ('plumbing', 'electricity', 'painting', 'tiling', 'masonry')),
  wilaya text,
  description text not null default '',
  image_url text not null,
  storage_path text,
  before_after text not null default 'finished'
    check (before_after in ('finished', 'before', 'after')),
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_portfolio_items_artisan on public.portfolio_items (artisan_id);

-- 4. Table des espaces de travail artisan (clients, devis, chantiers, paiements, catalogue)
create table if not exists public.artisan_workspaces (
  artisan_id uuid primary key references public.app_users(id) on delete cascade,
  workspace_data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 5. Table des demandes de devis clients (leads)
create table if not exists public.lead_requests (
  id text primary key,
  artisan_id uuid references public.app_users(id) on delete set null,
  artisan_name text,
  client_user_id uuid references public.app_users(id) on delete set null,
  client_name text not null,
  client_phone text not null,
  specialty text not null,
  city text not null,
  description text not null,
  status text not null default 'new'
    check (status in ('new', 'contacted', 'closed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_lead_requests_artisan on public.lead_requests (artisan_id);
create index if not exists idx_lead_requests_status on public.lead_requests (status);

-- 6. Bucket Storage public "portfolios" (limite <= 512 Ko, WebP/JPEG/PNG)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'portfolios',
  'portfolios',
  true,
  524288,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set
  public = true,
  file_size_limit = 524288,
  allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

-- Politiques Storage de base pour le bucket "portfolios"
drop policy if exists "portfolios_public_read" on storage.objects;
create policy "portfolios_public_read"
  on storage.objects for select
  using (bucket_id = 'portfolios');

drop policy if exists "portfolios_public_upload" on storage.objects;
create policy "portfolios_public_upload"
  on storage.objects for insert
  with check (bucket_id = 'portfolios');

drop policy if exists "portfolios_public_update" on storage.objects;
create policy "portfolios_public_update"
  on storage.objects for update
  using (bucket_id = 'portfolios');

drop policy if exists "portfolios_public_delete" on storage.objects;
create policy "portfolios_public_delete"
  on storage.objects for delete
  using (bucket_id = 'portfolios');

-- ============================================================
-- Politiques RLS de base (adapter avec Supabase Auth / JWT en production)
-- ============================================================
alter table public.app_users enable row level security;
alter table public.ccp_payments enable row level security;
alter table public.portfolio_items enable row level security;
alter table public.artisan_workspaces enable row level security;
alter table public.lead_requests enable row level security;

drop policy if exists "app_users_anon_all" on public.app_users;
create policy "app_users_anon_all" on public.app_users for all using (true) with check (true);

drop policy if exists "ccp_payments_anon_all" on public.ccp_payments;
create policy "ccp_payments_anon_all" on public.ccp_payments for all using (true) with check (true);

drop policy if exists "portfolio_items_anon_all" on public.portfolio_items;
create policy "portfolio_items_anon_all" on public.portfolio_items for all using (true) with check (true);

drop policy if exists "artisan_workspaces_anon_all" on public.artisan_workspaces;
create policy "artisan_workspaces_anon_all" on public.artisan_workspaces for all using (true) with check (true);

drop policy if exists "lead_requests_anon_all" on public.lead_requests;
create policy "lead_requests_anon_all" on public.lead_requests for all using (true) with check (true);

-- ============================================================
-- Exemple : créer le compte Super Admin (Rabeh / 0554889458)
-- Remplacez <VOTRE_MOT_DE_PASSE> avant d'exécuter :
--
-- with cfg as (
--   select encode(gen_random_bytes(16), 'hex') as salt,
--          '<VOTRE_MOT_DE_PASSE>'::text as pwd
-- )
-- insert into public.app_users (
--   username, phone, password_hash, role, subscription_status, plan_code, full_name, activated_at, activated_by
-- )
-- select
--   'Rabeh',
--   '0554889458',
--   'sha256$' || salt || '$' || encode(digest(salt || ':' || pwd, 'sha256'), 'hex'),
--   'super_admin',
--   'active_pro',
--   'unlimited',
--   'Rabeh (Super Admin)',
--   to_char(now(), 'YYYY-MM-DD'),
--   'system'
-- from cfg
-- on conflict (username) do nothing;
-- ============================================================
