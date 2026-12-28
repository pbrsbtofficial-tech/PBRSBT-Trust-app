

/************************************************************
 * INCLUDED SOURCE: backend/central-admin/Code.gs
 ************************************************************/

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
  FIREBASE_WEB_API_KEY: 'AIzaSyCk1urODMerKXUCIA6DBa7pftviFbWiMck',
  IDENTITY_LOOKUP_URL: 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='
});

const ADMIN_HEADERS = {
  Admins: ['email', 'role', 'active', 'permissions_json', 'created_at', 'created_by', 'updated_at'],
  AuditLog: ['timestamp', 'actor_email', 'action', 'target_email', 'details_json'],
  Settings: ['key', 'value', 'updated_at']
};

const DEFAULT_PERMISSIONS = ['members.view','members.review','announcements.manage','grievances.view','grievances.manage','quiz.view','quiz.review','events.manage','reports.view'];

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

function verifyFirebaseIdToken_(idToken) {
  if (!idToken || typeof idToken !== 'string') throw new Error('Missing Firebase ID token.');

  // Firebase ID tokens must be checked by Firebase Identity Toolkit,
  // not Google's OAuth tokeninfo endpoint (which is for OAuth ID tokens).
  const response = UrlFetchApp.fetch(
    CENTRAL_ADMIN_CONFIG.IDENTITY_LOOKUP_URL + encodeURIComponent(CENTRAL_ADMIN_CONFIG.FIREBASE_WEB_API_KEY),
    {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ idToken: idToken }),
      muteHttpExceptions: true
    }
  );
  const status = response.getResponseCode();
  if (status !== 200) {
    let reason = 'Firebase token verification failed.';
    try {
      const errorBody = JSON.parse(response.getContentText());
      const detail = errorBody && errorBody.error && errorBody.error.message;
      if (detail === 'INVALID_ID_TOKEN' || detail === 'TOKEN_EXPIRED') reason = 'Firebase login token মেয়াদোত্তীর্ণ। আবার Login করুন।';
    } catch (_) {}
    throw new Error(reason);
  }

  const result = JSON.parse(response.getContentText());
  const user = result && result.users && result.users[0];
  if (!user || !user.localId || user.disabled === true) {
    throw new Error('Firebase account পাওয়া যায়নি বা নিষ্ক্রিয়।');
  }
  // The successful accounts:lookup response proves Firebase accepted this
  // ID token. Preserve the claim names used by the existing app functions.
  return {
    sub: String(user.localId),
    email: String(user.email || ''),
    email_verified: user.emailVerified === true,
    aud: CENTRAL_ADMIN_CONFIG.FIREBASE_PROJECT_ID,
    iss: 'https://securetoken.google.com/' + CENTRAL_ADMIN_CONFIG.FIREBASE_PROJECT_ID
  };
}

function getMyAdminContext(idToken) {
  const actor = getVerifiedAdminContext(idToken);
  return { email: actor.email, role: actor.role, permissions: actor.permissions || [] };
}
function listAdmins(idToken) {
  const actor = getVerifiedAdminContext(idToken);
  if (actor.role !== 'PRIMARY_ADMIN') throw new Error('শুধু Primary Admin Admin তালিকা দেখতে পারবেন।');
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

  const allowed = DEFAULT_PERMISSIONS.slice();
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
  if (actor.role !== 'PRIMARY_ADMIN') throw new Error('শুধু Primary Admin Permission পরিবর্তন করতে পারবেন।');
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('সঠিক email দিন।');
  const selected = Array.isArray(permissions) ? Array.from(new Set(permissions.filter(p => DEFAULT_PERMISSIONS.indexOf(p) !== -1))) : [];
  const sheet = getAdminSpreadsheet_().getSheetByName('Admins');
  if (!sheet || sheet.getLastRow() < 2) throw new Error('Sub-Admin পাওয়া যায়নি।');
  const rows = sheet.getRange(2,1,sheet.getLastRow()-1,ADMIN_HEADERS.Admins.length).getValues();
  for (let i=0;i<rows.length;i++) if (String(rows[i][0]).toLowerCase()===email && rows[i][1]==='SUB_ADMIN') {
    sheet.getRange(i+2,4).setValue(JSON.stringify(selected));
    sheet.getRange(i+2,7).setValue(new Date());
    audit_(actor.email,'SET_SUB_ADMIN_PERMISSIONS',email,{permissions:selected});
    return {success:true,permissions:selected};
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



/************************************************************
 * INCLUDED SOURCE: backend/central-admin/MemberAccess.gs
 ************************************************************/

/**
 * Member approval and one-time activation foundation.
 * Keep this file in the NEW Central Admin Apps Script project only.
 * It does not modify either legacy Member Application or Digital ID project.
 *
 * Depends on helpers in Code.gs:
 * getVerifiedAdminContext, verifyFirebaseIdToken_, getAdminSpreadsheet_, audit_
 */
const MEMBER_ACCESS_CONFIG = Object.freeze({
  MEMBER_SHEET_ID: '19HPsftZj4lNUnRs6d64hM-sAMqRC3CL6rABrex1ufHA',
  MEMBER_SHEET_GID: 0,
  MOBILE_HEADER: 'Mobile No',
  CODE_TTL_HOURS: 24,
  TICKET_TTL_MINUTES: 1440,
  MAX_CODE_ATTEMPTS_PER_WINDOW: 5
});

const MEMBER_ACCESS_HEADERS = {
  ActivationCodes: ['mobile', 'code_hash', 'salt', 'expires_at', 'consumed_at', 'created_at', 'created_by', 'ticket_hash', 'ticket_expires_at', 'ticket_consumed_at'],
  MemberAccounts: ['firebase_uid', 'email', 'mobile', 'active', 'activated_at', 'activation_by', 'permissions_json']
};

function setupMemberAccess_() {
  const ss = getAdminSpreadsheet_();
  Object.keys(MEMBER_ACCESS_HEADERS).forEach(function(name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, MEMBER_ACCESS_HEADERS[name].length)
        .setValues([MEMBER_ACCESS_HEADERS[name]]);
      sh.setFrozenRows(1);
    } else if (name === 'MemberAccounts' && sh.getLastColumn() < MEMBER_ACCESS_HEADERS[name].length) {
      sh.getRange(1, sh.getLastColumn() + 1).setValue('permissions_json');
    }
  });
  return 'Member access tables ready.';
}

function findMemberForApproval(idToken, mobile) {
  const actor = getVerifiedAdminContext(idToken);
  requirePermission_(actor, 'members.review');
  const normalized = normalizeMemberMobile_(mobile);
  if (normalized.length < 10) throw new Error('সঠিক মোবাইল নম্বর দিন।');

  const sheet = SpreadsheetApp.openById(MEMBER_ACCESS_CONFIG.MEMBER_SHEET_ID)
    .getSheets().filter(function(s) {
      return s.getSheetId() === MEMBER_ACCESS_CONFIG.MEMBER_SHEET_GID;
    })[0];
  if (!sheet) throw new Error('Member Sheet tab পাওয়া যায়নি।');

  const values = sheet.getDataRange().getDisplayValues();
  if (values.length < 2) return { found: false };
  const headers = values[0].map(function(v) { return String(v).trim(); });
  const mobileCol = headers.indexOf(MEMBER_ACCESS_CONFIG.MOBILE_HEADER);
  if (mobileCol < 0) throw new Error('Member Sheet-এ Mobile No header পাওয়া যায়নি।');

  const matches = [];
  for (let r = 1; r < values.length; r++) {
    if (normalizeMemberMobile_(values[r][mobileCol]) === normalized) {
      const record = {};
      headers.forEach(function(h, i) {
        if (h) record[h] = values[r][i];
      });
      matches.push({ rowNumber: r + 1, details: record });
    }
  }
  audit_(actor.email, 'MEMBER_LOOKUP', normalized, { matchCount: matches.length });
  return { found: matches.length > 0, matches: matches };
}

function issueMemberActivationCode(idToken, mobile) {
  const actor = getVerifiedAdminContext(idToken);
  requirePermission_(actor, 'members.review');
  const normalized = normalizeMemberMobile_(mobile);
  if (normalized.length < 10) throw new Error('সঠিক মোবাইল নম্বর দিন.');

  const lookup = findMemberForApproval(idToken, normalized);
  if (!lookup.found || lookup.matches.length !== 1) {
    throw new Error('এই নম্বরে একটিমাত্র Member Sheet record নিশ্চিত করা যায়নি।');
  }

  setupMemberAccess_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getAdminSpreadsheet_().getSheetByName('ActivationCodes');
    // Invalidate any older, still-unused codes for this same mobile.
    if (sh.getLastRow() > 1) {
      const prior = sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues();
      prior.forEach(function(row, index) {
        if (String(row[0]) === normalized && !row[4]) {
          sh.getRange(index + 2, 5).setValue(new Date());
        }
      });
    }
    const raw = Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    const code = String(parseInt(raw, 16) % 100000000).padStart(8, '0');
    const salt = Utilities.getUuid();
    const digest = hashMemberSecret_(normalized + ':' + code + ':' + salt);
    const expires = new Date(Date.now() + MEMBER_ACCESS_CONFIG.CODE_TTL_HOURS * 3600000);
    sh.appendRow([normalized, digest, salt, expires, '', new Date(), actor.email, '', '', '']);
    audit_(actor.email, 'ISSUE_MEMBER_ACTIVATION_CODE', normalized, { expiresAt: expires.toISOString() });
    // Display this code once to the authorized Admin and deliver it offline.
    return { success: true, mobile: normalized, activationCode: code, expiresAt: expires.toISOString() };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Public pre-auth step. A correct code is exchanged for a short-lived, single-use ticket (24-hour window to allow email verification).
 * The ticket is bound to the mobile and can be consumed once after Firebase
 * account creation. The frontend temporarily keeps the ticket in sessionStorage so the member can return after email verification; avoid localStorage and never log or transmit it elsewhere.
 */
function verifyMemberActivationCode(mobile, activationCode) {
  const normalized = normalizeMemberMobile_(mobile);
  const code = String(activationCode || '').replace(/\D/g, '');
  if (normalized.length < 10 || code.length !== 8) throw new Error('মোবাইল বা activation code সঠিক নয়।');

  const cache = CacheService.getScriptCache();
  const attemptKey = 'member-code-attempt:' + hashMemberSecret_(normalized).slice(0, 24);
  const attempts = Number(cache.get(attemptKey) || 0);
  if (attempts >= MEMBER_ACCESS_CONFIG.MAX_CODE_ATTEMPTS_PER_WINDOW) {
    throw new Error('অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।');
  }
  cache.put(attemptKey, String(attempts + 1), 900);

  setupMemberAccess_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getAdminSpreadsheet_().getSheetByName('ActivationCodes');
    const rows = sh.getDataRange().getValues();
    for (let i = rows.length - 1; i >= 1; i--) {
      const r = rows[i];
      if (String(r[0]) !== normalized || r[4]) continue;
      if (!(r[3] instanceof Date) || r[3].getTime() <= Date.now()) continue;
      if (hashMemberSecret_(normalized + ':' + code + ':' + String(r[2])) !== String(r[1])) continue;

      const ticket = Utilities.getUuid() + Utilities.getUuid();
      const ticketSalt = Utilities.getUuid();
      const ticketHash = hashMemberSecret_(ticket + ':' + ticketSalt);
      const ticketExpiry = new Date(Date.now() + MEMBER_ACCESS_CONFIG.TICKET_TTL_MINUTES * 60000);
      // Consume the human activation code immediately: it can mint only one ticket.
      sh.getRange(i + 1, 5).setValue(new Date());
      sh.getRange(i + 1, 8, 1, 3).setValues([[ticketHash + ':' + ticketSalt, ticketExpiry, '']]);
      cache.remove(attemptKey);
      return { success: true, activationTicket: ticket, mobile: normalized, expiresAt: ticketExpiry.toISOString() };
    }
  } finally {
    lock.releaseLock();
  }
  throw new Error('মোবাইল বা activation code সঠিক নয়, অথবা code-এর মেয়াদ শেষ।');
}

function completeMemberActivation(idToken, activationTicket) {
  const claims = verifyFirebaseIdToken_(idToken);
  const email = String(claims.email || '').trim().toLowerCase();
  const uid = String(claims.sub || '');
  if (!uid || !email || !(claims.email_verified === true || String(claims.email_verified).toLowerCase() === 'true')) {
    throw new Error('সদস্যের verified Firebase account প্রয়োজন।');
  }
  const ticket = String(activationTicket || '');
  if (ticket.length < 40) throw new Error('Activation ticket সঠিক নয়.');

  setupMemberAccess_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const codes = getAdminSpreadsheet_().getSheetByName('ActivationCodes');
    const rows = codes.getDataRange().getValues();
    let mobile = '';
    for (let i = rows.length - 1; i >= 1; i--) {
      const r = rows[i];
      if (r[9]) continue;
      if (!(r[8] instanceof Date) || r[8].getTime() <= Date.now()) continue;
      const stored = String(r[7] || '').split(':');
      if (stored.length !== 2) continue;
      if (hashMemberSecret_(ticket + ':' + stored[1]) === stored[0]) {
        mobile = String(r[0]);
        codes.getRange(i + 1, 10).setValue(new Date());
        break;
      }
    }
    if (!mobile) throw new Error('Activation ticket মেয়াদোত্তীর্ণ বা ব্যবহার করা হয়েছে।');

    const accounts = getAdminSpreadsheet_().getSheetByName('MemberAccounts');
    const accountRows = accounts.getDataRange().getValues();
    for (let j = 1; j < accountRows.length; j++) {
      if (String(accountRows[j][0]) === uid || String(accountRows[j][2]) === mobile) {
        throw new Error('এই Firebase account বা mobile আগে থেকেই যুক্ত আছে।');
      }
    }
    accounts.appendRow([uid, email, mobile, true, new Date(), 'ACTIVATION_CODE']);
    audit_(email, 'MEMBER_ACTIVATED', mobile, { firebaseUid: uid });
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function getMemberAccessStatus(idToken) {
  const claims = verifyFirebaseIdToken_(idToken);
  const uid = String(claims.sub || '');
  if (!uid || !String(claims.email || '').trim()) return { approved: false };
  const ss = getAdminSpreadsheet_();
  const sh = ss.getSheetByName('MemberAccounts');
  if (!sh || sh.getLastRow() < 2) return { approved: false };
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, MEMBER_ACCESS_HEADERS.MemberAccounts.length).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === uid && rows[i][3] === true) {
      const profile = getMemberProfileForMobile_(String(rows[i][2]));
      return { approved: true, email: String(rows[i][1]), mobile: String(rows[i][2]), permissions: JSON.parse(String(rows[i][6] || '[]')), photo: profile.photo, memberName: profile.memberName, address: profile.address, block: profile.block };
    }
  }
  return { approved: false };
}


const MEMBER_APP_PERMISSIONS_ = ['id-card','notice','event','program','grievance'];
function listMemberAccounts(idToken) {
  const actor = getVerifiedAdminContext(idToken);
  requirePermission_(actor, 'members.view');
  setupMemberAccess_();
  const sh = getAdminSpreadsheet_().getSheetByName('MemberAccounts');
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2,1,sh.getLastRow()-1,7).getValues().filter(r=>r[3]===true).map(r=>({
    uid:String(r[0]), email:String(r[1]), mobile:String(r[2]),
    permissions:JSON.parse(String(r[6]||'[]'))
  }));
}
function setMemberPermissions(idToken, uid, permissions) {
  const actor = getVerifiedAdminContext(idToken);
  requirePermission_(actor, 'members.review');
  uid=String(uid||'');
  if(!uid) throw new Error('সদস্য UID পাওয়া যায়নি।');
  const selected=Array.isArray(permissions)?permissions.filter(p=>MEMBER_APP_PERMISSIONS_.indexOf(p)!==-1):[];
  setupMemberAccess_();
  const sh=getAdminSpreadsheet_().getSheetByName('MemberAccounts');
  if(sh.getLastRow()<2) throw new Error('সদস্য অ্যাকাউন্ট পাওয়া যায়নি।');
  const rows=sh.getRange(2,1,sh.getLastRow()-1,7).getValues();
  for(let i=0;i<rows.length;i++) if(String(rows[i][0])===uid && rows[i][3]===true){
    sh.getRange(i+2,7).setValue(JSON.stringify(selected));
    audit_(actor.email,'SET_MEMBER_APP_PERMISSIONS',String(rows[i][1]),{permissions:selected});
    return {success:true,permissions:selected};
  }
  throw new Error('সক্রিয় সদস্য অ্যাকাউন্ট পাওয়া যায়নি।');
}

function normalizeMemberMobile_(value) {
  const digits = String(value || '')
    .replace(/[০-৯]/g, function(d) { return String('০১২৩৪৫৬৭৮৯'.indexOf(d)); })
    .replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function hashMemberSecret_(value) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(value),
    Utilities.Charset.UTF_8
  );
  return bytes.map(function(b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}



/************************************************************
 * INCLUDED SOURCE: backend/central-admin/Api.gs
 ************************************************************/

/**
 * JSON API router for the NEW Central Admin Apps Script project.
 * Copy into that same project with Code.gs and MemberAccess.gs.
 * The legacy Member Application and Digital ID projects are not involved.
 */

/**
 * Return member records only to an authenticated Admin with members.view.
 * Reads the existing member source sheet; no public endpoint is exposed.
 */
function listMemberCardRecords(idToken) {
  const actor = getVerifiedAdminContext(idToken);
  requirePermission_(actor, 'members.view');
  const sheet = SpreadsheetApp.openById(MEMBER_ACCESS_CONFIG.MEMBER_SHEET_ID)
    .getSheets().filter(function(s) { return s.getSheetId() === MEMBER_ACCESS_CONFIG.MEMBER_SHEET_GID; })[0];
  if (!sheet) throw new Error('Member Sheet tab পাওয়া যায়নি।');
  const values = sheet.getDataRange().getDisplayValues();
  if (values.length < 2) return { headers: values[0] || [], records: [] };
  const headers = values[0].map(function(v) { return String(v || '').trim(); });
  const mobileIndex = headers.findIndex(function(h) { return ['mobile no','mobile number','mobile','মোবাইল নম্বর','মোবাইল নং'].indexOf(h.toLowerCase()) >= 0; });
  const photoIndex = headers.findIndex(function(h) { return ['photo','ছবি','সদস্যের ছবি','প্রোফাইল ছবি'].indexOf(h.toLowerCase()) >= 0; });
  const records = values.slice(1).filter(function(row) { return row.some(function(v) { return String(v || '').trim() !== ''; }); }).slice(0, 2000).map(function(row) {
    const item = {};
    headers.forEach(function(h, i) { if (h) item[h] = String(row[i] || '').trim(); });
    item.__photo = photoIndex >= 0 ? String(row[photoIndex] || '') : '';
    return item;
  });
  audit_(actor.email, 'LIST_MEMBER_ID_CARDS', '', { count: records.length });
  return { headers: headers, records: records };
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!body || typeof body.action !== 'string' || !Array.isArray(body.args)) {
      throw new Error('Invalid request.');
    }
    var routes = {
      requestMemberApproval: function(a) { return requestMemberApproval(a[0], a[1]); },
      listPendingMemberApprovals: function(a) { return listPendingMemberApprovals(a[0]); },
      approveMemberRequest: function(a) { return approveMemberRequest(a[0], a[1]); },
      findMemberForApproval: function(a) { return findMemberForApproval(a[0], a[1]); },
      issueMemberActivationCode: function(a) { return issueMemberActivationCode(a[0], a[1]); },
      verifyMemberActivationCode: function(a) { return verifyMemberActivationCode(a[0], a[1]); },
      completeMemberActivation: function(a) { return completeMemberActivation(a[0], a[1]); },
      getMemberAccessStatus: function(a) { return getMemberAccessStatus(a[0]); },
      getMyAdminContext: function(a) { return getMyAdminContext(a[0]); },
      listAdmins: function(a) { return listAdmins(a[0]); },
      listMemberAccounts: function(a) { return listMemberAccounts(a[0]); },
      setMemberPermissions: function(a) { return setMemberPermissions(a[0], a[1], a[2]); },
      listMemberCardRecords: function(a) { return listMemberCardRecords(a[0]); },
      createSubAdmin: function(a) { return createSubAdmin(a[0], a[1], a[2]); },
      setSubAdminActive: function(a) { return setSubAdminActive(a[0], a[1], a[2]); },
      setSubAdminPermissions: function(a) { return setSubAdminPermissions(a[0], a[1], a[2]); },
      getQuizDashboard: function(a) { return getQuizDashboard(a[0]); },
      listQuizApplications: function(a) { return listQuizApplications(a[0], a[1]); },
      reviewQuizPayment: function(a) { return reviewQuizPayment(a[0], a[1], a[2], a[3]); },
      getApprovalDashboard: function(a) { return getApprovalDashboard(a[0], a[1], a[2]); },
      listAnnouncements: function(a) { return listAnnouncements(a[0]); },
      publishAnnouncement: function(a) { return publishAnnouncement(a[0], a[1], a[2], a[3]); },
      deactivateAnnouncement: function(a) { return deactivateAnnouncement(a[0], a[1]); },
      getActiveAnnouncements: function(a) { return getActiveAnnouncements(a[0]); },
      submitGrievance: function(a) { return submitGrievance(a[0], a[1]); },
      listGrievances: function(a) { return listGrievances(a[0]); },
      updateGrievanceStatus: function(a) { return updateGrievanceStatus(a[0], a[1], a[2], a[3]); },
      submitEventRegistration: function(a) { return submitEventRegistration(a[0], a[1]); },
      submitVolunteerApplication: function(a) { return submitVolunteerApplication(a[0], a[1]); },
      submitProgramReport: function(a) { return submitProgramReport(a[0], a[1]); }
    };
    if (!Object.prototype.hasOwnProperty.call(routes, body.action)) {
      throw new Error('Action not available.');
    }
    var result = routes[body.action](body.args);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, data: result }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      ok: false,
      message: (err && err.message) ? err.message : 'Server error.'
    })).setMimeType(ContentService.MimeType.JSON);
  }
}


/* New member-first approval flow. Sheet photo/details remain admin-only until approval. */
const MEMBER_REQUEST_HEADERS = ['firebase_uid','email','mobile','status','requested_at','reviewed_at','reviewed_by'];
function setupMemberRequests_(){
  const ss=getAdminSpreadsheet_(); let sh=ss.getSheetByName('MemberApprovalRequests');
  if(!sh){sh=ss.insertSheet('MemberApprovalRequests');sh.getRange(1,1,1,MEMBER_REQUEST_HEADERS.length).setValues([MEMBER_REQUEST_HEADERS]);sh.setFrozenRows(1);}
  return sh;
}
function requestMemberApproval(idToken,mobile){
  // Auto-activate only after a signed-in Firebase account is matched to exactly
  // one existing member record. One mobile number can belong to one account.
  const claims=verifyFirebaseIdToken_(idToken);
  const email=String(claims.email||'').trim().toLowerCase(), uid=String(claims.sub||'');
  if(!uid||!email||!(claims.email_verified===true||String(claims.email_verified).toLowerCase()==='true'))
    throw new Error('Verified Google account প্রয়োজন।');
  const normalized=normalizeMemberMobile_(mobile);
  if(normalized.length!==10) throw new Error('সঠিক ১০ সংখ্যার মোবাইল নম্বর দিন।');
  const source=SpreadsheetApp.openById(MEMBER_ACCESS_CONFIG.MEMBER_SHEET_ID)
    .getSheets().filter(s=>s.getSheetId()===MEMBER_ACCESS_CONFIG.MEMBER_SHEET_GID)[0];
  if(!source) throw new Error('Member Sheet tab পাওয়া যায়নি।');
  const values=source.getDataRange().getDisplayValues();
  if(values.length<2) throw new Error('Member Sheet-এ কোনো সদস্য পাওয়া যায়নি।');
  const headers=values[0].map(v=>String(v).trim());
  const col=headers.indexOf(MEMBER_ACCESS_CONFIG.MOBILE_HEADER);
  if(col<0) throw new Error('Mobile No কলাম পাওয়া যায়নি।');
  let matches=0;
  for(let i=1;i<values.length;i++) if(normalizeMemberMobile_(values[i][col])===normalized) matches++;
  if(matches!==1) throw new Error(matches?'এই নম্বর একাধিক সদস্যের রেকর্ডে আছে। Trust office-এ যোগাযোগ করুন।':'এই মোবাইল নম্বর Member Sheet-এ নেই।');
  setupMemberAccess_();
  const sh=getAdminSpreadsheet_().getSheetByName('MemberAccounts');
  const rows=sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,7).getValues():[];
  for(let i=0;i<rows.length;i++){
    const rowUid=String(rows[i][0]||''), rowMobile=normalizeMemberMobile_(rows[i][2]);
    if(rowUid===uid && rowMobile===normalized && rows[i][3]===true)
      return {success:true,status:'ACTIVE',approved:true};
    if(rowUid===uid && rowMobile!==normalized)
      throw new Error('এই Google account অন্য মোবাইল নম্বরের সঙ্গে যুক্ত।');
    if(rowMobile===normalized && rowUid!==uid)
      throw new Error('এই মোবাইল নম্বর দিয়ে ইতিমধ্যে একটি account খোলা হয়েছে। একটি মোবাইলে একটি account অনুমোদিত।');
  }
  const profile=getMemberProfileForMobile_(normalized);
  const defaultPermissions=[];
  sh.appendRow([uid,email,normalized,true,new Date(),'AUTO_MEMBER_SHEET_MATCH',JSON.stringify(defaultPermissions)]);
  audit_(email,'MEMBER_AUTO_ACTIVATED',normalized,{firebaseUid:uid,method:'GOOGLE_LOGIN_AND_MEMBER_SHEET_MATCH'});
  return {success:true,status:'ACTIVE',approved:true,permissions:defaultPermissions,
    photo:profile.photo,memberName:profile.memberName,address:profile.address,block:profile.block};
}
function listPendingMemberApprovals(idToken){
  const actor=getVerifiedAdminContext(idToken); requirePermission_(actor,'members.review');
  const sh=setupMemberRequests_(); if(sh.getLastRow()<2) return [];
  const memberSheet=SpreadsheetApp.openById(MEMBER_ACCESS_CONFIG.MEMBER_SHEET_ID).getSheets().filter(s=>s.getSheetId()===MEMBER_ACCESS_CONFIG.MEMBER_SHEET_GID)[0];
  const values=memberSheet.getDataRange().getDisplayValues(), headers=values[0].map(v=>String(v).trim()), mobileCol=headers.indexOf(MEMBER_ACCESS_CONFIG.MOBILE_HEADER), photoCol=headers.indexOf('Photo');
  return sh.getRange(2,1,sh.getLastRow()-1,MEMBER_REQUEST_HEADERS.length).getValues().filter(r=>String(r[3])==='PENDING').map(r=>{
    const found=values.find((v,i)=>i>0&&normalizeMemberMobile_(v[mobileCol])===String(r[2]));
    return {uid:String(r[0]),email:String(r[1]),mobile:String(r[2]),requestedAt:r[4],photo:found&&photoCol>=0?String(found[photoCol]):'',memberFound:!!found};
  });
}
function approveMemberRequest(idToken,uid){
  const actor=getVerifiedAdminContext(idToken); requirePermission_(actor,'members.review');
  uid=String(uid||''); if(!uid) throw new Error('সদস্য UID পাওয়া যায়নি।');
  const sh=setupMemberRequests_(), rows=sh.getDataRange().getValues(); let row=-1, request=null;
  for(let i=1;i<rows.length;i++) if(String(rows[i][0])===uid&&String(rows[i][3])==='PENDING'){row=i+1;request=rows[i];break;}
  if(row<0) throw new Error('Pending request পাওয়া যায়নি।');
  setupMemberAccess_(); const accounts=getAdminSpreadsheet_().getSheetByName('MemberAccounts'), existing=accounts.getDataRange().getValues();
  for(let i=1;i<existing.length;i++) if(String(existing[i][0])===uid||String(existing[i][2])===String(request[2])) throw new Error('এই UID বা mobile আগে থেকেই যুক্ত আছে।');
  accounts.appendRow([uid,String(request[1]),String(request[2]),true,new Date(),actor.email]);
  sh.getRange(row,4,1,4).setValues([['APPROVED',request[4],new Date(),actor.email]]);
  audit_(actor.email,'APPROVE_MEMBER',String(request[2]),{firebaseUid:uid});
  return {success:true};
}

function getMemberProfileForMobile_(mobile){
  const sheet=SpreadsheetApp.openById(MEMBER_ACCESS_CONFIG.MEMBER_SHEET_ID).getSheets().filter(function(s){return s.getSheetId()===MEMBER_ACCESS_CONFIG.MEMBER_SHEET_GID;})[0];
  if(!sheet) return {photo:'',memberName:'',address:'',block:''};
  const range=sheet.getDataRange(),values=range.getDisplayValues();
  if(values.length<2) return {photo:'',memberName:'',address:'',block:''};
  const headers=values[0].map(function(v){return String(v).trim().toLowerCase();});
  function findColumn(aliases){
    for(var i=0;i<aliases.length;i++){var at=headers.indexOf(aliases[i]);if(at>=0)return at;}
    return -1;
  }
  const mobileCol=findColumn(['mobile no','mobile number','mobile','মোবাইল নম্বর','মোবাইল নং']);
  if(mobileCol<0)return {photo:'',memberName:'',address:'',block:''};
  const matches=[];
  for(var r=1;r<values.length;r++) if(normalizeMemberMobile_(values[r][mobileCol])===normalizeMemberMobile_(mobile))matches.push(r);
  if(matches.length!==1)return {photo:'',memberName:'',address:'',block:''};
  const row=matches[0];
  function value(aliases){const col=findColumn(aliases);return col<0?'':String(values[row][col]||'').trim();}
  return {
    photo:getMemberPhotoForMobile_(mobile),
    memberName:value(['member name','name','full name','নাম','সদস্যের নাম','সদস্য নাম']),
    address:value(['address','full address','present address','ঠিকানা','সম্পূর্ণ ঠিকানা','বর্তমান ঠিকানা']),
    block:value(['block','block name','development block','ব্লক','ব্লকের নাম','উন্নয়ন ব্লক']),
  };
}

function getMemberPhotoForMobile_(mobile){
  const sheet=SpreadsheetApp.openById(MEMBER_ACCESS_CONFIG.MEMBER_SHEET_ID).getSheets().filter(function(s){return s.getSheetId()===MEMBER_ACCESS_CONFIG.MEMBER_SHEET_GID;})[0];
  if(!sheet) return '';
  const range=sheet.getDataRange();
  const values=range.getDisplayValues();
  if(values.length<2) return '';
  const headers=values[0].map(function(v){return String(v).trim();});
  const mobileCol=headers.indexOf(MEMBER_ACCESS_CONFIG.MOBILE_HEADER);
  const photoCol=headers.indexOf('Photo');
  if(mobileCol<0||photoCol<0) return '';
  const matches=[];
  for(let r=1;r<values.length;r++){
    if(normalizeMemberMobile_(values[r][mobileCol])===normalizeMemberMobile_(mobile)) matches.push(r);
  }
  if(matches.length!==1) return '';
  const row=matches[0];
  let raw=String(values[row][photoCol]||'').trim();
  // Support linked cells and IMAGE()/HYPERLINK() formulas as well as plain Drive IDs.
  try{
    const rich=range.getCell(row+1,photoCol+1).getRichTextValue();
    if(rich&&rich.getLinkUrl()) raw=rich.getLinkUrl();
  }catch(_){}
  try{
    const formula=range.getCell(row+1,photoCol+1).getFormula();
    const match=String(formula||'').match(/(?:IMAGE|HYPERLINK)\s*\(\s*"([^"]+)"/i);
    if(match&&match[1]) raw=match[1];
  }catch(_){}
  if(!raw) return '';
  if(/^data:image\//i.test(raw)||/^https?:\/\//i.test(raw)&&!/(?:drive\.google\.com|docs\.google\.com)/i.test(raw)) return raw;
  const idMatch=raw.match(/(?:\/d\/|[?&]id=|\/file\/d\/)([A-Za-z0-9_-]{10,})/)||(/^[-A-Za-z0-9_]{20,}$/.test(raw)?[raw,raw]:null);
  if(!idMatch) return raw;
  const id=idMatch[1];
  try{
    const file=DriveApp.getFileById(id);
    const thumb=file.getThumbnail();
    const blob=thumb||(file.getSize()<=5*1024*1024?file.getBlob():null);
    if(blob){
      const mime=blob.getContentType()||'image/jpeg';
      if(/^image\//i.test(mime)) return 'data:'+mime+';base64,'+Utilities.base64Encode(blob.getBytes());
    }
  }catch(photoError){
    console.warn('Member photo could not be read: '+photoError.message);
  }
  return 'https://drive.google.com/thumbnail?id='+encodeURIComponent(id)+'&sz=w800';
}


/* Approval analytics and member announcements */
const ANNOUNCEMENT_HEADERS = ['id','title','body','active','created_at','created_by','updated_at'];
function getApprovalDashboard(idToken, fromDate, toDate) {
  const actor = getVerifiedAdminContext(idToken);
  requirePermission_(actor, 'members.review');
  const sh = setupMemberRequests_();
  const rows = sh.getLastRow() > 1 ? sh.getRange(2,1,sh.getLastRow()-1,MEMBER_REQUEST_HEADERS.length).getValues() : [];
  const start = fromDate ? new Date(String(fromDate)+'T00:00:00') : new Date(0);
  const end = toDate ? new Date(String(toDate)+'T23:59:59.999') : new Date('2999-12-31T23:59:59');
  if (isNaN(start.getTime()) || isNaN(end.getTime())) throw new Error('তারিখ সঠিক নয়।');
  const approved = rows.filter(r => String(r[3]) === 'APPROVED' && r[5] instanceof Date && r[5] >= start && r[5] <= end)
    .map(r => ({email:String(r[1]), mobile:String(r[2]), requestedAt:r[4], approvedAt:r[5], approvedBy:String(r[6])}))
    .sort((a,b)=>b.approvedAt-a.approvedAt);
  const pending = rows.filter(r=>String(r[3])==='PENDING').length;
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const todayCount = approved.filter(x=>Utilities.formatDate(x.approvedAt,Session.getScriptTimeZone(),'yyyy-MM-dd')===today).length;
  return {totalApproved:approved.length,pending:pending,todayApproved:todayCount,history:approved};
}
function setupAnnouncements_() {
  const ss=getAdminSpreadsheet_(); let sh=ss.getSheetByName('Announcements');
  if(!sh){sh=ss.insertSheet('Announcements');sh.getRange(1,1,1,ANNOUNCEMENT_HEADERS.length).setValues([ANNOUNCEMENT_HEADERS]);sh.setFrozenRows(1);}
  return sh;
}
function listAnnouncements(idToken) {
  const actor=getVerifiedAdminContext(idToken); requirePermission_(actor,'announcements.manage');
  const sh=setupAnnouncements_(); if(sh.getLastRow()<2)return [];
  return sh.getRange(2,1,sh.getLastRow()-1,ANNOUNCEMENT_HEADERS.length).getValues().map(r=>({
    id:String(r[0]),title:String(r[1]),body:String(r[2]),active:r[3]===true,createdAt:r[4],createdBy:String(r[5]),updatedAt:r[6]
  })).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
}
function publishAnnouncement(idToken,title,body) {
  const actor=getVerifiedAdminContext(idToken); requirePermission_(actor,'announcements.manage');
  title=String(title||'').trim(); body=String(body||'').trim();
  if(!title||title.length>120||!body||body.length>2000)throw new Error('শিরোনাম (১২০ অক্ষরের মধ্যে) ও ঘোষণা (২০০০ অক্ষরের মধ্যে) লিখুন।');
  const sh=setupAnnouncements_(), now=new Date(), id=Utilities.getUuid();
  sh.appendRow([id,title,body,true,now,actor.email,now]);
  audit_(actor.email,'PUBLISH_ANNOUNCEMENT',id,{title:title});
  return {success:true,id:id};
}
function deactivateAnnouncement(idToken,id) {
  const actor=getVerifiedAdminContext(idToken); requirePermission_(actor,'announcements.manage');
  const sh=setupAnnouncements_(); const rows=sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,ANNOUNCEMENT_HEADERS.length).getValues():[];
  for(let i=0;i<rows.length;i++)if(String(rows[i][0])===String(id)){
    sh.getRange(i+2,4).setValue(false);sh.getRange(i+2,7).setValue(new Date());
    audit_(actor.email,'DEACTIVATE_ANNOUNCEMENT',String(id),{});return {success:true};
  }
  throw new Error('ঘোষণা পাওয়া যায়নি।');
}
function getActiveAnnouncements(idToken) {
  const claims=verifyFirebaseIdToken_(idToken);
  const uid=String(claims.sub||''), email=String(claims.email||'').trim().toLowerCase();
  if(!uid||!email)throw new Error('Google account login প্রয়োজন।');
  const accounts=getAdminSpreadsheet_().getSheetByName('MemberAccounts');
  if(!accounts||accounts.getLastRow()<2) return [];
  const approved=accounts.getRange(2,1,accounts.getLastRow()-1,MEMBER_ACCESS_HEADERS.MemberAccounts.length).getValues()
    .some(r=>String(r[0])===uid&&String(r[1]).trim().toLowerCase()===email&&r[3]===true);
  if(!approved) throw new Error('Admin অনুমোদিত সদস্য অ্যাকাউন্ট প্রয়োজন।');
  const sh=setupAnnouncements_(); if(sh.getLastRow()<2)return [];
  return sh.getRange(2,1,sh.getLastRow()-1,ANNOUNCEMENT_HEADERS.length).getValues()
    .filter(r=>r[3]===true)
    .map(r=>({id:String(r[0]),title:String(r[1]),body:String(r[2]),createdAt:r[4]}))
    .sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
}


/* Confidential grievance intake and Admin review. */
const GRIEVANCE_HEADERS_ = ['id','submitted_at','firebase_uid','member_email','member_mobile','category','subject','details','incident_date','incident_location','against_person','requested_action','contact_preference','evidence_url','status','admin_note','reviewed_at','reviewed_by'];
function setupGrievances_(){
  const ss=getAdminSpreadsheet_();let sh=ss.getSheetByName('Grievances');
  if(!sh){sh=ss.insertSheet('Grievances');sh.getRange(1,1,1,GRIEVANCE_HEADERS_.length).setValues([GRIEVANCE_HEADERS_]);sh.setFrozenRows(1);}
  return sh;
}
function requireApprovedMember_(idToken){
  const claims=verifyFirebaseIdToken_(idToken);
  const uid=String(claims.sub||''),email=String(claims.email||'').trim().toLowerCase();
  if(!uid||!email)throw new Error('প্রথমে Google account দিয়ে লগইন করুন।');
  const ss=getAdminSpreadsheet_(),sh=ss.getSheetByName('MemberAccounts');
  if(!sh||sh.getLastRow()<2)throw new Error('সদস্য অনুমোদন পাওয়া যায়নি।');
  const rows=sh.getDataRange().getValues();
  const account=rows.slice(1).find(r=>String(r[0])===uid&&String(r[1]).trim().toLowerCase()===email&&r[3]===true);
  if(!account)throw new Error('শুধু Admin-অনুমোদিত সদস্য অভিযোগ জমা দিতে পারবেন।');
  return {uid:uid,email:email,mobile:String(account[2]||'')};
}
function submitGrievance(idToken,data){
  const member=requireApprovedMember_(idToken);
  if(!data||typeof data!=='object')throw new Error('অভিযোগের তথ্য পাওয়া যায়নি।');
  const allowed=['দুর্নীতি / আর্থিক অনিয়ম','প্রশাসনিক অনিয়ম','হয়রানি / অসদাচরণ','সদস্য-সংক্রান্ত সমস্যা','পরিষেবা বা ব্যবস্থাপনা','অন্যান্য'];
  const category=String(data.category||'').trim(),subject=String(data.subject||'').trim(),details=String(data.details||'').trim();
  if(allowed.indexOf(category)<0)throw new Error('সঠিক অভিযোগের ধরন বেছে নিন।');
  if(subject.length<5||subject.length>150)throw new Error('বিষয় ৫ থেকে ১৫০ অক্ষরের মধ্যে লিখুন।');
  if(details.length<30||details.length>8000)throw new Error('বিস্তারিত বিবরণ ৩০ থেকে ৮০০০ অক্ষরের মধ্যে লিখুন।');
  const date=String(data.incidentDate||'').trim(),location=String(data.location||'').trim();
  const against=String(data.against||'').trim(),requested=String(data.requestedAction||'').trim();
  const contact=String(data.contactPreference||'').trim(),evidence=String(data.evidenceUrl||'').trim();
  if(date&&!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error('ঘটনার তারিখ সঠিক নয়।');
  if(evidence&&(evidence.length>1000||evidence.toLowerCase().indexOf('https://')!==0))throw new Error('প্রমাণের লিংকটি https:// দিয়ে শুরু হতে হবে।');
  if([location,against,requested,contact].some(x=>x.length>1000))throw new Error('কোনো একটি অতিরিক্ত তথ্য অনেক বড় হয়েছে।');
  const id=Utilities.getUuid(),sh=setupGrievances_();
  sh.appendRow([id,new Date(),member.uid,member.email,member.mobile,category,subject,details,date,location,against,requested,contact,evidence,'RECEIVED','','','']);
  audit_(member.email,'SUBMIT_GRIEVANCE',id,{category:category});
  return {success:true,reference:id};
}
function listGrievances(idToken){
  const actor=getVerifiedAdminContext(idToken);requirePermission_(actor,'grievances.view');
  const sh=setupGrievances_();if(sh.getLastRow()<2)return [];
  return sh.getRange(2,1,sh.getLastRow()-1,GRIEVANCE_HEADERS_.length).getValues().map(r=>({
    id:String(r[0]),submittedAt:r[1],email:String(r[3]),mobile:String(r[4]),category:String(r[5]),subject:String(r[6]),
    details:String(r[7]),incidentDate:String(r[8]),location:String(r[9]),against:String(r[10]),requestedAction:String(r[11]),
    contactPreference:String(r[12]),evidenceUrl:String(r[13]),status:String(r[14]),adminNote:String(r[15])
  })).sort((a,b)=>new Date(b.submittedAt)-new Date(a.submittedAt));
}
function updateGrievanceStatus(idToken,id,status,note){
  const actor=getVerifiedAdminContext(idToken);requirePermission_(actor,'grievances.manage');
  id=String(id||'').trim();status=String(status||'').trim();
  const allowed=['RECEIVED','IN_REVIEW','RESOLVED','CLOSED'];
  if(!id||allowed.indexOf(status)<0)throw new Error('অভিযোগের অবস্থা সঠিক নয়।');
  note=String(note||'').trim();if(note.length>2000)throw new Error('Admin মন্তব্য ২০০০ অক্ষরের মধ্যে রাখুন।');
  const sh=setupGrievances_(),rows=sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,GRIEVANCE_HEADERS_.length).getValues():[];
  for(let i=0;i<rows.length;i++)if(String(rows[i][0])===id){
    sh.getRange(i+2,15,1,4).setValues([[status,note,new Date(),actor.email]]);
    audit_(actor.email,'UPDATE_GRIEVANCE',id,{status:status});return {success:true};
  }
  throw new Error('অভিযোগ পাওয়া যায়নি।');
}


/* Approved-member applications for events, volunteering and programme reports. */
const SERVICE_SHEETS_={
 EventRegistrations:['id','submitted_at','firebase_uid','email','mobile','member_name','event_name','event_date','attendees','attendance_type','contact_preference','special_needs','status'],
 VolunteerApplications:['id','submitted_at','firebase_uid','email','mobile','member_name','work_type','area','availability','skills','contribution','status'],
 ProgramReports:['id','submitted_at','firebase_uid','email','mobile','member_name','program_name','program_date','location','description','photo_urls','photo_consent','status']
};
function serviceSheet_(name){
 if(!Object.prototype.hasOwnProperty.call(SERVICE_SHEETS_,name))throw new Error('আবেদনের বিভাগ সঠিক নয়।');
 const ss=getAdminSpreadsheet_();let sh=ss.getSheetByName(name);
 if(!sh){sh=ss.insertSheet(name);sh.getRange(1,1,1,SERVICE_SHEETS_[name].length).setValues([SERVICE_SHEETS_[name]]);sh.setFrozenRows(1);}
 return sh;
}
function serviceText_(v,label,min,max,required){
 const s=String(v==null?'':v).trim();
 if(required&&(s.length<min||s.length>max))throw new Error(label+' '+min+' থেকে '+max+' অক্ষরের মধ্যে লিখুন।');
 if(!required&&s.length>max)throw new Error(label+' '+max+' অক্ষরের মধ্যে রাখুন。');
 return s;
}
function serviceDate_(v,label){
 const s=String(v||'').trim();if(s&&!/^\d{4}-\d{2}-\d{2}$/.test(s))throw new Error(label+' সঠিক নয়।');return s;
}
function submitEventRegistration(token,d){
 const m=requireApprovedMember_(token);if(!d||typeof d!=='object')throw new Error('আবেদনের তথ্য পাওয়া যায়নি।');if(String(d.consent)!=='true')throw new Error('আবেদনের সম্মতি নিশ্চিত করুন।');
 const name=serviceText_(d.memberName,'সদস্যের নাম',2,120,true),event=serviceText_(d.eventName,'অনুষ্ঠানের নাম',2,180,true);
 const date=serviceDate_(d.eventDate,'অনুষ্ঠানের তারিখ'),count=Number(d.attendees);
 if(!Number.isInteger(count)||count<1||count>30)throw new Error('অংশগ্রহণকারীর সংখ্যা ১ থেকে ৩০-এর মধ্যে দিন।');
 const type=String(d.attendanceType||'সশরীরে');if(['সশরীরে','অনলাইন'].indexOf(type)<0)throw new Error('অংশগ্রহণের ধরন সঠিক নয়।');
 const id=Utilities.getUuid();serviceSheet_('EventRegistrations').appendRow([id,new Date(),m.uid,m.email,m.mobile,name,event,date,count,type,serviceText_(d.contactPreference,'যোগাযোগ',0,40,false),serviceText_(d.specialNeeds,'বিশেষ প্রয়োজন',0,1000,false),'PENDING_REVIEW']);
 audit_(m.email,'SUBMIT_EVENT_REGISTRATION',id,{event:event});return {success:true,reference:id};
}
function submitVolunteerApplication(token,d){
 const m=requireApprovedMember_(token);if(!d||typeof d!=='object')throw new Error('আবেদনের তথ্য পাওয়া যায়নি।');
 const name=serviceText_(d.memberName,'সদস্যের নাম',2,120,true),work=serviceText_(d.workType,'কাজের ধরন',2,100,true),area=serviceText_(d.area,'এলাকা',2,180,true),availability=serviceText_(d.availability,'সময় দেওয়ার সুবিধা',2,80,true);
 const id=Utilities.getUuid();serviceSheet_('VolunteerApplications').appendRow([id,new Date(),m.uid,m.email,m.mobile,name,work,area,availability,serviceText_(d.skills,'দক্ষতা',0,1200,false),serviceText_(d.contribution,'সহযোগিতা',0,1200,false),'PENDING_REVIEW']);
 audit_(m.email,'SUBMIT_VOLUNTEER_APPLICATION',id,{workType:work});return {success:true,reference:id};
}


function servicePhotoFolder_(){
 const props=PropertiesService.getScriptProperties(),key='SERVICE_UPLOAD_FOLDER_ID';let folder=null;
 const id=props.getProperty(key);
 if(id){try{folder=DriveApp.getFolderById(id);}catch(e){folder=null;}}
 if(!folder){folder=DriveApp.createFolder('PBRSBT Member Program Photos');props.setProperty(key,folder.getId());}
 return folder;
}
function submitProgramReport(token,d){
 const m=requireApprovedMember_(token);if(!d||typeof d!=='object')throw new Error('কর্মসূচির তথ্য পাওয়া যায়নি।');if(String(d.consent)!=='true')throw new Error('আবেদনের সম্মতি নিশ্চিত করুন।');
 const name=serviceText_(d.memberName,'সদস্যের নাম',2,120,true),program=serviceText_(d.programName,'কর্মসূচির নাম',2,180,true);
 const date=serviceDate_(d.programDate,'কর্মসূচির তারিখ');if(!date)throw new Error('কর্মসূচির তারিখ দিন।');
 const location=serviceText_(d.location,'স্থান',2,180,true),description=serviceText_(d.description,'বিবরণ',20,3000,true);
 const consent=String(d.photoConsent||'');if(['হ্যাঁ','প্রযোজ্য নয়'].indexOf(consent)<0)throw new Error('ছবির অনুমতি সম্পর্কে উত্তর দিন।');
 const photos=Array.isArray(d.photos)?d.photos:[];if(photos.length<1||photos.length>3)throw new Error('১ থেকে ৩টি ছবি জমা দিন।');
 const folder=servicePhotoFolder_(),urls=[];
 photos.forEach((p,i)=>{
  if(!p||!/^image\/(jpeg|png|webp)$/.test(String(p.mimeType||'')))throw new Error('শুধু JPG, PNG বা WebP ছবি গ্রহণ করা হবে।');
  const raw=Utilities.base64Decode(String(p.data||''));if(raw.length>2*1024*1024)throw new Error('প্রতিটি ছবি ২ MB-এর মধ্যে হতে হবে।');
  const safe=String(p.name||'program-photo').replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,80);
  const blob=Utilities.newBlob(raw,p.mimeType,safe||('program-'+(i+1)));
  const file=folder.createFile(blob);urls.push(file.getUrl());
 });
 const id=Utilities.getUuid();serviceSheet_('ProgramReports').appendRow([id,new Date(),m.uid,m.email,m.mobile,name,program,date,location,description,urls.join('\\n'),consent,'PENDING_REVIEW']);
 audit_(m.email,'SUBMIT_PROGRAM_REPORT',id,{program:program,photoCount:urls.length});return {success:true,reference:id};
}


/* Quiz portal integration: private Quiz spreadsheet, readable only by verified Admins. */
const QUIZ_SHEET_PROPERTY_ = 'QUIZ_SPREADSHEET_ID';
function configureQuizSpreadsheet(spreadsheetId) {
  spreadsheetId = String(spreadsheetId || '').trim();
  if (!/^[a-zA-Z0-9_-]{20,}$/.test(spreadsheetId)) throw new Error('সঠিক Quiz Spreadsheet ID দিন।');
  SpreadsheetApp.openById(spreadsheetId);
  PropertiesService.getScriptProperties().setProperty(QUIZ_SHEET_PROPERTY_, spreadsheetId);
  return 'Quiz Spreadsheet সংযুক্ত হয়েছে।';
}
function getQuizSheet_() {
  const id = PropertiesService.getScriptProperties().getProperty(QUIZ_SHEET_PROPERTY_);
  if (!id) throw new Error('Central Admin Apps Script-এ configureQuizSpreadsheet() চালিয়ে Quiz Spreadsheet ID সেট করুন।');
  const sh = SpreadsheetApp.openById(id).getSheetByName('আবেদন তালিকা');
  if (!sh) throw new Error('Quiz-এর আবেদন তালিকা Sheet পাওয়া যায়নি।');
  return sh;
}
function getQuizDashboard(idToken) {
  const actor = getVerifiedAdminContext(idToken);
  requirePermission_(actor, 'quiz.view');
  const sh = getQuizSheet_();
  const rows = sh.getLastRow() > 1 ? sh.getRange(2,1,sh.getLastRow()-1,11).getValues() : [];
  const stats = { total: rows.length, pending: 0, approved: 0, unpaid: 0, rejected: 0, districts: {} };
  rows.forEach(r => {
    const status = String(r[9] || '');
    if (status === 'অপেক্ষমাণ') stats.pending++;
    else if (status === 'যাচাই হয়েছে') stats.approved++;
    else if (status === 'পেমেন্ট বাকি') stats.unpaid++;
    else if (status === 'বাতিল') stats.rejected++;
    const district = String(r[6] || 'অনির্দিষ্ট');
    if (!stats.districts[district]) stats.districts[district] = { applications: 0, approved: 0, pending: 0, unpaid: 0 };
    stats.districts[district].applications++;
    if (status === 'যাচাই হয়েছে') stats.districts[district].approved++;
    if (status === 'অপেক্ষমাণ') stats.districts[district].pending++;
    if (status === 'পেমেন্ট বাকি') stats.districts[district].unpaid++;
  });
  return stats;
}
function listQuizApplications(idToken, filter) {
  const actor = getVerifiedAdminContext(idToken);
  requirePermission_(actor, 'quiz.view');
  filter = String(filter || 'ALL');
  const sh = getQuizSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2,1,sh.getLastRow()-1,11).getValues().map((r,i) => ({
    row: i + 2, submittedAt: r[0], reference: String(r[1]), name: String(r[2]),
    mobile: String(r[3]), address: String(r[4]), block: String(r[5]),
    district: String(r[6]), utr: String(r[7]), paymentClaim: String(r[8]),
    paymentStatus: String(r[9]), browser: String(r[10])
  })).filter(x => filter === 'ALL' || x.paymentStatus === filter)
    .sort((a,b) => new Date(b.submittedAt) - new Date(a.submittedAt));
}
function reviewQuizPayment(idToken, reference, decision, note) {
  const actor = getVerifiedAdminContext(idToken);
  requirePermission_(actor, 'quiz.review');
  reference = String(reference || '').trim();
  decision = String(decision || '').trim();
  note = String(note || '').trim();
  if (!reference || ['যাচাই হয়েছে','বাতিল'].indexOf(decision) < 0) throw new Error('পেমেন্টের সিদ্ধান্ত সঠিক নয়।');
  if (note.length > 500) throw new Error('Admin নোট ৫০০ অক্ষরের মধ্যে লিখুন।');
  const sh = getQuizSheet_();
  if (sh.getLastRow() < 2) throw new Error('আবেদন পাওয়া যায়নি।');
  const refs = sh.getRange(2,2,sh.getLastRow()-1,1).getDisplayValues().flat();
  const index = refs.indexOf(reference);
  if (index < 0) throw new Error('আবেদন রেফারেন্স পাওয়া যায়নি।');
  const row = index + 2;
  const utr = String(sh.getRange(row,8).getDisplayValue() || '').trim();
  if (decision === 'যাচাই হয়েছে' && !utr) throw new Error('UTR ছাড়া পেমেন্ট অনুমোদন করা যাবে না।');
  sh.getRange(row,10).setValue(decision);
  if (note) sh.getRange(row,11).setNote('Admin: ' + actor.email + '\n' + note);
  audit_(actor.email, 'REVIEW_QUIZ_PAYMENT', reference, { decision: decision, hasUtr: !!utr });
  return { success: true, reference: reference, paymentStatus: decision };
}
