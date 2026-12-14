# Browser reliability checks

## Live SubQ run on an earlier build

On December 14, 2026 (UTC), a Chrome session started with 23,264 synthetic files totaling 284.28 MB. The reviewer excluded 89 flagged files before sending. The 23,175 remaining selections included a blank file. No personal collection was used.

The browser recorded 78 POST requests to SubQ and 78 HTTP 200 responses. Business Discovery completed 38 batches in two passes, followed by planning and review. The app reported 78 of 78 steps complete in 1 h 4 min 42 s. The report included one finding. **Batch 2 contributed no verified evidence.** Eleven batches first yielded evidence on the second pass. Batch 28 yielded evidence only on the first pass.

These are observations from one instrumented session with a request cap. HTTP success measures transport. It cannot establish quotation accuracy, complete coverage or consistent runtime. The current build has a different worker bundle. Its repeatable checks below use simulated responses.

## Offline regression checks

Local run on December 14, 2026 with Bun 1.4.5 and headless Chromium 159. The provider was replaced by an offline fixture. No paid requests were made.

Run `bun test public-live.test.mjs public-pool.test.mjs public-workspace.test.mjs` (38 passed) and `bun reliability-stress.mjs` with Playwright and Chromium installed. Set `CHROMIUM` to an existing executable if needed. The `--small` flag skips only the 280 MB run.

- **Hosted extraction** processed 23,000 synthetic Blobs totaling 280,000,000 bytes through the browser batcher and bundled worker. All 38 batches had distinct sends. All files matched in order and content. The first returned passage in each batch matched its original.
- **Failure handling** rejected a truncated response (422) and a simulated transport timeout (504) without resending. One 429 for a busy model produced one retry and a successful result. Credential fixtures were blocked before transmission.
- **Recovery** reloaded the page during a delayed extraction with retention enabled. The key cleared, the response was recovered, and reusing its recovery ID produced no second send. The retained cache contained neither the key nor the raw ID. Discard returned a missing state.
- **Reporting** downloaded the business example as interactive HTML and reopened it through the file input after reload. The saved file excluded the test key.
- **Quick analysis** paused after request 1, continued the unsent queue, skipped an invalid quotation and a truncated response, and preserved requests 1 and 4. Explicit retries of 3 then 2 yielded four findings. The log distinguished the two failures and omitted the key and filenames. Mock notifications indicated pause, attention and completion. The unload event was cancelled while work remained and allowed after completion. A simulated page hide cleared the key. A stream without an async iterator completed through the reader fallback.

The 38-batch run exercises extraction only. It bypasses the file picker and final synthesis. Recovery used one retained extraction and a page reload, with no browser shutdown or storage eviction. Quick continuation needs the original tab. OS notification delivery, Safari, live provider behavior, real quotas, billing and hosted network performance remain unverified.
