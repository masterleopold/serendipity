"""Compute whole-collection neighbors without using identifiers or trial numbers."""

import hashlib
import itertools
import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np

from semantic_rank import encode


def ranks(scores: np.ndarray) -> np.ndarray:
    np.fill_diagonal(scores, -np.inf)
    return np.argsort(np.argsort(-scores, kind="stable"), kind="stable") + 1


def rank(data: list[dict], model: Path) -> dict:
    texts = [r["text"] for r in data]
    counts = [Counter(t.split()) for t in texts]
    terms = sorted(set().union(*counts))
    tf = np.array([[c[w] for w in terms] for c in counts], dtype=float)
    df = (tf > 0).sum(0)
    idf = np.log((len(data) + 1) / (df + 0.5))
    length = tf.sum(1, keepdims=True)
    weighted = tf * idf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * length / length.mean()))
    lexical = ranks((tf > 0).astype(float) @ weighted.T)

    chunks = [[t[i : i + 700] for i in range(0, len(t), 700)] for t in texts]
    embeddings = encode(model, list(itertools.chain.from_iterable(chunks)))
    cuts = np.cumsum([0] + list(map(len, chunks)))
    means = np.stack([embeddings[i:j].mean(0) for i, j in itertools.pairwise(cuts)])
    means /= np.maximum(np.linalg.norm(means, axis=1, keepdims=True), 1e-10)
    dense = ranks(means @ means.T)
    fused = ranks(1 / (60 + lexical) + 1 / (60 + dense))
    return {
        name: np.argsort(values, axis=1)[:, :8].tolist()
        for name, values in (("bm25", lexical), ("dense", dense), ("hybrid", fused))
    }


if __name__ == "__main__":
    raw = Path(sys.argv[1]).read_bytes()
    result = rank(json.loads(raw), Path(sys.argv[2]))
    with Path(sys.argv[3]).open("x") as out:
        json.dump({"digest": hashlib.sha256(raw).hexdigest(), **result}, out, separators=(",", ":"))
