const SHEET_NAME = "আবেদন তালিকা";
const DASHBOARD_NAME = "Admin Dashboard";
const PROP_KEY = "PBRSBT_SPREADSHEET_ID";
const PHOTO_FOLDER_PROP = "PBRSBT_QUIZ_PHOTO_FOLDER_ID";

/**
 * একবার Apps Script editor থেকে setup() চালান।
 * এটি একটি private Google Spreadsheet তৈরি করবে।
 */
function setup() {
  const ss = SpreadsheetApp.create("PBRSBT কুইজ আবেদন ও পেমেন্ট তালিকা");
  PropertiesService.getScriptProperties().setProperty(PROP_KEY, ss.getId());

  const sheet = ss.getActiveSheet();
  sheet.setName(SHEET_NAME);
  const headers = ["জমার তারিখ ও সময়", "আবেদন রেফারেন্স", "নাম", "মোবাইল", "সম্পূর্ণ ঠিকানা", "ব্লক", "জেলা", "UPI UTR / Transaction ID", "পেমেন্ট দাবি", "পেমেন্ট যাচাই", "ব্রাউজার তথ্য"];
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold").setBackground("#173d32").setFontColor("#ffffff");
  sheet.setFrozenRows(1);
  sheet.getRange("A:A").setNumberFormat("dd-mm-yyyy hh:mm:ss");
  sheet.getRange("D:D").setNumberFormat("@");
  sheet.getRange("H:H").setNumberFormat("@");
  sheet.getRange(1, 1, 1, headers.length).createFilter();
  sheet.autoResizeColumns(1, headers.length);
  ensurePhotoColumns_(sheet);

  const dash = ss.insertSheet(DASHBOARD_NAME);
  dash.getRange("A1:B5").setValues([
    ["PBRSBT কুইজ — Admin Dashboard", ""],
    ["মোট আবেদন", ""],
    ["পেমেন্ট যাচাই অপেক্ষমাণ", ""],
    ["পেমেন্ট যাচাই সম্পন্ন", ""],
    ["সর্বশেষ আপডেট", ""]
  ]);
  dash.getRange("B2").setFormula("=COUNTA('আবেদন তালিকা'!B2:B)");
  dash.getRange("B3").setFormula("=COUNTIF('আবেদন তালিকা'!J2:J,\"অপেক্ষমাণ\")");
  dash.getRange("B4").setFormula("=COUNTIF('আবেদন তালিকা'!J2:J,\"যাচাই হয়েছে\")");
  dash.getRange("B5").setFormula("=NOW()");
  dash.getRange("A1:B1").merge().setFontSize(16).setFontWeight("bold").setBackground("#173d32").setFontColor("#ffffff");
  dash.getRange("A2:A5").setFontWeight("bold");
  dash.getRange("B5").setNumberFormat("dd-mm-yyyy hh:mm:ss");
  dash.autoResizeColumns(1, 2);
  Logger.log("আপনার ব্যক্তিগত আবেদন শিট: " + ss.getUrl());
  return ss.getUrl();
}

/**
 * প্রথমবার সেলফি জমা পড়লেই ব্যক্তিগত Drive folder নিজে তৈরি হবে।
 * Folder/File কখনো public করা হয় না।
 */
function ensurePhotoFolder_() {
  const props = PropertiesService.getScriptProperties();
  let folderId = props.getProperty(PHOTO_FOLDER_PROP);
  if (folderId) {
    try {
      return DriveApp.getFolderById(folderId);
    } catch (err) {
      props.deleteProperty(PHOTO_FOLDER_PROP);
    }
  }
  const folder = DriveApp.createFolder("PBRSBT Quiz Applicant Selfies");
  props.setProperty(PHOTO_FOLDER_PROP, folder.getId());
  return folder;
}

/** পুরোনো আবেদন শিটে প্রয়োজনীয় ছবি কলাম নিজে যোগ করে। */
function ensurePhotoColumns_(sheet) {
  const headers = ["সেলফি ফাইল ID", "সেলফি Drive Link"];
  headers.forEach((header, i) => {
    const col = 12 + i;
    if (sheet.getMaxColumns() < col) sheet.insertColumnsAfter(sheet.getMaxColumns(), col - sheet.getMaxColumns());
    if (sheet.getRange(1, col).getValue() !== header) {
      sheet.getRange(1, col).setValue(header).setFontWeight("bold").setBackground("#173d32").setFontColor("#ffffff");
    }
  });
}

/** পাবলিক ওয়েবসাইট থেকে আবেদন ও সেলফি গ্রহণ করে ব্যক্তিগত Drive-এ রাখে। */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const raw = (e && e.parameter && e.parameter.payload) ? e.parameter.payload : (e && e.postData ? e.postData.contents : "");
    if (!raw) throw new Error("আবেদনের তথ্য পাওয়া যায়নি");
    const data = JSON.parse(raw);
    const required = ["reference", "name", "mobile", "address", "block", "district"];
    required.forEach(k => { if (!data[k] || String(data[k]).trim() === "") throw new Error("অসম্পূর্ণ আবেদন"); });
    if (!/^\d{10}$/.test(String(data.mobile))) throw new Error("ভুল মোবাইল নম্বর");
    const utr = String(data.utr || "").replace(/[\r\n]/g, "").trim();
    if (String(data.name).length > 120 || String(data.address).length > 500 || utr.length > 100) throw new Error("তথ্যের দৈর্ঘ্য সীমা অতিক্রম করেছে");

    const photoData = String(data.selfieDataUrl || "");
    const match = photoData.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
    if (!match || photoData.length > 950000) throw new Error("সঠিক সেলফি পাওয়া যায়নি; আবার ছবি তুলুন");
    const photoBytes = Utilities.base64Decode(match[1]);
    if (!photoBytes.length || photoBytes.length > 700000) throw new Error("ছবির আকার বেশি; ছোট ছবি দিয়ে আবার চেষ্টা করুন");

    const id = PropertiesService.getScriptProperties().getProperty(PROP_KEY);
    if (!id) throw new Error("Admin setup সম্পন্ন হয়নি");
    const ss = SpreadsheetApp.openById(id);
    const sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) throw new Error("আবেদন শিট পাওয়া যায়নি");

    lock.waitLock(20000);
    try {
      const last = sheet.getLastRow();
      if (last > 1) {
        const refs = sheet.getRange(2, 2, last - 1, 1).getDisplayValues().flat();
        if (refs.includes(String(data.reference))) return output_("DUPLICATE");
      }

      ensurePhotoColumns_(sheet);
      const folder = ensurePhotoFolder_();
      const safeRef = String(data.reference).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60);
      const blob = Utilities.newBlob(photoBytes, "image/jpeg", "PBRSBT_Quiz_" + safeRef + ".jpg");
      const photoFile = folder.createFile(blob);

      sheet.appendRow([
        new Date(), String(data.reference), clean_(data.name), String(data.mobile),
        clean_(data.address), clean_(data.block), clean_(data.district),
        utr, utr ? "হ্যাঁ" : "না", utr ? "অপেক্ষমাণ" : "পেমেন্ট বাকি",
        String(data.userAgent || "").slice(0, 300),
        photoFile.getId(), photoFile.getUrl()
      ]);
    } finally {
      lock.releaseLock();
    }
    return output_("OK");
  } catch (err) {
    console.error(err);
    return output_("ERROR");
  }
}

function clean_(value) {
  return String(value || "").replace(/[\r\n\t]/g, " ").trim().slice(0, 500);
}
function output_(status) {
  return ContentService.createTextOutput(status).setMimeType(ContentService.MimeType.TEXT);
}
