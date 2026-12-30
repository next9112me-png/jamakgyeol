'use strict';
// Korean line and screen breaking. Each rule test records the v0.2.0 output it replaces.
const test = require('node:test');
const assert = require('node:assert/strict');
const J = require('../core');
const corpus = require('./ko-corpus.json');
const screens = (text, width, rows=2) =>
  J.convert([{start:0, end:10000, text}], {width, rows}).cues.map(c => c.text.split('\n'));

test('dependent nouns stay after the word they depend on', () => {
  // v0.2.0: [오늘은 집에서 간단하게 만들 수 / 있는 김치찌개 레시피를 알려] [드리겠습니다.]
  assert.deepEqual(screens('오늘은 집에서 간단하게 만들 수 있는 김치찌개 레시피를 알려 드리겠습니다.', 18),
    [['오늘은 집에서 간단하게'], ['만들 수 있는 김치찌개 레시피를', '알려 드리겠습니다.']]);
  // v0.2.0: [구독과 좋아요는 영상을 만드는 / 데 정말 큰 힘이 됩니다.]
  // v0.3.0: [구독과 좋아요는] [영상을 만드는 데 정말 / 큰 힘이 됩니다.]
  assert.deepEqual(screens('구독과 좋아요는 영상을 만드는 데 정말 큰 힘이 됩니다.', 16),
    [['구독과 좋아요는'], ['영상을 만드는 데', '정말 큰 힘이 됩니다.']]);
  // v0.2.0: [제가 처음 이 일을 시작했을 / 때만 해도 이런 날이 올] [거라고는 상상도 못 했어요.]
  assert.deepEqual(screens('제가 처음 이 일을 시작했을 때만 해도 이런 날이 올 거라고는 상상도 못 했어요.', 16),
    [['제가 처음 이 일을', '시작했을 때만 해도'], ['이런 날이 올 거라고는', '상상도 못 했어요.']]);
  // v0.2.0: [운동을 꾸준히 하려면 / 처음부터 너무 무리하지 않는] [게 중요해요.]
  assert.deepEqual(screens('운동을 꾸준히 하려면 처음부터 너무 무리하지 않는 게 중요해요.', 16),
    [['운동을 꾸준히 하려면 처음부터'], ['너무 무리하지 않는 게', '중요해요.']]);
});

test('auxiliary verbs stay with the main verb', () => {
  // v0.2.0: … [하얗게 될 때까지 볶아 / 줍니다.]
  assert.deepEqual(screens('먼저 냄비에 식용유를 두르고 돼지고기를 넣어서 겉면이 하얗게 될 때까지 볶아 줍니다.', 16),
    [['먼저 냄비에 식용유를 두르고', '돼지고기를 넣어서'], ['겉면이 하얗게 될 때까지', '볶아 줍니다.']]);
  for (const [text, joined] of [
    ['오늘 배운 내용을 다시 한번 짧게 정리해 보겠습니다.', '정리해 보겠습니다.'],
    ['우리가 흔히 알고 있는 상식 중에 사실과 다른 것들이 있어요.', '알고 있는'],
    ['처음부터 너무 무리하지 않는 편이 좋다고 생각합니다.', '무리하지 않는'],
    ['이번 주 안에 반드시 제출해야 합니다.', '제출해야 합니다.']
  ]) for (const width of [11, 13, 15]) for (const rows of [1, 2])
    assert.ok(screens(text, width, rows).flat().some(l => l.includes(joined)), joined + ' @' + width + 'x' + rows);
});

test('determiners, numerals and short adverbs stay with the next word', () => {
  // v0.2.0: [지난해 매출은 약 3억 / 5천만 원으로 전년보다] [12% 증가했습니다.]
  assert.deepEqual(screens('지난해 매출은 약 3억 5천만 원으로 전년보다 12% 증가했습니다.', 16),
    [['지난해 매출은', '약 3억 5천만 원으로'], ['전년보다 12% 증가했습니다.']]);
  // v0.2.0: [… 금요일 저녁 일곱 시에 새] [영상이 올라옵니다.]
  assert.deepEqual(screens('저희 채널에서는 매주 화요일과 금요일 저녁 일곱 시에 새 영상이 올라옵니다.', 16),
    [['저희 채널에서는 매주 화요일과'], ['금요일 저녁 일곱 시에', '새 영상이 올라옵니다.']]);
  // v0.2.0: [비행기가 예정보다 두 / 시간이나 늦게 도착해서 숙소에] [밤늦게 들어갔어요.]
  assert.deepEqual(screens('비행기가 예정보다 두 시간이나 늦게 도착해서 숙소에 밤늦게 들어갔어요.', 16),
    [['비행기가 예정보다', '두 시간이나 늦게 도착해서'], ['숙소에 밤늦게 들어갔어요.']]);
  // v0.2.0: [혹시 이 부분이 잘 / 이해가 안 되시는 분들은] …
  assert.deepEqual(screens('혹시 이 부분이 잘 이해가 안 되시는 분들은 댓글로 질문을 남겨 주세요.', 16),
    [['혹시 이 부분이 잘 이해가', '안 되시는 분들은'], ['댓글로 질문을 남겨 주세요.']]);
});

test('screens end at sentences and clauses, not on a stranded word', () => {
  // v0.2.0: [네. 맞아요. 그래서 오늘은 / 그 이야기를 해 보려고] [합니다. 준비되셨나요?]
  assert.deepEqual(screens('네. 맞아요. 그래서 오늘은 그 이야기를 해 보려고 합니다. 준비되셨나요?', 16),
    [['네. 맞아요. 그래서', '오늘은 그 이야기를'], ['해 보려고 합니다.', '준비되셨나요?']]);
  // v0.2.0: [서울시는 다음 달부터 심야 버스 / 노선을 열두 개 더 늘린다고] [밝혔습니다.]
  for (const width of [18, 20])
    assert.deepEqual(screens('서울시는 다음 달부터 심야 버스 노선을 열두 개 더 늘린다고 밝혔습니다.', width),
      [['서울시는 다음 달부터'], ['심야 버스 노선을 열두 개', '더 늘린다고 밝혔습니다.']]);
});

test('an adnominal word prefers to stay with its noun', () => {
  // v0.2.0: [할머니께서 직접 담그신 된장으로 끓인 / 국은 그 맛이 전혀 달랐어요.]
  assert.deepEqual(screens('할머니께서 직접 담그신 된장으로 끓인 국은 그 맛이 전혀 달랐어요.', 20),
    [['할머니께서 직접 담그신 된장으로', '끓인 국은 그 맛이 전혀 달랐어요.']]);
});

test('one-row wrap keeps its public shape', () => {
  assert.deepEqual(J.wrap('비가 내리고 바람이 분다.', 7), ['비가 내리고', '바람이 분다.']);
  assert.deepEqual(J.wrap('비가 내리고 바람이 분다.', 7, 2), ['비가 내리고', '바람이 분다.']);
});

test('Korean corpus snapshot', () => {
  assert.ok(corpus.sentences.length >= 20);
  for (const {text, w16, w18} of corpus.sentences) {
    assert.deepEqual(screens(text, 16).map(s => s.join('\n')), w16, text);
    assert.deepEqual(screens(text, 18).map(s => s.join('\n')), w18, text);
  }
});

test('long input stays fast', () => {
  const text = corpus.sentences.map(s => s.text).join(' ').repeat(6);
  const t = Date.now();
  const out = J.convert([{start:0, end:600000, text}], {width:40, rows:2});
  assert.ok(out.cues.length > 10);
  assert.ok(Date.now() - t < 3000);
});

test('a counted number stays with the next counted number (#5)', () => {
  // v0.3.0: [오늘 본문은 요한복음 3장 / 16절 말씀입니다]
  for (const [width, rows] of [[12, 1], [12, 2], [16, 2], [18, 1], [18, 2]])
    assert.ok(screens('오늘 본문은 요한복음 3장 16절 말씀입니다', width, rows).flat().includes('3장 16절 말씀입니다'), width + 'x' + rows);
  assert.ok(J.wrap('예배는 오전 11시 30분에 본당에서 시작합니다', 12).some(l => l.includes('11시 30분에')));
  assert.ok(J.wrap('회의는 12월 17일 오후에 열립니다', 8).some(l => l.includes('12월 17일')));
});

test('degree adverbs stay with the predicate (#2)', () => {
  // v0.3.0: [할머니께서 직접 담그신 된장으로] [끓인 국은 그 맛이 전혀 / 달랐어요.]
  assert.deepEqual(screens('할머니께서 직접 담그신 된장으로 끓인 국은 그 맛이 전혀 달랐어요.', 18),
    [['할머니께서 직접 담그신', '된장으로 끓인 국은'], ['그 맛이 전혀 달랐어요.']]);
  // v0.3.0: [… 만들 때는 설탕을 조금 / 줄이는 것이 좋습니다.]
  assert.deepEqual(screens('아이들이 좋아하는 간식을 만들 때는 설탕을 조금 줄이는 것이 좋습니다.', 16),
    [['아이들이 좋아하는 간식을'], ['만들 때는 설탕을', '조금 줄이는 것이 좋습니다.']]);
  for (const width of [8, 10, 12])
    assert.ok(J.wrap('그때 결과는 전혀 달랐어요.', width).includes('전혀 달랐어요.'), 'width ' + width);
});

test('nouns ending in ㄴ are not treated as adnominal forms (#1)', () => {
  // v0.3.0: [오늘 찍은 사진 한 / 장을 보여 드릴게요.]
  assert.deepEqual(screens('오늘 찍은 사진 한 장을 보여 드릴게요.', 12), [['오늘 찍은 사진', '한 장을'], ['보여 드릴게요.']]);
  // v0.3.0: [어제 결혼식] [사진 보내 드릴게요]
  assert.deepEqual(J.wrap('어제 결혼식 사진 보내 드릴게요', 10), ['어제 결혼식 사진', '보내 드릴게요']);
  // Real adnominal forms still hold on to their noun.
  assert.deepEqual(J.wrap('제가 가진 사진은 많지 않아요', 10), ['제가 가진 사진은', '많지 않아요']);
});

test('more nouns ending in ㄴ are not treated as adnominal forms (#7)', () => {
  // v0.3.3: [학교 / 주변 맛집을 / …], [해결 / 방안 세 가지를 / …], [아침 / 루틴 다섯 가지를 / …],
  // [형은 조용한 반면 동생은 / 활발합니다]
  assert.deepEqual(J.wrap('학교 주변 맛집을 하나씩 찾아가 보는 영상입니다', 8), ['학교 주변', '맛집을', '하나씩 찾아가', '보는 영상입니다']);
  assert.deepEqual(J.wrap('해결 방안 세 가지를 차례로 소개하겠습니다', 8), ['해결 방안', '세 가지를', '차례로', '소개하겠습니다']);
  assert.deepEqual(J.wrap('아침 루틴 다섯 가지를 직접 해 봤습니다', 10), ['아침 루틴', '다섯 가지를 직접', '해 봤습니다']);
  assert.deepEqual(J.wrap('형은 조용한 반면 동생은 활발합니다', 14), ['형은 조용한 반면', '동생은 활발합니다']);
});

test('은/는 after a verb or adjective stem is adnominal, after a noun it is a topic', () => {
  // v0.3.2 treated both as a clause edge: [… 꽃날리는 늦은 / 봄에 …], [트럼프, 손톱 깎는 / 집게 …]
  for (const [text, width, kept] of [
    ['바람 끝에 꽃날리는 늦은 봄에 서울에서 신살림을 차렸다', 14, '늦은 봄에'],
    ['트럼프, 손톱 깎는 집게 같은 것도 그 중요한 발견의 하나였다', 11, '깎는 집게'],
    ['시집가서는 시부모 보기를 아무것도 모르는 어리석은 물건같이 대접하고,', 18, '어리석은 물건같이'],
    ['다만 우연히 났다 우연히 사라지는 우리 인생을 생각했다', 18, '사라지는 우리'],
  ]) assert.ok(J.wrap(text, width).some(l => l.includes(kept)), JSON.stringify(J.wrap(text, width)));
  // A topic still makes a good edge, also for nouns that look like verb forms.
  for (const [text, width, first] of [
    ['우리 아버지는 매일 새벽에 나가십니다', 8, '우리 아버지는'],
    ['오래된 이야기는 누구나 좋아합니다', 11, '오래된 이야기는'],
    ['오늘 다룰 가치는 누구나 압니다', 11, '오늘 다룰 가치는'],
    ['하얀 눈 덮인 집은 아주 조용했다', 13, '하얀 눈 덮인 집은'],
    ['여러 장르는 서로 다르게 자랐다', 10, '여러 장르는'],
  ]) assert.equal(J.wrap(text, width)[0], first);
});
