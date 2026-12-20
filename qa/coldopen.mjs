#!/usr/bin/env node
// كولد أوبن — أول كلمة/حركة عند 0.000، وصمت في أول فريم = فشل (قرارات ٣٢٥/٣٣١/٣٤٨)
// node qa/coldopen.mjs --video f.mp4 [--window 0.5] [--silence -40] [--tolerance 0.010]
import {execFileSync} from 'node:child_process';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const video = arg('--video');
if (!video) { console.error('لازم --video'); process.exit(2); }
let win = Number(arg('--window', '0.5'));
let silence = Number(arg('--silence', '-40'));
let tol = Number(arg('--tolerance', '0.010'));
if (!Number.isFinite(win) || win <= 0) win = 0.5;
if (!Number.isFinite(silence)) silence = -40;
if (!Number.isFinite(tol)) tol = 0.010;   // مفيش NaN كعتبة
const SR = 48000;
const pcm = execFileSync('ffmpeg', ['-v','error','-i',video,'-t',String(win),'-ac','1','-ar',String(SR),'-f','s16le','-'], {maxBuffer: 1<<27});
const s = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.length/2));
if (!s.length) { console.log('مش منطبق  — مفيش صوت مقروء في أول الفيديو'); process.exit(3); }
const thr = Math.floor(32768 * Math.pow(10, silence/20));
let first = -1;
for (let i = 0; i < s.length; i++) if (Math.abs(s[i]) > thr) { first = i; break; }
const at = first < 0 ? null : first / SR;
if (at === null) { console.log(`FAIL  كولد أوبن: صمت كامل في أول ${win} ث (حد الصمت ${silence} dBFS) — مفيش كلمة ولا حركة`); process.exit(1); }
const ok = at <= tol;
console.log(`${ok ? 'PASS' : 'FAIL'}  كولد أوبن: أول صوت عند ${at.toFixed(4)} ث (الحد ${tol.toFixed(3)} ث · الصمت ${silence} dBFS)`);
process.exitCode = ok ? 0 : 1;
