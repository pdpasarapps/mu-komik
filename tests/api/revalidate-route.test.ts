import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));

import { POST } from "@/app/api/revalidate/route";

type UserResult = { user: { id: string } | null; error?: { message: string } | null };
type ProfileResult = { data: { role?: string; is_staff?: boolean } | null; error?: { message: string } | null };

function fakeSupabaseClient({ userResult, profileResult }: { userResult: UserResult; profileResult?: ProfileResult }) {
  const maybeSingle = vi.fn().mockResolvedValue(profileResult ?? { data: null, error: null });
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  const from = vi.fn().mockReturnValue({ select });
  return {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: userResult.user }, error: userResult.error ?? null }) },
    from,
  };
}

function buildRequest(authorization?: string) {
  const headers = new Headers();
  if (authorization) headers.set("authorization", authorization);
  return new NextRequest("https://mu-komik.com/api/revalidate", { method: "POST", headers });
}

async function post(authorization?: string) {
  const response = await POST(buildRequest(authorization));
  return { status: response.status, body: await response.json() as { revalidated?: boolean; paths?: string[]; error?: string } };
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  mocks.revalidatePath.mockReset();
  mocks.createClient.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/revalidate", () => {
  it("requires a bearer token", async () => {
    const result = await post();

    expect(result.status).toBe(401);
    expect(result.body.error).toBe("Unauthorized");
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("rejects invalid sessions", async () => {
    mocks.createClient.mockReturnValue(fakeSupabaseClient({ userResult: { user: null, error: { message: "bad jwt" } } }));

    const result = await post("Bearer token");

    expect(result.status).toBe(401);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects readers without creator or staff access", async () => {
    mocks.createClient.mockReturnValue(fakeSupabaseClient({
      userResult: { user: { id: "user-1" } },
      profileResult: { data: { role: "reader", is_staff: false } },
    }));

    const result = await post("Bearer token");

    expect(result.status).toBe(403);
    expect(result.body.error).toBe("Creator or admin access required");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("revalidates public pages and sitemap for creators", async () => {
    mocks.createClient.mockReturnValue(fakeSupabaseClient({
      userResult: { user: { id: "user-1" } },
      profileResult: { data: { role: "creator", is_staff: false } },
    }));

    const result = await post("Bearer token");

    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      revalidated: true,
      paths: ["/", "/sitemap.xml", "/artikel", "/artikel/[slug]", "/kreator/[handle]", "/comic/[slug]"],
    });
    expect(mocks.revalidatePath).toHaveBeenCalledTimes(6);
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(1, "/");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(2, "/sitemap.xml");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(3, "/artikel");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(4, "/artikel/[slug]", "page");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(5, "/kreator/[handle]", "page");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(6, "/comic/[slug]", "page");
  });

  it("allows admins and staff accounts", async () => {
    mocks.createClient.mockReturnValue(fakeSupabaseClient({
      userResult: { user: { id: "admin-1" } },
      profileResult: { data: { role: "admin", is_staff: false } },
    }));
    expect((await post("Bearer token")).status).toBe(200);

    mocks.createClient.mockReturnValue(fakeSupabaseClient({
      userResult: { user: { id: "staff-1" } },
      profileResult: { data: { role: "reader", is_staff: true } },
    }));
    expect((await post("Bearer token")).status).toBe(200);
  });

  it("reports profile lookup failures", async () => {
    mocks.createClient.mockReturnValue(fakeSupabaseClient({
      userResult: { user: { id: "user-1" } },
      profileResult: { data: null, error: { message: "database unavailable" } },
    }));

    const result = await post("Bearer token");

    expect(result.status).toBe(500);
    expect(result.body.error).toBe("Could not read user profile");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("returns 500 when revalidation throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.createClient.mockReturnValue(fakeSupabaseClient({
      userResult: { user: { id: "user-1" } },
      profileResult: { data: { role: "admin", is_staff: false } },
    }));
    mocks.revalidatePath.mockImplementation(() => {
      throw new Error("static generation store missing");
    });

    const result = await post("Bearer token");

    expect(result.status).toBe(500);
    expect(result.body.error).toBe("Revalidation failed");
  });
});
