#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const {parseArgs} = require('node:util');
const {extname} = require('node:path');
const J = require('./core');
const usage = 'jamakgyeol INPUT OUTPUT.srt|.vtt|.smi [--width 18] [--rows 2] [--offset=-250] [--rate 1] [--keep] [--trim] [--min-duration 1000]';
try {
  const {values:v, positionals:[src,dest,...extra]} = parseArgs({
    allowPositionals:true,
    options:{width:{type:'string'},rows:{type:'string'},offset:{type:'string'},
      rate:{type:'string'},'min-duration':{type:'string'},keep:{type:'boolean'},trim:{type:'boolean'},
      help:{type:'boolean',short:'h'},version:{type:'boolean',short:'v'}}
  });
  if (v.version) {
    console.log(require('./package.json').version);
  } else if (v.help || !src || !dest || extra.length) {
    console.log(usage);
    if (!v.help) process.exitCode=1;
  } else {
    const ext = extname(dest).slice(1).toLowerCase();
    const kind = ext === 'sami' ? 'smi' : ext;
    if (!['srt','vtt','smi'].includes(kind)) throw new Error('출력 파일 확장자는 .srt, .vtt, .smi 중 하나여야 합니다.');
    const {text, encoding} = J.decode(fs.readFileSync(src));
    const cues = J.parse(text);
    const options = {keep:v.keep, trim:v.trim};
    for (const key of ['width','rows','offset','rate']) if (v[key]!==undefined) options[key]=Number(v[key]);
    if (v['min-duration']!==undefined) options.minDuration=Number(v['min-duration']);
    const output = J.convert(cues,options);
    fs.writeFileSync(dest,J.format(output.cues,kind),{flag:'wx'});
    if (encoding !== 'UTF-8') console.log('Read '+encoding+' input, wrote UTF-8');
    console.log(cues.length+' → '+output.cues.length+' cues, '+output.warnings.length+' warnings');
    console.log('Split segments by word timing: '+output.timed+', by length: '+output.estimated);
    if (v.trim) console.log('Overlaps trimmed: '+output.trimmed);
    if (options.minDuration) console.log('Short cues lengthened: '+output.extended);
    for (const w of output.warnings) console.error(w);
  }
} catch(err) {
  console.error(err.code==='EEXIST' ? '출력 파일이 이미 있습니다. 새 이름을 지정하세요.' : err.message);
  process.exitCode=1;
}
