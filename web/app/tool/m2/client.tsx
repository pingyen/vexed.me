'use client';

import { useState } from 'react';
import Ad from '../../../components/ad';

// 各單位換算為平方公尺的倍率。1 坪 = 400/121 平方公尺（約 3.305785），
// 1 甲 = 2934 坪，1 分 = 293.4 坪（= 甲的 1/10）。
const PING = 400 / 121;
const units: { key: string; label: string; factor: number }[] = [
  { key: 'ping', label: '坪', factor: PING },
  { key: 'm2', label: '平方公尺（㎡）', factor: 1 },
  { key: 'fen', label: '分', factor: 293.4 * PING },
  { key: 'jia', label: '甲', factor: 2934 * PING },
  { key: 'are', label: '公畝', factor: 100 },
  { key: 'ha', label: '公頃', factor: 10000 },
  { key: 'km2', label: '平方公里', factor: 1000000 },
  { key: 'ft2', label: '平方英尺（sq ft）', factor: 0.09290304 }
];

// 常見面積對照（平方公尺）
const references: [string, number][] = [
  ['標準停車格（2.5 × 5.5 公尺）', 13.75],
  ['套房（約 10 坪）', 10 * PING],
  ['兩房（約 25 坪）', 25 * PING],
  ['三房（約 35 坪）', 35 * PING],
  ['籃球場（28 × 15 公尺）', 420],
  ['網球場雙打（23.77 × 10.97 公尺）', 23.77 * 10.97],
  ['足球場（105 × 68 公尺）', 7140],
  ['1 公頃', 10000]
];

function format(value: number): string {
  if (!Number.isFinite(value)) return '';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  const digits = abs >= 10000 ? 2 : abs >= 100 ? 4 : abs >= 1 ? 6 : 8;
  return String(parseFloat(value.toFixed(digits)));
}

export default function Client() {
  // 以平方公尺為基準值；正在編輯的欄位保留使用者輸入的原始字串
  const [squareMeters, setSquareMeters] = useState<number | null>(30 * PING);
  const [editing, setEditing] = useState<{ key: string; text: string } | null>(null);

  const onChange = (unit: (typeof units)[number], text: string) => {
    setEditing({ key: unit.key, text });
    const value = Number(text);
    setSquareMeters(text.trim() !== '' && Number.isFinite(value) ? value * unit.factor : null);
  };

  return (
    <main>
      <h1 className="m-3 text-3xl font-bold">坪、平方公尺換算</h1>
      <div className="flex flex-col xl:flex-row xl:items-start gap-3">
        <div className="w-full max-w-2xl">
          <div className="m-3 text-xl [&_input]:border [&_input]:border-gray-300 [&_input]:p-1">
            {units.map((unit) => (
              <div key={unit.key} className="mb-2 flex items-center gap-3">
                <label className="w-44 shrink-0" htmlFor={`m2-${unit.key}`}>{unit.label}</label>
                <input
                  id={`m2-${unit.key}`}
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={
                    editing?.key === unit.key
                      ? editing.text
                      : squareMeters === null
                        ? ''
                        : format(squareMeters / unit.factor)
                  }
                  onChange={(e) => onChange(unit, e.target.value)}
                  onBlur={() => setEditing(null)}
                  className="w-56 text-right"
                />
              </div>
            ))}
          </div>
          <p className="m-3 text-xl">
            {squareMeters === null
              ? '在任一欄位輸入數值，其餘單位即時換算。'
              : `${format(squareMeters / PING)} 坪 = ${format(squareMeters)} 平方公尺`}
          </p>
          <h2 className="mx-3 mb-3 mt-10 text-2xl font-bold">常見面積對照</h2>
          <table className="m-3 text-xl [&_td]:border [&_td]:border-gray-300 [&_td]:px-3 [&_td]:py-1 [&_th]:border [&_th]:border-gray-300 [&_th]:px-3 [&_th]:py-1">
            <thead>
              <tr>
                <th className="text-left">項目</th>
                <th className="text-right">坪</th>
                <th className="text-right">平方公尺</th>
              </tr>
            </thead>
            <tbody>
              {references.map(([label, m2]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td className="text-right">{format(m2 / PING)}</td>
                  <td className="text-right">{format(m2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="m-3 text-base text-gray-600">
            1 坪 = 400/121 平方公尺 ≈ 3.305785 平方公尺；1 平方公尺 = 0.3025 坪。1 甲 = 2934 坪 ≈ 9699.17 平方公尺（約 0.97 公頃），1 分 = 293.4 坪。台灣不動產登記面積以平方公尺為準，坪數為換算值。
          </p>
        </div>
        <div className="flex-1 min-w-0">
          <Ad id={3946754217} />
        </div>
      </div>
    </main>
  );
}
