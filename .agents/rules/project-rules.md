# Project Development Rules

## 1. Monorepo Organization
- Dependencies shared across packages should be organized in npm workspaces.
- Package imports should use `@streetlight-care/shared` for shared types, schemas, and constants.

## 2. Coding Standards
- TypeScript strict mode enabled across all apps and packages.
- All backend routes must validate request payloads using Zod middleware.
- Error responses must follow the standard envelope `{ success: false, error: { code, message, details? } }`.
- Success responses must follow the standard envelope `{ success: true, data: T, message?: string }`.

## 3. Git Commit Convention
- Commit messages should be structured with conventional commits:
  - `feat: ...`
  - `fix: ...`
  - `docs: ...`
  - `test: ...`
  - `chore: ...`
