/**
 * Sanatan Trust — Google Sheets bootstrap
 * Run createSanatanTrustAdminSheet() once from a Google Apps Script project
 * signed in with the Trust administrator's Google account.
 * Passwords and authentication secrets must NEVER be stored in this spreadsheet.
 */
const SHEET_TITLE = 'Sanatan Trust – Admin Management';
const SHEET_TABS = {
  Users: ['userId','email','fullName','phone','role','status','createdAt','lastLoginAt'],
  Students: ['studentId','userId','dateOfBirth','guardianName','address','createdAt'],
  Teachers: ['teacherId','userId','qualification','subjects','bio','approvalStatus','createdAt'],
  Courses: ['courseId','title','description','teacherId','fee','status','createdAt'],
  Registrations: ['registrationId','studentId','courseId','status','requestedAt','approvedAt'],
  'Live Classes': ['classId','courseId','teacherId','title','startAt','endAt','meetingProvider','meetingRoom','status'],
  Rules: ['ruleId','title','body','audience','isPublished','updatedAt'],
  Attendance: ['attendanceId','classId','studentId','joinedAt','leftAt','durationMinutes']
};

function createSanatanTrustAdminSheet() {
  const props = PropertiesService.getScriptProperties();
  const existingId = props.getProperty('SANATAN_TRUST_SHEET_ID');
  if (existingId) {
    try {
      const existing = SpreadsheetApp.openById(existingId);
      Logger.log('Sheet already exists: ' + existing.getUrl());
      return existing.getUrl();
    } catch (err) {
      props.deleteProperty('SANATAN_TRUST_SHEET_ID');
    }
  }

  const ss = SpreadsheetApp.create(SHEET_TITLE);
  const first = ss.getSheets()[0];
  const names = Object.keys(SHEET_TABS);
  first.setName(names[0]);
  names.forEach((name, index) => {
    const sheet = index === 0 ? first : ss.insertSheet(name);
    const headers = SHEET_TABS[name];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#7b1d1d')
      .setFontColor('#ffffff')
      .setWrap(true);
    sheet.autoResizeColumns(1, headers.length);
  });

  props.setProperty('SANATAN_TRUST_SHEET_ID', ss.getId());
  Logger.log('Created spreadsheet: ' + ss.getUrl());
  return ss.getUrl();
}
