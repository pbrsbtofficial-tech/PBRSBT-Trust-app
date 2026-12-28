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
  MemberAccounts: ['firebase_uid', 'email', 'mobile', 'active', 'activated_at', 'activation_by']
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
  if (!uid || !(claims.email_verified === true || String(claims.email_verified).toLowerCase() === 'true')) return { approved: false };
  const ss = getAdminSpreadsheet_();
  const sh = ss.getSheetByName('MemberAccounts');
  if (!sh || sh.getLastRow() < 2) return { approved: false };
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, MEMBER_ACCESS_HEADERS.MemberAccounts.length).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === uid && rows[i][3] === true) {
      return { approved: true, email: String(rows[i][1]), mobile: String(rows[i][2]), photo: getMemberPhotoForMobile_(String(rows[i][2])) };
    }
  }
  return { approved: false };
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


/* New member-first approval flow. Sheet photo/details remain admin-only until approval. */
const MEMBER_REQUEST_HEADERS = ['firebase_uid','email','mobile','status','requested_at','reviewed_at','reviewed_by'];
function setupMemberRequests_(){
  const ss=getAdminSpreadsheet_(); let sh=ss.getSheetByName('MemberApprovalRequests');
  if(!sh){sh=ss.insertSheet('MemberApprovalRequests');sh.getRange(1,1,1,MEMBER_REQUEST_HEADERS.length).setValues([MEMBER_REQUEST_HEADERS]);sh.setFrozenRows(1);}
  return sh;
}
function requestMemberApproval(idToken,mobile){
  const claims=verifyFirebaseIdToken_(idToken);
  const email=String(claims.email||'').trim().toLowerCase(), uid=String(claims.sub||'');
  if(!uid||!email||!(claims.email_verified===true||String(claims.email_verified).toLowerCase()==='true')) throw new Error('আগে Email verification সম্পন্ন করুন।');
  const normalized=normalizeMemberMobile_(mobile);
  if(normalized.length!==10) throw new Error('সঠিক ১০ সংখ্যার মোবাইল নম্বর দিন।');
  const sheet=SpreadsheetApp.openById(MEMBER_ACCESS_CONFIG.MEMBER_SHEET_ID).getSheets().filter(s=>s.getSheetId()===MEMBER_ACCESS_CONFIG.MEMBER_SHEET_GID)[0];
  if(!sheet) throw new Error('Member Sheet tab পাওয়া যায়নি।');
  const values=sheet.getDataRange().getDisplayValues(); if(values.length<2) throw new Error('Member Sheet-এ কোনো সদস্য পাওয়া যায়নি।');
  const headers=values[0].map(v=>String(v).trim()), col=headers.indexOf(MEMBER_ACCESS_CONFIG.MOBILE_HEADER);
  if(col<0) throw new Error('Mobile No কলাম পাওয়া যায়নি।');
  let count=0; for(let i=1;i<values.length;i++) if(normalizeMemberMobile_(values[i][col])===normalized) count++;
  if(count!==1) throw new Error(count?'একাধিক মিল পাওয়া গেছে; Admin-এর সাহায্য নিন।':'এই মোবাইল নম্বর Member Sheet-এ নেই।');
  const sh=setupMemberRequests_(), rows=sh.getDataRange().getValues();
  for(let i=1;i<rows.length;i++){
    if(String(rows[i][0])===uid && String(rows[i][3])==='PENDING') return {success:true,status:'PENDING'};
    if(String(rows[i][2])===normalized && String(rows[i][3])==='APPROVED') throw new Error('এই মোবাইল নম্বরের সদস্য অ্যাকাউন্ট ইতিমধ্যে যুক্ত আছে।');
  }
  sh.appendRow([uid,email,normalized,'PENDING',new Date(),'','']);
  audit_(email,'MEMBER_APPROVAL_REQUEST',normalized,{firebaseUid:uid});
  return {success:true,status:'PENDING'};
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

function getMemberPhotoForMobile_(mobile){
  const sheet=SpreadsheetApp.openById(MEMBER_ACCESS_CONFIG.MEMBER_SHEET_ID).getSheets().filter(function(s){return s.getSheetId()===MEMBER_ACCESS_CONFIG.MEMBER_SHEET_GID;})[0];
  if(!sheet) return '';
  const range=sheet.getDataRange();
  const values=range.getDisplayValues();
  if(values.length<2) return '';
  const headers=values[0].map(function(v){return String(v).trim();});
  const mobileCol=headers.indexOf(MEMBER_ACCESS_CONFIG.MOBILE_HEADER);
  const photoCol=headers.findIndex(function(h){return ['Photo','Photo Link','Member Photo','ছবি','সদস্যের ছবি'].indexOf(h)!==-1;});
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


/**
 * Automatic member activation without an admin review.
 * IMPORTANT: this matches only the submitted mobile number against the private
 * member sheet. It does not prove possession of that phone number.
 */
function activateMemberByMobile(idToken, mobile) {
  const claims = verifyFirebaseIdToken_(idToken);
  const email = String(claims.email || '').trim().toLowerCase();
  const uid = String(claims.sub || '');
  if (!uid || !email || !(claims.email_verified === true || String(claims.email_verified).toLowerCase() === 'true')) {
    throw new Error('Google account-এর verified email প্রয়োজন।');
  }
  const normalized = normalizeMemberMobile_(mobile);
  if (normalized.length !== 10) throw new Error('সঠিক ১০ সংখ্যার মোবাইল নম্বর দিন।');

  const source = SpreadsheetApp.openById(MEMBER_ACCESS_CONFIG.MEMBER_SHEET_ID)
    .getSheets().filter(function(s) { return s.getSheetId() === MEMBER_ACCESS_CONFIG.MEMBER_SHEET_GID; })[0];
  if (!source) throw new Error('Member Sheet tab পাওয়া যায়নি।');
  const values = source.getDataRange().getDisplayValues();
  if (values.length < 2) throw new Error('Member Sheet-এ কোনো সদস্য পাওয়া যায়নি।');
  const headers = values[0].map(function(v) { return String(v).trim(); });
  const mobileCol = headers.indexOf(MEMBER_ACCESS_CONFIG.MOBILE_HEADER);
  if (mobileCol < 0) throw new Error('Member Sheet-এ Mobile No কলাম পাওয়া যায়নি।');

  let matches = 0;
  for (let i = 1; i < values.length; i++) {
    if (normalizeMemberMobile_(values[i][mobileCol]) === normalized) matches++;
  }
  if (matches !== 1) {
    throw new Error(matches > 1
      ? 'এই মোবাইল নম্বর একাধিক সদস্যের সঙ্গে মিলেছে। ট্রাস্ট অফিসে যোগাযোগ করুন।'
      : 'এই মোবাইল নম্বর Member Sheet-এ পাওয়া যায়নি।');
  }

  setupMemberAccess_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const accounts = getAdminSpreadsheet_().getSheetByName('MemberAccounts');
    const rows = accounts.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      const rowUid = String(rows[i][0] || '');
      const rowMobile = normalizeMemberMobile_(rows[i][2]);
      if (rowUid === uid && rowMobile === normalized && rows[i][3] === true) {
        return { success: true, approved: true, alreadyActive: true };
      }
      if (rowUid === uid || rowMobile === normalized) {
        throw new Error('এই Google account অথবা মোবাইল নম্বর আগে থেকেই অন্য সদস্য অ্যাকাউন্টে যুক্ত আছে।');
      }
    }
    accounts.appendRow([uid, email, normalized, true, new Date(), 'AUTO_MOBILE_MATCH']);
    audit_(email, 'AUTO_ACTIVATE_MEMBER', normalized, { firebaseUid: uid, method: 'mobile_sheet_match_no_otp' });
    return { success: true, approved: true, alreadyActive: false };
  } finally {
    lock.releaseLock();
  }
}


/** Return all member rows and server-resolved photo data for the ID-card generator. */
function listMemberCardRecords(idToken) {
  const actor = getVerifiedAdminContext(idToken);
  requirePermission_(actor, 'members.view');
  const sheet = SpreadsheetApp.openById(MEMBER_ACCESS_CONFIG.MEMBER_SHEET_ID)
    .getSheets().filter(function(s) { return s.getSheetId() === MEMBER_ACCESS_CONFIG.MEMBER_SHEET_GID; })[0];
  if (!sheet) throw new Error('Member Sheet tab পাওয়া যায়নি।');
  const range = sheet.getDataRange(), values = range.getDisplayValues();
  if (values.length < 2) return { records: [], total: 0 };
  const headers = values[0].map(function(v) { return String(v || '').trim(); });
  const mobileCol = headers.indexOf(MEMBER_ACCESS_CONFIG.MOBILE_HEADER);
  if (mobileCol < 0) throw new Error('Member Sheet-এ Mobile No header পাওয়া যায়নি।');
  const photoCol = headers.findIndex(function(h) { return ['Photo','Photo Link','Member Photo','ছবি','সদস্যের ছবি'].indexOf(h) !== -1; });
  const records = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (!row.some(function(v) { return String(v || '').trim() !== ''; })) continue;
    const record = {};
    headers.forEach(function(h, i) { if (h) record[h] = row[i]; });
    if (photoCol >= 0 && row[mobileCol]) record.__photo = getMemberPhotoForMobile_(row[mobileCol]);
    records.push(record);
  }
  audit_(actor.email, 'LIST_MEMBER_CARD_RECORDS', '', { count: records.length });
  return { records: records, total: records.length };
}
