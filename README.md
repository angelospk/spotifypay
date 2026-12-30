# spotifypay

<a href="https://deepwiki.com/angelospk/spotifypay"><img src="https://deepwiki.com/badge.svg" alt="Ask DeepWiki"></a>

Small single-page app for tracking who has paid their share of a shared
Spotify Family plan. It shows a payment history chart per member, calculates
how much each member owes (per semester, with price changes over time), and
lets members sign up for email reminders via a Google Apps Script endpoint.
Payment data is fetched from a static JSON cache on GitHub.

## Stack

- React 18 + TypeScript
- Vite (with `@vitejs/plugin-react-swc`)
- shadcn/ui components (Radix UI + Tailwind utility classes)
- Recharts for the payment chart, sonner for toasts

Note: source imports use versioned specifiers (e.g. `sonner@2.0.3`) that are
resolved to plain package names through aliases in `vite.config.ts`.

## Development

```bash
bun install    # install dependencies (bun.lock)
bun run dev    # start the Vite dev server
bun run build  # production build (dist/)
```

## Google Apps Script backend

`google-apps-script/Code.gs` is the script bound to the payments spreadsheet.
It publishes the sheet to a JSON cache on GitHub, stores reminder sign-ups and
sends the semester reminder emails.

Nothing secret lives in the file. Before it runs, add two **Script Properties**
(Project Settings → Script Properties):

| Property | Value |
| --- | --- |
| `SPREADSHEET_ID` | id of the payments spreadsheet |
| `GITHUB_TOKEN` | PAT with write access to the data repo |

Editing the code is not enough to update the public `/exec` URL — the web app
is pinned to a version, so redeploy with Deploy → Manage deployments → Edit →
Version: New version.

### Testing reminders

- `previewEmails()` — logs every recipient and the full body, sends nothing
- `testOwedAmounts()` — logs what each member owes, sends nothing
- `sendReminderToOnePerson(name)` — one real email, does not consume the
  semester's scheduled run
- `forceSendEmailsNow()` — sends to everyone who owes and marks the semester

### Semesters

A period is always `{year, month}` (2 = March, 8 = September) compared through
`year * 12 + month`. The sheet stores midnight Athens time, so 1 Sep 2023 is
serialised as `2023-08-31T21:00Z` — comparing those instants as `Date` or as
strings, or reading them in the ambient timezone, silently shifts every label
and price by one semester. Both the script and `useSpotifyData.ts` resolve them
in `Europe/Athens` explicitly.
