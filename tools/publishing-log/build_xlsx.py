# -*- coding: utf-8 -*-
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from data import E, PLAT, HINTS
from data2 import N, C, UP, CANCEL, WIP, TEAM, NEED, SOURCES, TODAY
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo

GREEN = "0F3D2E"; GOLD = "C9A227"; LIGHT = "F2F6F3"
hdr_font = Font(name="Arial", size=11, bold=True, color="FFFFFF")
hdr_fill = PatternFill("solid", fgColor=GREEN)
title_font = Font(name="Arial", size=16, bold=True, color=GREEN)
sub_font = Font(name="Arial", size=10, color="555555")
cell_font = Font(name="Arial", size=10)
thin = Side(style="thin", color="CFD8D3")
border = Border(bottom=thin)

wb = Workbook()

def sheet(name, headers, rows, widths, title=None, note=None):
    ws = wb.create_sheet(name)
    ws.sheet_view.rightToLeft = True
    r = 1
    if title:
        ws.cell(row=1, column=1, value=title).font = title_font
        ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(headers))
        r = 2
        if note:
            ws.cell(row=2, column=1, value=note).font = sub_font
            ws.cell(row=2, column=1).alignment = Alignment(wrap_text=True, vertical="top")
            ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=len(headers))
            ws.row_dimensions[2].height = 30
            r = 3
    hr = r
    for i, h in enumerate(headers, 1):
        c = ws.cell(row=hr, column=i, value=h)
        c.font = hdr_font; c.fill = hdr_fill
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    for j, row in enumerate(rows):
        for i, v in enumerate(row, 1):
            c = ws.cell(row=hr + 1 + j, column=i, value=v)
            c.font = cell_font
            c.border = border
            c.alignment = Alignment(horizontal="right", vertical="top", wrap_text=True)
            if j % 2 == 1:
                c.fill = PatternFill("solid", fgColor=LIGHT)
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    import math
    for j, row in enumerate(rows):
        lines = 1
        for i, v in enumerate(row):
            if v is None: continue
            w = widths[i] if i < len(widths) else 20
            est = math.ceil(len(str(v)) / max(5.0, w * 0.55))
            lines = max(lines, est)
        ws.row_dimensions[hr + 1 + j].height = min(16.5 * max(1, lines), 150)
    ws.freeze_panes = ws.cell(row=hr + 1, column=1)
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = "%d:%d" % (hr, hr)
    ws.auto_filter.ref = "A%d:%s%d" % (hr, get_column_letter(len(headers)), hr + len(rows))
    return ws

# ---------- 1) ملخص
ws = wb.active
ws.title = "ملخص"
ws.sheet_view.rightToLeft = True
ws.column_dimensions["A"].width = 34
ws.column_dimensions["B"].width = 62
ws.column_dimensions["C"].width = 30
ws["A1"] = "سجل النشر الشامل — قناة «زاد في دقيقة»"
ws["A1"].font = Font(name="Arial", size=18, bold=True, color=GREEN)
ws.merge_cells("A1:C1")
lines = [
    ("تاريخ الإصدار", "24 ديسمبر 2026 — 6:00 م بتوقيت القاهرة"),
    ("آخر قراءة للمصادر", "24 ديسمبر 2026، 6:00 م (جرد يوتيوب: 22 ديسمبر 2026، 12:28 م)"),
    ("الفترة المغطاة", "من 27 نوفمبر 2026 (أول لينك مسجل) إلى 24 ديسمبر 2026"),
    ("حالات يوتيوب", "26 علني · 7 خاص · 1 غير مُدرج — السبعة الخاصين: نسختين «الصدقة» (19 و18 ديسمبر) · «دعاء الهم والحزن» · «أذكار بعد الصلاة» · «حصن الليل» · «سيد الاستغفار» (7 ديسمبر) · «قصة أصحاب الأخدود كاملة»"),
    ("عدد الفيديوهات في الجدول", len(E)),
    ("عدد الروابط المسجلة", sum(1 for e in E for v in e[5:9] if v)),
    ("عدد قراءات الأرقام المسجلة", len(N)),
    ("قاعدة الأرقام", "كل رقم جنبه وقت قراءته ومصدره. اللي مش مقروء مكتوب «مفيش وصول» — مفيش صفر ومفيش تقدير."),
    ("قاعدة اللينكات", "اللينك مكتوب لو موجود في السجل. «—» معناها مفيش لينك مسجل، مش معناها مش منشور."),
    ("المنصات", "يوتيوب · تيك توك · إنستجرام · فيسبوك — كلها بتوقيت القاهرة"),
    ("مصادر الملف", "ريبو Content-Creation-Infrastructure + zad-fi-daqqa + لوحة Mission Control (قراءة فقط) + سجل المحادثة + ذاكرة العمل"),
    ("دخول حسابات", "مفيش أي دخول على أي حساب من منصات القناة ولا تسجيل دخول"),
]
r = 3
for k, v in lines:
    ws.cell(row=r, column=1, value=k).font = Font(name="Arial", size=10, bold=True)
    c = ws.cell(row=r, column=2, value=v)
    c.font = cell_font; c.alignment = Alignment(wrap_text=True, vertical="top")
    ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=3)
    r += 1

r += 1
ws.cell(row=r, column=1, value="ملخص أرقام القناة (كل قراءة بتاريخها)").font = Font(name="Arial", size=12, bold=True, color=GREEN)
r += 1
for h, i in (("المنصة", 1), ("المؤشر", 2), ("القيمة", 3), ("تاريخ القراءة", 4), ("المصدر", 5)):
    c = ws.cell(row=r, column=i, value=h); c.font = hdr_font; c.fill = hdr_fill
    c.alignment = Alignment(horizontal="center")
r += 1
for row in C:
    ws.cell(row=r, column=1, value=row[0]).font = cell_font
    ws.cell(row=r, column=2, value=row[1]).font = cell_font
    ws.cell(row=r, column=3, value=row[2]).font = cell_font
    ws.cell(row=r, column=4, value=row[3]).font = cell_font
    ws.cell(row=r, column=5, value=row[4]).font = cell_font
    for i in range(1, 6):
        ws.cell(row=r, column=i).alignment = Alignment(horizontal="right", wrap_text=True)
    r += 1

# ---------- 2) جدول النشر
rows = []
for i, e in enumerate(E, 1):
    eid, nm, dt, tm, st, yt, tt, ig, fb, note = e
    rows.append([i, nm, dt, tm, "●" if yt else "—", "●" if tt else "—",
                 "●" if ig else "—", "●" if fb else "—", st, note])
ws = sheet("جدول النشر", ["#", "الفيديو", "التاريخ", "الساعة", "يوتيوب", "تيك توك", "إنستجرام", "فيسبوك", "الحالة", "ملاحظة"],
           rows, [5, 40, 12, 8, 11, 11, 11, 11, 10, 60],
           title="جدول النشر — كل فيديو على كل منصة",
           note="● لينك مسجل · — مفيش لينك مسجل في السجل (مش معناها إن الفيديو مش منشور). التوقيتات بتوقيت القاهرة.")
for row in ws.iter_rows(min_row=4, max_row=4 + len(rows) - 1, min_col=2, max_col=2):
    pass
# ---------- 2ب) يوتيوب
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
YT_SRC = (YT.get("_source") or "يوتيوب ستوديو")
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
for _v in YT["videos"]:
    _v["title"] = _v["title"].replace("ﷺ", "(صلى الله عليه وسلم)")
    _pt = _v.get("publish_time","")
    if "،" in _pt:
        _v["publish_time"] = _pt.split("،")[-1].strip()
YTVIEWS = {}
for _v in YT["videos"]:
    _eid = YTMAP.get(_v["video_id"])
    if _eid and _eid not in YTVIEWS:
        YTVIEWS[_eid] = _v

rows = []
for i, v in enumerate(YT["videos"], 1):
    rows.append([i, v["title"], v.get("status",""), v.get("publish_date",""), v.get("publish_time",""), v.get("duration",""),
                 v.get("views",""), v.get("likes",""), v.get("avg_view_percentage","مفيش وصول"), v.get("avg_view_duration","مفيش وصول"),
                 v.get("stayed_to_watch","مفيش وصول"), v.get("main_traffic_source","مفيش وصول"), v.get("restrictions","مفيش وصول"),
                 "https://www.youtube.com/watch?v=%s" % v["video_id"]])
_ch = YT["channel"]
ws = sheet("يوتيوب — الجرد الكامل",
      ["#", "العنوان", "الحالة", "تاريخ النشر", "وقت النشر", "المدة", "مشاهدات", "لايكات",
       "متوسط نسبة المشاهدة", "متوسط مدة المشاهدة", "استمر للمشاهدة", "مصدر الزيارات", "القيود", "اللينك"],
      rows, [5, 42, 10, 12, 10, 9, 11, 11, 15, 15, 13, 26, 20, 46],
      title="جرد يوتيوب الكامل — %d فيديو (قراءة %s، %s)" % (len(YT["videos"]), YT_SRC, YT_READ),
      note="القناة: %s مشترك · %s مشاهدة آخر 28 يوم · أعلى فيديو: %s. أي خانة فيها «مفيش وصول» معناها الرقم مش مقروء في الجرد — مش صفر. الفيديوهات اللي مشاهداتها صفر مكتوب 0 لأنها قراءة فعلية، وخانات النسبة والمصدر عندها «مفيش وصول»."
           % (_ch.get("subscribers","مفيش وصول"), _ch.get("views_28d","مفيش وصول"), _ch.get("top_video","مفيش وصول")))
for _idx, _row in enumerate(rows):
    _c = ws.cell(row=4 + _idx, column=14)
    _c.hyperlink = _row[13]
    _c.font = Font(name="Arial", size=9, color="0B4A6F", underline="single")
    _c.alignment = Alignment(horizontal="left", vertical="top")

# ---------- 3) الروابط
from data import url
rows = []
n = 0
for e in E:
    eid, nm, dt, tm, st, yt, tt, ig, fb, note = e
    for p, v in (("yt", yt), ("tt", tt), ("ig", ig), ("fb", fb)):
        if v:
            n += 1
            rows.append([n, nm, dt, dict(PLAT)[p], url(p, v)])
ws = sheet("الروابط", ["#", "الفيديو", "تاريخ النشر", "المنصة", "الرابط"], rows,
           [5, 40, 13, 11, 72], title="روابط النشر — لينك لكل منصة",
           note="%d لينك مسجل. الفيديوهات اللي لينكها مش مسجل مش موجودة هنا — شوف قسم «فجوات السجل»." % n)
for idx, row in enumerate(rows):
    c = ws.cell(row=4 + idx, column=5)
    c.hyperlink = row[4]
    c.font = Font(name="Arial", size=9, color="0B4A6F", underline="single")
    c.alignment = Alignment(horizontal="left", vertical="top")


# ---------- 3ب) تغطية الأرقام
last = {}
for r in N:
    if r[2] == "مشاهدات":
        last[(r[0], r[1])] = (r[3], r[4])
rows = []
for i, e in enumerate(E, 1):
    eid, nm, dt, tm, st, yt, tt, ig, fb, note = e
    cells = [i, nm]
    for key, v in (("يوتيوب", yt), ("تيك توك", tt), ("إنستجرام", ig), ("فيسبوك", fb)):
        if key == "يوتيوب" and v:
            if eid in YTVIEWS:
                cells.append("%s مشاهدة — جرد %s" % (YTVIEWS[eid]["views"], YT_READ))
            else:
                cells.append("مش في جرد %s" % YT_READ)
            continue
        if (eid, key) in last:
            val, when = last[(eid, key)]
            cells.append("%s مشاهدة — قراءة %s" % (val, when))
        elif v or key in [{"yt":"يوتيوب","tt":"تيك توك","ig":"إنستجرام","fb":"فيسبوك"}[c] for c in HINTS.get(eid, [])]:
            cells.append("مفيش وصول")
        else:
            cells.append("—")
    rows.append(cells)
sheet("تغطية الأرقام", ["#", "الفيديو", "يوتيوب", "تيك توك", "إنستجرام", "فيسبوك"], rows,
      [5, 40, 26, 26, 26, 26], title="الأرقام لكل فيديو — نظرة سريعة",
      note="آخر قراءة مسجلة للمشاهدات وتاريخها. «مفيش وصول» = منشور على المنصة ومفيش قراءة مسجلة (مش صفر). «—» = مش منشور على المنصة دي في السجل.")

# ---------- 4) الأرقام
rows = []
for i, r in enumerate(N, 1):
    rows.append([i, dict((e[0], e[1]) for e in E)[r[0]], r[1], r[2], r[3], r[4], r[5]])
ws = sheet("الأرقام", ["#", "الفيديو", "المنصة", "المؤشر", "القيمة", "وقت القراءة", "المصدر"], rows,
           [5, 40, 11, 22, 16, 26, 36], title="الأرقام — كل قراءة مسجلة ووقتها",
           note="اللي مش موجود هنا مش معناه صفر — معناه مفيش قراءة مسجلة. القراءة الوحيدة بقيمة صفر مكتوب جنبها «قراءة فعلية».")

# ---------- 5) الجدول القادم
rows = [[i, r[0], r[1], r[2], r[3]] for i, r in enumerate(UP, 1)]
ws = sheet("الجدول القادم", ["#", "الحلقة", "الموعد", "الحالة", "ملاحظة"], rows,
           [5, 34, 26, 32, 26], title="الجدول القادم — المجدول واللي مستني «انشر»")
rows = [[i, r[0], r[1], r[2]] for i, r in enumerate(CANCEL, 1)]
sheet("الملغي والمؤجل", ["#", "الحاجة", "التاريخ", "السبب"], rows,
      [5, 40, 20, 55], title="اللي اتلغى أو اتأجل", note="بأمر اسلام أو بقرار مسجل في المكتبة.")

# ---------- 6) قيد التنفيذ
rows = [[i, r[0], r[1], r[2], r[3], r[4]] for i, r in enumerate(WIP, 1)]
ws = sheet("قيد التنفيذ", ["#", "الحلقة", "الفكرة", "الحالة الحقيقية", "مستني إيه", "مين المسؤول"], rows,
           [5, 24, 46, 20, 40, 16], title="اللي شغالين عليه دلوقتي",
           note="حالة الحلقات والفريق من لوحة التشغيل — آخر تحديث 24 ديسمبر 2026، 9:42 ص، + الحالة المسجلة 24 ديسمبر.")
rows = [[i, r[0], r[1], r[2], r[3], r[4]] for i, r in enumerate(TEAM, 1)]
sheet("الفريق", ["#", "الدور", "شغله", "الحالة", "الشغل الحالي", "من إمتى"], rows,
      [5, 14, 34, 12, 44, 22], title="الفريق — مين بيعمل إيه دلوقتي")

# ---------- 6ب) حالة النهاردة
rows = [[i, r[0], r[1]] for i, r in enumerate(TODAY, 1)]
sheet("حالة النهاردة", ["#", "البند", "الحالة"], rows,
      [5, 34, 90], title="حالة النهاردة — 24 ديسمبر 2026",
      note="الحالة المسجلة النهاردة زي ما هي، من غير أي إضافة. أي حاجة لسه محتاجة موافقة مكتوب عليها «مستني».")

# ---------- 7) محتاج وصول
rows = [[i, r[0], r[1], r[2], r[3]] for i, r in enumerate(NEED, 1)]
sheet("محتاج وصول", ["#", "الحاجة", "الأرقام المطلوبة", "إيه اللي محتاجه", "الحالة"], rows,
      [5, 32, 40, 40, 16], title="اللي محتاج وصول",
      note="بيفرق بين «مفيش رقم» و«الرقم صفر». كل صف معناه إن الرقم موجود على المنصة لكن مش مقروء عندنا.")

# ---------- 8) المصادر
rows = [[i, r[0], r[1], r[2]] for i, r in enumerate(SOURCES, 1)]
sheet("المصادر", ["#", "المصدر", "الرابط/المكان", "إيه اللي اتاخد منه"], rows,
      [5, 30, 46, 60], title="المصادر",
      note="كل حاجة في الملف ده اتقرأت من مصدر مكتوب هنا. مفيش رقم من الذاكرة، ومفيش دخول على أي حساب.")

os.makedirs(OUT_DIR, exist_ok=True)
wb.save(os.path.join(OUT_DIR, "sijil.xlsx"))
print("saved", len(wb.sheetnames), "sheets")
