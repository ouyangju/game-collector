"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  ForumPost, ForumRepliesResponse, ForumResponse, ForumReply, SessionUser,
} from "@/lib/types";
import RichText from "@/lib/richtext";
import RichTextEditor from "./RichTextEditor";
import UserAvatar from "./UserAvatar";

type Props = {
  me: SessionUser | null;
  admin: boolean;
  onLogin: () => void;
  onOpenProfile: (userId: string) => void;
};

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

/** 发帖弹窗 */
function NewPostDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const submit = async () => {
    if (!title.trim()) { setMsg("请填写标题"); return; }
    if (!content.trim()) { setMsg("请填写正文"); return; }
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/forum", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "发帖失败");
      onCreated();
      onClose();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "发帖失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-3 backdrop-blur-sm sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-butter-2 bg-cream p-5 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-medium">📝 发起新话题</h3>
          <button type="button" onClick={onClose} aria-label="关闭" className="rounded-lg px-2 py-1 text-muted hover:bg-butter/30 hover:text-ink">✕</button>
        </div>
        <label className="mt-4 block text-sm font-medium">标题</label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="给你的话题起个标题…" className="input mt-2" />
        <label className="mt-4 block text-sm font-medium">正文</label>
        <RichTextEditor
          value={content}
          onChange={setContent}
          maxLength={5000}
          rows={9}
          textareaClassName="min-h-[200px] sm:min-h-[280px]"
          placeholder="说说你的想法…支持剧透黑框等格式"
        />
        {msg ? <p className="mt-2 text-xs text-red-600">{msg}</p> : null}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">取消</button>
          <button type="button" onClick={() => void submit()} disabled={busy} className="btn">{busy ? "发布中…" : "发布话题"}</button>
        </div>
      </div>
    </div>
  );
}

/** 帖子详情弹窗：正文 + 回复列表 + 回复输入 */
function PostDetailDialog({
  postId, me, admin, onClose, onOpenProfile, onChanged,
}: {
  postId: number;
  me: SessionUser | null;
  admin: boolean;
  onClose: () => void;
  onOpenProfile: (userId: string) => void;
  onChanged: () => void;
}) {
  const [data, setData] = useState<ForumRepliesResponse | null>(null);
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch(`/api/forum/replies?post_id=${postId}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "读取失败");
      setData(json as ForumRepliesResponse);
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取失败");
    }
  }, [postId]);

  useEffect(() => { void load(); }, [load]);

  const sendReply = async () => {
    if (!me) { setMsg("请先登录再回复"); return; }
    if (!reply.trim()) { setMsg("回复内容不能为空"); return; }
    setSending(true);
    setMsg("");
    try {
      const res = await fetch("/api/forum/replies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ post_id: postId, content: reply }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "回复失败");
      setReply("");
      await load();
      onChanged();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "回复失败");
    } finally {
      setSending(false);
    }
  };

  const delReply = async (r: ForumReply) => {
    if (!confirm("确定删除这条回复吗？")) return;
    const res = await fetch(`/api/forum/replies?id=${r.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) { alert(json.error || "删除失败"); return; }
    await load();
    onChanged();
  };

  const delPost = async () => {
    if (!confirm("确定删除这个话题吗？其下所有回复也会一起删除，且不可恢复。")) return;
    const res = await fetch(`/api/forum?id=${postId}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) { alert(json.error || "删除失败"); return; }
    onChanged();
    onClose();
  };

  const post = data?.post;
  const isPostOwner = me && post ? me.id === post.user_id : false;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-3 backdrop-blur-sm sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-butter-2 bg-cream shadow-2xl">
        <div className="flex items-center justify-between border-b border-butter-2 px-4 py-3 sm:px-5">
          <h3 className="text-base font-medium">💬 话题详情</h3>
          <button type="button" onClick={onClose} aria-label="关闭" className="rounded-lg px-2 py-1 text-muted hover:bg-butter/30 hover:text-ink">✕</button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          {!data && !error ? <div className="flex justify-center py-12 text-muted"><span className="spinner" /></div> : null}
          {post ? (
            <>
              <article className="rounded-xl border border-butter-2 bg-white/80 p-4">
                <div className="flex items-center gap-2.5">
                  <UserAvatar name={post.owner_name} avatar={post.avatar} size={36} onClick={() => onOpenProfile(post.user_id)} />
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => onOpenProfile(post.user_id)} className="block truncate text-sm font-medium hover:text-primary-dark hover:underline">{post.owner_name}</button>
                    <div className="text-[11px] text-muted">{timeLabel(post.created_at)}</div>
                  </div>
                  {(isPostOwner || admin) ? (
                    <button type="button" onClick={() => void delPost()} className="shrink-0 rounded-lg px-2 py-1 text-xs text-muted hover:bg-red-50 hover:text-red-600">删除</button>
                  ) : null}
                </div>
                <h2 className="mt-3 text-lg font-medium leading-snug">{post.title}</h2>
                <div className="thought-box mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">
                  <RichText text={post.content} />
                </div>
              </article>

              <div className="mb-2 mt-5 flex items-center gap-2 text-sm font-medium">
                <span>回复</span>
                <span className="rounded-full bg-butter/40 px-2 py-0.5 text-xs text-primary-dark">{data?.items.length || 0}</span>
              </div>
              {data && data.items.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">还没有人回复，来抢沙发吧～</p>
              ) : (
                <div className="space-y-2">
                  {data?.items.map((r) => {
                    const mine = me ? me.id === r.user_id : false;
                    return (
                      <div key={r.id} className="rounded-xl border border-butter-2 bg-white/70 p-3">
                        <div className="flex items-center gap-2">
                          <UserAvatar name={r.author_name} avatar={r.avatar} size={28} onClick={() => onOpenProfile(r.user_id)} />
                          <button type="button" onClick={() => onOpenProfile(r.user_id)} className="truncate text-xs font-medium hover:text-primary-dark hover:underline">{r.author_name}</button>
                          {mine ? <span className="rounded-full bg-butter/40 px-1.5 py-0.5 text-[10px] text-primary-dark">我</span> : null}
                          <span className="ml-auto shrink-0 text-[11px] text-muted">{timeLabel(r.created_at)}</span>
                          {(mine || admin) ? (
                            <button type="button" onClick={() => void delReply(r)} className="shrink-0 text-[11px] text-muted hover:text-red-600">删除</button>
                          ) : null}
                        </div>
                        <div className="thought-box mt-1.5 break-words text-sm leading-relaxed text-ink">
                          <RichText text={r.content} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : null}
        </div>

        <div className="border-t border-butter-2 bg-white/60 p-3 sm:p-4">
          <RichTextEditor
            value={reply}
            onChange={setReply}
            maxLength={3000}
            rows={3}
            placeholder={me ? "写下你的回复…（支持剧透黑框，Ctrl/⌘ + Enter 发送）" : "请先登录再回复"}
            onSubmitShortcut={() => void sendReply()}
          />
          {msg ? <p className="mt-1 text-xs text-red-600">{msg}</p> : null}
          <div className="mt-2 flex justify-end">
            <button type="button" onClick={() => void sendReply()} disabled={sending} className="btn px-5">{sending ? "发送中…" : "发送回复"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 论坛主面板：帖子列表 + 分页 */
export default function ForumPanel({ me, admin, onLogin, onOpenProfile }: Props) {
  const [data, setData] = useState<ForumResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [openPost, setOpenPost] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/forum?page=${page}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "读取失败");
      setData(json as ForumResponse);
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取失败");
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { void load(); }, [load]);

  const goPage = (n: number) => {
    setPage(Math.max(1, Math.min(n, data?.totalPages || 1)));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="fadein space-y-5">
      <section className="card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium">💬 论坛</h2>
            <p className="mt-1 text-xs text-muted">发起话题，和大家聊聊游戏与日常</p>
          </div>
          <button type="button" onClick={() => { if (!me) { onLogin(); return; } setNewOpen(true); }} className="btn w-full sm:w-auto">＋ 发起话题</button>
        </div>
      </section>

      {error ? (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">读取失败：{error}</div>
      ) : null}

      {loading ? (
        <div className="grid place-items-center py-16 text-muted"><span className="spinner" /></div>
      ) : data && data.items.length === 0 ? (
        <div className="card grid place-items-center gap-2 py-16 text-center text-muted">
          <div className="text-4xl">💬</div>
          <p className="text-sm">还没有话题，来发起第一个吧！</p>
        </div>
      ) : (
        <div className="space-y-3">
          {data?.items.map((p) => (
            <article key={p.id} className="card p-4 transition hover:border-primary/50 sm:p-5">
              <button type="button" onClick={() => setOpenPost(p.id)} className="block w-full text-left">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-base font-medium leading-snug hover:text-primary-dark">{p.title}</h3>
                  <span className="shrink-0 rounded-full bg-butter/40 px-2 py-0.5 text-[11px] text-primary-dark">{p.reply_count} 回复</span>
                </div>
                <p className="thought-box mt-2 line-clamp-2 break-words text-sm leading-relaxed text-muted">
                  <RichText text={p.content} />
                </p>
              </button>
              <div className="mt-3 flex items-center gap-2 border-t border-butter-2 pt-3">
                <UserAvatar name={p.owner_name} avatar={p.avatar} size={26} onClick={() => onOpenProfile(p.user_id)} />
                <button type="button" onClick={() => onOpenProfile(p.user_id)} className="truncate text-xs text-muted hover:text-primary-dark hover:underline">{p.owner_name}</button>
                <span className="text-[11px] text-muted">· {timeLabel(p.created_at)}</span>
                <button type="button" onClick={() => setOpenPost(p.id)} className="ml-auto shrink-0 text-xs font-medium text-primary-dark hover:underline">查看话题 →</button>
              </div>
            </article>
          ))}
        </div>
      )}

      {data && data.totalPages > 1 ? (
        <div className="flex items-center justify-center gap-2 py-2">
          <button type="button" onClick={() => goPage(page - 1)} disabled={page <= 1} className="btn-ghost px-3 py-1.5 text-xs disabled:opacity-40">上一页</button>
          <span className="text-sm text-muted">{page} / {data.totalPages}</span>
          <button type="button" onClick={() => goPage(page + 1)} disabled={page >= data.totalPages} className="btn-ghost px-3 py-1.5 text-xs disabled:opacity-40">下一页</button>
        </div>
      ) : null}

      {newOpen ? <NewPostDialog onClose={() => setNewOpen(false)} onCreated={() => { setPage(1); void load(); }} /> : null}
      {openPost !== null ? (
        <PostDetailDialog
          postId={openPost}
          me={me}
          admin={admin}
          onClose={() => setOpenPost(null)}
          onOpenProfile={onOpenProfile}
          onChanged={() => void load()}
        />
      ) : null}
    </div>
  );
}
