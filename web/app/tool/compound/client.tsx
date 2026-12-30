'use client';

import { useMemo, useState } from 'react';
import Ad from '../../../components/ad';

interface Row {
  year: number;
  contributed: number;
  interest: number;
  balance: number;
}

const formatNumber = (num: number) => new Intl.NumberFormat('zh-TW').format(Math.round(num));

const frequencies: { label: string; perYear: number }[] = [
  { label: '年複利', perYear: 1 },
  { label: '半年複利', perYear: 2 },
  { label: '季複利', perYear: 4 },
  { label: '月複利', perYear: 12 },
  { label: '日複利', perYear: 365 }
];

export default function Client() {
  const [principal, setPrincipal] = useState(1000000);
  const [annualRate, setAnnualRate] = useState(5);
  const [years, setYears] = useState(20);
  const [perYear, setPerYear] = useState(12);
  const [monthly, setMonthly] = useState(10000);

  const { rows, finalBalance, totalContributed, totalInterest, effectiveRate } = useMemo(() => {
    const rate = annualRate / 100;
    // 換算為等效月利率，每月投入於月底加入
    const monthlyRate = Math.pow(1 + rate / perYear, perYear / 12) - 1;
    const rows: Row[] = [];
    let balance = principal;
    for (let year = 1; year <= years; ++year) {
      for (let month = 0; month < 12; ++month) {
        balance = balance * (1 + monthlyRate) + monthly;
      }
      const contributed = principal + monthly * 12 * year;
      rows.push({ year, contributed, interest: balance - contributed, balance });
    }
    const totalContributed = principal + monthly * 12 * years;
    return {
      rows,
      finalBalance: balance,
      totalContributed,
      totalInterest: balance - totalContributed,
      effectiveRate: (Math.pow(1 + rate / perYear, perYear) - 1) * 100
    };
  }, [principal, annualRate, years, perYear, monthly]);

  const maxBalance = rows.length ? rows[rows.length - 1].balance : 0;

  return (
    <main>
      <h1 className="m-3 text-3xl font-bold">複利計算機</h1>
      <div className="flex flex-col xl:flex-row xl:items-start gap-3">
        <div className="w-full max-w-2xl">
          <form className="text-2xl [&>div]:m-3 [&>div>span]:mr-2 [&>div>input]:my-2 [&>div>input]:border [&>div>input]:border-black [&>div>input]:p-2" onSubmit={(e) => e.preventDefault()}>
            <div>
              <span>本金 (元)</span>
              <input type="number" min="0" step="10000" value={principal} onChange={(e) => setPrincipal(Math.max(0, Number(e.target.value) || 0))} />
            </div>
            <div>
              <span>年利率 (%)</span>
              <input type="number" step="0.01" value={annualRate} onChange={(e) => setAnnualRate(Number(e.target.value) || 0)} />
            </div>
            <div>
              <span>年數</span>
              <input type="number" min="1" max="100" step="1" value={years} onChange={(e) => setYears(Math.min(100, Math.max(1, Number(e.target.value) || 1)))} />
            </div>
            <div>
              <span>每月投入 (元)</span>
              <input type="number" min="0" step="1000" value={monthly} onChange={(e) => setMonthly(Math.max(0, Number(e.target.value) || 0))} />
            </div>
            <div>
              <span>複利頻率</span>
              <div className="my-2 text-xl">
                {frequencies.map((f) => (
                  <label key={f.perYear} className="mr-4">
                    <input type="radio" name="frequency" checked={perYear === f.perYear} onChange={() => setPerYear(f.perYear)} className="mr-1" />
                    {f.label}
                  </label>
                ))}
              </div>
            </div>
          </form>
          <div className="m-3 text-2xl">
            <p>到期本利和：<strong>{formatNumber(finalBalance)}</strong> 元</p>
            <p>累計投入：{formatNumber(totalContributed)} 元</p>
            <p>累計利息：{formatNumber(totalInterest)} 元</p>
            <p>有效年利率：{effectiveRate.toFixed(3)}%</p>
          </div>
          <h2 className="m-3 text-2xl font-bold">逐年成長</h2>
          <div className="m-3">
            {rows.map((row) => (
              <div key={row.year} className="mb-1 flex items-center text-base">
                <span className="w-14 shrink-0 text-right mr-2">{row.year} 年</span>
                <div className="flex h-4 flex-1">
                  <div className="bg-blue-500" style={{ width: `${maxBalance > 0 ? (row.contributed / maxBalance) * 100 : 0}%` }} />
                  <div className="bg-orange-400" style={{ width: `${maxBalance > 0 ? (Math.max(0, row.interest) / maxBalance) * 100 : 0}%` }} />
                </div>
                <span className="w-28 shrink-0 text-right">{formatNumber(row.balance)}</span>
              </div>
            ))}
            <p className="mt-2 text-base text-gray-600">藍色為累計投入，橘色為累計利息。</p>
          </div>
          <table className="m-3 text-xl [&_td]:border [&_td]:border-gray-300 [&_td]:px-3 [&_td]:py-1 [&_th]:border [&_th]:border-gray-300 [&_th]:px-3 [&_th]:py-1">
            <thead>
              <tr>
                <th className="text-right">年</th>
                <th className="text-right">累計投入</th>
                <th className="text-right">累計利息</th>
                <th className="text-right">本利和</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.year}>
                  <td className="text-right">{row.year}</td>
                  <td className="text-right">{formatNumber(row.contributed)}</td>
                  <td className="text-right">{formatNumber(row.interest)}</td>
                  <td className="text-right">{formatNumber(row.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="m-3 text-base text-gray-600">
            每月投入於月底加入；非月複利時以等效月利率換算。試算未計稅費與通膨，實際報酬依商品條件而定。
          </p>
        </div>
        <div className="flex-1 min-w-0">
          <Ad id={3372039147} />
        </div>
      </div>
    </main>
  );
}
