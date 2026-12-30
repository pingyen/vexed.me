import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: "Vexed's Online Tools"
};

export default function Page() {
  return (
    <main>
      <h1 className="m-3 text-4xl font-bold">Vexed&apos;s Online Tools</h1>

      <h2 className="mx-3 mb-3 mt-8 text-2xl font-bold">計算機</h2>
      <ul className="ml-6 [&>li]:m-3 [&>li]:list-disc">
        <li><Link href="/tool/expression">算式計算機（支援百分比 %、取餘數）</Link></li>
        <li><Link href="/tool/loan">貸款計算機</Link></li>
        <li><Link href="/tool/compound">複利計算機</Link></li>
        <li><Link href="/tool/rsp">定期定額計算機</Link></li>
      </ul>

      <h2 className="mx-3 mb-3 mt-8 text-2xl font-bold">日期與時間</h2>
      <ul className="ml-6 [&>li]:m-3 [&>li]:list-disc">
        <li><Link href="/tool/whatday">這天星期幾？</Link></li>
        <li><Link href="/tool/days">日期距離計算機</Link></li>
        <li><Link href="/tool/timestamp">Unix Timestamp 與時間日期轉換</Link></li>
        <li><Link href="/tool/now">現在時間</Link></li>
        <li><Link href="/tool/minguo">民國、西元、日本年號對照表</Link></li>
        <li><Link href="/tool/sun">日出日落、月出月落時間計算</Link></li>
      </ul>

      <h2 className="mx-3 mb-3 mt-8 text-2xl font-bold">文字與語言</h2>
      <ul className="ml-6 [&>li]:m-3 [&>li]:list-disc">
        <li><Link href="/tool/simp2trad">一次轉換多個簡體中文純文字檔至繁體中文</Link></li>
        <li><Link href="/tool/zhuyin">注音忘記切換輸入法亂碼翻譯器</Link></li>
        <li><Link href="/tool/gojuon">日文 50 音對照表</Link></li>
        <li><Link href="/tool/urlencode">網址編碼解碼</Link></li>
      </ul>

      <h2 className="mx-3 mb-3 mt-8 text-2xl font-bold">圖片</h2>
      <ul className="ml-6 [&>li]:m-3 [&>li]:list-disc">
        <li><Link href="/tool/resizeimage">一次調整多張圖片寬高</Link></li>
        <li><Link href="/tool/svg2image">一次轉換多張 SVG 為 JPG 、 PNG 或 WebP</Link></li>
      </ul>

      <h2 className="mx-3 mb-3 mt-8 text-2xl font-bold">換算</h2>
      <ul className="ml-6 [&>li]:m-3 [&>li]:list-disc">
        <li><Link href="/tool/m2">坪、平方公尺面積換算</Link></li>
        <li><Link href="/tool/screen">螢幕尺寸寬高面積對角線長換算</Link></li>
      </ul>

      <h2 className="mx-3 mb-3 mt-8 text-2xl font-bold">其他</h2>
      <ul className="ml-6 [&>li]:m-3 [&>li]:list-disc">
        <li><Link href="/tool/tms">台北車站地下街位置示意圖</Link></li>
        <li><Link href="/tool/crxdl">下載 Chrome Extension</Link></li>
      </ul>
    </main>
  );
}
