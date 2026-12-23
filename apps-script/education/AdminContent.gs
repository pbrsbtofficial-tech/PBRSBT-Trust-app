/**
 * Shikshar Alo: Admin-managed announcements and app options.
 * Paste this file into the EXISTING Apps Script project as AdminContent.gs.
 * All write/list admin methods verify the current session through getDashboard(token).
 */
const SA_CONTENT_SPREADSHEET_ID = "1GS48WXVToJ8xxSj2_YEpiKC7E3sRXb5vIolUD0vtpMk";
const SA_ANNOUNCEMENT_HEADERS = ["ID","Title","Body","Status","StartAt","EndAt","CreatedAt","UpdatedAt"];
const SA_OPTION_HEADERS = ["ID","Title","Description","URL","Status","SortOrder","CreatedAt","UpdatedAt"];

function saContentSheet_(name, headers) {
  var ss = SpreadsheetApp.openById(SA_CONTENT_SPREADSHEET_ID);
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) sh.getRange(1,1,1,headers.length).setValues([headers]);
  else {
    var current = sh.getRange(1,1,1,headers.length).getDisplayValues()[0];
    if (headers.some(function(h,i){ return current[i] !== h; })) {
      throw new Error('"' + name + '" শিটের Header মিলছে না।');
    }
  }
  sh.setFrozenRows(1);
  return sh;
}

function saRequireAdmin_(token) {
  if (!token) throw new Error("Admin login প্রয়োজন।");
  var session = getDashboard(token);
  if (!session || session.ok !== true || session.role !== "Admin") {
    throw new Error("এই কাজটি শুধু Admin করতে পারবেন।");
  }
  return session;
}

function saRows_(sheet) {
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  var headers = values[0];
  return values.slice(1).filter(function(row){ return row.some(function(v){return v !== "" && v !== null;}); })
    .map(function(row){ var o={}; headers.forEach(function(h,i){ o[h]=row[i] instanceof Date ? row[i].toISOString() : row[i]; }); return o; });
}

function getPublicContent() {
  var a = saRows_(saContentSheet_("Announcements", SA_ANNOUNCEMENT_HEADERS));
  var o = saRows_(saContentSheet_("AppOptions", SA_OPTION_HEADERS));
  var now = Date.now();
  function visible(x) {
    if (String(x.Status).toLowerCase() !== "published") return false;
    var start = x.StartAt ? new Date(x.StartAt).getTime() : 0;
    var end = x.EndAt ? new Date(x.EndAt).getTime() : 0;
    return (!start || start <= now) && (!end || end >= now);
  }
  return {
    ok: true,
    announcements: a.filter(visible).sort(function(x,y){return String(y.UpdatedAt).localeCompare(String(x.UpdatedAt));}),
    options: o.filter(function(x){return String(x.Status).toLowerCase()==="published";})
      .sort(function(x,y){return Number(x.SortOrder||0)-Number(y.SortOrder||0);})
  };
}

function adminGetContent(token) {
  saRequireAdmin_(token);
  return {
    ok:true,
    announcements:saRows_(saContentSheet_("Announcements", SA_ANNOUNCEMENT_HEADERS)),
    options:saRows_(saContentSheet_("AppOptions", SA_OPTION_HEADERS))
  };
}

function saSaveRow_(sheet, headers, form) {
  form = form || {};
  var id = String(form.id || "").trim();
  var now = new Date();
  var rows = saRows_(sheet);
  var index = id ? rows.findIndex(function(r){return String(r.ID)===id;}) : -1;
  var created = index >= 0 ? rows[index].CreatedAt : now;
  var record = headers.map(function(h){
    if (h === "ID") return id || Utilities.getUuid();
    if (h === "CreatedAt") return created;
    if (h === "UpdatedAt") return now;
    if (h === "Status") return String(form.status || "Draft") === "Published" ? "Published" : "Draft";
    if (h === "SortOrder") return Number(form.sortOrder || 0);
    if (h === "StartAt" || h === "EndAt") return form[h] ? new Date(form[h]) : "";
    if (h === "Title") return String(form.title || "").trim();
    if (h === "Body") return String(form.body || "").trim();
    if (h === "Description") return String(form.description || "").trim();
    if (h === "URL") return String(form.url || "").trim();
    return "";
  });
  if (!record[headers.indexOf("Title")]) throw new Error("শিরোনাম লিখুন।");
  if (index >= 0) sheet.getRange(index+2,1,1,headers.length).setValues([record]);
  else sheet.appendRow(record);
  return {ok:true,message:index>=0?"পরিবর্তন সংরক্ষিত হয়েছে।":"নতুন তথ্য যোগ হয়েছে।",id:record[0]};
}

function adminSaveAnnouncement(token, form) {
  saRequireAdmin_(token);
  return saSaveRow_(saContentSheet_("Announcements", SA_ANNOUNCEMENT_HEADERS), SA_ANNOUNCEMENT_HEADERS, form);
}
function adminDeleteAnnouncement(token, id) {
  saRequireAdmin_(token);
  var sh=saContentSheet_("Announcements", SA_ANNOUNCEMENT_HEADERS), rows=saRows_(sh);
  var i=rows.findIndex(function(r){return String(r.ID)===String(id);});
  if(i<0) throw new Error("ঘোষণাটি পাওয়া যায়নি।");
  sh.deleteRow(i+2); return {ok:true,message:"ঘোষণা মুছে ফেলা হয়েছে।"};
}
function adminSaveOption(token, form) {
  saRequireAdmin_(token);
  form=form||{};
  if (form.url && !/^(https:\/\/|http:\/\/|\/)/i.test(String(form.url))) throw new Error("Option URL https:// অথবা / দিয়ে শুরু হতে হবে।");
  return saSaveRow_(saContentSheet_("AppOptions", SA_OPTION_HEADERS), SA_OPTION_HEADERS, form);
}
function adminDeleteOption(token, id) {
  saRequireAdmin_(token);
  var sh=saContentSheet_("AppOptions", SA_OPTION_HEADERS), rows=saRows_(sh);
  var i=rows.findIndex(function(r){return String(r.ID)===String(id);});
  if(i<0) throw new Error("Option পাওয়া যায়নি।");
  sh.deleteRow(i+2); return {ok:true,message:"Option মুছে ফেলা হয়েছে।"};
}
