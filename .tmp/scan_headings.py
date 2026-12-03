import re, sys, pymupdf
doc = pymupdf.open(r"D:\Personal_Knowledge\School_Work\Projects\stage academique\projets\Archive_numerique\Draft rapport de stage.pdf")
pat_head = re.compile(r"^\s*(IV\.\d+(?:\.\d+)*\.?)\s+(.{0,90})")
keys = ("mod\u00e8le de donn", "mcd", "mld", "mld relationnel", "sql", "d1", "r2", "classe", "entit", "relation", "diagramme de classe", "dictionnaire")
for i, page in enumerate(doc, 1):
    t = page.get_text("text")
    for line in t.splitlines():
        m = pat_head.match(line)
        if m and m.group(2).strip():
            print(f"p{i:02d} HEAD {m.group(0).strip()[:95]}")
    low = t.lower()
    hits = [k for k in keys if k in low]
    if hits:
        print(f"p{i:02d} KEYS {','.join(hits)}")
