create table games (
  id bigint generated always as identity primary key,
  status text not null default 'playing' check (status in ('playing','done')),
  round int not null default 1,
  tiebreak_ids bigint[],
  tie_kept boolean not null default false
);
create table teams (
  id bigint generated always as identity primary key,
  game_id bigint not null references games on delete cascade,
  name text not null check (length(trim(name)) between 1 and 30)
);
create unique index on teams (game_id, lower(name));
create table scores (
  id bigint generated always as identity primary key,
  game_id bigint not null references games on delete cascade,
  team_id bigint not null references teams on delete cascade,
  round int not null,
  points int not null check (points <> 0)
);
-- Everyone can view; only a signed-in scorekeeper can change anything.
do $$ declare t text; begin
  foreach t in array array['games','teams','scores'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy view_all on %I for select using (true)', t);
    execute format('create policy keeper_write on %I for all to authenticated using (true) with check (true)', t);
    execute format('grant select on %I to anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
  end loop;
end $$;
