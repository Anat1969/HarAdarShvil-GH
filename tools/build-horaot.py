#!/usr/bin/env python3
"""Turns tools/data/horaot_extract.md (a visual reading of the 20 deposited pages of the instructions)
into src/data/horaot.json: one entry per clause, with page, chapter, section path and number.
Run from the repo root:  python3 tools/build-horaot.py
Nothing is added to the text. Reader notes (marked in the extract as not from the document) are kept apart in `note`."""
import json, re, sys, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
src = (root / 'tools/data/horaot_extract.md').read_text(encoding='utf-8').splitlines()

CHAPTER = {3: "א' התכנית", 4: "ב' הגדרות", 5: "ב' הגדרות", 7: "ג' נתונים כמותיים", 8: "ד' ייעודי קרקע", 9: "ד' ייעודי קרקע", 10: "ד' ייעודי קרקע",
           11: "ה' טבלת זכויות", 12: "ו' הוראות נוספות", 13: "ו' הוראות נוספות", 14: "ו' הוראות נוספות", 15: "ו' הוראות נוספות", 16: "ו' הוראות נוספות",
           17: "ו' הוראות נוספות", 18: "ו' הוראות נוספות", 19: "ז' אופן הביצוע", 20: "ח' חתימות והצהרה"}
SKIP_PAGES = {1, 2, 6}

entries, gaps, absent = [], [], []
page, section, sub, sub2, area, chapter = 0, '', '', '', '', ''
last = None
table = None
skip_block = False
mode = 'doc'

def clean(t):
    t = t.replace('**', '')
    t = re.sub(r'\s*\[(?:הטקסט |המשך |כותרת בתחתית )?(?:העמוד|בעמוד|עמוד)[^\]]*\]', '', t)
    return re.sub(r'\s+', ' ', t).strip()

def add(kind, text='', no='', head='', **kw):
    global last
    e = {'id': f'p{page}-{sum(1 for x in entries if x["page"] == page) + 1}', 'page': page, 'chapter': CHAPTER.get(page, ''),
         'path': [p.strip() for p in (area, section, sub, sub2) if p and p.strip()], 'kind': kind, 'no': no, 'head': head, 'text': text}
    e.update(kw)
    entries.append(e); last = e
    return e

REMARK = re.compile(r'^\((?:\*\*|\?\)|כך|במקור|אומת|ייתכן|הספר|המספר|ככל|הערה|מספר|ראו|קריאה)')
def split_quote(s):
    """(before, text, remark): the text between the opening quote and the closing quote that ends the line,
    or the one that precedes a reader's remark in brackets."""
    i = s.find('"')
    if i < 0: return None
    t = s.rstrip()
    if t.endswith('."') or t.endswith('"'):
        k = t.rfind('"')
        return s[:i], s[i + 1:k], ''
    if re.search(r'"\s*\.?$', t):
        k = t.rfind('"'); return s[:i], s[i + 1:k], ''
    for k in range(i + 1, len(s)):
        if s[k] == '"' and REMARK.match(s[k + 1:].strip()):
            return s[:i], s[i + 1:k], s[k + 1:].strip()
    return s[:i], s[i + 1:], ''

def note_of(tail):
    t = clean(tail).strip().rstrip('.').strip()
    if t.startswith('(') and t.endswith(')'): t = t[1:-1]
    elif t.startswith('('): t = t[1:]
    return t.strip().rstrip('?').strip() if False else t.strip()

def unquote_all(t):
    """A line with two quoted pieces ("a" / "b"): the quotes are delimiters, not part of the text."""
    t = re.sub(r'"\s*/\s*"', ' / ', t)
    t = re.sub(r'"\s+"', ' ', t)
    t = re.sub(r'"\s*,', ',', t)
    t = re.sub(r'(?<![א-ת])"|"(?![א-ת])', '', t)
    return t

def flush_table():
    global table
    if table and len(table) >= 2:
        rows = [[clean(c) for c in r.strip().strip('|').split('|')] for r in table]
        rows = [r for r in rows if not all(re.fullmatch(r'-+', c) for c in r)]
        add('table', text=' '.join(' '.join(r) for r in rows), rows=rows, head=sub or section)
    table = None

for raw in src:
    line = raw.rstrip()
    s = line.strip()
    if s.startswith('# סיכום, פערים'): flush_table(); mode = 'summary'; continue
    if mode == 'summary': continue
    m = re.match(r'^## עמוד (\d+)', s)
    if m:
        flush_table(); page = int(m.group(1)); last = None; skip_block = False
        ch = CHAPTER.get(page, '')
        if ch != chapter: chapter = ch; section = sub = sub2 = area = ''
        if page == 13: area = '2. קרקע'; section = sub = sub2 = ''
        continue
    if page in SKIP_PAGES or page == 0: continue
    if s == '---': flush_table(); skip_block = False; continue
    if s.startswith('**הערות המחלץ') or s.startswith('הערת המחלץ'): flush_table(); skip_block = True; continue
    if skip_block:
        if s.startswith('#') or s.startswith('**'): skip_block = False
        else: continue
    if not s: flush_table(); continue
    if s.startswith('|'):
        table = (table or []) + [s]; continue
    flush_table()
    if s.startswith('### ') or s.startswith('## '):
        if re.search(r'\[(?:כותרת|הטקסט)', s): continue
        h = clean(s.lstrip('# '))
        if chapter.startswith("ו'") and re.match(r'^[1-5]\. ', h): area = h; section = sub = sub2 = ''
        else: section = h; sub = sub2 = ''
        continue
    if s.startswith('#### '):
        sub = clean(s.lstrip('# ')); sub2 = ''; continue
    if s.startswith('('):
        # a reader's remark that belongs to the last clause
        if last: last.setdefault('note', []).append(note_of(s))
        continue
    if s.startswith('- ') and not re.match(r'^-\s*(?:\d+\.|[א-ת]{1,2}\.)?\s*"', s) and not re.match(r'^-\s*\*\*', s):
        # a bullet that is a field line (page 3) and not a quoted clause
        add('clause', text=clean(s[2:])); continue
    # bold heading with a quote after it, or without
    m = re.match(r'^(?:-\s*)?\*\*(.+?)\*\*\s*[:\-]?\s*(.*)$', s)
    if m and not s.startswith('"'):
        label, rest = m.group(1).strip(), m.group(2).strip()
        if rest.startswith('['): rest = ''
        q = split_quote(rest) if '"' in rest else None
        mno = re.match(r'^(\d+)\.\s*(.*)$', label)
        if q:
            pre, text, tail = q
            if re.search(r'"\s*/\s*"|"\s+"', text): text = unquote_all(text)
            lab = clean(label).rstrip(':').strip()
            sub_keep, sub2_keep = sub, sub2
            if re.fullmatch(r'\d+\.?', lab):
                text = re.sub(r'^\d+\.\s*', '', text)
                e = add('clause', text=clean(text), no=lab.rstrip('.'))
            else:
                mm = re.match(r'^(\d+(?:\.\d+)*)\.?\s+(.*)$', lab)
                sub = sub2 = ''
                e = add('clause', text=clean(text), no=mm.group(1) if mm else '', head=mm.group(2) if mm else lab)
                sub, sub2 = lab, ''   # what follows (a., b., ...) belongs under this clause
            if tail: e.setdefault('note', []).append(note_of(tail))
        else:
            if '"' not in rest and rest and not rest.startswith('('):
                add('clause', text=clean(rest), head=clean(label).rstrip(':'))
            else:
                if re.match(r'^\d+\.\s', label) or label.endswith(':') or True:
                    sub = clean(label).rstrip(':'); sub2 = ''
        continue
    # definitions: 1. **name** - "text"
    m = re.match(r'^(\d+)\.\s*\*\*(.+?)\*\*\s*-\s*(.*)$', s)
    if m:
        q = split_quote(m.group(3))
        pre, text, tail = q if q else ('', m.group(3), '')
        e = add('clause', text=clean(text), no=m.group(1), head=clean(m.group(2)))
        if tail: e.setdefault('note', []).append(note_of(tail))
        continue
    # sub-heading in bold without a colon, as a list item: - **text :**
    m = re.match(r'^-\s*\*\*(.+?)\*\*\s*$', s)
    if m:
        sub2 = clean(m.group(1)).rstrip(':').strip(); continue
    # quoted clause with an optional number prefix: 1. "..", א. "..", - א. "..", 2. א. ".."
    if '"' in s:
        q = split_quote(s)
        pre, text, tail = q
        pre = pre.strip().lstrip('-').strip().rstrip(':').strip()
        no = re.sub(r'\s+', '', pre).rstrip('.').replace('.', '')
        e = add('clause', text=clean(text), no=no)
        if tail: e.setdefault('note', []).append(note_of(tail))
        continue
    # plain line: heading if it ends with a colon, otherwise a clause
    if s.endswith(':') and len(s) < 60: sub = clean(s).rstrip(':'); sub2 = ''; continue
    if re.match(r'^[א-ת]\.\s+', s) and len(s) < 40:
        if re.match(r'^\d', sub): sub2 = clean(s).rstrip(':')
        else: sub = clean(s); sub2 = ''
        continue
    add('clause', text=clean(s))

flush_table()

# gaps and what the document does not contain, from the closing part of the extract
txt = '\n'.join(src)
g = txt.split('## אי-התאמות וליקויים במקור')[1] if '## אי-התאמות וליקויים במקור' in txt else ''
gaps = [clean(re.sub(r'^\d+\.\s*', '', l)) for l in g.splitlines() if re.match(r'^\d+\.\s', l)]
a = txt.split('## מה לא נמצא במסמך')[1].split('## אי-התאמות')[0] if '## מה לא נמצא במסמך' in txt else ''
absent = [clean(l[2:]) for l in a.splitlines() if l.startswith('- ')]

out = root / 'src/data/horaot.json'
out.write_text(json.dumps({'entries': entries, 'gaps': gaps, 'absent': absent}, ensure_ascii=False, indent=0), encoding='utf-8')
print(len(entries), 'entries,', len(gaps), 'gaps,', len(absent), 'absent ->', out)
