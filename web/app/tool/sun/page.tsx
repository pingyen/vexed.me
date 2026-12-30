import type { Metadata } from 'next';
import Client from './client';

export const metadata: Metadata = {
  title: '日出日落、月出月落時間計算 - 台灣各縣市晝長、夜長與月相',
  description: '以 NOAA 太陽位置公式與 Meeus 月球位置級數計算台灣各縣市（或任意經緯度）任意日期的日出、日落、晝長、夜長、曙暮光、月出、月落、月相、月齡與照亮比例，純計算不需查詢外部資料。'
};

export default function Page() {
  return <Client/>;
};
