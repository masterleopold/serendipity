"""Compare standard-library availability with direct imports in a local file."""

import argparse
import ast
import collections
import json
import locale
import sys
import tokenize
import warnings
from importlib.util import find_spec
from pathlib import Path


def present() -> dict:
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", DeprecationWarning)
        has_lnotab = hasattr(present.__code__, "co_lnotab")
    return {
        "formatter": find_spec("formatter") is not None,
        "collections.Mapping": hasattr(collections, "Mapping"),
        "locale.resetlocale": hasattr(locale, "resetlocale"),
        "locale.getdefaultlocale": hasattr(locale, "getdefaultlocale"),
        "co_lnotab": has_lnotab,
    }


def references(source: str) -> dict:
    tree = ast.parse(source)
    uses = {name: set() for name in present()}
    aliases = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for entry in node.names:
                aliases.setdefault(entry.asname or entry.name.split(".")[0], set()).add(
                    entry.name if entry.asname else entry.name.split(".")[0]
                )
                if entry.name in uses:
                    uses[entry.name].add(node.lineno)
        if isinstance(node, ast.ImportFrom) and not node.level:
            for entry in node.names:
                name = f"{node.module}.{entry.name}"
                if name in uses:
                    uses[name].add(node.lineno)
    for node in ast.walk(tree):
        if isinstance(node, ast.Attribute) and node.attr == "co_lnotab":
            uses["co_lnotab"].add(node.lineno)
        if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name):
            for mod in aliases.get(node.value.id, ()):
                name = f"{mod}.{node.attr}"
                if name in uses:
                    uses[name].add(node.lineno)
    return {name: sorted(lines) for name, lines in uses.items()}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?")
    args = parser.parse_args()
    result = {"python": sys.version.split()[0], "present": present()}
    if args.source:
        try:
            with tokenize.open(args.source) as stream:
                result["lines"] = references(stream.read())
        except (OSError, SyntaxError, UnicodeError, ValueError, RecursionError):
            parser.error("Cannot read or parse this Python file.")
    json.dump(result, sys.stdout, indent=2)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
