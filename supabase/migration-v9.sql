-- ============================================================
-- 升级脚本 v9：论坛版块（帖子 + 回复）
-- Supabase 控制台 → SQL Editor → New query → 粘贴全文 → Run
-- 可重复执行（IF NOT EXISTS），不影响现有数据
-- 全新安装请用 supabase/schema.sql
-- ============================================================

create extension if not exists pgcrypto;

-- 1) 论坛帖子表
create table if not exists public.forum_posts (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.users(id) on delete cascade,
  owner_name   text not null,
  title        text not null,
  content      text not null default '',
  reply_count  integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists forum_posts_created_idx on public.forum_posts (created_at desc);
create index if not exists forum_posts_user_idx on public.forum_posts (user_id);

alter table public.forum_posts enable row level security;
grant select on table public.forum_posts to anon, authenticated;
revoke insert, update, delete on table public.forum_posts from anon, authenticated;
drop policy if exists forum_posts_read on public.forum_posts;
create policy forum_posts_read on public.forum_posts for select to anon, authenticated using (true);

-- 2) 论坛回复表：删除帖子时级联删除其下所有回复
create table if not exists public.forum_replies (
  id         bigint generated always as identity primary key,
  post_id    bigint not null references public.forum_posts(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  author_name text not null,
  content    text not null,
  created_at timestamptz not null default now()
);
create index if not exists forum_replies_post_idx on public.forum_replies (post_id, created_at);
create index if not exists forum_replies_user_idx on public.forum_replies (user_id);

alter table public.forum_replies enable row level security;
grant select on table public.forum_replies to anon, authenticated;
revoke insert, update, delete on table public.forum_replies from anon, authenticated;
drop policy if exists forum_replies_read on public.forum_replies;
create policy forum_replies_read on public.forum_replies for select to anon, authenticated using (true);

-- 3) 维护 reply_count 的触发器：新增/删除回复时自动更新帖子的回复数
create or replace function public.forum_replies_count_trigger() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    update public.forum_posts set reply_count = reply_count + 1 where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.forum_posts set reply_count = greatest(0, reply_count - 1) where id = old.post_id;
    return old;
  end if;
  return null;
end;
$$ language plpgsql security definer;

drop trigger if exists forum_replies_count on public.forum_replies;
create trigger forum_replies_count
after insert or delete on public.forum_replies
for each row execute function public.forum_replies_count_trigger();
