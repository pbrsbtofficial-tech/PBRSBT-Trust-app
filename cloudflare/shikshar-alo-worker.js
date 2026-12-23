/**
 * Cloudflare Worker bridge for Shikshar Alo.
 * Add Worker environment variable GAS_URL = Apps Script Web App /exec URL.
 * GitHub Pages frontend sends JSON { action, args } to this Worker.
 */
const ALLOWED_ORIGIN = "https://pbrsbtofficial-tech.github.io";
const ACTIONS = new Set([
  "getPublicData", "registerStudent", "login", "logout",
  "submitApplication", "submitPayment", "reviewPayment",
  "resumePendingPayment", "getDashboard", "signDocument",
  "createLiveClass", "changePassword", "getPublicContent", "adminGetContent", "adminSaveAnnouncement", "adminDeleteAnnouncement", "adminSaveOption", "adminDeleteOption"
]);
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (origin !== ALLOWED_ORIGIN) return Response.json({ok:false,message:"Origin not allowed"}, {status:403,headers:cors});
    if (request.method !== "POST") return Response.json({ok:false,message:"POST required"}, {status:405,headers:cors});
    if (!env.GAS_URL) return Response.json({ok:false,message:"Worker secret GAS_URL is not configured."},{status:500,headers:cors});
    let body;
    try { body = await request.json(); } catch {
      return Response.json({ok:false,message:"Invalid JSON"},{status:400,headers:cors});
    }
    if (!body || !ACTIONS.has(body.action) || !Array.isArray(body.args)) {
      return Response.json({ok:false,message:"Invalid action or arguments"},{status:400,headers:cors});
    }
    try {
      const upstream = await fetch(env.GAS_URL, {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify(body)
      });
      const payload = await upstream.text();
      return new Response(payload, {
        status: upstream.ok ? 200 : upstream.status,
        headers:{...cors,"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}
      });
    } catch {
      return Response.json({ok:false,message:"Backend-এর সঙ্গে যোগাযোগ করা যায়নি।"},{status:502,headers:cors});
    }
  }
};
