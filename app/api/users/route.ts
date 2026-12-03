import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase";
import type { PublicUser, UsersResponse } from "@/lib/types";

export const runtime = "nodejs";
// 必须在运行时读取真实用户列表，不能被构建期静态化（否则新用户注册后数据不更新）
export const dynamic = "force-dynamic";

/**
 * GET /api/users —— 公开读取所有已注册用户（用户一览 + 群友数统计）。
 * 只返回安全字段，绝不外泄 password_hash / owner_key / username_norm。
 * 编号 no 按注册时间（created_at 升序）从 0 递增，越早注册编号越小。
 */
export async function GET(_req: NextRequest) {
  const sb = supabaseServer();

  // 头像/签名是 v5 迁移后加的列；先尝试完整字段，失败则回退到基础字段。
  let rows: Record<string, unknown>[] = [];
  const full = await sb
    .from("users")
    .select("id, username, nickname, role, avatar, bio, created_at")
    .order("created_at", { ascending: true });
  if (!full.error) {
    rows = (full.data || []) as Record<string, unknown>[];
  } else {
    const basic = await sb
      .from("users")
      .select("id, username, nickname, role, created_at")
      .order("created_at", { ascending: true });
    rows = (basic.data || []) as Record<string, unknown>[];
  }

  const items: PublicUser[] = rows.map((r, i) => ({
    id: String(r.id),
    username: String(r.username || ""),
    nickname: String(r.nickname || ""),
    avatar: typeof r.avatar === "string" ? r.avatar : null,
    bio: typeof r.bio === "string" ? r.bio : "",
    role: r.role === "admin" ? "admin" : "user",
    created_at: String(r.created_at || ""),
    no: i,
  }));

  const payload: UsersResponse = { items, total: items.length };
  return NextResponse.json(payload, { headers: { "Cache-Control": "public, max-age=60" } });
}
