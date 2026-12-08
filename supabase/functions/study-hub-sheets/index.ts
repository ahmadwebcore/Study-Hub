import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST")
    return json({ success: false, message: "Method not allowed" }, 405);
  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization)
      return json({ success: false, message: "Authentication required" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const client = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });
    const {
      data: { user },
      error,
    } = await client.auth.getUser();
    if (error || !user)
      return json({ success: false, message: "Authentication required" }, 401);
    const { data: allowed } = await client.rpc("claim_assistant_request");
    if (!allowed)
      return json({ success: false, message: "Try again in a minute." }, 429);
    const { data: config, error: configError } = await client
      .from("workspace_records")
      .select("*")
      .eq("kind", "integration_config")
      .eq("owner_id", user.id)
      .maybeSingle();
    if (configError) throw configError;
    let endpoint: URL;
    try {
      endpoint = new URL(config?.data?.webhookUrl || "");
    } catch {
      return json({
        success: false,
        message: "Save your Google Apps Script endpoint first.",
      });
    }
    if (
      endpoint.protocol !== "https:" ||
      endpoint.hostname !== "script.google.com" ||
      endpoint.port ||
      !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint.pathname)
    )
      return json({
        success: false,
        message: "Use a valid Google Apps Script /macros/s/.../exec URL.",
      });
    const { data: rows, error: readError } = await client
      .from("workspace_records")
      .select("*")
      .eq("kind", "activity")
      .eq("owner_id", user.id)
      .eq("data->>syncStatus", "pending")
      .limit(100);
    if (readError) throw readError;
    if (!rows?.length)
      return json({ success: true, message: "No pending activity.", count: 0 });
    let response = await fetch(endpoint, {
      method: "POST",
      redirect: "manual",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rows: rows.map((r) => ({ ...r.data, id: r.id })),
      }),
      signal: AbortSignal.timeout(20000),
    });
    if ([301, 302, 303].includes(response.status)) {
      const next = new URL(response.headers.get("location") || "");
      if (
        next.protocol !== "https:" ||
        next.hostname !== "script.googleusercontent.com"
      )
        throw new Error("Unexpected redirect");
      response = await fetch(next, {
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
    }
    const result = await response.json();
    if (!response.ok || result.success !== true)
      return json({
        success: false,
        message: "Endpoint did not confirm saving. Records remain pending.",
      });
    const admin = createClient(
      url,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );
    for (const row of rows) {
      const { error } = await admin
        .from("workspace_records")
        .update({
          data: {
            ...row.data,
            syncStatus: "synced",
            syncedAt: new Date().toISOString(),
          },
        })
        .eq("kind", "activity")
        .eq("id", row.id)
        .eq("owner_id", user.id);
      if (error) throw error;
    }
    return json({
      success: true,
      count: rows.length,
      message: "Export confirmed.",
    });
  } catch {
    return json(
      {
        success: false,
        message:
          "Export failed. Retry with an endpoint that deduplicates row IDs.",
      },
      502,
    );
  }
});
