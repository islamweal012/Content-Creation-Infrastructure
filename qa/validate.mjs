#!/usr/bin/env node
// التحقق من دفتر الأخطاء: كل سطر كامل، rule_id فريد، regex شغال،
// مفيش باترنين متطابقين من غير إعلان دمج، ومفيش باترن أعم من اللازم.
// وكمان: أرقام counts.md لازم تطابق السجل والدفتر.
import fs from 'node:fs';
import { readChecklist } from './lib/checklist.mjs';

const path = process.argv[2] || 'qa/failure_ledger.json';
const led = JSON.parse(fs.readFileSync(path, 'utf8'));
const req = ['rule_id', 'group', 'title', 'pattern', 'severity', 'source', 'date', 'example', 'check'];
const sevOk = new Set(['BLOCK', 'VOID', 'ARCHIVE']);
const kindOk = new Set(['gate_item', 'audio_scan', 'loudness', 'phash_dedup', 'bbox', 'text_len', 'regex',
  'spellcheck', 'transcript_diff', 'ffprobe', 'manual', 'manifest_required', 'text_diff', 'ordering',
  'uniqueness', 'artifact_freshness', 'schedule_check']);

let errs = [];
const ids = new Set();
const pats = new Map();
const counts = {};

for (const [i, r] of led.rows.entries()) {
  for (const k of req) if (!(k in r) || r[k] === null || r[k] === '') errs.push(`row ${i} (${r.rule_id || '?'}): missing ${k}`);
  if (ids.has(r.rule_id)) errs.push(`duplicate rule_id ${r.rule_id}`);
  ids.add(r.rule_id);
  if (!sevOk.has(r.severity)) errs.push(`${r.rule_id}: bad severity ${r.severity}`);

  const kind = r.pattern && r.pattern.kind;
  if (!kindOk.has(kind)) errs.push(`${r.rule_id}: bad pattern.kind ${kind}`);

  if (kind === 'regex') {
    const rx = r.pattern.regex || '';
    try { new RegExp(rx); } catch (e) { errs.push(`${r.rule_id}: bad regex ${e.message}`); }
    const literal = rx.match(/[\u0621-\u064Aa-zA-Z]{3,}/g) || [];
    if (literal.length === 0) errs.push(`${r.rule_id}: regex too generic (no literal word): ${rx}`);
  }
  if (kind === 'manual' && !(r.pattern.gate_step || '').trim()) errs.push(`${r.rule_id}: manual without gate_step`);
  for (const f of ['require', 'target']) {
    if (kind && kind !== 'manual' && kind !== 'gate_item' && !(r.pattern[f] || '').trim()) errs.push(`${r.rule_id}: ${kind} without ${f}`);
  }

  const key = JSON.stringify(r.pattern, Object.keys(r.pattern).sort());
  if (pats.has(key) && !r.merged_with) errs.push(`${r.rule_id}: identical pattern to ${pats.get(key)} without merged_with`);
  if (!pats.has(key)) pats.set(key, r.rule_id);
  if (r.merged_with && !led.rows.some((x) => x.rule_id === r.merged_with)) errs.push(`${r.rule_id}: merged_with unknown ${r.merged_with}`);

  counts[r.severity] = (counts[r.severity] || 0) + 1;
}

if (led.rows.length !== led.counts.total) errs.push(`counts.total ${led.counts.total} != rows ${led.rows.length}`);

// الأرقام: counts.md هو المصدر، ولازم يطابق الملفات
const ar2en = (s) => s.replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
try {
  const md = ar2en(fs.readFileSync('Library/counts.md', 'utf8'));
  const grab = (re) => { const m = md.match(re); return m ? Number(m[1]) : null; };
  const items = grab(/بنود البوابة السارية\*\* \| \*\*(\d+)/);
  const dec = grab(/القرارات المسجلة\*\* \| \*\*(\d+)/);
  const errsN = grab(/الأخطاء المسجلة\*\* \| \*\*(\d+)/);
  const log = ['Library/decisions-log.md', ...fs.readdirSync('Library/decisions').filter(f => f.endsWith('.md')).map(f => 'Library/decisions/' + f)].map(f => ar2en(fs.readFileSync(f, 'utf8'))).join('\n');
  const lastDec = grabLast(log);
  if (items === null || dec === null || errsN === null) errs.push('counts.md: numbers not found');
  if (errsN !== null && errsN !== led.rows.length) errs.push(`counts.md errors ${errsN} != ledger rows ${led.rows.length}`);
  if (dec !== null && dec !== log.split('\n').filter((l) => /^\| \d+ \|/.test(l)).length) errs.push(`counts.md decisions ${dec} != عدد صفوف القرارات`);
} catch (e) { errs.push('counts.md unreadable: ' + e.message); }

function grabLast(logText) {
  const nums = [...logText.matchAll(/^\| (\d+) \|/gm)].map((m) => Number(m[1]));
  return nums.length ? Math.max(...nums) : null;
}


// المنطقة الآمنة: أي إحداثي رأسي ١٤٠٠–١٩٩٩ (غير ١٩٢٠ = ارتفاع الفريم) في بند «المنطقة الآمنة»
// لازم يكون من أرقام قرار ٢٦٢. وأرقام قرار ٢٥٢ الملغية ممنوعة في المكتبة كلها.
try {
  const log2 = ['Library/decisions-log.md', ...fs.readdirSync('Library/decisions').filter(f => f.endsWith('.md')).map(f => 'Library/decisions/' + f)].map(f => ar2en(fs.readFileSync(f, 'utf8'))).join('\n');
  const row262 = (log2.match(/^\| 262 \|.*$/m) || [''])[0];
  const allowed = new Set(['1632', '1629', '1498', '1785', '1660']); // 1632 قاعدة · الباقي قياسات ١٩/١٢ على قالب Remotion (قرار ٢٦٢)
  const chk = ar2en(readChecklist());
  const banned = ['1300', '1180'];
  for (const line of chk.split('\n')) {
    if (!line.includes('المنطقة الآمنة')) continue;
    for (const b of banned) if (line.includes(b)) errs.push(`voided safe-area number ${b} still in checklist: ${line.slice(0, 60)}`);
    for (const num of (line.match(/\d{4}/g) || [])) {
      const n = Number(num);
      if (n >= 1400 && n <= 1999 && n !== 1920 && !allowed.has(num)) errs.push(`safe-area coordinate ${num} not in confirmed decision 262: ${line.slice(0, 60)}`);
    }
  }
} catch (e) { errs.push('safe-area check failed: ' + e.message); }


// سطر كارت النهاية: «زاد جديد باستمرار» ممنوع في أي ملف حيّ (قرار ٢٤١/٢٦٤)
try {
  const live = fs.readdirSync('Library').filter(f => f.endsWith('.md') && !/^v14/.test(f) && f !== 'checklist-history.md').map(f => 'Library/' + f);
  for (const f of fs.readdirSync('Library').filter(f => /^checklist-(?!history).*\.md$/.test(f))) live.push('Library/' + f);
  const voidMark = /(ملغي|VOID|void|اتلغى|بيلغي|حل محله|حل محلها|اتصلح)/;
  for (const f of live) {
    const txt = fs.readFileSync(f, 'utf8');
    txt.split('\n').forEach((line, i) => {
      if (line.includes('زاد جديد باستمرار') && !voidMark.test(line)) {
        errs.push(`${f}:${i + 1}: end-card line «باستمرار» without void marker (decision 241)`);
      }
    });
  }
} catch (e) { errs.push('end-card check failed: ' + e.message); }


// مجلد واحد بس: ممنوع QA/ (حرف كبير) جنب qa/
try {
  if (fs.existsSync('QA')) errs.push('duplicate folder QA/ exists — everything must live in qa/ (qa/python/ for the python gate)');
  for (const f of ['gate.py', 'shots.py', 'gemini_client.py', 'ledger.py']) {
    if (!fs.existsSync('qa/python/' + f)) errs.push('missing qa/python/' + f);
  }
} catch (e) { errs.push('layout check failed: ' + e.message); }


// ملفات spec: أرقامها لازم تطابق counts.md، وممنوع كوميت متكتب بالإيد
try {
  const ar = (x) => x.replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
  const counts = ar(fs.readFileSync('Library/counts.md', 'utf8'));
  const grabN = (re) => { const m = counts.match(re); return m ? Number(m[1]) : null; };
  const cItems = grabN(/بنود البوابة السارية\*\* \| \*\*(\d+)/);
  const cDec = grabN(/القرارات المسجلة\*\* \| \*\*(\d+)/);
  const cErr = grabN(/الأخطاء المسجلة\*\* \| \*\*(\d+)/);
  const specs = fs.readdirSync('.').filter((f) => /^spec-.*\.md$/.test(f));
  for (const f of specs) {
    const t = ar(fs.readFileSync(f, 'utf8'));
    if (/\b[0-9a-f]{7,40}\b/.test(t)) errs.push(`${f}: hardcoded commit hash — reference counts.md/HEAD instead`);
    const refLine = (t.split('\n').find((l) => l.includes('النسخة المرجعية')) || '');
    for (const [label, want] of [['بند', cItems], ['قرار', cDec], ['خطأ', cErr]]) {
      const m = refLine.match(new RegExp('(\\d+) ' + label));
      if (m && want !== null && Number(m[1]) !== want) errs.push(`${f}: reference line says ${m[1]} ${label}, counts.md says ${want}`);
    }
  }
} catch (e) { errs.push('spec check failed: ' + e.message); }


// كل صف قرار لازم يكون له source_type بأربع قيم
try {
  const VALID = new Set(['islam-نص', 'islam-إحالة', 'agent', 'unmeasured']);
  const files = ['Library/decisions-log.md', ...fs.readdirSync('Library/decisions').filter((f) => f.endsWith('.md')).map((f) => 'Library/decisions/' + f)];
  for (const f of files) {
    fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (!/^\| \d+ \|/.test(line)) return;
      const cells = line.trim().split('|').slice(1, -1).map((c) => c.trim());
      const st = cells[cells.length - 1];
      if (!VALID.has(st)) errs.push(`${f}:${i + 1}: decision row without valid source_type (${st.slice(0, 20)})`);
    });
  }
} catch (e) { errs.push('source_type check failed: ' + e.message); }


// المانيفست: أي لقطة من غير md5 أو dhash = فشل (ERR-S-05)
try {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = dir + '/' + e.name;
    if (e.name === '.git' || e.name === 'node_modules') return [];
    // bugfix (٢٦ ديسمبر ٢٠٢٦، أمر main): مخرجات الباني episodes/*/build/ مستثناة صريح —
    // plan.json فيه shots من غير md5/dhash وهو مش بيتدفع أصلًا (.gitignore)، وكان بيولّد ERR-S-05 كاذب محليًا.
    if (e.isDirectory() && /(^|\/)episodes\/[^/]+$/.test(dir) && e.name === 'build') return [];
    return e.isDirectory() ? walk(p) : [p];
  });
  for (const f of walk('.').filter((f) => f.endsWith('.json') && f !== './qa/failure_ledger.json')) {
    let j; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { continue; }
    const shots = Array.isArray(j.shots) ? j.shots : (Array.isArray(j.scenes) ? j.scenes : null);
    if (!shots) continue;
    shots.forEach((sh, i) => {
      if (!sh.md5 || !sh.dhash) errs.push(`${f}: shot ${i} without md5/dhash — generate the manifest with manifest_from_files.py (ERR-S-05)`);
    });
  }
} catch (e) { errs.push('manifest check failed: ' + e.message); }


// أي حكم بصري لازم يكون معاه عدد الفريمات المفحوصة (وإلا حكم من فريم واحد)
for (const r of led.rows) {
  if (r.pattern && r.pattern.kind === 'manual' && /بصري|فريم|لقطة|إيد|ملامح|كادر/.test((r.pattern.gate_step || '') + r.title)) {
    if (!('frames_checked' in r)) errs.push(`${r.rule_id}: visual judgment without frames_checked field`);
  }
}


// allow-list الكليبات: «آمن» من غير md5 أو فريم الحكم = فشل
try {
  const md = fs.readFileSync('Library/clips-allowlist.md', 'utf8');
  const VALID = new Set(['آمن', 'مرفوض', 'غير مفحوص']);
  md.split('\n').forEach((line, i) => {
    if (!/^\| [^|]+ \|/.test(line) || line.includes('---') || line.includes('| الكليب |')) return;
    const c = line.trim().strip ? null : line.trim().split('|').slice(1, -1).map((x) => x.trim());
    if (!c || c.length < 7) return;
    const [clip, md5, dhash, status, frame] = c;
    if (!VALID.has(status)) errs.push(`clips-allowlist:${i + 1}: bad status «${status}» for ${clip}`);
    if (status === 'آمن' && (!/^[0-9a-f]{32}$/.test(md5) || !frame)) {
      errs.push(`clips-allowlist:${i + 1}: ${clip} marked آمن without md5/frame evidence`);
    }
  });
} catch (e) { if (!/ENOENT/.test(e.message)) errs.push('allowlist check failed: ' + e.message); }


// أرقام الأخطاء: مصدر واحد (counts.md) — ممنوع رقم مكتوب بالإيد في errors.md أو qa/README
try {
  for (const f of ['Library/errors.md', 'qa/README.md']) {
    const t = fs.readFileSync(f, 'utf8');
    const m = t.match(/[٠-٩]+ خطأ/);
    if (m) errs.push(`${f}: hardcoded error count «${m[0]}» — numbers come from counts.md only`);
  }
} catch (e) { errs.push('single-source numbers check failed: ' + e.message); }

// أي سكربت رندر لازم ينداه البوابة
try {
  const r = fs.readFileSync('Video_Automation/render_episode.py', 'utf8');
  if (!r.includes('allowlist_gate')) errs.push('render_episode.py does not call the allowlist gate (ERR-P-20)');
} catch (e) { if (!/ENOENT/.test(e.message)) errs.push('render gate check failed: ' + e.message); }


// كارت النهاية: المواصفة الرسمية موجودة، والـspec مش بيقول لوجو
try {
  if (!fs.existsSync('Library/endcard-spec.md')) errs.push('missing Library/endcard-spec.md (single source for the end card)');
  const ec = fs.readFileSync('Library/endcard-spec.md', 'utf8');
  if (!ec.includes('«ليصلك زاد جديد كل يوم»')) errs.push('endcard-spec: promise line missing/incorrect');
  if (!ec.includes('ممنوع تمامًا')) errs.push('endcard-spec: logo prohibition missing');
  const sp = fs.readFileSync('spec-zad-style-v1.md', 'utf8');
  if (!sp.includes('endcard-spec.md')) errs.push('spec-zad-style-v1.md must point at Library/endcard-spec.md');
} catch (e) { errs.push('endcard check failed: ' + e.message); }


// كارت النهاية مرآة للخطة: نص زر المشاركة لازم يطابق plan.md
try {
  const ec = fs.readFileSync('Library/endcard-spec.md', 'utf8');
  const plan = fs.readFileSync('Library/plan.md', 'utf8');
  const share = (t) => (t.match(/«ابعته لحد [^»]+»/) || [''])[0];
  const a = share(ec), b = share(plan);
  if (!a || !b) errs.push('endcard/plan: share-button text not found in one of them');
  else if (a !== b) errs.push(`endcard-spec share text ${a} != plan.md ${b} (decision 267)`);
  if (ec.includes('يتحبه')) errs.push('endcard-spec: «يتحبه» typo — approved text is «بتحبه»');
} catch (e) { errs.push('endcard mirror check failed: ' + e.message); }


// المواصفة تطابق plan.md بند ٢٠٩ عنصر بعنصر
try {
  const ec = fs.readFileSync('Library/endcard-spec.md', 'utf8');
  for (const [needle, why] of [['زاد في دقيقة', 'channel name (268)'], ['الترتيب (من فوق لتحت)', 'element order (269)'], ['ليصلك زاد جديد كل يوم', 'promise line'], ['ابعته لحد', 'share button'], ['سؤال القفلة', 'closing question']]) {
    if (!ec.includes(needle)) errs.push(`endcard-spec missing «${needle}» — ${why}`);
  }
} catch (e) { errs.push('endcard elements check failed: ' + e.message); }


// سطر «العدد الحالي» في الشيك ليست لازم يطابق counts.md
try {
  const chkRaw = ar2en(readChecklist());
  const m = chkRaw.match(/العدد الحالي: (\d+) بند/);
  const counts = ar2en(fs.readFileSync('Library/counts.md', 'utf8'));
  const c = counts.match(/بنود البوابة السارية\*\* \| \*\*(\d+)/);
  if (m && c && Number(m[1]) !== Number(c[1])) errs.push(`عدد البنود في checklist.md (${m[1]}) مش مطابق لـLibrary/counts.md (${c[1]}) — شغّل node qa/counts.mjs وارفع Library/counts.md في نفس الكوميت`);
  if (!m) errs.push('checklist: «العدد الحالي» line missing');
} catch (e) { errs.push('checklist header check failed: ' + e.message); }

// توزيع حالات القرارات: counts.md هو المصدر الوحيد، ولازم يطابق صفوف السجل
try {
  const files = ['Library/decisions-log.md', ...fs.readdirSync('Library/decisions').filter((f) => f.endsWith('.md')).map((f) => 'Library/decisions/' + f)];
  const rowLines = files.flatMap((f) => ar2en(fs.readFileSync(f, 'utf8')).split('\n')).filter((l) => /^\| \d+ \|/.test(l));
  const tally = { void: 0, partial: 0, superseded: 0, merged: 0 };
  for (const r of rowLines) {
    for (const k of Object.keys(tally)) {
      if (new RegExp('status:\\s*\\*{0,2}' + k).test(r)) tally[k]++;
    }
  }
  const md = ar2en(fs.readFileSync('Library/counts.md', 'utf8'));
  const m = md.match(/حالة القرارات[^|]*\| \*\*(\d+) · (\d+) · (\d+) · (\d+)\*\*/);
  if (!m) errs.push('counts.md: status tally line missing (ملغي · جزئي · مستبدل · مدموج)');
  else {
    const got = m.slice(1, 5).map(Number);
    const want = [tally.void, tally.partial, tally.superseded, tally.merged];
    if (got.join(',') !== want.join(',')) errs.push(`counts.md status tally ${got.join('/')} != log ${want.join('/')}`);
  }
  const dl = ar2en(fs.readFileSync('Library/decisions-log.md', 'utf8'));
  if (/منهم \d+ ملغي/.test(dl)) errs.push('decisions-log: hand-written status tally — the numbers come from counts.md only');
} catch (e) { errs.push('status tally check failed: ' + e.message); }

if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`ok: ${led.rows.length} rows`, JSON.stringify(counts));
