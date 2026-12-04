create table if not exists profiles (
  user_id text primary key,
  goal text not null default '',
  age_range text not null default '',
  sex text not null default '',
  height_text text not null default '',
  weight_text text not null default '',
  activity text not null default '',
  disclaimer_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists checkins (
  id text primary key,
  user_id text not null,
  created_at timestamptz not null default now(),
  goal text not null,
  fatigue text not null,
  hydration text not null,
  posture text not null,
  recovery text not null,
  readiness integer not null,
  delta integer,
  summary text not null,
  suggestions text not null,
  diet_focus text not null,
  meals text not null,
  training_note text not null,
  session_json text not null,
  recovery_note text not null,
  supplies text not null,
  camera_note text,
  self_report text not null,
  used_camera boolean not null default false,
  actions_done text not null default '[]',
  source text not null
);

create index if not exists checkins_user_created_idx on checkins (user_id, created_at desc);
