# -*- coding: utf-8 -*-
import subprocess, sys, os, re
sys.path.insert(0, os.path.dirname(__file__))
from data import E, PLAT, url, HINTS
from data2 import N, C, UP, CANCEL, WIP, TEAM, NEED, SOURCES, TODAY
import json as _json
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("SIJIL_OUT_DIR", HERE)
INVENTORY = os.environ.get("SIJIL_INVENTORY", os.path.join(HERE, "channel_inventory.json"))
if os.path.exists(INVENTORY):
    YT = _json.load(open(INVENTORY, encoding="utf-8"))
else:
    print("تحذير: مفيش جرد يوتيوب في %s — قسم جرد يوتيوب هيطلع فاضي" % INVENTORY, file=sys.stderr)
    YT = {"videos": [], "channel": {}}
YT_READ = (YT.get("_read_at") or "").split("(")[0].strip() or "مفيش جرد"
YTMAP = {
 "5kdPvo7pNkA":"E47","AuI7fs73AWw":"E46","c7V0H7y9kN4":"E45","kPmdQdCzKK4":"E44",
 "ACENmvFZcOM":"E43","I5C4GOEOHL4":"E41","f5ioDeRmdJU":"E40","0rfH4oKgX2E":"E42",
 "_jgttCs4_h0":"E39","9yfpI9CYOrU":"E38","2wzvQ4kt4mQ":"E37","h-8_1ltc1eE":"E35",
 "uIUwuK11b_c":"E34","qi0ll5PNKXM":"E32","U8IQ94-p3yo":"E30","GUK4x_hA6Fk":"E29",
 "XKlB2EtUVr0":"E28","omdT9r8wdug":"E27","67m6ppKMI5w":"E26","IMHyynBc7V4":"E25",
 "9j2SjNq-ntU":"E24","0BzMmHWiUWg":"E22","59mkfFW3rl0":"E21","to9bks9uVAg":"E08",
 "SeCe2KvO_qM":"E07","FDrT6bGGLg4":"E51","hQ2wLq_5oeg":"E09","2mjc4FFBnNw":"E52",
 "BfD5oxG8Jn8":"E53","iJleIVtSUnY":"E49","U1Dex4poesw":"E50","6QWC5Jb1_fw":"E48",
}
def _clean(v):
    for k in ("title",):
        v[k] = v[k].replace("ﷺ", "(صلى الله عليه وسلم)")
    pt = v.get("publish_time", "")
    if "،" in pt:
        v["publish_time"] = pt.split("،")[-1].strip()
    return v

YT["videos"] = [_clean(v) for v in YT["videos"]]
YTVIEWS = {}   # eid -> (views, likes, status)
for v in YT["videos"]:
    eid = YTMAP.get(v["video_id"])
    if eid and eid not in YTVIEWS:
        YTVIEWS[eid] = v

YT_SRC = (YT.get("_source") or "يوتيوب ستوديو")
YT_STATUS = {}
for _v in YT["videos"]:
    _s = _v.get("status") or "غير معروف"
    YT_STATUS[_s] = YT_STATUS.get(_s, 0) + 1

AR = "٠١٢٣٤٥٦٧٨٩"
def ar(s):
    s = str(s)
    out = []
    for ch in s:
        if ch.isdigit(): out.append(AR[int(ch)])
        else: out.append(ch)
    res = "".join(out).replace("،", "،\u200f")
    res = re.sub(r"(?<=[٠-٩])\.(?=[٠-٩])", "٫", res)
    return res.replace("%", "٪")

MONTHS = {"11":"نوفمبر","12":"ديسمبر","01":"يناير"}
def d(iso):
    if iso.startswith("قبل "):
        return "قبل " + d(iso[4:])
    parts = iso.split("-")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        return ar(iso)
    y,m,dd = parts
    return ar(int(dd)) + " " + MONTHS.get(m,m) + " " + ar(y)
def t(hhmm):
    if not hhmm or ":" not in hhmm:
        return "مفيش وصول"
    h,m = hhmm.split(":")
    h=int(h); ap = "ص" if h<12 else "م"
    h12 = h%12
    if h12==0: h12=12
    return ar(h12)+":"+ar(m.zfill(2))+" "+ap

byid = {e[0]: e for e in E}
def name(eid): return byid[eid][1]

def esc(s): return (s or "").replace("&","&amp;").replace("<","&lt;").replace(">","&gt;")

CSS = """
@page { size: A4; margin: 16mm 12mm 18mm 12mm;
  @bottom-center { content: counter(page) " / " counter(pages); direction:ltr; font-family:'DejaVu Sans'; font-size:8.5pt; color:#666; }
  @bottom-right { content: "سجل النشر — زاد في دقيقة"; font-family:'Noto Naskh Arabic'; font-size:8pt; color:#666; }
  @bottom-left { content: "24 ديسمبر 2026"; font-family:'Noto Naskh Arabic'; font-size:8pt; color:#666; }
}
body { font-family: 'Noto Naskh Arabic'; font-size: 11.5pt; color:#1b1b1b; line-height:1.55; }
h1 { font-family:'Noto Kufi Arabic'; font-size:26pt; color:#0f3d2e; margin:0 0 4mm 0; }
h2 { font-family:'Noto Kufi Arabic'; font-size:16pt; color:#0f3d2e; border-bottom:2.5px solid #C9A227;
     padding-bottom:2mm; margin:0 0 4mm 0; page-break-after:avoid; }
h3 { font-family:'Noto Kufi Arabic'; font-size:12.5pt; color:#14503b; margin:6mm 0 2mm 0; page-break-after:avoid; }
p { margin:0 0 3mm 0; text-align:justify; }
table { width:100%; border-collapse:collapse; margin:0 0 4mm 0; font-size:9.8pt; }
th { background:#0f3d2e; color:#fff; font-family:'Noto Kufi Arabic'; font-size:9pt; padding:2mm 1.5mm; }
td { border-bottom:0.6px solid #cfd8d3; padding:1.6mm 1.5mm; vertical-align:top; }
tr:nth-child(even) td { background:#f6f8f6; }
thead { display:table-header-group; }
tr { page-break-inside:avoid; }
.sec { page-break-before:always; }
.n { font-family:'Noto Kufi Arabic'; font-size:9pt; }
.url { direction:ltr; text-align:left; font-family:'DejaVu Sans'; font-size:8pt; color:#0b4a6f; word-wrap:break-word; }
.mono { direction:ltr; text-align:left; font-family:'DejaVu Sans'; font-size:8.5pt; }
.muted { color:#555; font-size:9.5pt; }
.box { border:1px solid #C9A227; background:#fbf8ee; padding:3mm 4mm; margin:0 0 4mm 0; }
.cover { text-align:center; padding-top:40mm; }
.cover .sub { font-family:'Noto Kufi Arabic'; font-size:13pt; color:#14503b; margin-bottom:2mm; }
.cover .meta { font-size:11pt; color:#333; margin-top:14mm; line-height:2; }
.toc td { border-bottom:0.6px dotted #bbb; }
.toc a { text-decoration:none; color:#1b1b1b; }
.toc a.pgn::after { content: target-counter(attr(href), page); font-family:'DejaVu Sans'; font-size:10.5pt; color:#0f3d2e; }
.toc td.pg { text-align:left; width:18mm; border-bottom:0.6px dotted #bbb; }
.toc td { padding:2mm 1mm; }
.k { color:#0f3d2e; font-weight:bold; }
.small { font-size:9pt; }
.tight td { padding:1.0mm 1.2mm; font-size:8.4pt; }
.tight th { font-size:8.4pt; padding:1.4mm 1.2mm; }
"""

def splitw(s):
    if "،" in s:
        a, b = s.split("،", 1)
        b = b.strip()
        if ":" in b:
            return a.strip(), b
    return s, ""

def table(headers, rows, cls=""):
    h = "".join("<th>%s</th>" % x for x in headers)
    body = ""
    for r in rows:
        cells = []
        for c in r:
            if isinstance(c, tuple):
                cls, val = c[1], c[0]
                cells.append("<td class=\"%s\">%s</td>" % (cls, val))
            else:
                cells.append("<td>%s</td>" % ar(c))
        body += "<tr>" + "".join(cells) + "</tr>"
    return "<table class=\"%s\"><thead><tr>%s</tr></thead><tbody>%s</tbody></table>" % (cls, h, body)

SECTIONS = []  # (id, title, html)

def sec(sid, title, html):
    SECTIONS.append((sid, title, html))

# ---------- cover
COVER = """
<div class="cover">
<div class="sub">قناة «زاد في دقيقة» — تيك توك · يوتيوب · إنستجرام · فيسبوك</div>
<h1>سجل النشر الشامل</h1>
<div class="sub">كل فيديو اتنشر · على أنهي منصة · بالأرقام المسجلة ووقت قراءتها</div>
<div class="meta">
من إعداد: مساعد اسلام وائل حسن<br>
تاريخ الإصدار: ٢٤ ديسمبر ٢٠٢٦ — ٦:٠٠ م بتوقيت القاهرة<br>
آخر قراءة للمصادر: ٢٤ ديسمبر ٢٠٢٦، ٦:٠٠ م (جرد يوتيوب: ٢٢ ديسمبر ٢٠٢٦، ١٢:٢٨ م)<br>
</div>
</div>
"""

# ---------- intro / methodology
intro = """
<h2>قبل ما تقرا: الملف ده بيقول إيه ومش بيقول إيه</h2>
<p>الملف ده سجل نشر القناة من أول فيديو اتسجل لينك له (27 نوفمبر 2026) لحد 24 ديسمبر 2026، مع الجدول القادم واللي شغالين عليه دلوقتي.</p>
<div class="box">
<p><span class="k">قاعدة الأرقام:</span> كل رقم في الملف جنبه <b>وقت قراءته</b> و<b>مصدره</b>. أي رقم مش مقروء ومش مسجل مكتوب <b>«مفيش وصول»</b> — مفيش صفر ومفيش تقدير. القراءة الوحيدة اللي قيمتها صفر مكتوب جنبها «قراءة فعلية» عشان تفرقها عن خانة «مفيش وصول».</p>
<p><span class="k">قاعدة اللينكات:</span> اللينك مكتوب بس لو موجود في السجل. خانة فاضية أو «—» معناها <b>مفيش لينك مسجل</b>، مش معناها إن الفيديو مش منشور.</p>
<p><span class="k">المصادر:</span> ريبو <span class="mono">Content-Creation-Infrastructure</span> و<span class="mono">zad-fi-daqqa</span> ولوحة <span class="mono">zad-mission-control</span> (قراءة فقط، من غير أي دفع)، وسجل محادثة اسلام مع الوكيل (109 رسالة فيها روابط نشر)، وذاكرة العمل. مفيش دخول على أي حساب من منصات القناة ولا تسجيل دخول.</p>
</div>
<h3>النسخة دي</h3>
<p>نسخة ٢٤ ديسمبر ٢٠٢٦ — فيها أربع تصحيحات طلبها اسلام ٢٢ ديسمبر: عدّ حالات يوتيوب (٢٦ علني · ٧ خاص · ١ غير مُدرج)، وشيل العمود N الفاضي من شيت «جدول النشر» في الإكسل، وتحديث «الجدول القادم» و«قيد التنفيذ» و«الفريق»، والفترة المغطاة بقت لحد ٢٤ ديسمبر. أرقام يوتيوب من جرد ٢٢ ديسمبر ١٢:٢٨ م وفضلت بتاريخ قراءتها.</p>
<h3>فجوة معروفة في السجل</h3>
<p>من 26 نوفمبر لحد 27 نوفمبر 2026 الحساب كان فيه 8 فيديوهات على تيك توك (من تحليل الحساب يوم 27 نوفمبر، 9:36 م)، والنشر وقتها كان يدوي من اسلام. أسماء ولينكات الفيديوهات دي مش مسجلة، فمش داخلة في الجدول كصفوف منفصلة — دخلت في قسم «فجوات السجل».</p>
"""
sec("intro", "قبل ما تقرا: الملف ده بيقول إيه ومش بيقول إيه", intro)

# ---------- channel summary
rows = [[ar(i+1), r[0], r[1], r[2], splitw(r[3])[0], splitw(r[3])[1], r[4]] for i,r in enumerate(C)]
sec("ch", "ملخص أرقام القناة على كل منصة",
    "<h2>ملخص أرقام القناة على كل منصة</h2>"
    "<p>كل صف قراءة مسجلة في وقتها. الأرقام دي إجماليات القناة، مش لكل فيديو.</p>"
    + table(["#","المنصة","المؤشر","القيمة","تاريخ القراءة","وقت القراءة","المصدر"], rows, "n"))

# ---------- publishing table
rows = []
for i,e in enumerate(E):
    eid,nm,dt,tm,st,yt,tt,ig,fb,note = e
    cells = [ar(i+1), nm, d(dt), t(tm)]
    for v in (yt,tt,ig,fb):
        cells.append("●" if v else "—")
    cells += [st, note]
    rows.append(cells)
sec("pub", "جدول النشر — كل فيديو على كل منصة",
    "<h2>جدول النشر — كل فيديو على كل منصة</h2>"
    "<p class=\"small\"><b>●</b> لينك مسجل · <b>—</b> مفيش لينك مسجل في السجل (مش معناها إن الفيديو مش منشور). التوقيتات بتوقيت القاهرة. الترتيب زمني.</p>"
    + table(["#","الفيديو","التاريخ","الساعة","يوتيوب","تيك توك","إنستجرام","فيسبوك","الحالة","ملاحظة"], rows, "small"))

# ---------- links
rows = []
cnt = 0
for e in E:
    eid,nm,dt,tm,st,yt,tt,ig,fb,note = e
    for p,v in (("yt",yt),("tt",tt),("ig",ig),("fb",fb)):
        if v:
            cnt += 1
            rows.append([ar(cnt), nm, d(dt), dict(PLAT)[p], (url(p,v),"url")])
sec("links", "روابط النشر — لينك لكل منصة",
    "<h2>روابط النشر — لينك لكل منصة</h2>"
    "<p>%s لينك مسجل في السجل. أي فيديو مش في الجدول ده معناه إن لينكه مش مسجل عندنا (شوف قسم «فجوات السجل»).</p>" % ar(cnt)
    + table(["#","الفيديو","التاريخ","المنصة","الرابط"], rows, "small"))


# ---------- coverage (نظرة سريعة)
last = {}
for r in N:
    if r[2] == "مشاهدات":
        last[(r[0], r[1])] = (r[3], r[4])
rows = []
for e in E:
    eid,nm,dt,tm,st,yt,tt,ig,fb,note = e
    cells = [nm]
    for key, ar_name, v in (("يوتيوب","يوتيوب",yt),("تيك توك","تيك توك",tt),("إنستجرام","إنستجرام",ig),("فيسبوك","فيسبوك",fb)):
        if key == "يوتيوب" and v:
            if eid in YTVIEWS:
                cells.append("%s مشاهدة (جرد %s)" % (YTVIEWS[eid]["views"], YT_READ))
            else:
                cells.append("مش في جرد %s" % YT_READ)
            continue
        if (eid, key) in last:
            val, when = last[(eid, key)]
            cells.append("%s مشاهدة (%s)" % (val, when.split("،")[0]))
        elif v or key in [{"yt":"يوتيوب","tt":"تيك توك","ig":"إنستجرام","fb":"فيسبوك"}[c] for c in HINTS.get(eid, [])]:
            cells.append("مفيش وصول")
        else:
            cells.append("—")
    rows.append(cells)
sec("cov", "الأرقام لكل فيديو — نظرة سريعة",
    "<h2>الأرقام لكل فيديو — نظرة سريعة</h2>"
    "<p>الخانة بتعرض <b>آخر قراءة مسجلة للمشاهدات</b> وتاريخها. <b>«مفيش وصول»</b> معناها الفيديو منشور على المنصة لكن مفيش قراءة مسجلة عندنا — مش معناها صفر. <b>«—»</b> معناها مش منشور على المنصة دي في السجل.</p>"
    + table(["الفيديو","يوتيوب","تيك توك","إنستجرام","فيسبوك"], rows, "small"))

# ---------- numbers
rows = []
for i,r in enumerate(N):
    rows.append([ar(i+1), name(r[0]), r[1], r[2], r[3], splitw(r[4])[0], splitw(r[4])[1], r[5]])
sec("nums", "الأرقام — كل قراءة مسجلة ووقتها",
    "<h2>الأرقام — كل قراءة مسجلة ووقتها</h2>"
    "<p>دي كل القراءات المسجلة في سجلنا لكل فيديو <b>ما عدا يوتيوب</b> — أرقام يوتيوب كاملة (مشاهدات · لايكات · نسبة المشاهدة · مصدر الزيارات · القيود) في قسم «جرد يوتيوب الكامل» بتاريخ " + YT_READ + ". اللي مش موجود هنا <b>مش معناه صفر</b> — معناه مفيش قراءة مسجلة (شوف قسم «اللي محتاج وصول»).</p>"
    + table(["#","الفيديو","المنصة","المؤشر","القيمة","تاريخ القراءة","وقت القراءة","المصدر"], rows, "small"))


def yt_rows(fields):
    out = []
    for i, v in enumerate(YT["videos"], 1):
        row = [ar(i)]
        for f in fields:
            val = v.get(f, "")
            row.append(val if f == "title" else val)
        out.append(row)
    return out

rows = []
for i, v in enumerate(YT["videos"], 1):
    rows.append([ar(i), v["title"], v.get("status",""), v.get("publish_date",""), v.get("publish_time",""), v.get("duration",""), v.get("views",""), v.get("likes","")])
rows2 = []
for i, v in enumerate(YT["videos"], 1):
    rows2.append([ar(i), v["title"][:46], v.get("avg_view_percentage","مفيش وصول"), v.get("avg_view_duration","مفيش وصول"), v.get("stayed_to_watch","مفيش وصول"), v.get("main_traffic_source","مفيش وصول"), v.get("restrictions","مفيش وصول")])
ch = YT["channel"]
sec("yt", "جرد يوتيوب الكامل — %d فيديو" % len(YT["videos"]),
    "<h2>جرد يوتيوب الكامل — %d فيديو</h2>"
    "<p>قراءة من <b>%s</b> بتاريخ <b>%s</b>. القناة: <b>%s مشترك</b> · <b>%s مشاهدة آخر ٢٨ يوم</b> · أعلى فيديو <b>%s</b>.</p>"
    "<p class=\"small\">قاعدة الجرد: أي رقم مش مقروء = «مفيش وصول». الفيديوهات اللي مشاهداتها صفر مسجلة «٠» لأنها قراءة فعلية، وخانات النسبة والمصدر عندها «مفيش وصول» مش صفر.</p>"
    % (len(YT["videos"]), YT_SRC, YT_READ, ar(ch.get("subscribers", "مفيش وصول")), ar(ch.get("views_28d", "مفيش وصول")), ch.get("top_video", "مفيش وصول"))
    + ("<p class=\"small\"><b>حالات الفيديوهات (محسوبة من الجرد نفسه):</b> %s.</p>" % (" · ".join("%s %s" % (ar(n), st) for st, n in sorted(YT_STATUS.items(), key=lambda x: -x[1])) or "مفيش جرد"))
    + "<h3>النشر والحالة والأرقام الأساسية</h3>"
    + table(["#","العنوان","الحالة","تاريخ النشر","وقت النشر","المدة","مشاهدات","لايكات"], rows, "small")
    + "<h3>تفاصيل المشاهدة والقيود</h3>"
    + table(["#","العنوان","متوسط نسبة المشاهدة","متوسط مدة المشاهدة","استمر للمشاهدة","مصدر الزيارات","القيود"], rows2, "small"))

# ---------- upcoming
rows = [[ar(i+1), r[0], splitw(r[1])[0], splitw(r[1])[1], r[2], r[3]] for i,r in enumerate(UP)]
rows2 = [[ar(i+1), r[0], r[1], r[2]] for i,r in enumerate(CANCEL)]
sec("next", "الجدول القادم — المجدول والملغي",
    "<h2>الجدول القادم — المجدول والملغي</h2>"
    "<h3>المجدول واللي مستني «انشر»</h3>"
    + table(["#","الحلقة","التاريخ","الوقت","الحالة","ملاحظة"], rows, "small tight")
    + "<h3>اللي اتلغى أو اتأجل (بأمر اسلام أو بقرار مسجل)</h3>"
    + table(["#","الحاجة","التاريخ","السبب"], rows2, "small tight")
    + "<p class=\"muted\">ملاحظة: البريف الأصلي (٢٢ ديسمبر) قال «١١:٥٩ تبقى v17»، والحالة النهاردة v31 — فاتكتبت v31.</p>")

# ---------- WIP
rows = [[ar(i+1), r[0], r[1], r[2], r[3], r[4]] for i,r in enumerate(WIP)]
rows2 = [[ar(i+1), r[0], r[1], r[2], r[3], splitw(r[4])[0], splitw(r[4])[1]] for i,r in enumerate(TEAM)]
sec("wip", "اللي شغالين عليه دلوقتي",
    "<h2>اللي شغالين عليه دلوقتي</h2>"
    "<p>حالة الفريق والحلقات من لوحة التشغيل (آخر تحديث 24 ديسمبر 2026، 9:42 ص) + الحالة المسجلة ٢٤ ديسمبر. الصفوف اللي مالهاش تحديث النهاردة مسجلة بآخر حالة معروفة عندنا.</p>"
    + table(["#","الحلقة","الفكرة","الحالة الحقيقية","مستني إيه","مين المسؤول"], rows, "small")
    + "<h3>الفريق — مين بيعمل إيه دلوقتي</h3>"
    + table(["#","الدور","شغله","الحالة","الشغل الحالي","من تاريخ","من وقت"], rows2, "small"))

# ---------- today snapshot
rows = [[ar(i+1), r[0], r[1]] for i,r in enumerate(TODAY)]
sec("today", "حالة النهاردة — ٢٤ ديسمبر ٢٠٢٦",
    "<h2>حالة النهاردة — ٢٤ ديسمبر ٢٠٢٦</h2>"
    "<p>الحالة المسجلة النهاردة زي ما هي، من غير أي إضافة. أي حاجة لسه محتاجة موافقة مكتوب عليها «مستني».</p>"
    + table(["#","البند","الحالة"], rows, "small"))

# ---------- needs
rows = [[ar(i+1), r[0], r[1], r[2], r[3]] for i,r in enumerate(NEED)]
sec("need", "اللي محتاج وصول",
    "<h2>اللي محتاج وصول</h2>"
    "<p>القسم ده بيفرق بين «مفيش رقم» و«الرقم صفر». كل صف هنا معناه إن الرقم موجود على المنصة لكن مش مقروء عندنا.</p>"
    + table(["#","الحاجة","الأرقام المطلوبة","إيه اللي محتاجه","الحالة"], rows, "small"))

# ---------- gaps
gaps = """
<h2>فجوات السجل</h2>
<ul>
<li><b>8 فيديوهات</b> على تيك توك من ٢٦ إلى ٢٧ نوفمبر ٢٠٢٦: أسماء ولينكات غير مسجلة (النشر كان يدوي من اسلام).</li>
<li>فيديوهات اتأكد نشرها لكن لينكها مش مسجل:
<ul>
<li>«قلبك تعبان» — تيك توك</li>
<li>«التوبة» — يوتيوب وتيك توك</li>
<li>«مقطع ٥ — قيام الليل» — تيك توك</li>
<li>«مقطع ٦» — تيك توك وإنستجرام</li>
<li>«الرحمة» — باقي المنصات</li>
<li>«أذكار الصباح» و«أذكار المساء» (٥ ديسمبر) — يوتيوب وتيك توك</li>
<li>«تلاوة الشرح» — يوتيوب</li>
<li>«إزاي البيت يبني الثقة» — تيك توك وفيسبوك وإنستجرام</li>
<li>«رجب ٧» — يوتيوب</li>
<li>«غض البصر» — تيك توك وفيسبوك</li>
</ul></li>
<li>فيديو «ريل إنستجرام 11 ديسمبر» و«فيديو أحمد العربي 28 نوفمبر» و«فيديو دعوي 28 نوفمبر» و«مقطع ٦»: الاسم الحقيقي مش مسجل، والاسم في الجدول وصفي.</li>
<li>«الأيام البيض» على فيسبوك نزل 8:54 م بكابشن فيه سطر تعليمات ظاهر للناس، وعلامة الـAI مش مفعّلة — مسجل هنا كمخالفة مفتوحة، والتصحيح محتاج اسلام من موبايله.</li>
</ul>
"""
sec("gaps", "فجوات السجل", gaps)

# ---------- sources
rows = [[ar(i+1), r[0], (r[1],"mono"), r[2]] for i,r in enumerate(SOURCES)]
closing = """
<h2>المصادر وإقرار الدقة</h2>
<p>كل حاجة في الملف ده اتقرأت من مصدر مكتوب في الجدول تحت، وكل رقم جنبه وقت قراءته. مفيش رقم اتكتب من الذاكرة، ومفيش تقدير، ومفيش دخول على أي حساب من منصات القناة.</p>
""" + table(["#","المصدر","الرابط/المكان","إيه اللي اتاخد منه"], rows, "small") + """
<div class="box"><p><b>ملاحظة أخيرة:</b> الأرقام بتتغير كل يوم. الملف ده صورة للسجل وقت 24 ديسمبر 2026، 6:00 م. أي قراءة أحدث من كده تتكتب في نسخة جديدة بتاريخها.</p></div>
"""
sec("src", "المصادر وإقرار الدقة", closing)

TOC_ENTRIES = [("intro","قبل ما تقرا"),("ch","ملخص أرقام القناة"),("pub","جدول النشر"),
               ("links","روابط النشر"),("cov","الأرقام لكل فيديو — نظرة سريعة"),("nums","الأرقام"),("yt","جرد يوتيوب الكامل"),("next","الجدول القادم"),
               ("wip","اللي شغالين عليه"),("today","حالة النهاردة"),("need","اللي محتاج وصول"),("gaps","فجوات السجل"),
               ("src","المصادر")]

def arify(html):
    parts = re.split(r'(<style[\s\S]*?</style>)', html)
    out = []
    for part in parts:
        if part.startswith('<style'):
            out.append(part); continue
        segs = re.split(r'(<[^>]*>)', part)
        buf = []
        for sg in segs:
            if sg.startswith('<'):
                buf.append(sg)
            else:
                st = sg.strip()
                if st.startswith('http'):
                    buf.append(sg)
                else:
                    buf.append(ar(sg))
        out.append(''.join(buf))
    return ''.join(out)

def build(pages=None):
    toc = "<div class=\"sec\"><h2>الفهرس</h2><table class=\"toc\"><tbody>"
    for i,(sid,label) in enumerate(TOC_ENTRIES):
        toc += "<tr><td><a href=\"#%s\">%s</a></td><td class=\"pg\"><a class=\"pgn\" href=\"#%s\"></a></td></tr>" % (sid, label, sid)
    toc += "</tbody></table><p class=\"muted\">أرقام الصفحات أرقام صافية. الفهرس نفسه صفحة 2.</p></div>"
    html = arify("<!doctype html><html dir=\"rtl\" lang=\"ar\"><head><meta charset=\"utf-8\"><style>%s</style></head><body>%s%s%s</body></html>" % (
        CSS, COVER, toc, "".join('<div class="sec" id="%s">%s</div>' % (sid, h) for sid,t,h in SECTIONS)))
    return html

def render(html, out):
    os.makedirs(OUT_DIR, exist_ok=True)
    p = os.path.join(OUT_DIR, "doc.html")
    open(p,"w",encoding="utf-8").write(html)
    try:
        from weasyprint import HTML
    except ImportError:
        print("weasyprint مش موجود — الرندر بـ Chrome headless (أرقام الفهرس هتطلع فاضية)", file=sys.stderr)
        subprocess.run(["google-chrome", "--headless", "--disable-gpu", "--no-sandbox",
                        "--user-data-dir=" + os.path.join(OUT_DIR, ".chrome"),
                        "--no-pdf-header-footer", "--print-to-pdf=" + os.path.abspath(out),
                        "file://" + os.path.abspath(p)], check=True, timeout=180)
        return
    HTML(string=html, base_url=OUT_DIR + "/").write_pdf(out)

if __name__ == "__main__":
    out = os.path.join(OUT_DIR, "sijil.pdf")
    render(build(), out)
    print("done", out)
