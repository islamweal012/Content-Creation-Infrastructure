#!/usr/bin/env node
// يولّد أرقام Library/counts.md من الملفات نفسها. مفيش رقم بيتكتب بالإيد.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { readChecklist, groupSegment } from './lib/checklist.mjs';
const ar2en = (s) => s.replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
const en2ar = (n) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

// بنود البوابة: أرقام مرقّمة جوه الـ٩ مجموعات (من غير الموشن/SFX والنسخة القصيرة)
const chk = ar2en(readChecklist());
const groups = ['المحتوى والشرع', 'النص والكابشن', 'الفيديو والرندرة', 'الصوت', 'الهوية واللوجو', 'النشر والمنصات', 'الخواتم حسب', 'التواصل والتسليم'];
let items = 0;
for (const g of groups) {
  const seg = groupSegment(chk, g);
  if (seg === null) continue;
  const nums = new Set([...seg.matchAll(/^(\d+)\. /gm)].map((m) => m[1]));
  items += nums.size;
}
const groupsCount = groups.filter((g) => groupSegment(chk, g) !== null).length; // عدد المجموعات من الشيك ليست نفسها
const logFiles = ['Library/decisions-log.md', ...fs.readdirSync('Library/decisions').filter(f => f.endsWith('.md')).map(f => 'Library/decisions/' + f)];
const log = logFiles.map(f => ar2en(fs.readFileSync(f, 'utf8'))).join('\n');
const decs = [...log.matchAll(/^\| (\d+) \|/gm)].map((m) => Number(m[1]));
const lastDec = decs.length; // عدد القرارات المسجلة (مش آخر رقم — بعد التنظيف بقى فيه فراغات في الترقيم)
// توزيع حالات القرارات (void/partial/superseded/merged) — بيتحسب من الصفوف نفسها، مفيش رقم بالإيد
const rowLines = log.split('\n').filter((l) => /^\| \d+ \|/.test(l));
const tally = { void: 0, partial: 0, superseded: 0, merged: 0 };
for (const r of rowLines) {
  for (const k of Object.keys(tally)) {
    if (new RegExp('status:\\s*\\*{0,2}' + k).test(r)) tally[k]++;
  }
}
const ledger = JSON.parse(fs.readFileSync('qa/failure_ledger.json', 'utf8'));
const errs = ledger.rows.length;

// وضع المسح: أي رقم بند مكتوب بإيد في أي ملف = نسخة قديمة بتضلل.
//   node qa/counts.mjs --scan
// بيفشل لو لقى رقم بند ساري في ملف مش في قائمة التاريخ المسموحة، أو رقم مختلف عن counts.md.
{
  const a = process.argv.slice(2);
  if (a.includes('--scan')) {
    const { execSync: ex } = await import('node:child_process');
    // ملفات تاريخية مسموح إنها تحمل رقم لحظتها — مش عدّاد حالي. أي ملف جديد برّه القائمة = فشل.
    const HIST = new Set(['Library/v14.md', 'Library/v14-decisions.md', 'Library/v15.md', 'Library/plan.md', 'Library/production-master-blueprint.md', 'Library/decisions-log.md']);
    const files = ex("git ls-files '*.md' '*.html'", { stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n').filter(Boolean);
    // ٢٢ ديسمبر ٢٠٢٦: النمط كان «N بند ساري» بس، فعدّى «٢١٥ بند في ٩ مجموعات» في production-rules
    // (وصف حالي لعدّاد قديم). بقى يغطي الصيغ الوصفية كمان: «N بند ساري» · «N بند في N مجموعات» · «N بند بنصهم».
    const re = /([0-9\u0660-\u0669]+)\s*بند(?:\s*ساري|\s*في\s*[0-9\u0660-\u0669]+\s*مجموعات|\s*بنصهم)/g;
    const ar2 = (v) => Number(String(v).replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
    const bad = [];
    let ok = 0;
    for (const f of files) {
      let txt = '';
      try { txt = fs.readFileSync(f, 'utf8'); } catch { continue; }
      for (const m of txt.matchAll(re)) {
        const n = ar2(m[1]);
        if (HIST.has(f)) { ok++; continue; }
        // اقتباس بين «» = نص قديم منقول (زي «كان فيه ١٠٤ بند في ٩ مجموعات» في سرد إصلاح) — مش ادّعاء حالي
        if (txt.slice(Math.max(0, m.index - 1), m.index) === '«' && txt.slice(m.index + m[0].length, m.index + m[0].length + 1) === '»') { ok++; continue; }
        if (n === items) { ok++; continue; }
        bad.push(`${f}: «${n} بند ساري» — الصح ${items}`);
      }
    }
    // قاعدة (أ): سطر الجدول الرسمي في counts.md لازم يساوي الرقم المحسوب من الملفات.
    // (النمط القديم فوق بيمسك «N بند …» في الدوكس؛ السطر ده رقمه مش متبوع بكلمة «بند» فمكانش بيتفحص.)
    {
      const cm = fs.readFileSync('Library/counts.md', 'utf8');
      const row = cm.match(/\| \*\*بنود البوابة السارية\*\* \| \*\*([٠-٩0-9]+)\*\*/);
      if (row) {
        const n = ar2(row[1]);
        if (n === items) ok++;
        else bad.push(`Library/counts.md: «بنود البوابة السارية» = ${n} — الصح ${items}`);
      }
    }
    // قاعدة (ب): «آخر بند: <مجموعة> <رقم>» يتقارن بآخر بند مرقّم في ملف المجموعة التفصيلي.
    // اسم مجموعة مش في الخريطة = تحذير مطبوع، مش FAIL (عشان مفيش فشل غامض).
    {
      const dir = 'Library';
      const files = fs.readdirSync(dir).filter((f) => /^checklist-\d+-.*\.md$/.test(f));
      const lastOf = {};
      for (const f of files) {
        const txt = fs.readFileSync(dir + '/' + f, 'utf8');
        const nums = [...txt.matchAll(/^([٠-٩0-9]+)\. /gm)].map((m) => ar2(m[1])).filter((n) => !Number.isNaN(n));
        if (nums.length) lastOf[f] = Math.max(...nums);
      }
      const norm = (v) => v.replace(/[\s\-–—]/g, '');
      const cm = fs.readFileSync('Library/counts.md', 'utf8');
      for (const line of cm.split('\n')) {
        if (!line.includes('آخر بند')) continue;
        const body = line.slice(line.indexOf('آخر بند') + 'آخر بند'.length);
        for (const part of body.split('·')) {
          const mm = part.match(/([\u0621-\u064A][\u0621-\u064A\s]{2,}?)\s+([٠-٩]{1,3})\s*$/);
          if (!mm) continue;
          const name = mm[1].trim();
          const num = ar2(mm[2]);
          let hit = null;
          for (const f of Object.keys(lastOf)) if (norm(f).includes(norm(name))) { hit = f; break; }
          if (!hit) { console.log(`⚠ تحذير: مجموعة «${name}» مش في خريطة الملفات التفصيلية — مش FAIL`); continue; }
          if (num === lastOf[hit]) ok++;
          else bad.push(`Library/counts.md: «${name}» = ${num} — آخر بند فعلي في ${hit} هو ${lastOf[hit]}`);
        }
      }
    }

    if (bad.length) {
      console.error('counts --scan: مردود —\n  ' + bad.join('\n  '));
      process.exit(1);
    }
    console.log(`counts --scan: ok — ${ok} موضع، كلهم ${items} أو ملفات تاريخية مسموحة`);
    process.exit(0);
  }
}

// وضع التحقق: أي وكيل بياخد رقم لازم يثبته بالـHEAD اللي قرا منه.
//   node qa/counts.mjs --assert 338 361 179 [--head <sha>]
// بيفشل (exit 1) لو رقم مش مطابق، أو لو الـHEAD المحلي مختلف عن اللي الوكيل قال إنه قرا منه
// — لأن الاختلاف معناه إن الوكيل شغال على كلون قديم. مفيش كتابة في الملف في الوضع ده.
{
  const a = process.argv.slice(2);
  const i = a.indexOf('--assert');
  if (i >= 0) {
    const en = (v) => Number(String(v || '').replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
    const got = [en(a[i + 1]), en(a[i + 2]), en(a[i + 3])];
    const want = [items, lastDec, errs];
    const names = ['بنود', 'قرارات', 'أخطاء'];
    const bad = [];
    got.forEach((g, k) => { if (!Number.isFinite(g) || g !== want[k]) bad.push(`${names[k]}: قال ${Number.isFinite(g) ? g : '—'} · الصح ${want[k]}`); });
    const hi = a.indexOf('--head');
    if (hi >= 0) {
      const claimed = String(a[hi + 1] || '').trim();
      let local = '';
      try { local = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* مش جيت */ }
      if (local && claimed && !local.startsWith(claimed) && !claimed.startsWith(local)) {
        bad.push(`HEAD: قال ${claimed} · الكلون اللي بيقرا منه ${local} — **كلون قديم**، اعمل pull/clone الأول`);
      }
    }
    if (bad.length) {
      console.error('counts --assert: مردود —\n  ' + bad.join('\n  '));
      console.error(`الأرقام الصح على الـHEAD ده: ${want.join(' · ')}`);
      process.exit(1);
    }
    console.log(`counts --assert: ok — ${want.join(' · ')} مطابقين${hi >= 0 ? ' والـHEAD مطابق' : ''}`);
    process.exit(0);
  }
}

let md = fs.readFileSync('Library/counts.md', 'utf8');
md = md.replace(/(بنود البوابة السارية\*\* \| \*\*)[٠-٩0-9]+/, `$1${en2ar(items)}`);
md = md.replace(/(القرارات المسجلة\*\* \| \*\*)[٠-٩0-9]+/, `$1${en2ar(lastDec)}`);
md = md.replace(/(الأخطاء المسجلة\*\* \| \*\*)[٠-٩0-9]+/, `$1${en2ar(errs)}`);
const statusLine = `| **حالة القرارات (ملغي · جزئي · مستبدل · مدموج)** | **${en2ar(tally.void)} · ${en2ar(tally.partial)} · ${en2ar(tally.superseded)} · ${en2ar(tally.merged)}** |`;
if (/^\| \*\*حالة القرارات.*$/m.test(md)) {
  md = md.replace(/^\| \*\*حالة القرارات.*$/m, statusLine);
} else {
  md = md.replace(/^(\| \*\*القرارات المسجلة\*\* \|.*)$/m, `$1\n${statusLine}`);
}
// ختم الوقت يتحدث مع كل توليد — عشان "آخر تحديث" ما يفضلش قديم
const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hour12: false,
}).formatToParts(new Date()).map((p) => [p.type, p.value]));
const ar = (x) => String(x).replace(/[0-9]/g, (c) => '٠١٢٣٤٥٦٧٨٩'[Number(c)]);
const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const nowAr = `${ar(String(Number(parts.day)))} ${MONTHS[Number(parts.month) - 1]} ${ar(parts.year)}، ${ar(parts.hour)}:${ar(parts.minute)}`;
md = md.replace(/(جوه الـ)[٠-٩0-9]+( مجموعات)/, `$1${en2ar(groupsCount)}$2`); // عدد المجموعات بيتولّد، مفيش رقم بالإيد
md = md.replace(/(\*\*آخر تحديث:\*\* )[^\n]+/, `$1${nowAr}`);
const maxDec = decs.length ? Math.max(...decs) : 0;
md = md.replace(/(\*\*آخر رقم قرار:\*\* )[٠-٩0-9]+/, `$1${en2ar(maxDec)}`);
// آخر خطأ: بيتولّد من الدفتر نفسه (رقم الصف + rule_id) — كان رقم مكتوب بالإيد
// فضل «١٦٠» من ١٩ ديسمبر ٢٠٢٦ والدفتر وصل ٢٠٣، ومفيش أي ١٦٠ في أي ملف.
const lastErr = ledger.rows.length ? ledger.rows[ledger.rows.length - 1] : null;
const lastErrTxt = lastErr
  ? `${lastErr.rule_id} (آخر صف — ${en2ar(errs)})`
  : '—';
md = md.replace(/(\*\*آخر خطأ:\*\* )[^·\n]*/, `$1${lastErrTxt}`);
fs.writeFileSync('Library/counts.md', md);
console.log(JSON.stringify({ items, decisions: lastDec, errors: errs, status: tally }));
