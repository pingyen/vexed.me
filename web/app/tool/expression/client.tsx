'use client';

import { useMemo, useState } from 'react';
import Ad from '../../../components/ad';

// === parser start ===
// 安全的算式 parser（recursive descent），不用 eval。
// 支援 + - * / × ÷ −、括號、單元正負號、隱含乘法（2(3+4)），
// 以及 % 的兩種意思：百分比與取餘數（modulo），用 % 後面接什麼分辨：
//
//   % 後面接數字或 (  → 取餘數，優先序與乘除相同、由左而右：
//     100 % 20 = 0、100%20 = 0、100 % (20 + 10) = 10
//     200 + 10 % 3 = 201      （先算 10 % 3 = 1，不套百分比基準）
//     50% (2 + 3) = 0         （是取餘數；要百分比乘括號寫 50% × (2 + 3)）
//   % 後面是運算子、) 或算式結尾 → 百分比，比照一般計算機（Windows / iOS）:
//     50%        = 0.5          （單獨的 % 就是除以 100）
//     200 + 10%  = 220          （加減時，% 以左邊的數為基準）
//     200 - 10%  = 180
//     200 + 10% + 10% = 242     （連續加百分比，每次以目前總和為基準）
//     200 × 10%  = 20           （乘除時，% 就是除以 100）
//     200 + (10%) = 200.1       （括號內的 % 不套用左邊基準）
//     (200 + 10)% = 2.1
//   % 後面接 + 或 - 也是百分比再加減：100% - 20 = -19；
//   負數餘數請用括號：100 % (-30) = 10。餘數正負號跟被除數，-100 % 30 = -10。
type Node =
  | { kind: 'number'; value: number }
  | { kind: 'percent'; child: Node }
  | { kind: 'group'; child: Node }
  | { kind: 'unary'; sign: 1 | -1; child: Node }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '%'; left: Node; right: Node };

type Token =
  | { type: 'number'; value: number }
  | { type: 'op'; op: '+' | '-' | '*' | '/' }
  | { type: 'percent' }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenize(input: string): Token[] {
  const text = input
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/．/g, '.')
    .replace(/[×xX]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/，/g, ',')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/％/g, '%');
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === ' ' || ch === '\t') { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      let dots = 0;
      while (j < text.length && /[0-9.,]/.test(text[j])) {
        if (text[j] === '.') dots++;
        j++;
      }
      const raw = text.slice(i, j).replace(/,/g, '');
      if (dots > 1 || raw === '.') throw new Error(`數字格式錯誤：${text.slice(i, j)}`);
      tokens.push({ type: 'number', value: Number(raw) });
      i = j;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', op: ch });
    } else if (ch === '%') {
      tokens.push({ type: 'percent' });
    } else if (ch === '(') {
      tokens.push({ type: 'lparen' });
    } else if (ch === ')') {
      tokens.push({ type: 'rparen' });
    } else {
      throw new Error(`無法辨識的字元：${ch}`);
    }
    i++;
  }
  return tokens;
}

function parse(tokens: Token[]): Node {
  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];

  function parseExpression(): Node {
    let left = parseTerm();
    for (;;) {
      const t = peek();
      if (t?.type !== 'op' || (t.op !== '+' && t.op !== '-')) return left;
      pos++;
      left = { kind: 'binary', op: t.op, left, right: parseTerm() };
    }
  }

  function parseTerm(): Node {
    let left = parseFactor();
    for (;;) {
      const t = peek();
      if (t?.type === 'op' && (t.op === '*' || t.op === '/')) {
        pos++;
        left = { kind: 'binary', op: t.op, left, right: parseFactor() };
      } else if (t?.type === 'percent') {
        // 取餘數：parseFactor 只在 % 後面接數字或 ( 時把 % 留到這裡，
        // 所以走到這裡的 % 一定是二元運算子。優先序同乘除、由左而右。
        pos++;
        left = { kind: 'binary', op: '%', left, right: parseFactor() };
      } else if (t?.type === 'lparen') {
        // 隱含乘法：2(3+4)、(1+2)(3+4)
        left = { kind: 'binary', op: '*', left, right: parseFactor() };
      } else {
        return left;
      }
    }
  }

  function parseFactor(): Node {
    const t = peek();
    if (t?.type === 'op' && (t.op === '+' || t.op === '-')) {
      pos++;
      return { kind: 'unary', sign: t.op === '-' ? -1 : 1, child: parseFactor() };
    }
    let node = parsePrimary();
    while (peek()?.type === 'percent') {
      // % 後面接數字或 ( 是取餘數，留給 parseTerm 處理；
      // 後面是運算子、) 或結尾才是百分比，在這裡吃掉。
      const after = tokens[pos + 1];
      if (after?.type === 'number' || after?.type === 'lparen') break;
      pos++;
      node = { kind: 'percent', child: node };
    }
    return node;
  }

  function parsePrimary(): Node {
    const t = peek();
    if (!t) throw new Error('算式不完整');
    if (t.type === 'number') {
      pos++;
      return { kind: 'number', value: t.value };
    }
    if (t.type === 'lparen') {
      pos++;
      const inner = parseExpression();
      if (peek()?.type !== 'rparen') throw new Error('括號沒有關閉');
      pos++;
      return { kind: 'group', child: inner };
    }
    throw new Error('算式格式錯誤');
  }

  const node = parseExpression();
  if (pos !== tokens.length) throw new Error('算式格式錯誤');
  return node;
}

// 加減右邊若直接是百分比（可帶正負號），以左邊的值為基準：
// 200 + 10% = 200 + 200×10/100。括號包住的 (10%) 不算。
function percentRate(node: Node): number | null {
  if (node.kind === 'percent') return evaluate(node.child);
  if (node.kind === 'unary' && node.child.kind === 'percent') {
    return node.sign * evaluate(node.child.child);
  }
  return null;
}

function evaluate(node: Node): number {
  switch (node.kind) {
    case 'number':
      return node.value;
    case 'percent':
      return evaluate(node.child) / 100;
    case 'group':
      return evaluate(node.child);
    case 'unary':
      return node.sign * evaluate(node.child);
    case 'binary': {
      const left = evaluate(node.left);
      if (node.op === '+' || node.op === '-') {
        const rate = percentRate(node.right);
        const delta = rate === null ? evaluate(node.right) : (left * rate) / 100;
        return node.op === '+' ? left + delta : left - delta;
      }
      const right = evaluate(node.right);
      if (node.op === '*') return left * right;
      if (node.op === '%') {
        if (right === 0) throw new Error('不能對 0 取餘數');
        return left % right;
      }
      if (right === 0) throw new Error('不能除以 0');
      return left / right;
    }
  }
}

function calculate(input: string): number {
  const tokens = tokenize(input);
  if (tokens.length === 0) throw new Error('請輸入算式');
  const value = evaluate(parse(tokens));
  if (!Number.isFinite(value)) throw new Error('結果超出可表示範圍');
  return value;
}
// === parser end ===

function format(value: number): string {
  if (value === 0) return '0';
  // 消掉浮點誤差（0.1 + 0.2 之類），保留 12 位有效數字
  const rounded = Number(value.toPrecision(12));
  const abs = Math.abs(rounded);
  if (abs >= 1e15 || abs < 1e-9) return rounded.toExponential(6).replace(/\.?0+e/, 'e');
  return rounded.toLocaleString('zh-TW', { maximumFractionDigits: 10 });
}

interface HistoryEntry {
  expression: string;
  result: string;
}

const keys: string[][] = [
  ['C', '(', ')', '⌫'],
  ['7', '8', '9', '÷'],
  ['4', '5', '6', '×'],
  ['1', '2', '3', '-'],
  ['%', '0', '.', '+']
];

export default function Client() {
  const [expression, setExpression] = useState('200 + 10%');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [error, setError] = useState('');
  const [justEvaluated, setJustEvaluated] = useState(false);

  const preview = useMemo(() => {
    if (expression.trim() === '') return '';
    try {
      return format(calculate(expression));
    } catch {
      return '';
    }
  }, [expression]);

  const equals = () => {
    try {
      const result = format(calculate(expression));
      setHistory((h) => [{ expression: expression.trim(), result }, ...h].slice(0, 50));
      setError('');
      setJustEvaluated(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : '算式格式錯誤');
      setJustEvaluated(false);
    }
  };

  const press = (key: string) => {
    setError('');
    if (key === 'C') {
      setExpression('');
      setJustEvaluated(false);
      return;
    }
    if (key === '⌫') {
      setExpression((expr) => expr.trimEnd().slice(0, -1));
      setJustEvaluated(false);
      return;
    }
    if (justEvaluated && preview !== '') {
      // 按 = 之後：運算子接續結果，數字則重新開始
      const isOperator = ['+', '-', '×', '÷', '%'].includes(key);
      setExpression(isOperator ? `${preview.replace(/,/g, '')} ${key} ` : key);
    } else {
      const spaced = ['+', '-', '×', '÷'].includes(key);
      setExpression((expr) => expr + (spaced ? ` ${key} ` : key));
    }
    setJustEvaluated(false);
  };

  return (
    <main>
      <h1 className="m-3 text-3xl font-bold">算式計算機</h1>
      <div className="flex flex-col xl:flex-row xl:items-start gap-3">
        <div className="w-full max-w-2xl">
          <div className="m-3">
            <input
              type="text"
              value={expression}
              onChange={(e) => { setExpression(e.target.value); setError(''); setJustEvaluated(false); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') equals();
                if (e.key === 'Escape') press('C');
              }}
              placeholder="例如 200 + 10%"
              aria-label="算式"
              autoComplete="off"
              className="w-full border border-gray-300 p-2 text-right text-3xl"
            />
            <p className="mt-2 text-right text-4xl font-bold" aria-live="polite">
              {error !== '' ? <span className="text-2xl text-red-600">{error}</span> : preview !== '' ? `= ${preview}` : ' '}
            </p>
          </div>
          <div className="m-3 grid grid-cols-4 gap-2">
            {keys.flat().map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => press(key)}
                className="border border-gray-300 py-3 text-2xl hover:bg-gray-100"
              >
                {key}
              </button>
            ))}
            <button
              type="button"
              onClick={equals}
              className="col-span-4 border border-gray-300 bg-gray-100 py-3 text-2xl font-bold hover:bg-gray-200"
            >
              =
            </button>
          </div>
          {history.length > 0 && (
            <div className="m-3">
              <h2 className="text-2xl font-bold">
                歷史紀錄
                <button type="button" onClick={() => setHistory([])} className="ml-3 text-base font-normal text-gray-600 underline">
                  清除
                </button>
              </h2>
              <ul className="mt-2 text-xl">
                {history.map((entry, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => { setExpression(entry.expression); setError(''); setJustEvaluated(false); }}
                      className="py-1 text-left hover:underline"
                    >
                      {entry.expression} = {entry.result}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="m-3 text-base text-gray-600">
            <p>支援加減乘除、括號、百分比 % 與取餘數，輸入完整算式即時顯示結果，按 Enter 或 = 記入歷史紀錄。</p>
            <p className="mt-2">
              % 後面接數字或括號是取餘數：100 % 20 = 0、100 % (20 + 10) = 10，優先序與乘除相同。
              % 後面是運算子或算式結尾是百分比，比照一般計算機：50% = 0.5；
              加減時以左邊的數為基準，200 + 10% = 220、200 - 10% = 180；
              乘除時 % 就是除以 100，200 × 10% = 20。括號內的 % 不套用基準：200 + (10%) = 200.1。
              要算百分比乘括號請寫 50% × (2 + 3)，50% (2 + 3) 會被當成取餘數。
            </p>
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <Ad id={2525172979} />
        </div>
      </div>
    </main>
  );
}
