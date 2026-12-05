import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase";
import { currentUser, isAdmin } from "@/lib/auth";
import type { ForumPost, ForumReply, ForumRepliesResponse } from "@/lib/types";

export const runtime = "nodejs";

// GET /api/forum/replies?post_id=... —— 公开读取某帖的回复（最早在前）
export async function GET(req: NextRequest) {
  const postId = Number(req.nextUrl.searchParams.get("post_id"));
  if (!postId) return NextResponse.json({ error: "参数无效" }, { status: 400 });
  const sb = supabaseServer();
  const user = await currentUser(req);

  const [{ data: postRow }, { data: replyRows }] = await Promise.all([
    sb.from("forum_posts")
      .select("id, user_id, owner_name, title, content, reply_count, created_at, updated_at")
      .eq("id", postId).maybeSingle(),
    sb.from("forum_replies").select("*").eq("post_id", postId).order("created_at", { ascending: true }),
  ]);
  if (!postRow) return NextResponse.json({ error: "帖子不存在" }, { status: 404 });

  const post = postRow as Omit<ForumPost, "avatar">;
  const uids = Array.from(new Set([post.user_id, ...((replyRows || []) as ForumReply[]).map((r) => r.user_id)]));
  const { data: users } = uids.length
    ? await sb.from("users").select("id, avatar").in("id", uids)
    : { data: [] as { id: string; avatar: string | null }[] };
  const avatarMap = new Map<string, string | null>();
  ((users || []) as { id: string; avatar: string | null }[]).forEach((u) => avatarMap.set(u.id, u.avatar ?? null));

  const payload: ForumRepliesResponse = {
    post: { ...post, avatar: avatarMap.get(post.user_id) ?? null },
    items: ((replyRows || []) as Omit<ForumReply, "avatar">[]).map((r) => ({ ...r, avatar: avatarMap.get(r.user_id) ?? null })),
    user,
  };
  return NextResponse.json(payload);
}

// POST /api/forum/replies —— 回复（需登录）
export async function POST(req: NextRequest) {
  const user = await currentUser(req);
  if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }
  const postId = Number(body.post_id);
  const content = String(body.content || "").trim().slice(0, 3000);
  if (!postId) return NextResponse.json({ error: "参数无效" }, { status: 400 });
  if (!content) return NextResponse.json({ error: "回复内容不能为空" }, { status: 400 });

  const sb = supabaseServer();
  const { data: post } = await sb.from("forum_posts").select("id").eq("id", postId).maybeSingle();
  if (!post) return NextResponse.json({ error: "帖子不存在" }, { status: 404 });

  const { error } = await sb.from("forum_replies").insert({
    post_id: postId,
    user_id: user.id,
    author_name: user.nickname,
    content,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// DELETE /api/forum/replies?id=... —— 删除回复（作者本人或管理员）
export async function DELETE(req: NextRequest) {
  const user = await currentUser(req);
  if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "参数无效" }, { status: 400 });

  const sb = supabaseServer();
  const { data: row } = await sb.from("forum_replies").select("user_id").eq("id", id).maybeSingle();
  if (!row) return NextResponse.json({ error: "回复不存在" }, { status: 404 });
  const owner = (row as { user_id: string }).user_id;
  if (owner !== user.id && !isAdmin(user)) {
    return NextResponse.json({ error: "只能删除自己的回复" }, { status: 403 });
  }
  const { error } = await sb.from("forum_replies").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
