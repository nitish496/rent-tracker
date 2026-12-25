# Contributing

Thanks for taking a look. This is a small project with a deliberately small scope, so
the bar for changes is "does this help a non-technical person track rent more easily".

## Reporting a bug

Open an issue with:

- what you did,
- what you expected,
- what happened instead,
- anything from **Executions** in the Apps Script editor, if there's an error there.

Please don't paste real tenant names, amounts, spreadsheet ids, or deployment URLs into
an issue. Redact them first.

## Suggesting a feature

Open an issue and describe the situation you're in, not just the feature. "My tenants
often pay in two instalments" is more useful than "add multi-payment support", because
it leaves room for a simpler solution.

The [Known limitations](README.md#known-limitations) section of the README is a good
list of things worth fixing.

## Sending a pull request

1. Fork and branch.
2. Keep changes focused — one idea per PR.
3. Run `node --test` (Node 20 or newer, nothing to install). It runs the server code against
   a small fake spreadsheet. Then try the change on a **throwaway** spreadsheet with fake
   data. Never on real records.
4. Match the existing style: two-space indent, `camelCase`, and a trailing `_` on
   functions that are private to the server (`getRoomsSheet_`).
5. If you change the sheet columns, update [`docs/SHEET-SCHEMA.md`](docs/SHEET-SCHEMA.md).
6. If you add a setting, put it in `CONFIG` in `Config.gs` rather than hardcoding it.

## Things that will be declined

- Anything that sends data to a third-party server. The whole point is that the data
  stays in the owner's Google account.
- API keys, tokens, or credentials in the source. There is no reason this project needs
  any.
- Real data of any kind in commits, issues, or screenshots.
