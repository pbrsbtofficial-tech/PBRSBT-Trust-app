const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { google } = require("googleapis");

initializeApp();
const SHEET_ID = process.env.SANATAN_TRUST_SHEET_ID;
const ALLOWED_ROLES = new Set(["general_user", "student", "teacher"]);
const PRIMARY_ADMIN_EMAILS = new Set([
  "pbrsbtofficial@gmail.com",
  "sanjoyartofliving@gmail.com"
]);
const SUBADMIN_PERMISSIONS = new Set([
  "members_read",
  "members_approve",
  "content_manage",
  "payments_review",
  "reports_view"
]);

function normalizedEmail(value) {
  return String(value || "").trim().toLowerCase();
}

async function requirePrimaryAdmin(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Please sign in first.");
  const caller = await getAuth().getUser(request.auth.uid);
  const email = normalizedEmail(caller.email);
  if (!caller.emailVerified || !PRIMARY_ADMIN_EMAILS.has(email)) {
    throw new HttpsError("permission-denied", "Primary Admin access required.");
  }
  return caller;
}

async function appendRow(tab, values) {
  if (!SHEET_ID) throw new HttpsError("failed-precondition", "Admin has not configured the Google Sheet.");
  const auth = new google.auth.GoogleAuth({ scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  const sheets = google.sheets({ version: "v4", auth });
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID, range: tab + "!A:Z", valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS", requestBody: { values: [values] }
  });
}

// The two designated Primary Admins can safely activate their own admin claim
// after signing in with a verified email address.
exports.syncMyAdminAccess = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Please sign in first.");
  const user = await getAuth().getUser(request.auth.uid);
  if (!user.emailVerified || !PRIMARY_ADMIN_EMAILS.has(normalizedEmail(user.email))) {
    throw new HttpsError("permission-denied", "This account is not a designated Primary Admin.");
  }
  await getAuth().setCustomUserClaims(user.uid, { ...(user.customClaims || {}), role: "admin", adminLevel: "primary" });
  return { ok: true, role: "admin", adminLevel: "primary" };
});

exports.adminListSubAdmins = onCall(async (request) => {
  await requirePrimaryAdmin(request);
  const auth = getAuth();
  const users = [];
  let pageToken;
  do {
    const page = await auth.listUsers(1000, pageToken);
    users.push(...page.users.filter(user => user.customClaims?.role === "subadmin").map(user => ({
      uid: user.uid,
      email: user.email || "",
      displayName: user.displayName || "",
      permissions: Array.isArray(user.customClaims?.permissions) ? user.customClaims.permissions : [],
      disabled: user.disabled
    })));
    pageToken = page.pageToken;
  } while (pageToken);
  return { subAdmins: users };
});

exports.adminSetSubAdmin = onCall(async (request) => {
  await requirePrimaryAdmin(request);
  const { email, permissions } = request.data || {};
  const cleanEmail = normalizedEmail(email);
  if (!cleanEmail || cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new HttpsError("invalid-argument", "Enter a valid email address.");
  }
  if (PRIMARY_ADMIN_EMAILS.has(cleanEmail)) {
    throw new HttpsError("failed-precondition", "A Primary Admin cannot be changed to Sub-Admin.");
  }
  if (!Array.isArray(permissions) || permissions.length === 0 ||
      permissions.some(permission => !SUBADMIN_PERMISSIONS.has(permission)) ||
      new Set(permissions).size !== permissions.length) {
    throw new HttpsError("invalid-argument", "Choose one or more valid Sub-Admin permissions.");
  }
  let target;
  try {
    target = await getAuth().getUserByEmail(cleanEmail);
  } catch (error) {
    if (error.code === "auth/user-not-found") {
      throw new HttpsError("not-found", "This email does not have a Firebase account yet. Ask the person to register first.");
    }
    throw error;
  }
  if (!target.emailVerified) throw new HttpsError("failed-precondition", "The user's email must be verified first.");
  const existing = target.customClaims || {};
  await getAuth().setCustomUserClaims(target.uid, {
    ...existing,
    role: "subadmin",
    adminLevel: "sub",
    permissions: [...permissions]
  });
  return { ok: true, email: cleanEmail, permissions: [...permissions] };
});

exports.adminRemoveSubAdmin = onCall(async (request) => {
  await requirePrimaryAdmin(request);
  const { uid } = request.data || {};
  if (typeof uid !== "string" || !uid.trim()) {
    throw new HttpsError("invalid-argument", "A valid user ID is required.");
  }
  const target = await getAuth().getUser(uid);
  if (PRIMARY_ADMIN_EMAILS.has(normalizedEmail(target.email))) {
    throw new HttpsError("permission-denied", "Primary Admin access cannot be removed here.");
  }
  if (target.customClaims?.role !== "subadmin") {
    throw new HttpsError("failed-precondition", "This user is not a Sub-Admin.");
  }
  const claims = { ...(target.customClaims || {}) };
  delete claims.adminLevel;
  delete claims.permissions;
  claims.role = "general_user";
  await getAuth().setCustomUserClaims(uid, claims);
  return { ok: true };
});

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
  await requirePrimaryAdmin(request);
  const { uid, role } = request.data || {};
  if (typeof uid !== "string" || !["general_user", "student", "teacher"].includes(role)) {
    throw new HttpsError("invalid-argument", "Invalid user or role.");
  }
  const target = await getAuth().getUser(uid);
  if (PRIMARY_ADMIN_EMAILS.has(normalizedEmail(target.email))) {
    throw new HttpsError("permission-denied", "Primary Admin roles cannot be changed here.");
  }
  await getAuth().setCustomUserClaims(uid, { ...(target.customClaims || {}), role });
  return { ok: true };
});
