# Jamakgyeol · 자막결

Korean subtitle reflow and timing adjustment, locally in a browser or Node.js. Read SRT, plain WebVTT, SAMI (`.smi`) or Whisper JSON (openai/whisper, OpenAI API `verbose_json`, whisper.cpp, WhisperX, faster-whisper wrappers) in UTF-8, UTF-16 or CP949 (EUC-KR). Export SRT, WebVTT or SAMI as UTF-8. No server, analytics, API key or runtime dependencies.

**[Open in your browser](https://next9112me-png.github.io/jamakgyeol/)** · [Download the standalone HTML](https://github.com/next9112me-png/jamakgyeol/releases/latest/download/jamakgyeol.html) · [한국어](../README.md) · [MIT](../LICENSE)

## From Whisper output to readable captions

Whisper writes a whole utterance as one cue. Saved with Whisper's own SRT writer, the second segment of the [synthetic example](../examples/openai-verbose.json) stays on screen for almost seven seconds as one 38-character line:

```
00:00:05,400 --> 00:00:12,300
먼저 돼지고기 200g을 넣고 겉면이 하얗게 될 때까지 볶아 줍니다.
```

`node cli.js examples/openai-verbose.json result.srt --width 16` splits it into screens of at most two lines and changes screens at the recorded start of a word, here “겉면이” (“the surface”) after a 1.2-second pause:

| Start | End | Caption |
|---|---|---|
| 00:00:05,400 | 00:00:09,100 | 먼저 돼지고기 200g을 넣고 |
| 00:00:09,100 | 00:00:12,300 | 겉면이 하얗게 될 때까지<br>볶아 줍니다. |

In English, the two cues read “First, add two hundred grams of pork” and “stir-fry until the outside turns white.”

The [whisper.cpp](../examples/whispercpp.json), [WhisperX](../examples/whisperx.json) and [word-only OpenAI API](../examples/openai-words.json) examples give the same result.

## Browser

Open the downloaded HTML in a modern browser, or open `index.html` from the extracted source tree. The interface is in Korean. Use **파일 열기** to load captions, **영상 열기** to preview a local video, and **자막 저장** to save. Click a cue to seek. Files stay in the browser. Save before closing. If a cue reads badly, select it and press **이 줄 이상해요** ("this line looks wrong"): it shows the one sentence, its split and the width/rows settings, then opens a prefilled GitHub issue in a new window. Nothing is sent until you submit it there.

Choose 4–80 grapheme clusters per line and one or two lines per cue. Use **원문 줄바꿈 유지** to keep existing line breaks. Positive offsets delay captions. To correct drift, a rate of 1.01 moves 100 seconds to 101 seconds before applying the offset. Tick **겹침 정리** (or pass `--trim`) to end each cue where the next one starts. Set **최소 표시** (or `--min-duration 1000`) to lengthen cues shorter than that many milliseconds into the silence after them, never past the start of the next cue.

## CLI

With Node.js 20 or later, run it without installing:

```sh
npx jamakgyeol input.json output.srt --width 16
```

From a clone, run `node cli.js` in the project root. The output extension (`.srt`, `.vtt`, `.smi`) selects the format. Existing output files are never overwritten by the CLI.

```sh
node cli.js examples/words.json output.srt --width 7 --rows 1
node cli.js examples/rain.srt adjusted.vtt --keep --rate 1.001 --offset=-250
node cli.js examples/rain-cp949.smi output.srt --width 16 --trim
node cli.js examples/whispercpp.json output.srt --width 16 --min-duration 1000
node --test
node bundle.js
```

The first command breaks after “비가 내리고” at 4.300 seconds, the recorded start of “바람이”. The last command builds a single offline HTML file.

## Timing and limitations

Break scoring rates every space. It prefers sentence ends, commas and clause endings such as -고 “and” and -는데 “sets the context or adds contrast”, and keeps together numbers and counters (3억 5천만 원 “three hundred and fifty million won”, 3장 16절 “chapter three, verse sixteen”, 한 장 “one photo”), dependent nouns (만들 수 있는 “that you can make”, 만드는 데 “in making”), auxiliary verbs (볶아 줍니다 “stir-fry”, 해 보려고 합니다 “I plan to give it a try”), determiners and adverbs (새 영상 “a new video”, 잘 이해가 “understand well”, 전혀 달랐어요 “was completely different”), and reported speech (늘린다고 밝혔습니다 “announced that they would increase it”). Two-line screens are laid out in the same pass, so a screen ends at a sentence or clause and a lone word such as “밝혔습니다.” (“announced”) does not get a screen of its own. There is no morphological analyser: the rules look at word endings and can be wrong. Long words may split. Reflow collapses whitespace. Line length is measured in grapheme clusters, not pixels. When a word track matches the text, a pause before a word (from 0.2 s, full effect at 1 s) makes that space as attractive as punctuation. A [corpus of synthetic sentences](../test/ko-corpus.json) pins the current output.

Whisper JSON is detected by shape. `segments[]` (openai/whisper, faster-whisper wrappers, stable-ts, WhisperX) need start and end in seconds and text, with optional `words[]`; whisper-timestamped's `text` word key is accepted. OpenAI API `verbose_json` top-level `words[]` are attached to the segment around their midpoint; without segments, sentences are rebuilt from the punctuation in `text` and pauses of 1.5 s or more. whisper.cpp `transcription[]` offsets are read in milliseconds, and `-ojf` tokens are joined into words with timing tokens such as `[_BEG_]` dropped. Pre-1.9.6 whisper.cpp files whose Korean tokens break UTF-8 are read with the broken bytes replaced. Empty segments are skipped. Word-per-segment output (whisper.cpp `-ml 1`) is not merged back into sentences.

Word timings are used when the words' letters and digits spell the segment text (spaces and punctuation are ignored), word starts are in order, and all cuts align to words. A word without timing, as WhisperX leaves numbers, cuts at the previous word's end. Otherwise timing is estimated from non-space character counts. No speech recognition is performed. The previous cue remains visible through pauses until the next cue starts.

SAMI import reads `SYNC Start` (milliseconds) and paragraph text. With several classes it prefers a `KR*` class such as `KRCC`, otherwise the first class. Font tags are removed and `<br>` becomes a line break. A final cue without a clearing SYNC lasts three seconds. SAMI export uses a single `KRCC` class, UTF-8 with a BOM, and cannot express overlaps.

CP949 extension syllables (for example 똠) decode correctly in browsers. Official Node.js builds cannot decode them, so the CLI stops with an error rather than dropping characters. Use the browser app or convert the file to UTF-8.

Use plain text in chronological order. Markup and WebVTT layout features are unsupported. Keep the originals, as cue IDs, comments and extra JSON metadata are not exported. Overlaps are retained but only one cue appears at a time in the video preview. Review warnings for overlaps, durations below 800 ms and rates above 15 characters per second. Negative timestamps are rejected.
