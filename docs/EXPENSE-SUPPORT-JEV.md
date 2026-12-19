# Expense support and Jev

## Development recommendation

The development implementation stores each original PNG/JPEG in a `gasto_soportes` BLOB row inside the tenant's existing SQLite database. The row contains the expense association, image metadata, SHA-256 digest, uploader role, typed draft JSON, lifecycle status, and confirmation audit fields. A tenant has its own database, so the existing route ownership checks also isolate the bytes.

This is the smallest reversible path for development: SQLite transactions can atomically insert the support and mark `gastos.con_soporte`, backups contain the original, and there is no additional service or credential to operate. The trade-off is that database files grow quickly and large downloads compete with normal SQLite I/O.

A filesystem or object store with SQLite metadata is a better production direction for larger files and CDN/object-store lifecycle management. It adds path/key cleanup, backup coordination, access-token handling, and a second consistency boundary. An external document service can add OCR and retention controls, but it increases cost, network failure modes, data-processing obligations, and vendor coupling. Those alternatives are intentionally not part of this development change.

The application limit is 8 MiB per image, below TypeSafe's documented 16 MiB/image limit. The HTTP JSON body is bounded at 12 MiB because the development upload envelope uses base64. Bytes are checked server-side, not trusted from browser metadata. Only PNG and JPEG signatures are accepted, with decoded dimensions and total pixels bounded.

## Lifecycle and security contract

- `UPLOADED`: immutable original is stored; the expense remains `PENDIENTE`.
- `EXTRACTION_UNAVAILABLE`: the provider capability gate recorded that extraction was unavailable. This does not alter expense fields.
- `DRAFT_READY`: a typed draft exists, but it is not trusted data and does not alter expense fields.
- `CONFIRMED`: the user/accountant explicitly confirmed the reviewed draft. The reviewed values and support audit state are written in one SQLite transaction, only while the expense is still pending; the expense remains pending until the accountant separately approves it.

Approval is blocked while an attached support has a non-confirmed status. Extraction success, if enabled in a later change, will never approve an expense. Original bytes are immutable and downloads pass through the same tenant/account ownership checks. Credentials stay server-side; no `TYPESAFE_API_KEY` is sent to the browser.

Client endpoints:

- `POST /api/ledger/expenses/support/upload`
- `POST /api/ledger/expenses/support/extract`
- `POST /api/ledger/expenses/support/confirm`
- `POST /api/ledger/expenses/support/download`

Accountant endpoints use the same suffix under `ledger/accountant/expenses/support/*` and require `tenant_id`; ownership is checked with `accountOwnsTenant`. Upload JSON has `expense_id`, optional `filename`/`mime_type`, and `content_base64`. Extract and download use `support_id`; confirm uses `support_id` plus the validated reviewed `draft` fields.

## TypeSafe capability gate

The current repository uses `@typesafe-ai/sdk` 0.6.0, whose declarations do not export the documented experimental `image()` helper. The current JavaScript documentation describes PNG/JPEG `image()` assets with `TypeSafe-Danger-Zone-Images: true`, but System One Choice still requires finite candidates and does not provide arbitrary receipt OCR. No approved OCR or candidate source exists for date, amount, or concept extraction.

`expenseImageExtraction.ts` therefore exposes a server-only capability gate and returns the typed error `provider_image_extraction_unavailable`. It does not classify an image as OCR, invent a draft, or claim that Jev extracted receipt fields. A later change may upgrade the SDK and add an approved typed extraction source after review.

## Ledger-web review flow

`ExpenseSupportReview` is mounted on pending expenses in the client expense list, accountant review page, accountant pending panel, and the existing accountant expense-capture form when the accountant marks that new expense as having support. The browser rejects non-PNG/JPEG files and files over 8 MiB before upload. After upload it keeps a local preview of the original, calls extraction, shows the typed fields and confidence as an editable draft, and requires an explicit confirmation click. The confirm action sends the edited typed values to the server as one validated operation. The server writes the reviewed values and marks the support `CONFIRMED` atomically, so a failed request cannot leave confirmed metadata beside stale expense fields. After a refresh, list responses include the latest support metadata and the UI reloads the preserved original image from the tenant-scoped download route. Accountant approval remains a separate action and is disabled in the UI until support is confirmed; the backend guard remains authoritative.

The manual UI flow is:

1. Log in as a client, create a pending expense, select **Upload and extract**, and choose a PNG/JPEG. Confirm the original preview remains visible while extraction runs.
2. Verify the upload response and tenant SQLite row as described below. Log in as the accountant for the same tenant and repeat from the accountant review/pending workspace.
3. When extraction is available, edit the typed draft, confirm it explicitly, and verify the expense is still `PENDIENTE`. Before confirmation, attempt approval and verify the server rejects the unconfirmed support. After confirmation, approval remains an explicit accountant action.
4. With the current capability gate, extraction returns `provider_image_extraction_unavailable`; the UI keeps the original preview, reports provider unavailability, and does not show a draft or alter expense fields.

## Development/manual verification

Run the backend with a backend-only `TYPESAFE_API_KEY` in the server environment if testing a future enabled provider. Do not put it in `VITE_*` variables or browser code. For the current capability-gated implementation:

1. Start the backend from this worktree with the normal development configuration and log in as a client and as the accountant.
2. Create a client expense and keep it `PENDIENTE`.
3. POST a valid PNG/JPEG as `content_base64` to the client upload endpoint. Check the success envelope, then inspect the tenant database: `gasto_soportes.original_bytes` must equal the uploaded bytes, `mime_type` and `sha256` must match, and status must be `UPLOADED`.
4. Download the support as the same client and verify the returned base64 is byte-for-byte identical. Repeat as the accountant for an owned tenant. Try an unowned tenant and another client's token; both must be denied.
5. Call the matching extract endpoint. It must return HTTP 503 with `provider_image_extraction_unavailable`, mark the support `EXTRACTION_UNAVAILABLE`, and leave the expense pending with all fields unchanged. This is the expected manual result until the SDK/OCR capability is approved.
6. Confirm that an unconfirmed support cannot be approved. Only a later `DRAFT_READY` support and an explicit confirm operation can move it to `CONFIRMED`; accountant approval remains a separate operation.

The live Jev image extraction check is **blocked**, not passed, for the capability reason above. The automated gate and storage/lifecycle/security checks are the evidence available in this development step.
