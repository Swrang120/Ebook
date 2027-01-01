import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-razorpay-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
const secretKeys = (() => {
  try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); } catch { return {}; }
})();
const serviceRoleKey =
  secretKeys.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
  Deno.env.get("SERVICE_ROLE_KEY") || "";
const keyId = Deno.env.get("RAZORPAY_KEY_ID") || "";
const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET") || "";
const webhookSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET") || "";
const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const allowedOrigins = new Set([
  "https://swrang120.github.io",
  "https://ebooklearn.us.cc",
  "https://www.ebooklearn.us.cc",
]);

function hex(bytes: Uint8Array) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function hmac(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message))));
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function razorpayRequest(path: string, init: RequestInit = {}) {
  const auth = btoa(keyId + ":" + keySecret);
  const response = await fetch("https://api.razorpay.com/v1" + path, {
    ...init,
    headers: {
      Authorization: "Basic " + auth,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Razorpay API error", response.status, data?.error?.code || "unknown");
    throw new Error("Razorpay could not process this request. Please retry or contact support.");
  }
  return data;
}
async function authenticatedUser(req: Request) {
  const header = req.headers.get("Authorization") || "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) throw new Error("Please sign in again.");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new Error("Your login session expired. Please sign in again.");
  return data.user;
}
async function createOrder(userId: string, body: Record<string, unknown>, email: string) {
  let purpose = String(body.purpose || "");
  let bookId: string | null = null;
  let amount = 0;
  let sellerApplication: Record<string, string> | null = null;

  if (purpose === "book") {
    bookId = String(body.bookId || "").trim();
    if (!bookId || bookId.length > 180) throw new Error("Select a valid book.");
    const { data: sellerBook, error: sellerError } = await admin.from("ebook_seller_books")
      .select("id,price,status").eq("id", bookId).maybeSingle();
    if (sellerError) throw sellerError;
    if (sellerBook) {
      if (sellerBook.status !== "approved") throw new Error("This book is not currently available.");
      amount = Number(sellerBook.price);
    } else {
      const { data: platformBook, error } = await admin.from("ebook_platform_books")
        .select("book_id,price,active").eq("book_id", bookId).eq("active", true).maybeSingle();
      if (error) throw error;
      if (!platformBook) throw new Error("This book is not currently available.");
      amount = Number(platformBook.price);
    }
    const { data: owned, error: ownedError } = await admin.from("ebook_book_entitlements")
      .select("id").eq("user_id", userId).eq("book_id", bookId).eq("status", "active")
      .or("expires_at.is.null,expires_at.gt." + new Date().toISOString()).limit(1);
    if (ownedError) throw ownedError;
    if (owned?.length) throw new Error("You already have access to this book.");
  } else if (purpose === "seller_registration") {
    const fullName = String(body.fullName || "").trim();
    const marketName = String(body.marketName || "").trim();
    const whatsapp = String(body.whatsapp || "").trim().replace(/[\s()-]/g, "");
    const category = String(body.category || "").trim().toLowerCase();
    const primaryLanguage = String(body.primaryLanguage || "").trim();
    const countryRegion = String(body.countryRegion || "").trim();
    const penNameBio = String(body.penNameBio || "").trim().slice(0, 500);
    if (fullName.length < 2 || fullName.length > 100) throw new Error("Enter a valid full name.");
    if (marketName.length < 2 || marketName.length > 80) throw new Error("Enter a valid shop / market name.");
    if (!/^\+?[0-9]{10,15}$/.test(whatsapp)) throw new Error("Enter a valid WhatsApp number.");
    if (!["ebook", "poetry", "music lyrics"].includes(category)) throw new Error("Choose a valid seller category.");
    if (!["Assamese", "Bodo", "Hindi", "English", "Bengali", "Multiple", "Other"].includes(primaryLanguage)) throw new Error("Choose a valid primary language.");
    if (!["India", "International"].includes(countryRegion)) throw new Error("Choose a valid country / region.");
    if (body.guardianSupervised !== true) throw new Error("A parent or legal guardian must supervise this seller registration and payment.");
    const { data: existing, error } = await admin.from("ebook_seller_applications")
      .select("id").eq("user_id", userId).maybeSingle();
    if (error) throw error;
    if (existing) throw new Error("A seller application already exists for this account.");
    purpose = "seller_registration";
    amount = 49;
    sellerApplication = { fullName, marketName, whatsapp, category, email, primaryLanguage, countryRegion, penNameBio };
  } else {
    throw new Error("Unknown checkout purpose.");
  }

  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) throw new Error("Invalid checkout amount.");
  const order = await razorpayRequest("/orders", {
    method: "POST",
    body: JSON.stringify({
      amount: Math.round(amount * 100),
      currency: "INR",
      receipt: "EL-" + crypto.randomUUID().replace(/-/g, "").slice(0, 24),
      notes: { user_id: userId, purpose, book_id: bookId || "" },
    }),
  });
  const { error: saveError } = await admin.from("ebook_razorpay_orders").insert({
    user_id: userId,
    purpose,
    book_id: bookId,
    amount,
    currency: "INR",
    razorpay_order_id: order.id,
    status: "created",
    seller_application: sellerApplication,
  });
  if (saveError) throw saveError;
  return { keyId, orderId: order.id, amount: order.amount, currency: order.currency, name: "EBOOK LEARN", description: purpose === "book" ? "eBook purchase" : "Seller registration fee" };
}
async function confirmCapturedPayment(orderId: string, paymentId: string, expectedAmount: number) {
  const payment = await razorpayRequest("/payments/" + encodeURIComponent(paymentId));
  if (payment.status !== "captured" || payment.order_id !== orderId ||
      Number(payment.amount) !== Math.round(expectedAmount * 100) || payment.currency !== "INR") {
    throw new Error("Payment is not captured or its order amount does not match. No access has been granted.");
  }
  const { data, error } = await admin.rpc("ebook_fulfill_razorpay_order", {
    p_razorpay_order_id: orderId,
    p_razorpay_payment_id: paymentId,
  });
  if (error) throw error;
  return data;
}
async function verifyCheckout(userId: string, body: Record<string, unknown>) {
  const orderId = String(body.razorpay_order_id || "");
  const paymentId = String(body.razorpay_payment_id || "");
  const signature = String(body.razorpay_signature || "");
  if (!orderId || !paymentId || !/^[a-f0-9]{64}$/i.test(signature)) throw new Error("Payment confirmation details are incomplete.");
  const { data: order, error } = await admin.from("ebook_razorpay_orders")
    .select("id,user_id,purpose,amount,status,fulfilled_at").eq("razorpay_order_id", orderId)
    .eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!order) throw new Error("This checkout order does not belong to your account.");
  const expected = await hmac(keySecret, orderId + "|" + paymentId);
  if (!safeEqual(expected, signature.toLowerCase())) throw new Error("Payment signature verification failed.");
  const result = await confirmCapturedPayment(orderId, paymentId, Number(order.amount));
  return { ok: true, purpose: order.purpose, alreadyFulfilled: !!result?.already_fulfilled };
}
async function handleWebhook(req: Request) {
  if (!webhookSecret) return json({ error: "Webhook secret is not configured." }, 503);
  const raw = await req.text();
  const supplied = req.headers.get("x-razorpay-signature") || "";
  const expected = await hmac(webhookSecret, raw);
  if (!supplied || !safeEqual(expected, supplied.toLowerCase())) return json({ error: "Invalid webhook signature." }, 401);
  const event = JSON.parse(raw);
  if (event.event !== "payment.captured") return json({ ok: true, ignored: true });
  const payment = event.payload?.payment?.entity;
  const orderId = String(payment?.order_id || "");
  const paymentId = String(payment?.id || "");
  if (!orderId || !paymentId || payment?.status !== "captured" || payment?.currency !== "INR") {
    return json({ error: "Captured payment payload is incomplete." }, 400);
  }
  const { data: order, error } = await admin.from("ebook_razorpay_orders")
    .select("amount").eq("razorpay_order_id", orderId).maybeSingle();
  if (error) throw error;
  if (!order || Number(payment.amount) !== Math.round(Number(order.amount) * 100)) {
    return json({ error: "Webhook payment amount does not match the stored order." }, 400);
  }
  await confirmCapturedPayment(orderId, paymentId, Number(order.amount));
  return json({ ok: true });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const origin = req.headers.get("Origin");
  if (origin && !allowedOrigins.has(origin)) return json({ error: "Origin not allowed." }, 403);
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    if (!supabaseUrl || !serviceRoleKey || !keyId || !keySecret) {
      throw new Error("Razorpay server secrets are not configured. Ask the authorised account administrator to check Supabase secrets.");
    }
    if (req.headers.get("x-razorpay-signature")) return await handleWebhook(req);
    const user = await authenticatedUser(req);
    if (!user.email_confirmed_at) throw new Error("Please verify your EBOOK LEARN email before checkout.");
    const body = await req.json();
    const action = String(body.action || "");
    if (action === "create_order") return json(await createOrder(user.id, body, user.email || ""));
    if (action === "verify_payment") return json(await verifyCheckout(user.id, body));
    return json({ error: "Unknown checkout action." }, 400);
  } catch (error) {
    console.error("razorpay-checkout:", error);
    return json({ error: error instanceof Error ? error.message : "Checkout failed." }, 400);
  }
});
