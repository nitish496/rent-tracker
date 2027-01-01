# Sheet schema

The app uses exactly two kinds of tab. Nothing else in the workbook is touched.

---

## The `Rooms` tab — your master list

One row per rentable unit. You maintain this by hand (or from the app's Details modal).

| Column | Header | Type | What it means |
|--------|--------|------|---------------|
| A | `Room` | text | Unique label for the unit — `A-101`, `Flat-3`, `Shop-2`. This is the key everything else joins on, so don't rename a unit once it has history. |
| B | `Rent` | number | Fixed monthly rent. Digits only — no currency symbol, no commas. |
| C | `Advance` | number | Security deposit currently held. Used to compute the exit settlement. |
| D | `DOJ` | date | Date of joining, `YYYY-MM-DD`. No rent is charged for months before it. Editable from the app. |
| E | `DOE` | date | Date of exit. Blank while the tenant is still there. No rent is charged for months after it. Editable from the app. |
| F | `Notes` | text | Free text. The app never reads or writes this column. |

The tab name comes from `CONFIG.ROOMS_SHEET_NAME` in `Config.gs`.

---

## The month tabs — one per month

Named `Mon YYYY`, e.g. `Sep 2026`. Created automatically the first time the app is
opened during that month, and seeded from `Rooms` plus the previous month's closing
balances. If the app wasn't opened for a month or more, the missing tabs are created
too, so their rent carries forward as unpaid.

| Column | Header | Type | What it means |
|--------|--------|------|---------------|
| A | `Room` | text | Matches column A of `Rooms`. |
| B | `RentDue` | number | Rent for this month, snapshotted from `Rooms` when the tab was created. |
| C | `PrevBalance` | number | What was still outstanding at the end of last month. Negative if the tenant overpaid: the app shows it as a credit. |
| D | `RentPaid` | number | Amount received against this month's rent. `0` means unpaid. |
| E | `DuesPaid` | number | Amount received against the old balance. `0` means unpaid. |
| F | `RentPaidAt` | datetime | When rent was marked paid. Blank if unpaid. |
| G | `DuesPaidAt` | datetime | When dues were marked paid. Blank if unpaid. |
| H | `NewBalance` | number | Closing balance. Becomes next month's `PrevBalance`. If blank, the app works it out with the rule below. |

### The balance rule

```
NewBalance = (RentDue − RentPaid) + (PrevBalance − DuesPaid)
```

Recalculated on every mark and every undo. It's the only place money can be
"forgotten", and it never forgets by default — a shortfall stays on the books until
someone pays it or edits the sheet directly.

---

## Editing the sheet directly

Nothing stops you. The app reads whatever is in the cells. Three things to watch:

1. **Don't rename a unit** in `Rooms` if it already appears in month tabs — the join is
   by that exact string, so the history will orphan.
2. **If you edit `NewBalance` by hand**, remember it feeds next month's `PrevBalance`.
   That's the intended escape hatch for writing off a debt.
3. **If you edit `RentPaid` or `DuesPaid` by hand**, update `NewBalance` as well (or clear
   it). The app only recalculates it when you mark or undo a payment.
