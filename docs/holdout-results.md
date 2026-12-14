# Five registration groups across 393 heart failure papers

Two 128-paper shortlists retained the same one complete group. The third retained none. Both local grouping methods missed every complete group, even with all 393 papers. **Savant 1.4 found the same one group on the full input and the TF-IDF shortlist.** Keeping all five groups available did not improve exact recovery in this primary comparison.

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

## Savant with five proposal slots

The primary pair was full versus TF-IDF. The other two runs were secondary. All used the same prompt, period checks and 32,768 output limit. We made one request per condition without retries. Times include the request and response. An unused slot has no proposal. Excluded proposals failed validation. A failed request receives no score.

| Input | Exact | Partial | Mixed | Excluded | Empty | Input tokens | Output tokens | Seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full | 1 | 0 | 0 | 1 | 3 | 79,563 | 6,658 | 131.5 |
| TF-IDF | 1 | 1 | 2 | 0 | 1 | 27,168 | 20,714 | 215.8 |
| 64 seeds plus neighbors | 1 | 0 | 0 | 1 | 3 | 27,465 | 22,989 | 213.7 |
| Four shards merged | 0 | 1 | 2 | 1 | 1 | 26,995 | 27,887 | 448.3 |

Across all four calls the provider reported 161,191 input and 78,248 output tokens. At the assumed rates of $0.10 and $0.50 per million respectively, the estimated total is $0.05524. This is a usage estimate, not an invoice.

The first three calls all recovered [NCT03030235](https://clinicaltrials.gov/study/NCT03030235). The full input used more input tokens but fewer output tokens than the primary shortlist. The split selection had already lost every complete group. It used local selection across shards followed by one model request, unlike the multi-call split-and-merge test on 1,201 papers. One run per condition cannot establish a speed or quality advantage.

Run `bun holdout-study.mjs --savant` offline to check the plan and regrade [the recorded slots](holdout-savant.json). Reason text is represented by validity markers. The original and redacted answers produced the same grades before saving. The hashes detect changed files but cannot authenticate a provider response. The paid command in the source is unnecessary for replay.

## Reproduce and inspect

Run `bun holdout-study.mjs` offline to verify the locks and rescore [the saved proposals](holdout-local.json). The output includes registration membership, proposal PMIDs and omissions. The plan indexes records from zero. Proposal IDs start at one within the corresponding arm's ordered list. Run `bun test holdout-study.test.mjs` for negative controls and regression checks.

For source-level verification, run `bun holdout-study.mjs --download` in a clean copy, then `bun holdout-study.mjs --verify`. The first command retrieves two public search pages into the ignored .lab directory. The second rebuilds masked texts, requests and local proposals offline. A changed search order or revised abstract may prevent an exact rebuild. The release omits raw titles, abstracts and request bodies.

## Exploratory short-context comparison

After the primary design was fixed, we also tested a local model limited to 512 tokens per pair. It ranks candidate links. It does not generate a five-group answer. No registration labels or PMIDs enter the ranker.

1. Build eight neighbors per paper with BM25, MiniLM and reciprocal rank fusion (constant 60).
2. Pool the three lists for each paper. Score each ordered pair with BGE reranker base, truncating to 512 tokens. Retain the best eight. Repeat the ranking using the opposite order within each pair, keeping the same candidate pools.
3. Grow groups from reciprocal links. Every new member must link reciprocally to every member already selected. Use the same five-slot rule for every graph. Check membership against all 393 papers.

The two directions together used 8,968 ordered pairs and 4,211,138 input tokens before padding. All five proposals in each row mixed registrations.

| Method | Exact in five | Exact at depth / candidates | Complete groups in first 128 |
| --- | ---: | ---: | ---: |
| BM25 | 0 | 0 / 37 | 0 |
| MiniLM | 0 | 0 / 47 | 0 |
| Hybrid | 0 | 0 / 43 | 0 |
| BGE | 0 | 0 / 24 | 0 |
| BGE reversed | 0 | 0 / 24 | 0 |

The depth column counts exact groups among all candidates produced by the same graph procedure without the five-slot cutoff. These are overlapping candidates. A pairwise relevance model and a generative model have different tasks, tokenizers and costs. Swapping the two inputs tests direction sensitivity only. The two rankings reuse scores. Neither is a fresh replication of the Savant calls.

Run `bun holdout-study.mjs --neighbors` for offline grading of [the neighbor lists](holdout-neighbors.json). To rebuild from verified source pages, use the encoder files checked in `semantic_rank.py` and a local BGE directory matching the saved hashes. Model weights are separate. The saved run used PyTorch 2.15.0 on Apple Silicon with half precision. Hardware and precision can change close rankings.

```sh
bun holdout-study.mjs --masked
uv run --python 3.12 --with numpy --with onnxruntime --with tokenizers python group_rank.py .lab/holdout-masked.json "$MINILM" .lab/neighbors.json
uv run --python 3.12 --with torch==2.15.0 --with transformers==4.57.3 python holdout_rank.py .lab/holdout-masked.json .lab/neighbors.json "$BGE" .lab/reranked.json
cmp .lab/reranked.json docs/holdout-neighbors.json
```
