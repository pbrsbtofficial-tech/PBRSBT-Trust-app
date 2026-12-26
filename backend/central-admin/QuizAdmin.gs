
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
  requirePermission_(actor, 'members.review');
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
  requirePermission_(actor, 'members.review');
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
  requirePermission_(actor, 'members.review');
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
