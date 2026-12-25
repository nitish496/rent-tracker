/**
 * Code.gs — server side.
 *
 * Data model
 * ----------
 * "Rooms"  tab : one row per unit, the master list.
 *   Room | Rent | Advance | DOJ | DOE | Notes
 *
 * "<Mon> <YYYY>" tabs : one per month, created automatically on first open.
 *   Room | RentDue | PrevBalance | RentPaid | DuesPaid | RentPaidAt | DuesPaidAt | NewBalance
 *
 * NewBalance = (RentDue - RentPaid) + (PrevBalance - DuesPaid)
 * and that figure becomes next month's PrevBalance. That single line is
 * what makes unpaid rent roll forward instead of quietly disappearing.
 */

// ---------------------------------------------------------------- web entry

function doGet(e) {
  const tpl = HtmlService.createTemplateFromFile('Index');
  tpl.excelUrl = getExcelDownloadUrl();
  tpl.config = CONFIG;
  return tpl.evaluate()
    .setTitle(CONFIG.APP_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function ss_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

/**
 * Every write goes through here, so two phones (or a double tap) can never
 * create the same month twice or write over each other. Not re-entrant:
 * never call it from inside itself.
 */
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    throw new Error('The ledger is busy on another device. Please try again.');
  }
  try {
    const result = fn();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

/** Copy text as text. Without the quote, Sheets turns "=..." into a formula and "1-2" into a date. */
function asText_(v) {
  return typeof v === 'string' ? "'" + v : v;
}

// ---------------------------------------------------------------- sheets

function getRoomsSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(CONFIG.ROOMS_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(CONFIG.ROOMS_SHEET_NAME);
    sh.appendRow(['Room', 'Rent', 'Advance', 'DOJ', 'DOE', 'Notes']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function monthKey_(date) {
  date = date || new Date();
  return MONTHS[date.getMonth()] + ' ' + date.getFullYear();
}

/** 'Sep 2026' -> '2026-09', which sorts and compares correctly. '' if it isn't a month tab. */
function monthSortKey_(key) {
  const m = /^([A-Z][a-z]{2}) (\d{4})$/.exec(key);
  const idx = m ? MONTHS.indexOf(m[1]) : -1;
  return idx < 0 ? '' : m[2] + '-' + ('0' + (idx + 1)).slice(-2);
}

function nextMonthKey_(key) {
  const parts = monthSortKey_(key).split('-');
  return monthKey_(new Date(Number(parts[0]), Number(parts[1]), 1));
}

/** The closing balance of a month row. Rows added by hand may not have one yet. */
function closingBalance_(row) {
  if (row[7] !== '' && !isNaN(Number(row[7]))) return Number(row[7]);
  return balance_(row[1], row[2], row[3], row[4]);
}

function balance_(rentDue, prevBalance, rentPaid, duesPaid) {
  const n = v => Number(v) || 0;
  const total = (n(rentDue) - n(rentPaid)) + (n(prevBalance) - n(duesPaid));
  return Math.round(total * 100) / 100;
}

function getBalancesForMonth_(key) {
  const sh = key ? ss_().getSheetByName(key) : null;
  const balances = Object.create(null);
  if (!sh) return balances;
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (!data[i][0]) continue;
    balances[String(data[i][0])] = closingBalance_(data[i]);
  }
  return balances;
}

/** Rent for one row of Rooms in one month: 0 before the tenant joins and after they leave. */
function rentForMonth_(roomRow, key) {
  const month = monthSortKey_(key);
  const doj = toDateInputValue_(roomRow[3]);
  const doe = toDateInputValue_(roomRow[4]);
  if (doj && doj.slice(0, 7) > month) return 0;
  const letAgain = doj && doj > doe;
  if (doe && doe.slice(0, 7) < month && !letAgain) return 0;
  return Number(roomRow[1]) || 0;
}

function hasRows_(sh) {
  return !!sh && sh.getLastRow() > 1;
}

/** Fill a month tab from the master list, carrying dues forward. */
function seedMonth_(key, prevKey, roomsData) {
  const prevBalances = getBalancesForMonth_(prevKey);
  const rows = [['Room', 'RentDue', 'PrevBalance', 'RentPaid', 'DuesPaid',
                 'RentPaidAt', 'DuesPaidAt', 'NewBalance']];
  for (let i = 1; i < roomsData.length; i++) {
    const room = roomsData[i][0];
    if (!room) continue;
    const rent = rentForMonth_(roomsData[i], key);
    const prevBal = prevBalances[String(room)] || 0;
    rows.push([asText_(room), rent, prevBal, 0, 0, '', '', balance_(rent, prevBal, 0, 0)]);
  }
  const sh = ss_().getSheetByName(key) || ss_().insertSheet(key);
  sh.getRange(1, 1, rows.length, 8).setValues(rows);   // one write, so a month is never half filled
  sh.setFrozenRows(1);
}

/**
 * Creates this month's tab if it isn't there. If nobody opened the app for a
 * while, the months in between are created too, so their rent and any older
 * dues still carry forward. Call inside withLock_.
 */
function ensureMonth_(key) {
  if (hasRows_(ss_().getSheetByName(key))) return;
  const roomsData = getRoomsSheet_().getDataRange().getValues();
  if (!roomsData.slice(1).some(r => r[0])) return;   // no units yet: leave the month for later

  let prev = '';
  ss_().getSheets().forEach(sh => {
    const name = sh.getName();
    const sort = monthSortKey_(name);
    if (sort && sort < monthSortKey_(key) && sort > monthSortKey_(prev) && hasRows_(sh)) prev = name;
  });

  let next = prev ? nextMonthKey_(prev) : key;
  while (true) {
    seedMonth_(next, prev, roomsData);
    if (next === key) return;
    prev = next;
    next = nextMonthKey_(next);
  }
}

/** This month's rows, header first. Takes the lock only when the tab has to be created. */
function readMonth_(key) {
  if (!hasRows_(ss_().getSheetByName(key))) withLock_(() => ensureMonth_(key));
  const sh = ss_().getSheetByName(key);
  return sh ? sh.getDataRange().getValues() : [];
}

// ---------------------------------------------------------------- read API

function formatPaidAt_(v) {
  if (!v) return '';
  const d = new Date(v);
  if (isNaN(d.getTime())) return String(v);   // something typed in by hand
  return Utilities.formatDate(d, Session.getScriptTimeZone(), CONFIG.TIMESTAMP_FORMAT);
}

function getCurrentMonthData() {
  const key = monthKey_();
  const data = readMonth_(key);
  const rows = [];
  let collected = 0, pending = 0;

  for (let i = 1; i < data.length; i++) {
    if (!data[i][0]) continue;
    const rentDue = Number(data[i][1]) || 0;
    const prevBalance = Number(data[i][2]) || 0;
    const rentPaid = Number(data[i][3]) || 0;
    const duesPaid = Number(data[i][4]) || 0;
    const balance = closingBalance_(data[i]);

    const credit = Math.max(0, -prevBalance);   // overpaid last month
    const hasDues = prevBalance > 0;

    collected += rentPaid + duesPaid;
    pending += Math.max(0, balance);            // includes what a part payment left open

    rows.push({
      room: String(data[i][0]),
      rentDue: rentDue,
      prevBalance: prevBalance,
      rentPaid: rentPaid,
      duesPaid: duesPaid,
      rentPaidAt: formatPaidAt_(data[i][5]),
      duesPaidAt: formatPaidAt_(data[i][6]),
      credit: credit,
      rentToPay: Math.max(0, rentDue - credit),
      balance: balance,
      rentIsPaid: rentPaid > 0,
      hasDues: hasDues,
      duesIsPaid: !hasDues || duesPaid > 0
    });
  }

  return { monthLabel: key, rooms: rows, collected: collected, pending: pending };
}

// ---------------------------------------------------------------- write API

/**
 * type is 'rent' or 'dues'. monthLabel is the month the page was showing: a
 * page left open past midnight on the 1st must not write into the new month.
 */
function markPaid(room, type, amount, monthLabel) {
  const amt = Math.round(Number(amount) * 100) / 100;
  if (!isFinite(amt) || amt <= 0) {
    return { success: false, error: 'Enter an amount greater than zero.' };
  }
  return writePayment_(room, type, amt, monthLabel);
}

function undoPaid(room, type, monthLabel) {
  return writePayment_(room, type, 0, monthLabel);
}

/** amt 0 clears the payment. */
function writePayment_(room, type, amt, monthLabel) {
  if (type !== 'rent' && type !== 'dues') {
    return { success: false, error: 'Unknown payment type: ' + type };
  }
  const key = monthKey_();
  if (monthLabel !== key) {
    return { success: false, error: 'It is now ' + key + '. The page has been refreshed, please try again.' };
  }

  return withLock_(() => {
    ensureMonth_(key);
    const sh = ss_().getSheetByName(key);
    const rowIndex = sh ? findRoomRow_(sh, room) : -1;
    if (rowIndex === -1) return { success: false, error: 'Room not found: ' + room };

    const row = sh.getRange(rowIndex, 1, 1, 8).getValues()[0];
    const paidCol = type === 'rent' ? 3 : 4;   // zero-based, in row
    if (amt && Number(row[paidCol]) > 0) {
      return {
        success: false,
        error: CONFIG.UNIT_LABEL + ' ' + room + ' is already marked paid. To change the amount, tap Undo first.'
      };
    }

    row[paidCol] = amt;
    sh.getRange(rowIndex, paidCol + 1).setValue(amt);
    sh.getRange(rowIndex, paidCol + 3).setValue(amt ? new Date() : '');
    sh.getRange(rowIndex, 8).setValue(balance_(row[1], row[2], row[3], row[4]));
    return { success: true };
  });
}

// ---------------------------------------------------------------- export

/**
 * Built at request time from the bound spreadsheet's own ID, so no ID is
 * ever written into the source. Only people who can open the sheet can
 * use this link.
 */
function getExcelDownloadUrl() {
  return 'https://docs.google.com/spreadsheets/d/' + ss_().getId() + '/export?format=xlsx';
}

// ---------------------------------------------------------------- tenant details

function findRoomRow_(sh, room) {
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(room)) return i + 1;
  }
  return -1;
}

function toDateInputValue_(v) {
  if (!v) return '';
  if (v instanceof Date) {
    // a date cell is midnight in the spreadsheet's zone, which may not be the script's
    return Utilities.formatDate(v, ss_().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  }
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return '';
}

function computeOutstanding_(room) {
  const data = readMonth_(monthKey_());
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(room)) return closingBalance_(data[i]);
  }
  return 0;
}

function getRoomDetails(room) {
  const sh = getRoomsSheet_();
  const rowIndex = findRoomRow_(sh, room);
  if (rowIndex === -1) return { error: 'Room not found: ' + room };

  const rowVals = sh.getRange(rowIndex, 1, 1, 6).getValues()[0];
  const rent = Number(rowVals[1]) || 0;
  const advance = Number(rowVals[2]) || 0;
  const outstanding = computeOutstanding_(room);

  return {
    room: String(room),
    rent: rent,
    advance: advance,
    dojInput: toDateInputValue_(rowVals[3]),
    doeInput: toDateInputValue_(rowVals[4]),
    outstanding: outstanding,
    settlement: advance - outstanding,
    hasDoe: !!rowVals[4]
  };
}

/**
 * New dates can mean this month is no longer charged (the tenant left last
 * month) or is charged after all. A month already paid is left alone.
 */
function changeRentDue_(room, key, rentDue) {
  const sh = ss_().getSheetByName(key);
  const rowIndex = sh ? findRoomRow_(sh, room) : -1;
  if (rowIndex === -1) return;
  const row = sh.getRange(rowIndex, 1, 1, 8).getValues()[0];
  if (Number(row[3]) > 0) return;
  sh.getRange(rowIndex, 2).setValue(rentDue);
  sh.getRange(rowIndex, 8).setValue(balance_(rentDue, row[2], row[3], row[4]));
}

/** '' or a real YYYY-MM-DD date. Anything else, a formula for instance, must not reach a cell. */
function isDateInput_(s) {
  if (s === '') return true;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
}

function saveRoomDates(room, doj, doe) {
  doj = String(doj || '');
  doe = String(doe || '');
  if (!isDateInput_(doj) || !isDateInput_(doe)) return { error: 'Dates must be YYYY-MM-DD.' };

  const saved = withLock_(() => {
    const sh = getRoomsSheet_();
    const rowIndex = findRoomRow_(sh, room);
    if (rowIndex === -1) return false;
    const key = monthKey_();
    const before = sh.getRange(rowIndex, 1, 1, 6).getValues()[0];
    const after = before.slice();
    after[3] = doj;
    after[4] = doe;
    sh.getRange(rowIndex, 4, 1, 2).setValues([[doj, doe]]);
    if (rentForMonth_(before, key) !== rentForMonth_(after, key)) {
      changeRentDue_(room, key, rentForMonth_(after, key));
    }
    return true;
  });
  return saved ? getRoomDetails(room) : { error: 'Room not found: ' + room };
}

// ---------------------------------------------------------------- first run

/**
 * Run this once from the Apps Script editor to create the Rooms tab
 * with a few example rows. Delete the examples and put your own in.
 */
function setupSampleData() {
  const sh = getRoomsSheet_();
  if (sh.getLastRow() > 1) {
    Logger.log('Rooms tab already has data — nothing to do.');
    return;
  }
  sh.appendRow(['A-101', 8000,  16000, '2025-01-15', '', 'Example row — replace me']);
  sh.appendRow(['A-102', 9500,  19000, '2025-03-01', '', 'Example row — replace me']);
  sh.appendRow(['B-201', 12000, 24000, '2024-11-10', '', 'Example row — replace me']);
  Logger.log('Added 3 example rows to the Rooms tab.');
}
