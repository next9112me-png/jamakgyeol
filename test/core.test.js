'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const J = require('../core');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const sample = fs.readFileSync(path.join(__dirname,'../examples/rain.srt'),'utf8');
const cues = J.parse(sample);
const one = text => [{start:100,end:6700,text}];
const compact = s => s.replace(/\s/g,'');
test('BOM + CRLF',()=>assert.deepEqual(J.parse('\uFEFF'+sample.replace(/\n/g,'\r\n')),cues));
for (const kind of ['srt','vtt']) test(kind+' roundtrip',()=>assert.deepEqual(J.parse(J.format(cues,kind)),cues));
test('WebVTT short timestamps and NOTE',()=>{
  assert.deepEqual(J.parse('WEBVTT\n\nNOTE temp\n\n00:00.100 --> 00:06.700\n한글'),one('한글'));
});
test('Whisper seconds',()=>assert.deepEqual(J.parse('{"segments":[{"start":0.1,"end":6.7,"text":" 한글 "}]}'),one('한글')));
test('long timeline',()=>assert.equal(J.clock(J.stamp(410000001)),410000001));
test('timing drift then offset',()=>{
  const result=J.convert(one('안녕'),{rate:1.1,offset:-50});
  assert.deepEqual(result.cues,[{start:60,end:7320,text:'안녕'}]);
});
test('preserve manual lines',()=>assert.deepEqual(J.convert(one('첫 줄\n두 번째 줄'),{keep:true}).cues,one('첫 줄\n두 번째 줄')));
test('no clipping before zero',()=>assert.throws(()=>J.convert(cues,{offset:-401})));
test('preserve number and unit',()=>assert.ok(J.wrap('모인 인원은 20 명 정도다',10).some(x=>x.includes('20 명'))));
test('family emoji stays together',()=>assert.ok(J.wrap('긴긴이야기👨‍👩‍👧‍👦끝입니다',4).some(x=>x.includes('👨‍👩‍👧‍👦'))));
test('warn about overlaps and short or dense cues',()=>{
 const x=J.convert([...one('첫 번째'),{start:6400,end:6450,text:'두 번째'}]);
 assert.equal(x.warnings.length,3);
});
test('split within original interval and respect rows, line width and glyphs',()=>{
  for(let width=4;width<=40;width++) for(const rows of [1,2]) for(const c of cues) {
    const a=J.convert([c],{width,rows}).cues;
    assert.equal(a[0].start,c.start);
    assert.equal(a.at(-1).end,c.end);
    assert.equal(compact(a.map(b=>b.text).join('')),compact(c.text));
    for(const [i,b] of a.entries()){
      assert.ok(b.end>b.start);
      if(i) assert.equal(b.start,a[i-1].end);
      assert.ok(b.text.split('\n').length<=rows);
      assert.ok(b.text.split('\n').every(t=>t.length<=width && t.length>0));
    }
  }
});
for (const [reason,s] of Object.entries({
  empty:'', reversed:'00:00:03,000 --> 00:00:02,100\n역전',
  malformed:'00:61:00,000 --> 00:62:00,000\n범위',
  missingBlank:sample.replace('\n\n','\n'), markup:sample.replace('비가','<b>비가</b>'),
  settings:'WEBVTT\n\n00:00.000 --> 00:02.000 align:start\n글',
  invalidJson:'{"segments":[{"start":null,"end":3,"text":"가"}]}'
})) test('reject '+reason,()=>assert.throws(()=>J.parse(s)));
test('CLI refuses to overwrite a destination',t=>{
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'jamak-'));
  const out=path.join(dir,'out.vtt');
  t.after(()=>{if(fs.existsSync(out)) fs.unlinkSync(out);fs.rmdirSync(dir);});
  const run=()=>spawnSync(process.execPath,[path.join(__dirname,'../cli.js'),path.join(__dirname,'../examples/rain.srt'),out,'--offset=-300']);
  assert.equal(run().status,0);
  assert.equal(J.parse(fs.readFileSync(out,'utf8'))[0].start,100);
  assert.equal(run().status,1);
});

test('CLI help starts with the installed command name', () => {
  const out = spawnSync(process.execPath, [path.join(__dirname, '../cli.js'), '--help'], {encoding:'utf8'});
  assert.equal(out.status, 0);
  assert.match(out.stdout, /^jamakgyeol INPUT OUTPUT\.srt\|\.vtt\|\.smi /);
});

test('CLI version flags print the installed package version', () => {
  const {version} = require('../package.json');
  for (const flag of ['--version', '-v']) {
    const out = spawnSync(process.execPath, [path.join(__dirname, '../cli.js'), flag], {encoding:'utf8'});
    assert.equal(out.status, 0, out.stderr);
    assert.equal(out.stdout, version + '\n');
    assert.equal(out.stderr, '');
  }
});
