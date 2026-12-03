"use client";

import { useMemo, useState } from "react";
import type { PublicUser, SessionUser } from "@/lib/types";
import UserAvatar from "./UserAvatar";
import RichText from "@/lib/richtext";

type Props = {
  users: PublicUser[];
  loading: boolean;
  me: SessionUser | null;
  onOpenProfile: (userId: string) => void;
};

/**
 * 用户一览：展示所有已注册用户的头像、用户名、签名，点击可查看其个人主页。
 * 编号按注册时间从 0 递增，与美图卡片上的用户编号一致。
 */
export default function UsersPanel({ users, loading, me, onOpenProfile }: Props) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      [u.nickname, u.username, u.bio].some((v) => String(v || "").toLowerCase().includes(q))
    );
  }, [users, query]);

  return (
    <section className="card fadein p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium">👥 用户一览</h2>
          <p className="mt-1 text-xs text-muted">
            共 {users.length} 位注册群友 · 编号按注册时间从 0 开始，越早越小
          </p>
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索昵称或签名…"
          className="input w-full sm:w-56"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-muted"><span className="spinner" /></div>
      ) : filtered.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted">
          {query ? "没有匹配的群友，换个关键词试试" : "还没有注册用户"}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((u) => {
            const isMe = me ? me.id === u.id : false;
            return (
              <article key={u.id} className="flex flex-col rounded-xl border border-butter-2 bg-white/80 p-3.5 transition hover:border-primary/50 hover:shadow-card">
                <div className="flex items-center gap-3">
                  <UserAvatar name={u.nickname} avatar={u.avatar} size={46} onClick={() => onOpenProfile(u.id)} />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(u.id)}
                      className="block max-w-full truncate text-sm font-medium hover:text-primary-dark hover:underline"
                      title={u.nickname}
                    >
                      {u.nickname}
                      {isMe ? <span className="ml-1.5 rounded-full bg-butter/50 px-1.5 py-0.5 text-[10px] text-primary-dark">我</span> : null}
                    </button>
                    <div className="mt-0.5 text-[11px] text-muted">
                      #{u.no} · @{u.username}
                      {u.role === "admin" ? <span className="ml-1.5 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] text-primary-dark">管理员</span> : null}
                    </div>
                  </div>
                </div>
                <div className="thought-box mt-3 min-h-[38px] rounded-lg bg-cream-2 p-2 text-xs leading-relaxed text-ink/80">
                  {u.bio ? <RichText text={u.bio} /> : <span className="italic text-muted">这个人还没有写签名～</span>}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenProfile(u.id)}
                  className="mt-2 self-end text-[11px] text-primary-dark hover:underline"
                >
                  查看主页 →
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
