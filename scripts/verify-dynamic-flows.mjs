// Live integration test: creates and removes only its own temporary fixture.
if (!process.argv.includes("--live"))
  throw new Error(
    "Run with --live after reviewing the target project and cleanup.",
  );
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
const keys = JSON.parse(
  execFileSync(
    "cmd.exe",
    [
      "/d",
      "/s",
      "/c",
      "npx.cmd --yes supabase projects api-keys --reveal --output json",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ),
);
const url = "https://xobngxwmlmkmicpkloxd.supabase.co";
const admin = createClient(
  url,
  keys.find((k) => k.name === "service_role").api_key,
  { auth: { persistSession: false } },
);
const client = createClient(url, keys.find((k) => k.name === "anon").api_key, {
  auth: { persistSession: false },
});
const ok = (r, label) => {
  if (r.error) throw new Error(label + ": " + r.error.message);
  return r.data;
};
let userId, inviteId;
try {
  const t = ok(
    await admin
      .from("profiles")
      .select("id")
      .eq("role", "teacher")
      .limit(1)
      .single(),
    "teacher",
  );
  const email = `verification-${crypto.randomUUID()}@example.invalid`;
  const invite = ok(
    await admin
      .from("invitations")
      .insert({ email, invited_by: t.id })
      .select("id,token")
      .single(),
    "invite",
  );
  inviteId = invite.id;
  const password = crypto.randomUUID() + "Aa!";
  const created = ok(
    await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: "Temporary integration verification",
        invite_token: invite.token,
        role: "student",
      },
    }),
    "create fixture",
  );
  userId = created.user.id;
  const login = ok(
    await client.auth.signInWithPassword({ email, password }),
    "password login",
  );
  assert(login.session);
  const profile = ok(
    await client
      .from("profiles")
      .select("teacher_id")
      .eq("id", userId)
      .single(),
    "profile",
  );
  assert.equal(profile.teacher_id, t.id);
  console.log("PASS: invited signup and real password login");
  let ai = await client.functions.invoke("study-hub-ai", {
    body: { query: "Show my tasks and marks" },
  });
  if (ai.error) console.log("AI_ERROR_STATUS", ai.error.context?.status);
  let reply = ok(ai, "AI invoke");
  assert(reply.success && reply.text && reply.source === "dashboard");
  console.log(
    "PASS: authenticated live-data chatbot fallback; provider status:",
    reply.cloudError,
  );
  const probe = ok(
    await client.functions.invoke("study-hub-ai", { body: { action: "test" } }),
    "AI provider probe",
  );
  assert.equal(probe.success, false);
  console.log("PASS: connection test reports provider failure honestly");
  const sheets = ok(
    await client.functions.invoke("study-hub-sheets", {
      body: { action: "sync" },
    }),
    "sheets",
  );
  assert.equal(sheets.success, false);
  console.log("PASS: export requires a configured endpoint");
  for (const name of ["study-hub-ai", "study-hub-sheets"]) {
    const response = await fetch(`${url}/functions/v1/${name}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(response.status, 401);
  }
  console.log("PASS: both functions reject anonymous requests");
  const path = `${userId}/verification.txt`;
  ok(
    await client.storage
      .from("workspace-media")
      .upload(path, new Blob(["verification"], { type: "text/plain" })),
    "upload",
  );
  ok(
    await client.rpc("save_workspace_record", {
      p_kind: "media",
      p_id: crypto.randomUUID(),
      p_data: { name: "Verification", storagePath: path, fileUrl: path },
    }),
    "media save",
  );
  const signed = ok(
    await client.storage.from("workspace-media").createSignedUrl(path, 60),
    "signed download",
  );
  const read = await fetch(signed.signedUrl);
  assert.equal(await read.text(), "verification");
  ok(
    await client.storage.from("workspace-media").remove([path]),
    "remove fixture file",
  );
  console.log("PASS: actual private file upload and signed download");
  const recovery = ok(
    await admin.auth.admin.generateLink({ type: "recovery", email, options:{redirectTo:"https://study-hub-lms-gray.vercel.app/reset-password"} }),
    "recovery link",
  );
  assert.equal(new URL(recovery.properties.action_link).searchParams.get("redirect_to"),"https://study-hub-lms-gray.vercel.app/reset-password");
  console.log("PASS: recovery redirect uses current production reset page");
  await client.auth.signOut();
  ok(
    await client.auth.verifyOtp({
      token_hash: recovery.properties.hashed_token,
      type: "recovery",
    }),
    "verify recovery",
  );
  const next = crypto.randomUUID() + "Aa!";
  ok(
    await client.auth.updateUser({ password: next }),
    "set recovered password",
  );
  await client.auth.signOut();
  ok(
    await client.auth.signInWithPassword({ email, password: next }),
    "recovered login",
  );
  console.log(
    "PASS: recovery token, password update, subsequent password login",
  );
} finally {
  if (userId) {
    await admin.storage
      .from("workspace-media")
      .remove([`${userId}/verification.txt`]);
    ok(
      await admin
        .from("workspace_records")
        .delete()
        .or(`owner_id.eq.${userId},student_id.eq.${userId}`),
      "cleanup workspace",
    );
    ok(
      await admin
        .from("assistant_request_limits")
        .delete()
        .eq("user_id", userId),
      "cleanup limit",
    );
    ok(
      await admin
        .from("notifications")
        .delete()
        .or(`actor_id.eq.${userId},recipient_id.eq.${userId}`),
      "cleanup notifications",
    );
    ok(await admin.auth.admin.deleteUser(userId), "cleanup user");
  }
  if (inviteId) {
    ok(
      await admin.from("notifications").delete().eq("entity_id", inviteId),
      "cleanup invitation notification",
    );
    ok(
      await admin.from("invitations").delete().eq("id", inviteId),
      "cleanup invite",
    );
  }
  console.log("Temporary fixtures cleaned; existing accounts unchanged.");
}
