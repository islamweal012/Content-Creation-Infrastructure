#!/usr/bin/env node
// qa/tests/make-fixtures.mjs — بيولّد عينات الاختبار في /tmp وقت التشغيل.
//
// **ممنوع** أي فيديو/صوت اختباري يتكومت في الريبو: العينات كلها بتتولد في
// os.tmpdir()/qa-fixtures من ffmpeg، ومصدرها لافِ (lavfi) — مفيش أي مادة حقيقية.
//
// العينات وبتعمل إيه:
//   frozen8.mp4   ٢٠ ث · جواها تجمّد ٨ ثواني بالظبط (٦٫٠–١٤٫٠) = حالة شورت ٤
//   moving20.mp4  ٢٠ ث · كلها متحركة = الضابط (لازم تعدّي)
//   v15like.mp4   ٢٠ ث · صوت median F0 ≈ ٢٩٠ هرتز + ٦٠٪ صمت رقمي = حالة v15
//   v2clike.mp4   ١٨ ث · نفس اللقطة مرتين جوه الحلقة = حالة v2c (ERR-V-33)
//   voice90.mp4   ٢٠ ث · صوت ٩٠ هرتز = إثبات توسيع حد الـF0 لـ٨٥
//   short12.wav / short32.wav — سطر ١٫٢ ث و٣٫٢ ث = استثناء الجمل القصيرة
//
// الاستخدام: node qa/tests/make-fixtures.mjs [--dir /tmp/qa-fixtures]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const arg = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
export const OUT_DIR = arg('--dir', path.join(os.tmpdir(), 'qa-fixtures'));

const run = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
const f = (name) => path.join(OUT_DIR, name);

export function makeFixtures() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // مقاطع أساسية: لقطة متحركة (testsrc2) · لقطة متحركة تانية (testsrc) · إطار ثابت
  run(['-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=6',
    '-f', 'lavfi', '-i', 'sine=frequency=140:sample_rate=48000:duration=6',
    '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-ar', '48000', '-ac', '2', f('seg1.mp4')]);
  run(['-f', 'lavfi', '-i', 'testsrc=size=1080x1920:rate=30:duration=8',
    '-f', 'lavfi', '-i', 'sine=frequency=140:sample_rate=48000:duration=8',
    '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-ar', '48000', '-ac', '2', f('seg2b.mp4')]);
  run(['-f', 'lavfi', '-i', 'testsrc=size=1080x1920:rate=30:duration=6',
    '-f', 'lavfi', '-i', 'sine=frequency=140:sample_rate=48000:duration=6',
    '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-ar', '48000', '-ac', '2', f('seg3.mp4')]);
  run(['-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=1',
    '-frames:v', '1', f('frozen.png')]);
  run(['-loop', '1', '-i', f('frozen.png'),
    '-f', 'lavfi', '-i', 'sine=frequency=140:sample_rate=48000:duration=8',
    '-t', '8', '-r', '30', '-map', '0:v', '-map', '1:a', '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '48000', '-ac', '2', f('seg2.mp4')]);

  const concat = (name, parts) => {
    const list = path.join(OUT_DIR, name + '.txt');
    fs.writeFileSync(list, parts.map((p) => `file '${f(p)}'`).join('\n') + '\n');
    run(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', f(name)]);
  };

  // حالة شورت ٤: تجمّد ٨ ثواني في النص
  concat('frozen8.mp4', ['seg1.mp4', 'seg2.mp4', 'seg3.mp4']);
  // الضابط: نفس التركيب بمقطع متحرك
  concat('moving20.mp4', ['seg1.mp4', 'seg2b.mp4', 'seg3.mp4']);
  // حالة v2c: نفس اللقطة مرتين جوه الحلقة
  concat('v2clike.mp4', ['seg1.mp4', 'seg3.mp4', 'seg1.mp4']);

  // حالة v15: ٨ ث صوت ٢٩٠ هرتز + ١٢ ث صمت رقمي (٦٠٪)
  run(['-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=20',
    '-f', 'lavfi', '-i', 'sine=frequency=290:sample_rate=48000:duration=8',
    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo:d=12',
    '-filter_complex', '[1:a][2:a]concat=n=2:v=0:a=1[a]',
    '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', f('v15like.mp4')]);

  // صوت ٩٠ هرتز: كان FAIL على الحد ١٠٠ وبقى PASS على ٨٥
  run(['-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=20',
    '-f', 'lavfi', '-i', 'sine=frequency=90:sample_rate=48000:duration=20',
    '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', f('voice90.mp4')]);

  // أسطر قصيرة: ١٫٢ ث (ممعفاة) و٣٫٢ ث (خاضعة للحد) — ٢٤ كيلو زي مخرج tools speak
  for (const [name, dur] of [['short12.wav', 1.2], ['short32.wav', 3.2]]) {
    run(['-f', 'lavfi', '-i', `anoisesrc=color=pink:amplitude=0.2:sample_rate=24000:duration=${dur}`,
      '-ac', '1', '-c:a', 'pcm_s16le', f(name)]);
  }
  return OUT_DIR;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const d = makeFixtures();
  console.log('العينات اتولدت في: ' + d);
  for (const n of fs.readdirSync(d).filter((x) => /\.(mp4|wav)$/.test(x))) {
    console.log('  ' + n + ' · ' + fs.statSync(path.join(d, n)).size + ' بايت');
  }
}
