# Setup walkthrough

The short version, for people who've done this before:

1. Create a Google Sheet.
2. **Extensions → Apps Script**.
3. Create three files matching [`src/`](../src): `Config.gs`, `Code.gs`, `Index.html`
   (the HTML file must be named exactly `Index`).
4. **Project Settings** → tick "Show `appsscript.json`" → set your `timeZone`.
5. Edit `CONFIG` in `Config.gs` — currency, locale, unit label, app title.
6. Run `setupSampleData` once to create the `Rooms` tab, then replace the example rows.
7. **Deploy → New deployment → Web app**. Execute as **Me**. Pick your access level.
8. Open the web app URL, and add it to your phone's home screen.

The long version, with every click spelled out and screenshots of the tricky bits, is
in the [main README](../README.md#setup--step-by-step).

## Common problems

**"This app isn't verified"**
Expected. It's your own script in your own account; Google only verifies apps that were
submitted for review. Click **Advanced → Go to *your project name* (unsafe)** and allow.

**The page loads but shows "Nothing set up yet"**
The `Rooms` tab is missing or empty. Check the tab name matches
`CONFIG.ROOMS_SHEET_NAME` exactly — capitalisation included.

**Timestamps are hours off**
`timeZone` in `appsscript.json` isn't set to your zone. Change it and redeploy.

**Changes to the code don't show up in the app**
Apps Script serves the last *deployed* version, not the last saved one. Go to
**Deploy → Manage deployments**, click the pencil, set Version to **New version**, and
click Deploy.

**A unit I just added isn't showing**
Month tabs are seeded once, at creation. Add the row to the current month tab by hand,
or wait for next month.
