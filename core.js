// Core shared by the browser, Node library and CLI. All internal times are integer ms.
'use strict';
const Jamak = (() => {
  const segmenter = new Intl.Segmenter('ko', {granularity: 'grapheme'});
  const glyphs = text => Array.from(segmenter.segment(text), x => x.segment);
  const line = s => s.replace(/\s+/gu, ' ').trim();
  const fail = msg => { throw new Error(msg); };
  const letters = s => s.replace(/[^\p{L}\p{N}]/gu, '');
  const number = (v, label) => Number.isFinite(v) ? v : fail(label + ' 값을 확인하세요.');
  function clock(value) {
    const m = /^(?:(\d+):)?([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(value);
    if (!m) fail('잘못된 시간 표기 ' + value);
    return ((Number(m[1] || 0)*60 + Number(m[2]))*60 + Number(m[3]))*1000 + Number(m[4]);
  }
  function stamp(ms, dot = false) {
    if (!Number.isSafeInteger(ms) || ms < 0) fail('시간 범위 오류');
    const pad = n => String(Math.floor(n)).padStart(2,'0');
    return [pad(ms/3600000),pad(ms/60000%60),pad(ms/1000%60)].join(':') +
      (dot ? '.' : ',') + String(ms%1000).padStart(3,'0');
  }
  // Korean caption files are often CP949 (Windows EUC-KR). WHATWG "euc-kr" is CP949.
  function decode(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const read = (label, fatal=true) => new TextDecoder(label, {fatal}).decode(b);
    if (b[0]===0xFF && b[1]===0xFE) return {text:read('utf-16le'), encoding:'UTF-16LE'};
    if (b[0]===0xFE && b[1]===0xFF) return {text:read('utf-16be'), encoding:'UTF-16BE'};
    try { return {text:read('utf-8'), encoding:'UTF-8'}; } catch {}
    // whisper.cpp before 1.9.6 could cut a Korean token mid-character in -ojf JSON.
    // JSON is UTF-8 by definition, so replace the broken bytes instead of guessing CP949.
    const first = b.find(x => ![0x20, 0x09, 0x0A, 0x0D].includes(x));
    if (first === 0x7B || first === 0x5B) return {text:read('utf-8', false), encoding:'UTF-8(깨진 바이트 대체)'};
    let text;
    try { text = read('euc-kr'); } catch {
      fail('UTF-8, UTF-16 또는 CP949(EUC-KR) 텍스트 파일만 읽을 수 있습니다.');
    }
    if (!cp949Ready() && hasCp949Extension(b))
      fail('이 실행 환경은 CP949 확장 한글(예: 똠, 펲)을 바르게 읽지 못합니다. 브라우저 화면에서 열거나 파일을 UTF-8로 저장하세요.');
    return {text, encoding:'CP949'};
  }
  // Browsers implement the full WHATWG table. Node's ICU build decodes only KS X 1001
  // and silently mangles the 8,822 extension syllables, so detect those and refuse.
  let cp949;
  function cp949Ready() {
    if (cp949 === undefined) {
      try { cp949 = new TextDecoder('euc-kr', {fatal:true}).decode(new Uint8Array([0x8C, 0x63])) === '똠'; }
      catch { cp949 = false; }
    }
    return cp949;
  }
  function hasCp949Extension(b) {
    for (let i = 0; i < b.length; i++) {
      if (b[i] < 0x80) continue;
      const lead = b[i], trail = b[++i];
      if (lead >= 0xA1 && trail >= 0xA1) continue;
      if (lead >= 0x81 && (trail >= 0x41 && trail <= 0x5A || trail >= 0x61 && trail <= 0x7A || trail >= 0x81)) return true;
    }
    return false;
  }
  const entities = {nbsp:' ', amp:'&', lt:'<', gt:'>', quot:'"', apos:"'"};
  function unescape(s) {
    return s.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));?/gi, (all, dec, hex, name) => {
      const code = dec ? Number(dec) : hex ? parseInt(hex, 16) : NaN;
      if (Number.isFinite(code)) return code <= 0x10FFFF ? String.fromCodePoint(code) : all;
      return entities[name.toLowerCase()] ?? all;
    });
  }
  // SAMI: each SYNC shows its text until the next SYNC. An empty paragraph (&nbsp;) clears.
  // With several caption classes, Korean (KR*) wins, otherwise the first class found.
  const SMI_TAIL = 3000;
  function smi(s) {
    const body = s.replace(/<!--[\s\S]*?-->/g, '').replace(/<\/(?:body|sami)\s*>[\s\S]*$/i, '');
    const syncs = body.split(/<sync\b/i).slice(1).map((part, i) => {
      const close = part.indexOf('>');
      const time = /\bstart\s*=\s*["']?(\d+)/i.exec(close < 0 ? '' : part.slice(0, close));
      if (!time) fail((i+1)+'번 SYNC의 Start 값을 확인하세요.');
      const content = part.slice(close+1);
      const paras = [];
      const tag = /<p\b([^>]*)>/gi;
      let m, from = 0, kind = '';
      while ((m = tag.exec(content))) {
        if (m.index > from || paras.length) paras.push({kind, html:content.slice(from, m.index)});
        kind = (/\bclass\s*=\s*["']?([\w-]+)/i.exec(m[1]) || [,''])[1].toUpperCase();
        from = tag.lastIndex;
      }
      paras.push({kind, html:content.slice(from)});
      return {time:Number(time[1]), paras:paras.map(p => ({kind:p.kind, text:unescape(
        p.html.replace(/\s+/g, ' ').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')
      ).split('\n').map(line).filter(Boolean).join('\n')}))};
    });
    if (!syncs.length) fail('SMI 파일에서 SYNC를 찾지 못했습니다.');
    const kinds = [...new Set(syncs.flatMap(x => x.paras.map(p => p.kind)))];
    const pick = kinds.find(k => /^KR/.test(k)) ?? kinds.find(Boolean) ?? '';
    const track = syncs.map(x => ({time:x.time,
      text:x.paras.filter(p => p.kind === pick || !p.kind).map(p => p.text).filter(Boolean).join('\n')}))
      .sort((a, b) => a.time - b.time);
    return track.flatMap((x, i) => {
      if (!x.text) return [];
      const next = track.slice(i+1).find(y => y.time > x.time);
      return [{start:x.time, end:next ? next.time : x.time + SMI_TAIL, text:x.text}];
    });
  }
  // Whisper-family JSON. Times stay in seconds on word lists, as Whisper writes them.
  // openai/whisper, faster-whisper wrappers, WhisperX, stable-ts: segments[] with words[].
  // whisper-timestamped: words keyed "text". OpenAI API verbose_json: top-level words[].
  // whisper.cpp -oj/-ojf: transcription[] in milliseconds, with tokens[] for -ojf.
  const GAP = 1500;
  function whisper(s) {
    let json;
    try { json = JSON.parse(s); } catch (err) {
      // stable-ts writes bare NaN for missing values.
      try { json = JSON.parse(s.replace(/([:,[]\s*)-?(?:NaN|Infinity)(?=\s*[,}\]])/g, '$1null')); } catch { throw err; }
    }
    if (Array.isArray(json)) return segmentsOf(json);
    if (!json || typeof json !== 'object') fail('Whisper JSON 형식이 아닙니다.');
    if (Array.isArray(json.transcription)) return transcription(json.transcription);
    const words = Array.isArray(json.words) && json.words.length ? json.words : null;
    if (Array.isArray(json.segments) && json.segments.length) {
      const cues = segmentsOf(json.segments);
      if (words && !cues.some(c => c.words)) attach(cues, words.map(word));
      return cues;
    }
    if (words) return fromWords(words.map(word), json.text);
    if (Array.isArray(json.segments)) return [];
    fail('Whisper segments 배열이 필요합니다.');
  }
  const word = w => w && typeof w === 'object' ? {word:typeof w.word === 'string' ? w.word : w.text, start:w.start, end:w.end} : w;
  function segmentsOf(list) {
    return list.flatMap((x,i) => {
      const text = typeof x?.text === 'string' ? x.text.trim() : fail((i+1)+'번 text 누락');
      if (!text) return [];
      const cue = {start:Math.round(number(x.start,'start')*1000), end:Math.round(number(x.end,'end')*1000), text};
      // WhisperX leaves words empty when a segment could not be aligned.
      if (Array.isArray(x.words) ? x.words.length : x.words !== undefined)
        cue.words = Array.isArray(x.words) ? x.words.map(word) : x.words;
      return [cue];
    });
  }
  // Give each word to the segment that contains its midpoint, or else the nearest one.
  function attach(cues, words) {
    for (const w of words) {
      if (!Number.isFinite(w?.start) || !Number.isFinite(w?.end)) continue;
      const mid = (w.start + w.end) * 500;
      let best = cues[0];
      for (const c of cues) {
        const d = mid < c.start ? c.start - mid : mid > c.end ? mid - c.end : 0;
        const e = mid < best.start ? best.start - mid : mid > best.end ? mid - best.end : 0;
        if (d < e) best = c;
      }
      (best.words ??= []).push(w);
    }
  }
  // Word-only output: recover punctuation from the full text, then start a new segment
  // after a sentence ends or the speaker pauses.
  function fromWords(words, text) {
    words.forEach((w,i) => {
      if (typeof w?.word !== 'string' || !Number.isFinite(w.start) || !Number.isFinite(w.end))
        fail((i+1)+'번 단어의 word, start, end 값을 확인하세요.');
    });
    let surface = words.map(w => w.word.trim());
    if (typeof text === 'string') {
      const spelled = [];
      let at = 0;
      for (const w of words) {
        const want = letters(w.word);
        let from = at, got = '';
        while (at < text.length && got.length < want.length) got += letters(text[at++]);
        while (at < text.length && !/[\s\p{L}\p{N}]/u.test(text[at])) at++;
        if (got !== want) { spelled.length = 0; break; }
        spelled.push(text.slice(from, at).trim());
      }
      if (spelled.length === words.length) surface = spelled;
    }
    const cues = [];
    let group = [];
    words.forEach((w,i) => {
      group.push(i);
      const next = words[i+1];
      if (next && !/[.?!…。？！]["”’)]?$/u.test(surface[i]) && next.start*1000 - w.end*1000 < GAP) return;
      const start = Math.round(words[group[0]].start*1000);
      cues.push({start, end:Math.max(start+1, Math.round(w.end*1000)),
        text:group.map(j => surface[j]).join(' '), words:group.map(j => words[j])});
      group = [];
    });
    return cues;
  }
  // whisper.cpp writes offsets in ms. With -ojf, tokens that begin with a space start a
  // word; bracketed special tokens such as [_BEG_] and [_TT_50] are timing markers.
  function transcription(list) {
    return list.flatMap((x,i) => {
      const text = typeof x?.text === 'string' ? x.text.trim() : fail((i+1)+'번 text 누락');
      if (!text) return [];
      const ms = key => Number.isFinite(x.offsets?.[key]) ? Math.round(x.offsets[key]) :
        typeof x.timestamps?.[key] === 'string' ? clock(x.timestamps[key]) : fail((i+1)+'번 offsets 값을 확인하세요.');
      const cue = {start:ms('from'), end:ms('to'), text};
      const words = [];
      for (const t of Array.isArray(x.tokens) ? x.tokens : []) {
        if (typeof t?.text !== 'string' || /^\[_[^\]]*\]$/.test(t.text)) continue;
        if (!Number.isFinite(t.offsets?.from) || !Number.isFinite(t.offsets?.to)) { words.length = 0; break; }
        const [from, to] = [t.offsets.from/1000, t.offsets.to/1000];
        if (!words.length || /^\s/.test(t.text)) words.push({word:t.text, start:from, end:to});
        else { words.at(-1).word += t.text; words.at(-1).end = to; }
      }
      if (words.length) cue.words = words;
      return [cue];
    });
  }
  const vttEntities = {nbsp:'\u00a0', lrm:'\u200e', rlm:'\u200f'};
  function decodeVtt(text) {
    return text.replace(/&(amp|lt|gt|quot|apos|nbsp|lrm|rlm|#\d+|#[xX][\da-fA-F]+);/g,
      (ref, name) => {
        const value = vttEntities[name] ?? unescape(ref);
        // Numeric references must not introduce new cue boundaries.
        return /[\r\n]/.test(value) ? ' ' : value;
      });
  }
  // SRT cannot escape text, so only real formatting tags, Whisper tokens and stray timing
  // lines are refused there; <이름> and A --> B are literal. VTT has &lt;, so any tag counts.
  const SRT_MARKUP = /<\/?(?:b|i|u|s|em|strong|font|span|br|p|div|ruby|rt|c|v|lang)(?:[\s.][^>\n]*)?\/?>|<[\d:.,]+>|<\|[^>\n]*\|>|\d\s*-->\s*\d/i;
  const MARKUP = /<[^>\n]+>|-->/;
  function parse(raw) {
    const s = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
    const vtt = /^WEBVTT(?:\s|$)/.test(s);
    let cues, markup = MARKUP;
    // smi() has already removed the tags, so what is left is text.
    if (/^</.test(s) && /<sync\b/i.test(s)) { cues = smi(s); markup = null; }
    else if (/^[{[]/.test(s)) cues = whisper(s);
    else {
      if (!vtt) markup = SRT_MARKUP;
      const blocks = s.split(/\n[ \t]*\n+/);
      if (vtt) {
        if (blocks.shift().includes('-->')) fail('WEBVTT 헤더 뒤에 빈 줄을 넣어 주세요.');
      }
      cues = blocks.filter(b=>!/^NOTE(?:\s|$)/.test(b) &&
        !(vtt && /^(?:STYLE|REGION)[ \t]*(?:\n|$)/.test(b) && !b.includes('-->'))).map((b,i)=>{
        const lines = b.split('\n');
        if (!lines[0].includes('-->')) lines.shift();
        const times = /^(\S+)\s+-->\s+(\S+)$/.exec((lines.shift() || '').trim());
        if (!times || lines.some(t=>vtt ? t.includes('-->') : /\d\s*-->\s*\d/.test(t))) fail((i+1)+'번 구간의 시간과 빈 줄을 확인하세요.');
        return {start:clock(times[1]), end:clock(times[2]), text:lines.join('\n').trim()};
      });
    }
    if (!cues.length) fail('읽을 수 있는 자막이 없습니다.');
    cues.forEach(({start,end,text},i)=>{
      if (![start,end].every(Number.isSafeInteger) || start < 0 || start >= end)
        fail((i+1)+'번 시작과 종료 시간을 확인하세요.');
      // Only the original cue can contain markup. Decoded brackets are literal text.
      if (!text.trim() || markup?.test(text) || /\n[ \t]*\n/.test(text))
        fail((i+1)+'번은 서식 없는 일반 텍스트만 지원합니다.');
      if (vtt) cues[i].text = decodeVtt(text);
      if (i && start < cues[i-1].start) fail((i+1)+'번 시작 시간이 앞 자막보다 이릅니다.');
    });
    return cues;
  }
  const escape = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  // UTF-8 with BOM so Windows players do not fall back to CP949. A blank SYNC closes a
  // cue whenever there is a gap; an overlapping cue is cut where the next one starts.
  function formatSmi(cues) {
    const rows = [];
    cues.forEach(({start,end,text},i) => {
      rows.push('<SYNC Start='+start+'><P Class=KRCC>'+text.split('\n').map(escape).join('<br>'));
      if (!cues[i+1] || cues[i+1].start > end) rows.push('<SYNC Start='+end+'><P Class=KRCC>&nbsp;');
    });
    return '﻿<SAMI>\n<HEAD>\n<TITLE>Jamakgyeol</TITLE>\n<STYLE TYPE="text/css">\n<!--\n' +
      'P { margin:2pt 8pt; text-align:center; font-family:sans-serif; color:white; }\n' +
      '.KRCC { Name:Korean; lang:ko-KR; SAMIType:CC; }\n-->\n</STYLE>\n</HEAD>\n<BODY>\n' +
      rows.join('\n') + '\n</BODY>\n</SAMI>\n';
  }
  function format(cues, kind='srt') {
    if (kind === 'smi') return formatSmi(cues);
    if (!['srt','vtt'].includes(kind)) fail('srt, vtt, smi 중에서 형식을 선택하세요.');
    const v = kind === 'vtt';
    return (v ? 'WEBVTT\n\n' : '') + cues.map(({start,end,text},i)=>
      (v ? '' : (i+1)+'\n') + stamp(start,v)+' --> '+stamp(end,v)+'\n'+(v ? escape(text).replace(/\u00a0/g,'&nbsp;') : text)
    ).join('\n\n') + '\n';
  }

  // Line breaking without a morphological analyser: a cost for every gap between two
  // words. a is the text before the gap, b the text after it. Lower is a better break.
  const UNIT = /^(?:명|개|원|년|월|일|분|초|회|시|대|시간|배|살|번|장|권|층|호|가지|주|억|만|천|백|조|퍼센트|kg|km|cm|mm|m|g|GB|MB|%)/iu;
  // Determiners, native numerals and short adverbs that belong to the next word.
  const MODIFIER = /(?:^|\s)(?:새|각|두|세|네|한|몇|이|그|저|첫|다|모든|어느|무슨|매|총|약|단|딱|및|안|못|잘|더|꼭|좀|제|저희|이런|그런|저런|어떤|여러|온갖|맨|다섯|여섯|일곱|여덟|아홉|열|열한|열두|스무|무려|최대|최소)$/u;
  // Degree and negative adverbs lean on the predicate after them: 전혀 / 달랐어요 reads badly.
  const ADVERB = /(?:^|\s)(?:전혀|별로|결코|절대|절대로|너무|정말|진짜|아주|매우|몹시|무척|가장|제일|훨씬|더욱|꽤|상당히|거의|조금|많이|자주|항상|이미|아직|벌써|다시|같이|함께|미리|곧|바로|그냥|계속)$/u;
  // A dependent noun (수, 것, 때, 데 …) with an optional particle cannot open a line.
  const DEPENDENT = /^(?:수|것|거|게|걸|건|겁니다|데|때|줄|적|리|뿐|듯|척|채|만큼|대로|뻔|지|중|등|때문)(?:들)?(?:이|가|은|는|을|를|도|만|에|에서|에는|엔|으로|로|이다|입니다|이에요|예요|이죠|죠|라고|라고는|이라고|부터|까지|이나|밖에|처럼|요)?(?:\s|$|[,.?!…])/u;
  const ADNOMINAL = /(?:있는|없는|하는|되는|않는|같은|싶은|라는|다는|이라는|던|(?:^|\s)(?:큰|긴|센|흰|빈|쓴|헌|싼|짠|찬|단|뜬|든|된|온|간|난|본|준|한))$/u;
  // Final syllables with ㄴ that are far more often a noun or particle than an adnominal
  // ending, and common nouns whose last syllable is ambiguous (사진 vs 가진).
  const TOPIC_LIKE = '만엔선란간원분천년번전반문산편관신인본건견련론민혼연';
  // 은 and 는 end both a topic (집은, 나는) and an adnominal form (늦은, 웃는). A noun with a
  // final consonant takes 은, so a consonant before 는 is always a verb: 웃는, 깎는, 찾는.
  // The rest is decided by stems that no common noun ends in, then by whole words.
  const VERB_EUN = /(?:[좋많높깊넓좁짧젊늙늦얕얇굵밝맑붉싫옳찮낡옅짙받읽찾앉얻넣놓깎닦씻맺섞겪묶볶꺾닮젖맞잃잊믿벗낳쌓쫓끊뚫긁밟굶붙맡찍뽑]|(?:^|살아)남|어리석|^(?:작|적|낮|검|잡|죽|먹|익|넘|지|품))은$/u;
  const VERB_NEUN = new RegExp('(?:' + [
    '르', '시키', '버리', '드리', '뜨리', '만드', '쓰', '[어워려러라]지', '날리',
    '(?:[어여려쳐러라나와]|.아)가', '(?:[아어여려러져나]|다가)오', '[아어여해려겨워춰]주', '[아어여해려겨]보',
    '(?:[어려여해]|.아)내', '[여어]드', '(?:[하보주오으되계모마])시',
    '^(?:가|오|보|사|자|타|서|노|도|부|우|드|뜨|끄|내|꾸|추|두|푸|치|떼|깨)',
    '^(?:옮기|남기|즐기|맡기|웃기|생기|챙기|넘기|숨기|벗기|지키|내리|올리|달리|열리|걸리|들리|기다리|흘리|알리|돌리|때리|그리|누리|풀리|팔리|몰리)',
    '^(?:보이|쌓이|쓰이|모이|붙이|줄이|움직이|놓이|섞이|기울이|받아들이|커지|터지|빠지|꺼지|켜지|퍼지|던지|만지)',
    '^(?:마치|외치|고치|미치|가르치|부딪치|넘치|펼치|그치|비치|지치|싸우|키우|채우|세우|태우|지우|치우|피우|비우|깨우|나누|바꾸|꿈꾸|가꾸)',
    '(?:다니|[어러]나|나타나|끝나|떠나|만나|벗어나|가리키|이끄|담그)',
    '^(?:불리|끊기|꾸미|바뀌|모으|나뉘|사들이|느끼|뛰|춤추|멈추|띄우|맞추|갖추|감추|낮추|늦추|비추|미루|이루|다루|떠드|보내|꺼내|끝내|지내|나타내|건네)',
  ].join('|') + ')는$', 'u');
  const NOUN_NEUN = /(?:장르|도라지)는$/u;
  const NOUN_N = /^(?:사진|기준|수준|표준|행운|자신|당신|화면|장면|이번|저번|지난번|요즘엔|주변|방안|대안|측면|반면|패턴|루틴)$/u;
  // A native numeral and its counter: 한 장, 두 번, 세 시간.
  const NUMERAL = /(?:^|\s)(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|열한|열두|스무|몇)$/u;
  const COUNTER = /^(?:장|개|명|분|번|권|잔|살|시|시간|가지|마리|벌|대|곳|군데|달|주|해|층|켤레|병|통|줄|번째)(?:[이가을를은는도만에의째]|에서|으로|씩|이나|밖에|까지|부터)?(?:\s|$|[,.?!…])/u;
  const syllable = ch => { const c = ch.charCodeAt(0) - 0xAC00; return c >= 0 && c < 11172 ? c : -1; };
  // An auxiliary verb stays with the verb it follows: 볶아 줍니다, 알려 드릴게요,
  // 정리해 보겠습니다, 알고 있는, 무리하지 않는, 해야 합니다, 하려고 합니다, 될 것 같아요.
  function auxiliary(word, b) {
    const last = word.slice(-1);
    if (/[아어여해워줘봐려겨셔쳐켜펴혀져러써꺼떠돼놔둬춰]$/u.test(word) && (word.length > 1 || /[해써봐]/u.test(last)) &&
        /^(?:주|줘|줍|줄|준|줬|드리|드릴|드립|드렸|드려|드린|보|봐|봅|볼|본|봤|놓|놔|둬|두|버리|버려|버렸|버린|버릴|있|계시|계세|싶)/u.test(b)) return true;
    if (/고$/u.test(word) && /^(?:있|계시|계세|싶)/u.test(b)) return true;
    if (word.length > 1 && /지$/u.test(word) && /^(?:않|못하|못해|못했|못합|마세|말|마)/u.test(b)) return true;
    if (word.length > 1 && /게$/u.test(word) && /^(?:되|됐|돼|됩|될)/u.test(b)) return true;
    if (/(?:야|려고)$/u.test(word) && word.length > 1 && /^(?:하|했|합|할|해|돼|됩|되)/u.test(b)) return true;
    if (/(?:^|\s)(?:것|거|듯|척|모양|편)$/u.test(word) && /^같/u.test(b)) return true;
    if (/만$/u.test(word) && /^(?:해도|하면|하더라도)/u.test(b)) return true;
    return false;
  }
  function adnominal(word) {
    if (ADNOMINAL.test(word)) return true;
    const last = word.slice(-1), c = syllable(last);
    if (last === '는') return syllable(word.slice(-2,-1)) % 28 > 0 || (VERB_NEUN.test(word) && !NOUN_NEUN.test(word));
    if (last === '은') return VERB_EUN.test(word);
    return Array.from(word).length > 1 && c >= 0 && c % 28 === 4 && !TOPIC_LIKE.includes(last) && !NOUN_N.test(word);
  }
  function penalty(a, b) {
    if (!b) return 0;
    if (/^[,.!?…:;。，？！%)\]}〉」”’]/u.test(b) || /[(\[{〈「“‘]$/u.test(a)) return 600;
    if (/[.!?…。？！][”’)]?$/u.test(a)) return 0;
    if (/[,，:;]$/u.test(a)) return 2;
    if (/\d[\d,.]*(?:조|억|만|천|백)?$/u.test(a) && (/^\d/u.test(b) || UNIT.test(b))) return 160;
    // A counted number followed by another one reads as one unit: 3장 16절, 2시 30분, 12월 17일.
    if (/\d[년월일장절시분초층동호권부편회차]$/u.test(a) && /^\d/u.test(b)) return 160;
    const word = a.split(' ').pop();
    if (/(?:^|\s)(?:수|줄|적|리)(?:가|도|는|밖에)?$/u.test(a) && /^(?:있|없|않|모르)/u.test(b)) return 120;
    // After an adnominal ending (ㄴ or ㄹ) a dependent noun is part of the same phrase.
    if (DEPENDENT.test(b)) return [4, 8].includes(syllable(word.slice(-1)) % 28) ? 150 : 90;
    if (auxiliary(word, b)) return 90;
    // A quotation (…다고, …라고) belongs with the verb that reports it.
    if (/(?:다고|라고|냐고|자고)$/u.test(word) && /^(?:밝|말|전|했|합|하|생각|주장|설명|강조|덧붙|물|답|알려)/u.test(b)) return 60;
    if (NUMERAL.test(a) && COUNTER.test(b)) return 160;
    if (MODIFIER.test(a)) return 60;
    if (ADVERB.test(a)) return 40;
    if (adnominal(word)) return 25;
    if (/(?:지만|는데|니까|고|며|면|서|은|는|에서|으로|에게|한테|부터|까지|처럼)$/u.test(a)) return 6;
    return 13;
  }
  // Lay text out in screens of up to `rows` lines. A screen break costs more than a line
  // break, so a screen tends to end where a sentence or clause does. `gaps` maps the
  // letter offset where a word starts to the silence before it in ms: a pause of 0.2 s
  // starts to lower the cost of breaking there, and 1 s or more lowers it by PAUSE.
  const LINE = 22, SCREEN = 30, PAUSE = 20;
  function layout(text, width, rows=1, gaps) {
    const units = glyphs(line(text));
    const n = units.length;
    const ink = new Int32Array(n+1);
    units.forEach((u,i) => { ink[i+1] = ink[i] + (u===' ' ? 0 : 1); });
    const spelled = new Int32Array(n+1);
    units.forEach((u,i) => { spelled[i+1] = spelled[i] + letters(u).length; });
    const edge = new Float64Array(n+1);
    for (let j=1; j<n; j++) if (units[j-1]!==' ') {
      const k = units[j]===' ' ? j+1 : j;
      edge[j] = penalty(units.slice(Math.max(0,j-8),j).join(''), units.slice(k,k+8).join('')) + (k===j ? 240 : 0);
      const pause = k>j && gaps?.get(spelled[k]);
      if (pause > 200) edge[j] -= PAUSE*Math.min(1, (pause-200)/800);
    }
    const memo = [];
    const lines = i => {
      if (memo[i]) return memo[i];
      const out = memo[i] = [];
      for (let j=i+1; j<=Math.min(n,i+width); j++) {
        if (units[j-1]===' ') continue;
        const slack = width-(j-i);
        out.push({j, k:units[j]===' ' ? j+1 : j, cost:LINE+slack*slack*(j===n ? .15 : .32)});
      }
      return out;
    };
    const cost = new Float64Array(n+1).fill(Infinity), plan = new Array(n+1);
    cost[n] = 0;
    // Screens with very little text flash by: each glyph short of the floor costs more.
    const floor = Math.min(8, Math.floor(width*rows/3));
    const close = (i, k, base, shape) => {
      const short = Math.max(0, floor-(ink[k]-ink[i]));
      const score = base + short*short*8 + (k===n ? 0 : cost[k] + SCREEN + edge[k-(units[k-1]===' ' ? 1 : 0)]*3);
      if (score < cost[i]) { cost[i] = score; plan[i] = shape; }
    };
    for (let i=n-1; i>=0; i--) {
      if (units[i]===' ') continue;
      for (const first of lines(i)) {
        close(i, first.k, first.cost, [[i, first.j]]);
        if (rows < 2 || first.k >= n) continue;
        for (const second of lines(first.k))
          close(i, second.k, first.cost + edge[first.j] + second.cost, [[i, first.j], [first.k, second.j]]);
      }
    }
    const screens = [];
    for (let i=0; i<n; i=plan[i].at(-1)[1] + (units[plan[i].at(-1)[1]]===' ' ? 1 : 0))
      screens.push(plan[i].map(([a,b]) => units.slice(a,b).join('')));
    return screens;
  }
  const wrap = (text, width, rows=1) => layout(text, width, rows).flat();
  // Trust a word track only when its letters and digits spell the segment text. Each
  // cut is the next word's start, or the previous word's end when the aligner gave no
  // start (WhisperX numbers), so the outer interval and continuity are preserved.
  function wordTrack(c) {
    if (!Array.isArray(c.words) || !c.words.length) return null;
    const time = v => v === undefined ? undefined : Number.isFinite(v) ? Math.round(v*1000) : NaN;
    const starts = new Map(), gaps = new Map();
    let phrase = '', latest = -Infinity, previous;
    for (const w of c.words) {
      if (!w || typeof w.word !== 'string') return null;
      const a = time(w.start), b = time(w.end);
      if (Number.isNaN(a) || Number.isNaN(b) || a !== undefined && b !== undefined && b < a) return null;
      if (a !== undefined) { if (a < latest) return null; latest = a; }
      if (letters(w.word)) {
        const cut = a ?? previous;
        if (cut !== undefined) starts.set(phrase.length, cut);
        if (a !== undefined && previous !== undefined) gaps.set(phrase.length, a - previous);
        phrase += letters(w.word);
      }
      previous = b ?? previous;
    }
    return phrase === letters(c.text) ? {starts, gaps} : null;
  }
  function wordCuts({starts}, c, groups) {
    let pos = 0, last = c.start;
    const cuts = groups.slice(0,-1).map(g => { pos += letters(g).length; return starts.get(pos); });
    return cuts.every(t => Number.isSafeInteger(t) && t > last && t < c.end && (last = t)) ? cuts : null;
  }
  function convert(cues, {width=18,rows=2,offset=0,rate=1,keep=false,trim=false,minDuration=0}={}) {
    if (!Number.isInteger(width) || width<4 || width>80) fail('한 줄은 4~80자로 지정하세요.');
    if (![1,2].includes(rows)) fail('줄 수는 1 또는 2입니다.');
    if (!Number.isSafeInteger(offset) || !Number.isFinite(rate) || rate<=0) fail('보정값을 확인하세요.');
    if (!Number.isInteger(minDuration) || minDuration<0 || minDuration>10000) fail('최소 표시 시간은 0~10000ms로 지정하세요.');
    const result = [], warnings = [];
    let latest = 0, timed=0, estimated=0;
    for (const [i,c] of cues.entries()) {
      const start = Math.round(c.start*rate)+offset, end = Math.round(c.end*rate)+offset;
      if (start<0 || end<=start || !Number.isSafeInteger(end)) fail((i+1)+'번 시간 보정 범위 초과');
      if (start<latest && !trim) warnings.push((i+1)+'번 원본이 앞 자막과 겹칩니다.');
      latest = Math.max(latest,end);
      const track = keep ? null : wordTrack(c);
      const groups = keep ? [c.text] : layout(c.text,width,rows,track?.gaps).map(s=>s.join('\n'));
      const cuts = groups.length>1 && track ? wordCuts(track,c,groups) : null;
      if (groups.length>1) {
        if(cuts) timed++;
        else {
          estimated++;
          if(c.words!==undefined) warnings.push((i+1)+'번 단어 시각이 맞지 않아 글자 수로 나눴습니다.');
        }
      }
      const weights = groups.map(g=>glyphs(g.replace(/\s/gu,'')).length);
      const total = weights.reduce((a,b)=>a+b,0);
      let cursor = start, done = 0;
      groups.forEach((g,j)=>{
        done += weights[j];
        const finish = j===groups.length-1 ? end : cuts ?
          Math.round(cuts[j]*rate)+offset : start + Math.round((end-start)*(done/total));
        if (finish<=cursor) fail((i+1)+'번 구간이 너무 짧습니다. 원문 유지를 선택하세요.');
        // `source` (non-enumerable) points back at the input cue, for the UI's line report.
        result.push(Object.defineProperty({start:cursor,end:finish,text:g},'source',{value:i}));
        cursor=finish;
      });
    }
    result.sort((a,b)=>a.start-b.start);
    // Optional cleanup: end each cue where the next one begins, so only one is on screen.
    let trimmed=0;
    if (trim) result.forEach((c,i)=>{
      const next=result[i+1];
      if (!next || c.end<=next.start) return;
      if (next.start>c.start) { c.end=next.start; trimmed++; }
      else warnings.push((i+1)+'번 결과가 다음 자막과 같은 시각에 시작해 겹침을 정리하지 못했습니다.');
    });
    // Optional floor: lengthen a short cue into the silence after it, never into the next cue.
    let extended=0;
    if (minDuration) result.forEach((c,i)=>{
      const next=result[i+1];
      const limit=Math.min(c.start+minDuration, next ? next.start : Infinity);
      if (c.end-c.start<minDuration && limit>c.end) { c.end=limit; extended++; }
    });
    result.forEach(({start,end,text},i)=>{
      if (end-start<800) warnings.push((i+1)+'번 결과의 노출 시간이 0.8초 미만입니다.');
      if (glyphs(text.replace(/\s/gu,'')).length*1000 > (end-start)*15)
        warnings.push((i+1)+'번 결과가 초당 15자를 초과합니다.');
    });
    return {cues:result,warnings,timed,estimated,trimmed,extended};
  }
  // A prefilled GitHub issue for one badly broken line. Only the one source sentence and
  // how it was split go in; nothing is sent, the caller just opens the URL.
  const REPO = 'https://github.com/next9112me-png/jamakgyeol/issues/new';
  function clip(s, max) {
    const g = glyphs(s);
    return g.length > max ? g.slice(0,max).join('').trimEnd()+'…' : s;
  }
  function report({source, parts, picked=0, width, rows, keep=false, words=false, version=''}) {
    const text = clip(String(source).trim(), 400);
    const shown = parts.slice(0,12).map((p,i) =>
      (i===picked ? '* ' : '  ')+'['+(i+1)+'] '+clip(p,120).replace(/\n/g,'\n      '));
    if (parts.length > shown.length) shown.push('  … 외 '+(parts.length-shown.length)+'개');
    if (picked < shown.length) shown.push('(* 고른 자막)');
    const fields = [
      ['source', '원문 문장', text],
      ['result', '자막결이 나눈 결과', shown.join('\n')],
      ['settings', '설정', keep ? '원문 줄바꿈 유지' :
        '한 줄 '+width+'자 · 화면당 '+rows+'줄 · 단어 시각 '+(words ? '있음' : '없음')],
    ];
    if (version) fields.push(['version', '버전', version]);
    const title = '줄바꿈 신고: '+clip(text.replace(/\s+/g,' '), 30);
    const query = [['template','linebreak.yml'],['title',title],...fields.map(([id,,v])=>[id,v])]
      .map(([k,v]) => k+'='+encodeURIComponent(v)).join('&');
    return {title, fields:fields.map(([id,label,value])=>({id,label,value})), url:REPO+'?'+query};
  }
  return {decode,parse,format,convert,wrap,stamp,clock,report};
})();
if (typeof module !== 'undefined') module.exports = Jamak;
