# Changes

## 0.3.4

- 주변, 방안, 대안, 측면, 반면, 패턴 and 루틴 are read as nouns, so a line can break after them (`학교 주변 / 맛집을`) (#7).
- Text in angle brackets such as `<이름>`, and a literal `A --> B`, now survives saving as SRT or SMI and opening the file again. Real formatting tags in SRT are still refused.
- WebVTT: `&`, `<` and `>` are escaped on export and decoded on import (#13, #18 by @AndreLBGit).
- WebVTT: STYLE and REGION blocks are skipped (#12, #17 by @Pyara-Singh).
- Timestamps with a one-digit hour (`0:00:01,000`) are accepted (#14, #16 by @THEclaudi1).
- `jamakgyeol --version` and `-v` print the installed version (#15, #19 by @stefanraito).

## 0.3.3

- 은/는 after a verb or adjective stem (`늦은 봄에`, `깎는 집게`, `웃는`) now stays with the next word instead of counting as a topic and inviting a break. Found by running nine minutes of public-domain Korean speech through Whisper large-v3-turbo.

## 0.3.2

- 이 줄 이상해요: select a cue in the web app and report its line breaks. A dialog shows exactly what goes in (that one source sentence, how it was split, width and rows, whether word timing was present), then opens a prefilled GitHub issue in a new window. Nothing is sent automatically and no other cue or the video is included.
- A 줄바꿈 신고 (line break report) issue form for those reports.
- `jamakgyeol --help` now starts with the installed command name instead of `node cli.js`.
- README opens with a one-line English summary.
- A WebVTT version of the rain example, with a test that it parses to the same cues as the SRT file (#9, #10 by @webdesignerorangecounty).
- English glosses for the Korean examples in the English guide (#8, #11 by @Roronoa-Donald).

## 0.3.1

- Pauses between words lower the cost of breaking there, so Whisper output without punctuation changes screens where the speaker stopped (#6).
- A counted number stays with the next one: `3장 16절`, `11시 30분`, `12월 17일` (#5).
- Nouns ending in ㄴ such as 사진 and 기준 are no longer read as adnominal forms, and a native numeral stays with its counter (`한 장`) (#1).
- Degree adverbs such as 전혀, 정말 and 조금 stay with the predicate after them (#2).
- The Korean corpus grows to 25 sentences.

## 0.3.0

- Read more Whisper JSON: OpenAI API `verbose_json` with top-level `words` (with or without `segments`), whisper.cpp `-oj`/`-ojf` (millisecond offsets, sub-word tokens, timing tokens), WhisperX unaligned segments and untimed words, whisper-timestamped `text` word keys and stable-ts `NaN`.
- Word timing now matches on letters and digits, so punctuation differences between words and segment text no longer fall back to character estimates.
- Korean line breaking keeps dependent nouns, auxiliary verbs, determiners, numerals and reported speech with the words they belong to.
- Two-line screens are laid out together with the lines, so a screen ends at a sentence or clause instead of stranding one word.
- Minimum display time (`--min-duration`, 최소 표시) lengthens short cues into the following silence.
- Synthetic examples for each Whisper format and a 22-sentence Korean corpus as regression tests.

## 0.2.0

- Read CP949 (EUC-KR) and UTF-16 caption files in the browser and CLI. The file label shows the detected encoding.
- Import SAMI (`.smi`) captions: Korean `KR*` class first, `<br>` line breaks, entities and `&nbsp;` clears.
- Export SAMI as UTF-8 with a BOM, closing each cue with a blank SYNC when there is a gap.
- Optional overlap cleanup (`--trim`, 겹침 정리) ends a cue where the next one starts.
- The CLI stops instead of silently dropping CP949 extension syllables when Node's decoder lacks them.
- CI runs the tests on Node.js 20, 22 and 24.

## 0.1.0

- Local subtitle editor with optional video preview and per-cue seeking.
- Korean-aware line breaking with manual line preservation.
- Whisper word timing where available and character-weighted timing otherwise.
- Offset and rate correction, overlap and reading-speed warnings.
- SRT and WebVTT export in the browser and CLI.
