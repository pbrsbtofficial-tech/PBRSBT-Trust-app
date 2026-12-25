/**
 * JSON API router for the NEW Central Admin Apps Script project.
 * Copy into that same project with Code.gs and MemberAccess.gs.
 * The legacy Member Application and Digital ID projects are not involved.
 */
function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!body || typeof body.action !== 'string' || !Array.isArray(body.args)) {
      throw new Error('Invalid request.');
    }
    var routes = {
      activateMemberByMobile: function(a) { return activateMemberByMobile(a[0], a[1]); },
      requestMemberApproval: function(a) { return requestMemberApproval(a[0], a[1]); },
      listPendingMemberApprovals: function(a) { return listPendingMemberApprovals(a[0]); },
      approveMemberRequest: function(a) { return approveMemberRequest(a[0], a[1]); },
      findMemberForApproval: function(a) { return findMemberForApproval(a[0], a[1]); },
      issueMemberActivationCode: function(a) { return issueMemberActivationCode(a[0], a[1]); },
      verifyMemberActivationCode: function(a) { return verifyMemberActivationCode(a[0], a[1]); },
      completeMemberActivation: function(a) { return completeMemberActivation(a[0], a[1]); },
      getMemberAccessStatus: function(a) { return getMemberAccessStatus(a[0]); },
      listAdmins: function(a) { return listAdmins(a[0]); },
      createSubAdmin: function(a) { return createSubAdmin(a[0], a[1], a[2]); },
      setSubAdminActive: function(a) { return setSubAdminActive(a[0], a[1], a[2]); }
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
