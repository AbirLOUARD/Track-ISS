"""Build the crew registry from NASA's published expedition roster.

The station page determines the current expedition, its roster determines
membership, and NASA launch articles provide launch dates. Unknown fields
are left empty instead of inferred from the order of crew members.
"""
import base64
import datetime as dt
import io
import json
import re
import time
import unicodedata
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen

from lxml import html
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
STATION = "https://www.nasa.gov/international-space-station/"
# Existing portrait crops are retained by name, never by roster position.
CURATED = {
    "pyotr dubrov": (0, 1.8, 52, 11),
    "anil menon": (1, 1.55, 0, 2),
    "anna kikina": (2, 1.85, 52, 14),
    "jessica watkins": (3, 1, 0, 27),
    "luke delaney": (4, 1, 0, 27),
    "joshua kutryk": (5, 1, -22, 27),
    "sergey teteryatnikov": (6, 1, 52, 27),
}
AGENCIES = {
    "NASA": ("USA", 0), "Roscosmos": ("Russia", 52),
    "CSA": ("Canada", -22), "JAXA": ("Japan", 0),
    "ESA": (None, 0), "UAE": ("United Arab Emirates", 0),
}
LAUNCH = re.compile(
    r"^(\d{1,2}/\d{1,2}/\d{2,4})\s*[–—-]\s*"
    r"((?:SpaceX\s+)?Crew[ -]\d+|Soyuz\s+MS[ -]\d+)\s+Launch\b",
    re.I,
)


def nasa_url(url):
    host = urlparse(url).hostname or ""
    return urlparse(url).scheme == "https" and (
        host == "nasa.gov" or host.endswith(".nasa.gov")
    )


def fetch(url, limit=12_000_000):
    if not nasa_url(url):
        raise ValueError(f"Non-NASA URL: {url}")
    for attempt in range(3):
        try:
            req = Request(url, headers={"User-Agent": "Track-ISS/2.0 (public NASA data)"})
            with urlopen(req, timeout=25) as response:
                if not nasa_url(response.geturl()):
                    raise ValueError("Unexpected redirect outside NASA")
                data = response.read(limit + 1)
                if len(data) > limit:
                    raise ValueError("NASA response too large")
                return data
        except (OSError, TimeoutError):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def document(url):
    return html.fromstring(fetch(url), base_url=url)


def norm(value):
    return " ".join(unicodedata.normalize("NFKD", value).casefold().split())


def text(node):
    return " ".join(node.text_content().split())


def active_expedition(station):
    candidates = set()
    for a in station.xpath("//a[@href]"):
        url = urljoin(STATION, a.get("href"))
        m = re.fullmatch(r"/mission/expedition-(\d+)/?", urlparse(url).path)
        if m and nasa_url(url) and "expedition" in text(a).lower():
            candidates.add(int(m.group(1)))
    if len(candidates) != 1:
        raise ValueError(f"Ambiguous active expedition: {sorted(candidates)}")
    return candidates.pop()


def mission_url(number):
    return f"https://www.nasa.gov/mission/expedition-{number}/"


def roster(doc, source):
    # The explicit crew list supplies current membership and official roles.
    lists = doc.xpath('//h2[@id="crew"]/following-sibling::p[1]')
    if len(lists) != 1:
        raise ValueError("NASA crew list not found")
    raw = html.tostring(lists[0], encoding="unicode")
    lines = re.split(r"<br\s*/?>", raw, flags=re.I)
    result = []
    for line in lines:
        part = html.fragment_fromstring(line, create_parent=True)
        label = text(part).strip(" ,")
        if not label:
            continue
        if "," not in label:
            raise ValueError(f"Unrecognized crew row: {label}")
        name, role = (item.strip() for item in label.rsplit(",", 1))
        links = [urljoin(source, u) for u in part.xpath(".//a/@href")]
        biography = next((u for u in links if nasa_url(u)), None)
        result.append({"name": name, "role": role, "bio": biography})
    cards = {}
    for card in doc.xpath('//div[contains(concat(" ",normalize-space(@class)," ")," hds-meet-the-card ")]'):
        name = " ".join(card.xpath("string(.//h3)").split())
        desc = " ".join(card.xpath("string(.//p)").split())
        if not name:
            continue
        img = card.xpath('string(.//img/@src)')
        photo = urljoin(source, img) if img else None
        agency = next((a for a in AGENCIES if re.search(r"\b"+re.escape(a)+r"\b", desc, re.I)), None)
        country, hue = AGENCIES.get(agency, (None, 0))
        cards[norm(name)] = {"agency": agency, "country": country,
                             "hue": hue, "portrait_source": photo if photo and nasa_url(photo) else None}
    keys = [norm(c["name"]) for c in result]
    if not 1 <= len(keys) <= 20 or len(keys) != len(set(keys)):
        raise ValueError("Invalid NASA crew count or duplicate names")
    if set(keys) != set(cards):
        raise ValueError("NASA roster and portrait list disagree; keep previous deployment")
    for c in result:
        c.update(cards[norm(c["name"])])
    return result


def launch_links(doc, source):
    for a in doc.xpath('//h2[@id="crewandcargo"][1]/following-sibling::p[1]//a[@href]'):
        match = LAUNCH.match(text(a))
        if not match:
            continue
        date, flight = match.groups()
        fmt = "%m/%d/%Y" if len(date.rsplit("/", 1)[-1]) == 4 else "%m/%d/%y"
        date = dt.datetime.strptime(date, fmt).date()
        if date <= dt.datetime.now(dt.timezone.utc).date():
            url = urljoin(source, a.get("href"))
            if nasa_url(url):
                yield date, flight.replace("SpaceX ", ""), url


def launch_members(article, names):
    # Only paragraphs describing the launch/journey; ignore unrelated
    # navigation, related stories and mentions of people already aboard.
    found = set()
    for p in article.xpath("//article//p"):
        s = text(p)
        if not re.search(r"\b(launch\w*|liftoff|lifted off|rocketed|began.{0,100}journey|blast\w*)\b", s, re.I):
            continue
        if re.search(r"already aboard|already on board|awaiting their arrival", s, re.I):
            continue
        for name in names:
            if re.search(r"(?<!\w)"+re.escape(name)+r"(?!\w)", norm(s)):
                found.add(name)
    return found


def resolve_launches(crew, expedition, doc):
    missing = {norm(c["name"]): c for c in crew}
    seen = set()
    # Continuing crew may have launched during a previous expedition.
    for number in range(expedition, max(0, expedition - 3), -1):
        if not missing:
            break
        if number != expedition:
            try:
                doc = document(mission_url(number))
            except OSError as exc:
                print(f"Previous expedition unavailable: {exc}")
                continue
        for date, flight, url in sorted(launch_links(doc, mission_url(number)), reverse=True):
            if not missing:
                break
            if url in seen:
                continue
            seen.add(url)
            try:
                matched = launch_members(document(url), missing)
            except OSError as exc:
                print(f"Launch article unavailable: {exc}")
                continue
            # Crew launches carry up to four people in these spacecraft.
            if len(matched) > 4:
                continue
            for name in matched:
                missing.pop(name).update(launch=date.isoformat(), flight=flight, launch_source=url)
    for c in missing.values():
        c.update(launch=None, flight=None, launch_source=None)
        print(f"No confirmed launch for {c['name']}")


def portrait(c):
    key = norm(c["name"])
    if key in CURATED:
        index, scale, hue, shift = CURATED[key]
        data = (ROOT / "assets" / f"{index}.webp").read_bytes()
        c.update(scale=scale, hue=hue, shift=shift, portrait_kind="curated")
    else:
        c.update(scale=1, shift=27, portrait_kind="nasa")
        try:
            if not c["portrait_source"]:
                raise ValueError("No NASA portrait URL")
            with Image.open(io.BytesIO(fetch(c["portrait_source"]))) as image:
                image = ImageOps.exif_transpose(image).convert("RGB")
                image.thumbnail((720, 900))
                out = io.BytesIO()
                image.save(out, "WEBP", quality=83)
                data = out.getvalue()
        except (OSError, ValueError) as exc:
            print(f"Portrait unavailable for {c['name']}: {exc}")
            c.update(portrait=None, portrait_kind="unavailable")
            return
    c["portrait"] = "data:image/webp;base64," + base64.b64encode(data).decode()


def refresh():
    expedition = active_expedition(document(STATION))
    source = mission_url(expedition)
    doc = document(source)
    crew = roster(doc, source)
    resolve_launches(crew, expedition, doc)
    for c in crew:
        portrait(c)
    data = {"expedition": expedition, "source": source,
            "updated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "crew": crew}
    dest = ROOT / "crew.js"
    temporary = dest.with_suffix(".tmp")
    temporary.write_text("const CREW_DATA=" + json.dumps(data, ensure_ascii=True, separators=(",", ":")) + ";\n", encoding="utf8")
    temporary.replace(dest)
    print(f"NASA Expedition {expedition}: {len(crew)} crew")
    for c in crew:
        print(c["name"], c["role"], c["launch"] or "unconfirmed", c["flight"] or "unconfirmed", c["portrait_kind"])


if __name__ == "__main__":
    refresh()
