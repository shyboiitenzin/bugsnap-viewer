-- Optional: the API creates this automatically. Run it in the Neon SQL editor if you prefer.
create table if not exists reports (
  id uuid primary key,
  created_at timestamptz not null default now(),
  description text,
  kind text not null,
  file_path text,
  page_url text,
  meta jsonb not null default '{}'::jsonb
);
