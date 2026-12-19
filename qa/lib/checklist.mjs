// بوابة المكتبة مقسومة على Library/checklist.md (الخلاصة + الفهرس) وLibrary/checklist/*.md (البنود).
// أي قارئ للبوابة يقرا من هنا — مفيش قارئ بيقرا الملف الأصلي لوحده (قرار ٢٤٣).
import fs from 'node:fs';
import path from 'node:path';

export function checklistParts(root = '.') {
  const dir = path.join(root, 'Library');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => /^checklist-(?!history).*\.md$/.test(f)).sort()
    .map((f) => path.join('Library', f));
}

export function readChecklist(root = '.') {
  const files = ['Library/checklist.md', ...checklistParts(root)];
  return files.filter((f) => fs.existsSync(path.join(root, f)))
    .map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
}

// مقطع مجموعة واحدة من نص البوابة (من سطر «### <المجموعة>» لحد العنوان اللي بعده)
export function groupSegment(text, group) {
  const esc = group.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp('^### ' + esc, 'm').exec(text);
  if (!m) return null;
  const rest = text.slice(m.index + 4);
  const j = rest.indexOf('\n### ');
  const k = rest.indexOf('\n## ');
  const end = Math.min(j < 0 ? rest.length : j, k < 0 ? rest.length : k);
  return rest.slice(0, end);
}
