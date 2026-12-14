"""Rerank pooled neighbors without reading the registration key."""

import hashlib
import json
import sys
import tempfile
from pathlib import Path

import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer


def digest(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


@torch.inference_mode()
def rerank(masked, neighbors, weights):
    graph = json.loads(neighbors.read_bytes())
    if digest(masked) != graph["digest"]:
        raise ValueError("Different masked input")
    texts = [r["text"] for r in json.loads(masked.read_bytes())]
    hashes = {file: digest(weights / file) for file in ("model.safetensors", "tokenizer.json", "config.json")}
    tokenizer = AutoTokenizer.from_pretrained(weights, local_files_only=True)
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    model = AutoModelForSequenceClassification.from_pretrained(
        weights, local_files_only=True, use_safetensors=True
    ).eval().to(device)
    if device == "mps":
        model.half()
    pool = [set().union(*rows) for rows in zip(graph["hybrid"], graph["bm25"], graph["dense"], strict=True)]
    pairs = sorted({pair for i, row in enumerate(pool) for j in row for pair in ((i, j), (j, i))})
    scores = {}
    tokens = 0
    for start in range(0, len(pairs), 16):
        batch = pairs[start:start + 16]
        inputs = tokenizer([(texts[i], texts[j]) for i, j in batch], padding=True,
                           truncation=True, max_length=512, return_tensors="pt")
        tokens += inputs.attention_mask.sum().item()
        logits = model(**inputs.to(device)).logits.flatten().tolist()
        scores.update(zip(batch, logits, strict=True))
        if start % 512 == 0:
            print(start, len(pairs), flush=True)
    output = dict(graph, hashes=hashes, pairs=len(scores), tokens=tokens)
    for reverse, name in enumerate(("forward", "reverse")):
        output[name] = [sorted(row, key=lambda j: (-scores[j, i] if reverse else -scores[i, j], j))[:8]
                        for i, row in enumerate(pool)]
    return output


if __name__ == "__main__":
    result = rerank(*map(Path, sys.argv[1:4]))
    dest = Path(sys.argv[4])
    with tempfile.NamedTemporaryFile(mode="w", dir=dest.parent) as out:
        json.dump(result, out, separators=(",", ":"))
        out.flush()
        dest.hardlink_to(out.name)
