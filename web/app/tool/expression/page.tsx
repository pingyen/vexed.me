import type { Metadata } from 'next';
import Client from './client';

export const metadata: Metadata = {
  title: '算式計算機 - 支援百分比 % 與取餘數的線上計算機',
  description: '輸入完整算式即時計算，支援加減乘除、括號、百分比 % 與取餘數：50% = 0.5、200 + 10% = 220、100 % 20 = 0，附計算歷史紀錄。'
};

export default function Page() {
  return <Client/>;
};
