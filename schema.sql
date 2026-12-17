-- Run this in Supabase > SQL Editor
create table profiles (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  full_name text not null,
  tagline text, bio text, email text, phone text,
  avatar_url text,
  gallery jsonb not null default '[]',
  links jsonb not null default '[]',
  edit_pin_hash text not null,
  scan_count int not null default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create table scan_logs (
  id bigserial primary key,
  profile_id uuid references profiles(id) on delete cascade,
  scanned_at timestamptz default now()
);
alter table profiles enable row level security;  -- no policies: only our server (service key) can touch the tables
alter table scan_logs enable row level security;
insert into storage.buckets (id, name, public) values ('profile-images','profile-images',true) on conflict do nothing;
