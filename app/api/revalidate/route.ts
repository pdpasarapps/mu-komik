import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const REVALIDATED_PATHS: readonly { path: string; type?: "page" }[] = [
  { path: "/" },
  { path: "/sitemap.xml" },
  { path: "/artikel" },
  { path: "/artikel/[slug]", type: "page" },
  { path: "/kreator/[handle]", type: "page" },
  { path: "/comic/[slug]", type: "page" },
];
const REVALIDATED_PATH_NAMES = REVALIDATED_PATHS.map((entry) => entry.path);

export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization");
    if (!authorization?.startsWith("Bearer ")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return NextResponse.json({ error: "Revalidation is not configured" }, { status: 500 });
    const supabase = createClient(url, key, {
      global: { headers: { Authorization: authorization } },
    });
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { data: profile, error: profileError } = await supabase.from("profiles").select("role, is_staff").eq("id", userData.user.id).maybeSingle();
    if (profileError) return NextResponse.json({ error: "Could not read user profile" }, { status: 500 });
    if (profile?.role !== "admin" && profile?.role !== "creator" && profile?.is_staff !== true) {
      return NextResponse.json({ error: "Creator or admin access required" }, { status: 403 });
    }
    for (const entry of REVALIDATED_PATHS) {
      if (entry.type) revalidatePath(entry.path, entry.type);
      else revalidatePath(entry.path);
    }
    return NextResponse.json({ revalidated: true, paths: REVALIDATED_PATH_NAMES });
  } catch (error) {
    console.error("Unable to revalidate public content:", error);
    return NextResponse.json({ error: "Revalidation failed" }, { status: 500 });
  }
}
