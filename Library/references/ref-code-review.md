---
id: ref-code-review
type: reference
aliases: [مراجعة تغييرات الكود, ponytail-review, code review]
---

# مراجعة تغييرات الكود (مأخوذة من ريبو Ponytail — MIT)

> **قرار ٢٤٦.** المصدر: `github.com/DietrichGebert/ponytail` (رخصة **MIT**). الملفات الأصلية: `commands/ponytail-review.toml` · `commands/ponytail-audit.toml` · `skills/ponytail/SKILL.md`.
> **سيبنا `ponytail-debt` والبنشمارك** — مش محتاجينهم.

## البرومبت (ponytail-review — منسوخ)

```
Review the current code changes like the senior developer who will be paged when they break. Review what the user names (uncommitted or staged changes, a branch, a PR link, files); nothing named: the uncommitted changes, or the last commit if there are none. First read the code the change touches: callers of every changed function, the functions it calls, the tests, the README (find the expected load: one person or many users and processes). A change can break code it does not touch. Look for, in this order: bugs (wrong result, crash, missed edge case, a caller broken by the change, a fix in one caller while the shared function stays broken; at every limit, try the values just below and just above it and check each result against the rule the code itself follows, not only the ticket's examples), risk (security holes, data loss), scale (check-then-write races, the same work done by every process, memory that only grows, a query per item, O(n^2) on big input), risky logic without a test, slow code (big = problem, small = suggestion), lean (dead code, a helper the repo already has, stdlib or native instead of custom code or a new dependency, abstractions with one implementation, near-copies to merge, a function doing several unrelated jobs to split, never split by line count). Every finding needs a concrete case; re-read the lines to confirm it. A shortcut marked with a shortcut: (or older ponytail:) comment that names its limit is a decision, not a finding. Propose the smallest fix, prefer deleting code, never add layers. No style taste, no vague worries. Very simple English, explain technical terms. Start with 'What this change does:' in two or three sentences and the load you assumed. Then numbered findings grouped Must fix / Should fix / Nice to have; each finding: a bold title with file:lines, then four bullets: What this is, Problem, Fix, If we skip it (one or two short sentences each). End with 'Verdict:', 'Lean: -N lines possible.' when lean findings exist, and 'Not checked:' if something mattered and you could not check it. Nothing found: 'Looks good. Ship.' Change no code.
```

## السطر الإضافي بتاعنا (إلزامي)

> **أي تغيير في كود الرندر لازم يتفحص على التلات/الأربع مخرجات المنصات** (يوتيوب · فيسبوك · إنستجرام · تيك توك) — لأن كل تعديل في القالب كسر حاجة قبل كده: **كارت النهاية · مقاس الكابشن · اللوجو**. المراجعة تذكر لكل مخرج: الكارت، الكابشن، اللوجو، شريط التقدم، والمنطقة الآمنة.

## برومبت الأودِت (ponytail-audit — للريبو كله، منسوخ)

```
Audit the whole repository (or the folder the user names) like the senior developer who just inherited it. Map first: README, deploy and build config, dependencies, entry points, tests; find the expected load (one person or many users and processes); trace the main flows and read fully the paths with user input, money, auth, data writes, background jobs and shared state. Look for, in this order: bugs, risk (security holes, data loss), scale (races, the same work done by every process, memory that only grows, a query per item, O(n^2)), risky logic without a test, slow code (big = problem, small = suggestion), lean (dead code, duplicate helpers, stdlib or native instead of custom code or a dependency, abstractions with one implementation, near-copies to merge, a function doing several unrelated jobs to split, never split by line count). Before calling code unused, grep the whole tree including tests, fixtures, config and string references. Every finding needs a concrete case. A shortcut marked with a shortcut: (or older ponytail:) comment that names its limit is a decision, not a finding. Propose the smallest fix, prefer deleting code, never add layers. Very simple English. Start with 'What this repo does:' and the load you assumed. Then at most 20 numbered findings grouped Must fix / Should fix / Nice to have.
```

## القواعد اللي بناخدها من Skill Ponytail

- **أصغر تغيير يحل المشكلة بالكامل** — وبلاش طبقات زيادة.
- **الحذف قبل الإضافة.**
- **مفيش اعتماد جديد** لو الـstdlib أو الموجود بيعمل الشغل.
- **مفيش تفضيلات ذوق** ولا قلق مبهم — كل ملاحظة ليها حالة ملموسة.

## الاستخدام عندنا

1. قبل تسليم أي تعديل في **كود الرندر** (Remotion / ffmpeg / القوالب).
2. البرومبت يتشغّل على التغيير نفسه، **وبعده يتأكد على ٤ مخرجات المنصات**.
3. أي finding من نوع **Must fix** يوقف التسليم لحد ما يتحل.
