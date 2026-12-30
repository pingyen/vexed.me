'use client';

import { useMemo, useState } from 'react';
import Ad from '../../../components/ad';

interface Row {
  period: number;
  payment: number;
  principal: number;
  interest: number;
  balance: number;
}

const formatNumber = (num: number) => new Intl.NumberFormat('zh-TW').format(Math.round(num));

export default function Client() {
  const [amount, setAmount] = useState(1000000);
  const [annualRate, setAnnualRate] = useState(2);
  const [years, setYears] = useState(20);
  const [graceYears, setGraceYears] = useState(0);
  const [method, setMethod] = useState<'annuity' | 'principal'>('annuity');
  const [showAll, setShowAll] = useState(false);

  const { rows, totalInterest, gracePeriods } = useMemo(() => {
    const periods = Math.max(1, Math.round(years * 12));
    const gracePeriods = Math.min(periods - 1, Math.max(0, Math.round(graceYears * 12)));
    const repayPeriods = periods - gracePeriods;
    const rate = annualRate / 100 / 12;
    const annuityPayment = rate === 0
      ? amount / repayPeriods
      : amount * rate / (1 - Math.pow(1 + rate, -repayPeriods));

    const rows: Row[] = [];
    let balance = amount;
    let totalInterest = 0;

    for (let period = 1; period <= periods; ++period) {
      const interest = balance * rate;
      let principal = period <= gracePeriods
        ? 0
        : method === 'principal' ? amount / repayPeriods : annuityPayment - interest;
      if (period === periods) principal = balance;
      balance -= principal;
      totalInterest += interest;
      rows.push({ period, payment: principal + interest, principal, interest, balance: Math.max(0, balance) });
    }

    return { rows, totalInterest, gracePeriods };
  }, [amount, annualRate, years, graceYears, method]);

  const visibleRows = showAll ? rows : rows.filter((row) => row.period <= 12 || row.period % 12 === 0);

  return (
    <main>
      <h1 className="m-3 text-3xl font-bold">貸款計算機</h1>
      <div className="flex flex-col xl:flex-row xl:items-start gap-3">
        <div>
          <form className="text-2xl [&>div]:m-3 [&>div>span]:mr-2 [&>div>input]:my-2 [&>div>input]:border [&>div>input]:border-black [&>div>input]:p-2" onSubmit={(e) => e.preventDefault()}>
            <div>
              <span>貸款金額 (元)</span>
              <input type="number" min="0" step="10000" value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))} />
            </div>
            <div>
              <span>年利率 (%)</span>
              <input type="number" min="0" step="0.01" value={annualRate} onChange={(e) => setAnnualRate(Math.max(0, Number(e.target.value) || 0))} />
            </div>
            <div>
              <span>期數 (年)</span>
              <input type="number" min="1" max="50" step="1" value={years} onChange={(e) => setYears(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} />
            </div>
            <div>
              <span>寬限期 (年)</span>
              <input type="number" min="0" max="50" step="1" value={graceYears} onChange={(e) => setGraceYears(Math.min(50, Math.max(0, Number(e.target.value) || 0)))} />
            </div>
            <div>
              <span>還款方式</span>
              <div className="my-2">
                <label className="mr-4">
                  <input type="radio" name="method" checked={method === 'annuity'} onChange={() => setMethod('annuity')} className="mr-1" />
                  本息平均攤還
                </label>
                <label>
                  <input type="radio" name="method" checked={method === 'principal'} onChange={() => setMethod('principal')} className="mr-1" />
                  等額本金
                </label>
              </div>
            </div>
          </form>
          <div className="m-3 text-2xl">
            {gracePeriods > 0 && <div>寬限期每月還款（只繳利息） {formatNumber(rows[0]?.payment ?? 0)} 元</div>}
            <div>{gracePeriods > 0 ? '寬限期後每月還款' : '每月還款'} {method === 'principal' ? `${formatNumber(rows[gracePeriods]?.payment ?? 0)} 元起，逐月遞減` : `${formatNumber(rows[gracePeriods]?.payment ?? 0)} 元`}</div>
            <div>總利息 {formatNumber(totalInterest)} 元</div>
            <div>總還款 {formatNumber(amount + totalInterest)} 元</div>
          </div>
          <div className="m-3">
            <h2 className="text-2xl font-bold mb-4">攤還表</h2>
            <div className="overflow-x-auto">
              <table className="min-w-full border border-gray-300">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="border border-gray-300 p-2 text-left">期數</th>
                    <th className="border border-gray-300 p-2 text-left">還款 (元)</th>
                    <th className="border border-gray-300 p-2 text-left">本金 (元)</th>
                    <th className="border border-gray-300 p-2 text-left">利息 (元)</th>
                    <th className="border border-gray-300 p-2 text-left">剩餘本金 (元)</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => (
                    <tr key={row.period} className={row.period % 12 === 0 ? 'bg-yellow-50' : ''}>
                      <td className="border border-gray-300 p-2">{row.period}</td>
                      <td className="border border-gray-300 p-2">{formatNumber(row.payment)}</td>
                      <td className="border border-gray-300 p-2">{formatNumber(row.principal)}</td>
                      <td className="border border-gray-300 p-2">{formatNumber(row.interest)}</td>
                      <td className="border border-gray-300 p-2">{formatNumber(row.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="my-2 border border-black p-4" onClick={() => setShowAll(!showAll)}>
              {showAll ? '只顯示前 12 期與每年末' : '顯示全部期數'}
            </button>
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <Ad id={1902356445} />
        </div>
      </div>
    </main>
  );
}
