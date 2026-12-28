/**
 * Separate Cloudflare Worker for the Central Admin API.
 * Configure env.GAS_URL with the NEW Central Admin Apps Script /exec URL.
 * Do not point this Worker at the Shikshar Alo or legacy Apps Script URLs.
 *
 * CORS/origin checks are browser controls, not authentication. Every privileged
 * action is independently authorized by the Apps Script server using Firebase
 * ID-token verification and the private Admins/MemberAccounts tables.
 */
const ALLOWED_ORIGIN = "https://pbrsbtofficial-tech.github.io";
const ACTIONS = new Set([
  "requestMemberApproval",
  "listPendingMemberApprovals",
  "approveMemberRequest",
  "findMemberForApproval",
  "issueMemberActivationCode",
  "verifyMemberActivationCode",
  "completeMemberActivation",
  "getMemberAccessStatus",
  "listAdmins",
  "listMemberAccounts", "setMemberPermissions",
  "listMemberCardRecords",
  "createSubAdmin",
  "setSubAdminActive", "setSubAdminPermissions", "getMyAdminContext", "getQuizDashboard", "listQuizApplications", "reviewQuizPayment", "getApprovalDashboard", "listAnnouncements", "publishAnnouncement", "deactivateAnnouncement", "getActiveAnnouncements", "submitGrievance", "listGrievances", "updateGrievanceStatus", "submitEventRegistration", "submitVolunteerApplication", "submitProgramReport", "getQuizDashboard", "listQuizApplications", "reviewQuizPayment"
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
    if (origin !== ALLOWED_ORIGIN) {
      return Response.json({ ok: false, message: "Origin not allowed." }, { status: 403, headers: cors });
    }
    if (request.method !== "POST") {
      return Response.json({ ok: false, message: "POST required." }, { status: 405, headers: cors });
    }
    if (!env.GAS_URL) {
      return Response.json({ ok: false, message: "Central Admin GAS_URL is not configured." }, { status: 503, headers: cors });
    }
    let body;
    try { body = await request.json(); }
    catch { return Response.json({ ok: false, message: "Invalid JSON." }, { status: 400, headers: cors }); }
    if (!body || !ACTIONS.has(body.action) || !Array.isArray(body.args)) {
      return Response.json({ ok: false, message: "Invalid action or arguments." }, { status: 400, headers: cors });
    }
    try {
      const upstream = await fetch(env.GAS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        redirect: "follow"
      });
      const raw = await upstream.text();
      // Apps Script sometimes redirects to an HTML sign-in/error page when the
      // Web App deployment or access setting is wrong. Never label that HTML as JSON.
      try {
        JSON.parse(raw);
      } catch (_) {
        return Response.json({
          ok: false,
          message: "Apps Script থেকে JSON আসেনি; HTML page এসেছে। GAS_URL-এ সঠিক /exec URL দিন, Apps Script Web App-টি নতুন version হিসেবে Deploy করুন এবং access 'Anyone' করুন।",
          upstreamStatus: upstream.status,
          upstreamContentType: upstream.headers.get("Content-Type") || "unknown"
        }, { status: 502, headers: cors });
      }
      return new Response(raw, {
        status: upstream.ok ? 200 : upstream.status,
        headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
      });
    } catch {
      return Response.json({ ok: false, message: "Central Admin backend unavailable." }, { status: 502, headers: cors });
    }
  }
};
