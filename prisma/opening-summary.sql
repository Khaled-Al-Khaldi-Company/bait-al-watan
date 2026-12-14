alter table investment.asset add column if not exists wallet_project text references public."Project"(id);

create table if not exists investment.opening_summary(
 partner text primary key references public."User"(id), pct numeric(5,2) not null check(pct>0 and pct<=100),
 funding numeric(15,2) not null, advances numeric(15,2) not null, wallets numeric(15,2) not null,
 fees numeric(15,2) not null, expenses numeric(15,2) not null, pending numeric(15,2) not null,
 as_of date not null,check(funding=advances+wallets+fees+expenses+pending));
alter table investment.opening_summary enable row level security;
revoke all on investment.opening_summary from anon,authenticated,public;

