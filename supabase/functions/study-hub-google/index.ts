import { createClient } from "npm:@supabase/supabase-js@2.89.0";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@6.1.3";

const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const audience = "1038424476726-klknm0m3r27vlrqa9jai1egia7gs4qib.apps.googleusercontent.com";
const origins = ["https://study-hub-lms-gray.vercel.app", "http://localhost:5173"];
const url = Deno.env.get("SUPABASE_URL")!;
const options = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };
const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, options);

// Public responses carry only known error codes, never provider or SQL details.
class SignInError extends Error {
  status: number;
  constructor(code: string, status: number) {
    super(code);
    this.status = status;
  }
}

async function proof(token: string) {
  if (typeof token !== 'string' || token.length > 8192) throw Error();
  const { payload: p } = await jwtVerify(token, keys, {
    audience, issuer: ["accounts.google.com", "https://accounts.google.com"],
    algorithms: ["RS256"], maxTokenAge: "5m", requiredClaims: ["exp","sub","nonce","email"],
  });
  if (!p.sub || typeof p.email !== "string" || p.email_verified !== true ||
      typeof p.nonce !== "string" || !/^[a-f0-9-]{36}$/.test(p.nonce) ||
      (p.azp && p.azp !== audience)) throw Error();
  // Google is authoritative for Gmail and managed Workspace addresses.
  const email = p.email.toLowerCase();
  if (!email.endsWith("@gmail.com") && typeof p.hd !== "string") throw new SignInError("unsupported_email", 403);
  return { email, sub: p.sub, nonce: p.nonce, name: String(p.name || email.split("@")[0]).slice(0,100) };
}

async function resolve(identity: Awaited<ReturnType<typeof proof>>) {
  const { data, error } = await admin.rpc("google_login_target", {
    subject_id: identity.sub, address: identity.email, proof_nonce: identity.nonce,
  });
  if (error) {
    if (error.message === "Account unavailable") throw new SignInError("account_unavailable", 403);
    if (error.message === "Wrong identity") throw new SignInError("wrong_identity", 403);
    if (error.code === "23505") throw new SignInError("expired_proof", 401);
    throw new SignInError("auth_unavailable", 503);
  }
  return data as string | null;
}

Deno.serve(async request => {
  const origin = request.headers.get("origin") || "";
  if (!origins.includes(origin)) return new Response(null, {status:403});
  const headers = {
    "Access-Control-Allow-Origin": origin, "Vary":"Origin", "Cache-Control":"no-store",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  const reply = (data: object, status = 200) => Response.json(data,{status,headers});
  if (request.method === "OPTIONS") return new Response(null,{headers});
  if (request.method !== "POST") return reply({error:"method"},405);
  try {
    const raw = await request.text();
    if (raw.length > 20000) throw Error();
    const body = JSON.parse(raw);
    const google = await proof(body.credential);
    if (body.action === "switch") {
      const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
      if (!token) throw Error();
      const { data: { user }, error } = await admin.auth.getUser(token);
      if (error || !user) throw Error();
      const previous = await proof(body.previous);
      if (user.email?.toLowerCase() !== previous.email || google.sub === previous.sub ||
          google.email === previous.email || await resolve(previous) !== user.id) throw Error();
      // Never merge accounts. Auth enforces email uniqueness at update time.
      const {error: updateError} = await admin.auth.admin.updateUserById(user.id, {
        email:google.email, email_confirm:true,
        app_metadata:{studyhub_previous_sub:previous.sub, studyhub_google_sub:google.sub},
      });
      if (updateError) throw Error();
      const {error: signoutError} = await admin.auth.admin.signOut(token, "global");
      return reply({changed:true, revoked:!signoutError});
    }
    if (body.action !== "login") throw Error();
    let id = await resolve(google);
    if (!id) {
      if (typeof body.invite !== "string" || !body.invite.trim()) return reply({error:"invite_required"},403);
      const {data: invite,error} = await admin.rpc("verify_student_invitation", {
        invitation_token:body.invite.trim(),
      }).maybeSingle();
      if (error) return reply({error:"auth_unavailable"},503);
      if (!invite) return reply({error:"invite_invalid"},403);
      if (invite.email && invite.email.toLowerCase() !== google.email)
        return reply({error:"invite_email"},403);
      const created = await admin.auth.admin.createUser({
        email: google.email, email_confirm:true, user_metadata:{full_name:google.name},
        app_metadata:{studyhub_google_sub:google.sub,studyhub_invite:invite.id},
      });
      if (created.error || !created.data.user) return reply({error:"enrollment_failed"},409);
      id = created.data.user.id;
    } else if (body.invite) {
      return reply({error:"already_registered"},409);
    }
    // Server-only exchange. No email, link, admin credential or token hash leaves this function.
    const link = await admin.auth.admin.generateLink({type:"magiclink", email:google.email});
    if (link.error || link.data.user.id !== id) return reply({error:"session_failed"},502);
    const auth = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!,options);
    const {data,error} = await auth.auth.verifyOtp({type:"email",token_hash:link.data.properties.hashed_token});
    if (error || !data.session || data.user?.id !== id) return reply({error:"session_failed"},502);
    return reply({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
  } catch (error) {
    if (error instanceof SignInError) return reply({error:error.message},error.status);
    if (error instanceof Error && error.name === "JWTExpired") return reply({error:"expired_proof"},401);
    if (error instanceof Error && error.name === "JWKSTimeout") return reply({error:"auth_unavailable"},503);
    return reply({error:"verification_failed"},401);
  }
});
