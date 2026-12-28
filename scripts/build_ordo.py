#!/usr/bin/env python3
"""Turn a parsed Ordo into plain sentences for the home page's Today panel.

    python3 scripts/build_ordo.py ordo-2027.json [ordo-2028.json ...] -o data/ordo.json

The input is one JSON file per printed Ordo (Province of Indianapolis edition), which is copyrighted and is not kept
here. Only its marks are read: colour, rank, the V and R marks, and the abbreviations of the Mass line. The sentences
below are our own, after the General Instruction of the Roman Missal (GIRM 346-347, 355, 363-365, 371-381).
The run stops if the book uses an abbreviation this script doesn't know, so nothing is guessed.

Output: data/ordo.json      {"YYYY-MM-DD": [[label, sentence], ...]}
        data/ordo-notes.json {"months": {"YYYY-MM": [title, the Pope's prayer intention as his Prayer Network publishes it]},
                              "days": {"YYYY-MM-DD": [tags, blurb on the readings, blurb on the saints]}}
The blurbs are our own and are kept in scripts/ordo_blurbs.tsv (date, readings, saints), one line for each day. The run
stops if a day has none, or if one repeats seven words in a row from the book.
"""
import argparse, json, os, re, sys
from datetime import date

COLOR = {"Wh": "White", "Vi": "Violet", "Rose": "Rose", "Gr": "Green", "Rd": "Red", "Bl": "Black"}

RITUAL = {
    True: "Allowed: weddings, confirmations and other ritual Masses may use their own prayers.",
    False: "Not allowed. The Mass of the day is used.",
}
VOTIVE = {
    3: "Allowed. The priest may choose a votive Mass, or a Mass for a particular need, for the good of the people.",
    2: "Only for a real need or pastoral benefit, as the pastor or the priest celebrating judges.",
    1: "Only for a serious need or pastoral benefit, and at the bishop’s direction or with his permission.",
    0: "Not allowed.",
}
DEAD = {
    3: "Funeral Masses are allowed. So are Masses for the dead on news of a death, at the final burial, on the first anniversary, and on any ordinary day when the Mass is offered for the dead.",
    2: "Funeral Masses are allowed, and so is a Mass for the dead on news of a death, at the final burial or on the first anniversary.",
    1: "Funeral Masses are allowed. Other Masses for the dead are not.",
    0: "No funeral Mass. A funeral may be held with a Liturgy of the Word, without Mass.",
}
SUNDAY_PF = "one of the eight Prefaces of the Sundays in Ordinary Time"
ANY_PF = ("No particular preface is assigned. Use the preface that belongs to the Mass you choose, if it has one; otherwise one "
          "of the six Common Prefaces. Eucharistic Prayer IV, which keeps its own preface, may be used when the Mass has none.")
PF = {  # the Ordo's abbreviation: (words, how many to choose from)
    "Sun Pf I-VIII": (SUNDAY_PF, 8),
    "Adv Pf I": ("Preface I of Advent", 1), "Adv Pf II": ("Preface II of Advent", 1),
    "Lenten Pf I-IV": ("one of the four Prefaces of Lent", 4), "Lenten Pf I-II": ("Preface I or II of Lent", 2),
    "Lenten Pf III or IV": ("Preface III or IV of Lent", 2),
    "Easter Pf I-V": ("one of the five Prefaces of Easter", 5), "Easter Pf I (“on this day”)": ("Preface I of Easter, with the words “on this day”,", 1),
    "Easter I (“on this day”)": ("Preface I of Easter, with the words “on this day”,", 1),
    "Ascen Pf I-II": ("Preface I or II of the Ascension", 2), "Ascen I-II": ("Preface I or II of the Ascension", 2), "Ascension I-II": ("Preface I or II of the Ascension", 2),
    "the Nativity I-III": ("one of the three Prefaces of the Nativity", 3), "Nativity I-III": ("one of the three Prefaces of the Nativity", 3),
    "the Natvitiy I-III": ("one of the three Prefaces of the Nativity", 3), "Epiph": ("the Preface of the Epiphany", 1),
    "Passion I": ("Preface I of the Passion of the Lord", 1), "Pf I of the Passion of the Lord": ("Preface I of the Passion of the Lord", 1),
    "Passion II": ("Preface II of the Passion of the Lord", 1),
    "First Sunday of Lent": ("the First Sunday of Lent’s own preface", 1), "Second Sunday of Lent": ("the Second Sunday of Lent’s own preface", 1),
    "the Third Sunday of Lent": ("that Sunday’s own preface", 1), "Fourth Sunday of Lent": ("that Sunday’s own preface", 1), "the Fifth Sunday of Lent": ("that Sunday’s own preface", 1),
    "BVM I": ("Preface I of the Blessed Virgin Mary", 1), "BVM II": ("Preface II of the Blessed Virgin Mary", 1), "BVM I-II": ("Preface I or II of the Blessed Virgin Mary", 2),
    "Apostles I": ("Preface I of the Apostles", 1), "Apostles II": ("Preface II of the Apostles", 1), "Apostles I-II": ("Preface I or II of the Apostles", 2),
    "Holy Martyrs I-II": ("Preface I or II of Holy Martyrs", 2), "Holy Pastors": ("the Preface of Holy Pastors", 1),
    "Holy Virgins and Religious": ("the Preface of Holy Virgins and Religious", 1), "Holy Virgin and Religious": ("the Preface of Holy Virgins and Religious", 1),
    "Saints I-II": ("Preface I or II of Saints", 2), "Christian Death I-V": ("one of the five Prefaces for the Dead", 5),
    "Eucharist I-II": ("Preface I or II of the Most Holy Eucharist", 2),
    "prop Pf": ("the Mass’s own preface", 1), "Prop Pf": ("the Mass’s own preface", 1),
}
# Days the marks alone don't describe.
SPECIAL = {
    "Holy Thursday": [["Color", "White for the Chrism Mass and for the evening Mass of the Lord’s Supper. Violet for the day’s other prayer."],
        ["Mass", "Only two Masses are allowed: the Chrism Mass, and the evening Mass of the Lord’s Supper. The bishop may permit a further evening Mass, or a morning one for people who truly cannot come in the evening."],
        ["Ritual Masses", RITUAL[False]], ["Votive Masses", VOTIVE[0]], ["Funerals", DEAD[0]]],
    "Good Friday": [["Color", "Red."], ["Mass", "There is no Mass today. The Celebration of the Lord’s Passion is held in the afternoon, about three o’clock unless pastoral reasons suggest later."],
        ["Ritual Masses", "Not allowed."], ["Votive Masses", VOTIVE[0]], ["Funerals", DEAD[0]]],
    "HOLY SATURDAY": [["Color", "Violet for the day’s prayer; white for the Easter Vigil. Gold or silver may also be used at the Vigil."], ["Mass", "There is no Mass during the day. The Easter Vigil is celebrated after nightfall."],
        ["Ritual Masses", "Not allowed, apart from the sacraments of initiation at the Vigil."], ["Votive Masses", VOTIVE[0]], ["Funerals", DEAD[0]],
        ["Preface", "At the Vigil: Preface I of Easter, with the words “on this night”."], ["Gloria and Creed", "At the Vigil: the Gloria, with the bells. Baptismal promises are renewed in place of the Creed."]],
}
EXTRA = {
    "Roe vs. Wade": ["Also today", "The US day of prayer for the legal protection of unborn children. The Mass “For Giving Thanks to God for the Gift of Human Life” may be used, in white, or “For the Preservation of Peace and Justice”, in violet."],
    "Labor Day": ["Also today", "For Labor Day, the Mass “For the Sanctification of Human Labor” may be used, in white."],
    "Thanksgiving Day": ["Also today", "The Mass for Thanksgiving Day may be used, in white, with its own preface."],
}
VIGIL = {"NATIVITY OF THE LORD": "Christmas", "Epiphany": "the Epiphany", "Ascension": "the Ascension", "Pentecost": "Pentecost", "John the Baptist": "the Nativity of Saint John the Baptist",
         "Peter and Paul": "Saints Peter and Paul", "Assumption": "the Assumption"}


def unknown(day, what):
    sys.exit(f"{day}: don't know how to read {what!r}; add it to scripts/build_ordo.py")


def join(xs, word="or"):
    return xs[0] if len(xs) == 1 else f" {word} ".join(xs) if len(xs) == 2 else ", ".join(xs[:-1]) + f" {word} " + xs[-1]


def up(s):
    return s[0].upper() + s[1:]


def arch(b):  # kept by the whole Archdiocese of Indianapolis
    t = b.get("title", "")
    return "(IND)" in t and "only" not in t


def block(o):
    """The celebration the Archdiocese of Indianapolis keeps, and an evening vigil if there is one."""
    more = o.get("more", [])
    i = next((k for k, b in enumerate(more) if re.match(r"Where the Ascension is (transferred to|observed on) Sunday", b["title"])), -1)
    main = more[i + 1] if i >= 0 else next((b for b in more if arch(b)), o)
    vigil = next((b for b in (more[i + 1:] if i >= 0 else more) if re.search(r"\bVigil\b|^VIGIL OF", b["title"]) and b.get("mass")), None)
    return main, vigil


def saints(title):
    parts = [p.strip() for p in re.sub(r"(Weekday \[\d+\]) (Saint)", r"\1; \2", title).split(";")]
    out = []
    for p in parts[1:]:
        p = re.sub(r"\s*\((USA|IND)\)", "", p)
        if p == "BVM on Saturday": p = "the Saturday memorial of the Blessed Virgin Mary"
        else: p = p.split(", ")[0] if not re.search("and Companions|, and ", p) else p
        out.append(re.sub(r"^The ", "the ", p))
    return out


def color_row(day, b, sunday):
    marks = [m.strip() for m in b["note"].split("·")]
    cs = [m for m in marks if m in COLOR]
    left = [m for m in marks if m not in COLOR and not re.fullmatch(r"[SFMm]|(V\d)? ?(R\d)?", m)]
    if left or not cs: unknown(day, b["note"])
    solemn = "S" in marks or "OCTAVE OF EASTER" in b["title"]
    if "FAITHFUL DEPARTED" in b["title"]: return "Violet, white or black.", True
    if cs == ["Vi", "Rose"]: return "Violet. Rose may be used instead.", True
    if "m" in marks and len(cs) > 1:
        who = saints(b["title"])
        if len(who) != len(cs) - 1: unknown(day, b["title"] + " | " + b["note"])
        base, by = COLOR[cs[0]], {}
        for c, w in zip(cs[1:], who):
            if w != "Thanksgiving Day": by.setdefault(COLOR[c], []).append(w)
        if set(by) == {base}: return f"{base}, whether you keep the weekday or an optional memorial.", False
        return f"{base} for the weekday. If you keep an optional memorial instead: " + "; ".join(f"{c.lower()} for {join(w)}" for c, w in by.items()) + ".", True
    if len(set(cs)) > 1: unknown(day, b["note"])
    return COLOR[cs[0]] + "." + (" Gold or silver may also be used on a day this solemn." if solemn else ""), solemn


def preface(day, segs, any_mass, memorial):
    pf = [s for s in segs if re.search(r"\bPf\b|Ascen", s)]
    if not pf: return ANY_PF if any_mass else "No particular preface is assigned: one that suits the saint, or one of the six Common Prefaces."
    s = " ".join(pf)
    s = re.sub(r"^Prop or of either mem ", "", s)
    s = re.sub(r" or, where applicable, Ascen Pf I-II", "", s)      # places that keep the Ascension on Thursday
    s = re.sub(r" after Mass: procession| or see The BVM at the Foot of the Cross.*", "", s)
    if "for Year A" in s:
        a, b = re.split(r" or, for Year A, ", s)
        b = re.sub(r"^Pf (of|for) ", "", b)
        if a not in PF or b not in PF: unknown(day, s)
        return f"{PF[a][0]}. When the Year A readings are used, {PF[b][0]} is used."
    out = []
    for x in [s] if s in PF else re.split(r",? or (?=Pf|the|of|prop|[A-Z])", s):
        x = x.strip()
        y = x if x in PF else re.sub(r"^(Pf )?(of|for) ", "", x)
        if y not in PF: unknown(day, x)
        out.append(PF[y])
    words = "; or ".join(w for w, _ in out) if len(out) > 2 else ", or ".join(w for w, _ in out)
    if len(out) == 1 and out[0][1] == 1: return f"Use {words}." if memorial else up(words) + " must be used."
    text = "Your choice: " + words + "."
    if s == "Sun Pf I-VIII": text += " Eucharistic Prayer IV, which keeps its own preface, may also be used."
    return text


def rows(day, o):
    for k, r in SPECIAL.items():
        if k in o["title"]: return r
    b, vigil = block(o)
    sunday = date.fromisoformat(day).weekday() == 6
    marks, mass = b["note"], re.sub(r"^For USA: see below.*", "any Mass", re.sub(r"( ·)? Sugg:.*", "", b.get("mass", "")))
    v = int((re.search(r"V(\d)", marks) or [0, 0])[1]); r = int((re.search(r"R(\d)", marks) or [0, 0])[1])
    segs = [s.strip() for s in mass.split(" · ") if s.strip()]
    any_mass = segs[0].startswith("any Mass")
    out = [["Color", color_row(day, b, sunday)[0]]]

    if any_mass:
        t = "Your choice of any Mass: one of the thirty-four Sundays in Ordinary Time, a votive Mass, or a Mass for a particular need."
        if "mem" in segs[0]: t += " An optional memorial may be kept instead."
    elif segs[0] == "Prop Collect":
        c = re.sub(r"^Common of ", "", next(s for s in segs if s.startswith("Common")))
        free = "any Sun" in c
        c = re.sub(r",? or any Sun|: for Missionary Martyrs|, esp\. III", "", c).replace(", or ", " or ")
        c = join(["the Common of " + x[0].upper() + x[1:] for x in re.split(r" or |, ", c)])
        t = f"The saint’s own opening prayer. The other prayers come from {c}" + (", or from any Sunday in Ordinary Time." if free else ".")
    elif "FAITHFUL DEPARTED" in b["title"]: t = "Any of the three Masses given for All Souls. Every priest may celebrate three Masses today."
    elif segs[0].startswith("Votive of Our Lady"): t = "The votive Mass of Our Lady, Mother of the Church."
    elif "Scrutinies" in segs[0]: t = "The Mass of the day, or the ritual Mass for the Scrutiny when it is celebrated with the elect."
    elif "Election" in segs[0]: t = "The Mass of the day, or the ritual Mass for the Rite of Election."
    elif "mem" in segs[0]: t = "The Mass of the weekday, or of the optional memorial."
    elif any(s.startswith("Collect of") for s in segs):
        t = f"The Mass of the day. To commemorate {join(saints(b['title']))}, that memorial’s opening prayer may replace the day’s."
    elif re.match(r"(\(.*?\) ?)?Prop\b", segs[0]): t = "The Mass of the day, with its own prayers."
    else: unknown(day, segs[0])
    if any("Penitential Act omitted" in s for s in segs): t += " Ashes are blessed and given, and the Penitential Act is left out."
    if any("Blessing of candles" in s for s in segs): t += " It begins with the blessing of candles and the procession or solemn entrance."
    if any("Lord’s Entrance" in s for s in segs): t += " It begins with the commemoration of the Lord’s entrance into Jerusalem, in one of three forms."
    out.append(["Mass", t])

    lent_rite = re.search("Scrutinies|Election", segs[0])
    out.append(["Ritual Masses", "Not allowed, except the ritual Mass named above. Otherwise the Mass of the day is used." if lent_rite else RITUAL[v > 0]])
    vt = VOTIVE[v]
    if v == 3: vt += " A votive Mass takes its own color or the day’s; a Mass for a particular need takes the day’s color, or violet if it is penitential."
    out.append(["Votive Masses", vt])
    out.append(["Funerals", DEAD[r]])
    out.insert(2, ["Preface", up(preface(day, segs, any_mass, "M" in marks.split(" · ")))])

    gl, cr = "Gl" in segs, any(s.startswith("Cr") for s in segs)
    g = {(1, 1): "Both are said.", (1, 0): "The Gloria is said, but not the Creed.", (0, 1): "The Creed is said, but not the Gloria.", (0, 0): "Neither is said."}[(gl, cr)]
    if any("genuflection" in s for s in segs): g += " All genuflect at “and by the Holy Spirit was incarnate”."
    if any("Baptismal Promises" in s for s in segs): g += " The renewal of baptismal promises may replace the Creed."
    if "Seq" in segs:
        must = "EASTER SUNDAY" in b["title"] or "PENTECOST" in b["title"]
        g += " The sequence is sung or said too." if must else " The sequence may be sung or said."
    out.append(["Gloria and Creed", g])

    also = []
    if any("Roman Canon insert" in s for s in segs): also.append("Eucharistic Prayer I has special wording for this day.")
    if "Prayer Over the People" in segs: also.append("The Missal gives a Prayer over the People for the end of Mass" + ("." if sunday or "ASH" in b["title"] else ", which may be used."))
    if any(s.startswith("Sol Bl") for s in segs): also.append("A solemn blessing may be given.")
    if any(s.startswith("dismissal") for s in segs): also.append("The dismissal has the double alleluia.")
    if b.get("obligation"): also.append("The pastor offers a Mass for the people of the parish.")
    if also: out.append(["At Mass", " ".join(also)])
    text = " ".join(x["title"] + " " + " ".join(x.get("notes", [])) for x in o.get("more", []))
    for k, e in EXTRA.items():
        if any(x["title"].startswith("•") and k in x["title"] for x in o.get("more", [])): out.append(e)
    if vigil:
        name = next((n for k, n in VIGIL.items() if k in vigil["title"] or k in vigil.get("mass", "")), None) or unknown(day, vigil["title"])
        c = COLOR[next(m.strip() for m in vigil["note"].split("·") if m.strip() in COLOR)].lower()
        out.append(["This evening", f"The Vigil Mass of {name} may be celebrated, in {c}."])
    return out


RANK = {"S": "Solemnity", "F": "Feast", "M": "Memorial", "m": "Optional memorial"}


def tags(day, o):
    """The day's marks as the Ordo gives them: rank, colours, V and R, Te Deum."""
    b, _ = block(o)
    out = ["Pro populo"] if o.get("obligation") or b.get("obligation") else []
    for m in b["note"].split("·"):
        m = m.strip()
        c = re.fullmatch(r"(Wh|Vi|Rose|Gr|Rd|Bl)( \(.+\))?", m)
        if m in RANK: new = [RANK[m]]
        elif c: new = [COLOR[c[1]] + (c[2] or "")]
        elif re.fullmatch(r"(V\d)? ?(R\d)?", m): new = re.findall(r"[VR]\d", m)
        else: unknown(day, m)
        out += [x for x in new if x not in out]
    if not re.search(r"R\d", b["note"]): out.append("No funeral Mass")
    if b.get("teDeum"): out.append("Te Deum")
    return out


def blurbs():
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ordo_blurbs.tsv")
    return {d: [r, s] for d, r, s in (l.rstrip("\n").split("\t") for l in open(path, encoding="utf-8"))}


def copied(text, o):
    book = " ".join(str(b.get(k, "")) for b in [o, *o.get("more", [])] for k in ("precis", "notes"))
    words = lambda t: re.findall(r"\w+", t.lower())
    a, b = words(text), " " + " ".join(words(book)) + " "
    return next((" ".join(a[i:i + 7]) for i in range(len(a) - 6) if " " + " ".join(a[i:i + 7]) + " " in b), None)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ordo", nargs="+"); ap.add_argument("-o", "--output", default="data/ordo.json")
    a = ap.parse_args()
    days, notes, months, ours = {}, {}, {}, blurbs()
    for f in a.ordo:
        book = json.load(open(f, encoding="utf-8"))
        for m, x in book["months"].items(): months[m] = re.split(r"(?<=\.) (?=Let us pray)", x["intention"], maxsplit=1)
        for d, o in book["days"].items():
            days[d] = rows(d, o)
            if d not in ours: sys.exit(f"{d}: no blurb in scripts/ordo_blurbs.tsv")
            if copied(" ".join(ours[d]), o): sys.exit(f"{d}: the blurb repeats the book: {copied(' '.join(ours[d]), o)!r}")
            notes[d] = [tags(d, o), *ours[d]]
    with open(a.output, "w", encoding="utf-8") as fh:
        fh.write("{\n" + ",\n".join(json.dumps(d) + ":" + json.dumps(days[d], ensure_ascii=False, separators=(",", ":")) for d in sorted(days)) + "\n}\n")
    line = lambda x: ",\n".join(json.dumps(k) + ":" + json.dumps(x[k], ensure_ascii=False, separators=(",", ":")) for k in sorted(x))
    with open(os.path.join(os.path.dirname(a.output), "ordo-notes.json"), "w", encoding="utf-8") as fh:
        fh.write('{"months":{\n' + line(months) + '\n},\n"days":{\n' + line(notes) + "\n}}\n")
    print(len(days), "days", min(days), "to", max(days))


if __name__ == "__main__":
    main()
