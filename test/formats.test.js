'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const J = require('../core');
const example = file => path.join(__dirname, '../examples', file);
const rain = J.parse(fs.readFileSync(example('rain.srt'), 'utf8'));

test('WebVTT example matches SRT cues', () => {
  const vtt = J.parse(fs.readFileSync(example('rain.vtt'), 'utf8'));
  assert.deepEqual(vtt, rain);
});

test('WebVTT escapes cue text once and SRT keeps literal text', () => {
  const cues = [{start:0, end:1000, text:'Q&A 3 < 5\n&amp; 시간'}];
  const vtt = J.format(cues, 'vtt');
  assert.ok(vtt.endsWith('Q&amp;A 3 &lt; 5\n&amp;amp; 시간\n'));
  assert.deepEqual(J.parse(vtt), cues);
  const srt = J.format(cues, 'srt');
  assert.ok(srt.endsWith(cues[0].text + '\n'));
  assert.deepEqual(J.parse(srt), cues);
});

test('WebVTT distinguishes literal angle brackets from markup and preserves direction marks', () => {
  const header = 'WEBVTT\n\n00:00.000 --> 00:01.000\n';
  const cues = J.parse(header + '&lrm;3 &lt; 5 &gt; 2 &rlm;&lt;name&gt;');
  assert.equal(cues[0].text, '\u200e3 < 5 > 2 \u200f<name>');
  assert.deepEqual(J.parse(J.format(cues, 'vtt')), cues);
  assert.throws(() => J.parse(header + '<b>text</b>'), /서식/);
  assert.equal(J.parse(header + '&amp;lrm;')[0].text, '&lrm;');
});

test('WebVTT preserves nonbreaking spaces and decodes quotes once', () => {
  const header = 'WEBVTT\n\n00:00.000 --> 00:01.000\n';
  const cues = J.parse(header + '&nbsp;&quot;it&#39;s &#x27;ok&apos;&quot;&nbsp;');
  assert.equal(cues[0].text, '\u00a0"it\'s \'ok\'"\u00a0');
  assert.deepEqual(J.parse(J.format(cues, 'vtt')), cues);
  assert.equal(J.parse(header + '&nbsp;')[0].text, '\u00a0');
  assert.equal(J.parse(header + '&amp;#39;')[0].text, '&#39;');
  assert.equal(J.parse(header + 'a&#10;&#10;b')[0].text, 'a  b');
});

test('WebVTT skips STYLE and REGION metadata blocks, preserving cues', () => {
  const vtt = [
    'WEBVTT',
    'STYLE\n::cue { color: white }',
    'REGION\nid:news\nwidth:40%\nlines:3',
    'NOTE synthetic example',
    '00:01.000 --> 00:02.000\n안녕하세요',
    'STYLE\n00:03.000 --> 00:04.000\n다시 만나요'
  ].join('\n\n');
  assert.deepEqual(J.parse(vtt), [
    {start:1000, end:2000, text:'안녕하세요'},
    {start:3000, end:4000, text:'다시 만나요'}
  ]);
});

test('SRT does not silently skip WebVTT metadata', () => {
  assert.throws(() => J.parse('STYLE\n::cue { color: white }\n\n1\n00:00:01,000 --> 00:00:02,000\n안녕하세요'), /시간과 빈 줄/);
});

test('SRT accepts one-digit hours and writes padded hours', () => {
  const source = '1\n0:00:01,000 --> 0:00:02,000\n안녕하세요\n\n' +
    '2\n9:59:58,001 --> 10:00:00,002\n두 번째 자막\n';
  const cues = J.parse(source);
  assert.deepEqual(cues, [
    {start:1000, end:2000, text:'안녕하세요'},
    {start:35998001, end:36000002, text:'두 번째 자막'}
  ]);
  assert.equal(J.format(cues, 'srt'), '1\n00:00:01,000 --> 00:00:02,000\n안녕하세요\n\n' +
    '2\n09:59:58,001 --> 10:00:00,002\n두 번째 자막\n');
});

test('WebVTT accepts one-digit hours and retains short and long timestamps', () => {
  const cues = J.parse('WEBVTT\n\n00:01.000 --> 00:02.000\n처음\n\n' +
    '1:02:03.004 --> 1:02:04.005\n다음\n\n123:00:00.000 --> 123:00:01.000\n마지막\n');
  assert.deepEqual(cues, [
    {start:1000, end:2000, text:'처음'},
    {start:3723004, end:3724005, text:'다음'},
    {start:442800000, end:442801000, text:'마지막'}
  ]);
  assert.equal(J.format(cues, 'vtt'), 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n처음\n\n' +
    '01:02:03.004 --> 01:02:04.005\n다음\n\n123:00:00.000 --> 123:00:01.000\n마지막\n');
});

test('one-digit hours do not loosen the other timestamp fields', () => {
  for (const time of ['0:0:01,000', '0:00:1,000', '0:00:01,00', '0:00:01,0000',
    '0:60:01,000', '0:00:60,000', ':00:01,000']) {
    assert.throws(() => J.parse(`1\n${time} --> 01:00:02,000\n안녕하세요`), /잘못된 시간 표기/);
  }
});

test('whisper.cpp timestamp fallback shares the one-digit hour parser', () => {
  const raw = JSON.stringify({transcription:[{text:'안녕하세요', timestamps:{from:'0:00:01,000', to:'0:00:02,000'}}]});
  assert.deepEqual(J.parse(raw), [{start:1000, end:2000, text:'안녕하세요'}]);
});

test('literal angle brackets survive saving and reopening in every format', () => {
  const cues = J.parse('WEBVTT\n\n00:01.000 --> 00:02.000\n&lt;이름&gt; 칸과 &lt;name&gt; 칸, 3 &lt; 5 &gt; 2\nA --&gt; B');
  assert.equal(cues[0].text, '<이름> 칸과 <name> 칸, 3 < 5 > 2\nA --> B');
  for (const kind of ['srt', 'vtt', 'smi'])
    assert.deepEqual(J.parse(J.format(cues, kind)), cues, kind);
});

test('SMI and VTT keep an escaped formatting tag as text, SRT still rejects real ones', () => {
  const cues = [{start:1000, end:2000, text:'<b>는 굵게 하는 태그입니다'}];
  for (const kind of ['vtt', 'smi']) assert.deepEqual(J.parse(J.format(cues, kind)), cues, kind);
  for (const tag of ['<b>', '</b>', '<I>', '<u>', '<s>', '<font color="#ffff00">', '</font>', '<c.yellow>', '<v 진행자>', '<00:00:01.500>', '<|0.00|>', '<br>', '<br/>'])
    assert.throws(() => J.parse('1\n00:00:01,000 --> 00:00:02,000\n' + tag + '안녕하세요'), /서식/, tag);
});

test('decode UTF-8, UTF-16 and CP949 bytes', () => {
  assert.deepEqual(J.decode(Buffer.from('﻿자막', 'utf8')), {text:'자막', encoding:'UTF-8'});
  assert.deepEqual(J.decode(Buffer.from([0xFF, 0xFE, 0x90, 0xC7, 0xC9, 0xB9])), {text:'자막', encoding:'UTF-16LE'});
  assert.deepEqual(J.decode(new Uint8Array([0xC0, 0xDA, 0xB8, 0xB7]).buffer), {text:'자막', encoding:'CP949'});
  assert.throws(() => J.decode(Buffer.from([0xC0, 0xFF, 0xFF])), /CP949/);
});

test('CP949 extension syllables decode correctly or stop with a clear error', () => {
  // 똠 (8C 63) exists only in the CP949 extension, not in KS X 1001.
  const bytes = Buffer.from([0xC0, 0xDA, 0x8C, 0x63]);
  let full = false;
  try { full = new TextDecoder('euc-kr', {fatal:true}).decode(Buffer.from([0x8C, 0x63])) === '똠'; } catch {}
  if (full) assert.equal(J.decode(bytes).text, '자똠');
  else assert.throws(() => J.decode(bytes), /확장 한글/);
});

test('CP949 SMI example picks the Korean class and strips markup', () => {
  const {text, encoding} = J.decode(fs.readFileSync(example('rain-cp949.smi')));
  assert.equal(encoding, 'CP949');
  const cues = J.parse(text);
  assert.deepEqual(cues.map(c => [c.start, c.end]), rain.map(c => [c.start, c.end]));
  assert.equal(cues[0].text, '비가 그친 오후, 창문 너머로\n골목의 소리가 하나둘 돌아옵니다.');
  assert.equal(cues[1].text, rain[1].text);
});

test('SMI entities, back-to-back cues, comments and a missing final clear', () => {
  const cues = J.parse([
    '<SAMI><BODY><!-- <SYNC Start=1><P>주석 --> ',
    '<SYNC Start=1000><P Class=KRCC>A&amp;B &#54620;&#xAE00;',
    '<SYNC Start=2500><p class="krcc">둘째<BR/>줄',
    '<SYNC Start=4000><P Class=KRCC>&nbsp;',
    '<SYNC Start=4000><P Class=KRCC>마지막',
    '</BODY></SAMI>'
  ].join('\r\n'));
  assert.deepEqual(cues, [
    {start:1000, end:2500, text:'A&B 한글'},
    {start:2500, end:4000, text:'둘째\n줄'},
    {start:4000, end:7000, text:'마지막'}
  ]);
});

test('SMI without classes falls back to the first track', () => {
  assert.deepEqual(J.parse('<SAMI>\n<SYNC Start=0>가\n<SYNC Start=900>&nbsp;\n'),
    [{start:0, end:900, text:'가'}]);
  assert.deepEqual(J.parse('<SAMI><SYNC Start=0><P Class=ENCC>Hi<P Class=JPCC>やあ<SYNC Start=500><P Class=ENCC>&nbsp;'),
    [{start:0, end:500, text:'Hi'}]);
});

test('reject SMI without usable syncs', () => {
  assert.throws(() => J.parse('<SAMI><SYNC End=10>가</SAMI>'), /Start/);
  assert.throws(() => J.parse('<SAMI><SYNC Start=10>&nbsp;</SAMI>'), /자막이 없습니다/);
});

test('SMI roundtrip keeps gaps and escapes text', () => {
  const cues = [...rain, {start:17000, end:18000, text:'1 < 2 & 기호'}];
  const out = J.format(cues, 'smi');
  assert.ok(out.startsWith('﻿<SAMI>'));
  assert.match(out, /1 &lt; 2 &amp; 기호/);
  assert.equal((out.match(/&nbsp;/g) || []).length, 3);
  assert.deepEqual(J.parse(out), cues);
});

test('trim overlaps so one cue is on screen at a time', () => {
  const source = [
    {start:0, end:3000, text:'첫 자막'},
    {start:2000, end:5000, text:'둘째 자막'},
    {start:2000, end:2600, text:'같은 시각'}
  ];
  const kept = J.convert(source);
  assert.equal(kept.trimmed, 0);
  assert.match(kept.warnings.join(' '), /겹칩니다/);
  const out = J.convert(source, {trim:true});
  assert.equal(out.trimmed, 1);
  assert.deepEqual(out.cues.map(c => [c.start, c.end]), [[0, 2000], [2000, 5000], [2000, 2600]]);
  assert.match(out.warnings.join(' '), /같은 시각/);
  assert.doesNotMatch(out.warnings.join(' '), /원본이 앞 자막과 겹칩니다/);
});

test('CLI converts CP949 SMI to UTF-8 output and checks the extension', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jamak-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const cli = path.join(__dirname, '../cli.js');
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], {encoding:'utf8'});
  const srt = path.join(dir, 'out.srt');
  const result = run(example('rain-cp949.smi'), srt, '--keep');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /CP949/);
  assert.equal(J.parse(fs.readFileSync(srt, 'utf8'))[2].text, rain[2].text);
  const sami = path.join(dir, 'out.sami');
  assert.equal(run(example('rain.srt'), sami, '--trim').status, 0);
  assert.equal(J.parse(fs.readFileSync(sami, 'utf8')).at(-1).end, 17000);
  const bad = run(example('rain.srt'), path.join(dir, 'out.txt'));
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /\.smi/);
});
