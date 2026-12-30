import type { Metadata } from 'next';
import Client from './client';

export const metadata: Metadata = {
  title: '複利計算機 - 本金、定期定額與複利成長試算',
  description: '輸入本金、年利率、年數、複利頻率與每月投入，即時試算到期本利和、累計利息與逐年成長表，支援年複利、半年、季、月與日複利。'
};

export default function Page() {
  return <Client/>;
};
