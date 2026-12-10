# Legacy and cleanup inventory

## Current implementation

The active implementation is `backend/` (Express, Node.js, `pg`) and `frontend/` (React/Vite). Supabase schema is represented by `backend/migrations/001_initial_schema.sql` and `002_balance_fundings.sql`. Those SQL migrations are current application migrations, not old Flyway artifacts.

## Legacy Spring Boot inventory

At inspection, recursive source inventory and `git ls-files` did not show active/tracked `pom.xml`, Maven wrapper, Java source, Spring `application.properties`, Flyway migration directory, or Java tests. The current repository appears already cleaned of the retired implementation. The current checkout history inspected (`git log -3`) showed the initial React/Express commit and subsequent Vercel rewrite commits; it does not establish whether an external backup exists.

The earlier Spring Boot stack was replaced by Express route modules, `pg` database access, Node tests, environment validation, and the two checked-in PostgreSQL SQL migrations. Do not treat SQL migrations as obsolete merely because the old backend also used Flyway.

## Other candidates / uncertain items

| Item | Classification | Finding / safe next step |
|---|---|---|
| Root `.idea/` | Local IDE state | Not app runtime. Keep ignored; do not include in deployment/source handover. |
| `frontend/src/assets/react.svg`, `vite.svg` | Potentially unused starter assets | Not found by source reference search; confirm at a later cleanup before removing. |
| `frontend/src/assets/hero.png` | Uncertain asset | Present; source search found `.hero` CSS class but did not establish a direct asset import. Keep pending visual/reference check. |
| `frontend/src/pages/Login.css` | Untracked local change | Do not discard; determine import/use and intended commit with owner. |
| `frontend/src/styles/global.css` | Untracked local change | Imported by current `main.jsx`; needed by this working-tree variant. Preserve. |
| `frontend/src/index.css` | Local deletion | `main.jsx` now imports `styles/global.css`; confirm intended styling migration before committing. No action taken. |
| `backend/src/scripts/reset-admin-password.js` | Current admin utility, operationally sensitive | Not legacy; use only after reviewing script and target environment safeguards. |
| `proof_image_path` schema column / `private-proofs` ignore pattern | Uncertain data feature | Schema has path field; inspected scope did not verify upload integration or storage lifecycle. |

## Preserve

Preserve backend/frontend package manifests and lockfiles, `backend/migrations/`, all current source/tests, `.env.example` templates, Vercel rewrite config, and ignore rules. Do not delete or modify any local/PostgreSQL/Supabase data based on this inventory. A live database cleanup requires separate explicit instructions and target confirmation.

## No cleanup performed

No source files were edited, deleted, renamed, moved, or refactored. No dependencies were changed. No database or migration command was run.
