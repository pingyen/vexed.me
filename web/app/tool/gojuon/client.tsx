'use client';

import { useState } from 'react';
import Ad from '../../../components/ad';

// [平假名, 片假名, 羅馬拼音]; null 是五十音表中不存在的音 (い段的 yi、え段的 ye 等)
type Kana = [string, string, string] | null;

const seion: Kana[][] = [
  [['あ', 'ア', 'a'], ['い', 'イ', 'i'], ['う', 'ウ', 'u'], ['え', 'エ', 'e'], ['お', 'オ', 'o']],
  [['か', 'カ', 'ka'], ['き', 'キ', 'ki'], ['く', 'ク', 'ku'], ['け', 'ケ', 'ke'], ['こ', 'コ', 'ko']],
  [['さ', 'サ', 'sa'], ['し', 'シ', 'shi'], ['す', 'ス', 'su'], ['せ', 'セ', 'se'], ['そ', 'ソ', 'so']],
  [['た', 'タ', 'ta'], ['ち', 'チ', 'chi'], ['つ', 'ツ', 'tsu'], ['て', 'テ', 'te'], ['と', 'ト', 'to']],
  [['な', 'ナ', 'na'], ['に', 'ニ', 'ni'], ['ぬ', 'ヌ', 'nu'], ['ね', 'ネ', 'ne'], ['の', 'ノ', 'no']],
  [['は', 'ハ', 'ha'], ['ひ', 'ヒ', 'hi'], ['ふ', 'フ', 'fu'], ['へ', 'ヘ', 'he'], ['ほ', 'ホ', 'ho']],
  [['ま', 'マ', 'ma'], ['み', 'ミ', 'mi'], ['む', 'ム', 'mu'], ['め', 'メ', 'me'], ['も', 'モ', 'mo']],
  [['や', 'ヤ', 'ya'], null, ['ゆ', 'ユ', 'yu'], null, ['よ', 'ヨ', 'yo']],
  [['ら', 'ラ', 'ra'], ['り', 'リ', 'ri'], ['る', 'ル', 'ru'], ['れ', 'レ', 're'], ['ろ', 'ロ', 'ro']],
  [['わ', 'ワ', 'wa'], null, null, null, ['を', 'ヲ', 'wo']],
  [['ん', 'ン', 'n'], null, null, null, null]
];

const dakuon: Kana[][] = [
  [['が', 'ガ', 'ga'], ['ぎ', 'ギ', 'gi'], ['ぐ', 'グ', 'gu'], ['げ', 'ゲ', 'ge'], ['ご', 'ゴ', 'go']],
  [['ざ', 'ザ', 'za'], ['じ', 'ジ', 'ji'], ['ず', 'ズ', 'zu'], ['ぜ', 'ゼ', 'ze'], ['ぞ', 'ゾ', 'zo']],
  [['だ', 'ダ', 'da'], ['ぢ', 'ヂ', 'ji'], ['づ', 'ヅ', 'zu'], ['で', 'デ', 'de'], ['ど', 'ド', 'do']],
  [['ば', 'バ', 'ba'], ['び', 'ビ', 'bi'], ['ぶ', 'ブ', 'bu'], ['べ', 'ベ', 'be'], ['ぼ', 'ボ', 'bo']],
  [['ぱ', 'パ', 'pa'], ['ぴ', 'ピ', 'pi'], ['ぷ', 'プ', 'pu'], ['ぺ', 'ペ', 'pe'], ['ぽ', 'ポ', 'po']]
];

const yoon: Kana[][] = [
  [['きゃ', 'キャ', 'kya'], ['きゅ', 'キュ', 'kyu'], ['きょ', 'キョ', 'kyo']],
  [['しゃ', 'シャ', 'sha'], ['しゅ', 'シュ', 'shu'], ['しょ', 'ショ', 'sho']],
  [['ちゃ', 'チャ', 'cha'], ['ちゅ', 'チュ', 'chu'], ['ちょ', 'チョ', 'cho']],
  [['にゃ', 'ニャ', 'nya'], ['にゅ', 'ニュ', 'nyu'], ['にょ', 'ニョ', 'nyo']],
  [['ひゃ', 'ヒャ', 'hya'], ['ひゅ', 'ヒュ', 'hyu'], ['ひょ', 'ヒョ', 'hyo']],
  [['みゃ', 'ミャ', 'mya'], ['みゅ', 'ミュ', 'myu'], ['みょ', 'ミョ', 'myo']],
  [['りゃ', 'リャ', 'rya'], ['りゅ', 'リュ', 'ryu'], ['りょ', 'リョ', 'ryo']],
  [['ぎゃ', 'ギャ', 'gya'], ['ぎゅ', 'ギュ', 'gyu'], ['ぎょ', 'ギョ', 'gyo']],
  [['じゃ', 'ジャ', 'ja'], ['じゅ', 'ジュ', 'ju'], ['じょ', 'ジョ', 'jo']],
  [['びゃ', 'ビャ', 'bya'], ['びゅ', 'ビュ', 'byu'], ['びょ', 'ビョ', 'byo']],
  [['ぴゃ', 'ピャ', 'pya'], ['ぴゅ', 'ピュ', 'pyu'], ['ぴょ', 'ピョ', 'pyo']]
];

type Mode = 'both' | 'hiragana' | 'katakana';

function speak(text: string) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ja-JP';
  utterance.rate = 0.8;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith('ja'));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
}

function KanaTable({ rows, mode, showRomaji }: { rows: Kana[][]; mode: Mode; showRomaji: boolean }) {
  const cols = rows[0].length;
  return (
    <div
      className="grid gap-1"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {rows.flatMap((row, r) =>
        row.map((kana, c) =>
          kana === null ? (
            <div key={`${r}-${c}`} />
          ) : (
            <button
              key={`${r}-${c}`}
              type="button"
              onClick={() => speak(kana[0])}
              title={`${kana[0]} ${kana[1]} ${kana[2]}`}
              className="border border-gray-300 p-2 text-center hover:bg-gray-100 active:bg-gray-200"
            >
              {mode !== 'katakana' && <div className="text-3xl leading-tight">{kana[0]}</div>}
              {mode !== 'hiragana' && (
                <div className={mode === 'both' ? 'text-xl leading-tight text-gray-600' : 'text-3xl leading-tight'}>
                  {kana[1]}
                </div>
              )}
              {showRomaji && <div className="text-sm text-gray-500">{kana[2]}</div>}
            </button>
          )
        )
      )}
    </div>
  );
}

export default function Client() {
  const [mode, setMode] = useState<Mode>('both');
  const [showRomaji, setShowRomaji] = useState(true);

  return (
    <main>
      <h1 className="m-3 text-3xl font-bold">日文 50 音對照表</h1>
      <div className="flex flex-col xl:flex-row xl:items-start gap-3">
        <div className="w-full max-w-2xl">
          <div className="m-3 text-xl">
            <label className="mr-4">
              <input type="radio" name="mode" checked={mode === 'both'} onChange={() => setMode('both')} className="mr-1" />
              平假名＋片假名
            </label>
            <label className="mr-4">
              <input type="radio" name="mode" checked={mode === 'hiragana'} onChange={() => setMode('hiragana')} className="mr-1" />
              平假名
            </label>
            <label className="mr-4">
              <input type="radio" name="mode" checked={mode === 'katakana'} onChange={() => setMode('katakana')} className="mr-1" />
              片假名
            </label>
            <label>
              <input type="checkbox" checked={showRomaji} onChange={(e) => setShowRomaji(e.target.checked)} className="mr-1" />
              羅馬拼音
            </label>
            <p className="mt-2 text-base text-gray-600">點選假名可以聽發音（使用瀏覽器內建語音，需有日文語音）。</p>
          </div>
          <section className="m-3">
            <h2 className="mb-2 text-2xl font-bold">清音</h2>
            <KanaTable rows={seion} mode={mode} showRomaji={showRomaji} />
          </section>
          <section className="m-3">
            <h2 className="mb-2 text-2xl font-bold">濁音・半濁音</h2>
            <KanaTable rows={dakuon} mode={mode} showRomaji={showRomaji} />
          </section>
          <section className="m-3">
            <h2 className="mb-2 text-2xl font-bold">拗音</h2>
            <KanaTable rows={yoon} mode={mode} showRomaji={showRomaji} />
          </section>
        </div>
        <div className="flex-1 min-w-0">
          <Ad id={8761553462} />
        </div>
      </div>
    </main>
  );
}
