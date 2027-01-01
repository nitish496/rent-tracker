# Rent Tracker

**One tap to record rent. One sheet to track what's due.**

A Google Apps Script web app for owners who keep room payments in Google Sheets. Record a payment from your phone and keep the ledger in a spreadsheet you control.

| Record | Carry forward | Review |
| --- | --- | --- |
| Log a payment with its timestamp. | Include unpaid balances in the next month's dues. | Check the ledger or export the data from your sheet. |

[Set up your sheet](#setup) · [Daily use](#daily-use) · [Sheet schema](docs/SHEET-SCHEMA.md) · [MIT license](LICENSE)

# 📖 About This Repository

A lot of small landlords — people with five, ten, twenty units — track rent in a spreadsheet by hand. Payments arrive over UPI, bank transfer, or cash, usually announced by a screenshot on WhatsApp. Somebody then has to open the spreadsheet and type in the date, the time, the name, and the amount. Every month. For every tenant.

**Rent Tracker** replaces that typing with a single tap.

The spreadsheet still exists underneath — because it's a format everyone understands and can hand to an accountant. It just isn't the thing you touch every day anymore.

---

# 💡 Where The Idea Came From

Manual rent entry works, right up until it doesn't. The failure modes are boringly predictable:

- 🐢 **It's slow.** Twenty tenants means twenty rounds of typing into small cells.
- ❌ **It's error-prone.** A mistyped amount or a skipped row is easy to make and hard to spot.
- 💸 **Dues get lost.** When someone pays only part of their rent, the shortfall lives in somebody's head instead of in the sheet — and quietly disappears next month.
- 📵 **Spreadsheets are hostile on a phone.** Anyone who has tried to edit cell H14 on a phone screen knows the feeling.
- 😤 **It's unfriendly to non-technical users.** If the person doing the entry isn't comfortable with spreadsheets, the whole thing becomes a chore they dread.

The insight behind this project is that the landlord almost never needs to *type* anything. The rent for each unit is a fixed, known number. What actually happens each month is a yes/no decision:

> **Did this unit pay, or not?**

So the interface should be one tap per unit — not a spreadsheet cell. That's the entire design brief, and everything else follows from it.

---

# ✨ What You'll Find

| | Feature | What it does |
|---|---|---|
| 👆 | **Tap to record** | One button per unit. The amount is pre-filled from the master list — you only change it if the payment was unusual. |
| 🕒 | **Automatic timestamps** | Every payment records the exact date and time it was marked, so there's a real audit trail. |
| 🔁 | **Dues carry forward** | If rent isn't fully paid, the shortfall becomes next month's opening balance. It cannot silently vanish, even if nobody opens the app for a month. An overpayment carries forward as a credit. |
| 🧾 | **Dues paid separately** | Old dues and this month's rent are two separate buttons, so clearing an old balance doesn't get muddled with the current month. |
| ↩️ | **Undo** | Marked the wrong unit? One click reverses it, timestamp and all. |
| 📅 | **A new tab every month** | `Sep 2026`, `Oct 2026`, and so on — created automatically the first time you open the app in a new month. |
| 🚪 | **Move-in / move-out tracking** | Each unit stores a date of joining and a date of exit, editable right from the web page. |
| 🧮 | **Automatic final settlement** | Enter a date of exit and the app shows the refund due (advance held minus outstanding dues) — or what the tenant still owes. |
| 📥 | **Excel export** | One button downloads the entire workbook, every month included, as `.xlsx`. |
| 📱 | **Works everywhere** | Phone, tablet, laptop. It's a normal web page — add it to your home screen and it behaves like an app. |

---

# ⚙️ How It Works

```text
   ┌──────────────────────┐
   │  🌐 Web page (Index) │   You tap "Mark Rent Paid"
   │  runs in any browser │
   └──────────┬───────────┘
              │  google.script.run
              ▼
   ┌──────────────────────┐
   │  ⚙️ Apps Script      │   Finds the row, writes the amount
   │  runs on Google      │   + timestamp, recalculates balance
   └──────────┬───────────┘
              │
              ▼
   ┌──────────────────────┐
   │  📗 Google Sheet     │   Rooms  +  one tab per month
   │  your actual data    │   Download as .xlsx anytime
   └──────────────────────┘
```

The whole thing is a **container-bound** Apps Script — the code lives inside the spreadsheet itself. That's why there's 🔑 **no API key anywhere**: the script already has permission to read and write its own sheet, and Google handles the authentication.

### 🧮 The one formula that keeps the ledger honest

```text
NewBalance = (RentDue − RentPaid) + (PrevBalance − DuesPaid)
```

That number becomes next month's `PrevBalance`. Nothing gets written off unless someone explicitly pays it.

---

<a id="setup"></a>

# 🚀 Setup — Step By Step

You'll need a Google account. That's the only requirement. Budget about ten minutes.

### 1️⃣ Create the spreadsheet

1. Go to [sheets.new](https://sheets.new) to create a blank Google Sheet.
2. Rename it something like **Rent Ledger** (top-left corner).

### 2️⃣ Open the script editor

1. In the sheet, click **Extensions → Apps Script**.
2. A new tab opens with a file called `Code.gs` containing an empty `myFunction()`.
3. Rename the project (top-left, where it says "Untitled project") to **Rent Tracker**.

### 3️⃣ Add the code

You're going to create three files. Copy the contents from the [`src/`](src/) folder of this repo.

**📄 File 1 — `Config.gs`**

1. Click the **➕** next to "Files" → **Script**.
2. Name it `Config` (Apps Script adds the `.gs` itself).
3. Delete anything in it and paste all of [`src/Config.gs`](src/Config.gs).

**📄 File 2 — `Code.gs`**

1. Click on the existing `Code.gs` file.
2. Select everything (`Ctrl/Cmd + A`), delete it, and paste all of [`src/Code.gs`](src/Code.gs).

**📄 File 3 — `Index.html`**

1. Click the **➕** next to "Files" → **HTML**.
2. Name it `Index` — ⚠️ this name matters, `Code.gs` looks for it exactly.
3. Delete the placeholder content and paste all of [`src/Index.html`](src/Index.html).

💾 Click the **save** icon (or `Ctrl/Cmd + S`).

### 4️⃣ Set your project timezone

Timestamps use the script's timezone, so it's worth getting right.

1. Click the **⚙️ gear icon** (Project Settings) in the left sidebar.
2. Tick **"Show `appsscript.json` manifest file in editor"**.
3. Go back to the editor, open `appsscript.json`, and set `"timeZone"` to yours — for example `"Asia/Kolkata"`, `"America/New_York"`, `"Europe/London"`.
   ([Full list of timezone names](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones))

### 5️⃣ Adjust the settings

Open `Config.gs` and change anything you'd like:

```js
const CONFIG = {
  APP_TITLE: 'Rent Ledger',       // page title
  UNIT_LABEL: 'Room',             // 'Room', 'Flat', 'Unit', 'Shop'...
  CURRENCY_SYMBOL: '₹',           // '$', '€', '£'...
  NUMBER_LOCALE: 'en-IN',         // 'en-US' for 100,000-style grouping
  ROOMS_SHEET_NAME: 'Rooms',      // name of the master-list tab
  TIMESTAMP_FORMAT: 'd MMM, h:mm a'
};
```

### 6️⃣ Create the Rooms tab

Two ways to do this — pick either.

**🤖 Option A — let the script do it.** In the editor, choose `setupSampleData` from the function dropdown at the top and click **▶ Run**. Google will ask you to authorize the script the first time (see the note below). It creates a `Rooms` tab with three example rows for you to replace.

**✍️ Option B — do it by hand.** In your spreadsheet, create a tab named exactly `Rooms` and put these headers in row 1:

| Room | Rent | Advance | DOJ | DOE | Notes |
|------|------|---------|-----|-----|-------|
| A-101 | 8000  | 16000 | 2025-01-15 | | |
| A-102 | 9500  | 19000 | 2025-03-01 | | |
| B-201 | 12000 | 24000 | 2024-11-10 | | |

- 🏷️ **Room** — any label you like: `A-101`, `Flat-3`, `Shop-2`. It just has to be unique.
- 💰 **Rent** — the fixed monthly rent for that unit. Numbers only, no currency symbol.
- 🏦 **Advance** — the security deposit you're holding. Used for the exit settlement.
- 📅 **DOJ** — date of joining, in `YYYY-MM-DD` format.
- 🚪 **DOE** — date of exit. Leave blank while the tenant is still there.
- 📝 **Notes** — free text, ignored by the app.

> ⚠️ **About that authorization screen:** the first time you run the script, Google shows *"This app isn't verified"*. That's expected — it's **your** script, running in **your** account, on **your** sheet, and Google hasn't reviewed it because it was never submitted for review. Click **Advanced → Go to Rent Tracker (unsafe)** and allow it.

### 7️⃣ Deploy it as a web app

1. Click **Deploy → New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. Fill in:
   - **Description:** anything, e.g. `v1`
   - **Execute as:** **Me**
   - **Who has access:** pick one —
     - 🔒 **Only myself** — most private, you must be signed in to your Google account. This is what `src/appsscript.json` sets.
     - 👥 **Anyone with Google account** — lets you share with a partner or family member.
     - 🌍 **Anyone** — no sign-in needed. Convenient, but anyone with the link can mark payments. Only pick this if the link stays private.
4. Click **Deploy**, authorize if asked, and copy the **Web app URL**.

### 8️⃣ Put it on the home screen

The URL is a normal web page, so it can live on a phone home screen like an app:

- 🤖 **Android (Chrome):** open the link → ⋮ menu → **Add to Home screen**
- 🍎 **iPhone (Safari):** open the link → Share → **Add to Home Screen**

🎉 Done. Tapping that icon opens the ledger.

---

<a id="daily-use"></a>

# 📱 Daily Use

1. 📂 Open the app. It shows every unit as a card with this month's rent.
2. 💵 A payment comes in → tap **Mark Rent Paid** on that unit → confirm the amount → done.
3. 🔴 If a unit has an old balance, it also shows **Mark Dues Paid** as a separate button.
4. 🚪 Tapping **Details** on any card lets you edit move-in / move-out dates and shows the settlement figure once an exit date is set.
5. 📥 **Download Excel** at the bottom gives you the whole workbook, all months included.

At the start of a new month, the first person to open the app creates that month's tab automatically, with any unpaid balances already carried over. Months nobody opened are filled in at the same time. A unit isn't charged for months before its joining date or after its exit date.

---

# 📂 Repository Structure

```text
rent-tracker/
│
├── README.md
├── LICENSE
├── CONTRIBUTING.md
├── .gitignore
├── .clasp.json.example        # template if you deploy with clasp
│
├── tests/                     # ✅ run with: node --test
│
├── src/
│   ├── Config.gs              # ⚙️ all your settings, one place
│   ├── Code.gs                # 🧠 server side: sheet reads/writes, balances, settlement
│   ├── Index.html             # 🎨 the web page (HTML + CSS + JS in one file)
│   └── appsscript.json        # 📋 project manifest (timezone, web app access)
│
└── docs/
    ├── SETUP.md               # 🚀 the setup walkthrough, on its own
    ├── SHEET-SCHEMA.md        # 📊 exactly what every column means
    └── screenshots/           # 🖼️ drop UI screenshots here (fake data only!)
```

---

# 🧰 Deploying With clasp (Optional)

If you'd rather not copy-paste, [clasp](https://github.com/google/clasp) pushes the files from your machine:

```bash
npm install -g @google/clasp
clasp login

# copy the template and fill in your own script id
cp .clasp.json.example .clasp.json
```

Turn on the Apps Script API once at [script.google.com/home/usersettings](https://script.google.com/home/usersettings). Find your script id in the Apps Script editor under **Project Settings → Script ID**, paste it into `.clasp.json`, then:

```bash
clasp push
```

`clasp push` replaces the project's files, including `appsscript.json`. Set your own `timeZone` there first, and change `access` from `MYSELF` if other people use the app.

`.clasp.json` is in `.gitignore` on purpose — it contains an id specific to your project, and it should not be committed.

---

# 🔐 Privacy & Security

- 🔑 **There are no API keys in this project.** The script is bound to its own spreadsheet and Google handles authorization. If you ever find yourself pasting a key or a spreadsheet ID into the code, something has gone wrong.
- 🏠 **Your data never leaves your Google account.** No third-party server is involved. This repo contains code only — no tenant names, no amounts, no spreadsheet ids.
- 🔗 **The Excel download link is built at runtime** from the spreadsheet's own id (`getExcelDownloadUrl`), so no id is ever stored in the source. Only people who can open the sheet can use the link.
- 👀 **Choose "Who has access" carefully** when deploying. "Anyone" means anyone with the URL can mark payments. When in doubt, pick "Only myself".
- 🤫 **Don't commit your deployment URL** to a public repo. It isn't a password, but it's a direct door to your ledger.

---

# 🌟 Why This Repository?

✅ Genuinely one tap per payment — no typing

✅ Dues carry forward automatically, so nothing gets forgotten

✅ Real timestamps on every entry

✅ Automatic final settlement when a tenant leaves

✅ Runs free forever on Google's infrastructure

✅ No server, no database, no deployment pipeline

✅ Your data stays in your own Google account

✅ Everything configurable from one small settings file

✅ Open source and free to use

---

# ⚠️ Known Limitations

Worth knowing before you rely on it:

- 🆕 **Rooms added mid-month don't appear until the next month.** A month tab is filled in once, when it's first created. Add the new unit to `Rooms` and also add a row to the current month tab by hand (Room, RentDue and PrevBalance are enough) if you need it immediately.
- 💱 **Rent changes apply from the next month.** The month tab snapshots the rent at creation time, which is usually what you want — but it means editing `Rent` in `Rooms` won't retroactively change the current month.
- 1️⃣ **One payment slot per type per month.** Rent and dues each record a single amount and timestamp. For rent paid in instalments, tap Undo and mark it again with the new total. If you edit the sheet directly instead, update `NewBalance` too.
- 👤 **No login per user.** Access is controlled entirely by the deployment setting. Anyone who can open the app can mark any unit.
- 📉 **No partial-dues tracking within a month.** Dues are treated as one lump carried forward, not as an itemised history per month.

Pull requests welcome on any of these.

---

# 🤝 Contributions

Contributions are always welcome!

If you'd like to improve the code, fix a bug, or make the setup clearer, feel free to fork the repository and submit a pull request. See [CONTRIBUTING.md](CONTRIBUTING.md) for the details.

🚫 One rule above all: **never put real tenant data, spreadsheet ids, or deployment URLs in an issue, a commit, or a screenshot.** Redact first.

If you find this repository helpful, don't forget to ⭐ **star the repository** to support the project!

---

# 📄 License

[MIT](LICENSE) — free to use, modify, and share.

---

<div align="center">

### 🏠 Happy Collecting!

**Tap • Record • Carry Forward • Export 📥**

</div>
