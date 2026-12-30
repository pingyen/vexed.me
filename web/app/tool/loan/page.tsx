import type { Metadata } from 'next';
import Client from './client';

export const metadata: Metadata = {
  title: '貸款計算機 - 本息平均攤還、等額本金與寬限期試算',
  description: '輸入貸款金額、年利率、期數與寬限期，計算本息平均攤還與等額本金的每月還款、總利息與逐期攤還表。寬限期內只繳利息。'
};

export default function Page() {
  return <Client/>;
};
