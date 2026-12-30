# spotifypay

<a href="https://deepwiki.com/angelospk/spotifypay"><img src="https://deepwiki.com/badge.svg" alt="Ask DeepWiki"></a>

Small single-page app for tracking who has paid their share of a shared Spotify Family plan. It shows a payment history chart per member, calculates how much each member owes per semester (handling price changes over time), and lets members sign up for email reminders via a Google Apps Script endpoint. Payment data is fetched from a static JSON cache on GitHub.

Live: [spotifypay.vercel.app](https://spotifypay.vercel.app)

## Stack

- React 18 + TypeScript
- Vite (with `@vitejs/plugin-react-swc`)
- Radix UI + Tailwind utility classes
- Recharts for the payment chart, sonner for toasts

Note: source imports use versioned specifiers (e.g. `sonner@2.0.3`) resolved to plain package names through aliases in `vite.config.ts`.

## Development

```bash
bun install    # install dependencies
bun run dev    # start Vite dev server
bun test       # run unit tests (tests/owed.test.ts)
bun run build  # production build (dist/)
```

## Google Apps Script Backend

`google-apps-script/Code.gs` is bound to the payments spreadsheet. It publishes the sheet to a JSON cache on GitHub, stores reminder sign-ups, and sends semester reminder emails.

No secrets live in the file. Before running it, set two **Script Properties** (Project Settings -> Script Properties):

| Property | Value |
| :--- | :--- |
| `SPREADSHEET_ID` | ID of the payments spreadsheet |
| `GITHUB_TOKEN` | PAT with write access to the data repo |

Editing the script alone does not update the public `/exec` URL; redeploy via Deploy -> Manage deployments -> Edit -> Version: New version.

### Testing Reminders

- `previewEmails()`: logs every recipient and the full body without sending.
- `testOwedAmounts()`: logs what each member owes without sending.
- `sendReminderToOnePerson(name)`: sends one real email without consuming the semester's scheduled run.
- `forceSendEmailsNow()`: sends to everyone who owes and marks the semester as delivered.

### Semesters

A period is represented as `{year, month}` (2 = March, 8 = September) and compared via `year * 12 + month`. Because the sheet stores midnight Athens time, `1 Sep 2023` serializes as `2023-08-31T21:00Z`. Comparing raw instants or ambient timezones shifts labels and prices by one semester, so both `Code.gs` and `useSpotifyData.ts` explicitly resolve dates in `Europe/Athens`.
