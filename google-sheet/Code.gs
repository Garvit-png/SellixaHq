/**
 * Creator Sprint 2027 — registrations store (Google Apps Script web app).
 *
 * Setup: open the Google Sheet → Extensions → Apps Script → paste this file.
 * Project Settings → Script Properties → add  SECRET = <same value as SHEETS_WEBHOOK_SECRET>.
 * Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone → copy the /exec URL.
 *
 * After editing this file: Deploy → Manage deployments → Edit → New version (keeps the same URL).
 *
 * "Pending"       = filled the form and pressed Pay. status: pending / paid / DUPLICATE PAYMENT.
 * "Registrations" = payment verified with Razorpay by our server. Only paid students.
 *
 * Only requests carrying the SECRET are accepted. Writes run under a script lock,
 * so one payment ID / one email can never create two registrations.
 */
const SHEET_NAME = 'Registrations';
const PENDING_NAME = 'Pending';
const ANSWERS = [
  'full_name', 'college', 'enrollment_no', 'batch', 'course', 'phone', 'email', 'instagram',
  'content_experience', 'niches', 'primary_goal', 'daily_commitment', 'oncampus_available', 'full_commitment', 'reason',
];
const HEADERS = ['created_at'].concat(ANSWERS, ['payment_id', 'order_id', 'amount_paise', 'payment_method', 'verification']);
const PENDING_HEADERS = ['created_at', 'status', 'order_id'].concat(ANSWERS);

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return out({ ok: false, error: 'bad_json' });
  }
  const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret || secret.length < 32 || typeof body.secret !== 'string' || body.secret !== secret) {
    return out({ ok: false, error: 'unauthorized' });
  }

  if (typeof body.order_id !== 'string' || !body.order_id) return out({ ok: false, error: 'bad_order' });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return out({ ok: false, error: 'busy' });
  try {
    switch (body.action) {
      case 'start':
        return out(start(body));
      case 'complete':
        return out(complete(body));
      default:
        return out({ ok: false, error: 'unknown_action' });
    }
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function doGet() {
  return out({ ok: false, error: 'method_not_allowed' });
}

function start(body) {
  if (!body.row || typeof body.row !== 'object') return { ok: false, error: 'bad_row' };
  const reg = getSheet(SHEET_NAME, HEADERS);
  if (findRow(reg, HEADERS, 'email', body.row.email)) return { ok: true, result: 'duplicate_email' };
  if (reg.getLastRow() - 1 >= Number(body.seat_limit)) return { ok: true, result: 'sold_out' };
  const pending = getSheet(PENDING_NAME, PENDING_HEADERS);
  if (!findRow(pending, PENDING_HEADERS, 'order_id', body.order_id)) {
    append(pending, PENDING_HEADERS, body.row, { status: 'pending', order_id: body.order_id });
  }
  return { ok: true, result: 'saved' };
}

function complete(body) {
  const payment = body.payment;
  if (!payment || typeof payment.payment_id !== 'string' || !payment.payment_id) return { ok: false, error: 'bad_payment' };
  const reg = getSheet(SHEET_NAME, HEADERS);
  const pending = getSheet(PENDING_NAME, PENDING_HEADERS);
  const r = findRow(pending, PENDING_HEADERS, 'order_id', body.order_id);
  const setStatus = function (s) {
    if (r) pending.getRange(r, PENDING_HEADERS.indexOf('status') + 1).setValue(s);
  };

  if (findRow(reg, HEADERS, 'payment_id', payment.payment_id)) {
    setStatus('paid');
    return { ok: true, result: 'already_done' };
  }
  let answers = body.fallback || {};
  if (r) {
    const cells = pending.getRange(r, 1, 1, PENDING_HEADERS.length).getDisplayValues()[0];
    answers = {};
    ANSWERS.forEach(function (h) { answers[h] = cells[PENDING_HEADERS.indexOf(h)]; });
  }
  if (findRow(reg, HEADERS, 'email', answers.email)) {
    setStatus('DUPLICATE PAYMENT ' + payment.payment_id);
    return { ok: true, result: 'duplicate_email' };
  }
  append(reg, HEADERS, answers, payment);
  setStatus('paid');
  return { ok: true, result: 'inserted' };
}

function getSheet(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** Row number whose column equals value exactly, or 0. */
function findRow(sheet, headers, column, value) {
  const last = sheet.getLastRow();
  if (typeof value !== 'string' || !value || last < 2) return 0;
  const hit = sheet.getRange(2, headers.indexOf(column) + 1, last - 1, 1)
    .createTextFinder(value).matchEntireCell(true).matchCase(true).findNext();
  return hit ? hit.getRow() : 0;
}

function append(sheet, headers, answers, extra) {
  const values = headers.map(function (h) {
    if (h === 'created_at') return new Date().toISOString();
    const v = h in extra ? extra[h] : answers[h];
    if (v === null || v === undefined) return '';
    if (Array.isArray(v)) return v.join(', ');
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    return String(v);
  });
  // Plain-text format first, so nothing is ever evaluated as a formula.
  sheet.getRange(sheet.getLastRow() + 1, 1, 1, headers.length).setNumberFormat('@').setValues([values]);
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
