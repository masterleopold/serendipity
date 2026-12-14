# Serendipity

**Find connections you didn’t know to search for.**

**Would you count three papers as three trials?** A reviewer who misses a connection between reports could count the same people twice. Serendipity proposes groups to check, shows the original registrations and records corrections. A shared registration is a reason to check for overlap.

[Take the 60-second tour](https://serendipity.modelina.ai/demo#tour) · [Watch the 1:53 film](https://serendipity.modelina.ai/film) · [Watch the 73-second review walkthrough](https://serendipity.modelina.ai/review-tour.mp4) · [Open a fictional sample report](https://serendipity.modelina.ai/sample.html)

**What Savant found.** With no starting paper, SubQ Savant 1.4 read 1,201 masked PubMed records in one API request (280,245 input tokens). Three of its five proposals exactly matched groups that two rounds of retrieval missed. Two proposals mixed trials. Retrieval found two different matches. The inputs used words from titles and abstracts, with registration IDs withheld.

**Try it without a key.** Move the TF-IDF cutoff from 610 to 611 and reveal the registration. Switch to **2,073 shortlists** and see what happens to group 04 when you keep group 02. In **Check**, correct proposal 05 and export your decisions. The CSV preserves Savant’s original suggestion. The tour replays saved calls. [Compare the raw results](https://serendipity.modelina.ai/demo#lab) or [explore three other workflows](https://serendipity.modelina.ai/film#evidence).

![The tour compares three selected groups across fixed-size search results.](docs/review-tour.png)

### Can one search keep the same groups together?

Across **2,073 distinct lists of 128 records**, 119 kept all of group 01, two kept group 02 and 766 kept group 04. **None kept two of the three together.** These are input coverage checks on groups chosen after inspecting the full answer. No additional model calls were made for the sweep. See [methods and counterexamples](GUIDE.md#try-the-shortlist-challenge).

### Why does one more paper matter?

The three papers in proposal 04 ranked 103rd, 104th and 611th under the tested TF-IDF ordering. The cutoff controls which papers are available. Only the last row below shows a model decision.

| Input | Rank 103 | Rank 104 | Rank 611 | Result |
| --- | --- | --- | --- | --- |
| Top 128 or 610 | In | In | Out | Incomplete group |
| Top 611 | In | In | In | Complete input, no new model call |
| All 1,201 | In | In | In | Savant grouped all three in the saved run |

## What did one long read change?

An exact match requires all and only the records for one registration in the correct publication periods. Each run had five slots. The counts below distinguish incomplete groups from invalid or empty slots.

| Saved method | Exact | Mixed | Partial | Invalid / empty | Input tokens | Output tokens | Summed call time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full collection | 3 | 2 | 0 | 0 / 0 | 280,245 | 20,621 | 335.7 s |
| Four parts and a merge | 1 | 1 | 2 | 0 / 1 | 285,408 | 100,827 | 867.6 s |
| Two rounds of retrieval | 2 | 0 | 0 | 3 / 0 | 35,414 | 7,847 | 50.5 s |

Full input used **7.9× the input tokens** and **6.6× the summed call time** of two search rounds. A reviewer must decide whether additional leads justify that cost.

The full read matched **3 of 5 proposals** and covered **3 of 16 eligible groups**. The two search matches were different, giving five distinct matches across ten slots. Of the five slots in two-round retrieval, two matched and three failed validation. **Each of eight alternative methods dropped at least one paper from each of those three groups** before the final request. This excludes a 214-record selection made with the answers in hand. [Inspect the counts and costs](GUIDE.md#what-reached-the-last-request).

The split route had a similar input total but used more output and one part hit its length limit. Each method ran once. Times sum individual calls, including concurrent ones. The comparisons are exploratory. The 214-paper counterexample and the [11,822-paper failure](GUIDE.md#inspect-the-larger-collection) show where a long read alone falls short.

On [393 new records](docs/holdout-results.md), the full read and TF-IDF top 128 found the same one of five groups. Keeping all five available did not improve the score.

[Fresh 393-paper test](docs/holdout-results.md) · [284 MB live run and offline recovery tests](docs/reliability.md) · [Usability protocol](docs/reviewer-study.md) · [Download the film](docs/serendipity-tour.mp4)

Linking reports has a history, including [Aggregator](https://pubmed.ncbi.nlm.nih.gov/25461812/). Try the whole review process here. Start without a seed, reveal withheld IDs, correct a mixed group and keep the original proposal in the export. The CSV records the registration check separately from your decision. Leave the next step undecided until you have reviewed the evidence.

## Can reviewers use it?

[Try a timed review](https://serendipity.modelina.ai/review-test) before looking at the answers. Two randomized tasks measure the work of checking registrations. Human time savings have not been established. See the [pilot protocol](docs/reviewer-study.md) for how to report errors, abandonment and timing together.

## Run and inspect

Use Bun. All commands except the last score saved evidence or run local tests without sending documents to an API. The final command builds the hosted app in a new folder using system fonts.

```sh
bun discovery-check.mjs --summary
bun holdout-study.mjs
bun holdout-study.mjs --savant
bun holdout-study.mjs --neighbors
bun test --timeout 20000
bun public-site.mjs public-build
```

**Live access.** The competition guest link opens a separate example with four fictional sales records. Opening the link costs nothing. Starting the sample uses one sponsored attempt, even if the request fails. The browser remembers the attempt locally. If the shared allowance runs out, the [saved PubMed study](https://serendipity.modelina.ai/demo#tour) remains available.

For other live tests, use an invitation in **Try Live** or configure your own key locally. Live requests can incur charges. If a request stalls, check the usage monitor before starting another. For saved reviews, [reopen the review file](GUIDE.md#start-with-two-records) instead of repeating inference.

The hosted build uses a browser worker for analysis and isolated server endpoints for invitation and provider flows. The optional licensed webfonts and production credentials are excluded. See [the guide](GUIDE.md) for live runs, privacy controls and data dependencies. Re-scoring stored responses does not recreate the original API calls.

## Offline replay

[Download the standalone demo](docs/trial-links.html) · [54-second short film](docs/search-replay.mp4)

On GitHub, choose **Download raw file** on the demo page and open the saved HTML in your browser. It includes the 54-second video, all five proposals and a sample review. No server or API key required.

Open [Sample results](docs/trial-links.html#samples) or choose **Sample results** in the demo to inspect six examples. Each one includes a data table, a CSV download and a link to the corresponding demo. The labels distinguish saved runs, local calculations and synthetic examples.

Choose **Visualizations** beside **Result tables** to [browse 50 charts](docs/trial-links.html#visuals). Each chart has its own link, row selector, data table and CSV export. Filter by data type to see 35 charts based on public records, 12 synthetic experiments and 3 illustrations. Expand **Data sources and run details** to download the saved artifacts and check their SHA-256 hashes. Where available, each entry shows input tokens and request start time. The [request times](docs/visual-run-times.json) match saved responses by request digest and elapsed milliseconds, so repeated prompts remain distinct. [Additional usage](docs/visual-usage.json) covers the ferry, release and forecast examples. Several charts share one run. Adding their token counts would double-count requests. Open the [network](docs/trial-links.html#visual-network) to trace a source or [compare search budgets](docs/trial-links.html#visual-frontier) to see how many complete trials fit.

## Can you keep all three trials?

Choose **Keep 01**, **Keep 02** and **Keep 04** in turn. Each search retains a different complete group. Switch to **All 1,201 records** to see the 11 papers that SubQ Savant linked into three groups in one request.

Across [2,073 distinct shortlists of 128 papers](GUIDE.md#try-the-shortlist-challenge), at most one of those three groups survived intact at a time. This measures which papers a reader could see. We chose the three groups after inspecting the response. The comparison covers only the searches we tested.

Choose **Try the 214-paper pair**. After seeing the answers, we found 22 pairs of lists that retained all 11 papers. On one of the six smallest unions, Savant found all three sets of papers and one additional set. It put a paper in the wrong period in two sets. Only two sets passed the original checks.

Open [Comparison Lab](docs/trial-links.html#lab). The full input and two rounds of search found different registrations. Compare the papers side by side, inspect the failed proposals and try the separate 11,822-record collection. The [methods and recorded limitations](GUIDE.md#combine-searches-and-compare-the-actual-proposals) explain how we checked each answer.

Then choose **Correct a mixed group · 05**. Reveal the numbers, separate PMID 39225258 and add PMID 35697255. Save the decision. Your correction sits alongside Savant’s original mistake.

## What did the full collection change?

We hid trial IDs and sent 1,201 PubMed records to SubQ Savant 1.4 through the SubQ API in one request (280,245 input tokens). Savant proposed groups across the collection without a starting paper. In proposal **04**, it linked a primary care paper to two others about costs and patient experience. Both 128-record shortlists left that paper out.

![All 11 papers from three complete groups in the full collection.](docs/shortlist-comparison.png)

Each request allowed five proposals. The full input gave **3 exact groups out of 16 eligible groups** and two proposals that mixed trials. The TF-IDF and hybrid shortlists scored zero. The hybrid input contained no complete group. TF-IDF contained four, but Savant proposed none of those four exactly.

Across [five collections](GUIDE.md#compare-five-collections), the full runs added four exact groups beyond the 16 found by other methods. Three of the four additions came from the 1,201-record collection. Without it the union grew from 11 to 12 of 42. This analysis includes local methods outside Comparison Lab.

We also gave search the answers. Even knowing which 11 papers to keep, we needed at least **730 records** when combining the tops of [four fixed rankings](GUIDE.md#how-small-can-a-combined-shortlist-be). This checks input coverage. A new query can change the ranking.

On a [separate collection of 1,002 records](GUIDE.md#test-another-collection), Savant matched **1 of 8** eligible groups with all records, **0** with 128 TF-IDF results and **0** with two-stage search. We ran each method once.

## Try both outcomes without a key

Open **Search 1,201 records** and select **04**. Switch from **Full** to **TF-IDF** or **Hybrid**. The orange ring marks the paper each shortlist left out. Choose **Try top 611** on TF-IDF, then press the left arrow on the slider. At 610 the paper drops out. The slider checks which papers are present. Only the saved requests show Savant scores. Pick a shared word to search all 1,201 records and choose **Compare with Savant**.

| Proposal | Pick | What to check |
| ---- | ---- | ---- |
| 04 | statistics | Savant linked [the paper ranked 611th by TF-IDF](https://pubmed.ncbi.nlm.nih.gov/38685464/). Both shortlists omitted it. |
| 05 | revascularization | Savant mentioned “rivaroxaban” in its explanation. The masked record for [its third paper](https://pubmed.ncbi.nlm.nih.gov/39225258/) lacks that word. |

In 05, choose **Search these words**. Three words from Savant’s explanation find [the missing paper](https://pubmed.ncbi.nlm.nih.gov/35697255/) and the two starting papers. [Check all five cases](GUIDE.md#check-savants-explanation) to see where this fails. A shared registration cannot establish participant overlap.

**Try your own review.** Open **Zotero example** and save the fictional library. [Open it in the local app](GUIDE.md#review-your-own-library) to revise proposals and export RIS, CSV or a private archive. For the PubMed example, use **Watch 54s → Try sample review → Restore review** to edit the [sample decisions](docs/review-example.json).

[Host the replay as a static site](GUIDE.md#host-the-replay) to let readers try the comparison before downloading the video.

## Compare what each method found

Open **Discovery Gap** in the replay after trying the search. The map shows the 1,201 records in input order. Choose a group to inspect its registration and papers. The count below the map combines four collections with 55 eligible groups. With five proposals per method in each collection, reciprocal TF-IDF plus two-word voting found 9 distinct exact groups. Combining Savant with reciprocal TF-IDF found 11, and combining Savant with two-word voting found 12. The collection of 350 lacked both local comparisons. These are saved runs with different compute costs.

## Revisit a discovery

Open **What changes when a new record arrives?** below the paper search. A museum loses audio coverage in a basement. A train preloads commentary before tunnels. Step through [six saved Savant requests](docs/working-archive.json) on synthetic records to see how a new field report changes the recommendation. Each check starts with the same claim. The omission run keeps that claim and excludes the train record and earlier quotes.

For your own archive, run `bun app.mjs` and choose **Discover without a question**. Add TXT or Markdown files, a folder, RIS, or a Zotero CSL JSON export. Check the local search and inspect the prompt and full source text before approving a paid request. The local comparison ranks pairs by shared terms and counts document pairs cited in the same finding. It has no hidden registration labels. Open a citation to check the matching passage. A quotation match alone does not verify the interpretation.

In **Discovery inbox**, record a decision for each finding. Open **Discovery trajectory** to follow the sources and later assessments. Save the archive to keep your decisions or inspect the filtered HTML report before sharing it. File names and quotes are opt-in. Read the generated text for private details before sharing.

Use **Challenge this discovery** to seek counterevidence, exclude a source, test an alternative or ask what would change the decision. Adding records lets you reassess the first five prior claims against the expanded collection. Each confirmed action uses one request. Save the complete texts and review history as private JSON to continue later. RIS export includes the basic bibliographic fields and abstracts for import into Zotero. Keep private archives out of any public submission.

## Check the numbers locally

Run `bun discovery-check.mjs --summary` from the project root. It scores the [saved answers](docs/second-look.json) against the withheld registrations and prints the paper IDs, ranks and results across all five collections. It runs offline without a key.

Run `bun app.mjs` and open the printed address. [Preview your own files locally](GUIDE.md#start-the-local-app) or [configure a SubQ key](docs/subq.md) for live analysis. Confirm the files and estimated usage before sending.

[Give search the answers](GUIDE.md#give-search-the-answers) · [Compare five collections](GUIDE.md#compare-five-collections) · [3.8M-token example](docs/discovery-atlas.html#runs) · [User guide](GUIDE.md) · [Credits](docs/competition.md#credits)

## License

The [MIT License](LICENSE) applies to the original Serendipity code. Third-party materials, including publications, excerpts, datasets and fonts, retain their respective terms. See [credits and sources](docs/competition.md#credits).
