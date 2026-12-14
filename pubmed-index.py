"""Extract publication identifiers locally, separating text from PubMed indexing."""

import json
import re
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path


def topics(cross: bool, third: bool = False) -> tuple[str, ...]:
    if third:
        return ("kidney", "psoriasis", "hearing", "obesity")
    return (
        ("diabetes", "asthma", "knee", "eye")
        if cross
        else ("heart", "headache", "rehab")
    )


def extract(folder: Path, cross: bool = False, third: bool = False) -> list[dict]:
    found = {}
    for topic in topics(cross, third):
        with (folder / f"{topic}-query.json").open() as file:
            query = json.load(file)["esearchresult"]
        ids = query["idlist"]
        if len(ids) != min(500, int(query["count"])) or len(set(ids)) != len(ids):
            raise ValueError("Incomplete query")
        for start in range(0, len(ids), 100):
            block = ET.parse(folder / f"{topic}{start}.xml")
            batch = {}
            for item in block.findall("PubmedArticle/MedlineCitation"):
                pmid = item.findtext("PMID")
                article = item.find("Article")
                title = article.find("ArticleTitle")
                pub = article.find("Journal/JournalIssue/PubDate")
                year = pub.findtext("Year") or pub.findtext("MedlineDate", "")[:4]
                abstracts = article.findall("Abstract/AbstractText")
                codes = sorted(
                    {
                        n.text.upper()
                        for bank in article.findall("DataBankList/DataBank")
                        if bank.findtext("DataBankName", "").lower()
                        == "clinicaltrials.gov"
                        for n in bank.findall("AccessionNumberList/AccessionNumber")
                        if re.fullmatch(r"NCT[0-9]{8}", n.text or "", re.IGNORECASE)
                    }
                )
                batch[pmid] = {
                    "pmid": pmid,
                    "year": year,
                    "accessions": codes,
                    "title": "".join(title.itertext()) if title is not None else "",
                    "abstract": " ".join("".join(a.itertext()) for a in abstracts),
                }
            if sorted(batch) != sorted(ids[start : start + 100]):
                raise ValueError("Unexpected page")
            for key in ids[start : start + 100]:
                if found.setdefault(key, batch[key]) != batch[key]:
                    raise ValueError("Metadata changed between searches")
    return list(found.values())


def fetch(folder: Path, cross: bool = False, third: bool = False) -> None:
    name = "registry-cross.json" if cross else "registry-review.json"
    if third:
        name = "registry-third.json"
    archive = Path(__file__).parent / "docs" / name
    queries = json.loads(archive.read_text())["queries"]
    folder.mkdir()
    endpoint = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi"
    for topic in topics(cross, third):
        query = queries[topic]
        ids = query["idlist"]
        if not all(re.fullmatch(r"[0-9]+", key) for key in ids):
            raise ValueError("Invalid PMID")
        (folder / f"{topic}-query.json").write_text(
            json.dumps({"esearchresult": query})
        )
        for start in range(0, len(ids), 100):
            time.sleep(0.5)
            page = ",".join(ids[start : start + 100])
            url = f"{endpoint}?db=pubmed&retmode=xml&id={page}"
            with urllib.request.urlopen(url, timeout=45) as response:
                (folder / f"{topic}{start}.xml").write_bytes(response.read())


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    sample = parser.add_mutually_exclusive_group()
    sample.add_argument("--cross", action="store_true")
    sample.add_argument("--third", action="store_true")
    parser.add_argument("--fetch", action="store_true")
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    if args.fetch:
        fetch(args.folder, args.cross, args.third)
    json.dump(
        extract(args.folder, args.cross, args.third), sys.stdout, ensure_ascii=False
    )
