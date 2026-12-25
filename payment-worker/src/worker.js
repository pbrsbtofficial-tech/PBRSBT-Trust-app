const corsHeaders = {
  "Access-Control-Allow-Origin": "https://pbrsbtofficial-tech.github.io",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Vary": "Origin"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map(x => x.toString(16).padStart(2, "0")).join("");
}

async function createOrder(request, env) {
  if (!env.DB || !env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) return json({ error: "Payment server is not configured." }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON." }, 400); }
  const name = String(body.name || "").trim().slice(0, 100);
  const mobile = String(body.mobile || "").replace(/\D/g, "");
  const email = String(body.email || "").trim().slice(0, 254);
  if (!name || !/^[0-9]{10}$/.test(mobile)) return json({ error: "Valid name and 10-digit mobile are required." }, 400);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Invalid email." }, 400);

  const receipt = "PBRSBT-" + crypto.randomUUID().replace(/-/g, "").slice(0, 18).toUpperCase();
  const auth = btoa(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET);
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "Authorization": "Basic " + auth, "Content-Type": "application/json" },
    body: JSON.stringify({ amount: 2500, currency: "INR", receipt, notes: { trust: "পশ্চিমবঙ্গ রাজ্য সনাতন ব্রাহ্মণ ট্রাস্ট", applicant_name: name, applicant_mobile: mobile } })
  });
  const order = await response.json();
  if (!response.ok || !order.id) return json({ error: "Could not create payment order." }, 502);
  await env.DB.prepare("INSERT INTO payments (order_id, receipt, name, mobile, email, amount, currency, status, created_at) VALUES (?, ?, ?, ?, ?, 2500, 'INR', 'created', ?)")
    .bind(order.id, receipt, name, mobile, email, new Date().toISOString()).run();
  return json({ order_id: order.id, receipt, amount: order.amount, currency: order.currency, key_id: env.RAZORPAY_KEY_ID });
}

async function orderStatus(url, env) {
  const orderId = url.searchParams.get("order_id") || "";
  if (!/^order_[A-Za-z0-9]+$/.test(orderId)) return json({ error: "Invalid order ID." }, 400);
  const row = await env.DB.prepare("SELECT receipt, status, payment_id, amount, currency FROM payments WHERE order_id = ?").bind(orderId).first();
  if (!row) return json({ error: "Order not found." }, 404);
  return json(row);
}

async function webhook(request, env) {
  if (!env.DB || !env.RAZORPAY_WEBHOOK_SECRET) return json({ error: "Webhook is not configured." }, 503);
  const raw = await request.text();
  const signature = request.headers.get("X-Razorpay-Signature") || "";
  const expected = await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, raw);
  if (!safeEqual(signature.toLowerCase(), expected)) return json({ error: "Invalid webhook signature." }, 401);
  const eventId = request.headers.get("x-razorpay-event-id") || "";
  let event;
  try { event = JSON.parse(raw); } catch { return json({ error: "Invalid event." }, 400); }
  if (eventId) {
    try { await env.DB.prepare("INSERT INTO webhook_events (event_id, received_at) VALUES (?, ?)").bind(eventId, new Date().toISOString()).run(); }
    catch { return json({ received: true, duplicate: true }); }
  }
  if (event.event === "payment.captured" || event.event === "order.paid") {
    const payment = event.payload?.payment?.entity;
    const orderId = payment?.order_id || event.payload?.order?.entity?.id;
    if (orderId) {
      await env.DB.prepare("UPDATE payments SET status = 'paid', payment_id = ?, paid_at = ? WHERE order_id = ?")
        .bind(payment?.id || null, new Date().toISOString(), orderId).run();
    }
  }
  return json({ received: true });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
    try {
      if (url.pathname === "/api/create-order" && request.method === "POST") return await createOrder(request, env);
      if (url.pathname === "/api/order-status" && request.method === "GET") return await orderStatus(url, env);
      if (url.pathname === "/api/razorpay-webhook" && request.method === "POST") return await webhook(request, env);
      return json({ error: "Not found." }, 404);
    } catch (error) {
      console.error("Payment worker error", error);
      return json({ error: "Server error." }, 500);
    }
  }
};
