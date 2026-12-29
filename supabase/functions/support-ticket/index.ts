import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://swrang120.github.io",
  "https://ebooklearn.us.cc",
  "https://www.ebooklearn.us.cc",
]);
const headersFor = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://ebooklearn.us.cc",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), { status, headers: { ...headersFor(origin), "Content-Type": "application/json" } });

const EMAILJS_SERVICE_ID = "service_e8av7vd";
const EMAILJS_TEMPLATE_ID = "template_gp17de9";
const EMAILJS_PUBLIC_KEY = "UeG_CCzG6W_JS-yQA";
const SUPPORT_RECIPIENT = "ebooklearnofficial@gmail.com";
const BUCKET = "ebook-support-attachments";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SERVICE_ROLE_KEY") || "";
const EMAILJS_PRIVATE_KEY = Deno.env.get("EMAILJS_PRIVATE_KEY") || "";
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });

const clean = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);
const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
function ticketNumber() {
  const year = new Date().getUTCFullYear();
  const number = crypto.getRandomValues(new Uint32Array(1))[0] % 90000 + 10000;
  return `#EBL-${year}-${number}`;
}
function decodeImage(value: string) {
  const match = value.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw new Error("Upload a JPG, PNG or WebP screenshot.");
  const binary = atob(match[2]);
  if (binary.length > 3 * 1024 * 1024) throw new Error("Screenshot must be 3 MB or smaller.");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { mime: match[1], bytes };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: headersFor(origin) });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return json({ error: "Origin not allowed." }, 403, origin);

  try {
    if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !EMAILJS_PRIVATE_KEY) {
      throw new Error("Support service is not fully configured on the server.");
    }
    const contentLength = Number(req.headers.get("content-length") || 0);
    if (contentLength > 4_500_000) return json({ error: "Request is too large. Keep the screenshot under 3 MB." }, 413, origin);
    const body = await req.json();
    const category = clean(body.category, 40);
    const subject = clean(body.subject, 120);
    const message = clean(body.message, 5000);
    const allowedCategories = ["Payment / Order", "Book Access", "Seller Account", "Technical Bug", "Other"];
    if (!allowedCategories.includes(category)) return json({ error: "Choose a valid issue category." }, 400, origin);
    if (subject.length < 3 || message.length < 10) return json({ error: "Enter a subject and a message with at least 10 characters." }, 400, origin);

    let authUser: any = null;
    const bearer = req.headers.get("Authorization") || "";
    const token = bearer.match(/^Bearer\s+(.+)$/i)?.[1];
    if (token) {
      const { data, error } = await admin.auth.getUser(token);
      if (!error) authUser = data.user;
    }
    const customerName = clean(authUser?.user_metadata?.full_name || authUser?.user_metadata?.name || body.name, 80);
    const customerEmail = clean(authUser?.email || body.email, 254).toLowerCase();
    if (customerName.length < 2 || !validEmail(customerEmail)) {
      return json({ error: "Enter your name and a valid contact email, or sign in to use your account details." }, 400, origin);
    }

    const { count, error: rateError } = await admin.from("ebook_support_tickets")
      .select("id", { count: "exact", head: true })
      .eq("customer_email", customerEmail)
      .gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
    if (rateError) throw rateError;
    if ((count || 0) >= 3) return json({ error: "A few tickets were already submitted recently. Please wait before sending another." }, 429, origin);

    let ticket = /^#EBL-\\d{4}-\\d{4}$/.test(clean(body.ticketNumber, 20)) ? clean(body.ticketNumber, 20) : ticketNumber();
    const { data: existingTicket, error: ticketLookupError } = await admin.from("ebook_support_tickets").select("id").eq("ticket_number", ticket).maybeSingle();
    if (ticketLookupError) throw ticketLookupError;
    if (existingTicket) ticket = ticketNumber();
    let attachmentPath: string | null = null;
    let attachmentUrl = "";
    let attachmentName = "";
    if (body.imageData) {
      const image = decodeImage(String(body.imageData));
      const ext = image.mime === "image/jpeg" ? "jpg" : image.mime === "image/png" ? "png" : "webp";
      attachmentName = `support-${ticket.replace(/[^A-Za-z0-9-]/g, "")}.${ext}`;
      attachmentPath = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await admin.storage.from(BUCKET).upload(attachmentPath, image.bytes, {
        contentType: image.mime, upsert: false,
      });
      if (uploadError) throw uploadError;
      const { data: signed, error: signedError } = await admin.storage.from(BUCKET).createSignedUrl(attachmentPath, 7 * 24 * 60 * 60);
      if (signedError) throw signedError;
      attachmentUrl = new URL(signed.signedUrl, SUPABASE_URL).toString();
    }

    const { error: insertError } = await admin.from("ebook_support_tickets").insert({
      ticket_number: ticket, user_id: authUser?.id || null,
      customer_name: customerName, customer_email: customerEmail,
      category, subject, message, attachment_path: attachmentPath,
    });
    if (insertError) throw insertError;

    const sent = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: EMAILJS_SERVICE_ID,
        template_id: EMAILJS_TEMPLATE_ID,
        user_id: EMAILJS_PUBLIC_KEY,
        accessToken: EMAILJS_PRIVATE_KEY,
        template_params: {
          to_email: SUPPORT_RECIPIENT,
          to_name: "EBOOK LEARN Support",
          ticket_id: ticket,
          ticket_number: ticket,
          user_name: customerName,
          user_email: customerEmail,
          category,
          subject,
          message: message,
          created_at: new Date().toISOString(),
          attachment_url: attachmentUrl,
          attachment_name: attachmentName,
          has_attachment: attachmentUrl ? "yes" : "no",
          app_name: "EBOOK LEARN",
        },
      }),
    });
    if (!sent.ok) {
      const detail = await sent.text();
      console.error("EmailJS support delivery failed:", sent.status, detail.slice(0, 500));
      return json({ error: "Your ticket was recorded, but email delivery is temporarily unavailable. Please keep this ticket number and try again later.", ticketNumber: ticket, recorded: true }, 502, origin);
    }
    return json({ ok: true, ticketNumber: ticket }, 200, origin);
  } catch (error) {
    console.error("support-ticket:", error);
    return json({ error: error instanceof Error ? error.message : "Could not submit your support ticket." }, 400, origin);
  }
});