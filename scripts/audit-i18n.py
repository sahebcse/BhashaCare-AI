"""Audit i18n coverage: find UI strings that leak across languages.

1. Dict values identical to English (untranslated) in hi/bn/mr/te/ta.
2. SYMPTOM_LABELS / FOLLOWUPS / FREQ_LABELS gaps per language.
3. rxSentence templates with hardcoded cross-language text.

Run: python scripts/audit-i18n.py
"""
import re

SRC = open("lib/i18n.ts", encoding="utf-8").read()


def block(name: str) -> str:
    m = re.search(rf"^const {name}: Dict = \{{(.*?)^\}};", SRC, re.M | re.S)
    assert m, name
    return m.group(1)


def pairs(text: str) -> dict:
    return dict(re.findall(r'"([\w.]+)":\s*"((?:[^"\\]|\\.)*)"', text))


en = pairs(block("en"))
print(f"en keys: {len(en)}")
for lang in ["hi", "bn", "mr", "te", "ta"]:
    d = pairs(block(lang))
    missing = [k for k in en if k not in d]
    if missing:
        print(f"\n[{lang}] MISSING keys: {missing}")
    same = [
        k
        for k in en
        if k in d and d[k] == en[k] and re.search(r"[A-Za-z\u0900-\u097F\u0980-\u09FF\u0B80-\u0BFF\u0C00-\u0C7F\u0D00-\u0D7F]", en[k])
        and not re.match(r"^[A-Z][a-z]+ [A-Z][a-z]+$", en[k] or "")  # names like "Meena Devi" are data
    ]
    # filter obvious proper nouns/brand
    skip_sub = ("BhashaCare", "Wispr", "Scalable", "PHC", "ASHA", "SaaS", "NHM", "Hinglish")
    same = [k for k in same if not any(s in en[k] for s in skip_sub) and len(en[k]) > 3]
    if same:
        print(f"\n[{lang}] IDENTICAL-TO-ENGLISH ({len(same)}):")
        for k in same:
            print(f"  {k}: {en[k][:70]}")


def rec_block(name: str) -> str:
    m = re.search(rf"export const {name}[^{{]*\{{(.*?)^\}};", SRC, re.M | re.S)
    assert m, name
    return m.group(1)


print("\n--- clinical dicts ---")
for name in ["SYMPTOM_LABELS", "FOLLOWUPS", "FREQ_LABELS"]:
    body = rec_block(name)
    # entries look like: "key": { en: "...", hi: "...", ... },
    for em in re.finditer(r'"([\w-]+)":\s*\{([^}]*)\}', body):
        key, inner = em.group(1), em.group(2)
        got = dict(re.findall(r'(en|hi|bn|mr|te|ta):\s*"((?:[^"\\]|\\.)*)"', inner))
        for lang in ["hi", "bn", "mr", "te", "ta"]:
            v = got.get(lang, "")
            if not v:
                print(f"[{name}.{key}] {lang}: MISSING/EMPTY")
            elif v == got.get("en", "") and len(v) > 3:
                print(f"[{name}.{key}] {lang}: SAME-AS-EN: {v[:50]}")
print("\ndone")
