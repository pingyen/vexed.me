import type { Metadata } from 'next';
import Image from 'next/image';
import Ad from '../../../components/ad';

export const metadata: Metadata = {
  title: '台北車站地下街位置示意圖'
};

export default function Page() {
  return (
    <main>
      <div className="flex flex-col xl:flex-row xl:items-start xl:gap-3">
        <div className="w-full xl:w-[860px] shrink-0">
          <h1>
            <a href="/tms.svg" target="_blank" className="block">
              <Image
                src="/tms.svg"
                alt="台北車站地下街位置示意圖"
                width={860}
                height={780}
                className="block w-full h-auto"
              />
            </a>
          </h1>
        </div>
        <div className="flex-1 min-w-0 w-full">
        <Ad id={8676872148} />
        </div>
      </div>
    </main>
  );
}
