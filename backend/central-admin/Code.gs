/**
 * PBRSBT Central Admin — Google Apps Script backend foundation
 *
 * IMPORTANT:
 * - This is a NEW, separate project. Do not paste into either legacy project.
 * - Run setupCentralAdmin() manually once from this project.
 * - Deploy only after reviewing the companion setup guide and testing.
 * - Firebase ID tokens are checked server-side through Google's tokeninfo endpoint.
 *   This is suitable as a lightweight Spark-compatible bootstrap, but should be
 *   monitored for quota/availability and is not a substitute for a dedicated
 *   production identity-verification service.
 */

const CENTRAL_ADMIN_CONFIG = Object.freeze({
  FIREBASE_PROJECT_ID: 'sanatan-trust-app',
  PRIMARY_ADMINS: [
    'pbrsbtofficial@gmail.com',
    'sanjoyartofliving@gmail.com'
  ],
  SPREADSHEET_PROPERTY: 'CENTRAL_ADMIN_SPREADSHEET_ID',
  TOKENINFO_URL: 'https://oauth2.googleapis.com/tokeninfo?id_token='
});

const ADMIN_HEADERS = {
  Admins: ['email', 'role', 'active', 'permissions_json', 'created_at', 'created_by', 'updated_at'],
  AuditLog: ['timestamp', 'actor_email', 'action', 'target_email', 'details_json'],
  Settings: ['key', 'value', 'updated_at']
};

const DEFAULT_PERMISSIONS = [
  'members.view',
  'members.review',
  'education.view',
  'education.manage',
  'donations.view',
  'donations.manage',
  'events.manage',
  'reports.view',
  'admins.manage'
];

function setupCentralAdmin() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty(CENTRAL_ADMIN_CONFIG.SPREADSHEET_PROPERTY);
  let ss;

  if (id) {
    ss = SpreadsheetApp.openById(id);
  } else {
    ss = SpreadsheetApp.create('PBRSBT Central Admin — Private');
    props.setProperty(CENTRAL_ADMIN_CONFIG.SPREADSHEET_PROPERTY, ss.getId());
  }

  Object.keys(ADMIN_HEADERS).forEach(function(name) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, ADMIN_HEADERS[name].length)
        .setValues([ADMIN_HEADERS[name]]);
      sheet.setFrozenRows(1);
    }
  });

  const admins = ss.getSheetByName('Admins');
  const existing = admins.getLastRow() > 1
    ? admins.getRange(2, 1, admins.getLastRow() - 1, 1).getDisplayValues().flat()
    : [];

  CENTRAL_ADMIN_CONFIG.PRIMARY_ADMINS.forEach(function(email) {
    if (existing.indexOf(email) === -1) {
      admins.appendRow([
        email, 'PRIMARY_ADMIN', true,
        JSON.stringify(DEFAULT_PERMISSIONS),
        new Date(), 'SYSTEM_BOOTSTRAP', new Date()
      ]);
    }
  });

  audit_('SYSTEM_BOOTSTRAP', 'setupCentralAdmin', '', {
    spreadsheetId: ss.getId()
  });
  return 'Central Admin spreadsheet ready: ' + ss.getUrl();
}

/**
 * Call this from a server-side Apps Script function, never trust a role sent
 * by the browser. The token audience, issuer, expiry and verified email are
 * checked before reading the role table.
 */
function getVerifiedAdminContext(idToken) {
  const claims = verifyFirebaseIdToken_(idToken);
  const email = String(claims.email || '').toLowerCase();
  if (!email || !(claims.email_verified === true || String(claims.email_verified).toLowerCase() === 'true')) {
    throw new Error('A verified Google/Firebase email is required.');
  }

  const ss = getAdminSpreadsheet_();
  const sheet = ss.getSheetByName('Admins');
  if (!sheet || sheet.getLastRow() < 2) throw new Error('Admin setup is incomplete.');

  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, ADMIN_HEADERS.Admins.length).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).toLowerCase() === email && rows[i][2] === true) {
      return {
        email: email,
        role: String(rows[i][1]),
        permissions: JSON.parse(rows[i][3] || '[]')
      };
    }
  }
  throw new Error('এই অ্যাকাউন্টের Central Admin access নেই।');
}

function getMyAdminContext(idToken) {
  const actor = getVerifiedAdminContext(idToken);
  return { email: actor.email, role: actor.role, permissions: actor.permissions || [] };
}

function verifyFirebaseIdToken_(idToken) {
  if (!idToken || typeof idToken !== 'string') throw new Error('Missing Firebase ID token.');

  const response = UrlFetchApp.fetch(
    CENTRAL_ADMIN_CONFIG.TOKENINFO_URL + encodeURIComponent(idToken),
    { muteHttpExceptions: true }
  );
  if (response.getResponseCode() !== 200) throw new Error('Firebase token verification failed.');

  const claims = JSON.parse(response.getContentText());
  const now = Math.floor(Date.now() / 1000);
  if (claims.aud !== CENTRAL_ADMIN_CONFIG.FIREBASE_PROJECT_ID) throw new Error('Invalid token audience.');
  if (claims.iss !== 'https://securetoken.google.com/' + CENTRAL_ADMIN_CONFIG.FIREBASE_PROJECT_ID) {
    throw new Error('Invalid token issuer.');
  }
  if (!claims.sub || Number(claims.exp) <= now || Number(claims.iat) > now + 60) {
    throw new Error('Expired or invalid Firebase token.');
  }
  return claims;
}

function listAdmins(idToken) {
  const actor = getVerifiedAdminContext(idToken);
  requirePermission_(actor, 'admins.manage');
  const sheet = getAdminSpreadsheet_().getSheetByName('Admins');
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, ADMIN_HEADERS.Admins.length)
    .getValues()
    .map(function(r) {
      return {
        email: r[0], role: r[1], active: r[2] === true,
        permissions: JSON.parse(r[3] || '[]'),
        createdAt: r[4]
      };
    });
}

function createSubAdmin(idToken, email, permissions) {
  const actor = getVerifiedAdminContext(idToken);
  if (actor.role !== 'PRIMARY_ADMIN') throw new Error('শুধু Primary Admin Sub-Admin তৈরি করতে পারবেন.');

  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('সঠিক email দিন।');
  if (CENTRAL_ADMIN_CONFIG.PRIMARY_ADMINS.indexOf(email) !== -1) {
    throw new Error('এই email Primary Admin allowlist-এ আছে।');
  }

  const allowed = DEFAULT_PERMISSIONS.filter(function(p) { return p !== 'admins.manage'; });
  const selected = Array.isArray(permissions)
    ? permissions.filter(function(p) { return allowed.indexOf(p) !== -1; })
    : [];
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getAdminSpreadsheet_().getSheetByName('Admins');
    const rows = sheet.getLastRow() > 1
      ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues()
      : [];
    const found = rows.some(function(r) { return String(r[0]).toLowerCase() === email; });
    if (found) throw new Error('এই email আগে থেকেই তালিকায় আছে।');
    sheet.appendRow([email, 'SUB_ADMIN', true, JSON.stringify(selected), new Date(), actor.email, new Date()]);
    audit_(actor.email, 'CREATE_SUB_ADMIN', email, { permissions: selected });
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function setSubAdminPermissions(idToken, email, permissions) {
  const actor = getVerifiedAdminContext(idToken);
  if (actor.role !== 'PRIMARY_ADMIN') throw new Error('শুধু Primary Admin এই কাজ করতে পারবেন।');
  email = String(email || '').trim().toLowerCase();
  const allowed = DEFAULT_PERMISSIONS.filter(function(p) { return p !== 'admins.manage'; });
  const selected = Array.isArray(permissions) ? Array.from(new Set(permissions.filter(function(p) { return allowed.indexOf(p) !== -1; }))) : [];
  const sheet = getAdminSpreadsheet_().getSheetByName('Admins');
  if (!sheet || sheet.getLastRow() < 2) throw new Error('কোনো Sub-Admin পাওয়া যায়নি।');
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, ADMIN_HEADERS.Admins.length).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).toLowerCase() === email && String(rows[i][1]) === 'SUB_ADMIN') {
      sheet.getRange(i + 2, 4).setValue(JSON.stringify(selected));
      sheet.getRange(i + 2, 7).setValue(new Date());
      audit_(actor.email, 'UPDATE_SUB_ADMIN_PERMISSIONS', email, { permissions: selected });
      return { success: true, email: email, permissions: selected };
    }
  }
  throw new Error('Sub-Admin পাওয়া যায়নি।');
}

function setSubAdminActive(idToken, email, active) {
  const actor = getVerifiedAdminContext(idToken);
  if (actor.role !== 'PRIMARY_ADMIN') throw new Error('শুধু Primary Admin এই কাজ করতে পারবেন.');
  email = String(email || '').trim().toLowerCase();
  const sheet = getAdminSpreadsheet_().getSheetByName('Admins');
  if (sheet.getLastRow() < 2) throw new Error('কোনো Admin পাওয়া যায়নি।');
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).toLowerCase() === email && rows[i][1] === 'SUB_ADMIN') {
      sheet.getRange(i + 2, 3).setValue(active === true);
      sheet.getRange(i + 2, 7).setValue(new Date());
      audit_(actor.email, active === true ? 'ACTIVATE_SUB_ADMIN' : 'REVOKE_SUB_ADMIN', email, {});
      return { success: true };
    }
  }
  throw new Error('Sub-Admin পাওয়া যায়নি।');
}

function requirePermission_(actor, permission) {
  if (actor.role === 'PRIMARY_ADMIN') return;
  if (actor.permissions.indexOf(permission) === -1) throw new Error('এই কাজের অনুমতি নেই।');
}

function getAdminSpreadsheet_() {
  const id = PropertiesService.getScriptProperties()
    .getProperty(CENTRAL_ADMIN_CONFIG.SPREADSHEET_PROPERTY);
  if (!id) throw new Error('প্রথমে setupCentralAdmin() চালান।');
  return SpreadsheetApp.openById(id);
}

function audit_(actor, action, target, details) {
  const ss = getAdminSpreadsheet_();
  const sheet = ss.getSheetByName('AuditLog');
  if (sheet) sheet.appendRow([new Date(), actor, action, target, JSON.stringify(details || {})]);
}
