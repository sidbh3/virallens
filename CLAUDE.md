# CLAUDE.md — AI Development Rules (ViralLens)

## Rules for AI-assisted development on this repo

1. **Verify every generated file.** Run `npx tsc --noEmit` in `server/` and `client/` and `npm run build` in `client/` after each phase. Do not move to the next phase with a red typecheck.
2. **Do not invent credentials.** Never write a real `OPENAI_API_KEY`, `JWT_SECRET` or password into code, fixtures or commits. `.env.example` holds names only.
3. **Do not fake verification.** If Docker / Postgres / OpenAI could not be run in this environment, say so in the README and in the handoff — never claim a passing check that did not run.
4. **Keep controllers thin.** Business logic lives in `src/services/`; controllers only translate HTTP ↔ service calls.
5. **User-scoping is non-negotiable.** Every new document/chat query must filter by the authenticated `userId` from the verified JWT. If a query cannot be scoped, do not write it.
6. **Citations are server-side only.** Never let the LLM generate citation objects; build them from retrieved chunk metadata in `services/chat.ts`.
7. **Small, human commits.** Commit after each verified phase with a message describing what changed and why (e.g. `feat(auth): JWT signup/login with httpOnly cookies`), not one giant dump.
8. **No mock data for core flows.** Tests may mock the OpenAI client, but the app itself must call the real pipeline.

## Genuine AI-mistake log

**One real mistake encountered during this build (not fabricated):**

- **What the AI generated:** the first draft of `server/src/services/extractor.ts` imported pdfjs-dist as `import * as pdfjsLib from "pdfjs-dist"` and called `getDocument({ data: new Uint8Array(buffer) })`.
- **How it was discovered:** the extractor unit test (`extractPdf` on `server/test-fixtures/sample.pdf`) failed — the default pdfjs-dist entry point is browser-oriented and does not work as expected in Node (worker/DOM assumptions), and the test run surfaced the failure immediately.
- **How it was fixed:** switched to the Node-compatible legacy build, `await import("pdfjs-dist/legacy/build/pdf.mjs")`, with `disableWorker: true` (the test then passed: PDF text extracted with correct page numbers). A related typing quirk remains documented in the code: in pdfjs-dist 4.2.67 the `disableWorker` option is valid at runtime but absent from the TypeScript overloads, so the call is cast to `Parameters<typeof pdfjs.getDocument>[0]` with a comment — the cast was added only after `tsc` flagged it, and the behaviour was re-verified by the passing test.

**Other real debugging fixes during the build (for the record):**
- Prisma schema validation failed because `DocumentChunk.document` had no opposite relation field on `Document`; fixed by adding `chunks DocumentChunk[]` to `Document`.
- `prisma generate` kept failing with `ECONNRESET` because npm's fetcher could not download Prisma engine binaries through the VM proxy; the fix was downloading the binaries with `curl` (which worked) and placing the decompressed engines under `node_modules/@prisma/engines/` and `node_modules/prisma/`. Documented in the README.
- Two unit-test files initially failed at import because `config/env.ts` throws when `DATABASE_URL`/`JWT_SECRET` are missing; fixed with a `vitest.setup.ts` that sets dummy test-only values.
- `bcrypt` was swapped for `bcryptjs` (pure JS) to remove the native-build failure mode; the API used (`hash`/`compare`) is identical.
