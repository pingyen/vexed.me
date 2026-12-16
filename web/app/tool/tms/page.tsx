import type { Metadata } from 'next';
import Image from 'next/image';
import Ad from '../../../components/ad';

export const metadata: Metadata = {
  title: '台北車站地下街位置示意圖'
};

export default function Page() {
  return (
    <main className="[&>div]:text-2xl [&>div]:m-3 [&>div>input]:my-2 [&>div>input]:border [&>div>input]:border-black [&>div>input]:p-2 [&>div>input]:w-full">
      <h1 className="m-3 text-3xl font-bold">台北車站地下街位置示意圖</h1>
      <div className="flex flex-col xl:flex-row xl:items-start gap-3">
        <div>
          <a href="/tms.svg" target="_blank">
            <Image
              src="/tms.svg"
              alt="台北車站地下街位置示意圖"
              width={720}
              height={610}
            />
          </a>
        </div>
        <div className="flex-1 min-w-0">
        <Ad id={8676872148} />
        </div>
      </div>
    </main>
  );
}
