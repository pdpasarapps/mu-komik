export async function requestPublicContentRevalidation(accessToken: string | null | undefined) {
  if (!accessToken) return;
  try {
    const response = await fetch("/api/revalidate", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) {
      console.warn("Public content revalidation request failed:", response.status);
    }
  } catch (error) {
    console.warn("Public content revalidation request failed:", error);
  }
}

type SessionClient = {
  auth: {
    getSession: () => Promise<{ data: { session: { access_token: string } | null } }>;
  };
};

export async function requestPublicContentRevalidationWithSession(supabase: SessionClient) {
  try {
    const { data } = await supabase.auth.getSession();
    await requestPublicContentRevalidation(data.session?.access_token);
  } catch (error) {
    console.warn("Public content revalidation session lookup failed:", error);
  }
}
