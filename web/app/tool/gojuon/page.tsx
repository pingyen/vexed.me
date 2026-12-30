import type { Metadata } from 'next';
import Client from './client';

export const metadata: Metadata = {
  title: '日文 50 音對照表 - 平假名、片假名與羅馬拼音',
  description: '日文五十音對照表，包含清音、濁音、半濁音與拗音的平假名、片假名及羅馬拼音，點選假名即可聆聽日文發音。'
};

export default function Page() {
  return <Client/>;
};
