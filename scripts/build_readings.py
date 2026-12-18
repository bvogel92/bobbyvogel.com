#!/usr/bin/env python3
"""Fetch the daily Mass readings from Vatican News, Word of the Day
    https://www.vaticannews.va/en/word-of-the-day/YYYY/MM/DD.html
and write data/readings.json for the home page's "Today's Readings" widget.

Run daily by .github/workflows/readings.yml. Keeps yesterday through
--days ahead (Vatican News posts pages a few weeks early; days not posted
yet are simply skipped and tried again on the next run).

    pip install requests beautifulsoup4
    python scripts/build_readings.py [--days 14] [-o data/readings.json]

Parsing follows the dashboard's scripts/vatican_wotd_to_rss.py.
"""
import argparse, json, re, sys, time
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import requests
from bs4 import BeautifulSoup, NavigableString

BASE_URL = "https://www.vaticannews.va/en/word-of-the-day/{y:04d}/{m:02d}/{d:02d}.html"
TZ = ZoneInfo("America/Indiana/Indianapolis")
UA = "Mozilla/5.0 (compatible; bobbyvogel.com readings)"

READING_START = re.compile(r"^\s*(a|the)\s+reading\s+from\b", re.I)
GOSPEL_START = re.compile(r"^\s*from\s+the\s+(holy\s+)?gospel\b", re.I)
REF_LINE = re.compile(r"^\d+\s*[:.,]\s*\d[\d\s,:.\-\u2013\u2014a-dA-D]*$")
REF_TAIL = re.compile(r"\s(\d+\s*[:.,]\s*\d[\d\s,:.\-\u2013\u2014a-dA-D]*)$")
DATE_THEN_TITLE = re.compile(r"Date\s*\d{1,2}/\d{1,2}/\d{4}\s*\n+\s*([^\n]+)")


def fetch(s, url):
    for attempt in range(3):
        try:
            r = s.get(url, timeout=30)
            if r.status_code == 404:
                return None
            r.raise_for_status()
            r.encoding = "utf-8"
            return r.text
        except requests.RequestException as e:
            if attempt == 2:
                print(f"  ! {url}: {e}", file=sys.stderr)
                return None
            time.sleep(2 * (attempt + 1))


def page_to_text(html):
    soup = BeautifulSoup(html, "html.parser")
    for t in soup(["script", "style", "noscript"]):
        t.decompose()
    for br in soup.find_all("br"):
        br.replace_with(NavigableString("\n"))
    for b in soup.find_all(["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "li", "section", "article"]):
        b.append(NavigableString("\n\n"))
    text = soup.get_text().replace("\xa0", " ")
    text = "\n".join(l.rstrip() for l in text.split("\n"))
    text = re.sub(r"\n{3,}", "\n\n", text)
    title = soup.title.get_text(strip=True) if soup.title else ""
    return text, title


def find_line(lines, label):
    for i, l in enumerate(lines):
        if l.strip().lower() == label.lower():
            return i
    return -1


def paragraphs(lines):
    out, cur = [], []
    for l in lines:
        if l.strip():
            cur.append(l.strip())
        elif cur:
            out.append("\n".join(cur)); cur = []
    if cur:
        out.append("\n".join(cur))
    return out


def split_blocks(lines, start_re):
    idxs = [i for i, l in enumerate(lines) if start_re.match(l)]
    if not idxs:
        p = paragraphs(lines)
        return [{"intro": "", "ref": "", "text": p}] if p else []
    idxs.append(len(lines))
    blocks = []
    for a, b in zip(idxs, idxs[1:]):
        chunk = lines[a:b]
        intro, ref, rest = chunk[0].strip(), "", chunk[1:]
        m = REF_TAIL.search(intro)
        if m and not REF_LINE.match(intro):
            ref, intro = m.group(1).strip(), intro[:m.start()].strip()
        else:
            for j, l in enumerate(rest):
                if l.strip():
                    if REF_LINE.match(l.strip()):
                        ref, rest = l.strip(), rest[j + 1:]
                    break
        blocks.append({"intro": intro, "ref": ref, "text": paragraphs(rest)})
    return blocks


def parse(html):
    text, page_title = page_to_text(html)
    lines = text.split("\n")
    i_read = find_line(lines, "Reading of the day")
    i_gosp = find_line(lines, "Gospel of the day")
    i_pope = find_line(lines, "The words of the Popes")
    if i_read < 0 and i_gosp < 0:
        return None

    def end_of(start):
        for k in range(start + 1, len(lines)):
            if lines[k].strip().lower().startswith(("excerpts from the", "your contribution")):
                return k
        return len(lines)

    ends = [i for i in (i_gosp, i_pope) if i > i_read >= 0] if i_read >= 0 else []
    reading = lines[i_read + 1:(min(ends) if ends else end_of(i_read))] if i_read >= 0 else []
    gospel = lines[i_gosp + 1:(i_pope if i_pope > i_gosp else end_of(i_gosp))] if i_gosp >= 0 else []
    m = DATE_THEN_TITLE.search(text)
    title = m.group(1).strip() if m else re.sub(r"\s*-\s*Vatican News\s*$", "", page_title).strip()
    readings = split_blocks(reading, READING_START)
    gospels = split_blocks(gospel, GOSPEL_START)
    if not readings and not gospels:
        return None
    return {"title": title, "readings": readings, "gospel": gospels}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=14)
    ap.add_argument("-o", "--output", default="data/readings.json")
    args = ap.parse_args()
    out = Path(args.output)
    old = json.loads(out.read_text()) if out.exists() else {}
    today = datetime.now(TZ).date()
    keep = {today + timedelta(days=n) for n in range(-1, args.days + 1)}
    res = {k: v for k, v in old.items() if date.fromisoformat(k) in keep}
    s = requests.Session(); s.headers["User-Agent"] = UA
    for d in sorted(keep):
        url = BASE_URL.format(y=d.year, m=d.month, d=d.day)
        html = fetch(s, url)
        p = parse(html) if html else None
        print(d, p["title"] if p else "not available")
        if p:
            p["url"] = url
            res[d.isoformat()] = p
        time.sleep(1)
    if not res.get(today.isoformat()):
        print(f"warning: no readings for today ({today})", file=sys.stderr)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(dict(sorted(res.items())), ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    main()
