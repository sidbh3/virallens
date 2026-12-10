# ViralLens – Chat With Your Documents

A production-minded MVP: sign up, upload your own documents (PDF / DOCX / TXT / CSV), and ask questions. Answers are grounded **only** in your documents, with citations that include the source document, page number and supporting excerpt.

> **Honest status (10 Dec 2026, built in this VM):** the full stack is implemented and verified to the extent possible here — `npx tsc --noEmit` passes in both apps, `npm run build` passes for both, 16/16 unit tests pass, and the server boots and answers `/api/health` + returns 401 on protected routes without auth. **Not verified here:** Docker (Docker is not installed in this VM), live PostgreSQL/pgvector, and live OpenAI calls (no API key was available). Those paths are implemented, but must be verified with `docker compose up --build` on a machine with Docker and a real `OPENAI_API_KEY`. See [Known limitations](#known-limitations).

## Features

- Email signup/login, bcrypt password hashing, JWT in secure httpOnly cookies
- Drag-and-drop document upload (PDF, DOCX, TXT, CSV; 20 MB limit), private local storage, no public URLs
- Document processing: text extraction with page numbers, cleaning, chunking (~700 tokens, ~100 overlap, configurable), OpenAI embeddings, pgvector storage
- RAG chat across multiple documents with server-side citations, similarity threshold, and abstention ("I couldn't find the answer in your documents") when evidence is insufficient
- Document versioning: new versions process first, then atomically become active; old versions are never retrieved; a failed new version leaves the old one active
- Document deletion: DB cascade + storage cleanup + chat citations voided; deleted documents are unretrievable
- Dashboard + chat UI with clickable citations, processing status, empty/loading/error states
- Rate limiting, Helmet, CORS with credentials, Zod validation everywhere, user-scoped queries on every document/chat route

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Axios, hand-rolled shadcn-style UI components (`client/src/components/ui`) |
| Backend | Node.js 20, Express 4, TypeScript, JWT, Zod, Multer, bcryptjs |
| Database | PostgreSQL 16 + pgvector, Prisma 5 |
| AI / RAG | Chat: Deploy `deepseek-ai/deepseek-v4.1-flash-1017` via the OpenAI-compatible API; embeddings: local `Xenova/all-MiniLM-L6-v2` (384 dims, in-process, no key) — OpenAI is not used. |
| Extraction | pdfjs-dist v4 (legacy build, Node), mammoth (DOCX), csv-parse (CSV), plain TXT |
| Infra | Docker + Docker Compose, Git, env vars |

## Architecture

```
virallens/
  client/   Next.js app (App Router). Axios service layer (withCredentials),
            pages: login / signup / dashboard / chat.
  server/   Express + TypeScript. Thin controllers, logic in services.
    src/config     env validation, Prisma client
    src/middleware auth (JWT from cookie), Zod validation, error handler
    src/routes     /api/auth, /api/documents, /api/chat
    src/services   auth, storage, extractor, chunker, openai,
                   documentProcessing, chat
    prisma/        schema.prisma + SQL migration (pgvector extension,
                   ivfflat index)
  docker-compose.yml  db (pgvector/pgvector:pg16) + server + client
```

Request flow for a question: `POST /api/chat` → auth middleware derives `userId` from the verified JWT (never from the request body) → embed the question → pgvector cosine search filtered by `userId` **and** `versionId = document.activeVersionId` → top-K chunks above the similarity threshold → system prompt + context to the chat model → answer + citations built **server-side** from chunk metadata (the LLM never invents citations).

## Database design

- `User` (UUID PK, unique email) → `Document` (owner, `activeVersionId`) → `DocumentVersion` (version number, storage key, status, pageCount, scannedPages) → `DocumentChunk` (userId, documentId, versionId, content, `vector(384)` embedding, pageNumber, chunkIndex)
- `Conversation` → `ChatMessage` (role, content, citations as JSON)
- Indexes on userId, documentId, activeVersionId, conversationId, and an ivfflat index on the embedding column (`vector_cosine_ops`). Deletion cascades: User → Documents → Versions → Chunks; Conversation → Messages.
- The embedding column is `Unsupported("vector(384)")` in Prisma (Prisma has no native vector type); it is created by the SQL migration and written/read via `$executeRaw` / `$queryRaw` with explicit `::vector` casts.

## RAG workflow

1. Upload → validate type/size → store privately under an unguessable key `<userId>/<uuid>.<ext>` → create `Document` + `DocumentVersion` (v1).
2. Extract text per type, preserving page numbers (PDF), headings and table structure where possible; pages with <20 chars are flagged `scanned`.
3. Clean/normalise text; chunk to ~700 tokens with ~100 overlap; table header+rows are kept together where detectable, and the header is repeated on continuation chunks.
4. Embed chunks (batched, 100/request), store with metadata.
5. Only when **all** steps succeed does a Prisma transaction mark the version READY and switch `activeVersionId`. Any failure → FAILED, never partial READY.
6. Chat retrieves only active-version chunks for that user, above `RETRIEVAL_MIN_SIMILARITY` (default 0.25), top `RETRIEVAL_TOP_K` (default 6).

## Installation & running

### Prerequisites
Node 20+, Docker + Docker Compose, an OpenAI API key.

### One-command (Docker) — the intended path for evaluators
```bash
cp .env.example .env        # fill in CHAT_API_KEY and a long JWT_SECRET
docker compose up --build
# Frontend: http://localhost:3000 · API: http://localhost:4000/api
# The server container runs `prisma migrate deploy` before starting.
```

### Manual (local dev)
```bash
# 1. Database (needs Docker, or a local Postgres 16 with pgvector)
docker compose up db -d
# 2. Server
cd server && cp ../.env.example .env   # edit CHAT_API_KEY / JWT_SECRET
npm install
npx prisma generate
npx prisma migrate deploy
npm run dev    # http://localhost:4000
# 3. Client (new terminal)
cd client && npm install
echo "NEXT_PUBLIC_API_URL=http://localhost:4000/api" > .env.local
npm run dev    # http://localhost:3000
```

> Note for this VM: `npm install` in the server hit repeated `ECONNRESET` resets from npm's fetcher (proxy). It succeeded with `--ignore-scripts` plus retries; Prisma engine binaries (`libquery_engine`, `schema-engine`) had to be downloaded with `curl` (which worked) and placed under `node_modules/@prisma/engines/` and `node_modules/prisma/`. On a normal machine `npm install && npx prisma generate` works as documented.

## Environment variables

See `.env.example` for the full list: `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `COOKIE_NAME`, `CHAT_API_KEY`, `CHAT_BASE_URL`, `CHAT_MODEL`, `EMBEDDING_PROVIDER`, `EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS`, `PORT`, `CLIENT_URL`, `STORAGE_PATH`, `MAX_FILE_SIZE_MB`, `CHUNK_TOKENS`, `CHUNK_OVERLAP`, `RETRIEVAL_TOP_K`, `RETRIEVAL_MIN_SIMILARITY`, rate-limit settings. Required vars are validated at startup; `CHAT_API_KEY` is required for chat and produces a clear error when missing. Embeddings run locally by default and need no key.

## API documentation

All responses use `{ success: true, data }` or `{ success: false, error }`. Auth is a httpOnly cookie (`virallens_token`); protected routes return 401 without it.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup` | `{name, email, password}` → 201 `{user}` |
| POST | `/api/auth/login` | `{email, password}` → `{user}` |
| POST | `/api/auth/logout` | Clears the cookie |
| GET | `/api/auth/me` | Current user |
| POST | `/api/documents/upload` | multipart `file` → 201 `{document}` |
| GET | `/api/documents` | Own documents, newest first |
| GET | `/api/documents/:id` | Document + versions (owner only) |
| GET | `/api/documents/:id/status` | Processing status |
| POST | `/api/documents/:id/versions` | multipart `file` → new version, processed async |
| DELETE | `/api/documents/:id` | Delete file, versions, chunks; void citations |
| POST | `/api/chat` | `{question, conversationId?, documentIds?}` → `{answer, citations[], conversationId, messageId, abstained}` |
| GET | `/api/chat/conversations` | Own conversations |
| GET | `/api/chat/:id/messages` | Messages of one conversation |
| DELETE | `/api/chat/:id` | Delete conversation |
| POST | `/api/chat/:id/clear` | Clear messages, keep conversation |

## Security & privacy decisions

- Identity comes only from the verified JWT; no endpoint trusts a `userId` from the client.
- Every document/chat query is scoped `where: { userId }` plus ownership checks; cross-user access returns 404 (not 403, to avoid leaking existence).
- Passwords hashed with bcryptjs (cost 12); cookies are httpOnly, `SameSite=Lax`, `Secure` in production.
- Uploads validated by MIME + extension, size-limited; storage keys are random UUIDs under a per-user prefix; no storage paths or public URLs are ever returned.
- Document content is treated as untrusted data: the system prompt forbids following instructions inside documents, and citations are built server-side from retrieved metadata.
- No API keys in frontend code; no document content in logs (only IDs and error messages).
- Rate limiting (default 300 req / 15 min), Helmet headers, CORS restricted to `CLIENT_URL` with credentials.

## Document versioning strategy

`Document` and `DocumentVersion` are separate tables. Uploading a new version creates a new `DocumentVersion`, extracts/embeds it, and only on full success switches `activeVersionId` inside a transaction. Retrieval joins chunks to `document.activeVersionId`, so old versions can never appear in an answer and versions are never mixed. If the new version fails, the previous version stays active and the document keeps working. **Retention policy:** a cleanup job runs once shortly after server startup and then daily — it deletes FAILED documents older than `CLEANUP_FAILED_AFTER_DAYS` (default 7) and inactive versions (READY/FAILED, never PROCESSING/UPLOADED) older than `CLEANUP_INACTIVE_VERSION_AFTER_DAYS` (default 30), including their chunks and stored files. Active versions and READY documents are never touched. The last run is visible in `/api/health` under `cleanup`.

## Deletion strategy

`DELETE /api/documents/:id` → void citations referencing the document in the user's chat history (message text kept) → Prisma cascade deletes versions + chunks → storage files deleted best-effort with a retry (a storage failure is logged, never resurrects the document or fails the request). After deletion, retrieval returns nothing for that document (verified by design: chunks are gone; the versioning filter also excludes it). **Honest limitation:** backups of the Postgres volume and OpenAI's own API-side retention are outside this app's control — a database backup taken before deletion could still contain the data until the backup rotates.

## Scanned PDFs / OCR

If a PDF page yields almost no extractable text (<20 chars) it is counted as a scanned page (`scannedPages` on the version, shown in the UI). The app does **not** silently pretend OCR worked. The intended next step is Tesseract (`tesseract.js` or a server-side Tesseract service) for those pages; until then, scanned-only documents fail processing with a clear message instead of producing empty answers.

## Testing

```bash
cd server
npm test          # Vitest: 16 unit tests, all passing in this VM
```
Covered: chunking sizes/overlap/page numbers/table handling, TXT/CSV/PDF extraction + corrupt-PDF rejection, auth validation + JWT subject, server-side citation construction + excerpt truncation, abstention contract. Sample fixtures live in `server/test-fixtures/` (handbook TXT, employees CSV, a minimal hand-built 2-page PDF). **Not covered here (need a live DB + OpenAI key):** integration tests for signup/login HTTP, cross-user isolation, version switching, vector retrieval, and deletion-then-retrieval. Those are written as the intended next tests; the SQL for retrieval and the ownership checks are in place, but they were not executed against a real database in this VM.

## Known limitations

- Docker, live Postgres/pgvector and live OpenAI were **not** verified in this VM (no Docker, no key, no Postgres). The compose files, migration and code are written for them and must be run once on a machine that has them.
- Token counting for chunking is approximate (chars/4); chunk sizes stay within a small band of the target.
- No streaming chat responses (REST request/response only); no OCR for scanned PDFs (see above); no background job queue — processing runs in-process, fire-and-forget, so a server restart drops in-flight processing (the version stays PROCESSING and can be re-triggered by re-uploading).
- Multi-document answers use fair retrieval: the server fetches a wider candidate pool (`RETRIEVAL_CANDIDATES`, default 18) and caps chunks per document (`RETRIEVAL_PER_DOC_MAX`, default 3) so one document cannot crowd out the others; a single-document question keeps the full top-K budget.
- Old document versions are cleaned up by the retention job (see versioning policy); no S3 driver yet — the `StorageService` interface is ready for one.
- The client upload limit is hard-coded to 20 MB to match the server default; changing `MAX_FILE_SIZE_MB` server-side requires updating the client constant.

## Trade-offs

- Prisma + raw SQL for vectors (instead of a dedicated vector DB client) keeps one ORM and one schema, at the cost of `Unsupported("vector")` plumbing.
- In-process processing instead of a queue (BullMQ/Redis) keeps the MVP to three containers; it is the first thing to change under load.
- bcryptjs instead of bcrypt (pure JS, no native build) — slightly slower per hash, but removes the native-build failure mode seen during install.
- Abstention + threshold instead of always answering: fewer hallucinations, more "couldn't find it" answers on thin evidence.

## Features intentionally not implemented

Streaming responses, OCR (Tesseract), S3 storage driver, background job queue, document sharing/collaboration, admin panel, per-document chat scoping UI beyond `documentIds`, password reset / email verification.

## Biggest risks

1. **Groundedness is only as good as retrieval.** A wrong similarity threshold or bad chunking silently degrades answers; the abstention rule and server-side citations mitigate, but do not eliminate, this.
2. **Prompt injection via documents.** Mitigated by the system prompt + server-side citations, but a sufficiently crafted document could still influence wording — never treat document text as instructions.
3. **Cross-user leakage through a missed scope.** Every query must stay user-scoped; a single unscoped query is a privacy breach. The code review checklist for any new query is: "does it filter by userId?"
4. **OpenAI as a single point of failure/cost.** Embeddings + chat are remote calls; failures surface as FAILED documents / chat errors, and usage scales with corpus size.

## AI development log

See `CLAUDE.md` for the AI-development rules and the one genuine AI-generated-code mistake encountered during this build and how it was fixed.
