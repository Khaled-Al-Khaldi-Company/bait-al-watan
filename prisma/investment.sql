create schema if not exists investment;
revoke all on schema investment from public, anon, authenticated;
create table if not exists investment.asset(
 project_id text primary key references public."Project"(id) on delete restrict,
 label text not null check (length(trim(label)) between 1 and 120),
 city text not null, area numeric(12,2) check(area>0),
 created_at timestamptz not null default now()
);
create table if not exists investment.event(
 id uuid primary key,
 project_id text not null references investment.asset(project_id) on delete restrict,
 actor text not null references public."User"(id) on delete restrict,
 category text not null check(category in ('STEP','UNIT','OFFER','CONTRACT','NOTE','DECISION')),
 subject text not null check(length(trim(subject)) between 1 and 160),
 detail text not null default '' check(length(detail)<=1500),
 event_date date not null,
 amount_minor bigint check(amount_minor>0),
 currency text check(currency in ('USD','EGP','SAR')),
 stage_id text unique references public."ProjectStage"(id) on delete restrict,
 unit_id uuid, created_at timestamptz not null default now(),
 unique(project_id,id),foreign key(project_id,unit_id) references investment.event(project_id,id),
 check((category in ('CONTRACT','OFFER'))=(amount_minor is not null)),
 check((currency is null)=(amount_minor is null)),
 check((category='CONTRACT')=(stage_id is not null))
);
create unique index if not exists unit_label on investment.event(project_id,lower(trim(subject))) where category='UNIT';
create unique index if not exists one_sale on investment.event(project_id,coalesce(unit_id::text,'land')) where category='CONTRACT';
create index if not exists event_timeline on investment.event(project_id,event_date desc,created_at desc);
alter table investment.asset enable row level security;
alter table investment.event enable row level security;
revoke all on all tables in schema investment from public, anon, authenticated;
insert into investment.asset(project_id,label,city,area) values
('cmod5jeuj000042zaukxdkg4o','القطعة 110 E','التجمع الخامس · الحي السادس',600),
('cmon2ps2i00001hcgd4p5efpo','القطعة 67','العاشر من رمضان',null),
('cmon2kwis0001q27kq99eeb2j','القطعة 70','العاشر من رمضان',null)
on conflict(project_id) do nothing;
