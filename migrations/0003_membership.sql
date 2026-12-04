create table if not exists memberships (
  user_id text primary key,
  plan text not null default 'free',
  status text not null default 'free',
  billing_interval text,
  stripe_customer_id text,
  stripe_subscription_id text,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists memberships_customer_idx on memberships (stripe_customer_id);
create index if not exists memberships_subscription_idx on memberships (stripe_subscription_id);

create table if not exists billing_events (
  id text primary key,
  created_at timestamptz not null default now()
);
