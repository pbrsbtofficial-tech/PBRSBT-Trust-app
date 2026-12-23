/**
 * শিক্ষার আলো — আলাদা Google Spreadsheet-এর প্রাথমিক সেটআপ
 * Spreadsheet ID: 1GS48WXVToJ8xxSj2_YEpiKC7E3sRXb5vIolUD0vtpMk
 *
 * Apps Script-এ এই ফাইলটি Code.gs হিসেবে রাখুন।
 * প্রথমবার setupEducationSheets() ম্যানুয়ালি Run করুন।
 * এই স্ক্রিপ্ট কেবল ট্যাব ও Header তৈরি/যাচাই করে; কোনো ব্যক্তিগত তথ্য লেখে না।
 */

const EDUCATION_SPREADSHEET_ID = "1GS48WXVToJ8xxSj2_YEpiKC7E3sRXb5vIolUD0vtpMk";

const EDUCATION_SHEETS = {
  Students: [
    "StudentID", "FullName", "Email", "Phone", "DateOfBirth", "Gender",
    "Address", "Class", "Institution", "GuardianName", "GuardianPhone",
    "ApplicationStatus", "CreatedAt", "UpdatedAt"
  ],
  Teachers: [
    "TeacherID", "FullName", "Email", "Phone", "Subject", "Qualification",
    "Experience", "Institution", "Address", "ApplicationStatus",
    "CreatedAt", "UpdatedAt"
  ],
  Applications: [
    "ApplicationID", "UserID", "ApplicantName", "ApplicantType",
    "ApplicationCategory", "Description", "DocumentURL", "Status",
    "ReviewedBy", "ReviewNote", "SubmittedAt", "ReviewedAt"
  ],
  ActivityLog: [
    "LogID", "UserID", "UserName", "UserRole", "Action",
    "Details", "Device", "Timestamp"
  ],
  Notices: [
    "NoticeID", "Title", "Description", "Category",
    "PublishedBy", "PublishDate", "Status"
  ]
};

/**
 * পাঁচটি ট্যাব তৈরি করে এবং প্রথম সারিতে নির্ধারিত Header বসায়।
 * আগে থেকে থাকা অতিরিক্ত ডেটা মুছে ফেলা হয় না।
 */
function setupEducationSheets() {
  const ss = SpreadsheetApp.openById(EDUCATION_SPREADSHEET_ID);
  const results = [];

  Object.keys(EDUCATION_SHEETS).forEach(function (sheetName) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) sheet = ss.insertSheet(sheetName);

    const headers = EDUCATION_SHEETS[sheetName];
    const existing = sheet.getRange(1, 1, 1, headers.length).getDisplayValues()[0];
    const isBlank = existing.every(function (value) { return value === ""; });

    if (isBlank) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    } else {
      const mismatch = headers.some(function (header, index) {
        return existing[index] !== header;
      });
      if (mismatch) {
        throw new Error(
          'ট্যাব "' + sheetName + '"-এর প্রথম সারির Header আলাদা। ' +
          "তথ্য না মুছে হাতে Header যাচাই করুন।"
        );
      }
    }

    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight("bold")
      .setWrap(true);
    sheet.autoResizeColumns(1, headers.length);
    results.push(sheetName);
  });

  Logger.log("শিক্ষার আলো-এর ট্যাব প্রস্তুত: " + results.join(", "));
  return results;
}

/** Backend health check — কোনো ব্যক্তিগত তথ্য প্রকাশ করে না। */
function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({
      ok: true,
      service: "Shikshar Alo Backend",
      message: "Backend is running. Run setupEducationSheets() once in Apps Script.",
      timestamp: new Date().toISOString()
    }))
    .setMimeType(ContentService.MimeType.JSON);
}
