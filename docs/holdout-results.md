# Five registration groups across 393 heart failure papers

Two 128-paper shortlists retained the same one complete group. The third retained none. Both local grouping methods missed every complete group, even with all 393 papers. **This run measures retrieval coverage and local grouping. Savant was not run.** It cannot establish an advantage for any model.

## What survived selection

We collected the first 750 results in each period from [Europe PMC](https://europepmc.org/RestfulWebService) on 14 December 2026. The [protocol](holdout-protocol.md) was written before scoring. The [plan](holdout-plan.json) fixed the sample, ranks, arm membership and request hashes before computing outcomes. These are local locks without independent timestamp certification.

| Publication years | Search hits | Inspected | Failed text or ID criteria | Prior PMID or registration | Selected |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2017–2021 | 1,622 | 750 | 40 | 506 | 204 |
| 2022–2025 | 1,923 | 750 | 71 | 490 | 189 |

There were no duplicate PMIDs. The overlap check uses existing public JSON and CSV files in this repository's docs directory. It cannot detect unpublished prior use, other papers describing the same trial without its identifier, or exposure in model training. The search favors reports that mention a registration in their abstract. The topic, ordering and exclusions constrain generalization.

The reference comprises five NCT numbers with at least three papers each across both periods. Twenty-one distinct papers share these numbers within the sample. The grouping task hides the numbers and uses only common words from the title and abstract. A mention alone cannot establish that a paper reports that trial or that participants overlap.

## Complete groups available and proposals scored

Each local method gets five proposals per input. An exact proposal must contain every paper in the sample with that registration, even if some papers are outside the input. A partial proposal contains a proper subset from a single registration. A mixed proposal spans multiple registrations. All 40 proposals were valid and all slots were used.

| Input | Papers | Complete groups available out of 5 | Reciprocal TF-IDF exact / partial / mixed | Greedy triples exact / partial / mixed |
| --- | ---: | ---: | ---: | ---: |
| Full | 393 | 5 | 0 / 0 / 5 | 0 / 1 / 4 |
| TF-IDF | 128 | 1 | 0 / 0 / 5 | 0 / 1 / 4 |
| 64 seeds plus neighbors | 128 | 1 | 0 / 0 / 5 | 0 / 1 / 4 |
| Four shards merged | 128 | 0 | 0 / 0 / 5 | 0 / 0 / 5 |

TF-IDF retained 0, 0, 1, 3 and 5 complete groups at depths 32, 64, 128, 256 and 393 respectively. The planned 512-paper cutoff includes the entire collection. Both shortlists that retained a group kept NCT03030235. Every partial match was the same three of six papers for NCT01877915, in slot two. A method limited to triples can only match the two three-paper groups exactly. The reciprocal component method allows larger groups.

| Registration | Papers | Last required TF-IDF rank |
| --- | ---: | ---: |
| [NCT03030235](https://clinicaltrials.gov/study/NCT03030235) | 3 | 69 |
| [NCT01369407](https://clinicaltrials.gov/study/NCT01369407) | 3 | 221 |
| [NCT01877915](https://clinicaltrials.gov/study/NCT01877915) | 6 | 246 |
| [NCT04064450](https://clinicaltrials.gov/study/NCT04064450) | 5 | 374 |
| [NCT03521934](https://clinicaltrials.gov/study/NCT03521934) | 4 | 384 |

## Reproduce and inspect

Run `bun holdout-study.mjs` offline to verify the locks and rescore [the saved proposals](holdout-local.json). The output includes registration membership, proposal PMIDs and omissions. The plan indexes records from zero. Proposal IDs start at one within the corresponding arm's ordered list. Run `bun test holdout-study.test.mjs` for negative controls and regression checks.

For source-level verification, run `bun holdout-study.mjs --download` in a clean copy, then `bun holdout-study.mjs --verify`. The first command retrieves two public search pages into the ignored .lab directory. The second rebuilds masked texts, requests and local proposals offline. A changed search order or revised abstract may prevent an exact rebuild. The release omits raw titles, abstracts and request bodies.

## Optional model comparison

With verified source pages, a provider spending limit, explicit cost approval and SUBQ_API_KEY set, the following command sends two paid requests. Set the three shell variables to the account's input and output rates in USD per million tokens and the approved total in USD. Choose 4 in place of 2 at the outset to include both secondary arms.

```sh
bun holdout-study.mjs --send 2 "$INPUT_RATE" "$OUTPUT_RATE" "$APPROVED_USD"
```

The estimated inputs in order are 141,827, 48,934, 49,485 and 48,885 tokens. Each request allows 32,768 output tokens. At illustrative rates of $0.10 and $0.50 per million, the pair is estimated at $0.05185 and all four at $0.09445 with maximum output. The command checks the total estimate before sending and remaining budget against recorded usage before each subsequent call. Token estimates can differ from actual billing. The command records attempts locally under .lab and refuses to resubmit an attempted arm.
