# Serendipity

**Would you count three papers as three trials?** Serendipity helps reviewers spot papers that may describe the same trial, check a proposed link against the original registrations and save their decision.

[Open the interactive demo](docs/trial-links.html) · [Watch the video separately](docs/search-replay.mp4)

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

Each request allowed five proposals. The full input gave **3 exact groups out of 16 eligible groups** and two proposals that mixed trials. Both shortlists scored zero. The hybrid input contained no complete group. TF-IDF contained four, but Savant proposed none of those four exactly.

Across [five collections](GUIDE.md#compare-five-collections), the full runs added four exact groups beyond the 16 found by other methods. All four came from two collections.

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
