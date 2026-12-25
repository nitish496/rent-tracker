/**
 * Just enough of the Apps Script globals to run src/*.gs in Node.
 *
 * Cells behave the way Google Sheets treats a value written by a script:
 *   "=..."        becomes a formula      (reads back as "#FORMULA")
 *   "'text"       is forced to be text   (reads back without the quote)
 *   "2025-01-15"  becomes a Date
 *   "1-2", "007"  become a Date and a number
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createApp(options) {
  options = options || {};
  let now = new Date(options.now || '2026-11-10T10:00:00');
  const log = { formulas: [], locks: 0, held: false, unlockedWrites: 0 };

  class FakeDate extends Date {
    constructor(...args) { if (args.length) super(...args); else super(now.getTime()); }
  }

  function store(value) {
    log.unlockedWrites += log.held ? 0 : 1;
    if (typeof value !== 'string') return value;
    if (value[0] === "'") return value.slice(1);
    if (value[0] === '=') { log.formulas.push(value); return '#FORMULA'; }
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
    if (m) return new FakeDate(+m[1], +m[2] - 1, +m[3]);
    m = /^(\d{1,2})-(\d{1,2})$/.exec(value);
    if (m) return new FakeDate(now.getFullYear(), +m[1] - 1, +m[2]);
    return /^\d+$/.test(value) ? Number(value) : value;
  }

  class Sheet {
    constructor(name) { this.name = name; this.rows = []; }
    getName() { return this.name; }
    setFrozenRows() {}
    getLastRow() { return this.rows.length; }
    appendRow(values) { this.rows.push(values.map(store)); }
    getDataRange() { return this.getRange(1, 1, Math.max(1, this.rows.length), 8); }
    getRange(row, col, numRows, numCols) {
      const sheet = this;
      numRows = numRows || 1;
      numCols = numCols || 1;
      const at = (r, c) => {
        const v = (sheet.rows[r - 1] || [])[c - 1];
        return v === undefined ? '' : v;
      };
      const range = {
        getValues: () => Array.from({ length: numRows }, (_, r) =>
          Array.from({ length: numCols }, (_, c) => at(row + r, col + c))),
        setValues: values => {
          values.forEach((line, r) => line.forEach((v, c) => {
            const target = sheet.rows[row + r - 1] || (sheet.rows[row + r - 1] = []);
            target[col + c - 1] = store(v);
          }));
          return range;
        },
        setValue: v => range.setValues([[v]])
      };
      return range;
    }
  }

  const sheets = [];
  const spreadsheet = {
    getId: () => 'FAKE_ID',
    getSpreadsheetTimeZone: () => 'Sheet/Zone',
    getSheets: () => sheets.slice(),
    getSheetByName: name => sheets.find(s => s.name === name) || null,
    insertSheet: name => {
      if (sheets.some(s => s.name === name)) throw new Error('A sheet with the name "' + name + '" already exists.');
      const s = new Sheet(name);
      sheets.push(s);
      return s;
    }
  };

  const pad = n => String(n).padStart(2, '0');
  const context = vm.createContext({
    Date: FakeDate,
    SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet, flush: () => {} },
    Session: { getScriptTimeZone: () => 'Script/Zone' },
    Logger: { log: () => {} },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => {
          if (options.lockBusy || log.held) return false;
          log.locks++;
          log.held = true;
          return true;
        },
        releaseLock: () => { log.held = false; }
      })
    },
    Utilities: {
      formatDate: (d, tz, format) => {
        if (isNaN(d.getTime())) throw new Error('Invalid argument: date');
        const day = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
        return format === 'yyyy-MM-dd' ? day + (tz === 'Sheet/Zone' ? '' : ' in the wrong zone') : 'on ' + day;
      }
    }
  });
  ['Config.gs', 'Code.gs'].forEach(file => {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), context, { filename: file });
  });

  return {
    call: context,          // the server functions: app.call.markPaid(...)
    log: log,
    setNow: iso => { now = new Date(iso); },
    sheet: name => spreadsheet.getSheetByName(name),
    names: () => sheets.map(s => s.name),
    /** Put rows straight into a tab, as if typed by hand. */
    put: (name, rows) => {
      const s = spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
      rows.forEach(r => s.rows.push(r.slice()));
      return s;
    }
  };
}

const ROOMS_HEADER = ['Room', 'Rent', 'Advance', 'DOJ', 'DOE', 'Notes'];
const MONTH_HEADER = ['Room', 'RentDue', 'PrevBalance', 'RentPaid', 'DuesPaid',
                      'RentPaidAt', 'DuesPaidAt', 'NewBalance'];

module.exports = { createApp, ROOMS_HEADER, MONTH_HEADER };
