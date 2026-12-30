import type { Metadata } from 'next';
import Client from './client';

export const metadata: Metadata = {
  title: '坪、平方公尺換算 - 面積單位換算計算機',
  description: '坪與平方公尺即時雙向換算（1 坪 = 3.305785 平方公尺），並同時換算甲、分、公頃、公畝、平方公里與平方英尺，附常見面積對照。'
};

export default function Page() {
  return <Client/>;
};
