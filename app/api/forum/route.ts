import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase";
import { currentUser, isAdmin } from "@/lib/auth";
import type { ForumPost, ForumResponse } from "@/lib/types";

export const runtime = "nodejs";

const PAGE_SIZE = 10;

// GET /api/forum?page=1 —— 公开读取帖子列表（分页，最新在前）
export async function GET(req: NextRequest) {
  const sb = supabaseServer();
  const user = await currentUser(req);
  const page = Math.max(1, Number(req.nextUrl.searchParams.get("page")) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const { data, count, error } = await sb
    .from("forum_posts")
    .select("id, user_id, owner_name, title, content, reply_count, created_at, updated_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const rows = (data || []) as Omit<ForumPost, "avatar">[];
  const uids = Array.from(new Set(rows.map((r) => r.user_id)));
  const { data: users } = uids.length
    ? await sb.from("users").select("id, avatar").in("id", uids)
    : { data: [] as { id: string; avatar: string | null }[] };
  const avatarMap = new Map<string, string | null>();
  ((users || []) as { id: string; avatar: string | null }[]).forEach((u) => avatarMap.set(u.id, u.avatar ?? null));

  const items: ForumPost[] = rows.map((r) => ({ ...r, avatar: avatarMap.get(r.user_id) ?? null }));
  const total = count || 0;
  const payload: ForumResponse = {
    items,
    total,
    page,
    pageSize: PAGE_SIZE,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    user,
  };
  return NextResponse.json(payload, { headers: { "Cache-Control": "public, max-age=30" } });
}

// POST /api/forum —— 发帖（需登录）
export async function POST(req: NextRequest) {
  const user = await currentUser(req);
  if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }
  const title = String(body.title || "").trim().slice(0, 120);
  const content = String(body.content || "").trim().slice(0, 5000);
  if (!title) return NextResponse.json({ error: "标题不能为空" }, { status: 400 });
  if (!content) return NextResponse.json({ error: "正文不能为空" }, { status: 400 });

  const sb = supabaseServer();
  const { error } = await sb.from("forum_posts").insert({
    user_id: user.id,
    owner_name: user.nickname,
    title,
    content,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// DELETE /api/forum?id=... —— 删除帖子（作者本人或管理员）
export async function DELETE(req: NextRequest) {
  const user = await currentUser(req);
  if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "参数无效" }, { status: 400 });

  const sb = supabaseServer();
  const { data: row } = await sb.from("forum_posts").select("user_id").eq("id", id).maybeSingle();
  if (!row) return NextResponse.json({ error: "帖子不存在" }, { status: 404 });
  const owner = (row as { user_id: string }).user_id;
  if (owner !== user.id && !isAdmin(user)) {
    return NextResponse.json({ error: "只能删除自己的帖子" }, { status: 403 });
  }
  const { error } = await sb.from("forum_posts").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
