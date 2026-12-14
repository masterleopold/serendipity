# Serendipity

**What would you search for before you knew the topic?**

Serendipity uses SubQ Savant to find connections across an archive before you know what to search for. It checks quotes against your files and lets you test a decision twice, first with the evidence your search returned and then with the citations it missed.

[![Four revisions linked across 729 shuffled Python proposals](docs/tour.png)](docs/serendipity.mp4)

[60s · Discover a Python design change](docs/serendipity.mp4) · [37s · Find a missing objection](docs/evidence.mp4) · [Step through the recorded discovery](docs/before-the-question.html#tour) · [Check the source lines](docs/before-the-question.html#legacy)

**[Catch a silent change in Django](docs/silent-change.html)** · Download the raw HTML and open it offline, or [try it locally](http://127.0.0.1:4387/silent-change). Savant proposed a storage change after reading 334 documents. It got the version wrong. Follow the identifier to a missing line, replay two judgments and check the result against six Python runs. [Methods and limits](docs/competition.md#can-a-wrong-answer-still-give-you-a-lead)

## Try Serendipity

[How far would you have to search?](docs/trial-links.html#trialGroups) Start with all 1,136 papers, reveal the registration for group 05 and move the cutoff from 945 to 946. Switch to local TF-IDF to see how a model-free method groups the same papers. [Inspect every eligible registration](docs/trial-depth.csv). [Switch to the 812-paper sample](docs/trial-links.html#replication) to see why four papers citing one trial scored zero and inspect the revised run.

**[Two papers. One trial?](docs/trial-links.html#trialDepthMap)** Open the downloaded HTML or [compare the recorded searches locally](http://127.0.0.1:4387/?demo=trials#trialDepthMap). For each topic we hid the registration numbers. Savant matched 14 of 15 proposed pairs with all abstracts and 15 of 15 with the top 128. Only two pairs were the same. Switch from 32 to 128 to see when a missing paper becomes a different choice. Select any pair and reveal the numbers. [See how we chose 128 and what the numbers mean](GUIDE.md#what-changed-when-we-widened-the-search).

**[Check your own search](http://127.0.0.1:4387/app#literature)** Run a literature search and open **Shared trial registrations**. When numbers are missing, try **Find related papers with Savant**. Preview a local shortlist, then decide whether to read more. Compare original passages side by side. Each pair keeps its judgment even when another call returns the papers in reverse order. [Check what each additional call found](docs/trial-links.html#trialSequence). [Follow the walkthrough](GUIDE.md#review-your-own-search-results).

**[Two scores of 12. How many matches in common?](http://127.0.0.1:4387/?demo=objections#delta)** Start `bun app.mjs` to compare all 638 replies with 88 search hits. Try 142 hits, then compare identical inputs. Check which differences come from a missing reply and which pairs were available but never chosen in that run. [Reproduce all nine follow-up calls offline](docs/competition.md#did-two-equal-scores-find-the-same-objections).

Run `bun app.mjs` and [judge five objections blind](http://127.0.0.1:4387/?demo=objections). Decide whether you would rely on a claim before and after reading the replies. Reveal the sources, or [change the order of 129 claims](http://127.0.0.1:4387/?demo=objections#claimOrder) to see which parts of the archive Savant explored. Neither replay needs an API key. [Use your own files](GUIDE.md#review-objections-across-two-collections) · [Check the recorded results](docs/competition.md#which-objections-would-you-read-first)

| What you want to test | Start here |
| ---- | ---- |
| Did an API survive two removal dates? | [Predict the upgrade](docs/deadline.html) offline or [try it locally](http://127.0.0.1:4387/deadline). Inspect two misleading matches, check seven interpreters and [test a file locally](docs/competition.md#did-python-keep-its-deadline). |
| Can a real citation lead to the wrong conclusion? | [Check a rejected Savant result](docs/deadline.html#rerun) or [try the retest locally](http://127.0.0.1:4387/deadline#rerun). Keep the next paragraph to recover the missing list. |
| Can I find the same connection? | [Download the Python challenge](docs/before-the-question.html) and open the raw HTML locally. Search before revealing Savant’s answer. |
| What changed between two matching releases? | [Download the Kubernetes replay](docs/between-releases.html) and open it offline. Reveal the middle release, then [compare how Savant found five records](docs/competition.md#what-changed-between-releases). |
| Does a missing objection matter? | [Try a public debate](docs/before-the-question.html#counter). Inspect both a missed rebuttal and a case where search won. |
| Would a missing paragraph change my answer? | Open [the offline challenge](docs/before-the-question.html#judgment) and choose **Try two decisions**. Judge four questions before and after seeing more evidence. |
| How much rests on a single sentence? | [Remove the PyPI restriction](docs/before-the-question.html#clause), then remove an unrelated definition. Compare three decisions across six recorded checks. |
| Can Savant find a pair again from either side? | [Pick the reply](http://127.0.0.1:4387/?demo=objections#mirror) before seeing what the model chose. [Check the replays](docs/competition.md#can-savant-find-both-sides-again). |
| What changes when a city accredits a partner? | [Trace two decisions](http://127.0.0.1:4387/?demo=impact), remove the shared event and [check the search control](docs/competition.md#one-change-two-decisions). |
| Which papers did the search miss? | [Compare eight abstracts with the full set](http://127.0.0.1:4387/?demo=papers). Change the query, check which numbers survived and [inspect the controls](GUIDE.md#compare-literature-inputs). |
| Can I record my own decision? | Run `bun app.mjs`, open the [business example](http://127.0.0.1:4387/?demo=business) and choose **Try a purchasing decision · offline**. |
| Did the discovery change my answer? | [Decide who pays](http://127.0.0.1:4387/?demo=fees) with the local server. Answer before revealing the missing ruling, then pick the line that changed your mind. |
| Which decisions changed while I was away? | [Try your own files](GUIDE.md#find-decisions-that-changed). Look for a change, remove the line that matters and compare decisions. |
| Can I use my own notes? | [Start a live analysis](#use-your-own-collection) with a SubQ key and choose which files to share. |

Only live analysis needs an API key. The Python, Kubernetes, debate and [Saturday fee examples](docs/competition.md#who-still-pays-the-saturday-fee) replay saved Savant runs. The four questions use historical documents and an editorial answer key. The purchasing exercise uses a scripted example.

## Where does the full archive help?

**[Try the 729-proposal challenge](docs/before-the-question.html)** · On GitHub choose **Download raw file**. With the server running, [open it locally](http://127.0.0.1:4387/challenge).

1. Search the Python archive in your own words. Each column shows a pair of proposals linked by a formal replacement.
2. Reveal what Savant found in a single 2,880,593-token request. Inspect the source ID that needed correction.
3. Try the topic as a search term. Compare your results with the two recorded searches, including the one that reached the same answer.

[![Search the Python proposal archive before seeing the model answer](docs/before-the-question.png)](docs/before-the-question.html)

<details>
<summary>Explore the other comparisons, including cases where search won</summary>

**Which links did search miss?** In a [separate test with five guesses per call](docs/competition.md#five-pairs-in-three-orders), the opening-based shortlist scored 9 of 15 against the replacement headers. The full archive scored 3 of 15. Across three shuffles, nine shorter calls found five distinct pairs. Three full calls added two others. [Six later calls with semantic shortlists](docs/competition.md#can-semantic-search-recover-both-discoveries) found both of those across two methods. These runs used unequal token budgets. [Follow one of the extra pairs](docs/competition.md#should-the-build-pass) to a release decision and see how easily a search finds it once you know its title.

**[Decide before seeing the report](http://127.0.0.1:4387/?demo=business#first)** · With the local server running, choose **Run analysis** on the offline example. Decide from search hits, reveal the missing passage and record your second choice. You can mark which decision later evidence supported.

**Try it with your notes.** Run `bun app.mjs` and open the printed address. Before analysis, enter up to three guesses under **What would you search for?** Only your browser uses those guesses. In [Beyond Search](GUIDE.md#beyond-search), choose **Decide using my original searches** when those searches returned support but missed every cited objection. Record your decision, reveal the missing quotes and decide again. Export your choices without the text of your notes.

**[Which objection answers the claim?](docs/before-the-question.html#counter)** Try one of 16 public debate questions before seeing the scores. Savant matched 12 paired replies in one reading of 2,322 candidates. It matched five with pooled search results and 10 with a wider search after removing duplicate claims. Inspect the reply ranked 776th and the claim where search won. [Recorded calls and limitations](docs/competition.md#can-the-search-find-the-objection) · [Local challenge](http://127.0.0.1:4387/challenge#counter)

**[When is search enough?](docs/before-the-question.html#trail)** In 12 two-source questions, a wider search and all 2,556 articles yielded the same seven exact answers with the right articles. Try question 10, then check how a single extra letter in citation IDs affected a fourth method. [Reproduce the comparison](docs/competition.md#when-is-search-enough).

**[What if Savant could search again?](docs/before-the-question.html#rematch)** In a second test on 16 different claims, revised search matched 10 replies, original search nine and the full archive eight. The full archive returned 12 answers. On those 12 claims, revised search and full input each matched eight, with different misses. Try claims 4 and 13 to see why the difference matters. [Reproduce the scores](docs/competition.md#what-if-savant-could-search-again).

**[Can semantic search find what keywords missed?](docs/before-the-question.html#fusion)** MiniLM retained all four of the earlier keyword misses that full input recovered. On 16 new claims, Savant matched nine replies with either full input or a semantic shortlist. Compare claims 5 and 10 to see where each succeeded, then change the search cutoff. [See the 12 calls and the incomplete group](docs/competition.md#does-meaning-recover-the-missing-replies).

**[What falls outside search?](docs/before-the-question.html#resolve)** Move the search cutoff across three samples. At 32 results per claim, 11 paired replies fell outside the lists. Full input found four of them. In the latest sample, search alone and a review of disagreements each matched 11 of 16 replies. Search took four calls and the combined workflow took nine. [Inspect the method and misses](docs/competition.md#when-should-savant-take-a-second-look).

**[Should the build pass?](docs/before-the-question.html#decision)** Savant connected records 99 and 680 in one reading of 729 proposals. We chose a patched Python package to test the consequences of that link. Can the team use the same version label internally and on PyPI? Replay four separate Savant checks and omit nine lines to see which answer loses support. Open the downloaded challenge and choose **Test a release decision**, or [jump there locally](http://127.0.0.1:4387/challenge#decision). [Inspect the results and limits](docs/competition.md#should-the-build-pass).

**[One fix, two deadlines](docs/before-the-question.html#twice)** · Check one Python file locally for six historical Django migrations. Try fixing the first break and switching releases. Two cases came from Savant suggestions outside our answer key. Here, the smaller inputs found all six and the full input missed them. [Check the evidence](docs/competition.md#one-fix-two-deadlines).

**[Can a real quotation give you the wrong deadline?](docs/before-the-question.html#upgrade)** Follow a Django method through 26 releases. Savant connected three passages, but the warning and removal concerned different changes. Choose **Check a Django upgrade** in the downloaded challenge or [open the local replay](http://127.0.0.1:4387/challenge#upgrade). Compare the two corrected paths and [inspect the follow-up](docs/competition.md#what-breaks-after-an-upgrade).

**[Try a four-proposal chain](docs/before-the-question.html#chain).** Should a missing email block a package? Savant selected four revisions in one 2,880,599-token request. A second call quoted them. A 96-file selection also found the sequence, but kept both endpoints of only 10 of the archive’s 41 formal replacements. [Move the cutoff](docs/before-the-question.html#coverage) to see what disappeared.

[Compare five predictions per call](docs/before-the-question.html#breadth). Pick a shuffle and check which formal links Savant identified from the full archive, similar proposals and targeted excerpts. [See all scores](docs/competition.md#five-pairs-in-three-orders).

**[One sentence, three checks](docs/before-the-question.html#clause)** · After discovery we used just the two relevant proposals. Removing a single restriction changed the upload decision in both rounds. Removing an unrelated definition changed none. [See all seven calls, including the failed pilot](docs/competition.md#what-changes-without-one-sentence).

**Which conclusions share a source?** Open the [saved ferry report in Japanese](docs/four-modes-ja.html#network) and trace #4 to #3. [Trace one passage across four findings](docs/four-modes-ja.html#impact), then remove the file to reveal a second route. [Walk through the controls](GUIDE.md#discovery-network).

</details>

## A connection across 17,550 records

Want to try another case? Download [Discovery Atlas](docs/discovery-atlas.html) and choose **Search before reveal** for the theatre case.

**What could an underground museum learn from a mountain train?**

The museum's audio guide cuts out underground. Its devices can store only 12 minutes of audio. A mountain railway loads the next segment at each stop. Could the museum do the same between galleries?

Nobody asked SubQ Savant to look for museums or trains. In one request it connected those passages at positions 4,876, 10,726 and 16,576 in a synthetic archive. Serendipity lets you inspect the sources and decide whether the analogy holds.

[Watch the 84-second tour](docs/discovery-tour.mp4) · [Download Discovery Atlas](docs/discovery-atlas.html) · [Read the evidence and limits](docs/competition.md#what-the-demo-establishes)

[![Discovery Atlas showing the three original record positions](docs/atlas-demo.png)](docs/discovery-tour.mp4)

## Does it matter if you already know the question?

Choose **Follow the search** in the Atlas. In a single reading of 729 Python proposals, Savant spotted a change in how scripts declare dependencies. A local citation check corrected one source ID. We then gave Savant two opportunities to search the same collection before answering.

| [No topic given](docs/search-open.png) | [One sentence about the topic](docs/search-hinted.png) |
| ---- | ---- |
| The search went after binary formatting. Both script proposals fell out after the first call. | The search kept both script proposals. Savant identified the same pair in 112,092 input tokens across three calls. |

The hint came from the full answer. In practice, would you have thought to ask about script dependencies? [Trace any proposal through both searches](http://127.0.0.1:4387/atlas#deep) or [inspect the pilot failure, comparison and limits](docs/competition.md#how-much-does-knowing-the-topic-help).

## Try it in 90 seconds

Download the HTML file and open it locally. On GitHub use **Download raw file**. The Atlas replays saved answers without an API key.

1. **Remove the storage constraint.** See which part of the museum proposal loses its justification. Open **Try your own search** and run BM25. Add “offline playback” and search again. The missing railway clue moves into the top three.
2. **Choose Compare search.** Move the clues by changing the seed. In **Harder case**, swap the six retained records to see how independent selection can lose a connection.
3. **Choose Judge real evidence.** Read four quotations from two software projects, make a decision, then inspect the independent review. Open the actual fix to see what changed the decision.
4. **Try the PowerToys case.** Which release can you remove without losing support? [Jump to the recorded comparison](http://127.0.0.1:4387/atlas#joint-check) with the server running, or expand **Public case** in the offline Atlas. [Test your own evidence](GUIDE.md#test-a-finding-by-removing-evidence).

### Can you catch a wrong citation in 2.88 million tokens?

[Inspect the source check](http://127.0.0.1:4387/atlas#bodies) on the local server or open **Public archive** in the offline Atlas. Savant found a change in Python script metadata but attached one phrase to the wrong proposal. Trace the correction to the original line, then switch to **BM25 + neighbors** to see a different pair that needed no correction. [Compare all four inputs](docs/competition.md#two-real-quotes-one-wrong-source).

### Can Savant find the same clues if it searches first?

[Replay the searches](http://127.0.0.1:4387/atlas#adaptive) or open **Public test** in the offline Atlas. Follow one pair as Savant reads 32 proposals, writes search queries, expands to 61 proposals and selects from 90. Change the order to see a different search path. [Read the comparison and its limits](docs/competition.md#when-savant-chooses-the-next-search).

### Which shelved ideas came back?

Choose **Revisit 2020** in the Atlas or [open Time Machine locally](http://127.0.0.1:4387/atlas#time). Pick one of 163 shelved Python proposals. See what Savant chose with 1.58 million tokens and with two smaller inputs. Reveal later records to see [why the formal score missed a real successor](docs/competition.md#which-shelved-ideas-came-back). You can also [reopen your own snapshot](GUIDE.md#reopen-a-saved-collection).

## How Serendipity uses Savant

The [discovery task](linkage-study.mjs) asks for up to three testable ideas, each linking a problem, an applicability condition and a clue from another field. The [API client](subq.mjs) sends the collection to `subq-savant-1.4`. The model supplies both the proposed connection and the source locations. Local code checks each quoted line against its record.

| Recorded test | Result |
| ---- | ---- |
| 17,550 synthetic records, 3,815,474 input tokens | One Savant call recovered all three reference groups and nine exact quotations in 396.5 seconds. |
| Same 17,550 records, four sequential Savant calls | Three selections plus a merge recovered the same groups and quotations in 110.8 seconds. The largest request had 1,275,606 input tokens. |
| 5,400 synthetic records, same task | One call and a partitioned workflow that restored full records both recovered all three groups. Merging excerpts recovered none. |
| 5,400 synthetic records, three orders | Savant recovered 3/3 groups with 9 exact quotes in each order using either all records or 12 selected locally (3,123–3,127 input tokens). Repetitive templates made unusual passages easy to isolate. |
| PowerToys, 100 public releases | Selecting 12 of the first 80 preserved one of three cited releases. Savant found a different pattern with those 12. Check all three inputs, including the later 20, with `bun discovery-study.mjs --rank-releases --public` (GitHub access only). |

Splitting was faster in this single comparison. Both workflows needed long context. No other model was measured at this size. The archive contains planted clues and repetitive text. The search controls measure retained evidence. They do not establish that another system could never discover the connection. The public release study tests whether exact citations justify action.

[Try the Python search experiment](http://127.0.0.1:4387/atlas#lineage) on the local server, or expand **729 real Python proposals** in the offline Atlas. Follow a second search to move a predecessor from rank 452 to rank 22. See which other links disappear at the same cutoff. Below the slider, inspect the proposals Savant paired without being given a starting point.

For a public task with known answers, [compare three input sizes on Python proposals](docs/competition.md#which-earlier-proposal-did-this-one-replace). Run `bun lineage-study.mjs` to see every prediction and the BM25 rank of the correct predecessor.

## Reproduce the results

With [Bun](https://bun.sh/) installed, run these commands from the project root. They work offline and make no model requests.

```sh
bun linkage-study.mjs
bun linkage-study.mjs --matched
bun open-lineage.mjs
bun adaptive-study.mjs
bun body-study.mjs
bun time-study.mjs
bun deep-search.mjs
bun chain-study.mjs --split
bun bridge-study.mjs
bun breadth-study.mjs
bun fusion-study.mjs
bun switch-study.mjs
bun lifecycle-study.mjs
bun test
bun atlas-demo.mjs
```

After rescoring the saved answers, the first command prints `16 verified`. It checks the largest run against [recorded usage and fingerprints](docs/linkage-runs.json), including the hash of the instruction, serialized records and stage. These checks detect inconsistent artifacts. They do not authenticate a provider response. The final command rebuilds the standalone Atlas.

For an optional network check, run `bun blind-discovery.mjs --verify-public` to retrieve the 40 original releases, fix and lockfiles from GitHub. It needs no model key.

## Explore the saved searches

[Watch the 54-second demo](docs/search-replay.mp4) · [Check the counts](GUIDE.md#review-five-proposals)

**Would you count three papers as three trials?** Savant read 1,201 records with trial IDs removed in a single request. It proposed five groups. Three matched a complete registration in this collection. Two mixed registrations.

Download and unzip the project, then open [docs/trial-links.html](docs/trial-links.html) in your browser. The replay works offline. Paper and trial links open their original sites.

1. Start in **04**. Choose **statistics** and **Compare with Savant**. Switch between **Your search**, **Savant** and **Same trial ID**. Each dot keeps its position in the original input. The two rings mark your starting papers. The third paper Savant linked ranked 611th by TF-IDF. Try **cluster + decision + most** to find it with words, too. Expand **Rank by shared words** to see where it lands when you supply the starting pair. It moves to 13th. In **05**, the paper Savant missed comes first.
2. [Compare the three saved runs](docs/trial-links.html#compareRuns). Both 128-record shortlists dropped the paper ranked 611th in **04**. In **05**, TF-IDF kept all three papers from one trial, yet Savant mixed two trials on the full input. Expand the 15 answer slots to see what each run actually returned.
3. Open **Would more than five guesses help?** Set the limit to **34**. BM25 now matches Savant’s **01**. Even with all proposals, the three local methods in this check miss **02** and **04**. This extra check leaves the five-guess scores unchanged.
4. [Review all five proposals](docs/trial-links.html#reviewLeads) against the withheld registration numbers. Follow each paper to PubMed to inspect the source. After a search, **Download 3 matching PMIDs** in **05** saves the IDs sharing the starting pair’s registration, including the paper Savant missed. The file excludes its incorrect suggestion.

**How much can search trim?** Open **Best case for four ranked lists** in the [run comparison](docs/trial-links.html#compareRuns). Even with the answers in hand, keeping all 11 records from the three exact matches takes at least **730 of 1,201 records** when we combine the tops of these four lists. A new query or a starting paper can change the ranking. [Reproduce the minimum](GUIDE.md#how-small-can-a-combined-shortlist-be).

To reproduce the proposal-limit check in step 3, run `bun discovery-check.mjs --proposals`. It lists the exact matches, proposal positions and paper IDs for BM25, MiniLM and their combination across five collections. Only the proposal limit changes. The saved neighbor lists and the rule for grouping papers stay fixed.

| Question | Try this |
| ---- | ---- |
| Would a wider search have found the missing paper? | [Change the cutoff](docs/trial-links.html#searchDepth) on 1,201 public records. Select NCT03851653 and raise TF-IDF from 128 to 130. |
| How should I spend a limit of 291 records? | [Compare equal limits](docs/trial-links.html#equalRecords). TF-IDF alone retains 7 complete groups. Combining four lists retains 4. Inspect which records made the difference. |
| What can fit in one request? | [Compare workflows](docs/discovery-atlas.html#runs) on 17,550 synthetic records. Savant read 3,815,474 input tokens in one call. The four-call workflow also recovered all three groups and finished faster in this run. |
| What changes when the evidence changes? | [Start the local app](README.md#try-it-locally) and [review a decision](GUIDE.md#review-a-question-without-a-search-term) in the Second Chances sample. Remove a supporting source group, inspect objections and save the condition for reopening the case. |

## Three papers. How many trials?

[Download the interactive comparison](docs/trial-links.html#oneTrial) · [Watch the 56-second film](docs/second-look.mp4) · [Check the scores](GUIDE.md#compare-every-eligible-group)

Open the downloaded HTML in a browser. No API key is needed. Switch from **All 1,136 papers** to **Top 128** and **64 + 64 neighbors**. The three circles turn into crosses. These papers ranked 233, 266 and 946, and neither shortlist included any of them. Follow the links to check all three against the same registration.

[Compare ten methods](docs/trial-links.html#fiveChoices). Turn off **Savant · all**. Six complete groups become five. The lost group is NCT03589703. Restore it and remove **Savant · 64 + 64 neighbors**. Two other groups disappear. The local split and merge contributes a fourth distinctive example. All ten methods together missed 16 of 22 eligible groups.

**Does the pattern repeat?** Switch collections. On 812 papers BM25 found two groups and Savant found none. On a fresh collection of 350, none of the six completed methods recovered a full group. The stopping rule left two shortlist calls unrun. [Inspect the scores](docs/discovery-check.csv) · [Reproduce the comparison](GUIDE.md#what-changes-without-the-full-input)

[Try a two-word search](docs/trial-links.html#wordCheck). We picked the words after reading Savant’s answer. On the same masked input, **acupressure** matches 12 papers. Adding **point** leaves exactly the three Savant grouped. This is a way to check the lead once you have it. Neither original shortlist included any of the three papers.

Choose **Compare all 22 groups** and start with **All papers only**.

[![Three papers highlighted among 1,136 ranked records](docs/all-papers.png)](docs/trial-links.html#oneTrial)

Choose **64 + neighbors only**. For one of those groups the full input contained every paper, yet Savant did not propose the exact group. Those are two different ways to miss a connection.

Across 22 eligible groups, Savant recovered one with all papers alone, one with both inputs and two with the expanded shortlist alone. Both missed 18. [Repeat on 812 different papers](docs/trial-links.html#repeatContribution) to see a negative result. [Inspect the 990-paper study](docs/trial-links.html#blindGroups). The full response hit its output limit. [Reproduce the stopping decision](GUIDE.md#blind-grouping-on-990-papers).

**Trace an individual registration.** On a fourth sample of 1,201 records, Savant on the full input recovered 3 of 16 eligible groups. The seven local methods together recovered five. Across all completed methods, 8 groups matched exactly. Within five proposals per method, only full Savant recovered NCT01927367, NCT03117881 and NCT03851653. [Open the 1,201-record comparison](docs/trial-links.html#secondLook) and select **Where did each group drop out?** to inspect missing papers, mixed registrations and proposals. [Check the fourth sample](GUIDE.md#check-a-fourth-collection)

**Would a wider search help?** [Change the cutoff](docs/trial-links.html#searchDepth). Pooling the top 128 from four lists gives 291 distinct records. None of those three groups is complete. One needs just two more TF-IDF results. Another first fits in the combined input at 717 per list, or 1,076 distinct records. [Check input coverage](GUIDE.md#how-deep-must-search-go) before comparing the saved answers.

[Hold the input limit constant](GUIDE.md#compare-the-same-number-of-records). With 291 records, TF-IDF can include one of the three groups Savant identified. At 911 it includes all three. The slider checks which evidence is accessible. Only the original runs have model answers.

[Watch the 56-second walkthrough](docs/trial-groups.mp4) · [Check the papers](docs/trial-links.html#trialGroups) · [Reproduce all 20 slots](GUIDE.md#reconstruct-a-group-of-papers)

Open the downloaded HTML and choose **Find complete groups → All 1,136 → 05**. A protocol, a results paper and a sleep analysis look like separate pieces of evidence. Reveal their registration numbers before deciding whether to count them separately.

With numbers and rare words hidden, Savant linked all three in one 280,107-token input. Neither 128-paper selection contained any of the three. Choose **Check the search cutoff** and move from 945 to 946. That last paper connects the sleep analysis to the other two reports. [Inspect all 22 registrations](docs/trial-depth.csv). Try slot **02** to see a mistaken grouping. Adding neighbors gave the most exact groups in this sample, three of five. All papers gave two and plain top 128 gave one. A local TF-IDF check on the full collection gave one. The three model inputs each ran once. A common registration alone cannot tell you whether participants overlap.

**When is a short list enough?** [Try nine masked questions](docs/trial-links.html#thirdReview). Q5 needs a second paper that appears at rank 29. See how Q9 supplies it. In this separate task, Savant matched one registration with 1,099 references and three with each pooled shortlist. [Check all five methods](GUIDE.md#test-what-survives-a-shorter-search).

**Would better search recover the missing evidence?** [Try a new sample](docs/trial-links.html#registryCross). Selecting pairs by trial kept enough evidence for all ten answerable questions in 92 papers. The 115 nearest papers covered six. Savant matched two with the nearest papers and proposed one wrong number. The three-way model comparison remains incomplete. [View the comparison](docs/registry-search.png) · [Check errors, withheld answers and five controls](GUIDE.md#compare-search-strategies-on-new-papers).

**Can you trust the first two papers that agree?** [Try Q11](docs/trial-links.html#registryAudit). Ranks 2 and 3 share the wrong number. Savant picked ranks 1 and 17 in both full runs. Only one matching paper survived the 111-paper shortlist. Increase the cutoff from 16 to 17, then try Q15, where the result changed. Across 10 answerable questions, the two full runs matched 4 each and the two shortlist runs matched 2 and 3. [View the screen](docs/registry-demo.png) · [Check all 15 cases, including five controls](GUIDE.md#repeat-the-registration-check).

**What if the number were missing?** [Hide one registration](docs/trial-links.html#missingNumber), then choose **Check the withheld number**. Try [a second collection](docs/trial-links.html#anotherNumber) and [a case where both methods agree and both are wrong](docs/trial-links.html#checkAgreement). The app keeps suggestions separate from the source records. [Inspect every check](GUIDE.md#trace-a-missing-registration).

**Could local search find the same three?** Yes. Reveal the numbers and choose **Search without a starting paper**. With three neighbors per paper, this triple ranked 496th of 2,014. Savant included it in five suggestions. [Check every group and the second sample](GUIDE.md#search-without-a-starting-paper).

**What changes if you already know one paper?** Reveal the numbers and choose **Start with one known paper**. Starting with PMID 40152243 brings both other papers into the first three neighbors. Starting with PMID 31959226 takes 64. Savant proposed all three without a starting paper. [Recalculate all 141 searches offline](GUIDE.md#search-from-one-known-paper) with `bun seed-study.mjs --verify`.

**[What happened on 812 different papers?](docs/trial-links.html#replication)** The original prompt scored 0/5. Its only proposal used four papers from the same period. We separated the periods in the answer format and reran the same sample. The revised full run scored 0/5. We stopped before either shortlist. The local method scored 0/5. Neither run recovered an entire group beyond both shortlists. [Check the methods and limits](GUIDE.md#repeat-on-a-disjoint-sample).

**Would you add a fourth paper?** Compare [original slot 05](docs/trial-links.html#trialGroups) with [new slot 03](docs/trial-links.html#replication). A local search uses Savant’s group to suggest one more title. Decide before revealing the numbers. [Check all 23 proposals](GUIDE.md#check-one-more-paper).

[Try the live tools](GUIDE.md#review-a-question-without-a-search-term) to trace a question through sources, remove a source group and save the condition that would change your mind.

## What did the top 128 miss?

[Watch the 56-second walkthrough](docs/trial-update.mp4) · [Try the blind comparison](docs/trial-links.html#trialYears) · [Reproduce the results](GUIDE.md#check-a-literature-update)

Savant read 1,136 public abstracts with NCT numbers hidden. It linked papers ranked 77 and 192 by our text search. Open the downloaded HTML, choose **Compare across years**, and reveal pair **02**. Move the cutoff from 128 to 192 to see when both papers become available.

The shorter Savant run matched five of five slots. The full run matched four, including one pair outside the shortlist. Direct TF-IDF matched four. Both featured abstracts mention HeartSleep. Another paper on that same trial was already at rank 76. Two shortlist explanations used visible IDs from other registries. Use the replay to inspect all three approaches without an API key.

## Two papers. One trial?

[Watch the 51-second demo](docs/trial-review.mp4) · [Open the interactive replay](docs/trial-links.html#match) · [Inspect all 289 pairs](docs/trial-audit.csv)

Download the raw HTML and open it locally. No key is needed. Reveal the hidden trial numbers, then try **Top 32** and **Top 128**. A cross beside a pair means at least one paper was missing. A hollow circle means both papers were available but Savant chose differently.

Across three public literature searches, Savant matched 14 of 15 proposed pairs with all abstracts. Neither top-eight search retained both papers of any of those 14 pairs. At 128, TF-IDF retained all 14. Savant matched 15 of 15 there, with just two pairs in common with the full runs. [Check the false match](docs/trial-links.html#miss) and [see how we chose 128](GUIDE.md#what-changed-when-we-widened-the-search).

[Try four groups of 32](docs/trial-links.html#trialBlocks) with the same 128 abstracts per topic. Four of the 15 single-request matches crossed group boundaries. Start with the papers ranked 41 and 98. The two papers landed in different groups and their exact pairing ranked 75th by text similarity. [Compare the trade-offs](GUIDE.md#one-request-or-four) before choosing a review strategy.

## Use your own collection

Run `bun app.mjs` and open the address printed in the terminal. Start with the scripted demo or select Business, Patent or Drug Discovery. For live analysis, configure `SUBQ_API_KEY` before starting the server. Review the selected files, relative paths and estimated charges before sending. Large collections can use multiple calls. Do not send confidential material without authorization.

[User guide](GUIDE.md) · [API setup and recovery](docs/subq.md) · [Methods and credits](docs/competition.md#credits) · [Python archive attribution](GUIDE.md#second-chances)
