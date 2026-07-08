# spotifypay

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
