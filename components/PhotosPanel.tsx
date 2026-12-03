"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Photo, PhotosResponse, SessionUser } from "@/lib/types";
import { proxiedCover } from "@/lib/img-proxy";
import RichText from "@/lib/richtext";
import RichTextEditor from "./RichTextEditor";
import UserAvatar from "./UserAvatar";
import { compressImage, parseJsonSafe, PICK_MAX_BYTES } from "@/lib/client-utils";

type Props = {
  me: SessionUser | null;
  admin: boolean;
  onLogin: () => void;
  onOpenProfile: (userId: string) => void;
};

const MAX_IMAGES = 20;

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

/** 单张图片：加载失败回退占位；点击可打开大图 */
function PhotoImg({ src, className, onClick }: { src: string; className?: string; onClick?: () => void }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const display = proxiedCover(src) || src;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="查看大图"
      className={`group relative overflow-hidden bg-[#FFF3DA] ${onClick ? "cursor-zoom-in" : "cursor-default"} ${className || ""}`}
    >
      {failed ? (
        <span className="grid h-full w-full place-items-center text-2xl text-primary/25">🖼️</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={display}
          alt="分享的图片"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
        />
      )}
    </button>
  );
}

/** 大图灯箱：查看原图，支持左右切换与键盘操作 */
function Lightbox({ images, index, onIndex, onClose }: {
  images: string[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") onIndex((index - 1 + images.length) % images.length);
      if (e.key === "ArrowRight") onIndex((index + 1) % images.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, images.length, onIndex, onClose]);

  const display = proxiedCover(images[index] || "") || images[index] || "";
  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-black/85 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-label="查看大图"
    >
      <button type="button" onClick={onClose} aria-label="关闭" className="absolute right-4 top-4 rounded-full bg-white/15 px-3 py-1.5 text-lg text-white hover:bg-white/25">✕</button>
      <div className="flex max-h-full w-full max-w-5xl flex-col items-center" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex min-h-0 w-full flex-1 items-center justify-center">
          {failed ? (
            <span className="py-20 text-white/70">图片加载失败</span>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={display}
              alt={`大图 ${index + 1}`}
              referrerPolicy="no-referrer"
              onError={() => setFailed(true)}
              className="max-h-[78dvh] max-w-full object-contain"
            />
          )}
        </div>
        {images.length > 1 ? (
          <div className="mt-3 flex items-center gap-3 text-sm text-white/90">
            <button type="button" onClick={() => onIndex((index - 1 + images.length) % images.length)} className="rounded-full bg-white/15 px-3 py-1.5 hover:bg-white/25">← 上一张</button>
            <span>{index + 1} / {images.length}</span>
            <button type="button" onClick={() => onIndex((index + 1) % images.length)} className="rounded-full bg-white/15 px-3 py-1.5 hover:bg-white/25">下一张 →</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** 一条分享卡片 */
function PhotoCard({
  photo, me, admin, onLike, onDelete, onEdit, onOpenProfile, onViewImage,
}: {
  photo: Photo;
  me: SessionUser | null;
  admin: boolean;
  onLike: (p: Photo) => void;
  onDelete: (p: Photo) => void;
  onEdit: (p: Photo) => void;
  onOpenProfile: (userId: string) => void;
  onViewImage: (photo: Photo, index: number) => void;
}) {
  const count = photo.images.length;
  const isMine = me ? me.id === photo.user_id : false;
  const gridClass = count === 1
    ? "grid-cols-1"
    : count === 2
      ? "grid-cols-2"
      : "grid-cols-2 sm:grid-cols-3";

  return (
    <article className="card fadein p-4 sm:p-5">
      {/* 上传者 + 编号 + 时间 + 删除 */}
      <div className="mb-3 flex items-center gap-2.5">
        <UserAvatar name={photo.owner_name} avatar={photo.avatar} size={34} onClick={() => onOpenProfile(photo.user_id)} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-primary/12 px-1.5 py-0.5 text-[11px] font-medium text-primary-dark">#{photo.no}</span>
            <button type="button" onClick={() => onOpenProfile(photo.user_id)} className="max-w-full truncate text-sm font-medium hover:text-primary-dark hover:underline">
              {photo.owner_name}
            </button>
            <span className="shrink-0 text-[11px] text-muted">用户 #{photo.user_no}</span>
          </div>
          <div className="text-[11px] text-muted">{timeLabel(photo.created_at)} · {count} 张图片</div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isMine || admin ? (
            <button type="button" onClick={() => onEdit(photo)} className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-butter/30 hover:text-primary-dark">编辑</button>
          ) : null}
          {admin ? (
            <button type="button" onClick={() => onDelete(photo)} className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-red-50 hover:text-red-600">删除</button>
          ) : null}
        </div>
      </div>

      {/* 图片网格：点击任意一张打开大图灯箱 */}
      <div className={`grid gap-1.5 ${gridClass}`}>
        {photo.images.map((url, i) => (
          <PhotoImg key={`${url}-${i}`} src={url} className="aspect-square w-full rounded-lg" onClick={() => onViewImage(photo, i)} />
        ))}
      </div>

      {/* 文字说明 */}
      {photo.caption ? (
        <div className="thought-box mt-3 rounded-lg bg-cream-2 p-2.5 text-sm leading-relaxed text-ink">
          <RichText text={photo.caption} />
        </div>
      ) : null}

      {/* 点赞 */}
      <div className="mt-3 flex items-center gap-2 border-t border-butter-2 pt-3">
        <button
          type="button"
          onClick={() => onLike(photo)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${photo.liked_by_me ? "border-primary bg-butter/30 text-primary-dark" : "border-butter-2 bg-cream-2 text-muted hover:text-primary-dark"}`}
        >
          <span className="text-base leading-none">{photo.liked_by_me ? "❤️" : "🤍"}</span>
          {photo.like_count}
        </button>
      </div>
    </article>
  );
}

/** 待发布图片：本地文件（需上传）或已导入的本站 URL */
type PendingImage = {
  preview: string;      // 展示用的图片地址（本地 blob 或同源代理）
  file?: File;          // 本地文件，发布前需压缩上传
  url?: string;         // 已转存到本站存储的图片，直接发布
};

/** 上传弹窗：拖拽 / 选择 / URL 导入 + 文字说明 */
function UploadDialog({
  onClose, onUploaded,
}: {
  onClose: () => void;
  onUploaded: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragDepth = useRef(0);
  const [items, setItems] = useState<PendingImage[]>([]);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [importing, setImporting] = useState(false);

  const pickFiles = (picked: FileList | File[] | null) => {
    if (!picked) return;
    const added: PendingImage[] = [];
    let error = "";
    for (const f of Array.from(picked)) {
      if (items.length + added.length >= MAX_IMAGES) { error = `最多 ${MAX_IMAGES} 张`; break; }
      if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) {
        error = "仅支持 JPG / PNG / WebP 图片";
        continue;
      }
      if (f.size > PICK_MAX_BYTES) {
        error = "单张图片不能超过 20MB";
        continue;
      }
      added.push({ preview: URL.createObjectURL(f), file: f });
    }
    if (added.length) setItems((prev) => [...prev, ...added].slice(0, MAX_IMAGES));
    setMsg(error);
  };

  const addByUrl = async () => {
    const url = urlInput.trim();
    if (!url) { setMsg("请先粘贴图片地址"); return; }
    if (items.length >= MAX_IMAGES) { setMsg(`最多 ${MAX_IMAGES} 张`); return; }
    setImporting(true);
    setMsg("");
    try {
      const r = await fetch("/api/photos/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const j = await parseJsonSafe(r);
      if (typeof j.url !== "string") throw new Error("图片导入失败");
      setItems((prev) => [...prev, { preview: proxiedCover(j.url as string) || (j.url as string), url: j.url as string }]);
      setUrlInput("");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "图片导入失败");
    } finally {
      setImporting(false);
    }
  };

  const removeAt = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const onDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current += 1;
    setDragOver(true);
  };
  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) { dragDepth.current = 0; setDragOver(false); }
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current = 0;
    setDragOver(false);
    pickFiles(e.dataTransfer.files);
  };

  const submit = async () => {
    if (!items.length) { setMsg("请先添加图片"); return; }
    setBusy(true);
    setMsg("");
    try {
      const urls: string[] = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.url) { urls.push(it.url); continue; }
        const n = urls.length + 1;
        setMsg(`正在处理第 ${n}/${items.length} 张图片…`);
        const prepared = await compressImage(it.file!);
        const fd = new FormData();
        fd.append("file", prepared);
        const r = await fetch("/api/photos/upload", { method: "POST", body: fd });
        const j = await parseJsonSafe(r);
        if (typeof j.url !== "string") throw new Error("图片上传失败");
        urls.push(j.url);
      }
      const r = await fetch("/api/photos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images: urls, caption }),
      });
      await parseJsonSafe(r);
      onUploaded();
      onClose();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "发布失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-3 backdrop-blur-sm sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        className="relative max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-butter-2 bg-cream p-5 shadow-2xl sm:p-6"
        onDragEnter={onDragEnter}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        {dragOver ? (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-2xl border-2 border-dashed border-primary bg-cream/90 text-lg font-medium text-primary-dark">
            📥 松开鼠标即可添加图片
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-medium">🖼️ 分享美图</h3>
            <p className="mt-1 text-xs text-muted">拖拽、选择或粘贴图片地址，最多 {MAX_IMAGES} 张</p>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭" className="rounded-lg px-2 py-1 text-muted hover:bg-butter/30 hover:text-ink">✕</button>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }}
        />

        {items.length === 0 ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-5 grid h-36 w-full place-items-center rounded-xl border-2 border-dashed border-butter-2 bg-cream-2 text-muted transition hover:border-primary hover:text-primary-dark"
          >
            <div className="text-center">
              <div className="text-3xl">📷</div>
              <div className="mt-1 text-sm">点击选择，或把图片拖到这里</div>
              <div className="text-[11px]">JPG / PNG / WebP，单张 ≤ 20MB（自动压缩）</div>
            </div>
          </button>
        ) : (
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {items.map((it, i) => (
              <div key={i} className="relative aspect-square overflow-hidden rounded-lg border border-butter-2 bg-[#FFF3DA]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={it.preview} alt={`预览 ${i + 1}`} className="h-full w-full object-cover" />
                {it.url ? <span className="absolute bottom-1 left-1 rounded bg-ink/55 px-1.5 py-0.5 text-[10px] text-white">链接</span> : null}
                <button
                  type="button"
                  onClick={() => removeAt(i)}
                  aria-label="移除图片"
                  className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-ink/60 text-xs text-white hover:bg-ink/85"
                >✕</button>
              </div>
            ))}
            {items.length < MAX_IMAGES ? (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="grid aspect-square place-items-center rounded-lg border-2 border-dashed border-butter-2 bg-cream-2 text-2xl text-muted hover:border-primary hover:text-primary-dark"
              >＋</button>
            ) : null}
          </div>
        )}
        {items.length > 0 ? <div className="mt-1 text-right text-[11px] text-muted">已选 {items.length}/{MAX_IMAGES} 张</div> : null}

        <div className="mt-4">
          <label className="block text-xs font-medium text-muted">或粘贴图片网址导入</label>
          <div className="mt-1.5 flex gap-2">
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void addByUrl(); } }}
              placeholder="https://example.com/image.jpg"
              className="input min-w-0 flex-1"
              disabled={busy || importing}
            />
            <button type="button" onClick={() => void addByUrl()} disabled={importing || busy || !urlInput.trim() || items.length >= MAX_IMAGES} className="btn-ghost shrink-0 px-3">
              {importing ? "导入中…" : "添加图片"}
            </button>
          </div>
        </div>

        <label className="mt-4 block text-sm font-medium">为图片写点文字（可选）</label>
        <RichTextEditor
          value={caption}
          onChange={setCaption}
          maxLength={2000}
          rows={3}
          placeholder="记录此刻的心情、地点或故事…支持剧透黑框等格式"
        />

        {msg ? <p className="mt-2 text-xs text-red-600">{msg}</p> : null}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">取消</button>
          <button type="button" onClick={() => void submit()} disabled={busy || items.length === 0} className="btn disabled:opacity-40">
            {busy ? "发布中…" : "发布分享"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 编辑自己分享的文字说明 */
function EditDialog({ photo, onClose, onSaved }: {
  photo: Photo;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [caption, setCaption] = useState(photo.caption);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/photos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: photo.id, caption }),
      });
      const json = await parseJsonSafe(res);
      if (!json.ok) throw new Error("保存失败");
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-3 backdrop-blur-sm sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-butter-2 bg-cream p-5 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-medium">编辑分享文字</h3>
            <p className="mt-1 text-xs text-muted">{photo.owner_name} · {timeLabel(photo.created_at)}（图片不可更改）</p>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭" className="rounded-lg px-2 py-1 text-muted hover:bg-butter/30 hover:text-ink">✕</button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {photo.images.slice(0, 8).map((url, i) => <PhotoImg key={i} src={url} className="aspect-square w-full rounded-lg" />)}
        </div>

        <label className="mt-4 block text-sm font-medium">文字说明</label>
        <RichTextEditor value={caption} onChange={setCaption} maxLength={2000} rows={4} placeholder="为这组图片写点文字…" />

        {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">取消</button>
          <button type="button" onClick={() => void save()} disabled={busy} className="btn disabled:opacity-40">{busy ? "保存中…" : "保存"}</button>
        </div>
      </div>
    </div>
  );
}

export default function PhotosPanel({ me, admin, onLogin, onOpenProfile }: Props) {
  const [data, setData] = useState<PhotosResponse | null>(null);
  const [page, setPage] = useState(1);
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Photo | null>(null);
  const [lightbox, setLightbox] = useState<{ images: string[]; index: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (date) params.set("date", date);
      const res = await fetch(`/api/photos?${params}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "读取失败");
      setData(json as PhotosResponse);
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取失败");
    } finally {
      setLoading(false);
    }
  }, [page, date]);

  useEffect(() => { void load(); }, [load]);

  const onLike = async (p: Photo) => {
    if (!me) { onLogin(); return; }
    const res = await fetch("/api/photos/like", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ photo_id: p.id }),
    });
    const json = await res.json();
    if (!res.ok) { alert(json.error || "操作失败"); return; }
    setData((prev) => prev ? {
      ...prev,
      items: prev.items.map((x) => x.id === p.id ? { ...x, liked_by_me: json.liked, like_count: json.count } : x),
    } : prev);
  };

  const onDelete = async (p: Photo) => {
    if (!confirm("确定删除这条美图分享吗？此操作不可恢复。")) return;
    const res = await fetch(`/api/photos?id=${p.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) { alert(json.error || "删除失败"); return; }
    await load();
  };

  const goPage = (n: number) => {
    setPage(Math.max(1, Math.min(n, data?.totalPages || 1)));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="fadein space-y-5">
      <section className="card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium">🖼️ 美图分享</h2>
            <p className="mt-1 text-xs text-muted">分享你喜欢的游戏同人图吧</p>
          </div>
          <button
            type="button"
            onClick={() => { if (!me) { onLogin(); return; } setUploadOpen(true); }}
            className="btn w-full sm:w-auto"
          >＋ 分享美图</button>
        </div>
      </section>

      {/* 筛选栏 */}
      <section className="flex flex-wrap items-center gap-3 rounded-xl border border-butter-2 bg-white/80 px-4 py-3">
        <label htmlFor="photo-date" className="text-sm text-muted">按日期筛选：</label>
        <select
          id="photo-date"
          value={date}
          onChange={(e) => { setDate(e.target.value); setPage(1); }}
          className="input w-auto min-w-[130px] py-1.5 text-sm"
        >
          <option value="">全部日期</option>
          {(data?.dates || []).map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        {data ? <span className="ml-auto text-xs text-muted">共 {data.total} 条分享</span> : null}
      </section>

      {error ? (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">读取失败：{error}</div>
      ) : null}

      {loading ? (
        <div className="grid place-items-center py-16 text-muted"><span className="spinner" /></div>
      ) : data && data.items.length === 0 ? (
        <div className="card grid place-items-center gap-2 py-16 text-center text-muted">
          <div className="text-4xl">📷</div>
          <p className="text-sm">这里还没有分享，来发第一组美图吧！</p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data?.items.map((p) => (
            <PhotoCard
              key={p.id}
              photo={p}
              me={me}
              admin={admin}
              onLike={(x) => void onLike(x)}
              onDelete={(x) => void onDelete(x)}
              onEdit={setEditTarget}
              onOpenProfile={onOpenProfile}
              onViewImage={(x, i) => setLightbox({ images: x.images, index: i })}
            />
          ))}
        </div>
      )}

      {/* 分页 */}
      {data && data.totalPages > 1 ? (
        <div className="flex items-center justify-center gap-2 py-2">
          <button type="button" onClick={() => goPage(page - 1)} disabled={page <= 1} className="btn-ghost px-3 py-1.5 text-xs disabled:opacity-40">上一页</button>
          <span className="text-sm text-muted">{page} / {data.totalPages}</span>
          <button type="button" onClick={() => goPage(page + 1)} disabled={page >= data.totalPages} className="btn-ghost px-3 py-1.5 text-xs disabled:opacity-40">下一页</button>
        </div>
      ) : null}

      {uploadOpen ? (
        <UploadDialog onClose={() => setUploadOpen(false)} onUploaded={() => { setPage(1); setDate(""); void load(); }} />
      ) : null}

      {editTarget ? (
        <EditDialog
          photo={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={() => void load()}
        />
      ) : null}

      {lightbox ? (
        <Lightbox
          images={lightbox.images}
          index={lightbox.index}
          onIndex={(i) => setLightbox((prev) => (prev ? { ...prev, index: i } : null))}
          onClose={() => setLightbox(null)}
        />
      ) : null}
    </div>
  );
}
