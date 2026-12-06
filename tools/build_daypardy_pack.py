#!/usr/bin/env python3
"""Build and validate DayAmp's expanded Daypardy! question bank.

Reads one or more raw batch JSON files, optionally applies curated fact-check
overrides, validates schema/distinct choices/aliases/ASCII hygiene/no overlap
with built-in categories, writes a validated JSON summary, and emits
vendor/daypardy-pack.js for lazy browser and Node loading.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

EXPECTED_VALS = [200, 400, 600, 800, 1000]
VALID_POOLS = ("classic", "deep", "culture", "general")

BUILTIN_CANONICAL: dict[str, str] = {
    "90s/00s music": "90s/00s Music",
    "synths & gear": "Synths & Gear",
    "phone phreaks": "Phone Phreaks",
    "rhythm & demos": "Rhythm & Demos",
    "live ear test": "Live Ear Test",
    "weird machines": "Weird Machines",
    "phreaking & telecom": "Phreaking & Telecom",
    "low-level & memory": "Low-Level & Memory",
    "crypto & opsec": "Crypto & OpSec",
    "unix, nix & linux": "Unix, Nix & Linux",
    "math, ml & flexes": "Math, ML & Flexes",
    "hardware & rf": "Hardware & RF",
    "prestige tv & noir": "Prestige TV & Noir",
    "cyberpunk cinema": "Cyberpunk Cinema",
    "crime & systems books": "Crime & Systems Books",
    "classic sci-fi": "Classic Sci-Fi",
    "poker & heist film": "Poker & Heist Film",
    "scores & quotes": "Scores & Quotes",
}
BUILTIN_CAT_NAMES = set(BUILTIN_CANONICAL.keys())
VALID_AUDIO_KINDS = {"hz", "wave", "interval", "chord", "seq", "sit", "redbox", "mf", "dtmf"}

ASCII_REPLACEMENTS = str.maketrans({
    "\u2014": "-",
    "\u2013": "-",
    "\u2012": "-",
    "\u2010": "-",
    "\u2018": "'",
    "\u2019": "'",
    "\u201c": '"',
    "\u201d": '"',
    "\u2026": "...",
    "\u00a0": " ",
    "\u00d7": "x",
    "\u2212": "-",
})


def norm_key(text: str) -> str:
    return re.sub(r"\s+", " ", str(text or "").strip().lower())


def clean_str(text: object, normalize_ascii: bool = False) -> str:
    s = str(text or "").strip()
    if normalize_ascii:
        s = s.translate(ASCII_REPLACEMENTS)
    return re.sub(r"\s+", " ", s)


def strip_json_fences(raw: str) -> str:
    txt = raw.strip()
    if txt.startswith("```"):
        txt = re.sub(r"^```[a-zA-Z0-9_-]*\s*", "", txt)
        txt = re.sub(r"\s*```$", "", txt)
    first = txt.find("{")
    last = txt.rfind("}")
    if first >= 0 and last > first:
        txt = txt[first : last + 1]
    return txt


def assert_ascii(text: str, where: str) -> None:
    for idx, ch in enumerate(text):
        if ord(ch) > 127:
            raise ValueError(f"Non-ASCII character U+{ord(ch):04X} ({ch!r}) at {where}[{idx}]")


def check_answer_leak(clue: str, answer: str) -> bool:
    ans_clean = norm_key(re.sub(r"^the\s+|^a\s+|^an\s+", "", answer))
    if len(ans_clean) < 5:
        return False
    clue_norm = norm_key(clue)
    pattern = r"(?<![a-z0-9])" + re.escape(ans_clean) + r"(?![a-z0-9])"
    return bool(re.search(pattern, clue_norm))


def normalize_audio(audio_obj: object, where: str, normalize_ascii: bool = False) -> dict | None:
    if audio_obj is None:
        return None
    if not isinstance(audio_obj, dict):
        raise ValueError(f"{where}: audio must be object")
    kind = clean_str(audio_obj.get("kind"), normalize_ascii=normalize_ascii).lower()
    if kind not in VALID_AUDIO_KINDS:
        raise ValueError(f"{where}: invalid audio kind {kind!r}")
    out: dict = {"kind": kind}
    if "hz" in audio_obj:
        hz = audio_obj["hz"]
        if not isinstance(hz, (int, float)) or isinstance(hz, bool) or hz <= 0:
            raise ValueError(f"{where}: invalid audio.hz")
        out["hz"] = hz
    if "wave" in audio_obj:
        wv = clean_str(audio_obj["wave"], normalize_ascii=normalize_ascii).lower()
        assert_ascii(wv, f"{where}.audio.wave")
        out["wave"] = wv
    if "midi" in audio_obj:
        md = audio_obj["midi"]
        if not isinstance(md, int) or isinstance(md, bool):
            raise ValueError(f"{where}: invalid audio.midi")
        out["midi"] = md
    if "notes" in audio_obj:
        nts = audio_obj["notes"]
        if not isinstance(nts, list) or not all(isinstance(x, int) and not isinstance(x, bool) for x in nts):
            raise ValueError(f"{where}: invalid audio.notes")
        out["notes"] = nts
    if "seq" in audio_obj:
        seq = audio_obj["seq"]
        if not isinstance(seq, list) or not seq:
            raise ValueError(f"{where}: invalid audio.seq")
        clean_seq = []
        for step in seq:
            if not isinstance(step, list) or len(step) != 3 or not all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in step):
                raise ValueError(f"{where}: audio.seq items must be [midi, t, dur]")
            clean_seq.append([int(step[0]), float(step[1]), float(step[2])])
        out["seq"] = clean_seq
    if "coins" in audio_obj:
        cns = [clean_str(x, normalize_ascii=normalize_ascii).upper() for x in (audio_obj["coins"] or [])]
        out["coins"] = cns
    if "digits" in audio_obj:
        dg = clean_str(audio_obj["digits"], normalize_ascii=normalize_ascii)
        assert_ascii(dg, f"{where}.audio.digits")
        out["digits"] = dg
    return out


def normalize_clue(
    item: dict,
    expected_val: int | None,
    where: str,
    normalize_ascii: bool = False,
) -> tuple[dict, list[str]]:
    if not isinstance(item, dict):
        raise ValueError(f"{where}: clue must be object")
    clue = clean_str(
        item.get("clue") or item.get("q") or item.get("question"),
        normalize_ascii=normalize_ascii,
    )
    if not clue:
        raise ValueError(f"{where}: missing clue text")
    assert_ascii(clue, f"{where}.clue")

    raw_choices = item.get("choices")
    if not isinstance(raw_choices, list) or len(raw_choices) != 4:
        raise ValueError(f"{where}: choices must have exact length 4")
    choices: list[str] = []
    seen_choices: set[str] = set()
    for ci, ch in enumerate(raw_choices):
        ch_clean = clean_str(ch, normalize_ascii=normalize_ascii)
        if not ch_clean:
            raise ValueError(f"{where}: blank choice[{ci}]")
        assert_ascii(ch_clean, f"{where}.choices[{ci}]")
        ck = norm_key(ch_clean)
        if ck in seen_choices:
            raise ValueError(f"{where}: duplicate choice {ch_clean!r}")
        seen_choices.add(ck)
        choices.append(ch_clean)

    ans = item.get("ans")
    if not isinstance(ans, int) or isinstance(ans, bool) or ans < 0 or ans > 3:
        raise ValueError(f"{where}: invalid integer ans {ans!r}")

    accept_raw = item.get("accept")
    accept: list[str] = []
    if accept_raw is not None:
        if not isinstance(accept_raw, list):
            raise ValueError(f"{where}: accept must be a list")
        seen_acc: set[str] = set()
        for ai, acc in enumerate(accept_raw):
            a_clean = norm_key(clean_str(acc, normalize_ascii=normalize_ascii))
            if not a_clean:
                continue
            assert_ascii(a_clean, f"{where}.accept[{ai}]")
            if a_clean not in seen_acc:
                seen_acc.add(a_clean)
                accept.append(a_clean)

    warnings: list[str] = []
    if check_answer_leak(clue, choices[ans]):
        warnings.append(f"{where}: answer {choices[ans]!r} appears verbatim in clue")
    if not accept:
        warnings.append(f"{where}: empty accept alias list")

    out: dict = {}
    if expected_val is not None:
        val = item.get("val")
        if val != expected_val:
            raise ValueError(f"{where}: expected val={expected_val}, got {val!r}")
        out["val"] = expected_val
    out["clue"] = clue
    out["choices"] = choices
    out["ans"] = ans
    if accept:
        out["accept"] = accept[:5]
    if "audio" in item and item["audio"] is not None:
        out["audio"] = normalize_audio(item["audio"], where, normalize_ascii=normalize_ascii)
    return out, warnings


def normalize_final(
    item: dict,
    where: str,
    normalize_ascii: bool = False,
    cat_pools: dict[str, str] | None = None,
) -> tuple[dict, list[str]]:
    if not isinstance(item, dict):
        raise ValueError(f"{where}: final must be object")
    cat = clean_str(
        item.get("cat") or item.get("category") or item.get("name") or "",
        normalize_ascii=normalize_ascii,
    )
    inferred_pool = (cat_pools or {}).get(norm_key(cat)) or (norm_key(cat) if norm_key(cat) in VALID_POOLS else "general")
    pool = norm_key(clean_str(item.get("pool") or inferred_pool, normalize_ascii=normalize_ascii))
    if pool not in VALID_POOLS:
        raise ValueError(f"{where}: invalid pool {pool!r}")
    if not cat:
        cat = pool.upper()
    assert_ascii(cat, f"{where}.cat")
    normed, warnings = normalize_clue(item, None, where, normalize_ascii=normalize_ascii)
    if cat.upper() in ("CLASSIC", "DEEP", "CULTURE", "GENERAL"):
        warnings.append(f"{where}: placeholder final category label {cat!r}")
    out = {
        "pool": pool,
        "cat": cat.upper(),
        "clue": normed["clue"],
        "choices": normed["choices"],
        "ans": normed["ans"],
    }
    if "accept" in normed:
        out["accept"] = normed["accept"]
    return out, warnings


def parse_js_pack(js_path: Path) -> dict:
    txt = js_path.read_text(encoding="utf-8")
    m = re.search(r"const PACK = (\{.*?\});", txt, re.S)
    if not m:
        raise ValueError(f"Could not find `const PACK = {{...}};` in {js_path}")
    return json.loads(m.group(1))


def extract_builtin_clue_keys(party_games_path: Path) -> set[str]:
    txt = party_games_path.read_text(encoding="utf-8")
    m = re.search(r"const JEOPARDY_CATS\s*=.*?function jeopardyStripPrefix", txt, re.S)
    if not m:
        return set()
    return {norm_key(c) for c in re.findall(r'\bclue\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"', m.group(0))}


def sort_clues_by_tier(clues: list[dict], where: str) -> list[dict]:
    by_val: dict[int, list[dict]] = {v: [] for v in EXPECTED_VALS}
    for cl in clues:
        v = cl.get("val")
        if v not in by_val:
            raise ValueError(f"{where}: clue val must be one of {EXPECTED_VALS}, got {v!r}")
        by_val[v].append(cl)
    ordered: list[dict] = []
    for v in EXPECTED_VALS:
        ordered.extend(by_val[v])
    return ordered


def build_pack(
    input_paths: list[Path],
    overrides_path: Path | None = None,
    normalize_ascii: bool = False,
    base_pack_path: Path | None = None,
    depth_paths: list[Path] | None = None,
    builtin_source_path: Path | None = None,
    min_per_tier: int = 1,
) -> dict:
    overrides: dict = {}
    if overrides_path is not None:
        if not overrides_path.is_file():
            raise FileNotFoundError(f"Overrides file not found: {overrides_path}")
        overrides = json.loads(overrides_path.read_text(encoding="utf-8"))
        if not isinstance(overrides, dict):
            raise ValueError(f"Overrides JSON must be object: {overrides_path}")

    drop_cats = {norm_key(c) for c in overrides.get("drop_categories", [])}
    replace_cats: dict[str, dict] = {
        norm_key(c["name"]): c for c in overrides.get("replace_categories", []) if isinstance(c, dict) and c.get("name")
    }
    replace_clues: dict[tuple[str, int], dict] = {}
    for rc in overrides.get("replace_clues", []):
        if isinstance(rc, dict) and rc.get("cat") and rc.get("val") in EXPECTED_VALS:
            replace_clues[(norm_key(rc["cat"]), int(rc["val"]))] = rc
    drop_final_clues = {norm_key(c) for c in overrides.get("drop_final_clues", [])}
    replace_finals: dict[str, dict] = {
        norm_key(rf["match_clue"]): rf for rf in overrides.get("replace_finals", []) if isinstance(rf, dict) and rf.get("match_clue")
    }

    categories: list[dict] = []
    finals: list[dict] = []
    category_extras: dict[str, list[dict]] = {}
    seen_cat_names: set[str] = set(BUILTIN_CAT_NAMES)
    seen_clue_texts: set[str] = extract_builtin_clue_keys(builtin_source_path) if builtin_source_path else set()
    warnings: list[str] = []

    if base_pack_path is not None:
        bp = parse_js_pack(base_pack_path)
        for c in bp.get("categories") or []:
            nm = clean_str(c.get("name"), normalize_ascii=normalize_ascii)
            nk = norm_key(nm)
            if nk in drop_cats or nk in seen_cat_names:
                continue
            seen_cat_names.add(nk)
            pool = norm_key(clean_str(c.get("pool"), normalize_ascii=normalize_ascii))
            if pool not in VALID_POOLS:
                raise ValueError(f"base_pack ({nm}): invalid pool {pool!r}")
            raw_clues = c.get("clues") or []
            norm_clues = []
            for ri, rc in enumerate(raw_clues):
                val = rc.get("val") if isinstance(rc, dict) and rc.get("val") in EXPECTED_VALS else EXPECTED_VALS[ri % 5]
                cl, w = normalize_clue(rc, val, f"base_pack:{nm}:${val}", normalize_ascii=normalize_ascii)
                warnings.extend(w)
                ck = norm_key(cl["clue"])
                if ck in seen_clue_texts:
                    raise ValueError(f"base_pack ({nm} ${val}): duplicate clue text")
                seen_clue_texts.add(ck)
                norm_clues.append(cl)
            categories.append({"pool": pool, "name": nm, "clues": sort_clues_by_tier(norm_clues, f"base_pack:{nm}")})
        bp_cat_pools = {norm_key(c["name"]): c["pool"] for c in categories}
        for fi, raw_fin in enumerate(bp.get("finals") or []):
            fn, w = normalize_final(raw_fin, f"base_pack.finals[{fi}]", normalize_ascii=normalize_ascii, cat_pools=bp_cat_pools)
            warnings.extend(w)
            fk = norm_key(fn["clue"])
            if fk not in seen_clue_texts:
                seen_clue_texts.add(fk)
                finals.append(fn)
        for bname, ex_list in (bp.get("categoryExtras") or {}).items():
            canon = BUILTIN_CANONICAL.get(norm_key(bname), clean_str(bname, normalize_ascii=normalize_ascii))
            bucket = category_extras.setdefault(canon, [])
            for ri, rc in enumerate(ex_list or []):
                val = rc.get("val") if isinstance(rc, dict) and rc.get("val") in EXPECTED_VALS else EXPECTED_VALS[ri % 5]
                cl, w = normalize_clue(rc, val, f"base_pack.extras:{canon}:${val}", normalize_ascii=normalize_ascii)
                warnings.extend(w)
                ck = norm_key(cl["clue"])
                if ck not in seen_clue_texts:
                    seen_clue_texts.add(ck)
                    bucket.append(cl)

    raw_batches = []
    for p in input_paths:
        txt = strip_json_fences(p.read_text(encoding="utf-8"))
        data = json.loads(txt)
        if not isinstance(data, dict):
            raise ValueError(f"{p}: top-level JSON must be object")
        raw_batches.append((p.name, data))

    for src_name, data in raw_batches:
        raw_cats = data.get("categories")
        if not isinstance(raw_cats, list):
            raise ValueError(f"{src_name}: missing categories array")
        for ci, raw_cat in enumerate(raw_cats):
            if not isinstance(raw_cat, dict):
                raise ValueError(f"{src_name}.categories[{ci}]: must be object")
            name = clean_str(raw_cat.get("name"), normalize_ascii=normalize_ascii)
            if not name:
                raise ValueError(f"{src_name}.categories[{ci}]: missing name")
            assert_ascii(name, f"{src_name}.categories[{ci}].name")
            nk = norm_key(name)
            if nk in drop_cats:
                continue
            if nk in replace_cats:
                raw_cat = replace_cats[nk]
                name = clean_str(raw_cat.get("name"), normalize_ascii=normalize_ascii)
                nk = norm_key(name)
            if nk in seen_cat_names:
                raise ValueError(f"{src_name}: duplicate or built-in colliding category {name!r}")
            seen_cat_names.add(nk)

            pool = norm_key(clean_str(raw_cat.get("pool"), normalize_ascii=normalize_ascii))
            if pool not in VALID_POOLS:
                raise ValueError(f"{src_name} ({name}): invalid pool {pool!r}")

            raw_clues = raw_cat.get("clues")
            if not isinstance(raw_clues, list) or len(raw_clues) < 5 or len(raw_clues) % 5 != 0:
                raise ValueError(f"{src_name} ({name}): must have a multiple of 5 clues (5, 10, 15...)")

            norm_clues: list[dict] = []
            for ri, raw_clue in enumerate(raw_clues):
                exp_val = raw_clue.get("val") if len(raw_clues) > 5 and isinstance(raw_clue, dict) and raw_clue.get("val") in EXPECTED_VALS else EXPECTED_VALS[ri % 5]
                override_clue = replace_clues.get((nk, exp_val)) if len(raw_clues) == 5 else None
                if override_clue:
                    raw_clue = override_clue
                cl, w = normalize_clue(raw_clue, exp_val, f"{src_name}:{name}:${exp_val}", normalize_ascii=normalize_ascii)
                warnings.extend(w)
                ck = norm_key(cl["clue"])
                if ck in seen_clue_texts:
                    raise ValueError(f"{src_name} ({name} ${exp_val}): duplicate clue text")
                seen_clue_texts.add(ck)
                norm_clues.append(cl)

            categories.append({
                "pool": pool,
                "name": name,
                "clues": sort_clues_by_tier(norm_clues, f"{src_name}:{name}"),
            })

        cat_pools: dict[str, str] = {norm_key(c["name"]): c["pool"] for c in categories}
        for fi, raw_fin in enumerate(data.get("finals") or []):
            if not isinstance(raw_fin, dict):
                raise ValueError(f"{src_name}.finals[{fi}]: must be object")
            clue_key = norm_key(
                clean_str(raw_fin.get("clue") or raw_fin.get("q") or raw_fin.get("question"), normalize_ascii=normalize_ascii)
            )
            if clue_key in drop_final_clues:
                continue
            if clue_key in replace_finals:
                raw_fin = replace_finals[clue_key]
            fn, w = normalize_final(raw_fin, f"{src_name}.finals[{fi}]", normalize_ascii=normalize_ascii, cat_pools=cat_pools)
            warnings.extend(w)
            fk = norm_key(fn["clue"])
            if fk in seen_clue_texts:
                raise ValueError(f"{src_name}.finals[{fi}]: duplicate clue text")
            seen_clue_texts.add(fk)
            finals.append(fn)

    for oi, extra_cat in enumerate(overrides.get("append_categories", [])):
        if not isinstance(extra_cat, dict):
            raise ValueError(f"overrides.append_categories[{oi}]: must be object")
        name = clean_str(extra_cat.get("name"), normalize_ascii=normalize_ascii)
        if not name:
            raise ValueError(f"overrides.append_categories[{oi}]: missing name")
        assert_ascii(name, f"overrides.append_categories[{oi}].name")
        nk = norm_key(name)
        if nk in seen_cat_names:
            raise ValueError(f"overrides append_categories: duplicate category {name!r}")
        seen_cat_names.add(nk)
        pool = norm_key(clean_str(extra_cat.get("pool"), normalize_ascii=normalize_ascii))
        if pool not in VALID_POOLS:
            raise ValueError(f"overrides ({name}): invalid pool {pool!r}")
        clues_in = extra_cat.get("clues") or []
        if not isinstance(clues_in, list) or len(clues_in) < 5 or len(clues_in) % 5 != 0:
            raise ValueError(f"overrides ({name}): must have a multiple of 5 clues")
        norm_clues = []
        for ri, raw_clue in enumerate(clues_in):
            exp_val = raw_clue.get("val") if len(clues_in) > 5 and isinstance(raw_clue, dict) and raw_clue.get("val") in EXPECTED_VALS else EXPECTED_VALS[ri % 5]
            cl, w = normalize_clue(raw_clue, exp_val, f"overrides:{name}:${exp_val}", normalize_ascii=normalize_ascii)
            warnings.extend(w)
            ck = norm_key(cl["clue"])
            if ck in seen_clue_texts:
                raise ValueError(f"overrides ({name} ${exp_val}): duplicate clue text")
            seen_clue_texts.add(ck)
            norm_clues.append(cl)
        categories.append({"pool": pool, "name": name, "clues": sort_clues_by_tier(norm_clues, f"overrides:{name}")})

    pack_cat_map: dict[str, dict] = {norm_key(c["name"]): c for c in categories}
    for dp in (depth_paths or []):
        dtxt = strip_json_fences(dp.read_text(encoding="utf-8"))
        ddata = json.loads(dtxt)
        dmap = ddata.get("depth") if isinstance(ddata, dict) and isinstance(ddata.get("depth"), dict) else ddata
        if not isinstance(dmap, dict):
            raise ValueError(f"{dp}: depth file must map category names to clue lists")
        for raw_cname, raw_list in dmap.items():
            cname = clean_str(raw_cname, normalize_ascii=normalize_ascii)
            cnk = norm_key(cname)
            if not isinstance(raw_list, list):
                raise ValueError(f"{dp} ({cname}): clues must be list")
            if cnk in pack_cat_map:
                tgt_cat = pack_cat_map[cnk]
                for ri, rcl in enumerate(raw_list):
                    exp_val = rcl.get("val") if isinstance(rcl, dict) and rcl.get("val") in EXPECTED_VALS else EXPECTED_VALS[ri % 5]
                    cl, w = normalize_clue(rcl, exp_val, f"{dp.name}:{tgt_cat['name']}:${exp_val}", normalize_ascii=normalize_ascii)
                    warnings.extend(w)
                    ck = norm_key(cl["clue"])
                    if ck in seen_clue_texts:
                        raise ValueError(f"{dp.name} ({tgt_cat['name']} ${exp_val}): duplicate clue text")
                    seen_clue_texts.add(ck)
                    tgt_cat["clues"].append(cl)
                tgt_cat["clues"] = sort_clues_by_tier(tgt_cat["clues"], f"{dp.name}:{tgt_cat['name']}")
            elif cnk in BUILTIN_CANONICAL:
                canon = BUILTIN_CANONICAL[cnk]
                bucket = category_extras.setdefault(canon, [])
                for ri, rcl in enumerate(raw_list):
                    exp_val = rcl.get("val") if isinstance(rcl, dict) and rcl.get("val") in EXPECTED_VALS else EXPECTED_VALS[ri % 5]
                    cl, w = normalize_clue(rcl, exp_val, f"{dp.name}:{canon}:${exp_val}", normalize_ascii=normalize_ascii)
                    warnings.extend(w)
                    ck = norm_key(cl["clue"])
                    if ck in seen_clue_texts:
                        raise ValueError(f"{dp.name} ({canon} ${exp_val}): duplicate clue text")
                    seen_clue_texts.add(ck)
                    bucket.append(cl)
            else:
                raise ValueError(f"{dp.name}: unknown category {cname!r} not in pack or built-in categories")

    for canon in list(category_extras.keys()):
        category_extras[canon] = sort_clues_by_tier(category_extras[canon], f"extras:{canon}")

    if min_per_tier > 1:
        for c in categories:
            counts = {v: 0 for v in EXPECTED_VALS}
            for cl in c["clues"]:
                counts[cl["val"]] = counts.get(cl["val"], 0) + 1
            missing = {v: cnt for v, cnt in counts.items() if cnt < min_per_tier}
            if missing:
                raise ValueError(f"Pack category {c['name']!r} below min_per_tier={min_per_tier}: {missing}")
        need_extra = min_per_tier - 1
        for bnk, canon in BUILTIN_CANONICAL.items():
            ex = category_extras.get(canon, [])
            counts = {v: 0 for v in EXPECTED_VALS}
            for cl in ex:
                counts[cl["val"]] = counts.get(cl["val"], 0) + 1
            missing = {v: cnt for v, cnt in counts.items() if cnt < need_extra}
            if missing:
                raise ValueError(f"Built-in category {canon!r} extras below need_extra={need_extra}: {missing}")

    cat_pools_all: dict[str, str] = {norm_key(c["name"]): c["pool"] for c in categories}
    for fi, extra_fin in enumerate(overrides.get("append_finals", [])):
        fn, w = normalize_final(extra_fin, f"overrides.append_finals[{fi}]", normalize_ascii=normalize_ascii, cat_pools=cat_pools_all)
        warnings.extend(w)
        fk = norm_key(fn["clue"])
        if fk in seen_clue_texts:
            raise ValueError(f"overrides.append_finals[{fi}]: duplicate clue text")
        seen_clue_texts.add(fk)
        finals.append(fn)

    by_pool = {p: sum(1 for c in categories if c["pool"] == p) for p in VALID_POOLS}
    pack_clues = sum(len(c["clues"]) for c in categories)
    builtin_extra_clues = sum(len(v) for v in category_extras.values())
    all_cat_depths = [len(c["clues"]) for c in categories] + [5 + len(category_extras.get(canon, [])) for canon in BUILTIN_CANONICAL.values()]
    return {
        "schemaVersion": 1,
        "builtinCategoriesCount": len(BUILTIN_CAT_NAMES),
        "categories": categories,
        "categoryExtras": category_extras,
        "finals": finals,
        "stats": {
            "packCategories": len(categories),
            "packClues": pack_clues,
            "builtinExtraClues": builtin_extra_clues,
            "packFinals": len(finals),
            "totalCategoriesWithBuiltin": len(BUILTIN_CAT_NAMES) + len(categories),
            "totalCluesWithBuiltin": len(BUILTIN_CAT_NAMES) * 5 + pack_clues + builtin_extra_clues,
            "minCluesPerCategory": min(all_cat_depths) if all_cat_depths else 0,
            "byPool": by_pool,
            "warnings": len(warnings),
        },
        "warnings": warnings,
    }


def render_js(pack_doc: dict) -> str:
    payload: dict = {
        "schemaVersion": 1,
        "categories": pack_doc["categories"],
        "finals": pack_doc["finals"],
    }
    if pack_doc.get("categoryExtras"):
        payload["categoryExtras"] = pack_doc["categoryExtras"]
    raw_json = json.dumps(payload, ensure_ascii=True, separators=(",", ":"))
    assert_ascii(raw_json, "rendered_js_payload")
    return (
        '"use strict";\n'
        "/* Auto-generated by tools/build_daypardy_pack.py from validated trivia batches. */\n"
        "(function(g){\n"
        f"  const PACK = {raw_json};\n"
        "  g.DAYAMP_DAYPARDY_PACK = PACK;\n"
        '  if(typeof module === "object" && module && module.exports) module.exports = PACK;\n'
        '})(typeof globalThis !== "undefined" ? globalThis : this);\n'
    )


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Build and validate DayAmp vendor/daypardy-pack.js")
    ap.add_argument("--in", dest="inputs", nargs="*", default=[], help="Input batch JSON files")
    ap.add_argument("--base-pack", default="", help="Optional existing vendor/daypardy-pack.js to extend")
    ap.add_argument("--depth-in", nargs="*", default=[], help="Optional depth expansion JSON files")
    ap.add_argument("--builtin-source", default="", help="Optional src/js/party-games.js to guard built-in clue duplicates")
    ap.add_argument("--min-per-tier", type=int, default=1, help="Minimum clues per dollar tier across all categories")
    ap.add_argument("--overrides", default="", help="Optional overrides JSON file")
    ap.add_argument("--validated-out", required=True, help="Output validated JSON summary")
    ap.add_argument("--js-out", required=True, help="Output vendor/daypardy-pack.js path")
    ap.add_argument("--normalize-ascii", action="store_true", help="Map smart quotes/dashes to plain ASCII")
    ap.add_argument("--strict-warnings", action="store_true", help="Fail if any answer-leak or empty-accept warnings exist")
    args = ap.parse_args(argv)

    input_paths = [Path(p) for p in args.inputs]
    depth_paths = [Path(p) for p in args.depth_in]
    base_pack_path = Path(args.base_pack) if args.base_pack else None
    builtin_source_path = Path(args.builtin_source) if args.builtin_source else None
    overrides_path = Path(args.overrides) if args.overrides else None
    if not input_paths and base_pack_path is None:
        ap.error("Provide --in and/or --base-pack")
    doc = build_pack(
        input_paths,
        overrides_path=overrides_path,
        normalize_ascii=args.normalize_ascii,
        base_pack_path=base_pack_path,
        depth_paths=depth_paths,
        builtin_source_path=builtin_source_path,
        min_per_tier=args.min_per_tier,
    )
    if args.strict_warnings and doc["warnings"]:
        for w in doc["warnings"]:
            print(f"WARNING: {w}", file=sys.stderr)
        return 2

    val_path = Path(args.validated_out)
    val_path.parent.mkdir(parents=True, exist_ok=True)
    val_text = json.dumps(doc, ensure_ascii=True, indent=2) + "\n"
    val_path.write_text(val_text, encoding="ascii")

    js_path = Path(args.js_out)
    js_path.parent.mkdir(parents=True, exist_ok=True)
    js_text = render_js(doc)
    js_path.write_text(js_text, encoding="ascii")

    print(json.dumps(doc["stats"], indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
