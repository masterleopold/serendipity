"""Rebuild both semantic rankings without consulting the withheld headers."""

import hashlib
import itertools
import json
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer


def encode(path: Path, titles: list[str]) -> np.ndarray:
    for name, digest in (
        (
            "model.onnx",
            "6fd5d72fe4589f189f8ebc006442dbb529bb7ce38f8082112682524616046452",
        ),
        (
            "tokenizer.json",
            "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037",
        ),
    ):
        if hashlib.sha256((path / name).read_bytes()).hexdigest() != digest:
            raise ValueError(f"Changed input {name}")
    tokenizer = Tokenizer.from_file(str(path / "tokenizer.json"))
    tokenizer.enable_padding()
    tokenizer.enable_truncation(max_length=256)
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 4
    session = ort.InferenceSession(
        str(path / "model.onnx"), opts, providers=["CPUExecutionProvider"]
    )
    embeddings = []
    for i in range(0, len(titles), 32):
        batch = tokenizer.encode_batch(titles[i : i + 32])
        ids = np.array([s.ids for s in batch], dtype=np.int64)
        mask = np.array([s.attention_mask for s in batch], dtype=np.int64)
        hidden = session.run(
            None,
            {
                "input_ids": ids,
                "attention_mask": mask,
                "token_type_ids": np.zeros_like(ids),
            },
        )[0]
        pooled = (hidden * mask[:, :, None]).sum(axis=1)
        embeddings.append(pooled / np.linalg.norm(pooled, axis=1, keepdims=True))
    return np.vstack(embeddings)


def main(root: Path) -> None:
    data = json.loads((root / "inputs.json").read_text())
    ids, texts = zip(*data["input"], strict=True)
    lexical = data["order"]
    if len(ids) != 729 or len(set(ids)) != 729 or set(lexical) != set(ids):
        raise ValueError("Expected the pinned 729 documents")

    chunks = [
        [text[i : i + 700] for i in range(0, len(text), 700)] or [""] for text in texts
    ]
    vectors = encode(root, [piece for parts in chunks for piece in parts])
    cuts = np.cumsum([0] + list(map(len, chunks)))
    means = np.stack([vectors[a:b].mean(0) for a, b in itertools.pairwise(cuts)])
    means = means / np.maximum(np.linalg.norm(means, axis=1, keepdims=True), 1e-10)
    a, b = np.tril_indices(len(ids), -1)
    order = np.argsort(-(means @ means.T)[a, b], kind="stable")
    semantic = list(dict.fromkeys(ids[i] for j in order for i in (a[j], b[j])))
    fused = sorted(
        ids, key=lambda i: -(1 / (61 + lexical.index(i)) + 1 / (61 + semantic.index(i)))
    )
    with (root / "ranks.json").open("x") as out:
        json.dump({"mean": semantic, "hybridMean": fused}, out)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
