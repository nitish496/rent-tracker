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
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function ss_() {
  return SpreadsheetApp.getActiveSpreadsheet();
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

function prevMonthKeyFromKey_(key) {
  const parts = key.split(' ');
  const mIdx = MONTHS.indexOf(parts[0]);
  const year = Number(parts[1]);
  const d = new Date(year, mIdx - 1, 1);
  return monthKey_(d);
}

function getBalancesForMonth_(key) {
  const sh = ss_().getSheetByName(key);
  const balances = {};
  if (!sh) return balances;
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const room = data[i][0];
    if (!room) continue;
    balances[room] = Number(data[i][7]) || 0;
  }
  return balances;
}

/** Fill a brand new month tab from the master list, carrying dues forward. */
function seedMonthFromRooms_(monthSheet, key) {
  const roomsData = getRoomsSheet_().getDataRange().getValues();
  const prevKey = prevMonthKeyFromKey_(key);
  const prevBalances = getBalancesForMonth_(prevKey);

  for (let i = 1; i < roomsData.length; i++) {
    const room = roomsData[i][0];
    if (!room) continue;
    const rent = Number(roomsData[i][1]) || 0;
    const prevBal = prevBalances[room] || 0;
    const newBalance = rent + prevBal;
    monthSheet.appendRow([room, rent, prevBal, 0, 0, '', '', newBalance]);
  }
}

function getMonthSheet_(key, createIfMissing) {
  const ss = ss_();
  let sh = ss.getSheetByName(key);
  if (!sh && createIfMissing) {
    sh = ss.insertSheet(key);
    sh.appendRow(['Room', 'RentDue', 'PrevBalance', 'RentPaid', 'DuesPaid',
                  'RentPaidAt', 'DuesPaidAt', 'NewBalance']);
    sh.setFrozenRows(1);
    seedMonthFromRooms_(sh, key);
  }
  return sh;
}

// ---------------------------------------------------------------- read API

function getCurrentMonthData() {
  const key = monthKey_();
  const sh = getMonthSheet_(key, true);
  const data = sh.getDataRange().getValues();
  const rows = [];
  let collected = 0, pending = 0;

  for (let i = 1; i < data.length; i++) {
    if (!data[i][0]) continue;
    const rentDue = Number(data[i][1]) || 0;
    const prevBalance = Number(data[i][2]) || 0;
    const rentPaid = Number(data[i][3]) || 0;
    const duesPaid = Number(data[i][4]) || 0;
    const rentPaidAt = data[i][5]
      ? Utilities.formatDate(new Date(data[i][5]), Session.getScriptTimeZone(), CONFIG.TIMESTAMP_FORMAT)
      : '';
    const duesPaidAt = data[i][6]
      ? Utilities.formatDate(new Date(data[i][6]), Session.getScriptTimeZone(), CONFIG.TIMESTAMP_FORMAT)
      : '';

    const rentIsPaid = rentPaid > 0;
    const hasDues = prevBalance > 0;
    const duesIsPaid = !hasDues || duesPaid > 0;

    collected += rentPaid + duesPaid;
    if (!rentIsPaid) pending += rentDue;
    if (hasDues && !duesIsPaid) pending += prevBalance;

    rows.push({
      room: String(data[i][0]),
      rentDue: rentDue,
      prevBalance: prevBalance,
      rentPaid: rentPaid,
      duesPaid: duesPaid,
      rentPaidAt: rentPaidAt,
      duesPaidAt: duesPaidAt,
      rentIsPaid: rentIsPaid,
      hasDues: hasDues,
      duesIsPaid: duesIsPaid
    });
  }

  return { monthLabel: key, rooms: rows, collected: collected, pending: pending };
}

// ---------------------------------------------------------------- write API

/** type is 'rent' or 'dues'. */
function markPaid(room, type, amount) {
  const key = monthKey_();
  const sh = getMonthSheet_(key, true);
  const data = sh.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(room)) {
      const rowIndex = i + 1;
      const amt = Number(amount) || 0;
      const now = new Date();

      if (type === 'rent') {
        sh.getRange(rowIndex, 4).setValue(amt);
        sh.getRange(rowIndex, 6).setValue(now);
      } else {
        sh.getRange(rowIndex, 5).setValue(amt);
        sh.getRange(rowIndex, 7).setValue(now);
      }

      const rentDue = Number(data[i][1]) || 0;
      const prevBalance = Number(data[i][2]) || 0;
      const rentPaid = type === 'rent' ? amt : (Number(data[i][3]) || 0);
      const duesPaid = type === 'dues' ? amt : (Number(data[i][4]) || 0);
      const newBalance = (rentDue - rentPaid) + (prevBalance - duesPaid);
      sh.getRange(rowIndex, 8).setValue(newBalance);

      return { success: true };
    }
  }
  return { success: false, error: 'Room not found: ' + room };
}

function undoPaid(room, type) {
  const key = monthKey_();
  const sh = getMonthSheet_(key, true);
  const data = sh.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(room)) {
      const rowIndex = i + 1;

      if (type === 'rent') {
        sh.getRange(rowIndex, 4).setValue(0);
        sh.getRange(rowIndex, 6).setValue('');
      } else {
        sh.getRange(rowIndex, 5).setValue(0);
        sh.getRange(rowIndex, 7).setValue('');
      }

      const rentDue = Number(data[i][1]) || 0;
      const prevBalance = Number(data[i][2]) || 0;
      const rentPaid = type === 'rent' ? 0 : (Number(data[i][3]) || 0);
      const duesPaid = type === 'dues' ? 0 : (Number(data[i][4]) || 0);
      const newBalance = (rentDue - rentPaid) + (prevBalance - duesPaid);
      sh.getRange(rowIndex, 8).setValue(newBalance);

      return { success: true };
    }
  }
  return { success: false, error: 'Room not found: ' + room };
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
    return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return '';
}

function computeOutstanding_(room) {
  const key = monthKey_();
  const sh = getMonthSheet_(key, true);
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(room)) {
      return Number(data[i][7]) || 0;
    }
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
  const dojRaw = rowVals[3] ? String(rowVals[3]) : '';
  const doeRaw = rowVals[4] ? String(rowVals[4]) : '';

  const outstanding = computeOutstanding_(room);
  const hasDoe = !!doeRaw;

  return {
    room: String(room),
    rent: rent,
    advance: advance,
    dojRaw: dojRaw,
    doeRaw: doeRaw,
    dojInput: toDateInputValue_(rowVals[3]),
    doeInput: toDateInputValue_(rowVals[4]),
    outstanding: outstanding,
    settlement: advance - outstanding,
    hasDoe: hasDoe
  };
}

function saveRoomDates(room, doj, doe) {
  const sh = getRoomsSheet_();
  const rowIndex = findRoomRow_(sh, room);
  if (rowIndex === -1) return { error: 'Room not found: ' + room };

  sh.getRange(rowIndex, 4).setValue(doj || '');
  sh.getRange(rowIndex, 5).setValue(doe || '');

  return getRoomDetails(room);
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
