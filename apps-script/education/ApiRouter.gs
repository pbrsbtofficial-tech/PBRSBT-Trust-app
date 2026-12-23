/**
 * Shikshar Alo JSON API router.
 *
 * Copy this file into the EXISTING Apps Script project that already contains
 * the business functions below. Do not deploy until those functions exist.
 * Worker forwards { action: "functionName", args: [...] } to this doPost.
 */
function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    var routes = {
      getPublicData: function(a) { return getPublicData.apply(null, a); },
      registerStudent: function(a) { return registerStudent.apply(null, a); },
      login: function(a) { return login.apply(null, a); },
      logout: function(a) { return logout.apply(null, a); },
      submitApplication: function(a) { return submitApplication.apply(null, a); },
      submitPayment: function(a) { return submitPayment.apply(null, a); },
      reviewPayment: function(a) { return reviewPayment.apply(null, a); },
      resumePendingPayment: function(a) { return resumePendingPayment.apply(null, a); },
      getDashboard: function(a) { return getDashboard.apply(null, a); },
      signDocument: function(a) { return signDocument.apply(null, a); },
      createLiveClass: function(a) { return createLiveClass.apply(null, a); },
      changePassword: function(a) { return changePassword.apply(null, a); },
      getPublicContent: function(a) { return getPublicContent.apply(null, a); },
      adminGetContent: function(a) { return adminGetContent.apply(null, a); },
      adminSaveAnnouncement: function(a) { return adminSaveAnnouncement.apply(null, a); },
      adminDeleteAnnouncement: function(a) { return adminDeleteAnnouncement.apply(null, a); },
      adminSaveOption: function(a) { return adminSaveOption.apply(null, a); },
      adminDeleteOption: function(a) { return adminDeleteOption.apply(null, a); }
    };
    if (!body || !Object.prototype.hasOwnProperty.call(routes, body.action) || !Array.isArray(body.args)) {
      throw new Error("Invalid API action.");
    }
    var result = routes[body.action](body.args);
    return ContentService.createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      ok: false,
      message: (err && err.message) ? err.message : "Server error."
    })).setMimeType(ContentService.MimeType.JSON);
  }
}
