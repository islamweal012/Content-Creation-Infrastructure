#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يولّد صفحتي الموقع (library.html و state.html) من ملفات المكتبة.
مفيش رقم مكتوب بالإيد — كل الأعداد بتتقرا من Library/counts.md.
الاستخدام: python3 qa/python/build_site_pages.py --out /path/to/site/zad
"""
import argparse, re, html, pathlib

HEAD = """<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{title}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&display=swap">
<style>
*{{box-sizing:border-box}}
html,body{{margin:0;min-height:100%}}
body{{font-family:'Cairo','Segoe UI',Tahoma,sans-serif;background:#082a1c;background:radial-gradient(120% 80% at 50% 0%,#1b5e3f 0%,#0d3b27 55%,#082a1c 100%) fixed;color:#f6ecc9;display:flex;justify-content:center;padding:32px 16px}}
main{{width:100%;max-width:820px;min-width:0;text-align:right;overflow-wrap:anywhere}}
main ol,main ul{{max-width:100%;min-width:0}}
main p,main li,main td,main th,main blockquote,main code{{overflow-wrap:anywhere}}
main code{{max-width:100%;white-space:normal}}
main div[style*="overflow-x:auto"]{{max-width:100%;min-width:0;overflow-x:auto}}
a{{color:#e6c46b}}
h1{{font-size:30px;line-height:1.5;margin:0 0 6px;color:#e6c46b}}
h2{{font-size:22px;margin:34px 0 10px;color:#e6c46b}}
h3{{font-size:18px;margin:22px 0 8px;color:#fff6dc}}
p,li{{font-size:15px;line-height:1.9;color:#f2e9cf}}
code{{background:rgba(0,0,0,.35);padding:1px 6px;border-radius:6px;font-size:13px;direction:ltr;display:inline-block;unicode-bidi:isolate}}
hr{{border:0;border-top:1px solid rgba(217,180,90,.35);margin:26px 0}}
blockquote{{margin:14px 0;padding:10px 14px;border-right:3px solid #d9b45a;background:rgba(0,0,0,.22);border-radius:8px}}
table{{border-collapse:collapse;width:100%;min-width:520px;font-size:14px}}
main table th:first-child,main table td:first-child{{min-width:72px}}
main table th:first-child{{white-space:nowrap}}
th,td{{border:1px solid rgba(217,180,90,.3);padding:8px 10px;text-align:right;vertical-align:top;line-height:1.7}}
th{{background:rgba(217,180,90,.14);color:#fff6dc}}
.top{{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:18px;font-size:14px}}
.card{{background:rgba(255,255,255,.06);border:1px solid rgba(217,180,90,.35);border-radius:16px;padding:16px;margin-bottom:14px}}
.meta{{font-size:13px;color:#cfe3d6;line-height:1.8;margin:0 0 10px}}
.nums{{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:16px 0}}
.nums div{{background:rgba(0,0,0,.25);border:1px solid rgba(217,180,90,.3);border-radius:12px;padding:12px}}
.nums b{{display:block;font-size:24px;color:#fff6dc}}
.nums span{{font-size:13px;color:#cfe3d6}}
</style>
</head>
<body>
<main>
<div class="top"><a href="index.html">زاد في دقيقة</a><a href="state.html">فين إحنا دلوقتي</a><a href="library.html">المكتبة</a></div>
"""

TAIL = """</main>
</body>
</html>
"""

def esc(s):
    return html.escape(s, quote=False)

def inline(s):
    s = esc(s)
    s = re.sub(r'`([^`]+)`', lambda m: '<code>' + m.group(1).replace(r'\|', '|') + '</code>', s)
    s = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', s)
    s = re.sub(r'~~([^~]+)~~', r'<del>\1</del>', s)
    return s

def inline_table(s):
    """Escape a rendered pipe so it stays cell text, not a delimiter."""
    return inline(s).replace('|', '&#124;')


def split_table_row(line):
    """Split a Markdown table row without treating pipes inside code spans as separators."""
    line = line.strip()
    if line.startswith('|'):
        line = line[1:]
    if line.endswith('|'):
        line = line[:-1]
    cells, buf, code_ticks = [], [], 0
    i = 0
    while i < len(line):
        if line[i] == '`':
            j = i
            while j < len(line) and line[j] == '`':
                j += 1
            run = j - i
            if code_ticks == 0:
                code_ticks = run
            elif run == code_ticks:
                code_ticks = 0
            buf.append(line[i:j])
            i = j
            continue
        if line[i] == '\\' and i + 1 < len(line) and line[i + 1] == '|' and code_ticks == 0:
            buf.append('|')
            i += 2
            continue
        if line[i] == '|' and code_ticks == 0:
            cells.append(''.join(buf).strip())
            buf = []
        else:
            buf.append(line[i])
        i += 1
    cells.append(''.join(buf).strip())
    return cells


def md_to_html(md):
    out, i, lines = [], 0, md.split('\n')
    while i < len(lines):
        ln = lines[i]
        s = ln.strip()
        if not s:
            i += 1; continue
        if s.startswith('### '):
            out.append(f'<h3>{inline(s[4:])}</h3>'); i += 1; continue
        if s.startswith('## '):
            out.append(f'<h2>{inline(s[3:])}</h2>'); i += 1; continue
        if s.startswith('# '):
            out.append(f'<h2>{inline(s[2:])}</h2>'); i += 1; continue
        if re.fullmatch(r'-{3,}', s):
            out.append('<hr>'); i += 1; continue
        if s.startswith('>'):
            buf = []
            while i < len(lines) and lines[i].strip().startswith('>'):
                buf.append(lines[i].strip().lstrip('>').strip()); i += 1
            out.append('<blockquote>' + '<br>'.join(inline(x) for x in buf) + '</blockquote>')
            continue
        if s.startswith('|'):
            rows = []
            while i < len(lines) and lines[i].strip().startswith('|'):
                rows.append(split_table_row(lines[i])); i += 1
            if rows:
                sep = len(rows) > 1 and set(''.join(rows[1])) <= set('-: ') and rows[1]
                head = rows[0] if sep else None
                body = rows[2:] if sep else rows
                t = ['<div style="overflow-x:auto"><table>']
                if head:
                    t.append('<tr>' + ''.join(f'<th>{inline_table(c)}</th>' for c in head) + '</tr>')
                for r in body:
                    t.append('<tr>' + ''.join(f'<td>{inline_table(c)}</td>' for c in r) + '</tr>')
                t.append('</table></div>')
                out.append(''.join(t))
            continue
        m = re.match(r'^(\d+)\.\s+(.*)$', s)
        if m:
            items = []
            while i < len(lines) and re.match(r'^\d+\.\s+', lines[i].strip()):
                items.append(re.sub(r'^\d+\.\s+', '', lines[i].strip())); i += 1
            out.append('<ol>' + ''.join(f'<li>{inline(x)}</li>' for x in items) + '</ol>')
            continue
        if s.startswith('- '):
            items = []
            while i < len(lines) and lines[i].strip().startswith('- '):
                items.append(lines[i].strip()[2:]); i += 1
            out.append('<ul>' + ''.join(f'<li>{inline(x)}</li>' for x in items) + '</ul>')
            continue
        out.append(f'<p>{inline(s)}</p>'); i += 1
    return '\n'.join(out)

def read_counts(root):
    md = (root / 'Library/counts.md').read_text(encoding='utf-8')
    def grab(label):
        m = re.search(label + r'\*\* \| \*\*([٠-٩0-9]+)', md)
        return m.group(1) if m else '—'
    items = grab('بنود البوابة السارية')
    decs = grab('القرارات المسجلة')
    errs = grab('الأخطاء المسجلة')
    m = re.search(r'أصوات SFX.*?\*\*([٠-٩0-9]+) · ([٠-٩0-9]+) · ([٠-٩0-9]+) = ([٠-٩0-9]+)\*\*', md)
    sfx = m.groups() if m else ('—','—','—','—')
    # عدد المجموعات: بيتقرا من نفس ملف العدّاد — مفيش رقم مجموعات ثابت في نص الصفحة
    mg = re.search(r'جوه الـ([٠-٩0-9]+) مجموعات', md)
    groups = mg.group(1) if mg else '—'
    return items, decs, errs, sfx, groups

def experiment_items(root):
    """عدد بنود «تجربة الشكل الجديد» — بتتحسب من ملفها، ومش داخلة في عدّاد البنود."""
    f = pathlib.Path(root) / 'Library' / 'checklist-09-تجربة-الشكل-الجديد.md'
    if not f.exists():
        return None
    txt = f.read_text(encoding='utf-8')
    return len(set(re.findall(r'^(\d+)\. ', txt, flags=re.M)))

def nums_block(items, decs, errs, sfx, exp=None):
    return f"""<div class="nums">
<div><b>{items}</b><span>بند بوابة ساري</span></div>
<div><b>{decs}</b><span>قرار مسجّل</span></div>
<div><b>{errs}</b><span>خطأ في الدفتر</span></div>
<div><b>{sfx[3]}</b><span>صوت SFX ({sfx[0]} مسموح · {sfx[1]} سياقي · {sfx[2]} ممنوع)</span></div>
</div>
{f'<p class="meta">+ <b>{_ar(exp)}</b> بند <b>تجربة الشكل الجديد</b> برّه العدّ (مؤقتة على حلقتين — <code>Library/checklist-09-تجربة-الشكل-الجديد.md</code>).</p>' if exp else ''}
<p class="meta">كل الأعداد فوق مقروءة آليًا من <code>Library/counts.md</code> — مفيش رقم مكتوب بالإيد في الصفحة (قرار ٢٤٧).</p>"""

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    root = pathlib.Path(a.root); out = pathlib.Path(a.out)
    items, decs, errs, sfx, _groups = read_counts(root)

    chk = (root / 'Library/checklist.md').read_text(encoding='utf-8')
    for pf in sorted((root / 'Library').glob('checklist-*.md')):
        chk += '\n' + pf.read_text(encoding='utf-8')
    i = chk.index('# بوابة المكتبة — شيك ليست إلزامية')
    gate_md = chk[i:]
    log = (root / 'Library/decisions-log.md').read_text(encoding='utf-8')
    # آخر ١٢ قرار — الرقم والنطاق بيتحسبوا من السجل، مش مكتوبين بالإيد (٢١ ديسمبر ٢٠٢٦:
    # العنوان كان مثبّت على «٢٧٣–٢٨٦» والسجل وصل ٣٨٢، فالوصف على الصفحة كان غلط)
    _num = lambda x: int(''.join(str('٠١٢٣٤٥٦٧٨٩'.index(c)) for c in x))
    _all = []
    for r in log.split('\n'):
        m = re.match(r'^\|\s*([٠-٩]+)\s*\|', r)
        if m:
            _all.append((_num(m.group(1)), r))
    # ترتيب تنازليًا بالرقم — ترتيب الصفوف في السجل تاريخي، فآخر صف مش بالضرورة أعلى رقم
    # (قرار ٤٢٣ دخل في نص الملف فمكانش بيبان كآخر قرار على الصفحة)
    _all.sort(key=lambda t: t[0], reverse=True)
    recent_rows = [r for _, r in _all[:12]]
    _range = f'({_ar(_all[11][0])}–{_ar(_all[0][0])})' if len(_all) >= 12 else ''

    library = HEAD.format(title='المكتبة — بوابة الفحص وسجل القرارات')
    library += '<h1>مكتبة القناة</h1>\n' + nums_block(items, decs, errs, sfx, exp=experiment_items(root))
    tbl = ['| القرار | النص |', '|---|---|']
    for r in recent_rows:
        parts = split_table_row(r)
        tbl.append('| ' + parts[0] + ' | ' + parts[1] + ' |')
    library += '\n<h2>آخر ١٢ قرارًا مسجلًا</h2>\n' + md_to_html('\n'.join(tbl))
    library += '\n<h2>بوابة الفحص</h2>\n' + md_to_html(gate_md)
    library += TAIL
    (out / 'library.html').write_text(library, encoding='utf-8')

    state = HEAD.format(title='فين إحنا دلوقتي — زاد في دقيقة')
    state += '<h1>فين إحنا دلوقتي</h1>\n' + nums_block(items, decs, errs, sfx, exp=experiment_items(root))
    state += """
<div class="card"><h3>النشر</h3><p class="meta">ممنوع أي نشر أو جدولة تلقائية. النشر من اسلام نفسه بعد مراجعته (قرار ٢٨٢). Buffer مسودات فقط أو مؤجل.</p></div>
<div class="card"><h3>الراوي والصوت</h3><p class="meta">الراوي Sadaltager بتجربة على حلقتين (٢٧٧) · صوت الراوي −١٦ LUFS والماستر −١٤ LUFS (٢٧٨).</p></div>
<div class="card"><h3>الهوية</h3><p class="meta">اللوجو الرسمي <code>logo_512.png</code> بمقاس ١٥٠px أعلى المنتصف قبل الختام بس · مفيش إطار ذهبي · شريط تقدم متحرك (٢٨٣ · ٢٢٧).</p></div>
<div class="card"><h3>المؤثرات الصوتية</h3><p class="meta">SFX Kit (CC0) بتصنيف ثلاثي: ٥٩ مسموح افتراضيًا · ٧٢ سياقي · ١٩٠ ممنوع = ٣٢١ (٢٨٤).</p></div>
"""
    state += TAIL
    (out / 'state.html').write_text(state, encoding='utf-8')
    print('wrote', out / 'library.html', out / 'state.html')

# --- مزامنة صفحات مكتوبة بإيد (٢١ ديسمبر ٢٠٢٦) ---
# zad/index.html و zad/state.md مش بيتولّدوا من المولّد (بند النشر ٤٥).
# الرقم اللي فيهم بيتكتب من counts.md هنا — مفيش رقم بيتكتب بالإيد.
import re as _re
from pathlib import Path as _Path
_AR = '٠١٢٣٤٥٦٧٨٩'
def _ar(n):
    return ''.join(_AR[int(d)] for d in str(n))

# (ملف، نمط، مجموعات الاستبدال) — كل نمط بيستهدف رقم واحد بس
PAGE_RULES = [
    ('zad/index.html', r'(بوابة الفحص \()([٠-٩]+)( بند ساري)', 2, 'items'),
    ('zad/index.html', r'(وسجل الأخطاء \()([٠-٩]+)(\))', 2, 'errs'),
    ('zad/index.html', r'(<td>)([٠-٩]+)( بند ساري في [٠-٩]+ مجموعات)', 2, 'items'),
    ('zad/index.html', r'(<td>[٠-٩]+ بند ساري في )([٠-٩]+)( مجموعات)', 2, 'groups'),
    ('zad/index.html', r'(<td>الأخطاء المسجلة</td><td>)([٠-٩]+)( في)', 2, 'errs'),
    ('zad/state.md', r'(بوابة الفحص \()([٠-٩]+)( بند ساري)', 2, 'items'),
    ('zad/state.md', r'(وسجل الأخطاء \()([٠-٩]+)(:)', 2, 'errs'),
    ('zad/state.md', r'(\| بنود بوابة المكتبة \| )([٠-٩]+)( بند ساري)', 2, 'items'),
    ('zad/state.md', r'(\| بنود بوابة المكتبة \| [٠-٩]+ بند ساري في )([٠-٩]+)( مجموعات)', 2, 'groups'),
    ('zad/state.md', r'(\| الأخطاء المسجلة \| [٠-٩]+ في )([٠-٩]+)( مجموعات)', 2, 'groups'),
    ('zad/state.md', r'(\| الأخطاء المسجلة \| )([٠-٩]+)( في)', 2, 'errs'),
    # عدّادات مكتوبة بإيد في صفحتين تانيين — كانت بتفضل قديمة بعد أي بند جديد
    ('zad/state.html', r'(<div><b>)([٠-٩]+)(</b><span>بند بوابة ساري</span></div>)', 2, 'items'),
    ('zad/state.html', r'(<div><b>)([٠-٩]+)(</b><span>خطأ في الدفتر</span></div>)', 2, 'errs'),
    ('zad/library.html', r'(<div><b>)([٠-٩]+)(</b><span>بند بوابة ساري</span></div>)', 2, 'items'),
    # عدّاد القرارات — كان بره التزامن والفحص خالص، ففضل ٣٦٤ والصفحة المنشورة بقت تكذب (٢١ ديسمبر ٢٠٢٦)
    ('zad/library.html', r'(<div><b>)([٠-٩]+)(</b><span>قرار مسجّل</span></div>)', 2, 'decs'),
    ('zad/state.html', r'(<div><b>)([٠-٩]+)(</b><span>قرار مسجّل</span></div>)', 2, 'decs'),
    ('zad/library.html', r'(العدد الحالي: )([٠-٩]+)( بند ساري)', 2, 'items'),
    ('zad/library.html', r'(العدد الحالي: [٠-٩]+ بند ساري في )([٠-٩]+)( مجموعات)', 2, 'groups'),
    ('zad/index.html', r'(<td>الأخطاء المسجلة</td><td>[٠-٩]+ في )([٠-٩]+)( مجموعات)', 2, 'groups'),
    # سطر المكتبة في الصفحة الرئيسية — كان مكتوب بالإيد «بوابة ١١٣ بند وسجل ٨٤ خطأ»
    # من ١١ ديسمبر، ومطابقش أي نمط هنا فالفضل لايف لحد ٢٦ ديسمبر ٢٠٢٦ (٢٦ ديسمبر ٢٠٢٦)
    ('zad/index.html', r'(<span class="handle">بوابة )([٠-٩]+)( بند وسجل [٠-٩]+ خطأ</span>)', 2, 'items'),
    ('zad/index.html', r'(<span class="handle">بوابة [٠-٩]+ بند وسجل )([٠-٩]+)( خطأ</span>)', 2, 'errs'),
]

AUDIT_RULES = [
    # أشكال «إجمالي» بس — أي رقم فيها مكتوب بإيد لازم يطلع من counts.md.
    # أعداد المجموعات الجزئية («المجموعة فيها ٢٢ بند») مش إجمالي، فمش بتتفحص هنا.
    (r'<b>([\u0660-\u0669]{2,5})</b><span>بند بوابة ساري', 'items'),
    (r'<b>([\u0660-\u0669]{2,5})</b><span>قرار مسجّل', 'decs'),
    (r'<b>([\u0660-\u0669]{2,5})</b><span>خطأ', 'errs'),
    (r'بوابة الفحص[^\u0660-\u0669]{0,30}\(([\u0660-\u0669]{2,5})', 'items'),
    (r'بنود بوابة المكتبة[^\u0660-\u0669]{0,30}([\u0660-\u0669]{2,5})', 'items'),
    (r'العدد الحالي:\s*([\u0660-\u0669]{2,5})\s*بند ساري', 'items'),
    (r'بند ساري في ([\u0660-\u0669]{1,3}) مجموعات', 'groups'),
    (r'الأخطاء المسجلة[^\u0660-\u0669]{0,40}([\u0660-\u0669]{2,5})', 'errs'),
    (r'سجل الأخطاء[^\u0660-\u0669]{0,20}\(([\u0660-\u0669]{2,5})', 'errs'),
    # سطر المكتبة في index.html — كان بره الفحص خالص
    (r'<span class="handle">بوابة ([\u0660-\u0669]{2,5}) بند وسجل', 'items'),
    (r'<span class="handle">بوابة [\u0660-\u0669]{2,5} بند وسجل ([\u0660-\u0669]{2,5}) خطأ', 'errs'),
]


def audit_pages(root, items, decs, errs, groups):
    """يفحص كل صفحات الموقع: أي رقم عدّاد مكتوب بإيد لازم يتطابق مع counts.md."""
    root = _Path(root)
    want = {'items': _ar(items), 'decs': _ar(decs), 'errs': _ar(errs), 'groups': _ar(groups)}
    bad, seen = [], 0
    for f in sorted(list(root.rglob('*.html')) + list(root.rglob('*.md'))):
        if '.git' in f.parts:
            continue
        try:
            txt = f.read_text(encoding='utf-8')
        except Exception:
            continue
        for pat, key in AUDIT_RULES:
            for m in _re.finditer(pat, txt):
                seen += 1
                if m.group(1) != want[key]:
                    bad.append(f'{f.relative_to(root)}: {key} = {m.group(1)} (الصح {want[key]})')
    if bad:
        print('audit_pages: FAIL — أرقام في الصفحات مش من العدّاد:')
        for b in sorted(set(bad)):
            print('  ' + b)
        return False
    print(f'audit_pages: ok — {seen} رقم، كلهم من العدّاد')
    return True


def sync_pages(root, items, decs, errs, groups, check=False):
    """يكتب أرقام العدّاد في الصفحتين المكتوبتين بإيد. check=True: يفشل لو مش مطابق."""
    root = _Path(root)
    want = {'items': _ar(items), 'decs': _ar(decs), 'errs': _ar(errs), 'groups': _ar(groups)}
    changed, drift = [], []
    for rel, pat, grp, key in PAGE_RULES:
        f = root / rel
        if not f.exists():
            continue
        txt = f.read_text(encoding='utf-8')
        def sub(m):
            if m.group(grp) == want[key]:
                return m.group(0)
            drift.append(f'{rel}: {key} = {m.group(grp)} → {want[key]}')
            return m.group(1) + want[key] + m.group(3)
        new = _re.sub(pat, sub, txt)
        if new != txt and not check:
            f.write_text(new, encoding='utf-8')
            changed.append(rel)
    if drift:
        print(('مطابقة؟ ' if check else 'اتصلحت: ') + ' · '.join(sorted(set(drift))))
    return drift

if __name__ == '__main__':
    import sys as _sys
    argv = _sys.argv[1:]
    if '--sync-pages' in argv or '--check-pages' in argv:
        check = '--check-pages' in argv
        flag = '--check-pages' if check else '--sync-pages'
        pages_root = _Path(argv[argv.index(flag) + 1])
        root = _Path(__file__).resolve().parents[2]
        items, decs, errs, sfx, groups = read_counts(root)
        d = sync_pages(pages_root, items, decs, errs, groups, check=check)
        audited = audit_pages(pages_root, items, decs, errs, groups)
        if check and d:
            print('sync_pages: FAIL — الصفحات فيها أرقام مش من counts.md')
            _sys.exit(1)
        if not audited:
            _sys.exit(1)
        print(f'sync_pages: ok — {items} بند · {decs} قرار · {errs} خطأ · {groups} مجموعات')
        _sys.exit(0)
    main()
