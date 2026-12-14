"""Rank possible objections without exposing any reference labels to the encoder."""

import itertools
import json
import sys
from pathlib import Path

import numpy as np

from semantic_rank import encode


def rank(root: Path, group: dict[str, list[str]]) -> list[list[int]]:
    questions, documents = group["questions"], group["documents"]
    texts = questions + documents
    chunks = [
        [text[i : i + 700] for i in range(0, len(text), 700)] or [""] for text in texts
    ]
    vectors = encode(root, [piece for parts in chunks for piece in parts])
    edges = np.cumsum([0] + list(map(len, chunks)))
    means = np.stack([vectors[a:b].mean(0) for a, b in itertools.pairwise(edges)])
    means /= np.maximum(np.linalg.norm(means, axis=1, keepdims=True), 1e-10)
    scores = means[: len(questions)] @ means[len(questions) :].T
    return [
        [
            int(j + 1)
            for j in np.argsort(-row, kind="stable")
            if documents[j] != questions[i]
        ]
        for i, row in enumerate(scores)
    ]


if __name__ == "__main__":
    path = Path(sys.argv[1])
    data = json.loads((path / "inputs.json").read_text())
    with (path / "dense.json").open("x") as out:
        json.dump([rank(path, group) for group in data], out)
