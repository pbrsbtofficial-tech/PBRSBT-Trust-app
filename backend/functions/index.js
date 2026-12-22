const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { google } = require("googleapis");

initializeApp();
const SHEET_ID = process.env.SANATAN_TRUST_SHEET_ID;
const ALLOWED_ROLES = new Set(["general_user", "student", "teacher"]);

async function appendRow(tab, values) {
  if (!SHEET_ID) throw new HttpsError("failed-precondition", "Admin has not configured the Google Sheet.");
  const auth = new google.auth.GoogleAuth({ scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  const sheets = google.sheets({ version: "v4", auth });
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID, range: tab + "!A:Z", valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS", requestBody: { values: [values] }
  });
}

exports.registerProfile = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Please sign in first.");
  const { fullName, phone = "", role = "general_user" } = request.data || {};
  if (typeof fullName !== "string" || fullName.trim().length < 2 || fullName.length > 100) {
    throw new HttpsError("invalid-argument", "Enter your full name.");
  }
  if (!ALLOWED_ROLES.has(role)) throw new HttpsError("permission-denied", "This role cannot be self-assigned.");
  const user = await getAuth().getUser(request.auth.uid);
  const now = new Date().toISOString();
  await appendRow("Users", [request.auth.uid, user.email || "", fullName.trim(), String(phone).slice(0, 30), role, "pending", now, now]);
  if (role === "student") await appendRow("Students", [request.auth.uid, request.auth.uid, "", "", "", now]);
  if (role === "teacher") await appendRow("Teachers", [request.auth.uid, request.auth.uid, "", "", "", "pending", now]);
  return { ok: true, status: "pending" };
});

exports.adminSetUserRole = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Please sign in first.");
  const caller = await getAuth().getUser(request.auth.uid);
  if (caller.customClaims?.role !== "admin") throw new HttpsError("permission-denied", "Admin access required.");
  const { uid, role } = request.data || {};
  if (typeof uid !== "string" || !["general_user", "student", "teacher", "admin"].includes(role)) {
    throw new HttpsError("invalid-argument", "Invalid user or role.");
  }
  await getAuth().setCustomUserClaims(uid, { role });
  return { ok: true };
});
