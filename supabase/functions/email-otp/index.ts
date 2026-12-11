import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://swrang120.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});
const EMAILJS_SERVICE_ID = "service_e8av7vd";
const EMAILJS_TEMPLATE_ID = "template_tg542qc";
const EMAILJS_PUBLIC_KEY = "UeG_CCzG6W_JS-yQA";
const EMAILJS_PRIVATE_KEY = Deno.env.get("EMAILJS_PRIVATE_KEY") || "";
const APP_NAME = "EBOOK LIBRARY";
const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const secretKeys = (() => {
  try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); }
  catch { return {}; }
})();
const serviceRoleKey =
  secretKeys.default ||
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
  Deno.env.get("SERVICE_ROLE_KEY") ||
  "";
const otpPepper = Deno.env.get("OTP_PEPPER")!;
const encryptionKeyB64 = Deno.env.get("OTP_ENCRYPTION_KEY")!;
const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });

function bytesToBase64(bytes: Uint8Array) { return btoa(String.fromCharCode(...bytes)); }
function base64ToBytes(value: string) { return Uint8Array.from(atob(value), c => c.charCodeAt(0)); }
async function sha(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join("");
}
async function encrypt(value: string) {
  const key = await crypto.subtle.importKey("raw", base64ToBytes(encryptionKeyB64), "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(value));
  return bytesToBase64(new Uint8Array([...iv, ...new Uint8Array(cipher)]));
}
async function decrypt(value: string) {
  const packed = base64ToBytes(value), iv = packed.slice(0, 12), cipher = packed.slice(12);
  const key = await crypto.subtle.importKey("raw", base64ToBytes(encryptionKeyB64), "AES-GCM", false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher);
  return new TextDecoder().decode(plain);
}
async function sendEmail(email: string, otp: string, recipientName: string) {
  const response = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service_id: EMAILJS_SERVICE_ID, template_id: EMAILJS_TEMPLATE_ID, user_id: EMAILJS_PUBLIC_KEY,
      accessToken: EMAILJS_PRIVATE_KEY,
      template_params: {
        to_email: email,
        to_name: recipientName,
        otp_code: otp,
        expiry_time: "5",
        app_name: APP_NAME,
      },
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    console.error("EmailJS send failed:", response.status, detail);
    throw new Error("EmailJS error (" + response.status + "): " + detail.slice(0, 500));
  }
}
function normalizeMobile(value: string) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 10) return "91" + digits;
  if (digits.length === 11 && digits.startsWith("0")) return "91" + digits.slice(1);
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return "";
}
async function findUser(email: string, mobile = "") {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 500 });
    if (error) throw error;
    for (const user of data.users) {
      if (user.email?.toLowerCase() === email) return { ...user, _signupConflict: "email" };
      if (mobile) {
        const savedMobile = normalizeMobile(String(user.user_metadata?.mobile || user.user_metadata?.mobile_number || user.phone || ""));
        if (savedMobile && savedMobile === mobile) return { ...user, _signupConflict: "mobile" };
      }
    }
    if (data.users.length < 500) break;
  }
  return null;
}
async function signupConflict(email: string, mobile: string) {
  const { data: emailRow, error: emailError } = await admin.from("ebook_user_contacts").select("user_id").eq("email", email).maybeSingle();
  if (emailError) throw emailError;
  if (emailRow) return "email";
  const { data: mobileRow, error: mobileError } = await admin.from("ebook_user_contacts").select("user_id").eq("mobile_number", mobile).maybeSingle();
  if (mobileError) throw mobileError;
  if (mobileRow) return "mobile";
  const legacy = await findUser(email, mobile);
  return legacy?._signupConflict || "";
}
function conflictResponse(kind: string) {
  return kind === "email"
    ? json({ code: "email_exists", error: "यह Gmail पहले से रजिस्टर्ड है। कृपया सीधे Login करें।" }, 409)
    : json({ code: "mobile_exists", error: "यह मोबाइल नंबर पहले से किसी अकाउंट में जुड़ा हुआ है। कृपया दूसरा नंबर डालें या पुराने अकाउंट से Login करें।" }, 409);
}
async function issueOtp(email: string, purpose: "signup" | "reset", payload?: string) {
  const { data: old } = await admin.from("ebook_email_otps").select("last_sent_at").eq("email", email).eq("purpose", purpose).maybeSingle();
  if (old?.last_sent_at && Date.now() - new Date(old.last_sent_at).getTime() < 60_000) {
    throw new Error("Please wait 60 seconds before requesting another code.");
  }
  const otp = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
  let recipientName = "Reader";
  if (payload) {
    try { recipientName = String(JSON.parse(payload).fullName || "Reader"); }
    catch { recipientName = "Reader"; }
  }
  await sendEmail(email, otp, recipientName);
  const row = {
    email, purpose, code_hash: await sha(otpPepper + ":" + otp),
    payload_ciphertext: payload ? await encrypt(payload) : null,
    expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
    attempts: 0, last_sent_at: new Date().toISOString(),
  };
  const { error } = await admin.from("ebook_email_otps").upsert(row, { onConflict: "email,purpose" });
  if (error) throw error;
}
async function consumeOtp(email: string, purpose: "signup" | "reset", otp: string) {
  const { data: row, error } = await admin.from("ebook_email_otps").select("*").eq("email", email).eq("purpose", purpose).maybeSingle();
  if (error || !row) throw new Error("The code is invalid or expired. Request a new code.");
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await admin.from("ebook_email_otps").delete().eq("email", email).eq("purpose", purpose);
    throw new Error("The code has expired. Request a new one.");
  }
  if (row.attempts >= 5) throw new Error("Too many incorrect attempts. Request a new code.");
  const matches = await sha(otpPepper + ":" + otp) === row.code_hash;
  if (!matches) {
    await admin.from("ebook_email_otps").update({ attempts: row.attempts + 1 }).eq("email", email).eq("purpose", purpose);
    throw new Error("The code is incorrect. Please try again.");
  }
  await admin.from("ebook_email_otps").delete().eq("email", email).eq("purpose", purpose);
  return row;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const origin = req.headers.get("Origin");
  if (origin && origin !== "https://swrang120.github.io") return json({ error: "Origin not allowed." }, 403);
  try {
    if (!serviceRoleKey || !otpPepper || !encryptionKeyB64) throw new Error("OTP backend secrets are not configured.");
    if (!EMAILJS_PRIVATE_KEY) throw new Error("EmailJS Private Key is missing in Supabase Edge Function secrets (EMAILJS_PRIVATE_KEY).");
    const body = await req.json();
    const action = String(body.action || "");
    const email = String(body.email || "").trim().toLowerCase();
    if (action === "validate_referral_code") {
      const code = String(body.referralCode || "").trim().toUpperCase();
      if (!/^[A-Z0-9]{6,24}$/.test(code)) return json({ valid: false, error: "Referral ID not found." });
      const { data: profile, error } = await admin.from("ebook_referral_profiles").select("display_name").eq("referral_code", code).maybeSingle();
      if (error) throw error;
      return profile ? json({ valid: true, referrerName: profile.display_name }) : json({ valid: false, error: "Referral ID not found." });
    }
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);

    if (action === "send_signup_otp") {
      const fullName = String(body.fullName || "").trim(), mobileInput = String(body.mobile || "").trim(), referralCode = String(body.referralCode || "").trim().toUpperCase();
      const mobile = normalizeMobile(mobileInput);
      if (!fullName || fullName.length > 80 || !mobile) {
        return json({ code: "invalid_mobile", error: "कृपया सही 10-digit Indian mobile number या +91 के साथ नंबर डालें।" }, 400);
      }
      const conflict = await signupConflict(email, mobile);
      if (conflict) return conflictResponse(conflict);
      if (referralCode) { const { data: referrer, error } = await admin.from("ebook_referral_profiles").select("user_id").eq("referral_code", referralCode).maybeSingle(); if (error) throw error; if (!referrer) return json({ code: "invalid_referral", error: "Referral ID not found." }, 400); }
      await issueOtp(email, "signup", JSON.stringify({ fullName, mobile, referralCode }));
      return json({ ok: true, expiresIn: 300, resendAfter: 60 });
    }
    if (action === "verify_signup_otp") {
      const otp = String(body.otp || "");
      if (!/^\d{6}$/.test(otp)) return json({ error: "Enter the 6-digit code." }, 400);
      const row = await consumeOtp(email, "signup", otp);
      const details = JSON.parse(await decrypt(row.payload_ciphertext));
      const conflict = await signupConflict(email, details.mobile);
      if (conflict) return conflictResponse(conflict);
      const ticket = bytesToBase64(crypto.getRandomValues(new Uint8Array(32)));
      const { error } = await admin.from("ebook_signup_verifications").upsert({
        email, full_name: details.fullName, mobile: details.mobile, referral_code: details.referralCode || null,
        ticket_hash: await sha(otpPepper + ":" + ticket),
        verified_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
      }, { onConflict: "email" });
      if (error) throw error;
      return json({ ok: true, verified: true, ticket });
    }
    if (action === "create_signup_account") {
      const password = String(body.password || ""), ticket = String(body.ticket || "");
      if (password.length < 8 || password.length > 128 || ticket.length < 30 || ticket.length > 200) return json({ error: "Your verified session is invalid. Please verify your Gmail again." }, 400);
      const { data: verification, error: lookupError } = await admin.from("ebook_signup_verifications")
        .select("full_name,mobile,referral_code,expires_at,ticket_hash").eq("email", email).maybeSingle();
      if (lookupError) throw lookupError;
      if (!verification || new Date(verification.expires_at).getTime() < Date.now()) {
        if (verification) await admin.from("ebook_signup_verifications").delete().eq("email", email);
        return json({ error: "Your verified session expired. Please verify your Gmail again." }, 400);
      }
      if (!verification.ticket_hash || await sha(otpPepper + ":" + ticket) !== verification.ticket_hash) {
        return json({ error: "Your verified session is invalid. Please verify your Gmail again." }, 403);
      }
      const conflict = await signupConflict(email, verification.mobile);
      if (conflict) return conflictResponse(conflict);
      let referrerId: string | null = null;
      if (verification.referral_code) { const { data: referrer, error } = await admin.from("ebook_referral_profiles").select("user_id").eq("referral_code", verification.referral_code).maybeSingle(); if (error) throw error; if (!referrer) return json({ code: "invalid_referral", error: "Referral ID not found. Please edit signup details and verify again." }, 400); referrerId = referrer.user_id; }
      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
        user_metadata: { full_name: verification.full_name, mobile: verification.mobile, mobile_number: verification.mobile },
      });
      if (error) {
        if (String(error.message || "").toLowerCase().includes("already")) return conflictResponse("email");
        throw new Error(error.message);
      }
      if (referrerId === data.user.id) { await admin.auth.admin.deleteUser(data.user.id); return json({ code: "invalid_referral", error: "You cannot use your own referral ID." }, 400); }
      const { error: contactError } = await admin.from("ebook_user_contacts").insert({
        user_id: data.user.id, email, mobile_number: verification.mobile,
      });
      if (contactError) {
        await admin.auth.admin.deleteUser(data.user.id);
        if (contactError.code === "23505" && String(contactError.message || "").toLowerCase().includes("mobile")) return conflictResponse("mobile");
        if (contactError.code === "23505") return conflictResponse("email");
        throw contactError;
      }
      if (referrerId) { const { error: referralError } = await admin.from("ebook_referral_profiles").update({ referred_by: referrerId }).eq("user_id", data.user.id).is("referred_by", null); if (referralError) { await admin.from("ebook_user_contacts").delete().eq("user_id", data.user.id); await admin.auth.admin.deleteUser(data.user.id); throw referralError; } }
      await admin.from("ebook_signup_verifications").delete().eq("email", email);
      return json({ ok: true, userId: data.user.id });
    }
    if (action === "send_reset_otp") {
      const user = await findUser(email);
      if (user) await issueOtp(email, "reset");
      return json({ ok: true });
    }
    if (action === "verify_reset_otp") {
      const otp = String(body.otp || ""), newPassword = String(body.newPassword || "");
      if (!/^\d{6}$/.test(otp) || newPassword.length < 8 || newPassword.length > 128) return json({ error: "Check the code and use a password of at least 8 characters." }, 400);
      await consumeOtp(email, "reset", otp);
      const user = await findUser(email);
      if (!user) return json({ error: "The code is invalid or expired. Request a new code." }, 400);
      const { error } = await admin.auth.admin.updateUserById(user.id, { password: newPassword });
      if (error) throw error;
      return json({ ok: true });
    }
    return json({ error: "Unknown request." }, 400);
  } catch (error) {
    console.error("email-otp:", error);
    return json({ error: error instanceof Error ? error.message : "Request failed." }, 400);
  }
});
