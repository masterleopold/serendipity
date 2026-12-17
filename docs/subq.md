# SubQ integration and recovery

## If a run stops

The browser requests at most five hypotheses per planning call. Choosing 50 allows ten planning calls and up to 50 independent checks, plus any extraction work. Each planning call sees the same review material, starting at a different point. The updated server also asks it to avoid earlier suggestions. The browser keeps distinct trimmed ideas in order and stops planning if a page has no new ideas or a later page spends its whole output on reasoning. The history then shows **Planning closed at group N** and the run reviews the ideas collected so far. Fewer than 50 may qualify. Check the revised estimate before approving any request.

The planner uses reduced reasoning for groups of five, follow-up groups and large inputs (at least 500,000 characters of serialized review material), including a single-hypothesis fallback on a large input. Evidence checks retain their usual settings.

A length stop discards the incomplete response and is never resent as the same request. With **Split and resend a batch that reaches the output limit**, an extraction batch is split in half and each half is sent separately, up to three times per batch. If the first planning call stops, keep your files selected and choose **Preview 1 hypothesis locally**. A later planning group closes planning as described above. A hypothesis review that stops is listed under unverified ideas with the reason “Review stopped at the output limit”, and the remaining reviews continue. If the last review stops, the report is built from the saved steps without another model call. A new count starts a separate plan. Saved extracts may still be reused. Reasoning and the answer share a 32,768-token output allowance. A longer timeout cannot raise it. An interrupted call may still be billed.

For a temporary interruption, keep the tab open. Restore consent and choose **Run analysis** with the same files, selection and settings. The browser also remembers the interrupted folder. After a reload with saving enabled, choose the same folder again: the local check, the exclusion of flagged files and the estimate follow automatically, and nothing is sent until you confirm the estimate. Check the cached step count before sending. Browser storage is specific to the browser and origin, including the port. A request without a checkpoint may be billed again.

An unverified quotation can keep a candidate out of the verified list. Inspect pending candidates for related passages in the analysis input, or search locally and check selected excerpts against the source. A text match alone does not promote a candidate. Preparing a focused review does not send files and keeps the current file selection. On a large vault, select only the folders that hold the candidate’s cited files: one recheck of 292 notes took two calls, while the full 23,153-note selection would repeat the whole extraction. Confirm the selection and estimate before starting a new call.

For business and related discovery modes, the results header counts accepted candidates over evaluated candidates. A proposal that produced no candidate contributes no denominator. Partial results count as accepted but withhold ratings. Restored quotations count distinct repaired references per accepted candidate. The verifier can restore horizontal spacing when there is one match in the specified file. It keeps the original characters. Missing paths still require a unique verbatim occurrence across the supplied text.

## Before sending

- Use **Check model access** in advanced settings to check model visibility. Listing a model does not confirm free access or available quota.
- Set rates and timing for your account. The initial estimate assumes sequential calls and excludes retries. Reported cached input and reasoning output are subsets of usage. Browser checkpoints can skip calls entirely.
- Only select material you may share. Paths and contents go to Chat Completions. Allow for the documented retention period of up to 60 days under standard settings and check applicable exceptions. Review browser storage separately.
- Keep the tab open for notifications. No email address or remote notification service is required.

## Scheduling and recovery

Savant 1.4 handles extraction, cross-batch review, planning and challenges with stage-specific JSON schemas. The 4M context includes output. If a request is too large, choose Conservative and check the revised plan.

Up to three independent batches can run concurrently per pass. Disable concurrency to serialize them. A shared SQLite ledger coordinates updated local servers under the same account. It stores numeric usage, timing and reservation IDs. Other clients and machines can still consume organization quota.

| Budget | Organization default shown for Savant 1.4 | Local ceiling |
| ---- | ---- | ---- |
| Requests per minute | 250 | 225 |
| Input tokens per minute | 5,000,000 | 4,500,000 |
| Output tokens per minute | 500,000 | 450,000 |
| Combined tokens per minute | 5,500,000 | 4,950,000 |
| Active requests | 10 | 8 |
| Active input tokens | 5,000,000 | 4,500,000 |

The scheduler reserves estimated input and 32,768 output tokens per request. It reconciles reported usage. Account tiers can differ. HTTP 429 triggers a shared pause and up to four retries with jitter. Quota errors also wait for the next minute. Optional retry for 502, 503, 504 or 529 can incur charges. **Resend a failed call once after one minute** is on by default. It covers server errors and interrupted connections, including a browser worker HTTP 400 that carries a dropped stream. Timeouts (504), oversized requests (413), length stops, settings errors and other SubQ 4xx responses are not resent. A second failure stops the run. **Last interruption · Local diagnostics** lists each failed call with its elapsed time, status and error message. In a 23,000-note run some calls failed after about two hours with the 120-minute response deadline. The cause is unconfirmed, so read the error message before choosing a longer deadline.

## Monitor concurrent runs

Open **Usage monitor** in a separate tab. It reads local reservations every three seconds while visible. A reservation shows elapsed time and estimated input tokens. It can outlive a disconnected process until its lease expires. File names, source text and results are excluded. A minute reset clears the minute counters while outstanding requests still reserve active capacity.

The analysis tab shows its own request states when connected to a server with activity reporting. Waiting for input tokens means other requests must release their reservations. Waiting for the next minute means a minute budget is exhausted. A rate limit triggers a shared pause. Cancel stops waiting and cannot reverse a submitted request.

## Integration decisions

1. Keep the model pinned and verify quotations locally. Preserve source order when batches finish out of order. Check access and capacity before increasing throughput.
2. Evaluate Snap Decisions separately on labeled examples before adding optional ranking. Keep model changes explicit so cache identity and costs stay predictable.
3. Require a separate selection and retention review before enabling PDFs, images or hosted files. Responses, Conversations and Files introduce stored state and deletion responsibilities. Inline documents lack a separate file deletion handle.
4. Keep function calls, coding agents and third-party gateways outside the analysis path. Source text cannot authorize tool execution or paid patent searches.

## Official documentation inventory

Grouped from the [SubQ index](https://docs.subq.ai/llms.txt). Recheck release notes, model availability, pricing and account limits before a public demo.

- **Access and operations**  [index](https://docs.subq.ai/) · [models](https://docs.subq.ai/using-the-api/models/) · [rate limits](https://docs.subq.ai/using-the-api/rate-limits/) · [data retention](https://docs.subq.ai/using-the-api/data-retention/) · [release notes](https://docs.subq.ai/using-the-api/release-notes/) · [faq](https://docs.subq.ai/using-the-api/faq/) · [support](https://docs.subq.ai/using-the-api/support/)
- **Coding environments**  [coding agents](https://docs.subq.ai/cookbook/coding-agents/) · [opencode](https://docs.subq.ai/cookbook/coding-agents/opencode/) · [vs code](https://docs.subq.ai/cookbook/coding-agents/vs-code/) · [codex](https://docs.subq.ai/cookbook/coding-agents/codex/) · [hermes agent](https://docs.subq.ai/cookbook/coding-agents/hermes-agent/) · [pi](https://docs.subq.ai/cookbook/coding-agents/pi/) · [omp](https://docs.subq.ai/cookbook/coding-agents/omp/) · [ghosty](https://docs.subq.ai/cookbook/coding-agents/ghosty/) · [zcode](https://docs.subq.ai/cookbook/coding-agents/zcode/) · [deepseek harness](https://docs.subq.ai/cookbook/coding-agents/deepseek-harness/) · [conductor](https://docs.subq.ai/cookbook/coding-agents/conductor/) · [t3 code](https://docs.subq.ai/cookbook/coding-agents/t3-code/) · [iterm2](https://docs.subq.ai/cookbook/coding-agents/iterm2/)
- **Input and output**  [make a decision](https://docs.subq.ai/using-the-api/make-a-decision/) · [documents and images](https://docs.subq.ai/using-the-api/documents-and-images/) · [generate text](https://docs.subq.ai/using-the-api/generate-text/) · [file inputs](https://docs.subq.ai/using-the-api/file-inputs/) · [structured outputs](https://docs.subq.ai/using-the-api/structured-outputs/) · [function calling](https://docs.subq.ai/using-the-api/function-calling/)
- **Gateway**  [vercel ai gateway](https://docs.subq.ai/cookbook/integrations/vercel-ai-gateway/)
- **Endpoints**  [decisions api](https://docs.subq.ai/endpoints/decisions-api/) · [chat completions api](https://docs.subq.ai/endpoints/chat-completions-api/) · [responses api](https://docs.subq.ai/endpoints/responses-api/) · [conversations api](https://docs.subq.ai/endpoints/conversations-api/) · [files api](https://docs.subq.ai/endpoints/files-api/) · [models api](https://docs.subq.ai/endpoints/models-api/)

## Check a missing dependency

In Multi-hop Discovery, Savant assigns four to six different roles to independent file families. Observation, mechanism and condition are required. Each adjacent pair needs a shared phrase from both cited passages. The local check ignores letter case and checks identifier boundaries. Shared wording alone cannot establish that a rule applies or that a mechanism works. Paraphrases, translations and different names for the same entity can leave valid ideas pending.

Open an unverified idea and choose **Prepare missing link check**. Review the question, use **All selected material**, and choose **Check missing links**. This sends the question and selected text after confirmation. The check looks for direct support, contradiction and incomplete links without regenerating other hypotheses. Source paths stay local unless included in the question or text. Each returned excerpt must match the specified input record. Results leave the original ratings unchanged.

A failed check keeps completed batches in the current tab. Keep the same question, files, mode and settings to reuse them on the next attempt. Changing the discovery mode or reloading the tab clears this temporary progress. Review the remaining estimate before resending a batch whose status is uncertain.

For ordinary analysis with browser progress and active request retention enabled, a lost local response triggers up to seven status checks over about a minute plus network time. These checks contact the local server only. If the provider connection fails, the local server may have no result to recover. Check saved progress before submitting again.

The [comparison lab](replay.html#lab) separates completed requests, transport failures and exact evidence scores. The replay build regenerates each stress input and checks the recorded hashes and scores. The follow-up includes selected failure cases. Its success rate does not estimate performance on unseen tasks.
