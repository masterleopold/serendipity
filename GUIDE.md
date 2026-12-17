# Serendipity user guide

**Discover what you didn’t know to search for.** Serendipity gives SubQ Savant a collection without a topic, traces each proposed connection to exact passages and lets you challenge its assumptions.

### Review a saved result

[Try the guided tour](https://serendipity.modelina.ai/demo#tour). Select **Top 610**, then **Top 611**. Reveal the IDs. Open **2,073 shortlists** and choose **Keep 02** to inspect all three groups under the same budget. **Explore search methods** carries the selected example into the challenge. In **2 Check**, for proposal 05 remove PMID 39225258 and include PMID 35697255. Choose a next step and export the review. **Compare saved runs** shows the original scores even after your correction.

Open the fictional café report in [English](https://serendipity.modelina.ai/sample.html) or [Japanese](https://serendipity.modelina.ai/sample-ja.html). In **Evidence**, switch between the citations and their files. Under **Visualizations**, select **Evidence matrix** to see which files support or challenge each hypothesis.

The tour is a saved study. It uses masked records and withheld answers. To analyze your own files, open [the workspace](https://serendipity.modelina.ai/app), select the task, inspect the input and cost before approving any live call, and check each result against the sources. The workspace can process larger collections in multiple calls. The [284 MB example](docs/reliability.md) used 78 requests on an earlier build. The 1,201-record full-input comparison used one.

In **Visualizations → Evidence matrix**, choose a cell to read its passages, then **Back to matrix** to return to the same cell. The export page previews your decisions, notes and favorites. Full HTML includes hidden findings and cited excerpts. Inspect the contents before sharing it. Open the saved file in a browser to resume.

### Try the shortlist challenge

Open [Discovery Challenge](docs/trial-links.html#challenge) and switch between **Keep 01**, **Keep 02** and **Keep 04**. Each preset starts with 96 papers. The labelled counts measure whether every paper from a proposal reached the input. Change the search method or the limit to test another set, then select **All 1,201 records**. Only saved model calls have scores. The controls recalculate selection locally.

We started with TF-IDF, BM25, MiniLM or hybrid rankings. We expanded the top 1 through 127 seeds using BM25, MiniLM or hybrid neighbors. We took turns adding unseen neighbors from the original seeds for up to eight passes or used two passes, starting the second from the expanded set. These 3,048 choices were followed by 96 more after we inspected case 02. Those use 32, 64, 96 or 112 seeds and expand only from earlier to later or later to earlier papers. The starting ranking fills empty slots. We counted duplicate sets once, ignoring input order.

Of 2,073 unique sets of 128 papers, 119 contained all of group 01, two contained all of 02 and 766 contained all of 04. Both successes on 02 came from the later experiments. No tested set held two complete groups from those three. The target groups were chosen after seeing Savant’s answer. New queries, different rankings or another budget could change the outcome.

### Combine searches and compare the actual proposals

Choose **Try the 214-paper pair**. A starts with 74 TF-IDF results and follows BM25 neighbors. B starts with 96 BM25 results and follows links from newer papers to older ones. Each list contains 128 papers. They share 42, leaving 214 distinct papers. The group 04 papers split across the two lists. **All 22 pairs and token budget** lets you replay every pair that covers the eleven targets, adjust the input ceiling or download the selected PMIDs. To make your own combination, clear A, configure a search, pin it, then change B.

We checked all 2,147,628 unordered pairs of distinct 128-paper lists. Just 22 contained all eleven target papers. Six pairs tied for the smallest union at 214. We ran one of them. This is a retrospective search using the full answer. The 214-paper run passed the original checks for groups 02 and 04. It also selected the correct papers for 01 and NCT02642419 but put PMID 35807913 and PMID 35704345 in the later period. Both appeared in 2022, before the split. With those period fields corrected, four groups match. For the slider we allocate the original 280,245 tokens proportionally to masked character counts plus 40 characters per record. A takes priority. The estimate stops at the first record that would exceed the budget. The saved 214-paper request actually used 56,080 input tokens.

Open [Comparison Lab](docs/trial-links.html#lab). Pick two methods, then switch **Comparison rule** from **Papers and periods** to **Correct period fields locally**. The second score is exploratory. It reassigns each returned ID to its recorded publication period and rescores the same papers, preserving duplicates and invalid IDs. It leaves the original answers unchanged. Select a registration to inspect its public record. Expand a run to see paper IDs, invalid or mixed suggestions, counts and usage. The slider filters the list by recorded input tokens. The comparison above it stays fixed. The bars show how many of five final slots matched exactly. The denominator beside each bar counts eligible registrations in the collection.

The [original responses](docs/second-look.json) and [additional runs](docs/comparison-runs.json) share a 1,201-record index. TF-IDF ranks across periods. The BM25 and MiniLM neighbor tables also include same-period papers. We tested these methods, a reciprocal hybrid shortlist, the union of the first 128 BM25 and MiniLM hits, and expansion of 64 TF-IDF seeds in two rounds using hybrid neighbors. The first round reached 127. The last paper also came from an original seed. The adaptive method adds BM25 results for Savant's queries to 64 seeds. The split method interleaves records into four batches and regroups the 18 distinct papers cited in valid suggestions. One batch of 300 records reached the output limit and provided no candidates. Reported time sums call durations, including parallel calls. The first connections for MiniLM and for the union of BM25 and MiniLM closed without usage receipts. We resent each once with streaming enabled. The table includes only the completed responses for those methods. The initial attempts may also have incurred charges. MiniLM and the 201-paper union both returned NCT04171908 correctly. The other four union proposals mixed registrations.

With the same five final slots, Savant on the full input matched three registrations and mixed two. With two rounds of expansion Savant matched two other registrations. Together those separate answers cover five of sixteen. They used ten slots and 315,659 input tokens in aggregate. The searches were developed after examining the first responses. Each method has at most one scored run. These results do not establish a general performance difference.

### Inspect the larger collection

The [large study](docs/context-study.json) includes the 46 Europe PMC page queries and fingerprints, publication dates, PMID and registration keys, selected row indices, request fingerprints, usage and returned proposals. The 11,822 records came from 2016–2025. We excluded previously recorded identifiers, required exactly one distinct NCT number per abstract, and kept records in a stable hash order up to the size limit. The split falls after 2020. We removed numbers, used common lowercase words, and renumbered the selected records. The model received neither the registration keys nor a target list. Eighty-one registrations spanned both periods with at least three papers. The sample excludes other papers that might belong to the same trial.

The local control uses shared words found in at most 32 records and caps the candidate list at 150,000 pairs. The top 100 pairs contributed 105 unique papers. We filled the final 23 positions in input order. The control contained 99 earlier and 29 later papers and no complete target. It cannot demonstrate a general advantage over retrieval. The full request used 3,137,537 input tokens. One proposed group contained papers from one period only, another mixed three registrations, and three slots were empty. Reversing the order inside each period also used 3,137,537 input tokens. It produced one mixed group and four empty slots. Neither order yielded a complete match. Processing a collection in one call did not guarantee useful proposals.

Run this locally to rescore the saved proposals without calling the API. The two data files omit full abstracts. Rebuilding the exact prompts requires the original records because public indexes change.

```sh
bun -e "import {comparisonStudy,contextStudy} from './context-study.mjs'; for(const s of [comparisonStudy(),contextStudy()]) console.table(s.rows.map(r=>[r.name,r.input,r.result?.available,r.result?.exact,r.result?.mixed]))"
```

### Test another collection

We retrieved the first 500 results per topic or all available results from Europe PMC for physical activity, sedentary and exercise training. The [saved plan and responses](docs/horizon.json) include the queries, source fingerprints, local selections, usage and registration keys. We excluded identifiers found in earlier JSON study files. The remaining 1,002 records contain eight eligible registrations with at least three papers each spanning 2015–2022 and 2023–2025. Model inputs use masked text and renumbered records. Exact means every paper for one registration in this sample and no others. A shared registration alone cannot confirm overlapping participants.

| Input | Complete groups available | Exact | Partial | Mixed | Invalid | Empty | Tokens in | Tokens out | Seconds |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| Full · 1,002 | 8 | 1 | 1 | 0 | 3 | 0 | 250215 | 21192 | 270.0 |
| TF-IDF · 128 | 2 | 0 | 3 | 0 | 1 | 1 | 32050 | 21358 | 270.7 |
| Two-stage · 128 | 2 | 0 | 3 | 2 | 0 | 0 | 47981 | 21107 | 250.4 |

Each final answer had five slots. A partial group has one registration and lacks at least one paper. Invalid proposals fail the grouping checks, including the two-period requirement. Each method ran once. Two-stage search first asked Savant for five queries based on 64 TF-IDF seeds. We kept terms present in the seeds and added 64 more papers round-robin from BM25 rankings. Savant then grouped the 128 records. Both calls count toward the reported usage and elapsed time. A local grading error initially treated search terms as grouping output. We resumed with the saved response and the same request fingerprints. No call was repeated.

To verify offline, run the following in the source directory.

```sh
bun -e "import {trialStudies} from './paper-study.mjs'; const {challenge:c,horizon:h}=trialStudies(); console.log(c.attempts,c.distinct,c.counts,c.maximum); console.table(h.results)"
```

This rechecks the saved groups against the full index. The public bundle excludes raw abstracts. Rebuilding the requests needs the original Europe PMC results, which can change. For a new paid experiment, create an empty directory with the saved `lock.plan` as `plan.json` and the three Europe PMC core responses as `fresh/0.json`, `fresh/1.json`, and `fresh/2.json` in topic order. Use the exact queries in `lock.sources` and up to 500 records each. Run `bun horizon-study.mjs --run DIRECTORY` only with permission to send that content. It makes up to four paid requests and saves the plan before sending.

### Review your own library

Open **Discover without a question** in the local app. To try a recorded response, choose **Open saved archive** and select [library-example.json](docs/library-example.json). All six references and both registration numbers are fictional. Choose **Reveal IDs and adjust group**, change the checked papers and record a decision. Save the archive to resume, the CSV for the revision history or the RIS for a reference manager. RIS notes show the latest recorded decision for each reviewed group. No paper is merged or deleted.

For a live run, import Zotero CSL JSON or RIS with at least three dated English records spanning two years. Pick the cutoff, inspect the preview and approve one request. The grouping tool accepts up to 20,000 usable references within the input and character limits. Removal of identifiers does not anonymize text. Review the preview for sensitive content. The separate discovery tool sends the entire selected text on approval.

Explore all five perspectives together or focus on hidden connections, conflicts, shelved ideas, transfer between fields or missing evidence. Inspect the quoted passages. After adding documents, reassess up to five previous findings and inspect which new sources changed the assessment. Under **Visualizations → Folders & years**, filter by search or cited pair, then hide links to one source locally. To ask Savant to reconsider a claim, inspect the source and preview the separate omission request.

### Host the replay

For offline use, download [the self-contained HTML](docs/trial-links.html) and open it directly. The video is embedded and decoded when you click **Watch 54s**. Select a chapter and choose **Try this step** to open the corresponding case. Source links require an internet connection.

For a local preview with the same fonts as the app, run `bun paper-study.mjs --trial-preview 47170` and open [the replay](http://127.0.0.1:47170/serendipity/). Both load available TT Norms Pro webfonts from `.fonts/` at startup. To include links to a running local workspace, set `SERENDIPITY_PORT` to the app port when you start the preview. For example, use `SERENDIPITY_PORT=4387 bun paper-study.mjs --trial-preview 47170` for the default app port. The independent website and offline HTML keep navigation within the viewer.

Run `bun paper-study.mjs --trial-site ../serendipity-web` from the project root. Choose a new directory. The command refuses to overwrite an existing one.

The default build and offline download use installed fonts. To use TT Norms Pro on a site licensed for the webfonts, append `--webfonts` to the build command and serve the four `.woff2` files in a `fonts/` directory next to `index.html`. The build never copies font files.

Serve the three generated files together over HTTPS. Use only that directory as the web root. Open its URL to try the saved search or add `#addedGroups` to compare all five collections. Use the chapter selector beside or below the introduction to switch demos. On a phone, open **Menu** to change the language or theme. **Watch 54s** opens the video, a text summary and downloads for the video and the offline replay.

The page uses saved responses. Searches and review notes stay in the browser. Download your review before leaving. Source links open external websites.

### Review a question without a search term

From Business Discovery, choose **Find a question across my files** to switch to Missing Questions. It clears the topic after confirmation and keeps your selected files. Check the selection and estimate before sending. The shortcut itself sends nothing.

Open a report, select **Visualizations → Folders & years** and choose **Find overlooked questions and test the evidence**. Try the local Second Chances sample with `/?demo=chances`. This view works on the citations in the report, including saved interactive reports. It needs no extra model call.

1. Start with a suggested question. A ↔ entry connects two hypotheses through a third one, using two different source groups. Select a title to follow it. The link shows shared material. Check the meaning and direction of each citation yourself.
2. Remaining questions start with the lowest word overlap between supporting passages from different groups. The ranking uses the smallest pairwise Jaccard overlap. Vocabulary difference alone cannot establish novelty.
3. With the original input available, compare **All cited evidence** with the best BM25 passages from 8, 32 or 128 files. The search uses the generated question or title after discovery. This is a check of which quotes survive. An offline export has no input collection to rank.
4. Uncheck one or more source groups. Related records can share wording, identifiers or a cohort. Count both missing support and missing objections. For a shelved idea, check whether the original obstacle and later change both remain. Read the proposed test and record a decision and what would change it. Save the complete interactive report to keep the note.
5. In **Discovery Radar**, save the evidence JSON separately. Load it under the corresponding claim in the next report. The comparison uses exact path and quote, so edits or renames can appear as removals and additions. Inspect new objections, changed roles and moved lines before revisiting the decision. These files include the claim, paths and quotations. Keep them private. Nothing runs on a schedule.

Choose **Review all links for this question** on an Atlas row to open its full citation set, including material outside the Atlas year filter. Open a quotation and judge whether it fits the role proposed. **Next unreviewed question** follows the queue. A reading, proposed decision or filter stays in this panel while you move between questions. Download **Save reconstruction JSON** for a snapshot before leaving or replacing the report. It includes paths, quotes, the proposed inference, every reading, the current exclusions and unresolved issues. This is separate from the Radar file.

For **Second Chances**, an entry marked **Reopen** needs the original obstacle and change in separate groups, in chronological order, and at least two retained supporting groups. The year comes from the explicit year in the quote or, when missing, source metadata. Check that the dates refer to the relevant events. Hidden objections, uncertain roles and missing reviews block that entry. Review visible objections and record the condition for changing your mind. Keeping the case on hold or setting it aside remains possible.

The Atlas shows the two cited passages with the least shared vocabulary. Record your prior decision, inspect the passages and open **Remove each remaining group in turn**. This recalculates the support, objections and missing steps after each omission. **Inspect the separate Savant test** opens the per-claim review when criteria and multiple groups are available. Sending still requires your approval. Its source groups are computed for this claim alone. The Atlas can group copies across claims.

Choose **Save all questions and decisions** to keep cited claims, file paths, quotations and current decision drafts, including conditions. Keep this private. Import the JSON in a later report to compare questions. Only a unique matching claim on each side qualifies after Unicode and whitespace normalization. Wording changes or duplicates need manual review. New support can bring a held question back for review. Changed roles, lost quotations or new objections take priority. The app never changes your decision automatically. Single-claim files remain usable for manual comparisons.

### Read the three-paper map

[Open the saved comparison](docs/trial-links.html#oneTrial) in a browser. Use the buttons to compare three recorded requests without making a new call. Each column runs downwards in cross-period TF-IDF rank order, starting on the left. One dot represents one paper. The three labeled positions identify the members of the fifth proposal from the full request. A circle marks an included paper. A cross marks an omission. Token counts come from each saved response.

The two 128-paper inputs differ. One contains ranks 1 to 128. The other starts with the first 64 and adds neighbors. Their dots come from the recorded paper IDs. The labels and links use the original metadata, which the model did not see. Open **Compare all 22 groups** for the full comparison or **Review a pair** for the two-paper exercise.

### What changes without the full input?

[Switch methods on and off](docs/trial-links.html#fiveChoices). A slot scores one exact match when the proposed group includes every paper in the sample for one registration and no others. Rejected, mixed, incomplete and empty slots score zero. Registration agreement alone does not establish participant overlap.

| Five slots per method | 1,136 papers | 812 papers | 350 papers | 1,201 records |
| ---- | ---- | ---- | ---- | ---- |
| Savant on the full masked collection | 2 | 0 | 0 | 3 |
| Savant on the top 128 | 1 | Not run | Not run | 0 |
| Savant on 64 plus 64 neighbors | 3 | Not run | Outside plan | Outside plan |
| Savant on the hybrid 128 | Outside plan | Outside plan | Not run | 0 |
| Local two-word vote | 2 | 0 | Outside plan | 3 |
| Local reciprocal TF-IDF | 1 | 0 | Outside plan | 3 |
| BM25 | 0 | 2 | 0 | 0 |
| MiniLM | 0 | 0 | 0 | 0 |
| Reciprocal rank fusion | 0 | 0 | 0 | 0 |
| Split and merge (local ranking) | 1 | 0 | 0 | 1 |
| Two search rounds (local ranking) | 0 | 0 | 0 | 0 |
| Distinct exact groups across completed methods | 6 of 22 | 2 of 13 | 0 of 3 | 8 of 16 |

[Watch the 47-second replay](docs/scope.mp4) · [Check all outcomes](docs/discovery-check.csv) · [Inspect the pinned archive](docs/discovery-check.json)

In the original sample of 1,136, the full request recovered NCT03589703 in its fifth slot. None of the other nine methods selected that group in five slots. The expanded shortlist uniquely recovered NCT02660385 and NCT01651442. Split and merge alone recovered NCT03810365. This measures contribution to a finite set of suggestions. Two words selected after reading the answer also locate NCT03589703. No result establishes that only one model can find it.

We added the last five local methods after the first two studies. We computed each paper's eight nearest neighbors on the same masked text with BM25, cosine similarity of mean MiniLM chunk embeddings and reciprocal rank fusion (constant 60). BM25 uses distinct query terms, k1 of 1.2 and b of 0.75. The encoder uses 700-character chunks truncated to 256 tokens. Mutual edges are ordered by summed ranks and input position. Each seed pair grows through mutually connected neighbors. Keep up to five disjoint groups spanning the two periods. The CSV's separate top-128 coverage counts complete families among the first 128 distinct endpoints. The local group search itself uses the full graph.

**Split and merge** takes four interleaved partitions, chooses up to 32 papers in each by cross-period TF-IDF and reruns reciprocal TF-IDF on the pool. Try this locally in the literature workspace with over 128 eligible papers and English group matching. **Two search rounds** starts at the first 32 mutual BM25 endpoints, adds one unused MiniLM neighbor per seed when possible, then adds a BM25 neighbor per new paper. Both are deterministic local comparisons. See [other tasks](#try-the-evidence-in-90-seconds) for model-based splitting, ID recovery, Astra and Opus comparisons. Those runs used different tasks and cannot rank the models on these papers.

**Fresh collection.** We fixed four Europe PMC searches and excluded previously seen identifiers. The searches returned 804 records across hip fracture, cataract, hearing loss and osteoporosis from 2015 to 2025. Eligibility, deduplication and prior exclusions left 350 papers. We hid registration numbers and words seen in fewer than ten papers. Before sending, we locked the full input and both 128-paper plans. The single Savant 1.4 response used 76,072 input and 19,072 output tokens. Four proposals mixed registrations and one failed the format checks. With no exact or pure incomplete group, we stopped. We did not send either shortlist or the conditional omission request. Only three registrations met the scoring rule. A larger held-out study would be needed to estimate general performance.

**Replay without credentials.** From the project root run `bun discovery-check.mjs | cmp - docs/discovery-check.csv`. The archive includes the plan, input digests, identifiers, saved response and neighbor lists. The check verifies the recorded data and rescores the saved proposals. It does not download papers or call an API.

**Rebuild from original snapshots.** The raw source archives and encoder weights are separate. The first two directories are those used for the earlier grouping studies. In the third, use 0.json through 3.json in the order of `fresh.lock.sources`. These are Europe PMC core search responses. The last combines two pages of 250 records at most. A current search can differ from the frozen snapshot. The retained exclusion list contains only prior identifiers encountered in this collection. The encoder directory must contain model.onnx and tokenizer.json matching the SHA-256 checks in semantic_rank.py. Use a new output directory.

```sh
bun discovery-check.mjs --extract ORIGINAL REPEAT FRESH rebuilt
for i in 0 1 2
do
  uv run --no-project --python 3.12 --with onnxruntime==1.32.0 --with tokenizers==0.23.3 --with numpy==2.5.5 python group_rank.py "rebuilt/$i.json" MODEL "rebuilt/$i-ranks.json"
done
bun discovery-check.mjs --verify-ranks rebuilt | cmp - docs/discovery-check.csv
```

Each column uses a separate collection. The 812-paper column shows the revised prompt after an unsuccessful first attempt. In both attempts Savant recovered no complete group. The shortlist calls were skipped under the stopping rule. The comparison holds the number of slots fixed. The methods differ in input, compute and access to word order. Combining methods spends additional review slots. The switches remove recorded outputs without rerunning the model.

We devised the two-word vote after inspecting the results. An exhaustive AND search over the same masked words gives each distinct pair one vote for its complete result set. Keep sets of **three or more** papers that span both periods. Rank by votes, breaking ties lexicographically by ascending numeric input IDs. Take the first five sets that do not reuse papers. Registration numbers enter only at scoring. The 1,136-paper search yielded 428,896 distinct candidate sets. The 812-paper search yielded 254,835. The next section restricts the search to sets of exactly three for a separate question.

Rebuild the [ten local proposals](docs/five-choices.json) offline from the included anonymized term counts. No original abstracts or credentials are needed.

```sh
bun seed-study.mjs --five | cmp - docs/five-choices.json
```

In your own grouped literature review, choose **Find groups by two-word searches**. You can stop the search without saving partial results. Compare each set with its registration numbers and inspect the shared words. The saved JSON includes counts and decisions. The local search makes no model requests.


### How deep must search go?

[Change the cutoff](docs/trial-links.html#searchDepth) or [inspect the member ranks](docs/search-depth.csv). Select a registration, then open any rank to check the source on PubMed. The slider asks whether the input contains every eligible record for a registration. **Check the actual proposals** shows the corresponding saved answers separately.

On 1,201 records, pooling the first 128 from each list retains 291 distinct records and completes 4 of 16 eligible groups. None of the three exact groups from the full Savant run fits in that pool. At 512 per list the pool has 911 records, including 12 complete groups and two of those three. This sensitivity check was designed after seeing the answers. It measures access to evidence. We did not run the model at the new cutoffs.

| Registration | Records | TF-IDF | BM25 | MiniLM | Hybrid | First complete pool, per list | Distinct records in pool |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| NCT03851653 | 5 | 130 | 819 | 1,068 | Incomplete | 130 | 296 |
| NCT01927367 | 3 | 611 | 327 | 964 | 701 | 327 | 708 |
| NCT03117881 | 3 | 829 | 717 | 1,052 | 862 | 717 | 1,076 |

Each column gives the first cutoff that retains all members. For NCT03851653, TF-IDF alone needs only two more records than the original 128. For NCT03117881, BM25 alone needs 717 records. Combining lists at the same cutoff spends more of the input budget. These thresholds apply to these orderings. A different query can change the result.

TF-IDF uses cross-period similarity. The first two samples retain their original tie order. The last two use [ranks rebuilt from the masked inputs](docs/masked-order.json). For BM25, MiniLM and their hybrid we extend the original top 128 using the archived eight-neighbor lists. Visit mutual pairs by summed rank, breaking ties by input positions. Keep each endpoint on its first appearance, then append unseen neighbors in input order. Records with no incoming link stay unranked. The pool takes each record at its earliest rank across lists. The last member to arrive determines the group cutoff. The collection requires a single registration per record. Ranking uses masked text and excludes registration numbers.

Run `bun discovery-check.mjs --depth | cmp - docs/search-depth.csv` to reproduce the 54 registrations across five orderings. The source reconstruction commands in the adjacent sections also verify the masked TF-IDF order. The CSV uses a dash for missing positions and leaves the distinct count blank if a group never completes.

**With your own records.** In Drug Discovery, preview the literature results, choose publication periods and select **Groups of three or more · English**. When more than 32 records have ranks and at least one known group spans both periods, open **How many papers should I include?**. Moving the slider leaves the send selection unchanged. Previewing a range clears consent. The group export includes the local TF-IDF ranks under `tfidfDepths`.

### Give search the answers

Open [Optimize four searches](docs/trial-links.html#prefixCoverage) offline. We let search see all 16 trial groups in advance. It can keep any number of records from the top of each of four rankings, including zero. Each paper counts once, even if several lists include it. A group fits only if every paper with its registration is present.

1. At **128** distinct records, at most four groups fit. None of the three groups Savant identified exactly fit under any combination at this limit. The smallest input with four groups uses just 44 TF-IDF records. Select a tile to see the papers in that particular input.
2. At **384**, prioritizing Savant’s matches keeps two of the three and four other groups. At **729**, no combination retains all three.
3. Try **730**. Keeping the three leaves room for six other complete groups. Choose **Most groups overall** and the count rises to 12, including two of the three. It takes **1,053** distinct records to keep all 16.

The priorities break ties using the other count, then the smallest number of distinct records, then the fewest total list entries. The comparison measures which papers reach the reader. It does not predict which groups a model would identify. The records vary in length, and different queries or rankings can change the result.

Run `bun discovery-check.mjs --prefix-coverage | cmp - docs/prefix-coverage.json` to reproduce every tradeoff. A useful cutoff can stop at the last eligible paper it contributes. Trimming later records cannot reduce coverage. The program varies each cutoff independently and keeps the combinations for which no other choice matches or improves both counts with the same or fewer records and improves at least one measure.

### How small can a combined shortlist be?

In [Compare saved runs](docs/trial-links.html#compareRuns), open **Best case for four ranked lists**. Suppose you already know the 11 records in the three groups Savant recovered. You can keep a different number of records from the top of each ranked list, including zero. Which combination keeps all 11 with the fewest distinct records?

On the 1,201-record sample, the minimum is **730**. Keep the first 130 TF-IDF results and the first 717 BM25 results. They share 117 records. The other two lists can stay empty. In isolation, proposals 01, 02 and 04 need 130, 717 and 327 records respectively.

Run `bun discovery-check.mjs --minimum` locally. Each row gives the target registration numbers, one optimal set of cutoffs, the duplicate count and the target PMIDs. The 1,136-record sample needs 854 records to retain its two exact matches. The other two samples in this comparison had no exact full-input matches, so they supply no targets.

**Why this is the minimum.** Any list can stop at the last target it includes. Trimming later rows cannot lose a target or increase the pool. If a list contains no target, drop it. This leaves 12 × 12 × 12 × 11 = 19,008 possible combinations on the 1,201-record sample, including zero for each list. One target lacks a hybrid rank. The program skips a branch if a single list already exceeds the best known distinct count. It breaks ties by choosing fewer duplicates.

This is a retrospective check of record coverage. We did not run Savant on the 730 records. The minimum says nothing about how many tokens they require or whether the model would recover those groups. A search starting from two known papers, a different ordering or a method that skips ranks has different options.

### Compare the same number of records

[Open the equal-limit comparison](docs/trial-links.html#equalRecords) · [View the screen](docs/record-budget.png) · [Download the comparisons](docs/record-budget.csv)

On the 1,201-record collection, keep the first 128 records from each ordering. Removing duplicates leaves 291 records. Each ordering alone can now use up to 291 records. The comparison below counts groups with every record present. The last column focuses on the three groups the saved full Savant call identified exactly.

| Ordering | Records used | Groups complete out of 16 | Full-run groups present out of 3 |
| ---- | ---- | ---- | ---- |
| Four lists pooled | 291 | 4 | 0 |
| TF-IDF | 291 | 7 | 1 |
| BM25 | 291 | 0 | 0 |
| MiniLM | 291 | 1 | 0 |
| BM25 + MiniLM | 291 | 1 | 0 |

NCT03851653 gains its fifth record at TF-IDF rank 130. The other two full-run groups need more records with each of these four orderings. At 512 per list the pool contains 911 records and retains 12 groups. TF-IDF alone at 911 retains 15 groups, including all three full-run groups. Select **Inspect a difference** to see which registration is complete in one input and incomplete in the other. The rank links below the comparison use the original per-list cutoff.

The cap counts distinct records. A shorter ordering spends only its ranked records. Equal counts can imply different token totals. Registration IDs are used to score the recorded inputs. No new model calls were made at these limits. This retrospective comparison cannot establish which groups a model would propose or what a different retrieval system could find.

Run `bun discovery-check.mjs --budget | cmp - docs/record-budget.csv`. The CSV covers all four collections and five inputs per cutoff. The last two columns list registrations that each individual ordering gains or loses relative to the pooled input. A zero in the full-run denominator means the saved full run had no exact group.

### Start the local app

```sh
bun app.mjs
```

The local app can load licensed TT Norms Pro webfonts from `.fonts/` at startup. The optional files are `TTNormsPro-Normal.woff2`, `TTNormsPro-Md.woff2`, `TTNormsPro-DmBd.woff2` and `TTNormsPro-Bd.woff2`. The distribution uses installed fonts and includes no font binaries.

Open the printed address. Enter a question or leave it blank. Attach at least two Markdown or text files, or use the arrow to choose a folder or search external sources. The arrow opens setup. A live analysis requires separate confirmation. Try [the recorded comparison](http://127.0.0.1:4387/?demo=trials#searchFirst) or [your own literature search](http://127.0.0.1:4387/app#literature) on the default port. Live analysis requires a [SubQ key](docs/subq.md) and sends the approved text to SubQ.

**Try your own files without a key.** Attach two or more files, open **What would you search for?** and enter a search. Choose **Preview search locally** to inspect the files that fall outside the top eight. [How the preview counts files](#beyond-search)

[Reproduce the scores](GUIDE.md#count-every-pair) · [Explore the 2.88M-token Python archive](docs/before-the-question.html) · [All examples and benchmarks](EXAMPLES.md)

### Start with two records

[Search before revealing the proposal](docs/trial-links.html#searchFirst). Select up to three words. The counter includes the two starting records. Compare your first result with the saved Savant proposal and the records sharing the starting trial number. Refine your words after revealing. The first search stays visible. Choose a next step and add a note beneath the comparison. **Review the five proposals** shows the same decisions. Switching views or changing language keeps your work in the current tab.

Select **Save review CSV** for a spreadsheet with one row per paper per revealed proposal. [The example from the video](docs/review-example.csv) has seven rows. Proposal 04 has three papers. Proposal 05 keeps all three original suggestions, including 39225258 with a different trial ID. The fourth row for 05 identifies 35697255 as another paper sharing the starting pair’s ID. Use the PubMed and registry links to verify the records.

In your own grouped literature search, **Save paper review CSV** covers all proposed groups in the current comparison. Filter by run and proposal before counting papers. The same work can appear in multiple proposals.

| Column | Meaning |
| ---- | ---- |
| `role` | `proposed` for the original group, `same_registration` for another paper found by ID, or `followup` for an additional similarity suggestion |
| `in_input` | Whether that run included this paper in the records it considered |
| `group_status` | The registration check for the original proposal. A shared number alone cannot establish participant overlap. |
| `group_decision`, `review_note` | Your next step and note for the original proposal, repeated on its rows. Check notes before sharing. |
| `followup_decision` | Your separate choice for the similarity suggestion, even when that paper already has a row under `same_registration` |

Select **Save review JSON** to include search history before reloading. The file includes every proposal whose IDs you revealed, even those still marked **Undecided**. Each entry in `searches` lists your two starting PMIDs, first and current words and hits, the papers sharing the registration and any omissions from each saved shortlist. The separate `reviewed[].search` field records the post hoc search using words shared by the proposed group. It starts with the demo’s suggested words.

**Resume a review.** Choose **Try sample review** in the video player or below the search panels for the [example from the walkthrough](docs/review-example.json). To open your own file, choose **Open review JSON** and select a JSON saved from this replay (up to 2 MB). The browser checks the collection fingerprint, registration data and search results locally. It accepts your decisions and notes as entered. These checks cannot verify who wrote them.

Check the proposal numbers and search count before choosing **Restore review**. This replaces the work in the current tab. Choose **Cancel** to keep it. Return to the search view to see the first and current terms. Earlier files without an active proposal open on the first reviewed proposal. Save a new JSON before closing and check your notes before sharing.

To check the video against your export, try **statistics** in 04 and **revascularization** in 05. In 04 both shortlists omit 38685464. In 05 `missedBySavant` contains 35697255 and `outsideRegistration` contains 39225258. A shared registration cannot establish participant overlap.

This retrospective exercise starts with the two highest TF-IDF records in each proposal. Savant received no starting records. The words are sorted by document frequency in the masked collection. Each query requires all its words. The replay tests every combination of one, two or three shared words, counting distinct result sets separately from the queries that produced them.

After saving your first search, expand **Rank by shared words**. The two starting records supply all the query words they have in common. Each of the remaining records earns log(N/df) once per matching word, where N counts all records and df counts those containing the word. The list omits zero scores and breaks ties in input order. Only then does the replay check trial IDs. The summary adds enough top results to the pair to match the size of Savant’s proposal.

In **04**, the other paper with the same ID ranks 13th. In **05**, the paper Savant missed ranks first. This is a retrospective check. The two starting records come from each saved proposal. Savant received no starting pair.

After checking **04**, choose **Try 05 to compare both cases**. Choose **revascularization** and compare again. **Who found the third paper?** now shows both first searches. A hit means the search included the remaining record with the same trial ID. It may also have returned unrelated papers. The table keeps your first results while you try other words in this tab. The shared-word rank uses every word in common, independent of your selections.

In **04**, the two records share 49 words. Of 19,649 queries, three isolate the correct group. There are 178 distinct three-record sets. In **05**, try **revascularization** and **percutaneous**. The results include [PMID 35697255](https://pubmed.ncbi.nlm.nih.gov/35697255/), which the model omitted. The reference set uses the recorded identifier within this collection. It does not determine whether participants overlap.

To try your own collection, open **Drug Discovery → Find related papers with Savant**. Choose a publication cutoff, select **Groups of three or more · English** and preview the abstracts locally. Under **Search from two papers · local only**, pick two different papers and up to three shared words. Only words present in at least ten eligible papers survive masking.

**Keep first search and check IDs** saves those words and matches for this pair in the current tab. You can change the words, restore the original search, or compare the original results with completed runs. The search itself makes no request. Export the searches as JSON before leaving the preview. The file includes paper titles, links and registration IDs, so review it before sharing.

### Check Savant’s explanation

After **Compare with Savant**, open **Read Savant’s explanation**. Highlighted words occur in the saved explanation and in both masked starting records. We take up to three words, rarest first across the collection, breaking ties alphabetically. The alternative is the highest ranked paper outside the proposal by the shared-word score above. Trial IDs play no part in choosing these words or that alternative.

Select **Search these words** to require every highlighted word. This changes the current search and preserves the first one. The export stores the words, matching PMIDs and word checks in `searches[].explanation`. These are retrospective checks on the same five examples we used to develop the feature.

| Proposal | Words from the explanation | Records found | With the starting pair’s ID |
| ---- | ---- | ---- | ---- |
| 01 | loss, obesity, lifestyle | 8 | 4 of 5 |
| 02 | complementary, tablet, alternative | 3 | 3 of 3 |
| 03 | fat, modified, fatigue | 3 | 2 of 2 |
| 04 | cluster, decision, usual | 6 | 3 of 3 |
| 05 | antiplatelet, rivaroxaban, monotherapy | 3 | 3 of 3 |

In 05 the masked record for [39225258](https://pubmed.ncbi.nlm.nih.gov/39225258/) lacks “rivaroxaban”. The search finds [35697255](https://pubmed.ncbi.nlm.nih.gov/35697255/) instead. In 03 the same rule picks up [31898518](https://pubmed.ncbi.nlm.nih.gov/31898518/), which has a different registration. Filtering can remove words from a record. Verify the IDs before changing your decision.

In your own grouped literature review, save a two-paper search and compare it with a Savant run that includes both papers together. The same word check appears with a list of matching papers. It runs in your browser and leaves the original proposal intact.

#### What would a reviewer lose by accepting the search results?

In four other saved full-input runs, Savant proposed four exact groups. Searching the explanation preserved one of them and found no new exact groups. Two searches dropped a paper and one added a paper with a different ID. Keep the original proposal when you check a clue.

| Papers | Valid proposals | Rejected | Empty | Exact proposals | Exact searches using the explanation | Exact searches using rarity alone |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| 1,136 | 3 | 2 | 0 | 2 | 1 | 0 |
| 812 | 2 | 3 | 0 | 0 | 0 | 0 |
| 350 | 4 | 1 | 0 | 0 | 0 | 0 |
| 321 | 3 | 0 | 2 | 2 | 0 | 0 |

Each search starts with the two highest TF-IDF papers in a valid proposal. The control takes the three rarest shared words without reading the explanation. Both searches require all selected words. Three pairs start with different registrations and stay in the count. An exact result contains every paper in one eligible registration in the sample and no others. These are retrospective checks. We developed the rule on the separate 1,201-paper example above, where it preserved proposal 02 and corrected 05 but lost exact matches on 01 and 04.

Run `bun word-audit.mjs --explanations` offline to see the starting PMIDs, words, matches, papers added and papers dropped in each of the 25 slots. The [compact index](docs/explanation-words.json) contains the posting lists needed by these searches. To repeat word selection from scratch, use the original masked inputs in the order shown below. The raw snapshots are separate.

~~~sh
bun discovery-check.mjs --holdout HOLDOUT_SNAPSHOTS fifth.json | cmp - docs/holdout.csv
bun word-audit.mjs --explanations rebuilt/0.json rebuilt/1.json rebuilt/2.json fourth.json fifth.json | cmp - docs/explanation-words.json
~~~

### Inspect competing proposals

In the [search replay](docs/trial-links.html#searchFirst), choose **05**, select **revascularization** and choose **Compare with Savant**. Under **Where do the proposals differ?**, compare the third paper with the two papers in both proposals. Select **BM25 + MiniLM** to see the extra paper it included. The comparison uses saved groups from the first five slots of each method. Changing the search words changes your hits and leaves those proposals intact.

In your workspace, run two or more grouping methods on one collection. **Where do proposals disagree?** appears when two methods propose different sets with at least two records in common. It compares source identifiers before displaying registration numbers. Choose **Review this proposal** to inspect the evidence and record a judgment. **Save groups and notes (JSON)** includes the shared and differing source identifiers under `differences`. Nothing is merged automatically.

### Compare five collections

Open [trial-links.html](docs/trial-links.html#addedGroups) in a browser and select **Compare five collections**. Each tile represents a trial registration within one collection. The first count pools the complete groups found by all other completed methods. The second adds the selected method. Selecting a different method changes the first count and keeps the combined set fixed.

With **Savant · full collection** selected, use **Try 34**. The highlighted group also appears at rank 34 in the BM25 list. Move the limit back to 33 and check what changes. This exploratory control extends only the three local rankings. The other methods keep their original five slots. The runs differ in cost and the available methods vary by collection. Download the CSV to check membership, completed methods and ranks.

### Review five proposals

[Open the review](docs/trial-links.html#reviewLeads) · [Watch the film](docs/review-leads.mp4) · [Inspect the search matches](docs/query-check.json)

Start with proposal **04**. Raise the TF-IDF limit from 128 to 611. This changes the coverage display locally. It leaves the saved model response intact. Turn off **most** and **decision**, then restore each word. The result count goes from 31 to 7 to 3. Reveal the identifiers. Now try **05**. The two words narrow the search to the three proposed papers, yet those papers have two different registrations. The short topic labels are editorial. Open each publication to check the source.

The search uses words shared by the proposed papers. It runs after discovery, so it cannot measure what a reviewer would have found unaided. We counted the combinations of one, two and three terms that return the exact proposed set. The control selects the shortest query among those with the fewest unrelated results. The 48-word cap covers every candidate term in this sample. To reproduce it, rebuild fourth.json below and run the second command. The first checks the included replay without that input.

```sh
bun word-audit.mjs --queries | cmp - docs/query-check.json
bun word-audit.mjs --queries fourth.json | cmp - docs/query-check.json
```

Save a review JSON before closing the tab. It contains only revealed proposals, with your current words, matched IDs, decisions and notes. The cost calculator accepts your own rates. Input and output token counts and elapsed times come from the saved calls.

### Check a separate sample of 321 records

Open **Does this repeat on 321 other records?** under the five proposals. The [archive](docs/holdout.json) excludes earlier indexed PubMed and trial identifiers. Three initial searches returned 163 usable records, below the minimum of 300. We added three topics before ranking or calling Savant. One search (heart failure) returned HTTP 503. The five completed searches covered back pain, osteoarthritis, insomnia, migraine and asthma. PubMed confirmed the registration numbers on all 12 papers in the four eligible groups.

With five proposal slots each, Savant recovered two groups on the full input and one on each 128-record shortlist. Both shortlists recovered NCT02128555. BM25 also recovered the other full-input match, NCT04261309. Two local methods found the remaining groups. This sample provides no example unique to the full run. Recompute [all ten rows](docs/holdout.csv) offline with `bun discovery-check.mjs --holdout | cmp - docs/holdout.csv`. The archive contains identifiers, rankings and saved results. It omits the original abstracts.

### Check a fourth collection

On a fourth sample of 1,201 records, Savant on the full input recovered 3 of 16 eligible groups. The seven local methods together recovered five. Across all completed methods, 8 groups matched exactly. Within five proposals per method, only full Savant recovered NCT01927367, NCT03117881 and NCT03851653.

[Watch the four collections in 56 seconds](docs/second-look.mp4) · [Trace a registration](docs/trial-links.html#secondLook) · [Inspect the plan and saved calls](docs/second-look.json) · [Download all group traces](docs/group-traces.csv)

Select **1,201 records**, then **Where did each group drop out?**. Each row lists the number of records available to a method out of the total for that registration. Missing links go to PubMed. A method marked **Not run** shows planned coverage only. A record can appear in a mixed proposal even when another record is missing. The trace prioritizes a missing input and still lists the relevant slots. Rejected proposals earn no credit. The checkboxes change the combined score. The trace always includes all methods.

**With your own records.** Open Literature in Drug Discovery, compare groups across the two periods and open **Where did each group drop out?**. Change the registration to inspect every completed method, including local searches. Expand a missing list to check the publication links. The private JSON export includes these traces. Suggested identifiers never enter the reference set.

**Inspect the five-record group.** [NCT03851653](https://clinicaltrials.gov/study/NCT03851653) has five records in this sample. Full Savant proposed all five together. TF-IDF kept four. The hybrid shortlist kept none. A second example, [NCT03117881](https://clinicaltrials.gov/study/NCT03117881), includes the book chapter. The other two full matches contain only PubMed article records. We checked record types without rerunning the model on a filtered collection.

We used the same grouping task as the 350-record study. Four Europe PMC searches returned 1,961 records across atrial fibrillation, sleep apnea, multiple sclerosis and type 2 diabetes. We removed duplicates and previously seen PMIDs and registrations and required one distinct NCT number per abstract. No PMID or registration in the final 1,201 overlaps the previous 2,298 records. Each model input contains local IDs, a period and common words only. We fixed the text and shortlist hashes before the first request. The 16 eligible registrations each have at least three records spanning 2015–2022 and 2023–2025. PubMed abstracts confirmed the registration on all 62 eligible records, including one book chapter (PMID 42616951). This checks the labels. A shared registration does not establish participant overlap.

The full request used 280,245 input tokens and 20,621 output tokens. The hybrid shortlist retained no complete group. TF-IDF retained four. Neither shortlist produced an exact group. The fourth request omitted PMID 40023509 from NCT03851653 and included the remaining 1,200 records. The connection broke before we received a response. Submission status is unknown. We made no retry and report no score for this request. Its digest and start time remain in the archive.

Replay from the archive offline with the first command. The second optionally downloads PubMed XML for the 62 records in four batches and checks the abstract labels. Neither command calls Savant.

~~~sh
bun discovery-check.mjs --trace | cmp - docs/group-traces.csv
bun discovery-check.mjs --pubmed | cmp - docs/discovery-check.csv
~~~

For a fully local source check, pass the original snapshot directory after --pubmed. It reads pm-0.xml, pm-20.xml, pm-40.xml and pm-60.xml and verifies the file digests. To rebuild the masked input, supply 0.json through 3.json with the original Europe PMC responses in topic order, combining pages of 100 into one result list per topic. The raw files and encoder weights are separate from the submission. Use the same model directory as above and new output filenames.

~~~sh
bun discovery-check.mjs --new-input SNAPSHOTS fourth.json | cmp - docs/discovery-check.csv
uv run --no-project --python 3.12 --with onnxruntime==1.32.0 --with tokenizers==0.23.3 --with numpy==2.5.5 python group_rank.py fourth.json MODEL fourth-ranks.json
bun discovery-check.mjs --new-ranks fourth-ranks.json | cmp - docs/discovery-check.csv
~~~

### Could two words find the same papers?

[Try the search](docs/trial-links.html#wordCheck) after reviewing the three-paper example. The six choices come from words shared by those papers. The offline demo uses saved lists of matching input IDs. The excerpts show part of the masked text. The PubMed links were added for review.

In your own grouped literature results, open **Check shared words locally**. Select up to three words or use **Suggest up to three words**. All selected words must appear as complete words in the same masked record, in any order. Counts cover all eligible records, the selected input, and other papers outside the proposed group. Inspect those papers before deciding whether the grouping holds. **Save groups and notes (JSON)** includes the last query and counts for each panel you opened. This check sends no request.

**Check these words in Radar** pins the current terms for this paper set. A manual or scheduled Radar check sends the existing topic query to Europe PMC. The pinned terms filter the new results locally. Change a pin by removing it and pinning a new set. Changing collections or closing the page clears the watch. The downloaded JSON keeps a copy of the pinned words.

We ran this search after seeing the answers. Across the 1,136 records, 1,892 words give 1,788,886 unordered pairs. We counted a word once per paper. We kept 79,161 searches with exactly three hits spanning the two periods and merged identical sets into 70,897 groups. Two word pairs isolated the featured group. Another 1,178 groups appeared under more pairs. In the separate 812-paper collection, 1,092,981 word pairs yielded 37,862 distinct groups.

Only after generating these groups did we check registration numbers. Search isolated 7 of 13 eligible three-paper registrations in the first collection and 2 of 5 in the second. [See all 18 registrations](docs/word-audit.csv). The two rank columns bound ties by the number of queries producing each group. Empty ranks indicate no match. The final column records an exact match in Savant’s full-input run. Exhaustive search had unlimited proposals and Savant had five slots per run. These counts cannot establish which approach ranks candidates better.

Replay the saved table with the first command. To rebuild it from the two original snapshots, use the second command with the directories described in the grouping and replication sections. Both commands run offline.

```sh
bun word-audit.mjs | cmp - docs/word-audit.csv
bun word-audit.mjs "$ORIGINAL" "$REPLICATION" | cmp - docs/word-audit.csv
```

### Compare every eligible group

[Replay the 45-second video](docs/contribution.mp4) or open [the saved comparison](docs/trial-links.html#contribution) locally. The unit here is a registration with at least three distinct papers across the two publication periods. Only papers with a single registration count. Each run can propose five groups. An exact match contains every member in the collection and no extra paper. Click **Both**, **Neither** or either exclusive result. Compare the number of papers actually sent with the returned slot. The 22 eligible groups include 18 missed by both all papers and the expanded shortlist. An unrun method is left out. These are paired observations, not estimates of a general model advantage.

In the literature workspace, choose **Find groups**, run all papers and a comparator on the same selection, then open the comparison and export the group JSON. Live calls require separate approval. The saved demo needs no key.

```sh
bun group-study.mjs --audit | cmp - docs/trial-depth.csv
bun replication.mjs --audit | cmp - docs/replication-depth.csv
bun test -t 'method comparisons reconcile'
```

### Blind grouping on 990 papers

[Review the local proposals](docs/trial-links.html#blindGroups). On the full request Savant reached the output limit after 601 seconds (218,567 input tokens and 32,768 output tokens). We received the end of the stream but had no complete answer to score. Both shorter requests were skipped under the stop rule. Of the 11 eligible groups, the top 128 contained all papers for one and the expanded selection for two. These are coverage counts only. The local TF-IDF control proposed five mixed groups and recovered zero complete groups. The interactive exercise shows up to 36 words from each masked record. Your choices stay in the page and do not affect these scores.

The 990 reference papers were previously used for a different task. Here there is no query paper or supplied group to start from. Registration numbers are withheld from the model. It sees two time labels and masked text, with the same five slots per request. The local scorer keeps the original IDs. We froze the input hashes, cutoff at the end of 2022, local comparison and stop rule before sending. Stop after an interrupted request or if the first request yields no exact groups. Unavailable answers and unrun inputs receive no score. This sample is exploratory and is not an independent replication of every prior experiment.

[Inspect requests and responses](docs/registration-blind.json) · [Audit each eligible group](docs/registration-blind.csv)

```sh
bun registration-blind.mjs | cmp - docs/registration-blind.csv
# Optional: use the same cross-corpus.json as the PubMed comparison below
bun registration-blind.mjs cross-corpus.json | cmp - docs/registration-blind.csv
```

The app requests streamed Savant chat responses. It reads UTF-8 across chunks, ignores reasoning and checks the final status, completion marker and JSON before accepting a streamed answer. A broken connection can still leave a charge. Review saved progress before deciding whether to try again.

### Read follow-up evidence by publication year

Set the historical cutoff before searching. Lock up to three symbols. Compare them with the frequency baseline over complete cumulative windows of one, three and five calendar years. The current year is excluded from the windows. A window with no records differs from zero mentions in a nonempty collection. A later mention alone cannot validate a hypothesis. The search reflects current indexing. Check the quoted passages and export your readings with the backtest JSON. The regular evidence panel also saves individual judgments and comments in JSON and HTML. They do not change automated classifications.

### Reconstruct a group of papers

[Watch the 56-second demo](docs/trial-groups.mp4) or open [the saved review](docs/trial-links.html#trialGroups). Select **Find complete groups → All 1,136 → 05**. Compare [a protocol](https://pubmed.ncbi.nlm.nih.gov/31959226/), [a results paper](https://pubmed.ncbi.nlm.nih.gov/40152243/) and [a secondary analysis](https://pubmed.ncbi.nlm.nih.gov/41170529/). Reveal [NCT03589703](https://clinicaltrials.gov/study/NCT03589703). Neither smaller input included any of these papers. This example was selected after scoring. In slot 02 one paper cites a different registration. In **64 + neighbors → 04**, a neighbor completes another group that the top 128 could only partly include.

We reused the 1,136 unique PMIDs from [the update study](#check-a-literature-update). Each abstract contained one distinct NCT number. We split by Europe PMC first publication date through 2022 and from 2023, with 641 and 495 papers respectively. Both periods were visible to the model. Only lowercase English tokens of two or more letters occurring in at least ten papers were retained, in their original order. Masking also drops numbers, bracketed text and English month names. We computed vocabulary once across the whole sample. Each request received paper numbers, period labels and the filtered text. Descriptive clues can still identify a study.

TF-IDF orders each paper by its strongest match in the other period. The expanded selection starts with 64 and takes one unused nearest neighbor per seed from either period. The three inputs were fixed before the first request. Each used the same group task with ranges adjusted for that input. We would stop on truncation or if the first answer contained no valid group sharing a registration. All three calls returned answers. No retries were made.

| Method | Complete groups available | Exact | Partial | Mixed | Invalid | Empty | Input / output tokens |
| ---- | ----: | ----: | ----: | ----: | ----: | ----: | ----: |
| Savant on all 1,136 | 22/22 | 2 | 0 | 1 | 2 | 0 | 280,107 / 9,768 |
| Top 128 | 3/22 | 1 | 0 | 2 | 0 | 2 | 32,649 / 13,703 |
| 64 + 64 neighbors | 6/22 | 3 | 1 | 1 | 0 | 0 | 32,417 / 7,921 |
| Local TF-IDF on all 1,136 | 22/22 | 1 | 2 | 2 | 0 | 0 | 0 / 0 |

**Check the cutoff.** For the highlighted registration, the results paper ranks 233, the protocol 266 and the secondary analysis 946. Select the 945 and 946 presets to see the complete groups in reach rise from 15 to 16. The slider uses the strictly masked ranking, which differs from the earlier two-paper study. It changes no saved answer. [All 22 groups](docs/trial-depth.csv) include 17 that none of the four methods reconstructed exactly. Blank slot cells indicate no exact solution for that registration.

**Try the local comparison.** After seeing the model runs we added a deterministic grouping rule. Link two papers if each ranks the other among its two closest positive TF-IDF matches in either period. Break ties by original paper order. Retain connected components with at least three papers spanning both periods. Sort the 102 candidates by decreasing similarity of their weakest retained edge, then by first paper in archive order. Grade the first five using the same registration criterion. The local exact match also appears in the full model run. The local method covers the whole collection, but membership in a component can be too broad or too narrow. This comparison is exploratory.

Every exact group must contain all papers sharing that number **in this sample**, at least three, spanning both periods. Each input gets five slots. We reject invalid IDs, duplicates, reuse of a previously accepted paper and single-period groups. Both invalid groups were single-period. Empty, partial and mixed slots score zero. Across the three calls five distinct registrations were reconstructed exactly. Model explanations were not graded. This test measures bibliographic linkage. Clinical conclusions, participant overlap and performance on other collections remain open questions.

Run these commands from the extracted project. All commands run locally. The last also rebuilds the three input hashes from the original Europe PMC JSON snapshots named joint.json, pain.json and sleep.json. The distribution includes [local ranks and groups](docs/trial-local.json), the [recordings and plan](docs/trial-groups.json), [PMID index](docs/periods.json) and selected titles. Raw abstracts are omitted. Repeating the searches later can give different records.

```sh
bun group-study.mjs
bun group-study.mjs --audit | cmp - docs/trial-depth.csv
bun paper-study.mjs --trial-html | cmp - docs/trial-links.html
bun group-study.mjs PATH_TO_SNAPSHOTS
```

For your own public search open **Drug Discovery → Find related papers**. Use the local registration check first when numbers are present. Preview abstracts, choose publication periods, then **Groups of three or more · English**. Each paper needs some words shared by ten or more papers. Expand **Before sending** to see which groups with known registration numbers are complete and inspect omitted papers. This comparison uses local identifiers only and does not alter the model input. Choose **Compare all papers locally** to group the full eligible set on this device. This ignores the send selection, requires no model and fixes the publication cutoff. Inspect the preview before authorizing each separate Savant call. Compare runs by paper identity. The same display number may refer to different papers. Review other records with matching numbers, mark your decisions and save the JSON before leaving. The live search can contain missing or multiple registrations. The demo score does not apply to such records.

### Repeat on a disjoint sample

[Switch to 812 papers](docs/trial-links.html#replication) · [Inspect the recorded calls](docs/trial-replication.json) · [Review every eligible group](docs/replication-depth.csv)

**Question fixed before sending.** Can Savant reconstruct any complete group when each of the two smaller selections lacks at least one required paper? A complete group must contain every record sharing one NCT number in this sample, with at least three papers across both periods. Each method has five slots. A match on a subset gets no credit. The missing papers can differ between selections.

We queried Europe PMC in the order below with `TITLE_ABS:"TERM" AND ABSTRACT:"clinicaltrials.gov" AND SRC:MED AND FIRST_PDATE:[2015-01-01 TO 2025-12-31]`. We took the first 500 core results or all hits if fewer. The heart failure query used two cursor pages of 250 when the larger request failed. The fallback search of PubMed supplied no input. After selecting abstracts with a single distinct NCT, we removed PMIDs and registration numbers seen in the original 1,136 and kept one record per PMID. An added paper can share a registration with another added paper.

| Term | Hits | Read | One NCT | Added |
| ---- | ----: | ----: | ----: | ----: |
| heart failure | 2,068 | 500 | 372 | 370 |
| migraine | 476 | 476 | 328 | 319 |
| cardiac rehabilitation | 149 | 149 | 133 | 123 |

We kept 279 papers published through 2022 and 533 published from 2023 onward. The mask, ranking and group scoring were unchanged. The local comparison was fixed before this run. Of 13 eligible groups, only one was complete in the top 128. The expanded selection contained three complete groups. These counts measure the opportunity to recover a group.

**First attempt.** Savant saw all 812 papers in one request (191,967 input and 10,197 output tokens). The only proposal joined four reports (PMIDs [35659622](https://pubmed.ncbi.nlm.nih.gov/35659622/), [35902796](https://pubmed.ncbi.nlm.nih.gov/35902796/), [35130832](https://pubmed.ncbi.nlm.nih.gov/35130832/) and [34128999](https://pubmed.ncbi.nlm.nih.gov/34128999/)). All appeared by 2022 and cited [NCT04152083](https://clinicaltrials.gov/study/NCT04152083). The group failed the two-period rule. The remaining four slots were empty. We stopped there, so neither shortlist has a first-attempt score.

**Exploratory revision.** After that failure we changed the prompt and required five named fields, each with separate earlier and later lists. A blank answer uses two empty lists and an empty reason. The input records and their order remained byte-identical within each condition. The model saw no prior answers. We required at least one exact match in the full run to proceed to the two smaller inputs. The data had already informed this change, so this second attempt cannot count as an independent replication.

| Revised input | Available | Exact | Partial | Mixed | Invalid | Empty | Input / output tokens |
| ---- | ----: | ----: | ----: | ----: | ----: | ----: | ----: |
| All 812 | 13/13 | 0 | 1 | 1 | 3 | 0 | 191993 / 12881 |
| Top 128 | 1/13 | Not run | n/a | n/a | n/a | n/a | n/a |
| 64 + neighbors | 3/13 | Not run | n/a | n/a | n/a | n/a | n/a |
| Local TF-IDF | 13/13 | 0 | 1 | 4 | 0 | 0 | 0 / 0 |

The revised full run scored 0/5. We stopped before either shortlist. The local method scored 0/5. Neither run recovered an entire group beyond both shortlists.

Available means all the required papers were in the planned input. Each exact match earns one point. Registration numbers measure bibliographic linkage only. With visible numbers, use the local registration check first. Real papers can omit numbers, refer to multiple trials or cite a different trial.

Slot 03 links three papers citing NCT03096834. Savant linked the paper ranked 355 ([PMID 33402419](https://pubmed.ncbi.nlm.nih.gov/33402419/)) but missed the one ranked 34 ([PMID 33910942](https://pubmed.ncbi.nlm.nih.gov/33910942/)). In slots 01, 02 and 04, IDs 145, 254 and 212 belonged to the earlier period but were placed in the later list. All seven papers in slot 01 cited NCT04418765. The timing error and three omissions prevent an exact match. The local check can flag missing papers without changing the score. We kept the original answer format in the live tool because the revision did not improve exact matches.

Run from the project directory with Bun. The first two commands score the archived answers and compare the detailed CSV without downloading or submitting anything.

```sh
bun replication.mjs
bun replication.mjs --audit | cmp - docs/replication-depth.csv
```

With the original Europe PMC responses named `heart.json`, `headache.json` and `rehab.json` in a directory, use `bun replication.mjs PATH_TO_SNAPSHOTS`. Concatenate the heart pages in response order under the first page’s result list. This also checks both request plans, selected titles and the local baseline. The public archive omits raw abstracts. Later searches can return different results.


**More demos** · [Search 729 Python proposals](docs/before-the-question.html) · [84-second walkthrough](docs/discovery-tour.mp4) · [Offline Discovery Atlas](docs/discovery-atlas.html) · [Methods and submission kit](docs/competition.md)

Savant 1.4 read 17,550 synthetic records in one 3,815,474-token request. It connected an underground museum, a storage constraint and a mountain train. Open the Atlas to inspect the original lines and try nine retrieval methods. Download the HTML before opening it, or run `bun app.mjs` and visit [the Atlas](http://127.0.0.1:4387/atlas). No key is needed for this replay.

Try **Judge real evidence** in the Atlas. Decide whether four exact quotations justify action, then reveal the independent review. [Inspect the study](docs/competition.md#judge-the-evidence-yourself).

In Business Discovery, use Cross-domain Discovery to connect distinct fields and inspect where the analogy breaks. In a report with decision criteria, choose **Verify citation meaning** to preview a separate Savant request. Open **Discovery impact** for a local sensitivity check or a separate model review. Save the full interactive report to keep the results.

### Compare papers with no registration in the abstract

[Try question 11](docs/trial-links.html#registryAudit). Inspect the two source links under each method and choose **Check against PubMed**. In [the query paper](https://pubmed.ncbi.nlm.nih.gov/30353706/), the number comes from PubMed indexing. Savant proposed [one paper](https://pubmed.ncbi.nlm.nih.gov/30663898/) and [another](https://pubmed.ncbi.nlm.nih.gov/29158435/) with that same number. The 111-paper shortlist contained only one reference with it. Question 15 also required a reference outside that shortlist. Try question 9 for a case the local search matched and the full request missed.

In the first run, Savant matched 4 of the 10 answerable questions with 980 references (224,871 input tokens) and 2 with 111 references (29,657 input tokens). The closest two papers matched 3. Only six questions retained enough references in the shortlist. Neither initial Savant call nor the two-neighbor check suggested an incorrect number. See the repeat below for a different local rule that did.

**Selection.** On December 13, 2026 we searched PubMed for each of "heart failure", "migraine" and "cardiac rehabilitation" with the topic in [tiab] and the filters `"clinicaltrials.gov"[si] AND hasabstract AND 2015:2025[dp]`. We took up to 500 results per topic by relevance (500, 500, 317). Among 1,309 unique PMIDs, we kept reports with one distinct indexed NCT number. In 980 reference papers the title or abstract contained the matching number. In 172 potential questions neither field showed an NCT marker or the corresponding eight digits. We ordered PMIDs by SHA-256 of the JSON string and took one question per number until both quotas were full. Ten questions have at least two matching references. Five controls have fewer. This enriched sample includes commentaries and may include related records from earlier studies.

**Comparison.** All 15 questions shared a vocabulary of masked English words appearing in at least 10 of the 995 records. The model saw internal IDs and those words in order. The 111 references are the union of each question’s eight nearest references by TF-IDF cosine similarity, so one question can benefit from another’s shortlist. The local baseline uses its first two references. Each Savant request returned two IDs per question or two zeros. Only two different papers carrying the same number produce a suggestion. We scored that number against the question’s PubMed metadata. When available, check the index directly. Matching numbers alone cannot establish that participants overlap.

**Replay.** The [saved calls and query IDs](docs/registry-review.json) and [45 decisions](docs/registry-review.csv) contain no source abstracts. These commands rescore the saved calls without a network connection.

```sh
bun registry-study.mjs
bun registry-study.mjs --audit | cmp - docs/registry-review.csv
```

To check the frozen requests against PubMed, choose a new local folder and output path. The first command fetches the recorded PMIDs in 14 pages and writes public XML locally. The second rebuilds the requests without calling SubQ. Changes in PubMed metadata or extracted text can break the digest check.

```sh
uv run --no-project python pubmed-index.py --fetch registry-xml > registry-corpus.json
bun registry-study.mjs registry-corpus.json
```

**Your own search.** Open **Trace a missing registration** under the literature results when at least one paper lacks a number and 9 to 1,999 papers each show one. Choose a paper, review the nearest two and inspect the masked text. Check the cost before sending either the closest eight or all eligible references. This interactive mode uses a single question and recalculates the vocabulary for your collection. It can withhold a local suggestion for a tie. Exported suggestions remain unverified and leave the source entries intact.

### Repeat the registration check

[Open the two attempts](docs/trial-links.html#registryAudit). Choose **Q11**. Expand the ranks under **Savant · all 980** to compare the titles. Choose **Check against PubMed**, then switch the local cutoff from 16 to 17. The second paper enters the ranking. Try Q15 at 9 and 10, then try Q9, where the two nearest papers already agree. The slider shows whether the evidence is available. Changing it makes no model calls.

We repeated both requests once after seeing the first comparison, holding each request body fixed. The [record](docs/registry-repeat.json) includes the stop rule, input digests, usage, elapsed time and answers. These are the same questions, so the repeat measures consistency. It does not test generalization. The research workspace only sends a single question at a time.

| Method | Attempt | Matches | Wrong | Withheld |
| ---- | ---- | ---- | ---- | ---- |
| Nearest two | Local | 3 | 0 | 12 |
| First repeated number in eight | Local | 5 | 4 | 6 |
| Savant, 980 references | 1 | 4 | 0 | 11 |
| Savant, 980 references | 2 | 4 | 0 | 11 |
| Savant, 111 references | 1 | 2 | 0 | 13 |
| Savant, 111 references | 2 | 3 | 0 | 12 |

The full requests both recovered Q7, Q8 and Q11. The fourth match changed from Q15 to Q12. Both full requests selected the same two Q11 references at ranks 1 and 17. The shortlist matched Q7 and Q8 both times and added Q12 on the repeat. The two inputs contained 224,871 and 29,657 tokens respectively on each attempt. A deeper local search could make the Q11 pair available. We did not measure whether Savant would then select it.

We added the first-repeat comparison after the initial measurement. It scans eight neighbors in similarity order and proposes the first number carried by two distinct papers. This uses reference metadata during selection, while Savant selects without the numbers. Its four wrong suggestions are Q1, Q2, Q11 and Q15. We count both an absent pair and a disagreement between the two numbers as withheld. [All 90 rows, including reference ranks](docs/registry-repeat.csv).

```sh
bun registry-study.mjs --repeat | cmp - docs/registry-repeat.csv
# Optional check after rebuilding registry-corpus.json above
bun registry-study.mjs --repeat registry-corpus.json | cmp - docs/registry-repeat.csv
```

### Compare search strategies on new papers

[Open the comparison](docs/trial-links.html#registryCross) and reveal the indexed number. Each card shows the papers Savant chose, ranked by similarity to the question paper. The slider changes which references you can see. It never requests a new answer.

We collected up to 500 PubMed records per topic by relevance for type 2 diabetes, asthma, osteoarthritis and glaucoma. We restricted the search to 2015–2025, abstracts and a ClinicalTrials.gov identifier in the PubMed index. The four lists yielded 1,829 distinct PMIDs. We excluded 277 records that shared a PMID or an indexed NCT number with any of the three previous samples. Among the remaining records, 990 abstracts or titles contained their single indexed number and 358 lacked a visible number. From the latter, we selected ten questions with at least two matching references and five with fewer than two. We took one question per registration in hashed PMID order before ranking the references.

We sent three requests in parallel with the same 15 questions. Only the 115-paper answer was saved. The initial 990- and 92-paper attempts have no saved response or usage. In a separate follow-up we sent each missing request once more with its original request hash. Both follow-up connections were interrupted. The archive records all four missing responses. We removed numbers and rare terms, keeping words that appeared in at least ten of the 1,005 papers. Savant received only masked text and local IDs. The shortlists pool selections across questions, so a reference selected for one question can help answer another.

- The eight nearest papers per question by TF-IDF cosine similarity yielded 115 unique references. Five of ten answerable questions had two matching papers in their own top eight. Pooling the lists raised this to six.
- The paired search ranks papers by both TF-IDF and BM25. Each rank contributes `1 / (60 + rank)`, starting at rank one. Using only the reference registrations, we sum the scores of the two highest ranked distinct papers per trial and keep the four best pairs per question. All ten questions had a matching pair in their own eight references, even before pooling the lists into 92 papers.

| Method | Matches | Wrong numbers | Withheld | Input tokens |
| ---- | ---- | ---- | ---- | ---- |
| Savant with all references | N/A | N/A | N/A | Unavailable |
| Savant with eight nearest per question | 2 | 1 | 12 | 28,312 |
| Savant with four pairs per question | N/A | N/A | N/A | Unavailable |
| Two nearest papers | 1 | 0 | 14 | Local |
| First pair without review | 6 | 9 | 0 | Local |

In the app, open **Trace a missing registration** in the literature workspace. Choose **Up to four trial pairs**, then expand **Check the proposed pairs** to review the selection locally. The workspace compares one question at a time, so its vocabulary and rankings can differ from this batch.

A proposal needs two papers with the same registration. We withhold it when the model declines or the two numbers disagree. The five controls can only yield a wrong number or a withheld answer. This is a small sample selected for this task, with an incomplete model comparison. Missing responses are unscored. The paired search uses additional metadata locally. A shared registration cannot establish that two papers report the same participants.

**Does search coverage hold up beyond the 15 questions?** We ran a separate local check on all 320 remaining question papers whose registrations differed from those 15. We recomputed the vocabulary for this set and the same 990 references. Just 21 questions had two matching references available. The nearest eight kept both for 14 questions. Trial pairs kept both for those 14 and three more. Four still lacked a pair in either shortlist. Automatically trusting the first pair would suggest a wrong number for 306 of the 320 papers. These counts measure retrieval and a local rule. We did not send these questions to Savant. [Inspect the 320 rows](docs/registry-coverage.csv).

[Review all 75 decisions](docs/registry-cross.csv) · [Inspect the request hashes, answers and PMID lists](docs/registry-cross.json)

```bash
bun registry-cross.mjs | cmp - docs/registry-cross.csv
# Optional network check using the saved PubMed lists and a new directory
uv run --no-project python pubmed-index.py --cross --fetch cross-xml > cross-corpus.json
bun registry-cross.mjs cross-corpus.json | cmp - docs/registry-cross.csv
bun registry-cross.mjs --remaining cross-corpus.json | cmp - docs/registry-coverage.csv
# Also rebuild the exclusions with the earlier corpus from the steps above
bun registry-cross.mjs cross-corpus.json registry-corpus.json | cmp - docs/registry-cross.csv
```

The network check downloads PubMed records without calling Savant. Later changes to the indexed records can cause the input check to fail.

### Test what survives a shorter search

[Try nine masked questions](docs/trial-links.html#thirdReview). Start with Q5. Decide whether to accept the two nearest papers. Reveal the indexed number and move the slider to rank 29. The top eight for Q5 include just one matching paper. Q9 contributes another to the combined input. Follow the PMID links to see which paper came from which search. The slider changes local coverage without requesting a new answer.

**Sample.** On 13 December 2026 we searched PubMed for chronic kidney disease, psoriasis, hearing loss and obesity. We used each quoted phrase in title or abstract, a ClinicalTrials.gov accession, an abstract and a publication date from 2015 through 2025. We kept up to 500 records per topic in relevance order. We removed 106 of 1,745 unique records sharing a PMID or registration with the previous collections. Related publications could remain under other identifiers. The archive contains the ordered search IDs and exclusion lists.

**Question selection.** We required one indexed NCT number and separated references with an explicit number from questions without it in the title or abstract. In PMID hash order we took one question per registration until we had six with at least two matching references and three controls with fewer. Savant 1.4 saw common words and local IDs. The scorer used the held-out numbers. The four-pair selector used the reference numbers locally to group distinct papers after combining BM25 and TF-IDF ranks. The reference numbers were hidden from Savant.

**Stopping rule.** We fixed the questions, input hashes and stopping rule before sending. A usable answer for each question and at least one correct full-input match beyond the two closest papers allowed one call per shortlist. Each call used all nine questions. Combining their lists yielded 64 unique papers for the top eight and 59 for four pairs. The two local comparisons take the first two nearest papers or the first ranked pair for each question separately.

| Method | Correct | Wrong number | Withheld | Invalid |
| ---- | ---- | ---- | ---- | ---- |
| Savant with all 1,099 references | 1 | 0 | 8 | 0 |
| Savant with 64 nearest results | 3 | 0 | 6 | 0 |
| Savant with 59 pair-ranked results | 3 | 0 | 6 | 0 |
| Two nearest papers locally | 2 | 0 | 7 | 0 |
| First ranked pair locally | 5 | 4 | 0 | 0 |

All three model inputs contained enough evidence for all six answerable questions. The full run recovered Q7. Both shortlists recovered it, too. The 59-paper arm used a different correct pair. In Q5, pooling repaired a selection gap, but neither shortlist response identified the correct pair. Adding papers and choosing the right two are separate problems.

A correct answer requires two different references sharing the question's indexed number. A shared but incorrect number counts as wrong. Two different numbers or an explicit abstention count as withheld. Controls can expose false suggestions, but cannot earn a match. Missing answers and runs without a usable response are separate. This small, deliberately balanced exercise tests registration recovery. It cannot establish a clinical result, participant overlap or a general advantage over retrieval.

**Reproduce offline.** The [CSV](docs/registry-third.csv) has 45 rows covering nine questions and five methods. It separates eligibility, matches before and after pooling, retention of the exact correct full-input citations and the submitted answer. A blank exact-pair flag means the full run supplied no correct pair for that question. The [archive](docs/registry-third.json) contains the plan, responses, token counts and local rankings.

```sh
bun registry-third.mjs | cmp - docs/registry-third.csv
```

To reconstruct the inputs, choose an unused folder and run the commands below. The first command contacts PubMed for the frozen IDs. Changed metadata will stop verification. An optional second argument to the scorer is the previous comparison's reconstructed corpus. No command below calls a model.

```sh
python3 pubmed-index.py --third --fetch fresh-pubmed > fresh-records.json
bun registry-third.mjs fresh-records.json | cmp - docs/registry-third.csv
```

**Apply this to your papers.** In Drug Discovery expand **Trace a missing registration**. Check how many numbers have two distinct publications in the selected input. If there are none, the app offers no send action. For a Savant suggestion, expand **Could a shorter list preserve this lead?** to compare the exact citations with potential substitutes. The JSON download preserves these checks. Your paper's true registration remains unverified.

### Trace a missing registration

[Open slot 05](docs/trial-links.html#missingNumber) and check the withheld number. [Try the second collection](docs/trial-links.html#anotherNumber), then [inspect a false match](docs/trial-links.html#checkAgreement). The last example shows why agreement can mislead. Both methods relied on PMID 29246188. Neither recovered the number on PMID 33087100.

**In your search.** For a group that includes a paper without an NCT number, expand **Missing registration**. Check the linked reports and the registry. The first list contains other members of this proposal. The second comes from all eligible papers, even when only a subset went to Savant. Check which sources appear in both lists. Mark the follow-up and save the group JSON. The suggestions and your decision stay separate from the original numbers. They never feed later suggestions or merge records.

**Recorded comparison.** We examined the saved results before designing this check. Every record here had a known number. We withheld one at a time, keeping the original masked-text rankings and proposals fixed. A group can suggest a number only when at least two other papers remain and all have the same single number. The comparison uses the closest two other papers by positive cosine similarity over masked TF-IDF terms, with the same agreement rule. It abstains if the second and third scores tie within 1e-10. Scores below count papers in valid proposals, including incomplete and mixed groups. Invalid and empty slots offer no suggestions. The 812-paper model row uses the exploratory second attempt. Its two shortlist requests never ran.

| Papers | Proposal source | Checked | Group matched / wrong / abstained | Two neighbors on same papers |
| ----: | ---- | ----: | ---- | ---- |
| 1,136 | Savant full | 11 | 6 / 1 / 4 | 7 / 1 / 3 |
| 1,136 | Savant top 128 | 16 | 3 / 1 / 12 | 11 / 2 / 3 |
| 1,136 | Savant expanded | 17 | 12 / 1 / 4 | 15 / 1 / 1 |
| 1,136 | Reciprocal neighbors | 16 | 10 / 0 / 6 | 10 / 0 / 6 |
| 812 | Savant full | 6 | 3 / 0 / 3 | 0 / 1 / 5 |
| 812 | Reciprocal neighbors | 25 | 4 / 0 / 21 | 4 / 2 / 19 |

**Coverage matters.** The two full Savant runs cover only 11 and 6 papers respectively. Among papers in groups of at least three spanning both periods, those proposals recovered 6/83 and 3/58 numbers. Running the two-neighbor check everywhere recovered 32/83 and 19/58. Across all 1,136 papers it matched 58, missed 34 and abstained on 1,044. Across 812 it matched 48, missed 23 and abstained on 741. Different methods can propose the same paper. The 91 checks on proposals are repeated observations. They do not estimate accuracy for papers published without registration numbers or establish participant overlap. The original complete-group scores remain unchanged.

[All 1,948 neighbor checks and 91 proposal checks](docs/reference-check.csv) · [Frozen neighbor positions](docs/reference-pairs.json). The CSV uses blank group fields on neighbor-only rows and `skip` for abstentions. Rebuild the neighbor positions from the masked term counts and compare all outputs offline.

```sh
bun seed-study.mjs --verify
bun seed-study.mjs --references | cmp - docs/reference-check.csv
```

### Search without a starting paper

Reveal the numbers in [All 1,136 → 05](docs/trial-links.html#trialGroups). Choose **Search without a starting paper**. Switch between two, three and eight neighbors. In the app, open the same control under the literature group preview to browse your own results by rank. The buttons jump to the first five disjoint proposals. This runs locally.

We added this comparison after inspecting the results. Each paper takes a turn as the starting point. Combine it with any two of its nearest positive TF-IDF matches, retaining sets spanning both periods. Rank by average cosine similarity to the starting paper, breaking ties by input order. Keep the first occurrence of each unordered triple. Skip previously used papers when filling five slots. Separately count the first 128 distinct papers in ranked order, starting paper first, then its closer match. The final set can be cut short. Only then check registration numbers.

| Papers | Neighbors | Candidate triples | Complete three-paper groups anywhere in list | Complete groups among five suggestions | Rank of NCT03589703 |
| ----: | ----: | ----: | ----: | ----: | ---- |
| 1,136 | 2 | 657 | 5/13 | 0/5 | Absent |
| 1,136 | 3 | 2,014 | 7/13 | 0/5 | 496 |
| 1,136 | 8 | 19,036 | 10/13 | 0/5 | 2,110 |
| 812 | 2 | 319 | 3/5 | 0/5 | Outside sample |
| 812 | 3 | 952 | 3/5 | 0/5 | Outside sample |
| 812 | 8 | 8,968 | 3/5 | 0/5 | Outside sample |

This local method can only recover groups of three. The samples include 22 and 13 eligible groups of all sizes. Increasing the number of neighbors can push a relevant triple down the list. The original reciprocal-neighbor method can return larger groups and scored 1/5 and 0/5. Savant with the full input scored 2/5 and 0/5. The featured case illustrates a difference in review effort, with no general advantage established.

[Check every registration](docs/triple-search.csv). A blank rank means no exact triple. The last column is the original full-input Savant slot for an exact match, if any. To reconstruct the local results from frozen word counts and compare the CSV:

```sh
bun seed-study.mjs --verify
bun seed-study.mjs --triples | cmp - docs/triple-search.csv
```

### Search from one known paper

[Open the original group](docs/trial-links.html#trialGroups), reveal the registration numbers in **All 1,136 → 05** and choose **Start with one known paper**. Change the starting PMID to see the ranks change. Try all three.

| Starting paper | Rank in the original list | Neighbors needed for both other papers | Rank of this paper when searching from the other two |
| ---- | ----: | ----: | ----: |
| [40152243](https://pubmed.ncbi.nlm.nih.gov/40152243/) | 233 | 3 | 1 |
| [31959226](https://pubmed.ncbi.nlm.nih.gov/31959226/) | 266 | 64 | 2 |
| [41170529](https://pubmed.ncbi.nlm.nih.gov/41170529/) | 946 | 51 | 7 |

The first list ranked the entire collection by each paper’s closest match across publication periods. Neither 128-paper selection contained any of these three. The new search gives the reviewer one known member for free, then ranks every other paper by TF-IDF cosine similarity to it, across both periods. That clue changes the task. The three papers are easy to retrieve from some starting points. Savant proposed the set without being given any of the three as a starting point.

**How often would this work?** We tried every member of all 35 eligible registrations, including groups that no method proposed. We used the same masked vocabulary and kept the collection fixed. A success means every other member is in the specified range. It does not mean a reviewer would identify the group among the results.

| Sample | Starting papers | Top 8 | Top 128 | At least one start works at 8 | Every start works at 8 |
| ---- | ----: | ----: | ----: | ----: | ----: |
| Original | 83 | 34 | 69 | 14/22 groups | 8/22 groups |
| Replication | 58 | 15 | 58 | 7/13 groups | 2/13 groups |

For the reverse check we removed the starting paper from the clues and ranked it against every other nonmember by mean similarity to the remaining members. It came first in 50/83 and 28/58 cases. In both directions scores within 1e-10 of the leading score at a rank share that rank. Zero similarity is unranked. The first paper in collection order wins an exact tie for the single suggestion.

**Can similarity tell us when to stop looking?** We flagged a candidate if its mean similarity to the group exceeded the weakest member’s mean similarity to the other members by more than 1e-10. Even with the entire group present, that rule flagged 16/22 and 10/13 groups. When one paper was hidden it flagged 63 and 51 candidates, of which 42 and 25 respectively returned the hidden paper. We did not use this rule to make decisions in the app. These checks use known memberships after the original experiments. They do not measure a new Savant run.

**Recalculate offline.** Run these commands from the extracted project directory with Bun. No key or network is required.

```sh
bun seed-study.mjs --verify
bun seed-study.mjs | cmp - docs/seed-ranks.csv
```

The first command uses [term counts](docs/term-counts.json) to reconstruct the rankings, check the three input selections and local suggestions, then recalculate all 141 starting points and 23 proposal checks. The second compares the [per-paper audit](docs/seed-ranks.csv) with the [recorded ranks](docs/seed-ranks.json). Each count row alternates numeric term IDs and frequencies in the original collection order. Term IDs are local to each sample. The counts omit word order and cannot reconstruct the prompts or rerun Savant. To regenerate them from the original Europe PMC snapshots, use `bun seed-study.mjs --counts ORIGINAL_DIR REPLICATION_DIR`. Use `--build` with the same directories to regenerate the ranks from the original text.

**Use your own search.** In the literature group preview, open **Start with one known paper · local search**. Pick a title to see the first eight matches, then choose **Search from here** on any result. In a proposed group, choose **Search from paper** to see how far you would have to look for the others. The search uses all eligible records, even those outside the send selection. Following a link to the original paper opens the publisher or database.

### Check one more paper

**Would you add the fourth title?** Try [1,136 papers, slot 05](docs/trial-links.html#trialGroups) and [812 papers, slot 03](docs/trial-links.html#replication). Pick **Add and check** or **Keep original and check** before revealing registration numbers. The viewer leaves the saved scores unchanged. The first film shows the original comparison. This optional check came later.

On the 812-paper sample Savant put the papers ranked 33, 54 and 355 together. The local check pointed to [rank 34](https://pubmed.ncbi.nlm.nih.gov/33910942/). The four records cite NCT03096834. The model alone earned zero for this incomplete set. The same operation on slot 05 of the original study would introduce a different registration into a complete group. Neither a close textual match nor a shared number establishes participant overlap.

We chose this check after examining the two runs. For each valid proposal, including the local baseline, we scored **all** papers outside that proposal in the same sample. This gives even the shortlist methods a second look at the full collection. Only the masked words entered the ranking. We used the mean cosine similarity to all members, using log term frequencies, inverse document frequencies and unit vectors. The first highest positive score in collection order wins. Zero overlap yields no suggestion. A paper can be a candidate for multiple proposals. We looked up registration numbers only after selection.

| If every candidate were added | 1,136 papers | 812 papers |
| ---- | ----: | ----: |
| Filled the last gap | 0 | 1 |
| Matched but still incomplete | 2 | 1 |
| Added a different number to a partial set | 1 | 0 |
| Lost an exact match | 7 | 0 |
| Already mixed | 6 | 5 |
| Valid proposals | 16 | 7 |

The table counts proposals, so methods can repeat a group. Only five proposals started with one number and incomplete membership. These descriptive results do not estimate performance on new searches. Invalid, empty and unsent slots have no group to expand. See the [per-proposal audit](docs/next-paper.csv) and [candidate archive](docs/next-paper.json).

Use `bun next-paper.mjs | cmp - docs/next-paper.csv` to verify outcomes offline. To rerank from the original Europe PMC files, run `bun next-paper.mjs --build ORIGINAL_DIR REPLICATION_DIR` with both sets of snapshots described above. The public archive omits the raw abstracts.

In your own group results, expand **Check one more paper locally**. The suggestion can come from outside the selection sent to Savant. When the same paper is already in the registration list, count it only once. Save your decision in the group JSON. The extra paper stays separate from the proposed group. No new request runs.

### Review objections across two collections

Try the [recorded review](http://127.0.0.1:4387/?demo=objections) after starting `bun app.mjs`. Decide whether you would rely on the claim, then read the replies and decide again. Choose **Skip** to go straight to the replies. The first choice locks when you reveal the replies. The second locks before either source is identified. A changed choice records your reaction to all the replies you saw. We cannot attribute it to one method.

Both methods sometimes select the same reply. Otherwise the two suggestions appear in random order. Choose a reply, both, neither or unsure. Your choice reveals the methods and the original pairing. After five votes, change the number of hits to see how many original replies the keyword search retained. The cards use editorial summaries. The recorded rankings use the complete records.

To use your files, choose **Business Discovery** in live mode. Select one file per claim or reply. Open **Find objections across two collections**. Enter a shared path fragment such as `proposals/`. The match ignores case. Check the two counts because every other selected file becomes a possible reply.

With at least five claims you can select **Choose at most one claim from each fifth of the list**. Each group of claims draws from the entire collection of possible replies in the same request. This lets you sample positions across the list. It cannot ensure variety in topic or quality. The app drops suggestions from the wrong group. Leave this off to let Savant choose freely.

Choose **Find objections** and review the request. One approved call sends numbered texts from both groups to Savant. File paths and the filter stay local, but the texts may themselves contain identifying information. Canceling after sending may still incur charges. The app does not retry automatically.

Savant can suggest up to five pairs. Check the reasoning yourself. The app verifies the file numbers and removes repeated or invalid selections. It uses the claim as a local BM25 query, ranks files by their best passage of up to 1,200 characters and reports ranks through eighth place. Save the CSV for the list numbers, ranks, votes and decisions for reviewed pairs only. A skipped decision leaves a blank cell. The file omits paths and source text.

After voting on all the pairs, change the BM25 cutoff to see which Savant suggestions you accepted outside the first one, two, four or eight results. This includes votes for both replies. The control only recounts files in the browser. A changed decision may reflect either reply.

Once you finish voting, open **Can Savant find each side again?** Choose **Find replies from claims** to send the nominated claims with every reply. Choose **Find claims from replies** to send the nominated replies with every claim. Each direction has a separate confirmation and may incur a charge. The numbered texts go to Savant. The original pairings, paths and your votes stay local. Open a pair to read an alternative. Both checks use the same model, so agreement tells you whether the selection repeats. You still need to judge the argument. Canceling does not trigger a retry.

[Try the saved two-way check](http://127.0.0.1:4387/?demo=objections#mirror). Pick a reply before revealing the original and compare the full archive with a search for each claim. The demo uses recorded responses and sends nothing to Savant.

Save your votes before running **Find objections** again. Each confirmed run sends the selection again and can incur charges. On success it replaces the review. Finish voting to compare the new suggestions with the previous successful run. The tab keeps the previous numeric pairs and a local digest of the input, paths and language. Changing the selection or grouping clears the comparison. A shared pair means Savant repeated it. Check its substance yourself.

[Compare recorded pairs](http://127.0.0.1:4387/?demo=objections#delta). Each column shows original debate matches. The numbers identify a claim and reply in the original order. “Unavailable” means the reply fell outside the second pool, even after combining search hits from all claims. Use **Compare identical inputs** to check repeatability.

[Replay the order experiment](http://127.0.0.1:4387/?demo=objections#claimOrder) to see where Savant chose claims in three orders. Change the search depth to count which original replies would be available in a shared pool. This replay is separate from your own sources and decisions.

### Follow a single quotation

In the live workspace, open **Context dependency · input coverage → Could one clue lead to the others?** Choose a starting quotation and run the local search. BM25 uses only that text and excludes its source group. Inspect the ranks of the other quotations and expand uncited files to check whether a shared term is meaningful. Enable **Follow the first two matches with two more searches** to reuse the first two matching passages as queries. Those files keep their positions. Starting at rank three, each new query and the original query contribute one new file per round. Expand a quotation to inspect the passage that led to it. The search uses the available analysis input, which can be limited to excerpts. No additional Savant call is made.

Try the same method offline in the Atlas under **729 real Python proposals**. Choose a link, adjust the file cutoff and compare the selected link with all 41 documented relationships. The recorded Savant runs below the slider used no starting proposal. Changing the cutoff does not change those answers.

For a separate model-directed test, open **Public test**. Select a pair to track, then reveal the two searches. Savant wrote the search queries before you chose a pair. Inspect both the missing sources and the actual answer. The three recorded orders, queries, usage and selected proposal IDs are included in the replay download. This test only uses the public Python archive.

### Test a finding by removing evidence

In a report with explicit confirmation and rejection criteria and at least two source groups, open **Discovery impact → Would Savant change its conclusion?** In **Trace the discovery**, you can also uncheck a group and choose **Check the effect with Savant** to preselect it.

1. Review the first request. It includes all cited quotations, even those you unchecked, so you have a baseline. Approve the cost to run it.
2. Select a group to omit. Inspect the new list of quotations and confirm the second call separately. Multiple paths can belong to one group, including language variants, identical long passages or records with matching identifiers.
3. Compare the verdicts. Expand **Check the input** on each side to match its local quotation numbers to file paths and lines. An unresolved verdict means the remaining text did not meet either criterion. Model variation can also change the answer.

Each request includes the claim, criteria and that set of quotations. Earlier verdicts, file path metadata and review notes stay local. Text in any field can still reveal sensitive information. This checks the cited passages only. It does not rerun discovery or change your original ratings. Save the full HTML to reopen completed comparisons without another request.

### Try the evidence in 90 seconds

1. In the offline Atlas, remove the museum’s storage constraint. The local check identifies the missing premise. Switch between the known problem and the general discovery instruction.
2. Inspect the 5,400-record runs. One request and ID-based recovery both found all three reference groups. Excerpt merging returned nine exact quotes but no complete group. Expand the simple-filter test to see why the synthetic ledger is unusually easy to compress.

   In a separate replay with a distinct administrative note on every record, both routes recovered 3/3 groups and 9/9 exact quotes. One request took 57.5 s (estimated $0.1294). Three sequential selections plus one merge took 106.7 s ($0.1312 estimated). See docs/discovery-noise.json. The clue records still have an extra line and the order is fixed. A single trial cannot establish a general speed or accuracy advantage.

   Open the record-length control to compare nine local selectors across seeds 17, 43 and 101. Run `bun atlas-demo.mjs` to rebuild the table offline. Each size class has one reference and 599 controls. The seed changes clue locations and control wording. This tests input retention only. Savant recovered all three groups in each of the three full-input runs (27/27 exact citations across runs). See docs/discovery-balanced.json. These are the same nine facts across three placements, with stylistically repetitive controls. This does not measure general discovery accuracy.
3. In the Birch example, remove the restriction and inspect all three recorded answers. Select the permission scenario to see how the decision changes. This variant also reverses source order and includes a distractor.

The replay uses saved outputs. The 17,550-record run has no same-size peer comparison. Search coverage measures access to clues. A complete reference group does not establish that the proposed idea works.

### Other ways to explore

- [Discovery Replay](http://127.0.0.1:4387/demo) replays a recorded Savant call across 17,550 synthetic records. Open [the standalone copy](docs/replay.html) offline. Removing a citation tests the completeness of that chain locally.
- [Context Ablation Lab](http://127.0.0.1:4387/methodology) separates recorded model responses from local input checks. Inspect three query sets across 729 Python proposals and five synthetic conditions. Download the measurements as JSON.
- [Workspace](http://127.0.0.1:4387/app) keeps your documents separate from [benchmarks](http://127.0.0.1:4387/benchmark). Choose Missing Questions to search for the exact wording of a new question, Second Chances to prepare a pilot review, or Assumption Drift to revisit a decision. Under Context Advantage, scan twice in the same tab to see changed citations in Discovery Inbox. Year counts reflect current file metadata. Selecting a year changes the local selection. Preparing a review never sends files.
- [Guided discovery](http://127.0.0.1:4387/?demo=discover) starts with a scripted example. Choose Run example to inspect the evidence. Exported briefs can contain paths and quotations.
- [Python design archive](http://127.0.0.1:4387/study) lets you challenge a saved hypothesis against public proposals.
- [Birch decision study](http://127.0.0.1:4387/?benchmark#birch) compares eleven saved Savant calls and twelve CLI responses from GPT-6.3 Astra and Claude Opus 5.5 on a synthetic 512-record task. [Screenshot](docs/birch-demo.png) · [Measurements](docs/decision-runs.json)

Both full runs cited all four facts and found the Saturday restriction. Removing the license changed the answer to unknown. The 128K ranked extract reached the same decision with three facts, missing the link between the pier and the equipment. Keyword, query expansion, latent semantic search and opening excerpts omitted all four facts. This deliberately difficult example tests evidence coverage on one task. It cannot establish general superiority. Ranked budgets are estimates and actual token usage varies. Run `bun decision-study.mjs` to check input hashes and rescore published responses offline.

All three models cited 4/4 twice on full input. Astra withheld judgment when the ranked extracts omitted the equipment link. Opus and Savant returned blocked. Removing frequent lines retained all four facts in just four records. Savant cited three, the others four. Reversing the archive, authorizing R7 and adding an R8 distraction produced three correct decisions. Savant appended commentary to quotes (0/4), then scored 4/4 with stricter copying instructions. This follow-up is separate from the matched runs. CLI and API system messages and output controls differ. The archive study below tests scale on Savant only.

Discovery Radar compares manual scans in the current tab. Selection changes can appear as additions or removals. Time Machine uses explicit date metadata and excludes undated notes while filtering. It reads current file contents, including any later edits. Fresh focused reviews bypass saved results and cannot resume after a reload.

One local workspace for evidence-based discovery. Double-click **Serendipity.command** on macOS or run `bun app.mjs` and open [the workspace](http://127.0.0.1:4387/). Keep the server running while using the app.

| Field | Question |
| ---- | ---- |
| Business Discovery | Which business decision changes when evidence is combined? |
| Patent Discovery | What product feature could address a gap, and what prior art needs review? |
| Drug Discovery | Which targets named in the literature have conflicting human evidence? |

1. Choose a field in the workspace for your own files. **Demos** opens a separate tab with synthetic examples and a public archive comparison.
2. Choose files, a folder or an Obsidian vault (at least two UTF-8 notes, 1 GB selected per run). Review the file contents before consenting. The folder size limit applies to selected source files only.
3. Choose a hypothesis count from the available options (up to 200). Small runs send the entire collection once for planning and once per hypothesis. Large runs use the batch process below. Download your report before changing fields or reloading. Enable **Save progress in this browser** before running if you want to resume after a reload.

For live use, configure SUBQ_API_KEY or the macOS Keychain entry described below. Never upload confidential inventions, private patient records or unlicensed material. Research outputs are hypotheses. Check the source and seek appropriate professional review before acting.

### Explore the archive

Open [Second Chances](http://127.0.0.1:4399/?demo=chances) on port 4399 or append `?demo=chances` to your running server. Select Japanese before running the offline example for Japanese answers. The [saved sample](docs/second-chances-ja.html) works without a server. The example uses synthetic notes. The [archive study](docs/second-chances.html) is a separate public-data exercise.

[Compare four Japanese answers](docs/four-modes-ja.html) from four live Savant runs using the same three fictional ferry records. The original English citations appear under each finding. In Discovery Map select the operations record to see how a limit on deployment can support a claim about uncertainty.

Use the analysis menu to explore past decisions, trends, unexpected connections, contradictions, blind spots, general questions, education, technology or research. Second Chances checks that two cited passages from different sources contain ordered years. Verify what those dates refer to. Open a hypothesis map to inspect supporting and opposing quotes. Removing a source previews the remaining citations locally. A fresh assessment requires a separate approved run.

For a focused comparison, keep the same question and files. Run each method separately and export the session table as CSV. Single-batch controls use the top eight files by keyword or TF-IDF, or the first 1,200 characters per file. A multi-batch run uses staged extraction. Review each estimate before sending. After two methods finish, expand **Compare cited passages**. Each row identifies a path, line and quotation from an accepted result. The table separates omitted files, passages outside a selected excerpt and text that was available but uncited. The CSV contains source paths and quotes. The latest run replaces the same method, and a different completed question, collection, language or mode starts a new comparison. This table measures input coverage of observed citations, not accuracy or recall against independent ground truth.

Open **Which files omit a phrase?** to compare wording across files. In the ferry example, check “approved” in files containing “ferry”. One of the two files says there is no approved access point. Read the line before drawing conclusions. For reduced inputs, a missing phrase means only that the available excerpts lack the wording.

With live files, choose **Prepare a Savant meaning check** to draft a question about paraphrases, denials and pending decisions. Read the draft and verify the current file selection. **Check missing links** shows a confirmation before sending. Each batch returns up to 16 candidate passages. A missing result cannot establish absence. In a synthetic replay, none of three ferry records contained “approved”, yet Savant identified a revocation and treated both the earlier grant and later application as inconclusive for current authorization.

Under a citation in **Source connections**, choose **Read surrounding text**. The highlighted phrase and up to about 480 characters on either side come from the original analysis input. That input may be an excerpt. No file is reopened and no data is sent. Ambiguous locations stay closed. Saved HTML reports omit this control and the extra text.

In a report with local analysis inputs, open **Context dependency · input coverage**, enter a query and choose **Check citation coverage locally**. Move the BM25 slider to change how many matching passages survive. Open **Citation ranks** to see the exact source and line. Only one passage per file can qualify, so a cited file may rank highly while the quote itself is missing. The next citation rank shows how far to raise the limit. Choose **Check all available text from the same ranked files** to recover quotes outside the winning passages without changing file order. For a batched run only the available extracts are checked. Both controls run locally without requesting a new model answer.

### Discovery Network

In a report with multiple hypotheses, open **Discovery Network**. Pick two hypotheses to trace a shortest path across shared files. The path controls appear when at least two hypotheses cite the same file. This includes hypotheses hidden by search or filters. Inspect the two quotations for each step. The same line and quotation can support one claim and challenge another. That is a reason to read both claims, not proof of a contradiction.

[Try the saved Japanese ferry report](docs/four-modes-ja.html#network). Trace #4 to #3. Remove Operations/2026.md and look for the alternate route via Engineering/2025.md. Remove that file too, then restore both. Switch to supporting citations only to see which connections depend on opposing evidence. All these actions are local. They change the links on screen and leave the original analysis intact.

Expand **Fewest files needed to break this connection** to see a smallest set of files whose removal disconnects the selected hypotheses. Test the set and restore files one at a time. This is a count of file paths. Duplicated evidence in different files can make the count look stronger than the underlying support.

### Beyond Search

Before analysis, open **What would you search for?** Enter up to three guesses, one per field. Your browser takes a copy at the start of the run. It ignores blank fields and exact duplicates, then numbers the remaining searches in order. These guesses stay out of model requests, saved progress and report downloads. They are separate from **Question or idea**, which does go to Savant.

Choose **Preview search locally** to see which selected files make the top eight before you send anything. No API key is required. Switch to 32, 128 or all matches and inspect the files below the cutoff. Each file counts once across searches. The line number marks the start of a matching passage, not necessarily the exact word. Files with no matching terms may still be relevant.

For large collections, the preview ranks each batch separately and keeps the best rank per file and search. The final comparison can differ when analysis uses extracts. Changing your selection or searches clears the preview. Preview limits do not change the eight results used in the report.

Select **Review search hits before seeing the report** to decide in two passes. [Try the offline example](http://127.0.0.1:4387/?demo=business#first) and choose **Run analysis**. You see the model’s claim and the verified quotes found by your searches. Only findings with all citations verified and both found and missed quotes qualify. Lock the first choices for all qualifying findings before reading the additional quotes. You can mark one newly revealed quote as pivotal for each decision. Opening the report early keeps only completed comparisons. Scope `first` records this path.

After the reveal, expand **Opposing quotes outside every original search** in **Beyond Search**. Each verified quote appears once, with the numbers of the hypotheses it challenges. The list distinguishes a missing file from a missed passage inside a file that search returned. Choose **Trace this quote** to see where the same passage supports another claim. This check covers citations in your report, so it cannot find objections the model never cited.

In **Decision changes**, you can later record which choice the evidence supported. The summary separates corrections, reversals and holds. These are your own assessments. Unknown outcomes are left out of the totals. If you enter any outcomes, the CSV gains two columns and leaves unchecked rows blank in those columns. Save full HTML to reopen the comparisons.

Under **Your searches before this run**, each query gets its own top eight BM25 passages, at most one per file. The panel uses the actual analysis input, including any limits from earlier selection or batch extraction. On large inputs, choose **Check my original searches locally** to start the scan. Open the details to see which searches found each quote. Two searches can retrieve different passages in the same file.

The counts separate hypotheses covered by one search, those needing several searches together and those still missing quotes. Hypotheses with no citations or an unverified citation appear separately. A warning highlights cases where at least one supporting quote survived but every opposing quote disappeared. This measures access to the quoted text. A reader or model might reach a different conclusion from that text. Reusing saved work also means you may have seen the answers before entering your guesses.

When at least one supporting quote survives and every opposing quote is missing across all your original searches, choose **Decide using my original searches**. Only hypotheses with all citations verified against the analysis input qualify. The first view pools the quotes found by any of the searches. Choose once to see what they missed, then record a second decision. In **Decision changes** and the CSV, scope `original` means up to eight passages per query. The saved comparison retains which quotes appeared at each step and omits the search terms. You may already have seen the report.

The business review checks numbered citations against the current input. It can recover a number returned as a string if it is the exact decimal spelling of an issued ID. The local catalog supplies the original path, line and text. Ambiguous forms, unissued numbers and ID references with extra path or quotation fields fail validation. Batch extraction still requires integer IDs.

Open **Beyond Search** in a fresh analysis or the [business example](http://127.0.0.1:4387/?demo=business). Try `procurement`, then `vendor cheaper`. The left result keeps your first query. The right result updates each time you run another search. Expand a hypothesis to see the rank of each supporting (+) and opposing (−) quotation. **Try title as query** fills in the search field for a retrospective comparison. **Start over** clears these two results and keeps your original searches intact.

Choose **Try a purchasing decision · offline** at the top of the business example. Decide whether to pursue the paperwork hypothesis based on two search hits. The exercise then shows an omitted loss review. Make a second decision. Optionally pick the new quote that mattered most. Choose **Record this comparison** to include the result in **Decision changes**. You can also choose **Add decision to review note** to keep a separate text note. The example uses scripted data.

To run this check on your own analysis, choose **Test your decision** in any one-sided result. Select a hypothesis and make your first choice. Read the additional quotes, then decide again. Both views use the same snapshot. The second includes verified citations missed by this search, with nearby text where unambiguous. It cannot recover evidence the report never cited. Changing the search or cutoff resets the exercise. Recorded comparisons survive a new search. Only the scope, cutoff and choices are appended to your note.

**Decision changes** counts changed and unchanged choices among the hypotheses you recorded. Each hypothesis has one entry. To replace it, expand the entry and remove it first. The panel lists the quotes from each step and highlights your key citation. A changed decision could be better or worse. This is your review of selected evidence, not a blind trial.

Choose **Trace this quote** under a revealed passage or select a file in **Discovery Network** and trace one of its passages. The [offline ferry example](docs/four-modes-ja.html#impact) opens on a shared quote. Each card shows the supporting and opposing citation counts before and after excluding the exact path, line and text. Copies at other locations remain. The map includes filtered findings. Selecting a hidden one clears the filters, which you can undo.

The map also shows recorded decisions, pivotal choices and follow-up outcomes. It attributes a pair of recorded Savant checks to this passage only if it was the sole addition. A count changing does not imply a verdict changed. The trace uses the existing report locally. It neither sends a request nor edits the sources.

**Download decisions CSV** saves hypothesis and citation numbers, choices, scope, cutoff and counts. It omits search terms, paths, titles, notes and quoted text. **Save full HTML with comparisons** preserves all findings, citations, paths, notes and comparisons for offline review. It does not retain surrounding source paragraphs. The standard interactive download and favorites-only export omit comparisons.

With a live connection and distinct confirmation and rejection criteria, open an entry under **Decision changes** to run two optional Savant checks. Preview the first request and confirm the cost. It uses only the quotes shown first. Preview and approve the second request to include the additional verified quotes. Both requests use the same claim and criteria. Neither includes your choices, the model’s earlier answer, the search query, file paths as metadata or unverified quotes. Check the quoted text itself for sensitive details before sending.

The displayed citation numbers refer to the original report. A different assessment can also result from model variation. Full HTML saves completed checks, including a first check on its own. Reopen that file through the app to continue. The standalone file displays saved results offline. The decision CSV omits model assessments and explanations.

For a separate exercise without personal files, open the [downloaded Python challenge](docs/before-the-question.html#judgment) and choose **Try two decisions**. You can save the four answers as CSV after both cases.

In the business example, choose **Show the missing loss review** to compare two searches. Try `vendor` alone. Both positive quotations survive, while the loss review disappears. **Counterevidence hidden** flags a result that keeps support and omits every verified opposing quote for that hypothesis. Compare with `vendor cheaper` to recover the loss review. The warning describes the search result, without judging the hypothesis.

Expand a hypothesis to see the smallest file count that retains all its quotations for each query. **Expand to top** applies that exact limit to both columns. If increasing the count cannot recover a quotation, the panel distinguishes a missing match, an omitted passage and a quotation that could not be verified.

The file limit applies to the top 8, 32, 100 or all matching files. BM25 scores passages of up to 1,200 characters and keeps the best passage per file. Switch to **All input from each file** to include other passages from those same files without changing the ranking. A file can make the cut while its most relevant quotation is outside the excerpt. Unverified citations never count as hits.

If two hypotheses share a file, **Trace these citations** opens Discovery Network with the current results. Switch between all citations and either query. The first connected rank is the smallest cutoff that connects your chosen endpoints through any path. An indirect path can appear first. When the required rank exceeds your limit, you can expand both searches to that exact cutoff. Changing the passage scope, omitted files or supporting-only switch recalculates the threshold. No additional model request is made.

The comparison covers all report hypotheses with citations, including ones hidden by filters. Repeated use of a quotation counts once per citation. The search uses only the analysis input, which may already be a shortlist or combined batch excerpts. It cannot measure what the model would have inferred. The comparison and queries stay in this page and are omitted from exported reports.

### Discovery story

In a completed analysis or an imported interactive report, expand **Read the discovery story**. The story follows the current report order and filters. It uses the accepted findings, original quotations and tests already present in the report. Shared files link chapters. An exact passage match requires the same path, line and quotation. Opposite roles are flagged separately. No additional model request is made. Choose **Review decisions** in the chapter menu to export visible judgments and tests as CSV before closing the view. Use **Save full HTML with decisions** to keep decisions for all findings, including hidden findings, along with notes and the current story position. Standard interactive exports and favorites HTML omit decisions. Search and filters reset on reopen.

Open **Demos → Discovery story** or [read the saved story](docs/second-chances.html#story) in English or Japanese. Review the saved Savant hypothesis from the Extracts run, inspect six passages and record a judgment for each case. Judgments stay in the page until reload. The commentary and source selections are editorial. The original hypothesis and proposed test remain in English. A passage marked absent may still have been partly visible in the extracts.

The story is built by `bun study.mjs coverage` alongside the retrieval comparison. It uses the pinned sources and the saved Extracts report in the HTML. No model request is needed.

### Discovery Atlas

Open the Atlas in a report to trace sources in input order. Explore folder distribution, inspect exact passages, order by source distance or opposition, and prioritize shelved ideas. Input positions indicate separation in the selected material. They do not establish conceptual distance. Year cutoffs use explicit dates from the current input and do not reconstruct overwritten files.

Under a hypothesis, expand the local coverage check to see exactly which passages each method loses. Use the source removal controls to exclude a folder, year or family (source_family, family_id or DOI header). The local check updates immediately. A new review requires a separate confirmation. Radar compares exact claim text across consecutive runs in this tab and reports changes to supporting or opposing source counts.

### Discovery Map

With at least two findings, open **Discovery Map · Across hypotheses** in a completed or imported report. Select a shared file to inspect its quotations. Select a + or − cell to isolate the quotations used by that hypothesis in that file. The map follows the current filters. **Only shared file for a pair** finds pairs whose cited file lists overlap in exactly one place. **Same passage** requires identical paths, line numbers and quotations. A passage used as support for one hypothesis and opposition for another deserves a closer look. It does not establish a contradiction.

Choose **Compare two hypotheses** to limit the map to two visible findings. Switch between all cited files, shared files and files cited by only one finding. A file absent from one citation list may still have been in the model input. The CSV follows the selected pair and filter.

Open **Develop a combined hypothesis** in pair mode to record an explanation, a distinguishing test and a result that would challenge it. Each pair has one editable draft. Select its numbered shortcut in the map to return to it. Clear all three fields to remove it. Full HTML saves all drafts, even for hidden pairs. Standard interactive HTML, favorites and map CSV omit drafts. Drafts are personal notes and do not change the findings or ratings.

In a live report with focused review available, choose **Prepare a SubQ synthesis** inside the draft panel. This fills the question with both claims and selects all currently selected material. Private draft fields and review notes stay out of the question. Keep the generated heading and A/B lines for synthesis mode. Save the current full report before starting another run. Check the selection, estimate and consent before sending. Savant is asked to propose a prediction that goes beyond either claim and then challenge it against the sources. Normal citation checks apply. Large selections use the existing batch workflow. For a saved report, open the interactive HTML in the app and select the original files in Sources. In pair mode, expand **Develop a combined hypothesis** and choose **Check both claims against selected files**. This local check lists moved, missing and ambiguous quotations. It does not verify the claims or the entire files. You can prepare a new synthesis even when evidence has changed. Review the full selection before sending. Standalone HTML supports manual drafts only.

The map runs locally. **Save map CSV** includes paths, quotations and hypothesis titles for all matching files. Review it before sharing. Notes and review decisions are excluded.

### Discovery Timeline

Open the newer report first. In **Discovery Timeline**, choose an earlier interactive HTML export. The comparison runs locally and treats the selected file as earlier regardless of its date. A unique exact claim match is selected automatically. Otherwise, review up to three suggestions ranked by overlapping character pairs and quotations shared at the same path, or choose manually. Wording overlap is a Dice score on normalized character pairs. It cannot detect a reversal of meaning. Select a candidate to compare the citations, then use **Confirm match** or **Undo match**. Confirmed matches are included in the history CSV and full HTML. Check both texts before interpreting the ratings.

In the app, select a pair and open **Ask SubQ about these changes** for an optional live review. Check the claims, evidence ratings and verbatim excerpts before approving the estimate. File path fields, drafts and notes are excluded, but the excerpts themselves can contain sensitive information. The model classifies the relationship and proposes possible explanations for the ratings. It cannot establish the actual cause of a change. This call does not confirm a match. Full HTML preserves the answer and its cited passages. Standalone HTML compares reports locally without this live option.

Select two or more earlier exports for a history view. Arrange them oldest first and choose any earlier report for a detailed comparison. A rising trend requires Low, Medium and High on the last three reports, with a unique exact or confirmed match in each earlier report. New concept labels come from current citations and exclude labels seen in any earlier report, ignoring case and whitespace differences. Changed wording can create a new label. History CSV includes report names, claims, ratings and new labels. Use **Save full HTML with history** to restore the ordered reports, matches and model comparisons without another API request. Choose a saved comparison to revisit its pair.

Use **Filter by trend** to narrow the displayed findings. The last three reports must have matching claims and known evidence ratings. A drop in the latest rating takes priority. Emerging means a rise from Low to Medium or High without a decline. Sustained support requires three ratings of Medium or higher and a supporting quotation in each report. Other sequences fall under Other pattern. A missing match or rating gives Insufficient history. History CSV includes all findings with their categories and reasons, regardless of this filter.

Under **Evidence over time**, open **Changes between consecutive reports** for a finding. Each interval shows the two ratings, any wording change and changes in cited passages, roles or line numbers. Match rewritten claims to the current finding in each earlier report first. Missing or ambiguous matches leave a gap. Reordering the reports changes the intervals.

The timeline groups quotations by exact path and text and compares their roles and line numbers. Renamed files and edited quotations can appear as removals and additions. A newly cited objection may already have existed in the source. Rating changes reflect the two reports, including any differences in their inputs. The CSV contains both claims, the rating comparison and visible citations. Full HTML includes earlier report names, claims, ratings, concepts, paths and quoted text. Earlier drafts, personal notes and nested histories are excluded. Standard interactive exports and favorites omit the timeline.

### Discovery Dashboard

Add an earlier report in Discovery Timeline to see the dashboard. It compares all current findings with the last earlier report in the ordered list, even when a different report is open for detailed comparison. Only matched hypotheses contribute to rating increases and newly opposing quotations. A rating change from Unknown does not count as an increase. Select a hypothesis to inspect its evidence.

Review questions come from current findings and saved model comparisons for the latest matched pairs. Marking a question reviewed records that you read it. It does not validate the hypothesis. Save full HTML to retain these marks. Reopen a reviewed question to return it to the list.

### Discovery Action Planner

Open **Discovery Action Planner** in a report or select **Plan next action** on the dashboard. The queue includes all findings, regardless of comparison filters. A high impact rating with medium or high feasibility suggests prioritizing a test. A low rating on either axis suggests holding it. Other rated combinations default to normal. Missing ratings leave the suggestion unset. Change the priority manually or return to the suggestion. Completed actions move to the end without changing evidence ratings.

Record your next action or outcome, or copy the proposed test into an empty field. Plan CSV includes every claim, proposed test and action. Save full HTML to resume editing. Standard interactive and favorites exports omit your plan. Planning runs locally without model calls.

### Discovery Feedback Loop

Open a finding in the planner to record an observation and your decision. Check saved quotations against selected files locally. This checks text matches only. In the app, you can also preview the claim, observation and saved quotations and confirm a paid SubQ review. The request omits file paths and notes unless included in the text itself. The model sees the saved excerpts even if the current files have changed.

The suggestion leaves your decision and ratings untouched. Editing an observation resets your decision and marks the earlier suggestion as stale. A new review replaces it. Full HTML retains the observation, decision and latest review, including the previous observation if stale. Plan CSV includes the observation, current suggestion verdict and decision.

In the app, use a current suggestion’s follow-up question or proposed revision to prepare a focused review. Select files and a supported live mode first. Only the selected text fills the editable question field. This sets full input and one hypothesis, clears consent and makes no request. The file selection is kept, so a large vault would be read again in full for one hypothesis. Narrow the selection to the folders that hold the candidate’s cited files before running. Standalone HTML keeps the suggestion for reading.

### Evidence benchmark

Open [the local benchmark](http://127.0.0.1:4399/?benchmark) or append `?benchmark` to your server URL. You can also open **Demos** in the header. Choose **Guided example** there for a scripted run. The preview uses no model. Three synthetic cases each contain 20 files and four target sentences. Cedar tests indirect links, Orchid uses direct wording and Harbor places several facts late in files. Each includes one opposing passage.

**Recorded Savant 1.4 results** scores the saved English responses in [evidence-runs.json](docs/evidence-runs.json) locally. The initial comparison generated one proposal per method at most. Revised reviews reuse the initial full-context proposal with a new instruction to distinguish remaining restrictions from supporting facts. The scope check adds an explicit audit of boundaries. Opposition first asks for restrictions first and orders that schema field before support. Original decision repeats the original question at the end of the review prompt and asks about remaining limits before workarounds. Cedar and Orchid informed these changes. These exploratory runs do not estimate general accuracy. An empty proposal or pending review receives zero citation credit. The aggregate includes methods with all three cases recorded. The CSV repeats run-level token counts on each reference row. Count each case and method once. Revised rows include only the additional review call.

**Prepare this case for live comparison** loads the English question and synthetic files without sending them. Approve each method separately. Keep the question unchanged. The comparison CSV separates sentences present in the input from exact citations in accepted results. Each target counts once and requires a matching path, line, full sentence and role. Partial quotes, conflicting roles and pending findings earn no credit. Save the CSV before changing cases. These engineered examples test coverage and citation handling. They do not establish model superiority or grade the reasoning.

### Folders and Obsidian

**Choose folder** scans Markdown and plain text. **Open Obsidian vault** scans Markdown only. Select the vault root in the browser picker. Hidden paths, node_modules, zero-byte files and attachments are skipped. Relative paths distinguish notes with identical names. The root folder name stays local.

All eligible notes start selected. For a subset, click **Clear matches** with an empty filter, type a path and click **Select matches**. Filtering alone does not change selection. Open a note to preview it. The app reads selected notes in batches when you run the analysis. Browsers read at most 300 file parts per second, because a faster read of a large vault exhausted Safari's main process. Checking 23,000 notes therefore takes more than a minute. It never follows wiki links outside the selection. Reload the folder to see changes on disk.

### Large collections

The local check accepts up to 1,000,000,000 selected bytes. It splits oversized notes on Unicode boundaries. Files with invalid UTF-8, files that change while being read and possible credentials are excluded automatically. The run history lists the count for each reason, and the selection is read once more without them. A tab opened before this behavior was released keeps stopping for review until it is reloaded. This heuristic can miss secrets.

Open **Analysis settings & estimates** before running. Adaptive mode packs up to 7.6 MB of serialized evidence and retries the local check at 3.8 MB if a batch exceeds 3.6 million estimated tokens. The heuristic assumes 3.5 ASCII characters per token and 1.2 tokens per non-ASCII UTF-16 unit. It cannot guarantee a fit in the [Savant context window](https://docs.subq.ai/using-the-api/models/). Choose **Conservative** if the provider rejects the context.

For multiple batches, Savant nominates up to 32 passage IDs per batch. When more than 16 are valid, the local server keeps the leading passage and up to four flagged exceptions, then favors different source families and distinct wording within the 16-passage limit. This selection does not establish independent support. The local server restores each exact passage, path and line from the original batch on both passes. Batches with no eligible passages, over 300,000 pieces or more than 3.6 million estimated input tokens after numbering use direct quotation with local verification. Neither method adds an API call. Saved excerpts retain their original format. The optional second pass rereads each original batch using short leads from the others, capped at 90 KB. Final planning and challenges compare distinct verified excerpts in rounds across batches. Reports show how many excerpts did not fit. Quotes retain source line numbers. Evidence outside the excerpts can still be missed.

Before sending, review the remaining calls, estimated tokens, cost and time. Set your own per-million rates, expected output including reasoning and seconds per request. Zero rates assume free access. The default 8,000 output tokens and 90 seconds are planning assumptions. Billing and elapsed time may differ. Cancellation cannot reverse submitted requests.

See [SubQ settings and recovery](docs/subq.md) for parallel scheduling, rate limits, retries, citation exclusions and the official documentation inventory.

### Resume a run

To move a multi-batch run to another port, open a new tab at the original address in the same browser. Select the same field, files, passes and context size and enable saving on both ports. Under **Storage and privacy**, choose **Export verified batches** at the original address and **Import verified batches** at the destination. The JSON contains unencrypted paths and excerpts. Only use trusted exports. The app checks selected content and citation lines locally before saving missing first-pass batches. Second-pass checks also require all first-pass groups and matching leads from other batches. Empty batches, hypothesis reviews and final reports are excluded. Check the remaining calls before resuming.

Keep the tab open to retry in memory. For persistence, enable **Save progress in this browser** before the first run and enable it again after reopening the same field, files and settings. Use **Check saved progress locally** to inspect matching steps and remaining calls before consenting to send files. Use the same browser and port. Click **Run analysis** to check sources again and reuse matching extractions, cross-batch checks, plans, individual reviews and completed reports. Review the remaining call count before confirming. Interrupted calls without a saved response may repeat.

After an interruption the browser remembers the folder. Choose the same folder again and the workspace checks it locally and opens the estimate. Nothing is sent until you confirm. A cancelled or completed run, or **Clear saved progress**, removes the reminder.

The local check excludes files with invalid UTF-8, files that change while being read and possible credentials, then reads the selection again. The run history lists the count for each reason. If the second read flags more files, the check stops for review.

**Resend a failed call once after one minute** covers server errors and interrupted connections. Timeouts, length stops and settings errors are not resent, and a failed attempt may still be billed. Planning ends early when a later group spends its whole output on reasoning or returns only repeated ideas, so a run can review fewer hypotheses than requested. A hypothesis review that reaches the output limit is listed under unverified ideas and the remaining reviews continue.

Browser Cache Storage can contain sensitive paths, quotes, hypotheses and reports. It does not store the complete input collection as a separate copy. Only enable saving on a trusted device. Browser eviction or clearing site data can remove checkpoints. **Clear saved progress** removes the workspace cache for all fields on this origin. Download reports you need to keep.

### External sources

In Patent Discovery or Drug Discovery, open **Search external sources**. Enter public search terms only. Search sends the displayed query to the chosen provider, separately from the analysis. SubQ can generate additional queries and retain results. Its web answers are leads only. Use the quotation field to check an exact substring in the retrieved text. Add individual abstracts or claims to the source list and review that list before running Savant. Save originals separately for reproducibility. Imported records live in this tab.

- OpenAlex accepts OPENALEX_API_KEY. Europe PMC is available in Drug Discovery.
- For EPO OPS set EPO_KEY and EPO_SECRET before launching the local server. Use EPO for a phrase or EPO CQL for classification queries. For family or claim retrieval enter a publication number such as EP1000000 without the kind code. Coverage varies.
- For application history set JPO_ACCESS_TOKEN or USPTO_API_KEY and enter a numeric application number of 10 or 8 digits respectively. Renew expired credentials outside the app.
- Google Patents, GitHub and PubMed open search pages. Enter the query manually on PATENTSCOPE.
- Hourly checks repeat the approved search while this tab remains active. They compare the first 10 records by URL. Changing query, provider, language or discovery mode stops the timer. Closing the panel keeps it running. Browser suspension can delay checks. Provider limits and charges apply.

For patents, enter one element per line and separate alternative phrases with |. Local counts include metadata and all selected text. The first matching line per element is shown for up to 100 matching files. Co-occurrence does not establish disclosure of a combination. After a patent run, repeat the comparison to copy terms and counts to the editable Parallax draft. No file contents are copied by that button. For a shelved invention, use Second Chances with two documents that explicitly date the initial obstacle and later change in different years.

#### Patent credentials and comparison

If the local environment does not supply credentials, the server reads only the matching service credentials from the adjacent Parallax checkout. EPO and USPTO use its web environment. JPO uses the IP data account in the pipeline environment or the prototype account. Set SERENDIPITY_PARALLAX_AUTH=off to disable fallback. No Parallax FTO request is required.

After local comparison, expand Semantic comparison for at most 100 readable files totaling 480 KB. Inspect the list for each method. Each send authorizes a separate Savant analysis. The local server receives all selected text and sends only the documents in that method to Savant. TF-IDF selects up to eight files by their strongest passage and includes each whole file. The comparison separates matches lost to retrieval from differing interpretations of the same text. Verify the meaning of each matched quotation. Saved JSON contains paths and excerpts.

Run `bun patent-study.mjs` to retrieve the public first claims and inspect cached scores. Use `--live` only to authorize missing baseline calls. The output columns are query index, input method, expected pairs present in input, expected pairs returned, total pairs returned, excluded pairs, input tokens and milliseconds. The reference set tracks four selected pairs across repeated queries. A missing ranked input makes no model call. Use `--json` for detailed rows or `--cycles` with the local EPO snapshot in .lab/claim-study/cycle.json. Adding `--extended` to `--live` enables all missing queries for the selected suite. Review current fees first. The [recorded results](docs/patent-study-results.json) include the tested queries and input hashes. Repeated wording variants share reference pairs, so they do not estimate general recall or compare different models.

### Optional Parallax handoff

After a patent run, expand **Parallax**. Describe the actual product and intended markets. Download the request JSON for review or use the dedicated macOS Keychain entry ai.serendipity.parallax or set PARALLAX_CUSTOMER_ID and PARALLAX_BUYER_TOKEN in the server environment before startup. Paid submission requires explicit confirmation. Verify Meter pricing first. Keep the run ID to check progress. A timeout may leave a request in progress. Reuse the original request ID before submitting any replacement request. Parallax FTO screening does not establish patentability or clearance.

## Compare and investigate findings

Select a hypothesis to see its assessment and source connections. Select a file in the tree to isolate its citations. **All citations** restores the full list. **Search selected notes** looks for a case-sensitive phrase locally in the current selection. It shows the first match per file, up to 20 files. It skips flagged files. A phrase split across chunks can be missed.

New Business Discovery reviews can be sorted by evidence, originality within the reviewed material, potential impact or feasibility. Ratings are qualitative model judgments. The verifier caps originality at Low when a prior statement is cited and caps rated evidence at Low when fewer than two distinct files contain model-labeled statements. It checks the quoted wording, not the model's classification, independence or causal reasoning. A missing prior citation leaves external novelty unresolved. Older reports without ratings can still be sorted by file count.

**Download interactive HTML** saves the comparison, questions and source tree in one offline file. It requires JavaScript and contains cited paths and excerpts. Use **Open a saved interactive report** below the workspace to reopen it and download an updated copy. Filter cited text and paths offline. Searching full notes requires the original selection in the workspace. **Download HTML** keeps the script-free report.

## Command line

Discover connections across a folder of notes. Savant 1.4 reads the complete collection to propose hypotheses, then rereads it separately for each challenge. The local verifier requires verbatim supporting quotations from at least two different files. A match confirms wording only.

## Hosted sample limits

The hosted sample accepts only the built-in question and four synthetic sales records. The server reserves an invitation before contacting Savant. A timeout or failed response still consumes the reservation.

The competition guest flow shares the last five entries in `LIVE_CODE_HASHES` with regular invitations. Each reservation uses a private Blob keyed by the invitation hash. Keep the list and its order stable during judging. Rotating the hashes can make fresh slots available. Guest access closes at 08:00 UTC on January 1, 2027. Regular invitations remain valid until used.

## Try it locally

With Bun installed, run the scripted example and tests. Neither needs a key.

```bash
bun serendipity.mjs demo
bun test
bun benchmark.mjs
bun serendipity.mjs preview .benchmark 1
```

For a live run, set SUBQ_API_KEY or use the macOS Keychain service ai.subq.serendipity with your login name. The following command sends all 1,000 synthetic notes to SubQ up to twice and saves a text and offline HTML report in .reports.

```bash
bun serendipity.mjs send .benchmark 1 restart
```

Use a dedicated directory of approved Markdown or text files. Preview lists paths and bytes. Send transmits relative paths and full text, including anything missed by the basic secret check. Review [retention](https://docs.subq.ai/using-the-api/data-retention/) and [pricing](https://docs.subq.ai/) first. Omit restart for open exploration. A failed quote check aborts the run.

## Second chances

The study uses [Python Enhancement Proposals](https://github.com/python/peps/tree/fdd929a15027c564ee31691f773d47509f6c6cb7), credited to their respective authors. The archive stays outside the distribution. Prepare it once in a fresh directory.

```bash
bash prepare.sh
bun study.mjs inspect
bun study.mjs coverage
bun study.mjs replay
bun study.mjs coverage --check
```

[Compare the nine passages](docs/second-chances.html#coverage) locally. The coverage command reads the pinned archive and updates only the passage comparison in the saved study. The check recomputes it without writing. Neither command calls a model. The input comparison runs locally. The separate Savant study on the same page includes a completed full-archive call. The three retrieval methods use the workspace controls. Switch between the original queries in study.mjs and the plain-language and technical variants in archive-coverage.mjs. Each uses the same nine passages. The download includes 108 observations (3 wordings × 9 passages × 4 inputs), with source revision, line range and input size. Input bytes repeat for every passage in a topic. Count each topic once per method and wording when totaling bytes. The older model study uses different retrieval settings.

The 729-document first pass used 3,385,922 input tokens. Strict topic coverage was 4/9 for the full archive, 6/9 for keyword, 7/9 for TF-IDF, 9/9 for extracts and 6/9 for the assisted reference set. The second metric restores only unique whitespace variants whose original span is also in the supplied input. Coverage then reached 9/9, 6/9, 7/9, 9/9 and 9/9 respectively. This is a single comparison on known topics. The two metrics remain separate.

These commands make up to six live requests, including two full archive reads. Cached responses stay in .lab/v2.

```bash
bun study.mjs full --send
bun study.mjs compare --send
bun study.mjs oracle --send
bun study.mjs challenge --send
bun study.mjs score
bun showcase.mjs
```

The same three topic prompts go to every first pass. Keyword counts and sparse TF-IDF cosine select eight overlapping excerpts per topic. Extracts use each proposal's opening and partial abstract. Reference set supplies the nine hand-picked documents, an assisted control. Only the full archive receives a separate challenge, excluded from first-pass scoring.

The reference groups are imports (690, 810), annotations (563, 649, 749) and matching (3103, 622, 634, 635). Coverage requires a 25–110 character exact match in the source and the supplied text under the expected topic. Line numbers refer to the filtered snapshot. One run on known topics measures citation coverage, not factual accuracy, novelty or superiority over retrieval in general.

## Business discovery

[Open the edited business example](docs/business.html) or [explore applications](docs/applications.md) or open [the interactive archive study](docs/second-chances.html). The business lens asks which decision would change, who owns it and what evidence could overturn the case. Reports use English and keep original quotations.

```bash
bun serendipity.mjs preview examples/business 1
bun serendipity.mjs send examples/business 1 business
```

The second command sends only the synthetic example folder to Savant. For your own collection, use material you have permission to process.

The bundled preview includes the full archive and challenge results alongside the four comparisons. A title alone can match the citation rule, so a high score does not establish that the model understood the proposal.

### Find decisions that changed

In **Business Discovery**, select at least two complete text files and choose live mode. Open **Which decisions need another look?** and choose **Find changed decisions**. Optionally enter up to three search queries first. The browser compares the top eight BM25 excerpts for each query with the complete files behind those results.

To compare your own decision, enter one to three searches under **What would you search for?** and check **Review search hits before seeing the report**. After the approved request finishes, open the matching excerpts. If Savant returned a finding with usable references, its answer stays hidden until you record your own yes/no question and initial choice or skip this step. Savant never receives this question or your choices.

Read the findings and answer the same question again. Optionally select a decisive line. The comparison identifies whether that line appeared in the excerpts, elsewhere in a matching file, in a file linked by an identifier or outside those results. An independent outcome is unknown unless you supply it. Use **Save decision CSV** before switching files or starting another discovery. It includes choices, finding and citation numbers, coverage and your assessment. Search terms, question, names, paths and quotes stay out of the CSV. With the fee example the reference comes from the scripted scenario.

Review the estimate before sending. The local server replaces paths with document and line numbers and sends the selected text to Savant in one request. Search terms stay in the browser. If the selection is too large, narrow it to complete documents. Include dates in the text.

Savant can propose up to three changes. Inspect the old decision, the later exception and any case where the old rule still applies. A valid line number establishes the source of a quotation. Check whether the dates and scope support the claim. An empty list does not rule out a change.

**Check the interpretation** opens a local review for each finding. Read each line in context and decide whether it supports the interpretation, contradicts it or needs clarification. One contradiction flags the finding. Any unclear line otherwise puts it on hold. An incomplete review stays open. Your assessment does not change model ratings.

Under **What else mentions it?**, choose an identifier suggested by the finding or enter a phrase. The browser scans the original selection for other lines containing that text, ignoring case. Results keep file order and exclude the finding’s cited locations. With a prior search, compare lines from the excerpts, elsewhere in the same files and outside the returned files. A wording match does not show that the same rule applies.

If the quotations mention different identifiers or quoted names, **Check the connection locally** looks for an uncited line containing both. You can also choose **Require a second phrase** and enter two distinct terms yourself. Matching ignores case and uses literal substrings. The two phrases must occur on the same physical line. A shared line can describe an exception or distinguish two subjects. Read the surrounding text before accepting the connection. The search stays local. Only a separate approved comparison sends evidence to Savant.

Choose **Review this line** to add one line locally. **Compare with Savant** offers two separately evaluated inputs under one confirmation, first the original quotations and then those quotations plus the new line. Each includes the same claim and criteria. Paths, local votes, search queries and surrounding paragraphs stay out of the request. Text can contain identifying details. Lines over 8,000 characters are local only. If only the second call failed, retrying will use the first result. Replacing the added line clears its comparison. Use **Save review CSV** before changing the selection. The file records finding and citation positions, your assessments and coverage of the added line. It omits text and model responses.

[Try a recorded storage change](docs/silent-change.html). This separate offline replay shows why an exact quote may have nothing to do with a claim.

**Check again without one line** requires separate approval. Savant reads the claim with all cited lines, then without the exception, then without the unchanged case if present. These two or three calls use the same model. Keep the page open to retain the results.

For changes that lasted only part of the period, check **Only find changes that were later reversed** and choose **Trace temporary changes**. Include at least three files with dates or versions in the relevant lines. The result must cite three different files. Confirm that the parties, settings and dates agree. The optional follow-up uses four calls for a candidate, once with all lines and once without each line in turn.

If you entered search terms, the browser can also find files that share a mixed-case identifier such as `AgentStatus` with one of the original results. It follows one link, using identifiers found in up to 24 selected files. This shows which other cited lines you could reach. It does not change Savant’s input or verdict.

[Replay the Kubernetes comparison](http://127.0.0.1:4387/between). The saved research task uses versioned rows and asks specifically about three changes to one setting and two earlier events. The workspace accepts free text and asks for temporary changes across files.

[Try the Saturday fee replay](http://127.0.0.1:4387/?demo=fees) without a key. Search before revealing the exception, then try the authors’ targeted search.

### Trace one event across decisions

In **Business Discovery**, open **Which decisions need another look?** and choose **Find one event that affects several decisions**. Select complete files containing dated rules and subsequent changes. Savant reads the numbered text once, with no search terms. The app keeps two or three distinct rule lines tied to the same event address. Different wording may still describe the same rule. Inspect each interpretation.

Use **Check all decisions with and without this event** to review the estimated cost before two calls per decision. Each pair holds the claim and criteria fixed, first with both lines and then with only the standing rule. After an interruption, checking the remaining inputs starts at the first unanswered call. That call may already have been billed. Save the verdict CSV before leaving. Blank cells represent incomplete checks.

Try a local search and vary its cutoff. The count includes a decision if both source files are present. The original search coverage remains separate. [Replay an example](http://127.0.0.1:4387/?demo=impact) without a key.

### Check a proposed decision for restrictions

Run `bun serendipity.mjs preview DIR` to review the selected files. The optional command `bun serendipity.mjs send-constraints DIR "Can weekend pickup resume?"` sends the question and indexed text of all selected files to SubQ in one request. Paths stay local. The command lists up to 16 candidate passages matched against the originals. Review whether each restriction still applies. An empty result does not establish that a decision is safe or permitted.

In Demos, open **Separate constraint search** to inspect the three synthetic cases alongside controls with the restriction removed. Each pair used two additional calls. The recorded `isolated` and `control` objects have separate token counts and do not change the main comparison or CSV. The Cedar control surfaced a historical obstacle, so candidates require review.

In the live analysis panel, open **Context Advantage**, select **All selected material**, enter your question and choose **Check constraints separately**. The workspace previews the combined estimate and requests confirmation before sending batches separately. Review results across batches for conflicting constraints. It does not start a full analysis or change hypothesis ratings. The model labels each matched passage as current, historical or uncertain. A historical record alone cannot tell you whether the problem was resolved. Conflicting labels for an identical citation become uncertain.

**Compare current and past constraints** in Demos shows a second pair of recorded calls per case (`datedSearch` and `datedControl`). These use the same three cases as the earlier search, so they are regression checks on known examples.

### Check evidence across archives

Choose at least two files, then use **Add another archive** to keep separate folders under numbered paths. Adding a folder changes paths and the analysis input. Use **Multi-hop Discovery** for chains with four to six distinct source roles or **Assumption Challenge** to check a specific premise. In **Discovery Network** (or **Discovery Graph · Frontier** for a single hypothesis), select a hypothesis to inspect shared dependencies. Identifier, year and repeated wording warnings are prompts for human review. Distinct files alone cannot establish independence.

Open [4M Challenge](docs/replay.html#challenge) to search 17,550 synthetic records locally. [Blind forecast](docs/replay.html#blind) reveals a later Python proposal after your choice. The second exercise uses the current archive snapshot and can be replayed.

### Reproduce a stress case offline

Run these examples from the project root. The CLI never contacts a model.

```bash
bun stress.mjs preview 0 32000 full
bun stress.mjs export 0 32000 full packet.json
bun stress.mjs score 0 32000 full response.json
bun stress.mjs compare 0 32000 full runs.json
```

Use condition indices 0–9 in the order shown in the [lab](docs/replay.html#lab). The nominal token targets are 32000, 128000, 512000, 1000000, 2000000 and 3800000. Preview reports an estimate. Methods include full, keyword, tfidf, digest, lsa, iterative, hybrid and rare.

Send only the instruction and input from the exported packet to a model if authorized. Attach the packet hash to the returned object containing ideas. For compare, supply an array of those objects with model and optional measured ms and usd per run. A missing measurement leaves that aggregate unknown. Compare rejects different packet hashes. Include abstentions as empty ideas arrays. Verified results require the expected decision and exact evidence from the supplied records, or abstention for incomplete cases. Record failed requests separately.

### Literature screening and replay

In Drug Discovery, enter a public query, choose 10, 50 or 100 results per database and search all five. Inspect the source links, save the screening JSON, add cited records, then prepare a Savant review. Save the current report first. A prior-work search replaces the screen and requires another explicit search. English surface patterns flag symbols and negative wording. Use the HGNC check below to review identity. Coverage is limited to the returned records.

Start with the disease and population, without a target name. Review each candidate's publication count separately from its trial registrations. One paper can have both an abstract and a full text, and multiple papers can describe the same cohort. The intervention wording filter includes negative reports. A registration alone contributes no direction. Where several distinct symbols are recognized in one clause, inspect the original sentence before attributing a finding. These English wording checks can miss aliases or complex clauses.

Use **Add cited records for review** to select sources, then **Prepare Savant review** to draft a question. Check the selection for counterevidence before sending. Verify the identity, population, outcomes, prior interventions and overlapping cohorts against the original sources. An empty search leaves novelty unresolved.

### Review your own search results

1. Open [Drug Discovery](http://127.0.0.1:4387/app#literature). Enter public search terms you can share with the databases and choose **Search all five databases**. Leave the historical cutoff empty. Check retrieval failures and finish paging before comparing papers.
2. Open **Shared trial registrations**. When a registration number is present, this local check can surface the same number across papers without a model request.
3. For missing or ambiguous numbers, choose **Find related papers with Savant** and **Preview abstracts locally**. Inspect individual numbered texts. The app selects the longest eligible abstract per work, skipping known reviews, retractions, notices, registry entries and article bodies. It accepts 2–2,000 abstracts, up to 2,000 numbered entries each and 8 MB of encoded evidence. The model context limit also applies.
4. Choose **Abstracts to compare** if the search has enough similar papers. The browser starts with the top 32 when available. You can choose the top 128 or the full selection directly. To compare smaller groups, select ranks 1–32, 33–64, 65–96 and 97–128 in turn. Each complete range becomes available when there are enough ranked papers. It ranks masked text locally by TF-IDF cosine, taking the first distinct papers from the highest-scoring pairs. It also uses adjacent characters in Japanese text. A paper with no positive similarity can appear only in the full set. A shortlist is offered only when enough related papers are available and it would reduce the selection. Source order is preserved and numbering starts at 1 for each request.
   If papers span multiple years, choose **Publication periods** after previewing. A cutoff of 2022 limits pairs to one paper through 2022 and one from 2023 onward. The browser uses the date of each retained record. Missing, invalid and future dates are excluded. It ranks papers by their closest neighbor on the other side of the cutoff. It omits ranges containing just one period. Switch back to **Any two papers** before submitting to remove the restriction. The first completed request locks the cutoff so that later selections are comparable.

5. Check that you can share all previewed text. The app masks common registration formats, URLs, DOI strings and email-like tokens. Names or other identifying details can remain. Source links, local IDs, search terms and notes are not sent as separate fields. With a cutoff, the request adds an earlier or later label to each paper. Dates can occur in the text itself. The comparison JSON also includes the cutoff, dates and work IDs. Review the rate estimate before approving one Savant call. Stopping a wait cannot reverse a submitted call. There is no automatic resend.
6. Inspect each pair against the original papers. Savant proposes at most five pairs and returns sentence positions. The browser retrieves the corresponding original text locally. The explanation can be wrong even if both positions exist. Missing numbers leave a pair unverified. Multiple or different numbers require review. A shared number cannot establish that participants overlap. The app never merges studies or changes evidence counts based on a suggestion.
7. To compare another selection, change the range and review the text and estimate again. It resends every selected abstract, even those in previous calls. The browser shows how many were in earlier completed requests. An interrupted request might also be billed. Completed selections are locked for this set. If you review the four ranges first, then the top 128, look for pairs whose papers appeared in separate earlier requests. The flag requires that both appeared before and no earlier request included both together. A later error preserves earlier results.
8. Record a judgment. A pair keeps its first position and your note when a later call reverses the papers or chooses other sentences. Open the additional excerpts to compare the interpretations. The comparison JSON includes each completed input's work IDs in order, its size in bytes, excluded proposals, previously separated pair counts and the additional results. It can contain sensitive excerpts and links. A target report includes pairs touching that target's citations, including the other paper, the model interpretation and your judgment. Only the comparison JSON contains your free-text pair notes. Save before you change the search or paper set. Updating the HGNC dictionary or aliases with unchanged papers preserves the comparison.

The live review accepts unlabelled papers and masks additional identifiers. The saved benchmark below uses its own frozen protocol and requires a single NCT number for scoring.

### Check shared trial registrations

Download [Two papers. One trial?](docs/trial-links.html#match) as raw HTML, open it offline and choose **Review a pair**, or use the [local server](http://127.0.0.1:4387/?demo=trials). Read the two titles and the model’s clue, then reveal the registration numbers. Try **Low back pain**, **All abstracts**, **Pair 5** to see a false match. Inspect the public papers and registry entries before treating a shared identifier as evidence of overlapping participants. For your own results, open **Shared trial registrations** under [literature search](http://127.0.0.1:4387/app#literature). This check uses the visible IDs in imported records locally. It groups references across papers, skips excluded publications and registry records, and never merges papers by trial number.

The experiment asks whether Savant can find related reports without the registration numbers. If the IDs are available, use the direct check first. We searched Europe PMC for knee osteoarthritis, insomnia and low back pain in 2015–2025 papers mentioning ClinicalTrials.gov. The insomnia search used the first 500 of 717 records across two pages. We selected one abstract per PMID with exactly one distinct NCT identifier. The three sets contain 360, 412 and 367 abstracts, with 1,136 distinct PMIDs across them. The trial labels come from the abstracts. A cited registration can describe a different study.

We froze each topic’s input and scoring code locally before its calls. Each request used the same task and masked titles and abstracts in order of hashed PMID. Trial names and design details can remain. We requested up to five disjoint pairs with sentence positions. The first knee similarity call reached the 10,000-token output limit. We kept the truncation record and repeated that request once with identical settings. The scorer checks the two paper IDs, position bounds and equality of the withheld registration numbers. It does not grade the rationale or verify cohort identity. The searches use the best BM25 passage per paper or TF-IDF cosine similarity between whole papers, keeping complete abstracts. Both short inputs are ordered like the full set. Compare the first four slots to allow for the smaller pairing budget. Empty slots score zero. The slider tests whether the full run’s matched pairs would fit at other cutoffs. It does not rerun Savant or count other correct pairs a search might find.

Across the three topics in the initial comparison, 14 of 15 full-input proposals, 1 of 2 BM25 proposals and 6 of 11 similarity proposals shared an ID. A separate comparison of the first four slots per topic gives 12, 1 and 6 matches in 12 slots respectively. The full runs received 560,005 input tokens. The scored short runs received 14,192 and 13,168 respectively, excluding the truncated call (4,496 input and 10,000 output tokens). The similarity control recovered different pairs. The first-four comparison and adjustable cutoffs are post hoc checks.

Compare [one paper](https://pubmed.ncbi.nlm.nih.gov/31613885/) with [its follow-up](https://pubmed.ncbi.nlm.nih.gov/37839506/). Both cite NCT02333656. For the false match, [one abstract](https://pubmed.ncbi.nlm.nih.gov/40709052/) cites NCT04491175 and [the other](https://pubmed.ncbi.nlm.nih.gov/40901560/) cites NCT04494698. Their titles share an intervention and condition.

#### What changed when we widened the search?

We added three controls after seeing the initial results. We held the publication sets and five slots per topic fixed. We froze the first 32 distinct papers per topic in the original TF-IDF neighbor order before the new calls. Each request uses the full run’s settings, prompt and record order with only the evidence list reduced. Two local controls rank all masked title and abstract pairs by TF-IDF cosine and greedily skip papers already paired. One uses alphabetic words and underscores of length two or more. The other also includes runs of digits. These local controls use no model calls.

| Method | Knee matches | Insomnia matches | Low back matches | Matches / proposals | Distinct matched NCT numbers | Input tokens |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| Savant, all abstracts | 5 | 5 | 4 | 14 / 15 | 14 | 560,005 |
| Savant, 32 abstracts | 1 | 5 | 5 | 11 / 11 | 11 | 50,772 |
| Local words | 1 | 4 | 3 | 8 / 15 | 7 | 0 |
| Local words with numbers | 0 | 4 | 4 | 8 / 15 | 7 | 0 |

The top 32 runs left four knee slots empty and made no incorrect proposals. Of 23 distinct matching paper pairs across the two Savant conditions, two appeared in both, 12 only in the full runs and nine only in the shorter runs. In 11 of those 12 full-only pairs at least one paper was outside the top 32. The other pair was available but not chosen. The shorter input found more matches on low back pain. Each run could choose only five pairs. Missing from an answer does not mean the model could never find that pair.

NCT masking leaves other clues. We checked the masked text for a shared ISRCTN followed by eight digits or a shared four-digit, six-digit, two-digit hyphenated string. These appeared in zero, one, three and two matching pairs respectively in table order. This check does not exhaust other registries, names or clues. Equality of a cited NCT number alone does not establish shared participants.

#### What if every paper behind the 14 matches makes the shortlist?

[Compare the saved calls](docs/trial-links.html#trialDepthMap). Select **Top 32**, then **Top 128**. The numbers in each topic correspond to the original full-input pairs whose registration numbers matched. Select a number to inspect its papers, where each entered the search, and which calls proposed that exact pair. The order of the two papers does not matter. The separate slider recomputes input coverage only.

We chose 128 after reading the original results. The last paper needed for those 14 pairs entered the TF-IDF list at position 123. We froze the first 128 papers per topic before three additional requests. Each used the existing prompt, masking, five-pair limit and archive order. The TF-IDF position records when a paper first appeared while traversing pairs in descending similarity order. It does not rank individual papers against a query.

| TF-IDF papers per topic | Both papers available out of 14 | Same pairs selected | Other matching pairs | All matches / proposed | Scored input tokens |
| ---- | ---- | ---- | ---- | ---- | ---- |
| 8 | 0 | 0 | 6 | 6 / 11 | 13,168 |
| 32 | 3 | 2 | 9 | 11 / 11 | 50,772 |
| 128 | 14 | 2 | 13 | 15 / 15 | 195,377 |
| All 360, 412 or 367 | 14 | 14 | 0 | 14 / 15 | 560,005 |

The top 128 produced five matches in each topic using 34.9% of the full input tokens. One match had another visible identifier under the two-format check. The two pairs also picked by the full runs came from the knee set. They differed from the two shared by the top 32 and full runs. Across all three TF-IDF cutoffs, four distinct full-input matches reappeared. Ten appeared only with full input in this comparison.

The top 128 calls had the information to propose all 14 pairs. A different answer here cannot be attributed to search excluding a paper. The five-pair cap, competing candidates and run variability could all affect the selection. We scored one response per topic and condition. Registration agreement does not establish that two papers studied the same participants.

#### How much did each additional input contribute?

[Replay the sequence](docs/trial-links.html#trialSequence) offline. We combined the saved calls after scoring. Each step adds three independent requests, one per topic. We keep each unordered pair of PMIDs once, even when a later request selected different sentences.

| Inputs combined | Additional matching pairs | Cumulative matching / distinct proposals | Cumulative input tokens | Cumulative output tokens |
| ---- | ---- | ---- | ---- | ---- |
| Top 32 | 11 | 11 / 11 | 50,772 | 11,071 |
| Add top 128 | 12 | 23 / 23 | 246,149 | 23,459 |
| Add full input | 10 | 33 / 34 | 806,154 | 37,614 |

Of the 12 added matches at 128, 11 needed at least one paper outside the first 32. All ten matches added by full input already had both papers in the top 128. The three full calls proposed 15 pairs. Four repeated a match and one new proposal had different registrations. Repeating the shorter request could also change the selection. The cumulative results use more calls and allow more proposals than a single pass. They do not establish which strategy is best at a fixed cost.

Regenerate the offline viewer with `bun paper-study.mjs --trial-html > trial-review.html`. Run `bun paper-study.mjs --links` to check the [record](docs/trial-links.json), input membership, positions and scores. Supply an optional directory containing the original Europe PMC core JSON snapshots named `joint.json`, `sleep.json` and `pain.json` to also recompute the masked inputs, complete rankings and request hashes. The insomnia snapshot combines both pages in order. Abstracts are excluded from the distribution. Index revisions can change a fresh search. One scored response per condition cannot establish general superiority over retrieval or distinguish model capability from input availability.

#### Check a literature update

[Guess which papers share a registration](docs/trial-links.html#trialYears). Choose a method and a pair. Reveal the numbers, open the source links, then move the slider to check when both papers enter the search. Your guesses stay in the page until reload.

We pooled the original three searches, retained one record per PMID and sorted by the hash of the PMID. We used the first publication dates from Europe PMC to split the set through 2022 (641 abstracts) and 2023–2025 (495). The sources were already known from the earlier comparisons. The new task asks for pairs across the cutoff. It does not simulate predicting the future. Both periods were visible at the same time.

The model received numbered, masked titles and abstract sentences with an earlier or later label. No explicit PMID, date, search position, topic or NCT metadata was supplied. Recognizable study names, dates and other clues can remain in the prose. The target label is agreement on the one NCT number each abstract contained before masking. The 56 shared numbers yield 102 cross-period pairs, some sharing papers.

We compared one pooled request and one request limited to the 128 distinct papers encountered first when ranking masked pairs across periods by TF-IDF cosine similarity. The cutoff and input hashes were fixed before requesting answers. A local comparison greedily takes the first five such pairs that reuse no paper. No method can earn more than five matches. Missing slots and proposals with invalid positions or two papers from the same period earn no credit. Explanations are ungraded.

| Method | Pairs available in input | Matches in five slots | Input tokens | Output tokens |
| ---- | ----: | ----: | ----: | ----: |
| Savant on 1,136 abstracts | 102 | 4 | 563,253 | 10,157 |
| Savant on 128 abstracts | 49 | 5 | 66,950 | 4,711 |
| Direct TF-IDF on 1,136 abstracts | 102 | 4 | 0 | 0 |

**Inspect pair 02 in the viewer.** This was the third raw proposal. The first had two earlier papers and was excluded. [PMID 34657160](https://pubmed.ncbi.nlm.nih.gov/34657160/) entered the paper list at rank 77. [PMID 35938348](https://pubmed.ncbi.nlm.nih.gov/35938348/) entered at 192. Their pair ranked 136th by similarity. Both abstracts cite [NCT02660385](https://clinicaltrials.gov/study/NCT02660385). This was the only pooled match missing a paper at 128. The other three were available but the shorter run selected different pairs. A deeper search could also expose the missing paper.

**What was already discoverable?** [PMID 36740924](https://pubmed.ncbi.nlm.nih.gov/36740924/) at rank 76 and the paper at 77 already shared this registration. The top 128 retained at least one cross-period pair for 36 of the 56 registrations. Both papers in the featured pair mention HeartSleep, which a targeted search could also find. The same pair appears in the [earlier single-topic census](docs/trial-audit.csv) at depth 110. Only this pooled ranking puts it beyond 128. This comparison tests which specific papers a reviewer sees. It cannot establish a new trial or unique model capability.

**What was visible?** We masked NCT numbers. Two of the five shortlist matches explicitly cited other registry IDs, KCT0002848 and ACTRN12610000495022. Two others cited registration dates. The lexical control ignores digits. New live requests mask both additional ID formats. Replays preserve the original inputs and scores. No model run here measures the stricter masking.

The two Savant runs together gave nine distinct matches in ten slots. Three more distinct matches came from the local control. The shortlist gave the most matches for five slots. The pooled run surfaced a link beyond the cutoff while consuming about 8.4 times the input tokens. A shared number warrants checking the studies before combining evidence. It cannot establish participant overlap or target novelty.

The period boundary uses the Europe PMC snapshot field `firstPublicationDate`. The two records show January 2022 and April 2023. Publisher dates can be earlier, including online editions of the [first paper](https://doi.org/10.1093/sleep/zsab252) and the [second paper](https://doi.org/10.1093/eurjcn/zvac072). Both records were already indexed by the cutoff (2021-10-19 and 2022-08-09). In a post-hoc check using the snapshot field `firstIndexDate`, 12 records change sides. Among the original proposals, three pooled matches, five shortlist matches and four local matches still cross the cutoff. The featured pair no longer qualifies. This check holds the proposals and ranking fixed. We did not reconstruct a historical search.

The first pooled request used 563,214 input tokens and hit the 10,000-token output cap. The next attempt raised only the cap to 32,768 and returned three eligible matches. Two proposals used papers from the same period. Both attempts stopped before running a shortlist. For the final comparison we grouped each input by period, preserving hash order within each group, and specified the two numeric ID ranges in the prompt. We fixed the inputs again before sending. One pooled proposal still fell within a single period and scored zero. We kept the other four and ran the shortlist once. These changes were exploratory and their individual effects remain untested. The app now reserves this higher allowance for a period comparison. Ordinary pair checks retain the original limit. The counts above measure the saved replies and are specific to this ordering and these searches.

Run `bun period-study.mjs` to check [the period recording](docs/periods.json) offline. With the original snapshots, `bun period-study.mjs PATH_TO_SNAPSHOTS` also checks source selection, ordering, masking, local rankings and request hashes, including the truncated attempt. The optional directory uses the same three files as the trial audit. No command here calls Savant.

#### One request or four

[Follow the same 128 papers](docs/trial-links.html#trialBlocks). We tested whether the way we grouped papers changed which pairs a reviewer could see. After the first five conditions, we froze the nine new request hashes and scoring rule in [the split record](docs/trial-blocks.json). For each topic, we reused the saved top 32 response and sent the next three groups of 32 separately. All four lists together contained exactly the papers in the earlier top 128 call. Each kept the original order by hashed PMID, the same instructions and the five-pair limit.

| Requests per topic | Knee | Insomnia | Low back pain | Total matches / proposals | First five per topic | Input tokens | Output tokens |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| One × 128 | 5 / 5 | 5 / 5 | 5 / 5 | 15 / 15 | 15 / 15 | 195,377 | 12,388 |
| Four × 32 | 12 / 12 | 17 / 17 | 14 / 15 | 43 / 44 | 15 / 15 | 197,367 | 51,953 |

Both methods filled the first 15 slots with matching pairs. Across all slots, eight matches appeared in both, seven only in the single requests and 35 only in the split requests. Each method had one matching pair with another shared identifier pattern in the masked text. All four groups together recovered seven of the ten initial full-only pairs, including three in the first five slots per topic. Two of the remaining three were split across requests. The third was together at ranks 27 and 28 and was omitted. Pooling all scored conditions increased the distinct matches from 38 to 58 of 289. The 231 other pairs were never proposed.

We alternated groups in rank order, taking one proposal at a time and skipping exhausted groups. The first five per topic measure what fits in 15 review slots. The complete lists show what four times as many requests and up to four times as many proposals can yield. The first five still use all four requests. There was no merging or second pass between groups.

Of 189 pairs sharing a registration in the three top 128 lists, 73 crossed group boundaries at 32 papers per request. Four of the 15 matches from the single requests crossed those boundaries. No individual group could propose those four pairs. Using the same order and varying the group size gives the following counts. These are input checks only.

| Papers per group | Pairs together out of 189 | Single-request matches together out of 15 |
| ---- | ---- | ---- |
| 8 | 88 | 10 |
| 16 | 96 | 10 |
| 32 | 116 | 11 |
| 64 | 143 | 13 |
| 128 | 189 | 15 |

A direct ranking of pairs gives a different baseline. We sorted all masked paper pairs by TF-IDF cosine similarity before checking IDs, allowing papers to repeat. The first five pairs per topic contained eight matches in total. The ten pairs originally unique to full input ranked between 15 and 102 in their respective lists. Inspecting more pairs by hand could also surface them. A list of K pairs can require reviewing more than K papers.

The choice of 128 was informed by earlier results. The runs use a single grouping and one scored response per input. Other retrieval methods, overlapping groups, different orders or repeated runs could change the outcome. This test measures whether two papers cite the same registration. It cannot establish participant overlap, validate the explanations or show an advantage over a different model.

Run `bun paper-study.mjs --blocks` offline to rescore. Pass the original snapshot directory as a second argument after `--blocks` to rebuild the masked requests and direct pair ranks too.

#### Count every pair

[Explore the full set](docs/trial-links.html#trialCoverage) or [download the pair audit](docs/trial-audit.csv). We counted all unordered pairs sharing an NCT number within a topic, even when no response proposed them. The three topics contributed 108, 88 and 93 pairs. None of the 289 PMID pairs recurred across topics. They represent 134 registration numbers. Three papers citing the same number contribute three pairs, but only one can be proposed in a single response because a paper can appear only once.

| Input per topic | Matching pairs in input | Maximum disjoint matches within the budget | Matches selected |
| ---- | ---- | ---- | ---- |
| BM25 top 8 | 1 | 1 | 1 |
| TF-IDF top 8 | 10 | 6 | 6 |
| TF-IDF top 32 | 45 | 15 | 11 |
| TF-IDF top 128 | 189 | 15 | 15 |
| All abstracts | 289 | 15 | 14 |

For each registration, divide the paper count in that input by two and round down. Sum those counts, cap the sum at five per topic, then add the three topic totals. Both top-eight runs reached their limits across the three topics. Retrieval restricted what those calls could return. At 128 the larger selection already offered enough candidates to fill the budget.

The five conditions together produced 38 distinct matches. Ten appeared only in full responses. Both papers of each of those ten were available at 128. The remaining 251 of 289 pairs did not appear in those five conditions. With at most five suggestions per call, this experiment tests a small review queue. It cannot tell us whether the model would recognize each omitted pair if asked directly.

The slider counts input coverage without calling the model. At a depth of 128 per topic BM25 retained 47 of 289 pairs and TF-IDF retained 189. Only the TF-IDF input at 128 was sent to Savant. The two depth columns in the CSV give the first cutoff at which both papers were present. The next five flags mark selection by each original response (1 or 0). The last three columns give the four-way split status (outside, apart or together), interleaved pick number within the topic (0 for no pick) and direct TF-IDF pair rank (empty when unranked). The [original record](docs/trial-links.json) and [additional calls](docs/trial-blocks.json) include the responses before scoring.

```sh
bun paper-study.mjs --links
bun paper-study.mjs --link-audit | cmp - docs/trial-audit.csv
bun paper-study.mjs --trial-html | cmp - docs/trial-links.html
```

### Compare literature inputs

Run `bun app.mjs` and open [the literature comparison](http://127.0.0.1:4387/?demo=papers). The replay needs no API key. Each card links to a public abstract. The slider changes only the local count of available papers. The recorded answers stay fixed.

* **Two trials.** We added [a 2003 trial](https://pubmed.ncbi.nlm.nih.gov/12609940/) and [a 2022 trial](https://pubmed.ncbi.nlm.nih.gov/35939577/) to 495 Europe PMC abstracts as known checks. The topic ranked these trials 46th and 374th by TF-IDF. Trial clues selected with hindsight moved them to 1st and 7th. Neither top-eight hypothesis met the two-source support requirement. The guided input contained both trials, yet the final report retained neither citation. Compare the top eight for each query, ten batches followed by synthesis, and all 497 abstracts together. Both larger workflows cited both papers. Only the single input retained both estimates and confidence intervals among those two workflows. The outcomes and measures differ. Keep the trial results separate.
* **A missing caveat.** We screened 225 abstracts published through 2025 from the same search snapshot. All conditions supplied FGF23 and VDR as candidate symbols. We tracked three papers chosen after seeing the full run. The BM25 topic search missed all three in the top eight. Adding both symbols still left the [qualifying paper](https://pubmed.ncbi.nlm.nih.gov/39683539/) at rank 58. Adding related terms recovered all three in eight papers. One of the other citations describes an aim and another comes from a review. This exercise measures overlap with the full answer. It cannot establish recall or novelty.

Both rankings use each paper's highest scoring 1,200-character passage. Savant received the complete selected abstracts. Each condition contributed at most one answer. The guided trial review retried once after a disconnection. The record counts only saved responses. The full and split answers came from earlier runs. Topic wording, prior knowledge, passage scoring and model variation can affect the comparison. This is a retrospective example from one topic. It does not test other models or clinical outcomes.

Run `bun paper-study.mjs` to check the [saved record](docs/paper-comparison.json) and recompute the counts. It stores IDs, ranks, model assessments, usage and citation fingerprints. The original response files and abstract snapshots are excluded. With the two original snapshots, `bun paper-study.mjs trials500.json literature/input.json` also checks document order, ranks, quote offsets, hashes and the sequence of numbers in the trial citations. The public index changes over time.

A [separate recorded task](docs/literature-results.json) used 14 curated abstracts, two topics and three query wordings per topic. Savant matched both reference estimates, intervals and directions on six of six full inputs and four of six TF-IDF selections of up to eight papers. One selection omitted a trial and another lacked a verified citation. These are repeated queries on the same papers. Keep the scores separate from the larger runs.

### Review a target from the literature

In each target evidence panel, open **Would a short search keep these papers?** to compare the original query with one that names the symbol. Choose a cutoff or edit the terms. This local BM25 check prefers one full text per paper and counts matching passages separately. The target report includes the last comparison and its query. Editing the query or limit clears that result.

Open **/app#literature**. Use a public query about a human noninfectious disease. Check provider failures and the number retrieved. Page through PubMed and Europe PMC and request available PMC bodies. A search can miss papers or include several versions of one paper. Inspect publication alerts and review labels. Missing metadata can hide reviews, corrections and retractions.

1. Open **Check gene symbols with HGNC**. Load the public table or select a complete TSV locally. Check the source passage for abbreviations, aliases and conflicting matches. The report records the table digest.
2. Open **Explore beyond the query**. A symbol needs attributable passages in two distinct papers and must be absent from the query. The Savant draft requires 1–150 unambiguous exact approved symbols. It adds eligible papers across the collection, including those without a local symbol match. Inspect the full selection and question before sending. A returned candidate needs the symbol in quotations from two files. Reviews and overlapping cohorts can still repeat the same finding.
3. Use **Target Discovery Atlas** to follow shared papers and dated passages. Open **Target evidence**, choose the verified identity, then check Open Targets and ChEMBL individually. The checks send the displayed IDs. They return up to 20 disease associations and up to 20 mechanism records for a unique human single-protein match among the first 10 target results. A missing match leaves prior work uncertain.
4. Record the scope, source IDs, reasoning and objections. Potential novelty requires both checks, reviewer confirmation and two publications after excluding recognized reviews. Review any ambiguous language, intervention reports, registrations and alerts. The labels document a provisional assessment within the search. They cannot establish novelty, safety or efficacy. Save the JSON or standalone HTML before changing the search. Both can contain passages and private notes.
5. Use **Second Chances** to revisit an objection across at least two publication years. The patent link prepares a query in a separate tab for review. **Discovery Radar** compares ten Europe PMC results with this screen on demand or hourly while the tab is open. Refreshing the screen stops checks. Additional records can predate the original search. Preparing a reassessment makes no model call.

For a separate **Historical backtest**, set a cutoff year before searching. Lock up to three picks to reveal later mentions alongside the same number of frequent earlier symbols. Inspect excluded records and save the JSON. This comparison uses current rankings and metadata. Mentions measure follow-up visibility only. A present-day search cannot recreate the exact information available at the cutoff.

### Reopen a saved collection

Use **Choose files** and pick one `.radar` file by itself to work with the text saved at that time. The snapshot must contain at least two files. This replaces the selected sources, leaves out saved claims and resets the analysis to full input. If a question is present, you can cancel before it is cleared. Opening the snapshot makes no model request. Review the restored paths and any sensitive material before sending.

Use **Load previous snapshot locally** instead to keep today's selection and compare it with the saved text. Filtering today's files by year cannot undo edits made after that year.

Radar can also export the selected files as an unencrypted .radar snapshot. In a later session load it as the baseline and scan the current selection to inspect earlier text for changed or removed files. Store snapshots privately. They do not include review decisions. To preserve the last claims and their selected source links, explicitly enable the plaintext claim option before saving. Claim text itself can contain sensitive information. Loading the snapshot restores those links for local comparison and replaces the previous baseline. No folder is monitored while closed.

Run `bun patent-evaluation.mjs` for the holdout and fixed 40/64 comparison. With the original local public corpora, `bun public-study.mjs --paired > inputs.json` exports the six requests without sending them. Keep document order and prompts unchanged. Use `bun public-study.mjs --paired responses.json` with an array of objects containing model, digest, parsed data, ms and usage. The digest identifies the prepared request. It cannot attest to a provider's actual input.

### Review the PowerToys case

Open “Public case” in the offline Atlas. Read the first 80 releases’ proposed pattern, inspect the 20 later release links and record your assessment before revealing the second Savant call. The model did not specify a measurable future event. This case is retrospective and the second call is not independent human validation.

The public-forward.json replay includes the original later response alongside the checked passages. Only one of five passages matched the cited release exactly. One source index was corrected by unique literal match. Two pull request IDs located original lines for inspection. One unverified excerpt was excluded. The packet includes hashes of the original release bodies. GitHub release notes can change after capture.

### Independent model check

Open “Independent model check” in docs/discovery-atlas.html. Each case freezes a proposal and criteria from the first 30 of 40 releases. Savant and Claude Opus receive the same later ten and criteria in separate calls. Neither receives the other verdict. The two case-specific rules were added after inspecting the responses. They are retrospective checks, not a preregistered benchmark. A line match does not establish that a claim follows from it.

Run `bun test` and `bun atlas-demo.mjs` offline. The shipped docs/integrity-runs.json contains selected original lines and fingerprints, not full release archives. A live rerun requires local GitHub release arrays in .lab/powertoys.json and .lab/ts-releases.json. The explicit commands `bun integrity-study.mjs --send` and `bun integrity-peer.mjs --review` send public text to external services and may incur costs. Use a clean working directory. Sent markers prevent automatic resends. The peer command requires a Claude Max CLI login. Use `bun integrity-peer.mjs --collect` in a fresh output directory with those local results to build the replay. The collector refuses to overwrite an existing replay.

### Evidence confidence and frozen release benchmark

New business, patent and literature reviews request a confirmation rule, a falsification rule, literal spans and a verdict. Open **Evidence confidence** in a hypothesis to inspect them. The local check compares each span with verified passages on the corresponding side. It flags missing rules and inconsistent directions. It cannot establish that a passage logically entails a condition. Supporting source groups merge shared identifiers, cohorts, language variants and repeated long passages. Group counts do not prove independence. Interactive exports show the analysis-time record, not a fresh source check. Old reports have no such record.

Under **Visualizations → Folders & years**, open **Frozen benchmark**. The GitHub CLI and uv release snapshots use an exact, case-sensitive first-line rule. Nineteen bodies have a qualifying URL and one does not. This is a location test, not a discovery or reasoning score. A deterministic search is sufficient. The two model inputs and expected positions were hashed before submission. The archive includes the lock, selected evidence and scores. Full inputs remain local in .lab/locked-release-inputs.json. Pass those inputs as the third argument to verifyScores to check the digest and recompute every grade. Without them the viewer checks the stored results for consistency only.

For a new snapshot in a fresh copy without previous locks or outputs, run `bun release-benchmark.mjs --freeze` to fetch ten releases per repository, then inspect the inputs. Only `bun release-benchmark.mjs --send` sends this snapshot to Savant and may incur costs. New snapshots may cover different releases.

## What reached the last request?

[Take the tour](https://serendipity.modelina.ai/demo#tour) and expand the table after correcting proposal 05. The three columns count papers retained from the three complete full-input matches. Each row is a separate final input. Presence makes a match possible. It does not guarantee one.

| Saved input | 01 of 5 | 02 of 3 | 04 of 3 | Exact groups among all 16 |
| --- | ---: | ---: | ---: | ---: |
| Full | 5 | 3 | 3 | 3 |
| TF-IDF | 4 | 0 | 2 | 0 |
| BM25 | 0 | 2 | 2 | 0 |
| Dense | 1 | 0 | 1 | 1 |
| Hybrid | 0 | 0 | 2 | 0 |
| Two rounds | 3 | 0 | 0 | 2 |
| Combined | 1 | 2 | 2 | 1 |
| Adaptive | 2 | 0 | 0 | 0 |
| Split and merge | 3 | 0 | 0 | 1 |
| Answer-aware 214 | 5 | 3 | 3 | 2 |

The eight middle rows recovered three distinct registrations in total. None overlapped the full read's three, for a retrospective union of six. This differs from the [five-collection comparison](#compare-five-collections), which also counts other local methods. With the 214 records selected after seeing the answers, correcting period assignments changes two matches to four.

What if a reviewer can only check five suggestions? Alternate valid proposals in original slot order from the full read and two-round retrieval. Skip identical paper sets. Stop at five. Both starting orders gave four exact and one mixed. Counting every slot instead gives five exact in ten. The two runs together used 315,659 input tokens, 28,468 output tokens and 386.148 summed seconds. The five-slot rule was devised after seeing results. Changing the merge order reuses saved responses and does not test a new inference or equalize costs.

Run this locally to recalculate the counts.

```sh
bun -e 'import {comparisonStudy} from "./context-study.mjs"; const {coverage,blend}=comparisonStudy(); console.log(coverage,blend)'
```

### What fits a fixed budget?

For an illustrative input rate of $0.10 and output rate of $0.50 per million tokens, multiply the two recorded token counts by their respective rates, sum and divide by one million. The full run costs $0.03834, two rounds $0.00746, both together $0.04580 and splitting with a merge $0.07895. Under a $0.04 ceiling either single route fits. Combining them or splitting does not. With a 60-second ceiling on summed calls, only two rounds fit among those options. This filters saved runs and does not estimate what another search could find by spending the remaining budget.

For a closer comparison of elapsed times, the [1,002-record runs](#test-another-collection) took 270.0 seconds for full and 270.7 for TF-IDF, with one and zero matches respectively. No run here controlled both time and spend. Output limits matter, especially when a split request stops early.
