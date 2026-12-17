# API and data boundaries

GET /health returns {"ok":true}. GET /client-config returns only public auth URL and publishable key for client setup. All following routes begin with /api/v1 and require Authorization: Bearer <Supabase access token>. The server retrieves the authenticated user from Supabase. Clients cannot select another owner.

| Method | Path | Request and result |
|---|---|---|
| GET | /workspace | Returns {rev,data}. New users get {rev:0,data:null}. |
| PUT | /workspace | JSON {rev,data}. Use blank() from packages/shared for the initial data. Returns the incremented revision. |
| POST | /statement | multipart file field named file. Returns hash, preview PNG data URI, rows and skipped count. |
| POST | /voice | multipart file field named file with audio/mp4. Returns transcript and supported numeric draft fields in rupees. |
| POST | /chat | JSON {"period":"2026-12","thread":"example","question":"Can I afford ₹4000?"}. Returns reply, mode and optional suggested action. |

The client submits confirmed changes as one complete validated snapshot. Profile, step, rows, budgets, goals, imported hashes, history and preferences are saved with one conditional write. Chat computes an answer and the client persists both messages with the next workspace write. No partial document imports or server-side draft files. Numbers in stored fields are integer paise. Calendar dates use YYYY-MM-DD. Chat uses the selected month. Existing sessions refresh automatically.

Typical errors include 400 invalid input, 401 invalid session, 409 stale revision, 413 oversized upload, 422 unsupported PDF, 429 rate limit and 503 unavailable voice. If AI fails, chat labels its deterministic fallback. No generative financial action writes directly to the database. Wait for review and confirmation.

Deployment rollback: retain the previous application image and backup the database before upgrading. Restore the earlier image without reverting user data unless a migration requires a tested restore. No destructive migrations are part of this version.
