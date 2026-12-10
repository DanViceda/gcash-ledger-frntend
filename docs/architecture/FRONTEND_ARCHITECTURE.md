# Frontend architecture

## Entry, routing, and providers

`src/main.jsx` mounts React in `#root`, imports global styles, and applies the saved dark theme. `App.jsx` composes `ToastProvider`, `BrowserRouter`, and `AuthProvider`, then declares routes. Protected pages wrap the shared `AppLayout`; unauthenticated users are redirected to `/login` after session restoration.

## Page inventory

| Page / route | File | Purpose and observed interactions/API |
|---|---|---|
| Login `/login` | `src/pages/Login.jsx` | Admin login form; calls `login()` in `services/api.js`; restores intended path after success. Local uncommitted styling edits existed at inspection. |
| Overview `/` | `src/pages/Dashboard.jsx` | Summary cards/charts/recent activity; loads `/reports/today` and first page of `/transactions`. |
| Transactions `/transactions` | `src/pages/Transactions.jsx` | Search/filter/paged transaction history and detail/void flow; uses `/transactions`, detail component. |
| New transaction `/transactions/new` | `src/pages/TransactionForm.jsx` | Cash In/Cash Out/Load selector, optional customer search, amount/fee mode/reference/notes, preview, confirmation; calls `/transactions/fee-preview`, `/customers`, `POST /transactions`. |
| Customers `/customers` | `src/pages/Customers.jsx` | Search and paged list; register customer; opens details/edit/history. Calls `/customers`; detail component calls customer update and history endpoints. |
| Balances `/balances` | `src/pages/Balances.jsx` | Shows expected balances and histories; records funding, transfer/reversal, reconciliation with idempotency keys. Calls `/balances` and subroutes. |
| Reports `/reports` | `src/pages/Reports.jsx` | Daily and date-range earnings reports with grouping; calls `/reports/today` and `/reports/earnings`. |
| Settings `/settings` | `src/pages/Settings.jsx` | Change password, appearance theme, sign-out. Password operation calls `/auth/change-password`. |

Unknown paths redirect to `/`.

## Shared components and state

- `layouts/AppLayout.jsx`: responsive sidebar, mobile navigation overlay, active links, top date/time shown in Asia/Manila, administrator identity and sign-out.
- `components/ProtectedRoute.jsx`: session-loading state and auth gate.
- `context/AuthContext.jsx`: obtains CSRF then `/auth/me` on mount, exposes sign-in/out and user state; 401 event clears state.
- `context/ToastContext.jsx`: accessible success/error/status toast lifecycle.
- `components/ui/`: balance fields, detail grid, empty state, metric card, modal, page heading, pagination, skeleton.
- `components/customers/CustomerDetails.jsx`: customer profile editing and paginated transaction history.
- `components/transactions/TransactionDetails.jsx`, `TransactionTable.jsx`: transaction detail/list presentation and void workflow.

## API client and production routing

`services/api.js` creates Axios with relative base `/`, 15-second timeout, credentials enabled, and JSON accept header. Before mutating requests it ensures a CSRF token and attaches `X-XSRF-TOKEN`; login explicitly refreshes token before/after authentication. It centralizes error messages and idempotency-key generation. `frontend/vercel.json` rewrites API route prefixes to Render; `vite.config.js` provides a local Vite proxy to localhost:8081 (overridable with `VITE_API_TARGET`).

## Forms, feedback, and styling

Forms use React state and inline validation; the server remains authoritative. Fee preview comes from backend, and financial writes require a confirmation step or explicit reason. Loading states, empty states, abortable search requests and error alerts appear in page/component code. Modal and toast components provide confirmation and notifications.

Styles are split among `src/App.css`, `src/styles/global.css`, and page-specific CSS. At inspection, `src/index.css` was deleted in the working tree, `main.jsx` and `Login.jsx` were modified, and `Login.css` plus `styles/global.css` were untracked. These edits were not changed. `App.css` and assets exist; the starter `react.svg`/`vite.svg` appear not referenced by source searches, but that is a cleanup candidate rather than a deletion recommendation.

The layout has persistent desktop sidebar navigation, a header/topbar, page content area, and a collapsible mobile sidebar/scrim. Page-specific forms use panels, tables, details and dialogs; no UI was redesigned during inspection.

## Tests and uncertainty

`src/services/api.test.js`, `tests/customerPhone.test.js`, and `tests/money.test.js` are present. Static inspection identifies tests, not their latest pass state. `recharts` is a declared dependency and dashboard uses chart components; no attempt was made here to build or run tests because the task is documentation-only.
