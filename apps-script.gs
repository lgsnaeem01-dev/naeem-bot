// Google Sheet mein: Extensions > Apps Script mein yeh code paste karein.
// Sheet ke neeche tab ka naam "Complaints" hona chahiye.
function doPost(e) {
  var d = JSON.parse(e.postData.contents);
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Complaints");
  sheet.appendRow([d.id, d.date, d.phone, d.name, d.product, d.issue, "Pending"]);
  return ContentService.createTextOutput("ok");
}
