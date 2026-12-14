# Serendipity demonstrations and evidence

## Would you count these separately?

[Try your own search](trial-links.html#searchFirst) · [Open the five proposals](trial-links.html#reviewLeads) · [Compare saved runs](trial-links.html#compareRuns) · [Watch the 54-second replay](search-replay.mp4) · [Watch the review](review-leads.mp4) · [Reproduce the results](../GUIDE.md#review-five-proposals)

SubQ Savant read 1,201 masked records in one request. In proposal **04**, two papers fit the TF-IDF top 128. The third ranked 611th. Reveal the three registration numbers, then compare **05**. A search can isolate those exact papers and still mix trials.

The complete input recovered three of sixteen eligible groups. Neither 128-record input contained all members of those three groups. Seven local methods recovered five other groups. Turn off **Savant · all** in [the comparison](trial-links.html#secondLook) to see the difference. Review decisions and notes stay in the tab until exported. A common registration alone cannot establish participant overlap.

### Search the same records

In **05**, select **revascularization**, then **Compare with Savant**. Check the words in Savant’s explanation. Choose **Search these words** to find the paper that shares the starting pair’s registration. On four other collections this rule preserved only one of four correct proposals and found no new exact groups. [See all 25 slots and reproduce the comparison](../GUIDE.md#what-would-a-reviewer-lose-by-accepting-the-search-results).

In **04**, select **statistics** and compare. Switch between your 15 results, Savant’s three papers and the papers sharing the trial ID. Each dot keeps its original input position. Expand the source list and focus a link to locate that paper. Of 19,649 searches combining up to three words shared by the two starting records, three returned the exact group. We chose the starting records after seeing Savant’s proposal.

To check the effect of the five-proposal limit, run `bun discovery-check.mjs --proposals`. The three local methods keep their original eight-neighbor lists. On the 1,201 records, BM25 recovered proposal 01 at position 34. None of the three methods recovered 02 or 04 even after exhausting their lists. This retrospective check covers those three methods with one grouping rule.

## Earlier demo · Three papers. How many trials?

[Try the three inputs](trial-links.html#oneTrial) · [Watch the 56-second comparison](second-look.mp4) · [Inspect all four outcomes](trial-links.html#contribution) · [Run the offline checks](../GUIDE.md#compare-every-eligible-group)

Open the downloaded HTML in a browser. No API key is needed. Switch from **All 1,136 papers** to **Top 128** and **64 + 64 neighbors**. The three circles turn into crosses. These papers ranked 233, 266 and 946, and neither shortlist included any of them. Follow the links to check all three against the same registration.

[Compare ten methods](trial-links.html#fiveChoices). Turn off **Savant · all**. Six complete groups become five. The lost group is NCT03589703. Restore it and remove **Savant · 64 + 64 neighbors**. Two other groups disappear. The local split and merge contributes a fourth distinctive example. All ten methods together missed 16 of 22 eligible groups.

**Does the pattern repeat?** Switch collections. On 812 papers BM25 found two groups and Savant found none. On a fresh collection of 350, none of the six completed methods recovered a full group. The stopping rule left two shortlist calls unrun. [Inspect the scores](discovery-check.csv) · [Reproduce the comparison](../GUIDE.md#what-changes-without-the-full-input)

**Trace an individual registration.** On a fourth sample of 1,201 records, Savant on the full input recovered 3 of 16 eligible groups. The seven local methods together recovered five. Across all completed methods, 8 groups matched exactly. Within five proposals per method, only full Savant recovered NCT01927367, NCT03117881 and NCT03851653. [Open the 1,201-record comparison](trial-links.html#secondLook) and select **Where did each group drop out?** to inspect missing papers, mixed registrations and proposals. The [earlier film](scope.mp4) covers the first three collections. [Check the fourth sample](../GUIDE.md#check-a-fourth-collection)

[Try a two-word search](trial-links.html#wordCheck). We picked the words after reading Savant’s answer. On the same masked input, **acupressure** matches 12 papers. Adding **point** leaves exactly the three Savant grouped. This is a way to check the lead once you have it. Neither original shortlist included any of the three papers.

Choose **Compare all 22 groups** and start with **All papers only**. Now choose **64 + neighbors only**. For one of those groups the full input contained every paper, yet Savant did not propose the exact group. Those are two different ways to miss a connection.

The earlier video replays nine screens with editorial captions in 56 seconds. Show the full input, both shortlists and the lost group. Repeat the two-word search and show the negative results. On the fourth collection, follow the five records of NCT03851653 and remove the full call again. Each result comes from a saved call or a local calculation. The [990-paper study](../GUIDE.md#blind-grouping-on-990-papers) hit its output limit. [Review only the local proposals](trial-links.html#blindGroups).

[Watch the 56-second film](trial-groups.mp4) · [Open the saved comparison](trial-links.html#trialGroups) · [Reproduce all 20 slots](../GUIDE.md#reconstruct-a-group-of-papers)

Open **Find complete groups** and use **All 1,136 → 05**. The film shows the recorded outputs with editorial captions. Choose **Check the search cutoff** and move from 945 to 946 to bring in the sleep analysis. The local comparison added after the saved calls reconstructed one group exactly. [Audit all 22 registrations](trial-depth.csv). Each of the three Savant requests had five slots. The full call scored 2/5, the top 128 scored 1/5 and the expanded shortlist scored 3/5. The full call had a different exact match from both shortlists. This is one comparison on a previously examined sample. The result does not establish universal superiority or participant overlap.

**[Stress test on 812 different papers](trial-links.html#replication)** · The original full request scored 0/5. The only proposal missed the two-period requirement. We stopped the comparison, revised the answer format and tested the change on those same papers. The revised full run scored 0/5. We stopped before either shortlist. The local method scored 0/5. Neither run recovered an entire group beyond both shortlists. [Study design and per-input scores](../GUIDE.md#repeat-on-a-disjoint-sample). Keep the initial failure and exploratory revision separate.

**Test a limit of full input.** [Review Q5 and Q7](trial-links.html#thirdReview). With one starting paper per question, each pooled shortlist preserved a possible pair for all six answerable questions. Savant matched three numbers with each shortlist and one with all papers. The first pair from local search matched five numbers and suggested four wrong ones. [Reproduce the comparison](../GUIDE.md#test-what-survives-a-shorter-search).

**Would better search recover the missing evidence?** [Try a new sample](trial-links.html#registryCross). Selecting pairs by trial kept enough evidence for all ten answerable questions in 92 papers. The 115 nearest papers covered six. Savant matched two with the nearest papers and proposed one wrong number. The three-way model comparison remains incomplete. [View the comparison](registry-search.png) · [Check errors, withheld answers and five controls](../GUIDE.md#compare-search-strategies-on-new-papers).

**Can you trust the first two papers that agree?** [Try Q11](trial-links.html#registryAudit). Ranks 2 and 3 share the wrong number. Savant picked ranks 1 and 17 in both full runs. Only one matching paper survived the 111-paper shortlist. Increase the cutoff from 16 to 17, then try Q15, where the result changed. Across 10 answerable questions, the two full runs matched 4 each and the two shortlist runs matched 2 and 3. [View the screen](registry-demo.png) · [Check all 15 cases, including five controls](../GUIDE.md#repeat-the-registration-check).

**A reviewer’s decision.** [Withhold one number](trial-links.html#missingNumber). Compare the other members of Savant’s group with the two closest papers. [Repeat on the second sample](trial-links.html#anotherNumber). Then [inspect the shared source](trial-links.html#checkAgreement). Both methods use PMID 29246188, both suggest NCT02323412 and the withheld paper lists NCT03704363. This exploratory check uses existing answers. [All results and limits](../GUIDE.md#trace-a-missing-registration).

**Try a local alternative.** Choose **Search without a starting paper**. With three neighbors per paper, the featured set ranks 496th among 2,014 triples. That comparison was added after the film. The [audit](triple-search.csv) covers both samples and every eligible registration. A reviewer willing to read enough candidates can find this group locally.

**After the film, give search a head start.** Choose **Start with one known paper**. The last paper entered the original ranking at 946. Starting from PMID 40152243 brings both other papers into the first three neighbors. Try PMID 31959226 instead. Now it takes 64. The point is how to find a starting paper when you do not know which connection to look for. [Recalculate every rank offline](../GUIDE.md#search-from-one-known-paper).

**Second interaction.** In [the original group](trial-links.html#trialGroups), keep the three papers and reveal the numbers. In [the 812-paper sample](trial-links.html#replication), choose **Add and check**. A local search used the three papers Savant linked, including rank 355, to find rank 34. It fills one gap without changing Savant’s score. Automatically adding every suggestion would also spoil seven exact proposals. [Check the counts](../GUIDE.md#check-one-more-paper).

### Replay a near-capacity request

[Compare the original calls](discovery-atlas.html#runs) · [Check the input budgets](#same-archive-smaller-requests)

Start with 17,550 synthetic records. One Savant request took 3,815,474 input tokens. The four-call route also recovered all three groups and finished faster. Even its smaller extraction steps each exceeded 1.26 million input tokens. Switch to 5,400 records. **Merge excerpts** has nine exact quotations but reconstructs zero complete groups. **Restore selected records** and **One request** each reconstruct all three. Inspect the saved proposals to see why quotation accuracy alone misses the problem. The separate public-record demo tests which papers survive selection.

### Let the reviewer vary the search budget

[Try a wider search](trial-links.html#searchDepth) · [See the cutoff at 717](search-depth.png) · [Download all 270 comparisons](search-depth.csv)

1. Select NCT03851653 in the 1,201-record collection. At 128, open the missing TF-IDF link to inspect PMID 40023509. Choose **Jump to 130**. All five records now fit.
2. Reset to 128 and choose NCT03117881. Pool the four lists. Even with 291 distinct records, the input is incomplete. Choose **Jump to the first complete pool** to see the 1,076 records required at 717 per list.
3. Choose **Check the actual proposals**. Only the original runs have saved answers. Changing the slider measures which records a reviewer could see. No new inference takes place.

### What if one search gets the whole allowance?

[Compare equal record limits](trial-links.html#equalRecords) · [Screenshot](record-budget.png) · [Reproduce the counts](../GUIDE.md#compare-the-same-number-of-records)

Keep 128 per list and inspect NCT03851653. Pooling leaves 291 distinct records and retains four of its five members. TF-IDF alone at 291 retains all five. Select NCT03917992 under **Inspect a difference**. The hybrid ordering includes that whole group at 291 even though TF-IDF misses it. With 512 per list, TF-IDF at the resulting 911-record cap includes all three groups found in the full run. This is a local test of which evidence survives selection. It leaves the saved model answers unchanged.

### Screenshots from the comparisons

[Fourth sample](second-look.png) · Three complete groups from the full request. The circles show records present in each input. Crosses mark omissions. The legend identifies the group that contains a book chapter.

Use the [full input](all-papers.png) followed by the [expanded shortlist](with-neighbors.png). Both screenshots show saved calls on the same papers. The dots represent membership in a request. They do not measure attention.

**Alt text for the first image.** Savant grouped the back pain results, trial protocol and sleep analysis at search ranks 233, 266 and 946. All three share one registration. The full run recovered two complete groups in five slots.

**Alt text for the second image.** Three crosses mark papers missing from the 128 records selected using 64 seeds and their neighbors. This run nevertheless recovered three complete groups in five slots.

## Earlier demo · The paper at rank 192

[Watch the 56-second film](trial-update.mp4) · [Try the review](trial-links.html#trialYears) · [Check the protocol and earlier attempts](../GUIDE.md#check-a-literature-update)

Open **Compare across years** in the downloaded HTML. Reveal the second pair from Savant’s 1,136-abstract run. The titles describe different questions. [PMID 34657160](https://pubmed.ncbi.nlm.nih.gov/34657160/) and [PMID 35938348](https://pubmed.ncbi.nlm.nih.gov/35938348/) share a registration number. Lower the slider to 191 to see why the pair could disappear from a review. The slider recomputes input coverage locally.

The top 128 gave five matches in five slots. The full run gave four, one of which required a paper beyond 128. One proposal linked two earlier papers and scored zero. Dates follow Europe PMC publication records. The two highlighted papers both mention HeartSleep and were already indexed by 2022. Paper 76 and paper 77 also share this NCT number. The difference is which papers could be paired. Two shortlist matches explicitly used alternate registry IDs. The film uses saved results with captions. Its last two scenes show a separate experiment splitting 128 papers per topic into groups.

## Two papers. One trial?

[Watch the 51-second film](trial-review.mp4) · [Reveal a registration](trial-links.html) · [Check a false match](trial-links.html#miss) · [Inspect the scores](../GUIDE.md#count-every-pair)

We hid NCT numbers and asked Savant to connect papers by study details. One request read all 360 knee abstracts. It paired PMIDs 31613885 and 37839506, which entered the TF-IDF list at positions 41 and 40. Both cite NCT02333656. A reviewer can now check whether counting the papers separately would double-count evidence.

Across the three topics in the film’s original five conditions, ten matching pairs appeared only in the full responses. All ten were also available in the top 128. That shorter input actually scored more matches overall. The film uses excerpts from the saved replay with English captions. The interactive version also supports Japanese.

[Try the follow-up experiment](trial-links.html#trialBlocks). Switch between one request and four groups of 32. The same 128 abstracts entered both conditions in each topic. Savant paired [PMID 37342036](https://pubmed.ncbi.nlm.nih.gov/37342036/) and [PMID 34103317](https://pubmed.ncbi.nlm.nih.gov/34103317/) in one request. They cite [NCT03806491](https://clinicaltrials.gov/study/NCT03806491). Ranks 41 and 98 fall in different groups. Four of 15 single-request matches crossed a boundary. At five slots per topic the two approaches tied at 15 matches. With a larger review queue, four requests found 43 matches in 44 proposals. [Review the protocol](../GUIDE.md#one-request-or-four).

## Other demonstrations

[Watch the one-minute film](serendipity.mp4) or [advance the same nine scenes by hand](before-the-question.html#tour). The film is silent. All results are from saved runs.

[Start with the Python search challenge](before-the-question.html). Open the downloaded file, try your own words and reveal the saved answer. [Watch the 84-second tour](discovery-tour.mp4) or download [Discovery Atlas](discovery-atlas.html) and open it locally. Both work offline without an API key. The tour is silent and captioned.

![Recorded museum and mountain railway discovery](atlas-demo.png)

### Four questions before seeing the answer

[Try two decisions](before-the-question.html#judgment) in the downloaded challenge. Each case asks two questions twice. Make the first choices using one passage. Read the second passage and decide again. At the end, inspect each source trail or save a CSV of your choices. The page sends no answers anywhere.

The Python example uses the passages cited in two [package checks](#should-the-build-pass). The Django example uses [two corrected release paths](#what-breaks-after-an-upgrade). We chose the examples and wrote the questions after examining the runs. The first reading is a controlled omission. It does not reproduce a retrieval algorithm. The scores compare a reader’s answers with our interpretation at each step. A separate count holds the expanded reference fixed to distinguish corrections, reversals and unanswered questions. They are separate from model scores and do not measure outcomes for a population.

## What the demo establishes

Savant 1.4 received 3,815,474 input tokens in one call. The saved answer contains three proposals and nine literal references. The museum passages occur at one-based positions 4,876, 10,726 and 16,576. The model proposed caching just the next audio segment. A trial would need to test the storage budget and confirm the route has enough sync points.

Each search runs after discovery with a Japanese problem query. Keyword search kept one museum passage, BM25 kept two, and both kept all three library passages. The original model did not receive any of these queries. This compares which passages remain accessible. It does not measure the success of a retrieval agent or establish that smaller models cannot solve the task. Removing a passage changes the local checklist. It never requests a new inference.

## What changed between releases?

[Download the interactive comparison](between-releases.html) or [run it locally](http://127.0.0.1:4387/between). [Review the frozen plan and responses](reversals.json).

Savant looked for one component that enabled a setting, stopped enabling it, then enabled it again. We asked for an earlier rollout and reversal within one minor release if available. We chose the task after inspecting the release history. The task prompt gave no target setting or versions. The input records kept their version numbers. We withheld the scoring key. This is one known example. We scored five exact record IDs and did not grade the explanations automatically.

Check the Kubernetes controller manager's opt-in for WatchListClient in [1.32](https://github.com/kubernetes/kubernetes/blob/v1.35.0/CHANGELOG/CHANGELOG-1.32.md#L1650), [1.33](https://github.com/kubernetes/kubernetes/blob/v1.35.0/CHANGELOG/CHANGELOG-1.33.md#L1407) and [1.34](https://github.com/kubernetes/kubernetes/blob/v1.35.0/CHANGELOG/CHANGELOG-1.34.md#L727). In 1.31 the notes record both the [earlier change](https://github.com/kubernetes/kubernetes/blob/v1.35.0/CHANGELOG/CHANGELOG-1.31.md#L2077) and the [revert](https://github.com/kubernetes/kubernetes/blob/v1.35.0/CHANGELOG/CHANGELOG-1.31.md#L2300). The [general default](https://kubernetes.io/docs/reference/command-line-tools-reference/feature-gates/) for WatchListClient differs from the controller manager's choice. The API server's WatchList is a separate gate. The two outer releases alone say nothing about the intervening behavior.

| Method | Final records | Available / 5 | Matches / 5 | Calls | Input tokens | Output tokens | Client seconds |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| All entries | 2923 | 5 | 5 | 1 | 113397 | 2747 | 17.8 |
| Search | 70 | 2 | No answer | 1 | 3042 | 10000 | 159.0 |
| Search + names | 173 | 5 | 5 | 1 | 7933 | 1476 | 13.3 |
| Split and merge | 100 | 5 | 5 | 6 | 118281 | 13785 | 202.3 |

Times sum recorded calls in each workflow. They exclude local search and encoding. Each workflow ran once.

All inputs use the same 2,923-entry pool. From the [Kubernetes 1.35.0 tag](https://github.com/kubernetes/kubernetes/tree/v1.35.0/CHANGELOG), we took top-level, single-line bullet text preceding a pull request reference in stable release sections from 1.25 through 1.34. We excluded lines with handles, URLs and certain security terms, stripped attribution suffixes, retained version numbers and sorted by a SHA-256 hash. No raw archive is included. Each record has a numeric ID. The same final task and 10,000-token output cap applied to every method.

- Search combined the first 16 BM25 results and the first 16 MiniLM results for each of three author-written queries in [the script](../reversal-study.mjs). It supplied 70 unique entries. Savant reached the output cap. No scored answer was available.
- Search + names added all entries sharing a mixed-case identifier with any of the 70 hits, limited to identifiers occurring in at most 24 entries. One expansion recovered the full answer key. Savant identified all five rows with 7,933 input tokens.
- Split and merge gave two consecutive minor release families to each of five calls. Each could nominate 20 IDs. The final call received the original selected text in archive order.

These results compare specific workflows with unequal budgets. The recording gives no basis to claim that the whole input was necessary for this example. The demo hides the middle release for the reader. Savant received its own input directly. We recorded API usage and client elapsed time. A digest verifies local consistency only.

### Did the Japanese workspace find the same change?

We ran the general workspace separately with the same records grouped by file. It asked for temporary changes without specifying a setting. Each variant ran once. The five-record scores above apply only to the dedicated task.

| Citation format | Matching locations out of 3 | Accepted candidates | Review of the claim |
| ---- | ---- | ---- | ---- |
| Text IDs | 0 | 0 | Explanations appeared in the ID fields. |
| File and line numbers | 3 | 1 | Unresolved. The claim covered two different settings. |
| File and line numbers with a narrower instruction | 3 | 0 | The scope included instructions and exceeded the 1,500-character limit. |

The current workspace uses file and line numbers. All three locations matched the reference in that run. A separate Savant call found that the 1.34 entry explicitly enabled WatchListClient for the controller manager but only described WatchList on the API server as beta. That left the broader claim unresolved. We stopped before removing individual lines in every variant.

[Inspect the Japanese workspace calls](reversal-workspace.json). The verification command below rebuilds each request, checks the saved response against the local validation rules and reports the matching locations separately from accepted claims.

### Reproduce the release comparison

Run `bun reversal-study.mjs` for the saved scores. To rebuild the corpus, selections, prompts and reference locations, download the ten Markdown files and verify them locally. These commands make no inference requests.

```bash
work=$(mktemp -d)
for minor in 25 26 27 28 29 30 31 32 33 34; do
  file="CHANGELOG-1.$minor.md"
  curl -fsSL "https://raw.githubusercontent.com/kubernetes/kubernetes/v1.35.0/CHANGELOG/$file" -o "$work/$file"
done
bun reversal-study.mjs --verify "$work"
```

The verification uses the saved MiniLM rankings. To recompute them, put the [pinned model and tokenizer](#can-semantic-search-recover-both-discoveries) in that same directory before running these commands.

```bash
bun reversal-study.mjs --prepare "$work" > "$work/inputs.json"
uv run --no-project --python 3.12 --with onnxruntime==1.32.0 --with tokenizers==0.23.3 --with numpy==2.5.5 python fusion_rank.py "$work"
bun reversal-study.mjs --verify "$work" "$work/dense.json"
```

## Who still pays the Saturday fee?

[Try the local replay](http://127.0.0.1:4387/?demo=fees) after starting `bun app.mjs`. [Inspect all nine recorded responses](reconsider.json).

Search for “Saturday handling fee” and inspect the hits. Answer whether both visitors should pay before revealing the saved changes. Choose again and identify the decisive citation. The CSV records your choices against the scenario key. Trying the targeted query later leaves your initial comparison intact.

Savant received 1,056 synthetic committee records in one request (138,788 input tokens). We asked for changes to earlier decisions without naming a site, a fee or a customer group. It identified the 2024 rule, a 2026 waiver for independent booksellers and the statement that school libraries still pay. The app restored line 3 of records 177, 881 and 529 from those addresses.

Three separate calls tested the bookseller claim with the cited lines alone. Savant found support with all three, withheld judgment without the waiver and found support without the library example. These calls test sensitivity to the supplied lines. The same model made all three judgments.

We chose the demo query “Saturday handling fee” after seeing the result. Its top eight BM25 files omit the waiver. With an author-selected query that names the site and the pickup conditions, Savant found the same three lines using just eight complete files (1,403 input tokens). The 48-record pilot used the same three clues. The repeated templates and one change make this a demonstration of the workflow. A person who knows what to look for can solve this case with search.

Run `bun reconsider-study.mjs` to reconstruct the three inputs, check the request fingerprints and replay the recorded answers. The command makes no API calls.

## What a smaller workflow can do

At 5,400 synthetic records the one-request and ID recovery runs both reconstructed three groups, while merging selected excerpts reconstructed none. The ID route took less elapsed time in this recording. Each group requires all three reference lines in the same answer item. This measures grouping only.

In a separate replay with a distinct administrative note on every record, both routes recovered 3/3 groups and 9/9 exact quotes. One request took 57.5 s (estimated $0.1294). Three sequential selections plus one merge took 106.7 s ($0.1312 estimated). See docs/discovery-noise.json. The clue records still have an extra line and the order is fixed. A single trial cannot establish a general speed or accuracy advantage.

On the larger ledger a simple frequency filter isolates all nine clues. Adding one distinct administrative line per record preserves the clues but leaves every record in that filter. The first-nine control is an unranked slice, not a retrieval agent. Modified inputs have no model scores.

The Birch panel compares saved decisions on a separate synthetic task. Removing the restriction changes all three full-input answers from blocked to unknown. The permission variant changes three things at once. It cannot isolate the effect of permission alone. The 128K view shows disagreement. CLI timing and usage are not included where unavailable.

## Reproduce

Run from the project root with Bun. These commands do not send documents or invoke paid inference.

```bash
bun test
bun atlas-demo.mjs
bun decision-study.mjs
bun patent-evaluation.mjs
```

The Atlas build verifies the saved linkage scores, reconstructs the synthetic collection, checks each quoted span and reruns nine retrieval methods on three known problems and a common topic-free instruction. The [public comparison](discovery-comparison.json) contains nine queries across PowerToys releases, patent records and paper abstracts. Each row includes the archive digest, predetermined target IDs, returned identifiers and hit count. To check counts without source files run the tests. Recomputing those rankings with `bun discovery-study.mjs` requires the local snapshots listed in [public-coverage.mjs](../public-coverage.mjs). Those archives are excluded from distribution.

BM25 uses length-normalized term counts. Reranking rewards term coverage and adjacent phrases in the top 48 BM25 candidates. The extractive map/reduce baseline takes four BM25 passages per group of 32 records and applies TF-IDF to the pooled passages. LSA uses vectors derived from this collection. Hybrid combines TF-IDF and LSA ranks. Related expands terms from matching passages. Iterative performs two retrieval rounds. Public scores count target IDs among up to eight distinct returned files. Atlas scores require the literal passage in the selected text. The main workspace also supports larger passage budgets.

## Credits

[The short review walkthrough](review-tour.mp4) is a captioned recording of the saved 1,201-record comparison. The recording enlarges the controls and highlights the pointer. The closing table shows selected columns from the exported review CSV. It illustrates an automated walkthrough and does not contribute participant observations. [Read the captions](review-tour.txt).

[Watch the 113-second competition film](serendipity-tour.mp4) or read [the on-screen text](film.json). The literature segment uses saved SubQ Savant 1.4 responses and public PubMed identifiers retrieved through Europe PMC. Registration checks refer to ClinicalTrials.gov. The three field walkthroughs use synthetic examples. The film is silent. The hosted interface uses TT Norms. Font files are excluded from the repository.

The [393-record comparison](holdout-results.md) includes a separate local experiment with MiniLM and BGE reranking. The release contains neighbor indices and model file hashes. Model weights and source abstracts are excluded.

The synthetic archive is generated by [linkage-study.mjs](../linkage-study.mjs). The recorded hypotheses come from SubQ Savant. English explanations and demonstration queries are editorial. Public index sources include [Microsoft PowerToys releases](https://github.com/microsoft/PowerToys/releases), [Google Patents](https://patents.google.com/), [PubMed](https://pubmed.ncbi.nlm.nih.gov/) and [Europe PMC](https://europepmc.org/). Original publications belong to their authors and publishers. See the [guide](../GUIDE.md#second-chances) for the Python proposal archive and attribution.

## Judge the evidence yourself

In the Atlas, choose **Compare search** for the shuffled synthetic control or **Judge real evidence** for a separate open-ended test. Read the release notes and vote before revealing the independent assessment. The vote stays in the page. This small case tests evidence quality, not long-context capacity.

We froze 40 fd and ripgrep releases and the task without specifying a target connection. Savant omitted both decision criteria on the first attempt. We changed the instructions and raised the output limit for the second attempt. All four selected lines matched. Claude reviewed the claim, decision criteria and quotations without the release labels or Savant's ratings. All four supplied context only. The claim remains unresolved. The two Savant attempts together cost about $0.0104 at the reference rates, before any free allowance.

The [input fingerprint](blind-lock.json) and [selected passages and review](blind-results.json) support offline inspection. Run `bun test` to check the exact review input. For a new study, use a separate copy with an empty .lab directory and the two blind JSON outputs moved aside. Run `bun blind-discovery.mjs --freeze`, then `bun blind-discovery.mjs --revised --send` and, after checking the packet, `bun blind-discovery.mjs --revised --judge`. The last two require Savant and Claude access respectively. The latest releases can change. Compare the digest before treating runs as matched.

### Follow the claim beyond the release notes

After voting, open **What happened in the actual fix?** We traced one citation to [fd fix #1209](https://github.com/sharkdp/fd/commit/27013537c9ca87d69a0908d40649b09626ea82cc). The same commit added the cited changelog text and changed the local flag logic. The [parent lockfile](https://github.com/sharkdp/fd/blob/addf00cb167ee6a9d8c14ddd9ca81512001af953/Cargo.lock#L435-L436) and [new lockfile](https://github.com/sharkdp/fd/blob/27013537c9ca87d69a0908d40649b09626ea82cc/Cargo.lock#L435-L436) both resolve ignore to 0.4.18. This meets the recorded rejection condition for this particular fix. It leaves other defects open. This was an editorial follow-up after model review.

Run `bun blind-discovery.mjs --verify-public` from the project root. It reads GitHub without a model key, reconstructs the 40 releases in their original order and verifies the input hash, quoted lines, review request, commit diff and both lockfile hashes. It never sends a model request. If a release leaves the latest 100, is edited or becomes unavailable, verification stops. The offline Atlas retains the recorded excerpts.

### Inspect the partition cutoff

In **Harder case**, open the clues under **How much can you discard?** Each partition returned three IDs in order of importance. Retaining the first two IDs from each list preserves six of nine clues but leaves each group one clue short. Keeping all three preserves every group, and the measured merge recovered all three. The smaller cutoffs replay existing ranks locally. A new selection request with a different limit could change the ranking. This demonstration explains a failure mode of independent selection without establishing a general advantage over retrieval.

**Can six records do better?** There are 27 ways to omit one of three saved picks in each partition. Six leave no complete group, 18 leave one and three leave two. Try changing the omitted ranks from 3/3/3 to 3/2/1. The best selection uses hindsight. These counts describe the nine shortlisted records, not all subsets of 5,400 records or the probability of model success.

### A search that succeeds

In **Museum × railway**, open **Try your own search**. With the known problem query “地下展示 音声案内”, BM25 ranks the museum and its storage constraint first and second. The railway has no matching term, even without a cutoff. Adding “オフライン 再生” (offline playback) returns all three passages in the first three positions. We tried this expansion after seeing the answer. It demonstrates that a useful reformulation can close the retrieval gap. It does not measure how often a search agent would find that reformulation unprompted.

The offline form reconstructs 17,550 records and uses the same lexical ranking code as the workspace. English text is not translated. Japanese terms are split into individual characters. Try editing the terms, changing methods or raising the cutoff to distinguish a low rank from a missing match.

### Search before reveal

To try a case before seeing the answer, start the server with `bun app.mjs` and open [the query challenge](http://127.0.0.1:4387/atlas#first-search). If the server prints a different port, use that port. For an offline copy, append `#first-search` to the local HTML URL. The theatre case starts with only the problem and a suggested query. Edit the terms before revealing the original sources. This exercise records no user metrics and is not a blinded human study.

### Same archive, smaller requests

On 17,550 synthetic records, both Savant workflows recovered three complete groups with nine literal quotations. One pass avoided choosing records before synthesis. The split workflow finished faster in these recordings. Each result comes from one run, at different times.

| Workflow | Calls | Largest input | Total input | Output | Sum of call times |
| ---- | ---- | ---- | ---- | ---- | ---- |
| Whole archive | 1 | 3,815,474 | 3,815,474 | 2,339 | 396.499 s |
| Select IDs and restore | 4 | 1,275,606 | 3,818,318 | 3,892 | 110.819 s |

Each selection received 5,850 consecutive records and returned three IDs. A local check would have stopped the trial after any missing reference clue. All nine survived, so the fourth call received nine original records and the original discovery instruction. The known answers controlled whether to continue, without supplying replacement IDs. Each partition still exceeded 1.26 million tokens. This trial cannot settle whether a short-context agent would perform equally well.

Run `bun linkage-study.mjs --matched` offline to check the [four saved calls](discovery-matched.json). Run `bun linkage-study.mjs --matched --preview` for input fingerprints without contacting a provider. The offline verifier reconstructs each partition and the final input, checks returned IDs and token arithmetic, and scores the answer against the restored text.

For a new, potentially billable run in a clean copy with SUBQ_API_KEY configured, use `bun linkage-study.mjs full-17550 --send` for one pass or `bun linkage-study.mjs --matched --send` for up to four calls. These commands send synthetic records only. They reuse matching local responses in .lab/link. A sent marker without a response prevents automatic resubmission. Check usage before considering another attempt.

### Could a small input do as well?

Yes on this fixture. We designed a selector after inspecting the synthetic corpus. It scans all records locally and ranks unusual lines by rare character trigrams without using the question or answer key. For each of three orders of the same clues, Savant recovered all three groups and nine exact quotations from 12 records (3,123–3,127 input tokens) and from all 5,400 (1,302,846–1,302,930). The repetitive background makes the clues stand out. This measures input selection with one model. It establishes neither a full-input advantage nor generalization to new archives.

Run `bun atlas-demo.mjs` offline to reconstruct the inputs, check their digests and rescore saved answers. Open the search comparison and change the order to inspect both outputs. The reduced input count excludes the local scan.

### Transfer to real release notes

Open **Public case** and move the cutoff from 12 to 53. The same local selector retained one of the three PowerToys releases cited by Savant at 12 and all three at 53. The other 20 releases never enter the ranking. This is a retrospective coverage check. We also sent the top 12 in chronological order to Savant with the identical prompt and output limit. It cited three passages about hotfixes (27,362 input tokens). The full run cited three about context-menu registration (129,588 input tokens). All six quotes matched their source text. Neither answer specified a measurable future event. One run each cannot establish a quality advantage.

Run `bun discovery-study.mjs --rank-releases --public` from the extracted folder. This fetches public Microsoft PowerToys releases from GitHub without a model key. It checks publication dates, all 100 body hashes, the three request digests and the displayed passages, including the corrected quotations. It reconstructs the ranking and both recurrence checks. It cannot authenticate the model responses or establish that the passages entail the claims.

The ZIP contains the ranking and SHA-256 hashes, without redistributing full release bodies. To recompute with a GitHub releases JSON array containing all 100 archived versions, run `bun discovery-study.mjs --rank-releases releases.json`. Missing or edited releases fail verification. The slider uses the saved order offline.

After choosing a verdict in **Public case**, inspect the two retrospective checks. Excerpts omit trailing contributor credits. Each link leads to the original release with full attribution. The same-line menu registration rule matched 2 of 80 earlier releases and 0 of 20 later ones. Nine later releases mentioned context menus without matching the rule. The repeated hotfix wording rule matched 20 of 80 earlier releases and 0 of 20 later ones. These counts concern wording. Changes in release-note style can hide a recurring behavior. Both rules were chosen after the original review. The archive verification command above also recomputes the displayed excerpts and line numbers.

### Which release changes the verdict?

Open **Public case** in the Atlas or visit [the comparison](http://127.0.0.1:4387/atlas#joint-check) on the local server. We narrowed the original PowerToys observation to an editorial question about wording. Do two separate quotations name both PowerRename and Image Resizer in connection with Windows 11 context menu problems?

The [recorded responses](public-forward.json) cover all three quotations, removal of v0.89.0 and removal of v0.94.0. Only removal of v0.89.0 changed the verdict to unresolved. Each request used the same criteria and a fresh list of quotations without earlier answers. The numbers in each explanation refer to that list. These three short calls test the evidence behind one observation from the larger archive. They do not measure long-context performance or establish a cause for the issue.

The release verification command also rebuilds the three requests and checks their SHA-256 hashes. It rejects references to absent quotations and recalculates each verdict from the returned supporting and contradicting IDs. It cannot authenticate responses or verify the reasoning.

### Can a search miss a three-record contradiction?

Run `bun dispatch-study.mjs` offline. It rebuilds the synthetic manifests, route assignments and capacity certificates, checks four request fingerprints and grades the two completed responses against an exact join. The two failure statuses come from recorded length errors. The fingerprints verify the requests only.

In the 192-record trial Savant linked D1040 (23 crates) through R1053 to V1019 (22 crates). All three quotations matched. BM25 selected eight records without any of these three and Savant returned no finding. That abstention fits its input. The full request used only 3,955 input tokens and ordinary software can join these identifiers. This shows a limitation of one-pass retrieval for a broad question. It does not establish a long-context advantage.

At 3,072 records the full call ended with a length limit under a 3,000-token output budget. No answer was scored and usage was not saved for that attempt. The two smaller calls used 3,955 and 343 input tokens and 2,198 and 232 output tokens. A new live run requires an explicit `--send` flag and may incur charges.

We repeated the 3,072-record request with only the output limit changed. Savant used 62,667 input and 12,000 output tokens and again stopped at the limit. Both attempts remain unscored. The offline replay prints a separate deterministic result. D1551 carries 26 crates on R1721, which uses V1384 with capacity 25. Removing any of the three records breaks the proof. This calculation depends on the fixed template grammar. Savant did not return this finding.

### When grouping helps

Run `bun transfer-study.mjs` for an offline replay of [four saved trials](transfer.json). Each museum has a service record and a permission record. Only one still has audio dropouts and permission to load a single chapter at each stop. A separate rail trial provides a compatible method. The prompt names the application and required conditions, so this tests a directed question. Recovery requires the three exact record IDs and texts. The grader does not assess prose.

With 54 records Savant recovered the three passages for Museum 114. The 12-record rarity filter kept only the rail example and Savant abstained. With 5,400 records the full call used 153,989 input tokens and exhausted its 12,000-token output budget. We skipped the planned rarity-only call at that size. A separate post hoc control grouped records by entity, ranked uncommon combinations of digit-masked templates and sent 12 records in original order. Savant identified Museum 232 and Rail line 1463 with all three quotes (511 input tokens, 1,008 output). This selector relies on consistent entity prefixes and repeated templates. It is not validated on unstructured archives.

The three alternate seeds in the test suite check selection and fixture construction locally. They are not additional model runs. Live calls require the explicit `--send` option and can incur charges.

### Which earlier proposal did this one replace?

Run `bun lineage-study.mjs` to rescore the [three saved Savant responses](lineage.json) offline. The ten queries are proposals numbered 600–999 with exactly one numeric Replaces header in the [pinned Python archive](https://github.com/python/peps/tree/fdd929a15027c564ee31691f773d47509f6c6cb7/peps). Each answer is checked against that header. Candidate IDs are one-based positions in the saved pool. Zero means abstention and earns no credit.

All three requests use the same ten query excerpts. The full pool contains the other 719 proposals below number 4000. The two smaller pools take the union of the first 8 or 32 BM25 results for each query, preserving the original shuffled order. Each excerpt uses up to 1,000 characters of body text after removing headers, lines containing @ and HTTP links, masking numbers and collapsing whitespace. Each pool shares candidates across all ten queries. The model sees no ranking or answer key.

To rebuild the request hashes, BM25 rankings and answer keys, unpack the [source snapshot](https://github.com/python/peps/archive/fdd929a15027c564ee31691f773d47509f6c6cb7.tar.gz) and run `bun lineage-study.mjs --verify /path/to/unpacked-directory/peps`. To run a separate paid replication, use a fresh working directory containing the project and run `bun lineage-study.mjs --freeze PATH` followed by `bun lineage-study.mjs --send PATH` with SubQ credentials. Results go to `.lab/lineage/results.json`. A sent marker prevents automatic resubmission after interruption.

| Input | Unique candidates | Input tokens | Correct predecessors available | Correct selections |
| ---- | ---- | ---- | ---- | ---- |
| All excerpts | 719 | 158,501 | 10/10 | 9/10 |
| BM25 top 8 per query | 74 | 18,483 | 9/10 | 9/10 |
| BM25 top 32 per query | 231 | 52,594 | 10/10 | 10/10 |

The top-8 response abstained on PEP 751. Its predecessor ranked 26th. The all-excerpts response chose PEP 647 for PEP 742, whose header names PEP 724. The wider shortlist got both right.

This exercise measures direct predecessor identification from excerpts. The public texts may be familiar to the model. Some proposals also appear in the earlier design study. The per-query ranks were inspected before model inference. Each condition ran once. Inspect the original headers for [PEP 751](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0751.rst#L12) and [PEP 742](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0742.rst#L11).

### What if the starting proposal is unknown?

Run `bun open-lineage.mjs` for the [stopped pilot](open-lineage.json). Use `bun open-lineage.mjs --verify PATH` with the same unpacked Python archive to rebuild the request fingerprints and the follow-up search ranks. Both commands work offline.

The pilot asked for up to ten directed links without naming any proposals. We withheld the numeric Replaces headers that define 41 reference links across 729 proposals. The first Savant call used 158,582 input tokens and reached the 10,000-token output limit. We stopped the other eleven calls. All twelve scores are unavailable. The saved usage and stop reason are local records.

Two local selectors retained both endpoints of 8 links in 90 proposals (generic replacement terms and BM25 expansion) and 10 links in 96 proposals (TF-IDF neighbors). Combining their selections after the run retained 16 links in 168 proposals. These counts measure which documents are present. They cannot tell us which links the model would identify. Even a perfect set of ten answers would cover only part of the reference set.

For a separate diagnostic we supplied each of the 35 known replacement excerpts as a query against the other 728 excerpts. BM25 retained 33 of the 41 predecessors within the first eight results per query. For [PEP 443](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0443.rst#L10), the three predecessors ranked 452, 176 and 1 in header order. The diagnostic has extra information and a different search budget. It is a way to find challenging examples for further testing.

### Can a second search recover a lost link?

Open **729 real Python proposals** in [Discovery Atlas](discovery-atlas.html). Start at the top 32 files. PEP 443 leads to PEP 335, whose opening helps retrieve PEP 245. The direct rank of 452 improves to 22. This path describes a sequence of searches. The documented replacement runs directly from PEP 443 to PEP 245.

The diagnostic starts with a known replacement and uses the same two follow-up searches as the workspace. It keeps the first two direct matches, then takes one new file from each follow-up ranking and the direct ranking in turn. These are deterministic local BM25 searches. They receive the same file allowance per starting proposal, with extra search work for the follow-ups.

| Files per query | Direct links retained | With follow-ups |
| ---- | ---- | ---- |
| 8 | 33/41 | 31/41 |
| 32 | 36/41 | 35/41 |
| 96 | 37/41 | 37/41 |

At 32, one link enters the results and two drop out. The example was chosen after inspecting the rankings. These numbers measure access to the documents, with no model judgment.

### One pair without a starting point

We kept the stopped pilot's 729 proposals, four selections and three orders. We changed the task to return one pair of IDs and the schema to require both. Each request uses Savant with a 10,000-token output limit. Every order starts with all openings. The protocol stops if the first full request misses or any call exhausts the output budget. Each link is graded in the direction given by the replacement's numeric Replaces header.

Run `bun open-lineage.mjs` for the saved scores. With the unpacked archive, `bun open-lineage.mjs --verify PATH` also rebuilds the 12 request hashes, direct ranks, follow-up routes, titles and withdrawal note. The [recording](one-link.json) contains IDs, usage and timing. Request hashes check reconstruction, without authenticating responses. To make new billable requests in a fresh copy, run `bun open-lineage.mjs --freeze-one PATH`, then `bun open-lineage.mjs --send-one PATH` with a SubQ key. The latter writes separate files under .lab/open-best. Existing sent markers prevent automatic resubmission.

The frozen scoring rule misses a documented link. [PEP 9's withdrawal notice](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0009.rst#L12-L15) says PEP 12 replaced it. [PEP 12](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0012.rst) has no Replaces header. We checked the withdrawal after scoring and retained the original score. The input masked numbers in the withdrawal notice.

[PEP 580's rejection notice](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0580.rst#L15-L16) also names a relationship outside the header key. It favors PEP 590. We distinguish rejection in favor of another design from a formal replacement.

| Input to Savant | Exact header matches | Distinct matched links | Total input tokens across three orders |
| ---- | ---- | ---- | ---- |
| 729 openings, up to 1,000 characters | 2/3 | 2 | 475,682 |
| 729 openings, up to 450 characters | 3/3 | 3 | 223,119 |
| 90 openings from BM25 expansion | 3/3 | 2 | 59,414 |
| 96 openings from TF-IDF neighbors | 1/3 | 1 | 65,726 |

Both shortlists omitted both endpoints of three matches found when retaining all 729 proposals. The longer openings yielded PEP 292 → 215, while the shorter ones yielded PEP 440 → 386 and PEP 634 → 622. BM25 expansion also matched a header on every order. The three permutations share the same archive. Only one answer per request was allowed. We measured different selections, with no comparison to a different model or equal-token agent. These trials do not establish a general accuracy advantage or the need for a four-million-token window.

### When Savant chooses the next search

Open **Public test** in the offline Atlas or [jump to the search replay](http://127.0.0.1:4387/atlas#adaptive). The five pairs in the menu are the distinct header matches returned across six earlier calls that kept all 729 openings. The menu filters the replay locally. None of these pairs was supplied to the search planner.

We reused the numeric IDs, masked text, three orders and final question. Fixed and adaptive BM25 start with the same 32 proposals ranked for general replacement terms. Savant reads these in the selected order, writes three queries, then reads the expanded set and writes three more. Each round uses BM25 on the remaining records and rotates through the three rankings until it has 29 new files. The final call sees 90 openings in the selected order, without the search history. The other 90-file method uses each starting excerpt to retrieve two neighbors. The final file counts match. The adaptive method uses two additional Savant calls per order.

| Order | Header links available at 32 / 61 / 90 | Answer | Source check after scoring |
| ---- | ---- | ---- | ---- |
| 17 | 0 / 1 / 3 | 12 → 9 | [PEP 9](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0009.rst#L12-L15) names its replacement. |
| 43 | 0 / 0 / 2 | 604 → 645 | [PEP 645](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0645.rst#L19-L20) describes an existing alternative. [PEP 604](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0604.rst#L10) predates it. |
| 101 | 0 / 0 / 1 | 567 → 550 | [PEP 550](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0550.rst#L29-L34) identifies its successor. [PEP 567](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0567.rst#L20-L23) explains the narrower scope. |

Of the five tracked links, only 615 → 431 had both sources available in any final adaptive selection, in order 17. Fixed BM25 had both sources for that link and 435 → 354. The fixed method scored 3/3 on the header key and adaptive search scored 0/3. Two of those three misses are documented in withdrawal notes. The key is incomplete. These figures measure a specific search policy on one archive. Other policies, more rounds and different budgets could find different evidence. This comparison does not establish that long context is essential for all five links.

Run `bun adaptive-study.mjs` offline to inspect the [recording](adaptive.json). The nine calls used 119,474 input tokens and 11,764 output tokens in total. With the pinned archive used above, run `bun adaptive-study.mjs --verify PATH` to rebuild all selections and request hashes and check the source notes. The hashes verify request reconstruction only. For a new paid run use a fresh copy, `bun adaptive-study.mjs --freeze PATH`, then `bun adaptive-study.mjs --send PATH` with SubQ credentials. The result and sent markers stay under .lab/adaptive.

### Two real quotes, one wrong source

In **Public archive** in the offline Atlas, choose an answer to trace both phrases across the four inputs. We asked Savant to find one example of a design change between a proposal and its successor. We gave no topic or starting proposal. The following arrows point from earlier to later as predicted. The raw column converts the returned IDs to proposal numbers before checking the phrases.

| Input | Input tokens | Pairs with both files out of 41 | Raw pair | Raw exact phrases | After local check | Replaces header after check |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| All 729 processed bodies | 2,880,593 | 41 | 722 → 640 | 1/2 | 722 → 723 | Yes |
| First 450 characters of each | 74,414 | 41 | 645 → 604 | 2/2 | Unchanged | No |
| BM25 over bodies | 71,366 | 10 | 225 → 465 | 2/2 | Unchanged | No |
| BM25 with neighbors | 72,440 | 11 | 431 → 615 | 2/2 | Unchanged | Yes |

**What broke.** The first request stopped the experiment for inspection. Savant returned ID 723, which mapped to PEP 640. We then added a local correction rule and applied it to all four saved responses without changing the inputs or rerunning the first request. A misplaced phrase must have 25–85 characters and occur once in the supplied input. An ambiguous phrase stays unresolved. No header or omitted text enters that check.

The phrase appeared only in ID 237, [PEP 723, lines 92–93](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0723.rst#L92-L93). Its [header](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0723.rst#L15) independently names [PEP 722](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0722.rst#L83-L87). Both phrases started more than 3,000 characters into their processed bodies. None of the three shorter inputs retained either phrase. This retrospective check does not rule out other evidence for the same change.

**What the smaller inputs found.** The opening-only answer reversed the chronology of PEPs 604 and 645 discussed above. BM25 found [a real design comparison in PEP 465](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0465.rst#L1010-L1019) without a formal replacement. The neighbor method found [a formal replacement in PEP 615](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0615.rst#L10) with both citations already correct. One call per method cannot establish a general accuracy advantage.

**Reproduce.** Run `bun body-study.mjs` to inspect the [saved results](body-study.json). With the pinned Python archive above, run `bun body-study.mjs --verify PATH` to rebuild every request, citation location and coverage check. The digests detect changes to the saved data and inputs. They do not authenticate the provider. New paid runs require `bun body-study.mjs --freeze PATH` and `bun body-study.mjs --send PATH` in a fresh copy with SubQ credentials. Outputs stay under .lab/body-study.

All requests use order 17 and the same prompt. Processing strips headers, lines containing @ and HTTP URLs, masks digits and collapses whitespace. Removing lines can also remove Python operators. The two BM25 inputs use the same general replacement terms as the earlier test. One keeps the best passage from each of 270 ranked files. The other alternates those hits with the highest ranking passage in an unselected file using the current hit as a query, stopping at 270 files. Each passage contains at most 1,200 characters. File availability counts distinct hidden header pairs with both file IDs in the input. It does not measure recall by the model.

### Which shelved ideas came back?

In [Time Machine](http://127.0.0.1:4387/atlas#time), pick a proposal from the end of 2020, compare Savant's selections and reveal the later record. The offline Atlas has the same replay under **Revisit 2020**.

We asked for three ideas worth revisiting from 163 rejected, deferred or withdrawn standards proposals. The same three slots, task and eligibility rules applied to each input. We scored a match when a later proposal named the pick in its Replaces header. Of 195 later proposals dated after 2020, two qualified. [PEP 748 (draft)](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0748.rst#L12) names PEP 543. [PEP 765 (final)](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0765.rst#L11) names PEP 601.

| Historical input | Tokens in | Picks in order | Header matches |
| ---- | ---- | ---- | ---- |
| 412 processed standards proposals | 1,579,053 | 533, 406, 400 | 0/3 |
| Openings from the same 412 | 58,825 | 533, 534, 467 | 0/3 |
| BM25 extracts from the 163 eligible proposals | 39,189 | 536, 568, 312 | 0/3 |

**What the score misses.** After scoring we read the withdrawal notices. [PEP 536](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0536.rst#L27-L28) explicitly credits PEP 701 with addressing its main points. [PEP 534](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0534.rst#L28-L33) says its core ideas had been implemented. Both came from smaller inputs. Neither earns a header match. For the archive's first choice, [PEP 789](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0789.rst#L558) explicitly leaves the problem in PEP 533 open.

**Limits.** We knew the later headers when designing the task. Only processed historical passages, assigned IDs, eligibility and status went into the model requests. Later material may be familiar from training. One call per method and two possible header matches cannot establish forecasting skill. Opening extracts keep whole numbered passages up to about 700 characters. BM25 uses a general prompt about obstacles and unresolved needs, falling back to the first passage when no whole passage is selected. All methods remove headers, lines containing @ and HTTP URLs and mask digits.

**Reproduction.** Run `bun time-study.mjs` offline to rescore [the recording](time-study.json). To check the source lines, extract the [2020 archive](https://codeload.github.com/python/peps/tar.gz/1f1928e4f68fa81afadb3c25c3ffe3bc38cc25ec) and the [later archive](https://codeload.github.com/python/peps/tar.gz/fdd929a15027c564ee31691f773d47509f6c6cb7). Run `bun time-study.mjs --verify OLD_ROOT NEW_ROOT/peps`. This checks the request digests, nine passage references, later statuses and replacement headers. The frozen plan SHA-256 is `1b2510633c0f25671f7a6668c94f1e06fa3549bc7a737f1ee8a2f3e74ff08bf7`. Digests detect drift and cannot authenticate inference. A separate paid replication in a fresh copy requires SubQ credentials and two explicit steps, `bun time-study.mjs --freeze OLD_ROOT NEW_ROOT/peps` and `bun time-study.mjs --send OLD_ROOT NEW_ROOT/peps`.

### Before the question

Download the [challenge](before-the-question.html) or run `bun app.mjs` and visit [the local page](http://127.0.0.1:4387/challenge). Each column shows one of 41 recorded Replaces relationships. Both halves must light up for a pair to count. The query is editable. For example, “time zones” retains a formal pair in the first eight files. The starting example and hint are illustrative queries chosen after the full run.

The challenge ranks whole processed bodies, using a local index of English word counts. The workspace ranks passages. The two recorded search planners below use a separate multi-step procedure. Across their three calls the numbers of formal pairs with both file IDs present were 41 → 0 → 0 without the hint and 41 → 4 → 1 with it. The first call saw just 240 characters per file. File presence does not guarantee the passage was available, or that the model selected it.

Run `bun before-the-question.mjs PATH --verify` on the pinned proposal directory to rebuild and check the full request digest, all 41 header links, the example ranks, selection counts and standalone file. Omit `--verify` to regenerate the HTML. No model calls are required.

### How much does knowing the topic help?

[Follow the search](http://127.0.0.1:4387/atlas#deep) or open **Follow the search** in the offline Atlas. Toggle one sentence in the search planner's instructions. The maps show which documents survived. Pick any of the 729 proposals to follow it through the three requests. The answer model sees neither the search history nor the hint.

The full run above found PEP 722 → 723 with no topic. We chose this pair as a retrospective reference and wrote the hint after seeing it. The assignment allowed any pair. We measured whether the same passages reached the last call, whether the model chose the same pair, and whether its chosen pair had an explicit replacement header. These are different outcomes.

| Input | Files per call | Peak input tokens | Total input tokens | Original phrases available at decision | Selected pair after checks |
| ---- | ---- | ---- | ---- | ---- | ---- |
| All bodies, no topic | 729 | 2,880,593 | 2,880,593 | 2/2 | 722 → 723 after one ID correction |
| Two searches, no topic | 729 / 26 / 21 | 59,121 | 116,227 | 0/2 | 460 → 461 |
| Two searches, topic supplied | 729 / 22 / 10 | 53,616 | 112,092 | 2/2 | 722 → 723 |

The hint was “Focus on how a single Python script declares its dependencies.” The planner chose both relevant documents from the first 240 characters of each. Their model-selected phrases lay beyond character 3,000. Both phrases reached the next two calls. The final answer quoted a different passage from PEP 722 and the same one from PEP 723. All four quotes returned across the two search conditions matched their assigned inputs.

**A useful result with a misleading contrast.** The unhinted search found a different connection. [PEP 460's outcome](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0460.rst#L141-L144) attributes its obsolescence to PEP 461. [PEP 461](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0461.rst#L195-L196) calls it a competing design. This earns no formal header credit. Savant emphasized a shift from .format() to percent formatting. [The earlier proposal](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0460.rst#L13-L26) already included both. The distinction matters when deciding whether to revive an old idea.

**Controls.** The initial order and processing match the full run. Each planner selects four IDs and issues two BM25 queries against the entire archive. Each query returns up to twelve distinct files. The second request receives up to 14,000 characters per selected file and a matched passage per additional file. The final request allows 65,000 characters per selected file and 260,000 in total. It fills remaining space in alternating rank order with whole files when they fit and otherwise the matching passage if it fits. It uses the same question, response schema and local citation check as the full run.

**Pilot and revision.** The second planner in the hinted pilot returned IDs 1–4 outside its selection. We stopped before its final call. The unhinted pilot returned PEP 645 → 604, reversing the chronology discussed above. We kept both failures. In both arms we reused the initial response and restricted the second planner's ID schema to that input. The table shows the six calls in the revised comparison. Three earlier pilot responses are stored separately. One trial per arm cannot separate the hint's effect from sampling variation. A small input found the same change once we knew what to ask about.

**Reproduce.** Run `bun deep-search.mjs` to rescore the [saved trace](deep-search.json). Run `bun deep-search.mjs --verify PATH` on the pinned proposal directory to rebuild all nine requests and check dates, source spans, search results and selections. The revised plan digest is `a773f73f323e59ae4439abb0d527fd594f1ae1d19461e009d0e64787599774d6`. A fresh paid replication of the revised conditions requires credentials, `bun deep-search.mjs --freeze PATH` and then `bun deep-search.mjs --send PATH`. Results are separate from the included replay.

### Can the model trace four successive proposals?

The [four-proposal pilot](chain-study.json) stopped on its first request. Savant received 2,880,627 input tokens and reached the 12,000-token output limit. The client reported a length error. There is no scorable answer. Neither shorter condition ran, so this trial cannot compare methods.

We asked for four proposals in order, with three consecutive replacement links and one exact 25–85 character quotation from each assigned record. Savant received 729 processed bodies with the headers removed and digits masked. We knew the replacement labels when designing the task. The prompt gave the relationship and omitted the subject. The two qualifying paths share a prefix, PEP 241 → 314 → 345, and end at 426 or 566. Both describe package metadata. A replacement header alone says nothing about adoption.

The stop rule required the full run to satisfy every link and quotation before trying 450-character openings or 96 selected records capped at 3,200 characters each. The latter selection still includes the four files on the path ending at 566. File availability says nothing about the answer a model would give.

Run `bun chain-study.mjs` offline to inspect the status and reference paths. Run `bun chain-study.mjs --verify PATH_TO_PEPS` on the [pinned archive](https://codeload.github.com/python/peps/tar.gz/fdd929a15027c564ee31691f773d47509f6c6cb7) using its peps directory. This checks the replacement headers and reconstructs all planned request digests. The plan SHA-256 is `490b5a5eff28967407211f100887ecb081c19a4f80aef017ca36d3312e62ab34`. The usage and stop status come from the client recording.

### Separate selection from verification

[Inspect four revisions in the challenge](before-the-question.html#chain). The follow-up used the same 729 processed proposals and the same ordering, with the subject omitted. Savant chose just four IDs. A second call received the four processed bodies in that order and returned four literal phrases plus three descriptions. Neither call received the grading headers. The client accepted only distinct IDs from the first input. The comparison would stop if the first arm failed any directed link or assigned quotation.

| Selection input | Selection tokens in / out | Check tokens in / out | Links | Assigned quotes |
| ---- | ---- | ---- | ---- | ---- |
| 729 processed bodies | 2,880,599 / 1,733 | 7,955 / 1,317 | 3/3 | 4/4 |
| First 450 characters of each | 74,420 / 12,000 | No call | Unscored | Unscored |
| 96 by opening similarity, up to 3,200 characters each | 66,978 / 4,042 | 7,955 / 1,713 | 3/3 | 4/4 |

Both completed selections returned PEP 241 → 314 → 345 → 566. The shorter successful workflow used 74,933 input tokens in total. The 450-character selection exhausted the output limit. All three used the same selection budget. This is one trial per condition. We cannot attribute the difference from the earlier single-call failure to the change of format alone.

The two checks received identical requests and described different changes in PEP 345. One named the new maintainer fields. The other noted that author email became optional. Its quote about format versions does not establish that change. We checked the [old requirement](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0314.rst#L185-L189) and the [new rule](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0345.rst#L518-L523) separately. The validator example is editorial.

**What else remained in view?** The selector compares the first 1,000 characters of each record with TF-IDF cosine similarity. It visits the highest-scoring pairs first, taking each ID once. The 96 selected files contained both endpoints for 10 of 41 recorded replacement pairs. All 729 retained all 41. The [cutoff slider](before-the-question.html#coverage) replays selection order locally. Only the 96-file selection ran through the model with that selector. Coverage counts available files, without measuring whether the model identified a link or whether a shortened text preserved the key passage.

Run `bun chain-study.mjs --split` to inspect [the five saved calls](chain-split.json). With the same pinned archive, run `bun chain-study.mjs --split-verify PATH_TO_PEPS` and `bun before-the-question.mjs PATH_TO_PEPS --verify`. These reconstruct the requests, score phrases against assigned records, check the reference headers and reproduce the interactive page. The new plan SHA-256 is `65b002ab6fdb3437261e4e4c0906d3a0af2a542ae54bad55e033122a9fcd99c5`. A separate replication requires a clean copy and explicit `--split-freeze` followed by `--split-send` with the same directory. Only the latter sends paid requests.

### Five pairs in three orders

[Compare the recorded answers](before-the-question.html#breadth) or [inspect all nine calls](breadth.json). Savant had five slots for direct replacement pairs, without a starting document or topic. We checked each pair against the hidden Replaces header in the later proposal. The 41 reference pairs were known when we designed the task. Shared subject matter can make a suggestion useful even without a header match.

| Input | Seed 17 | Seed 43 | Seed 101 | Matches / scored slots | Distinct matches | Total input tokens |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| 729 processed bodies | 1/5 | 1/5 | 1/5 | 3 / 15 | 3 | 8,641,791 |
| 96 by similarity | 3/5 | 3/5 | 3/5 | 9 / 15 | 3 | 200,929 |
| 729 cue excerpts | 2/5 | 1/5 | 2/5 | 5 / 15 | 4 | 292,332 |

The shortlist found the same three matches on every shuffle. The two shorter methods together found five different pairs. The full calls found three, of which only 431 → 615 overlapped. Adding the full calls brought the combined set to seven. The two additional pairs were 554 → 734 and 386 → 440. This retrospective union uses unequal token budgets. We did not run a retrieval agent specifically targeting those two pairs.

Each seed fixes the document order, with the same relative order across the three inputs. The seeds do not control model sampling. All requests used the same prompt and a 16,000-token output limit. We would stop if the first full answer produced no matches. A length failure supplies no scored slots. Duplicates within a call, reversed links, invalid IDs and abstentions earn no credit. Distinct counts deduplicate matches across the three orders.

All inputs omit the header block, mask digits and remove URLs and lines containing an at sign. The 96 files came from the same opening-similarity ranking as the chain experiment, truncated to 3,200 characters each. Cue excerpts keep up to 600 characters per file. If a replacement phrase occurs late, the excerpt combines the opening and a window around the phrase. This is a task-specific baseline.

On seed 43, the full input surfaced PEP 554 → 734. Neither document was in the 96. The [earlier proposal](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0554.rst#L128) describes two channel endpoints. Its [successor](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0734.rst#L469) describes a queue. This reading is editorial. Savant supplied the pair. Both have the same title. Once given that title, local BM25 on the masked bodies ranks them second and third. We tried the successor title separately for each reference pair after the experiment was designed. This kept both documents in the top eight for 23 of 41 pairs.

These are repeated calls over one archive, with a narrow label and different input lengths. The results distinguish a link unavailable to one selector from a general advantage for long inputs. They cannot establish superiority over other retrieval strategies or other models.

Run `bun breadth-study.mjs` offline for individual decisions and unique pairs. Use `bun breadth-study.mjs --verify PATH_TO_PEPS` on the same pinned archive to rebuild all nine request digests. The frozen plan SHA-256 is `6550fc93e02cb085961c8788808d83af1fd6c403c604719f744a0238a17f18aa`. The recordings include elapsed times and API token counts. The hashes detect changes to local records and do not authenticate the provider. To run a separate paid experiment, use a clean directory and the same path with `--freeze` and then `--send`. Only the latter makes API requests.

### Should the build pass?

[Replay the four checks](before-the-question.html#decision) or [inspect the seven follow-up calls](switch.json). In the third shuffle, Savant linked PEP 386 at position 99 to PEP 440 at position 680. That was its only header match in five slots for that request. We then chose a practical question about a compatible downstream patch labeled `1.0+abc.5`. The original discovery prompt supplied neither the version nor the topic.

The four follow-up calls had the same question and different evidence. They used numbered lines with digits visible, omitting headers, URLs and lines containing an at sign. Each answer had to name up to 16 consecutive lines from the requested proposal or return unknown. Serendipity restored the text locally and checked that each line was available in that call.

| Evidence | Earlier grammar accepts label | Successor permits private build | Successor permits PyPI upload |
| ---- | ---- | ---- | ---- |
| Both proposals | No, 296–309 | Yes, 187–195 | No, 193–195 |
| Earlier only | No, 300–309 | Unknown | Unknown |
| Successor only | Unknown | Yes, 187–189 | No, 193–195 |
| Both without 440 lines 187–195 | No, 296–309 | Yes, indirect, 138–152 | Unknown |

Compare the [earlier grammar](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0386.rst#L296-L309) and the [successor’s local version rule](https://github.com/python/peps/blob/fdd929a15027c564ee31691f773d47509f6c6cb7/peps/pep-0440.rst#L187-L195). The direct evidence labels are editorial. They require the expected decision and coverage of lines 300–309, 187–189 or 193–195 respectively. The surviving private-build citation describes compatible patches but misses the permission. These checks concern the historical texts. Each condition ran once.

**Could a different shortlist find this pair?** After seeing the original results we ranked all 729 masked bodies by TF-IDF similarity using their entire processed text. We kept 96 files and sent up to 3,200 characters per file in each of the same three orders. Both endpoints survived for 13 of 41 reference pairs, up from 10 with opening similarity. Savant matched 1, 1 and 2 of five slots respectively, using 198,373 input tokens in total. PEP 554 and 734 now ranked 82 and 83, yet Savant did not return that pair. PEP 386 and 440 ranked 295 and 114, outside the selection. Across the nine shorter calls the combined set still had five distinct matches. Once we supplied the successor’s title to BM25, 386 and 440 ranked third and second. A known question changes the comparison.

Run `bun switch-study.mjs` to replay the answers. With the pinned archive, run `bun switch-study.mjs --verify PATH_TO_PEPS` and `bun before-the-question.mjs PATH_TO_PEPS --verify` to reconstruct the requests and check the offline demo. The follow-up plan SHA-256 is `c5fca7d18c839fd60c5d85a1b34d9ca823af97568f9f02860d9ff7a9b2819451`. These checks make no model calls.

### What changes without one sentence?

[Replay the six checks](before-the-question.html#clause) · [Pilot, plans and all seven responses](clause.json)

Savant found a pair in the archive, then we chose this test. Only the two historical documents entered these follow-up requests. We fixed three questions and checked each answer against specific lines. Every condition had two calls, in reverse order the second time.

| Supplied text | Old grammar accepts the label | Private build allowed | PyPI upload allowed |
| ---- | ---- | ---- | ---- |
| Both proposals | No × 2 | Yes × 2 | No × 2 |
| Remove the PyPI sentence, lines 193–195 | No × 2 | Yes × 2 | Unknown × 2 |
| Remove the release series definition, lines 240–242 | No × 2 | Yes × 2 | No × 2 |

We retained the end of the preceding sentence on line 193. Both edits touch three lines and differ by seven input tokens. In both rounds, removing the restriction changed only the upload answer. We required abstention with zero line numbers for this missing rule. All 16 other answers cited the required anchors. The six calls used 163,616 input and 8,297 output tokens. These repeated checks test sensitivity to evidence in one chosen example. They cannot establish that a longer input improves accuracy.

A separate pilot stopped after one call (27,273 in, 939 out). Its answer to the grammar question was correct, but the citation was the shorthand on line 296 of PEP 386. The key requires the anchored regular expression on lines 300–309. We made that requirement explicit in the second prompt and kept the key. The records include both plans. Use `bun switch-study.mjs --verify PATH_TO_PEPS` to reconstruct requests and check the recordings locally.

### Can semantic search recover both discoveries?

[Replay the comparison](before-the-question.html#decision) under **Can semantic search recover both discoveries?** Two additional shortlists recovered one pair each. With MiniLM, PEP 386 and 440 ranked 72 and 71. Savant named the link in two orders. With MiniLM plus TF-IDF, PEP 554 and 734 ranked 86 and 88. Savant named it once. Each appeared once in the full reads. Across all five shorter methods, the union includes every matched pair from the full reads.

| Method | Pairs retained out of 41 | Matches by order | Slots matched | Input tokens | Output tokens |
| ---- | ---- | ---- | ---- | ---- | ---- |
| MiniLM | 11 | 3, 2, 3 | 8 / 15 | 197,479 | 10,095 |
| MiniLM + TF-IDF | 13 | 2, 2, 2 | 6 / 15 | 199,591 | 10,596 |

This follow-up used known results to choose the comparison. We froze both rankings and six request hashes before these calls. Each used the same five slots, shuffled relative order and first 3,200 characters per selected body as the body TF-IDF control. Savant saw 96 documents per call. The comparison varies selection, truncation and input budget. The three orders share one archive and are not independent samples. The scores count repeated hits. They do not estimate general accuracy or establish a need for full input.

We split the masked text into 700-character chunks, encoded up to 256 tokens each with [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41), averaged unit vectors per document and ranked pairs by cosine similarity. Documents enter the list on first appearance. The combined ranking sums reciprocal ranks with a constant of 60.

Inspect [all six answers](semantic.json) or run `bun semantic-study.mjs` offline. With the pinned proposals, `bun semantic-study.mjs --verify PATH_TO_PEPS` reconstructs request hashes using saved rankings. To rebuild rankings too, use a fresh directory. The two downloads contain public model files. Encoding runs on CPU and floating-point differences can affect ties.

```bash
work=$(mktemp -d)
model=https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/1110a243fdf4706b3f48f1d95db1a4f5529b4d41
curl -fsSL "$model/onnx/model.onnx" -o "$work/model.onnx"
curl -fsSL "$model/tokenizer.json" -o "$work/tokenizer.json"
bun semantic-study.mjs --prepare PATH_TO_PEPS > "$work/inputs.json"
uv run --no-project --python 3.12 --with onnxruntime==1.32.0 --with tokenizers==0.23.3 --with numpy==2.5.5 python semantic_rank.py "$work"
bun semantic-study.mjs --rank-check PATH_TO_PEPS "$work/ranks.json"
```

### What breaks after an upgrade?

[Follow the release histories](before-the-question.html#upgrade) or [inspect the calls](lifecycle.json). This follow-up used a second archive. We asked Savant to find up to three features across three different releases, without giving a target feature. The task specifies the type of history to look for. The 26 version files under [Django 5.2 release notes](https://github.com/django/django/tree/5.2/docs/releases) cover 0.95 through 5.2, excluding patch releases. We split the text into paragraphs under section and subsection headings, skipped anchors and paragraphs containing an at sign, stripped URLs, then shuffled the records deterministically.

**First attempt.** The 4,523 processed paragraphs alone yielded an empty list in 396,129 input tokens. We stopped before running the shorter condition. After inspecting repeated identifiers we added an index of names that contain a capital letter or underscore after the first character, have at least four characters and appear in at least three different paragraphs. The index lists paragraph IDs, with no chronology or proposed links. We kept the same question, order and output budget. This revision uses the same data as the pilot.

**Scoring.** For each returned path we checked the three supplied IDs, their release order and the section headings. A match requires the exact identifier in all three passages or subheadings and in the [separate deprecation timeline](https://github.com/django/django/blob/5.2/docs/internals/deprecation.txt) for the same deprecation and removal releases. The timeline was excluded from the model inputs and the selection routine. A name match cannot tell whether the deprecated behavior is the same, or whether a migration is safe.

**What the warning actually covered.** Of three indexed suggestions, two missed the requested release order or sections. The third linked a [4.1 warning about errors=None](https://github.com/django/django/blob/5.2/docs/releases/4.1.txt#L679-L682) to [removal of the method name in 5.1](https://github.com/django/django/blob/5.2/docs/releases/5.1.txt#L482). The [argument behavior ended in 5.0](https://github.com/django/django/blob/5.2/docs/releases/5.0.txt#L724-L725). The [method rename was announced in 4.2](https://github.com/django/django/blob/5.2/docs/releases/4.2.txt#L605-L606). The two corrected histories in the demo are editorial. Adding 2,330 chronological combinations of record IDs to all the paragraphs in a third attempt gave an empty answer. We stopped each of these three attempts before sending the corresponding shorter request.

**Grouped follow-up.** For each identifier we put the eligible paragraphs in release order and sent only those groups. A second run applied the same grouping after a TF-IDF shortlist. For each deprecation the selector took its closest earlier What’s new record and closest later removal record, ranked triples by the lower of the two cosine similarities and packed whole triples into 96,000 serialized characters before grouping.

| Savant input | Distinct paragraphs sent | Input tokens | Timeline matches |
| ---- | ---- | ---- | ---- |
| Shuffled archive | 4,523 | 396,129 | 0 of 3 slots |
| Archive with name index | 4,523 | 411,408 | 0 of 3 slots |
| Archive with candidate links | 4,523 | 456,159 | 0 of 3 slots |
| 99 groups from the archive | 572 | 54,614 | 3 of 3 slots |
| 48 groups from the 366-paragraph shortlist | 141 | 14,363 | 3 of 3 slots |

The grouped answers had no identifier in common. The shortlist omitted the [1.4 description of CachedStaticFilesStorage](https://github.com/django/django/blob/5.2/docs/releases/1.4.txt#L476-L481). Its deprecation and removal survived selection, but without that early record the name lost its group. The shorter call’s on_delete example also shows a limitation of the check. Its early passage only points to documentation. The change concerns making the argument required. The argument itself survived.

All five calls are single observations. We revised the input format and prompt after seeing prior results. Only the timeline was reserved for scoring, and we saw its contents during development. No raw full-input advantage was observed here. The 2,330-choice and grouped plans have digests `df57dc6710c095ca7ff3a7b8451af79675d8ee2119621f2cfd0a5466c558800c` and `174f0241da1c4513c3f78db28e02187b64c28ef9075fcc4810e8928eb80ead34`.

**Reproduction.** Run `bun lifecycle-study.mjs` offline for the recorded results. To check the inputs, extract [the 5.2 archive](https://codeload.github.com/django/django/tar.gz/refs/tags/5.2) and run `bun lifecycle-study.mjs --verify PATH_TO_DJANGO_5.2` with the directory containing LICENSE and docs. The verifier checks the source hashes, reconstructs the requests and rescores the evidence. It makes no model calls. The recordings include the Django license. The first two plan digests are `d936f1c7e387d81dea6b6adafe0bd87cf9ab358e378369f0678672eb96a3d257` and `5fb9d5b7cd23619f1a767416ba9eb6d362334eb120040cbc0d78f86400e24b0f`.

### Can the search find the objection?

[Try matching a rebuttal](before-the-question.html#counter) or [inspect all recorded answers](counter-study.json). This test asks whether the model can recover a particular paired objection when it already knows the claim. It does not test open-ended discovery. The challenge uses editorial paraphrases for an example chosen after scoring.

We used [ArguAna Counterargs](https://webis.de/data/arguana-counterargs.html) by Henning Wachsmuth, Shahbaz Syed and Benno Stein, via [BEIR](https://huggingface.co/datasets/BeIR/arguana). We took the first 16 education or economy test queries after sorting by a hash of the query ID. We sorted all 2,322 documents tagged education, economy, culture, sport or digital by a separate hash. The model saw the candidate texts with opaque numeric IDs. We removed email addresses and web links and omitted metadata and titles. The benchmark IDs, filenames, ordering hashes and test relevance labels were withheld from the model.

We fixed the sample, prompt, score and two request hashes before sending. The local baseline scored intact documents with BM25, k1 = 1.2 and b = 0.75. The combined list used the union of the top eight documents from each claim, preserving the archive order. The first shortlisted call ran out of output tokens. Before reading the answer key we fixed a follow-up with the same 127 documents in each request, four claims at a time, stopping on an incomplete group. The plan hashes were `4cb28d03ddd33e09edb00b864335ecc1be542b8b9738e8f02bec44643b1dda04` and `79c071cf2bb3614048ea964331d14203e72bcde11b89eacc80b43781f8283780`. These are local checks, not a third-party registration.

| Savant input | Calls | Input tokens | Output tokens | Paired replies selected |
| ---- | ---- | ---- | ---- | ---- |
| 2,322 candidates | 1 | 489,992 | 3,266 | 12 / 16 |
| 127 pooled candidates, 16 claims together | 1 | 39,560 | 16,000 | Output limit |
| Same 127, four claims per call | 4 | 145,874 | 14,176 | 5 / 16 |
| 32 candidates per claim, four claims per call, follow-up | 4 | 154,839 | 15,962 | 10 / 16 |

The original shortlist contained six paired replies. Four claims matched in both completed original workflows, eight in the full input only, one in the pooled shortlist only and three in neither. The full call selected the paired objection for claim 12 even though BM25 ranked it 776th. For claim 13, the pooled shortlist selected the paired reply and the full call missed it.

**After seeing the scores**, we found that the first BM25 result repeated the cleaned claim verbatim in 14 of 16 cases. We removed exact self-matches separately for each question. Seven paired replies appeared by rank eight and 12 by rank 32. We then gave each claim its own 32 candidates in archive order and ran four claims per call. We fixed this follow-up separately (plan hash `1bab72bec013f1c814435e4b5b301ae261877318b742da62d42c82b41ef5c393`). On the same 16 claims, both the full and wider inputs matched nine pairs. Only the full input matched claims 5, 12 and 16. Two of these three replies fell outside the top 32. Only the wider input matched claim 13. Both missed the remaining three. Other retrieval methods could select different replies.

Each score counts exact top-one matches against the single paired record per claim. A different rebuttal can be legitimate and still score zero. The sample is small and the model may have encountered these public debates during training. Token budgets and question groupings differ across workflows.

Run `bun counter-study.mjs` for offline scores. To reconstruct the inputs, extract the [BEIR archive](https://public.ukp.informatik.tu-darmstadt.de/thakur/BEIR/datasets/arguana.zip) with SHA-256 `cfdf79adce27a401b3cd3ea267903134dbfab2c6afeb95d7fe5724a00bf7557b` and run `bun counter-study.mjs --verify PATH_TO_EXTRACTED/arguana`. The check rebuilds the requests and search rankings and compares the paired IDs with the original test labels. It makes no model calls. The distribution omits the corpus.

## What if Savant could search again?

[Compare all 16 claims](before-the-question.html#rematch) · [Inspect the request hashes, answers and token counts](objections.json)

On a different part of the same BEIR ArguAna archive, we compared Savant 1.4 reading all eligible records with two searches using Savant 1.4 to choose the final reply. We selected the first 16 queries in hash order from the environment, free, philosophy, science and society ID groups. Removing 14 records identical to a cleaned claim left 1,717 candidates. We read the answer key after validating the responses. The key for claim 5 points to `test-free-speech-debate-yfsdfkhbwu-con03b`, which is absent from the downloaded corpus. It counts as zero in every workflow.

| Input per claim | Calls | Input tokens | Output tokens | Paired replies available | Answers returned | Exact matches |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| Top 32 by BM25 | 4 | 170,227 | 17,524 | 10 | 16 | 9 / 16 |
| Top 24 plus eight from a revised query | 5 | 174,904 | 26,382 | 10 | 16 | 10 / 16 |
| All 1,717 records | 4 | 1,532,896 | 35,687 | 15 | 12 | 8 / 16 |

For revised search, one planning call read each claim and its top three results. Savant proposed search terms an opponent might use. We added the first eight results outside the initial 24 and restored archive order. The paired replies available to both searches were identical. The changed list led to a correct pick on claim 11.

**What happened to the other answers?** The initial plan asked all 16 questions together. The first attempt with the full corpus used 386,155 input tokens and hit the 16,000 output limit. We excluded that pilot from the table and fixed a second plan with four claims per call in every workflow. The full call for claims 5–8 hit the same limit. We stopped and recorded a third plan to finish the remaining groups with unchanged requests, counting missing answers as zero. Neither capped call was retried. The recorded file includes all three plans.

On the 12 claims with answers from every workflow, original search matched seven, revised search eight and full input eight. Only full input found the paired replies ranked 463rd and 392nd on claims 4 and 10. Both searches matched claims 13 and 16 where full input picked a different reply. These examples show which evidence survived selection. They do not establish an advantage across tasks. Token budgets differed, the sample is small, the model may have seen the source debates and another plausible objection still earns zero.

Run `bun objection-study.mjs` to score the saved answers without a key. With the BEIR archive above, run `bun objection-study.mjs --verify PATH_TO_EXTRACTED/arguana` to rebuild the requests, candidate lists and labels locally. The verifier checks recorded content against pinned hashes. It cannot authenticate the provider or guarantee the same output on another run.

## When should Savant take a second look?

[Change the search cutoff](before-the-question.html#resolve) · [Inspect the plan, answers and token counts](resolve.json)

For a known claim, start with search. Across the three ArguAna samples, 47 of 48 claims have a paired reply in the source material. When we keep 32 BM25 results per claim, 11 replies fall outside that list. Savant picked four of those from full input, missed six and returned no answer for one. The first sample ranks after removing copies per claim. The other two remove copies across each sample. The cutoff control recalculates which documents would be available. It keeps the recorded choices fixed. The samples use different archives, prompts and request sizes, so we show them separately.

In the latest test we selected the first 16 law and politics queries in hash order from BEIR ArguAna. Removing 15 exact copies of cleaned claims left 1,883 records. We fixed the selection, prompts and decision rule locally before sending and opened the labels after the final response. The plan digest is `4f3e24f59ab839eec4603e603677234b953a565d32a11729c4ce6727dd831404`.

Savant 1.4 saw four claims per request and up to 16,000 output tokens. Each search supplied a separate list per claim in archive order. The full request supplied a shared list of all records. We kept agreements and accepted a lone valid choice if one workflow failed. For disagreements, one additional call compared the two candidate texts for each claim in numeric ID order without method labels. A choice outside the pair would leave the claim unanswered. Top 96 was a separate control.

| Workflow | Calls | Input tokens | Output tokens | Valid picks | Exact matches |
| ---- | ---- | ---- | ---- | ---- | ---- |
| Top 32 | 4 | 162,745 | 16,925 | 16 | 11 |
| Top 96 | 4 | 497,758 | 30,055 | 12 | 7 |
| All records | 4 | 1,606,812 | 19,484 | 16 | 7 |
| All records with Top 32 for missing answers | 8 | 1,769,557 | 36,409 | 16 | 7 |
| Both inputs plus review | 9 | 1,775,305 | 49,011 | 16 | 11 |

The last two rows reuse the original calls. There were 13 distinct requests. Top 96 reached its output limit on claims 5–8. We counted those four as misses and did not retry. On the 12 claims answered by all three inputs, Top 32 matched eight, Top 96 seven and all records five.

All records and Top 32 disagreed seven times. Review corrected claims 2, 4, 8 and 10 relative to full input, with no losses. For claim 4, Top 32 found the reply ranked second and both other inputs picked record 130. On claim 5 the paired reply ranked 180th. Full input could see it but chose a different reply. Neither candidate was correct on claims 3, 5 and 15. A two-choice review cannot fix that failure. No fallback was needed. Retrospectively, filling the previous sample’s four unanswered claims from its original search would have recovered claims 7 and 8, moving that score from eight to ten. This calculation uses the earlier recordings only.

The same model made the choices and reviewed them. Exact matches reward one archived reply, even when others are plausible. Token budgets differed and training exposure is unknown. These results do not establish a general advantage for either approach.

Run `bun resolve-study.mjs` to replay the scores offline. With the [BEIR archive](#can-the-search-find-the-objection) extracted, use `bun resolve-study.mjs --verify PATH_TO_EXTRACTED/arguana` to reconstruct all 13 requests and check the saved choices, rankings and labels. Run `bun resolve-study.mjs --inspect PATH_TO_EXTRACTED/arguana 4` to see the cleaned claim, selected replies and paired record for claim 4. Replace 4 with any number from 1 to 16. These commands make no API calls.

## One fix, two deadlines

[Try a Django upgrade](before-the-question.html#twice) · [Inspect the saved calls and source lines](double.json)

Choose a method and check off just the first fix. Switch the target from the earlier release to the later one. The second change is still due. Each checklist item links to its warning and the release that enforced it. The actions are our reading of historical releases. They do not establish that a project will pass its tests.

Optionally select one local Python file up to 1 MiB. The page checks six exact names and reports matching lines. Comments and unrelated names can match. Aliases can be missed. Clear the file to clear the line numbers. The page remembers the checkboxes for each method until reload. The Markdown download contains the checklist, target and public sources. It excludes the file name, code and line matches.

### Two results outside the answer key

The request asked for two changes to one callable. We supplied no target name in the instruction. A local index identifies repeated terms. The 138-paragraph input produced a case outside our four examples. Savant linked a [warning in a section heading](https://github.com/django/django/blob/5.2/docs/releases/1.8.txt#L1481-L1484) to [a removed argument](https://github.com/django/django/blob/5.2/docs/releases/1.10.txt#L1290). It also linked [a change of view](https://github.com/django/django/blob/5.2/docs/releases/1.11.txt#L833-L842) to [removal of the function](https://github.com/django/django/blob/5.2/docs/releases/2.1.txt#L448-L451). We checked both entries in the separate Django deprecation timeline for [1.10](https://github.com/django/django/blob/5.2/docs/internals/deprecation.txt#L744-L745) and [2.1](https://github.com/django/django/blob/5.2/docs/internals/deprecation.txt#L447-L450). This check happened after the call. The timeline was absent from the model input. We kept the fifth case out of the score.

The similarity run surfaced another case. The [warning](https://github.com/django/django/blob/5.2/docs/releases/1.8.txt#L1586-L1595) and [removal](https://github.com/django/django/blob/5.2/docs/releases/1.10.txt#L1342-L1347) point to lists of affected functions. The lists alone omit the parameter name. We restored their surrounding lines to confirm the change to `dirs`. The [separate timeline](https://github.com/django/django/blob/5.2/docs/internals/deprecation.txt#L796-L801) also distinguishes that change from the [later removal](https://github.com/django/django/blob/5.2/docs/internals/deprecation.txt#L412) of `render_to_response()`. This sixth case also stays outside the score. The recording includes the Django license in [the original study](lifecycle.json).

### How we compared the inputs

We fixed four names and four paragraph IDs per name before the calls. Each exact match needs the warning and enforcement paragraph for each of two changes, in order. The earlier three-stage study informed this task. We knew these records, so this is an exploratory demonstration.

The first request over the shuffled paragraphs used 361,316 input tokens. It reached the 8,000 output token limit. We stopped that experiment, then changed the representation, requested only names and IDs and raised the limit to 16,000. The follow-up groups code-like words appearing in warning sections in at least two releases and removal sections in at least two releases. Within a group, records follow release order. One paragraph can appear under several words. Remaining paragraphs appear first in the input. Counts below refer to distinct paragraphs.

| Follow-up | Paragraphs | Input tokens | Output tokens | Four-ID matches |
| ---- | ---- | ---- | ---- | ---- |
| Repeated names in warning and removal sections | 138 | 12,062 | 4,312 | 3 / 4 |
| Same groups with the other paragraphs | 4,523 | 360,661 | 1,919 | 0 / 4 |
| Earlier similarity shortlist regrouped | 366 | 24,971 | 6,507 | 1 / 4 |

The full request returned only `__contains__`. None of its four chosen paragraphs established that history. The two smaller inputs found different cases. These runs favor filtering for this particular structured task. Each condition ran once. One sample cannot establish that more context causes worse results.

Run `bun double-study.mjs` for an offline replay or `bun double-study.mjs --verify PATH_TO_DJANGO_5.2` with [the extracted archive](#what-breaks-after-an-upgrade) to reconstruct the original requests and check the 24 passages. Neither command sends a request.

## When is search enough?

[Replay 12 questions](before-the-question.html#trail) · [Inspect the recorded answers and excerpts](hops.json)

For question 10 the first article identifies a team's conference. The tenth article gives the year the conference began operating. With eight results per question, Savant abstained. The top 32 and full input each returned the year and both reference sentences. We chose this example after scoring.

Each row is one call to Savant 1.4 for the same 12 questions. Each score is out of 12. The last two columns require the answer as well as the exact set of reference articles or sentences.

| Input | Articles | Input tokens | Both articles available | Answer | With articles | With sentences |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| Full archive | 2,556 | 378,531 | 12 | 7 | 7 | 4 |
| Top 8 | 94 | 13,548 | 8 | 7 | 4 | 2 |
| Top 32 | 347 | 53,147 | 11 | 7 | 7 | 4 |
| Title expansion | 342 | 52,147 | 12 | 8 | 0 | 0 |

**Format check after scoring.** All 29 citations in the last call used an extra letter, for example 58.s1. The original grader required 58.1. Accepting just this variant and rechecking each location within the corresponding input raised the article score to 8 and the sentence score to 6. The other three scores stayed unchanged. Toggle the rule in the replay to inspect both. No requests were repeated.

We took 256 bridge questions from the HotpotQA distractor validation set in a fixed hash order, combined their contexts by title, shuffled the articles by a second hash and asked the first 12 questions. Searches pooled results across questions and kept archive order. Title expansion starts from eight BM25 hits, adds articles whose titles occur in those passages, then fills any remaining slots up to 32 by BM25. We fixed the requests, scoring and stop rule locally before sending and opened the supporting labels after the calls. The lock is recorded in [hop-study.mjs](../hop-study.mjs).

This custom comparison tests known questions. Alternate names, longer answers and additional citations can miss exact matches. Training exposure is unknown. One run per input cannot establish a general advantage. The recorded request hashes detect changes to the inputs and cannot authenticate a provider call.

Run `bun hop-study.mjs` offline. To rebuild the four requests and verify the saved grades and passages against the original validation file, use the pinned [dataset mirror](https://huggingface.co/datasets/hotpotqa/hotpot_qa/tree/1908d6afbbead072334abe2965f91bd2709910ab/distractor). The download and DuckDB installation require network access. The verifier makes no model calls.

```bash
curl -fsSL 'https://huggingface.co/datasets/hotpotqa/hotpot_qa/resolve/1908d6afbbead072334abe2965f91bd2709910ab/distractor/validation-00000-of-00001.parquet' -o validation.parquet
echo 'c20b638ca82b21d04fe12e14ff417ad05153d4d215a65de54497fca4e972f7c6  validation.parquet' | shasum -a 256 -c -
uv run --no-project --with duckdb python -c "import duckdb; duckdb.sql(\"copy (select * from 'validation.parquet') to 'validation.json' (format json,array true)\")"
bun hop-study.mjs --verify validation.json
```

The selected questions and renumbered supporting excerpts are from [HotpotQA](https://hotpotqa.github.io/) by Yang, Qi, Zhang et al. and Wikipedia contributors. These selections are available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Article links in the replay open current pages. The saved excerpts come from the pinned version.

## Which objections would you read first?

Start `bun app.mjs` and [try all five pairs](http://127.0.0.1:4387/?demo=objections). Savant chose both sides of each pair in a single request without a topic. Read the editorial summaries and vote before revealing how the replies were chosen. When both methods picked the same reply, it appears once. Your judgment stays separate from the historical pairing.

We took 129 claims and 638 possible replies from the culture, sport and digital topics of [BEIR ArguAna](https://huggingface.co/datasets/BeIR/arguana). We removed short texts, duplicate texts across both lists and records matching the exclusions in [the script](../inbox-study.mjs). The filtered collection retained 115 original pairings. We used each complete claim as a query and pooled the first hits from all claims in archive order. Hybrid search combines BM25 and MiniLM by reciprocal rank fusion. All three requests included all claims and used the same five integer ID slots.

| Replies supplied to Savant | Candidates | Original pairings available | Original pairings selected | Input tokens |
| ---- | ---- | ---- | ---- | ---- |
| All | 638 | 115 | 3/5 | 161,109 |
| BM25 first hits | 94 | 56 | 3/5 | 54,156 |
| Hybrid first hits | 88 | 61 | 5/5 | 49,931 |

Each run picked its own claims. The keyword run returned one reply outside its pool, which scored zero. Five suggestions per run tell us little about the rest of the archive. The full run chose claims 1, 2, 3, 4 and 8. Two suggestions were unrelated. The historical reference gives only one reply per claim. A different reply could make a sound objection.

**Hold the five full-input claims fixed.** BM25 placed their original replies at ranks 2, 64, 1, 2 and 1. The first hit retained two of five originals. Reading two per claim retained four, including all three successful Savant picks. For claim 4 on internet access, reply 612 was missing from both first-hit pools. It ranked second by BM25, ninth by MiniLM and fifth by hybrid search. This retrospective check measures availability. We did not ask a model to choose from those wider results.

The first variable-length pilot returned no pairs. A later attempt to spread selections across five claim groups and return literal phrases hit its 16,000-token output cap. Each stopped after its first call. We used the reference labels for scoring after the calls. Earlier experiments used documents from these topics. The three runs have different token budgets and do not establish a general advantage.

Run `bun inbox-study.mjs` to replay the [stored results](inbox.json) offline. Run `bun inbox-study.mjs --verify PATH_TO_EXTRACTED/arguana` to rebuild the sample, rankings, request digests and scores with saved semantic ranks. To regenerate those ranks, follow [the MiniLM reproduction steps](#reproduction) with `inbox-study.mjs` in both Bun commands and a fresh working directory. These commands do not call Savant.

## Does the first page decide what gets read?

[Switch the order in the local demo](http://127.0.0.1:4387/?demo=objections#claimOrder) · [Study plan, positions and recorded IDs](claim-order.json)

All five claims in the first full run came from the opening eight. After reversing the claims, Savant chose positions 1, 5, 9, 11 and 18. Starting with claim 44 and wrapping the first 43 to the end gave a wider spread, from position 23 to 90. We kept the 638 replies in the same order throughout.

We then divided the claims into five consecutive groups within one request. Each slot could take one claim from its own group and any unused reply. We also tested the same grouping with the 88 replies retained by hybrid search. The reference is the original debate pairing. A selection outside its group or pool scores zero and does not consume a later valid reply.

| Savant input | Groups represented / 15 | Matches by order | Total / 15 | Distinct matches | Input tokens |
| ---- | ---- | ---- | ---- | ---- | ---- |
| All replies, free choice | 6 | 3, 3, 5 | 11 | 10 | 483,327 |
| All replies, grouped | 14 | 4, 4, 4 | 12 | 12 | 483,390 |
| Hybrid first hits, grouped | 14 | 5, 4, 4 | 13 | 12 | 149,856 |

Groups represented counts fifths with a valid selection, summed over three orders. A wrong historical pairing can still represent a group. With reversed input the grouped full run used position 13 in the second slot and the hybrid run selected reply 109 outside its pool. Both lost one slot. The grouped full runs produced 12 distinct matches with no repeats. Even coverage does not imply consistent rediscovery.

**How much did the larger input add?** Three of the 12 distinct matches from grouped full input could not be selected from the 88 replies. Pooling the first two hybrid hits per claim retained all 12 in 142 replies. The depth control counts availability in the shared pool, including hits from other claims. [A follow-up](#did-two-equal-scores-find-the-same-objections) ran Savant on the 142-reply pool. This experiment supports offering a spread option. It gives no evidence that 638 replies were necessary.

We used the [same previously scored sample](#which-objections-would-you-read-first), reused the original free-choice call and froze all nine request hashes before the eight additional calls. Each method ran once per order on Savant 1.4 with a 16,000-token output limit. The first grouped call needed at least three valid pairs to continue. All eight returned. We remapped positions to claim IDs before scoring. The study does not isolate model randomness or measure real-world decision quality.

Run `bun inbox-study.mjs --verify PATH_TO_EXTRACTED/arguana` to reconstruct both studies, including the three permutations, slot constraints, original IDs, scores and pooled retrieval counts. Run `bun inbox-study.mjs --inspect PATH_TO_EXTRACTED/arguana 4` to inspect the claim about internet access, selected replies and first hybrid hit locally. Supply a different original claim ID from the recording to trace another selection.

## Does meaning recover the missing replies?

[Compare all 16 claims](before-the-question.html#fusion) · [Saved requests and answers](fusion.json) · [MiniLM rankings](fusion-ranks.json)

We revisited the four ArguAna replies found in full input but excluded by the earlier keyword cutoff of 32. After removing exact copies of the claim, their keyword ranks were 775, 385, 463 and 392. MiniLM ranked the same replies 8, 11, 4 and 27. Combining both rankings put them at 30, 39, 30 and 63. All four could have reached a semantic reader. That does not tell us whether it would have picked them. The original rank of 776 includes the claim itself.

### A separate sample

We used the same [BEIR ArguAna source](#can-the-search-find-the-objection) and took a new topic, international affairs. Two of the first 16 claims duplicated texts from the three previous tests. Before any new model requests we excluded every cleaned text previously supplied in these tests, then selected the first 16 remaining claims in hash order. Of 1,954 candidates, 39 had appeared previously and 16 were copies of the new claims. The remaining 1,899 texts were distinct.

Each group of four claims went to Savant 1.4 three times. Full input supplied all remaining candidates once per group. Semantic search supplied 32 candidates per claim by cosine similarity. Hybrid search supplied 32 per claim after adding the reciprocal ranks of BM25 and MiniLM with equal weight, using 1 / (60 + rank) for each. Both searches restored archive order. Savant chose among the supplied documents. No retrieval scores or relevance labels went into the requests. The two short methods used separate lists for each claim while the full method shared one list. All calls allowed 16,000 output tokens.

The local plan hash was `48ec283ba0d705afd2a499801d8798dfb5b21fe41db820cadbc211012849473c`. We fixed the 12 request hashes before the first call. The scoring script reads the answer key only after validating all responses. A missing reference, a missing answer and an invalid choice each earn zero. This is a local consistency check. It cannot authenticate responses or rule out training overlap.

| Input to Savant | Calls | Input tokens | Output tokens | Matches / 16 | Same 12 claims |
| ---- | ---- | ---- | ---- | ---- | ---- |
| All 1,899 records | 4 | 1,644,861 | 22,966 | 9 | 7 |
| Semantic top 32 | 4 | 144,861 | 16,415 | 9 | 8 |
| Hybrid top 32 | 4 | 167,250 | 26,529 | 7 | 7 |

The hybrid request for claims 9–12 reached the 16,000-token output limit. We left the four answers empty. The last column is a secondary check restricted to the groups with responses from all three methods. The reference for claim 1 appeared in the previous samples and the exclusion rule removed it. It counts as a miss for everyone.

Full input used 11.4 times the input tokens of semantic search. The two matched the same eight references plus one each. Both search methods retained 14 of the 15 available replies. Every available reference appeared in at least one of the lists. This test offers no evidence that a full read was necessary to retrieve these replies.

**The two decisions behind the tie.** For claim 10 about moving teachers to rural schools, the semantic list included the paired reply on distance learning at rank 7. Savant chose a different reply about migration and housing from that list. It picked the paired reply from the full collection. For claim 5 about negotiating climate targets, both search methods found the paired reply about voluntary quotas becoming binding. Full input yielded a different reply about penalties. Run `bun fusion-study.mjs --inspect PATH_TO_EXTRACTED/arguana 10` or replace 10 with 5 to inspect the originals.

These are known questions with a single historical pairing, not open-ended discovery. Several objections can be reasonable. The samples are small, training exposure is unknown and input budgets differ. The comparison tests search followed by Savant, with no separate cross-encoder.

### Reproduction

Run `bun fusion-study.mjs` for offline scores. Run `bun fusion-study.mjs --verify PATH_TO_EXTRACTED/arguana` to reconstruct the four samples, all keyword and hybrid rankings, the requests and reference IDs from the source files and saved semantic ranks. To recompute those semantic ranks, use the [same pinned MiniLM files](#can-semantic-search-recover-both-discoveries) in a fresh working directory. Split texts into consecutive 700-character passages, encode up to 256 tokens per passage, and normalize the mean of unit vectors. Hardware differences can affect close scores.

```bash
bun fusion-study.mjs --prepare PATH_TO_EXTRACTED/arguana > "$work/inputs.json"
uv run --no-project --python 3.12 --with onnxruntime==1.32.0 --with tokenizers==0.23.3 --with numpy==2.5.5 python fusion_rank.py "$work"
bun fusion-study.mjs --verify PATH_TO_EXTRACTED/arguana "$work/dense.json"
```

## Can a wrong answer still give you a lead?

[Try the Django replay](silent-change.html) · [Inspect the five calls](bridge.json) · [Check the Python probe](../storage_probe.py)

We asked Savant to find a silent behavior change connecting a Django release with a final Python proposal. We supplied no feature name. The archive combined 308 final standards-track proposals numbered below 4000 from the [pinned Python snapshot](https://github.com/python/peps/tree/fdd929a15027c564ee31691f773d47509f6c6cb7/peps) with 26 major.minor release notes from [Django 5.2](https://github.com/django/django/tree/5.2/docs/releases). The [study script](../bridge-study.mjs) filters the text and fixes the order. It checks for a unique literal phrase of 20–80 characters in each named input and records the original line numbers. A match does not establish relevance.

| Input | Documents | Input tokens | Unique matches | Problem |
| ---- | ---- | ---- | ---- | ---- |
| Full | 334 | 1,464,162 | 1/2 | Wrong release and unrelated Python proposal |
| BM25 + MiniLM | 20 | 150,962 | 1/2 | The warning filter appeared twice in PEP 565 |
| Expanded | 42 | 276,639 | 0/2 | The answer mentioned PEP 440 but left both citation fields blank |

The same general question ranked documents using reciprocal rank fusion. We kept the top 12 proposals and eight releases. Expansion added all releases and proposals referenced by the script’s PEP patterns. Each condition ran once with a 12,000-token output cap. Each could pick a different case. We froze the three request hashes before the first call. Neither a difference in scores nor a missing source establishes that the larger input was necessary.

**Follow the lead.** We rejected the full response. [PEP 706](https://peps.python.org/pep-0706/) concerns tar extraction. The alleged quote was missing from the 5.0 notes. After seeing the results we tried the first identifier in the proposed mechanism, DEFAULT_FILE_STORAGE. The local scan found three lines in the filtered archive, two in [4.2](https://github.com/django/django/blob/5.2/docs/releases/4.2.txt#L614-L618) and one in [5.1](https://github.com/django/django/blob/5.2/docs/releases/5.1.txt#L492). Neither release survived the top 20. Both survived expansion.

We selected two deprecation lines and asked whether the notes documented both deprecation and removal of both settings. Savant returned unresolved. In a fresh call with the removal line added, it returned supported and named all three lines. We used the same model and claim, without release labels. This checks the narrower claim only. We established the version boundary separately with FileField. The legacy setting selected in-memory storage on 4.2.16 and 5.0, then filesystem storage on 5.1. The modern setting selected memory on all three. The probe does not write files or test a production deployment.

Run the first command for a local replay. Supply the extracted peps directory and Django root for the second. To rebuild semantic ranks, use the pinned files and Python environment from [Reproduction](#reproduction) with a fresh work directory. None of these commands sends a model request.

```bash
bun bridge-study.mjs
bun bridge-study.mjs --verify "$peps" "$django"
bun bridge-study.mjs prepare "$peps" "$django" > "$work/inputs.json"
uv run --no-project --python 3.12 --with onnxruntime==1.32.0 --with tokenizers==0.23.3 --with numpy==2.5.5 python fusion_rank.py "$work"
bun bridge-study.mjs --verify "$peps" "$django" "$work/dense.json"
for version in 4.2.16 5.0 5.1; do
  for mode in legacy modern; do
    uv run --no-project --python 3.12 --with "django==$version" python storage_probe.py "$mode"
  done
done
```

Django excerpts retain the [Django license](https://github.com/django/django/blob/5.2/LICENSE), also included in [the lifecycle recording](lifecycle.json). Python excerpts come from [PEP 706](https://peps.python.org/pep-0706/) and [PEP 565](https://peps.python.org/pep-0565/).

## Did two equal scores find the same objections?

[Compare the pairs locally](http://127.0.0.1:4387/?demo=objections#delta) · [Nine recorded calls](discovery-delta.json) · [Earlier orders](claim-order.json)

On the 129 claims above, Savant matched 12 distinct historical pairs with all 638 replies and 12 with the pooled first hybrid hits. Only two matches overlapped. Of the ten matches unique to full input, three replies never entered the smaller pool. The other seven were available. Repeating the full requests yielded only one match in common with the first set, claim 70 and reply 100. A difference in selections alone cannot establish an advantage from more context.

We tested the next cutoff and repeated the earlier grouped calls as controls. This was a follow-up on a known sample. We fixed nine request digests and the pilot stop rule before sending. The first wider call had five valid slots, above the minimum of three. All calls used Savant 1.4, one slot per fifth, the same three orders and a 16,000-token output limit. The archive and preprocessing match the [order experiment](#does-the-first-page-decide-what-gets-read). Empty slots and invalid IDs counted as misses. We counted each matching claim and reply once across orders in the distinct column.

| Replies per call | Matches by order | Distinct | Input tokens | Output tokens |
| ---- | ---- | ---- | ---- | ---- |
| Top two pooled, 142 | 5, 4, 5 | 12 | 186,108 | 8,536 |
| Top one pooled, 88, repeat | 3, 4, 4 | 9 | 149,856 | 11,389 |
| All 638, repeat | 4, 2, 3 | 9 | 483,390 | 5,227 |

All 12 original full-input matches were possible with 142 replies. Four recurred there. Conversely, two matches from the repeated full runs needed replies absent from that pool. For claims 53 and 79 the replies first enter a shared pool at depths four and three respectively. Those depths describe reachability only. The reversed full repeat left a slot empty and two choices fell outside their assigned groups. Token budgets differed, the archive has one reference per claim, and plausible alternatives may exist.

Run `bun inbox-study.mjs` to compare the recordings. Run `bun inbox-study.mjs --verify PATH_TO_EXTRACTED/arguana` to rebuild the nine additional requests, check the supplied ranks, restore claim numbers and rescore against the original labels. The optional fourth argument supplies regenerated dense ranks as in the order experiment. Inspect a claim with `bun inbox-study.mjs --inspect PATH_TO_EXTRACTED/arguana 79`. These checks run locally and cannot authenticate a provider response.

## Can Savant find both sides again?

[Try claim 105](http://127.0.0.1:4387/?demo=objections#mirror) · [Request digests, returned IDs and usage](reciprocal.json)

Savant originally paired a claim about internet access with a reply about a product ban. In a fresh call, that reply led to a different claim about the ban. Starting with the internet claim, both a search pool of 40 and a reading of 638 replies led to the same alternative about exercising rights. The archive pairs it with the library example. The demo paraphrases the records. It asks which reply appeared in the debate. A different reply can still be a reasonable objection.

We revisited all valid nominations from the first grouped trials in the [order experiment](#does-the-first-page-decide-what-gets-read). We kept wrong pairs and repeats across orders. For each of six groups we fixed just the nominated claims and asked Savant 1.4 to select a reply from all 638. Separately we fixed just the nominated replies and supplied all 129 claims. The search control fixed the same claims and supplied the union of their first eight hybrid hits, 27 to 40 candidates in archive order. Each call used fresh local numbers, with no history, earlier pairings, rankings or answer key.

| First pool | Nominations | Original matches | Same reply | Same claim | Both | Both and historical | Full hits | Search hits |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| All 638 | 14 | 12 | 9 | 12 | 8 | 8 | 8 | 12 |
| Hybrid 88 | 14 | 13 | 4 | 14 | 4 | 4 | 4 | 13 |

The middle columns measure how often the model repeated its choices. The final two count historical replies selected with the claim fixed. A zero or missing answer earns no credit. Among the 18 nominations with both forward answers present, full input matched 12 and search matched 16. This secondary comparison excludes incomplete requests.

| Candidates | Calls | Input tokens | Output tokens | Calls at limit | Missing answers | Explicit abstentions |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| All replies | 6 | 783,543 | 55,144 | 2 | 10 | 4 |
| All claims | 6 | 196,392 | 4,716 | 0 | 0 | 0 |
| Pooled search | 6 | 60,246 | 5,993 | 0 | 0 | 0 |

We locked 18 request digests before the pilot. Its five in-range IDs met the minimum of three. Each call allowed 16,000 output tokens. The same model made all selections on a previously examined sample. Agreement measures repeatability. It cannot establish the validity of an argument or replace independent review. The search control uses claims already selected by the model, so it does not measure unaided discovery.

Run `bun inbox-study.mjs --verify PATH_TO_EXTRACTED/arguana` to rebuild the requests and scores locally. Run `bun inbox-study.mjs --inspect PATH_TO_EXTRACTED/arguana 105` to read the records. These commands make no API requests. The digests check local consistency and cannot authenticate a provider response.

## Did Python keep its deadline?

[Open the offline release check](deadline.html) · [Inspect the recording](deadline.json) · [Run the local probe](../deadline_probe.py)

Which upgrade would break your code? We gave Savant 1.4 a task without a target API. Find a removal that missed its original deadline. We used the original CPython release tags, since later edits to the documentation can change a date.

The first request for two examples reached its 12,000-token output limit. We switched to one pair of IDs with a 16,000-token limit. We fixed the four request digests before the next call and required a verifiable delay before running the remaining three. Each call could nominate a different pair. Dates and referents were checked manually.

| Input | Excerpts | Input tokens | IDs | What the source says |
| ---- | ---- | ---- | ---- | ---- |
| All | 4,269 | 235,198 | 269 → 617 | The same attribute was scheduled for two different releases. |
| BM25 | 90 | 4,740 | 1334 → 1641 | The second notice refers to another module. |
| Expanded | 1,284 | 85,421 | 97 → 2143 | A policy and its methods had different deadlines. |
| All again | 4,269 | 235,198 | 1581 → 3014 | The later passage names the module only. A separate check found cgi.log in 3.12.10 and no cgi module in 3.13.2. |

The [3.10 announcement](https://github.com/python/cpython/blob/v3.10.0/Doc/whatsnew/3.10.rst#L412-L413) gave 3.12 as the deadline for `co_lnotab`. The [original 3.12 announcement](https://github.com/python/cpython/blob/v3.12.0/Doc/whatsnew/3.12.rst#L1323-L1326) moved it to 3.14. We could still access the deprecated attribute in CPython 3.14.5. These observations establish presence only. They cannot predict future support.

The keyword result paired [unittest](https://github.com/python/cpython/blob/v3.11.0/Doc/whatsnew/3.11.rst#L1578-L1583) with [importlib.resources](https://github.com/python/cpython/blob/v3.13.0/Doc/whatsnew/3.13.rst#L908-L921). In the expanded result, [the policy system](https://github.com/python/cpython/blob/v3.14.0/Doc/whatsnew/3.14.rst#L2593-L2595) was due for removal in 3.16. The [child watcher APIs](https://github.com/python/cpython/blob/v3.14.0/Doc/whatsnew/3.14.rst#L2349-L2364) were already removed in 3.14.

**Input limitation.** The original paragraph parser dropped the last line of each paragraph, including every one-line paragraph. We detected this during the study and kept the frozen input for all recorded comparisons. The two dates for `co_lnotab` survived. The unittest date did not. The recording distinguishes the last line sent (`end`) from the last source line (`last`). The default parser now keeps the last line. Its offline replay retains 5,194 paragraphs after filtering. We tested this corrected input separately below.

BM25 pooled up to 32 hits per query across three queries. It retained one of the two date passages in the recording and neither after restoration. Expansion also followed identifiers and included removal and deprecation language. It retained both passages in both cases. An exact search after learning the name also retained both, among three excerpts or four restored paragraphs. This is a diagnostic on one archive with unequal budgets. It cannot establish that search generally fails or that the model needs the entire input.

**[Try the retest](deadline.html#rerun).** We froze four new request digests and applied the same stop rule. Savant received 5,194 complete paragraphs in one call (310,351 input and 4,734 output tokens, 83.5 seconds). It chose paragraph 113, the [3.12 announcement](https://github.com/python/cpython/blob/v3.12.0/Doc/whatsnew/3.12.rst#L1168-L1172), and 2704, the [3.14 list](https://github.com/python/cpython/blob/v3.14.0/Doc/whatsnew/3.14.rst#L2352-L2364). We checked the heading at 2663. Python scheduled the child watcher functions for removal in 3.14 and removed them on time. We rejected the nomination and stopped before running the three controls.

The following counts measure which of these three passages entered each local selection. We tried one additional rule after inspecting the result. For each hit ending in a colon, keep the paragraph starting two lines after the hit ends in the same release. Keep the shuffled order. Do not follow new hits recursively.

| Input | Paragraphs | Schedule | Heading | List |
| ---- | ---- | ---- | ---- | ---- |
| All | 5,194 | Yes | Yes | Yes |
| BM25 | 88 | No | Yes | No |
| Expanded | 1,483 | Yes | Yes | No |
| BM25 with following paragraphs | 99 | No | Yes | Yes |
| Expanded with following paragraphs | 1,532 | Yes | Yes | Yes |

Only the first row has a model result. Restoring the list cannot establish that a model would interpret it correctly. The replay checks the two IDs, the adjacent heading, the identifier, the scheduled version and the release that removed it. This check is specific to this nomination.

Run `bun deadline-study.mjs` to check the saved replay without network access. To reconstruct the inputs locally, download the original notes and verify their hashes and the request digests. This verifies internal consistency only.

```bash
notes=$(mktemp -d)
for minor in 3 4 5 6 7 8 9 10 11 12 13 14; do
  curl -fsSL "https://raw.githubusercontent.com/python/cpython/v3.$minor.0/Doc/whatsnew/3.$minor.rst" -o "$notes/3.$minor.rst" || break
done
bun deadline-study.mjs --verify "$notes"
```

We added four other checks by hand. Run `python -I -S deadline_probe.py` under each interpreter to check the module and attribute names. To inspect one local file, use `python -I -S deadline_probe.py your_file.py > check.json` and open the JSON in the demo. The script parses the source without executing it. It reports direct imports, simple aliases and any attribute named `co_lnotab`, including unrelated objects. Dynamic references and shadowed names need manual review. No file paths or source text are included in the JSON.

The repeated call found a different lead. Removing the module does not date the removal of an individual function. We therefore checked the interpreters separately. To repeat that check under CPython 3.12 and 3.13, run the following with each interpreter.

```bash
python -I -S -c 'from importlib.util import find_spec; import sys; print(sys.version.split()[0], bool(find_spec("cgi")), bool(find_spec("cgi")) and hasattr(__import__("cgi"), "log"))'
```

## One change, two decisions

[Replay the two decisions](http://127.0.0.1:4387/?demo=impact) or run `bun impact-study.mjs` offline. The [recording](impact.json) contains seven Savant 1.4 calls. The [script](../impact-study.mjs) reconstructs the inputs and checks request hashes, source locations and verdicts.

We replaced three lines of substance and their headings in the synthetic Saturday ledger. One rule covers courier charges and another sets map loan periods. Neither names the organisation. A later city record grants Larch House accredited status. We asked for one event with multiple consequences without naming a topic. The 48-record pilot and the 1,056-record run both identified the two rules and the shared event. In the latter the lines were 177.3, 529.3 and 881.3.

| Discovery input | Input tokens | Correct source pairs |
| ---- | ---- | ---- |
| Pilot | 6,652 | 2/2 |
| Full | 138,760 | 2/2 |
| Eight files from BM25 | 1,378 | 2/2 |

We wrote the query “Larch House city services status” in advance with knowledge of the case. The shortlist held all three sources. Both large and small inputs yielded free delivery and a 30-day loan under the rules. No actual transactions were measured. Four subsequent calls assessed each full-run claim with and without the shared event quotation. Both changed from supported to unresolved. The claim and criteria retained the proposed outcome. These checks measure the same model’s sensitivity to evidence. The synthetic records, single event and named search do not establish a general advantage for long context.
