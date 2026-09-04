/**
 * Config.gs — all the knobs in one place.
 *
 * Nothing here is secret. There are no API keys in this project:
 * the script is bound to its own spreadsheet, so Apps Script handles
 * authentication for you. Never hardcode a spreadsheet ID or a
 * deployment URL in this file.
 */

const CONFIG = {
  // Shown in the browser tab and as the page heading.
  APP_TITLE: 'Rent Ledger',

  // What you call the thing being rented: 'Room', 'Unit', 'Flat', 'Shop'...
  UNIT_LABEL: 'Room',

  // Currency symbol and the locale used to group digits (1,00,000 vs 100,000).
  CURRENCY_SYMBOL: '₹',   // ₹  — use '$', '€', '£' etc. as needed
  NUMBER_LOCALE: 'en-IN',      // 'en-US' for 100,000 style grouping

  // Name of the tab that holds the master list of units.
  ROOMS_SHEET_NAME: 'Rooms',

  // How payment timestamps are shown in the UI.
  TIMESTAMP_FORMAT: 'd MMM, h:mm a'
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
