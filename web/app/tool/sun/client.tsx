'use client';

import { useMemo, useState } from 'react';
import Ad from '../../../components/ad';

// 台灣縣市預設座標（市中心概略值）
// [名稱, 緯度, 經度]
const cities: [string, number, number][] = [
  ['台北市', 25.033, 121.565],
  ['新北市', 25.016, 121.463],
  ['基隆市', 25.128, 121.742],
  ['桃園市', 24.994, 121.301],
  ['新竹市', 24.804, 120.968],
  ['新竹縣', 24.838, 121.012],
  ['苗栗縣', 24.560, 120.821],
  ['台中市', 24.138, 120.687],
  ['彰化縣', 24.052, 120.516],
  ['南投縣', 23.961, 120.972],
  ['雲林縣', 23.709, 120.431],
  ['嘉義市', 23.480, 120.449],
  ['嘉義縣', 23.452, 120.256],
  ['台南市', 22.999, 120.227],
  ['高雄市', 22.627, 120.301],
  ['屏東縣', 22.552, 120.549],
  ['宜蘭縣', 24.702, 121.738],
  ['花蓮縣', 23.991, 121.601],
  ['台東縣', 22.758, 121.144],
  ['澎湖縣', 23.571, 119.579],
  ['金門縣', 24.437, 118.318],
  ['連江縣', 26.160, 119.949]
];

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (radian: number) => (radian * 180) / Math.PI;

// NOAA 太陽計算（gml.noaa.gov/grad/solcalc）：由日期算太陽赤緯與均時差（分鐘）
function solarPosition(year: number, month: number, day: number, tz: number) {
  let y = year;
  let m = month;
  if (m <= 2) { y -= 1; m += 12; }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  // 儒略日（當地正午換算為 UTC）
  const jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5 + (12 - tz) / 24;
  const jc = (jd - 2451545) / 36525; // 儒略世紀
  const meanLong = (280.46646 + jc * (36000.76983 + 0.0003032 * jc)) % 360;
  const meanAnomaly = 357.52911 + jc * (35999.05029 - 0.0001537 * jc);
  const eccentricity = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);
  const mRad = rad(meanAnomaly);
  const center =
    Math.sin(mRad) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) +
    Math.sin(2 * mRad) * (0.019993 - 0.000101 * jc) +
    Math.sin(3 * mRad) * 0.000289;
  const trueLong = meanLong + center;
  const omega = 125.04 - 1934.136 * jc;
  const apparentLong = trueLong - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const meanObliquity = 23 + (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60;
  const obliquity = meanObliquity + 0.00256 * Math.cos(rad(omega));
  const declination = deg(Math.asin(Math.sin(rad(obliquity)) * Math.sin(rad(apparentLong))));
  const varY = Math.tan(rad(obliquity / 2)) ** 2;
  const equationOfTime = 4 * deg(
    varY * Math.sin(2 * rad(meanLong)) -
    2 * eccentricity * Math.sin(mRad) +
    4 * eccentricity * varY * Math.sin(mRad) * Math.cos(2 * rad(meanLong)) -
    0.5 * varY * varY * Math.sin(4 * rad(meanLong)) -
    1.25 * eccentricity * eccentricity * Math.sin(2 * mRad)
  );
  return { declination, equationOfTime };
}

type SunTimes = {
  sunrise: number | null;
  sunset: number | null;
  solarNoon: number;
  dayLength: number | null;
  nightLength: number | null;
  civilDawn: number | null;
  civilDusk: number | null;
  nauticalDawn: number | null;
  nauticalDusk: number | null;
  astronomicalDawn: number | null;
  astronomicalDusk: number | null;
};

// 回傳各時刻（當地時間，單位分鐘）；極晝/極夜時日出日落為 null
function sunTimes(dateStr: string, lat: number, lng: number, tz: number): SunTimes | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const { declination, equationOfTime } = solarPosition(+match[1], +match[2], +match[3], tz);
  const solarNoon = 720 - 4 * lng - equationOfTime + tz * 60;
  // 天頂角：日出日落 90.833°（含大氣折射與太陽視半徑），曙暮光 96°/102°/108°
  const event = (zenith: number, sign: 1 | -1): number | null => {
    const cosHourAngle =
      Math.cos(rad(zenith)) / (Math.cos(rad(lat)) * Math.cos(rad(declination))) -
      Math.tan(rad(lat)) * Math.tan(rad(declination));
    if (cosHourAngle > 1 || cosHourAngle < -1) return null;
    return solarNoon + sign * 4 * deg(Math.acos(cosHourAngle));
  };
  const sunrise = event(90.833, -1);
  const sunset = event(90.833, 1);
  const dayLength = sunrise !== null && sunset !== null ? sunset - sunrise : null;
  return {
    sunrise,
    sunset,
    solarNoon,
    dayLength,
    nightLength: dayLength !== null ? 24 * 60 - dayLength : null,
    civilDawn: event(96, -1),
    civilDusk: event(96, 1),
    nauticalDawn: event(102, -1),
    nauticalDusk: event(102, 1),
    astronomicalDawn: event(108, -1),
    astronomicalDusk: event(108, 1)
  };
}

// 月亮位置（Meeus《Astronomical Algorithms》第 47 章截斷級數）：
// 回傳赤經、赤緯（弧度）與地月距離（公里）
const moonTerms: [number, number, number, number, number, number][] = [
  // [D, M, M', F, 黃經 sin 係數 (10^-6 度), 距離 cos 係數 (公尺)]
  [0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111],
  [2, 0, 0, 0, 658314, -2955968], [0, 0, 2, 0, 213618, -569925],
  [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138],
  [2, 0, 1, 0, 53322, -170733], [2, -1, 0, 0, 45758, -204586],
  [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321]
];
const moonLatTerms: [number, number, number, number, number][] = [
  // [D, M, M', F, 黃緯 sin 係數 (10^-6 度)]
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693],
  [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271],
  [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266],
  [0, 0, 2, -1, 8822]
];

function moonPosition(jd: number) {
  const t = (jd - 2451545) / 36525;
  const meanLong = 218.3164477 + 481267.88123421 * t;
  const elongation = 297.8501921 + 445267.1114034 * t;
  const sunAnomaly = 357.5291092 + 35900.0502909 * t;
  const moonAnomaly = 134.9633964 + 477198.8675055 * t;
  const argLat = 93.272095 + 483202.0175233 * t;
  const e = 1 - 0.002516 * t - 0.0000074 * t * t;
  let sumLong = 0;
  let sumDist = 0;
  for (const [d, m, mp, f, cl, cr] of moonTerms) {
    const arg = rad(d * elongation + m * sunAnomaly + mp * moonAnomaly + f * argLat);
    const ef = e ** Math.abs(m);
    sumLong += cl * ef * Math.sin(arg);
    sumDist += cr * ef * Math.cos(arg);
  }
  let sumLat = 0;
  for (const [d, m, mp, f, cb] of moonLatTerms) {
    const arg = rad(d * elongation + m * sunAnomaly + mp * moonAnomaly + f * argLat);
    sumLat += cb * e ** Math.abs(m) * Math.sin(arg);
  }
  const longitude = meanLong + sumLong / 1e6;
  const latitude = sumLat / 1e6;
  const distance = 385000.56 + sumDist / 1000;
  const obliquity = rad(23.4397 - 0.0000004 * (jd - 2451545));
  const rightAscension = Math.atan2(
    Math.sin(rad(longitude)) * Math.cos(obliquity) - Math.tan(rad(latitude)) * Math.sin(obliquity),
    Math.cos(rad(longitude))
  );
  const declination = Math.asin(
    Math.sin(rad(latitude)) * Math.cos(obliquity) +
    Math.cos(rad(latitude)) * Math.sin(obliquity) * Math.sin(rad(longitude))
  );
  return { rightAscension, declination, distance };
}

// 太陽赤經赤緯（低精度，算月相用）
function sunPosition(jd: number) {
  const d = jd - 2451545;
  const anomaly = 357.5291 + 0.98560028 * d;
  const meanLong = 280.4665 + 0.98564736 * d;
  const longitude =
    meanLong + 1.9148 * Math.sin(rad(anomaly)) + 0.02 * Math.sin(rad(2 * anomaly)) +
    0.0003 * Math.sin(rad(3 * anomaly));
  const obliquity = rad(23.4397);
  return {
    rightAscension: Math.atan2(Math.sin(rad(longitude)) * Math.cos(obliquity), Math.cos(rad(longitude))),
    declination: Math.asin(Math.sin(obliquity) * Math.sin(rad(longitude)))
  };
}

function julianDay(year: number, month: number, day: number, utcHours: number) {
  let y = year;
  let m = month;
  if (m <= 2) { y -= 1; m += 12; }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5 + utcHours / 24;
}

type MoonTimes = {
  moonrise: number | null;
  moonset: number | null;
  transit: number | null;
  phaseName: string;
  illumination: number;
  age: number;
  distance: number;
};

// 月相名稱：以照亮比例與盈虧方向分（弦月為 45%–55%）
function phaseName(age: number, illumination: number): string {
  if (illumination < 0.05) return '新月';
  if (illumination > 0.95) return '滿月';
  const waxing = age < 29.530588853 / 2;
  if (illumination >= 0.45 && illumination <= 0.55) return waxing ? '上弦月' : '下弦月';
  if (waxing) return illumination < 0.45 ? '眉月' : '盈凸月';
  return illumination > 0.55 ? '虧凸月' : '殘月';
}

// 月出月落：掃描當地一整天月亮高度角穿過 +0.125°（含視差、折射與視半徑）的時刻，二分求解
function moonTimes(dateStr: string, lat: number, lng: number, tz: number): MoonTimes | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const [year, month, day] = [+match[1], +match[2], +match[3]];
  const altitude = (localMinutes: number) => {
    const jd = julianDay(year, month, day, localMinutes / 60 - tz);
    const moon = moonPosition(jd);
    const gmst = (280.46061837 + 360.98564736629 * (jd - 2451545)) % 360;
    const hourAngle = rad((gmst + lng - deg(moon.rightAscension)) % 360);
    return deg(Math.asin(
      Math.sin(rad(lat)) * Math.sin(moon.declination) +
      Math.cos(rad(lat)) * Math.cos(moon.declination) * Math.cos(hourAngle)
    ));
  };
  let moonrise: number | null = null;
  let moonset: number | null = null;
  let transit: number | null = null;
  let maxAltitude = -Infinity;
  let prev = altitude(0) - 0.125;
  for (let minutes = 10; minutes <= 1440; minutes += 10) {
    const current = altitude(minutes) - 0.125;
    if (current > maxAltitude) { maxAltitude = current; transit = minutes; }
    if ((prev < 0 && current >= 0) || (prev >= 0 && current < 0)) {
      let lo = minutes - 10;
      let hi = minutes;
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        if ((altitude(mid) - 0.125 < 0) === (prev < 0)) lo = mid;
        else hi = mid;
      }
      if (prev < 0) moonrise = (lo + hi) / 2;
      else moonset = (lo + hi) / 2;
    }
    prev = current;
  }
  if (maxAltitude < 0) transit = null;
  // 月相（當地正午）：由日月黃經差方向與相位角算照亮比例與月齡
  const jdNoon = julianDay(year, month, day, 12 - tz);
  const moon = moonPosition(jdNoon);
  const sun = sunPosition(jdNoon);
  const phi = Math.acos(Math.max(-1, Math.min(1,
    Math.sin(sun.declination) * Math.sin(moon.declination) +
    Math.cos(sun.declination) * Math.cos(moon.declination) *
      Math.cos(sun.rightAscension - moon.rightAscension)
  )));
  const sunDistance = 149598000;
  const incidence = Math.atan2(
    sunDistance * Math.sin(phi),
    moon.distance - sunDistance * Math.cos(phi)
  );
  const angle = Math.atan2(
    Math.cos(sun.declination) * Math.sin(sun.rightAscension - moon.rightAscension),
    Math.sin(sun.declination) * Math.cos(moon.declination) -
      Math.cos(sun.declination) * Math.sin(moon.declination) *
        Math.cos(sun.rightAscension - moon.rightAscension)
  );
  const phase = 0.5 + (0.5 * incidence) / Math.PI * (angle < 0 ? -1 : 1);
  const age = phase * 29.530588853;
  return {
    moonrise,
    moonset,
    transit,
    phaseName: phaseName(age, (1 + Math.cos(incidence)) / 2),
    illumination: (1 + Math.cos(incidence)) / 2,
    age,
    distance: moon.distance
  };
}

function formatTime(minutes: number | null): string {
  if (minutes === null) return '—';
  const total = Math.round(minutes);
  const h = ((Math.floor(total / 60) % 24) + 24) % 24;
  const m = ((total % 60) + 60) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatDuration(minutes: number | null): string {
  if (minutes === null) return '—';
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)} 小時 ${total % 60} 分`;
}

function todayStr(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export default function Client() {
  const [cityIndex, setCityIndex] = useState(0);
  const [lat, setLat] = useState(String(cities[0][1]));
  const [lng, setLng] = useState(String(cities[0][2]));
  const [date, setDate] = useState(todayStr);
  const [tz, setTz] = useState('8');

  const result = useMemo(
    () => sunTimes(date, parseFloat(lat), parseFloat(lng), parseFloat(tz) || 0),
    [date, lat, lng, tz]
  );
  const moon = useMemo(
    () => moonTimes(date, parseFloat(lat), parseFloat(lng), parseFloat(tz) || 0),
    [date, lat, lng, tz]
  );

  const rows: [string, string][] = result
    ? [
        ['天文曙光開始', formatTime(result.astronomicalDawn)],
        ['航海曙光開始', formatTime(result.nauticalDawn)],
        ['民用曙光開始（天亮）', formatTime(result.civilDawn)],
        ['日出', formatTime(result.sunrise)],
        ['太陽正午（日正當中）', formatTime(result.solarNoon)],
        ['日落', formatTime(result.sunset)],
        ['民用暮光結束（天黑）', formatTime(result.civilDusk)],
        ['航海暮光結束', formatTime(result.nauticalDusk)],
        ['天文暮光結束', formatTime(result.astronomicalDusk)],
        ['晝長（日出到日落）', formatDuration(result.dayLength)],
        ['夜長（日落到隔日日出）', formatDuration(result.nightLength)]
      ]
    : [];

  const moonRows: [string, string][] = moon
    ? [
        ['月出', moon.moonrise === null ? '當日無月出' : formatTime(moon.moonrise)],
        ['月亮中天（最高點，約）', formatTime(moon.transit)],
        ['月落', moon.moonset === null ? '當日無月落' : formatTime(moon.moonset)],
        ['月相（當地正午）', moon.phaseName],
        ['照亮比例', `${(moon.illumination * 100).toFixed(1)}%`],
        ['月齡', `${moon.age.toFixed(1)} 天`],
        ['地月距離', `${Math.round(moon.distance).toLocaleString()} 公里`]
      ]
    : [];

  return (
    <main>
      <h1 className="m-3 text-3xl font-bold">日出日落、月出月落時間計算</h1>
      <div className="flex flex-col xl:flex-row xl:items-start gap-3">
        <div className="w-full max-w-2xl">
          <div className="m-3 text-xl [&_input]:border [&_input]:border-gray-300 [&_input]:p-1 [&_select]:border [&_select]:border-gray-300 [&_select]:p-1">
            <div className="mb-2">
              <label>
                縣市
                <select
                  value={cityIndex}
                  onChange={(e) => {
                    const i = Number(e.target.value);
                    setCityIndex(i);
                    if (i >= 0) {
                      setLat(String(cities[i][1]));
                      setLng(String(cities[i][2]));
                    }
                  }}
                  className="ml-2"
                >
                  {cities.map(([name], i) => (
                    <option key={name} value={i}>{name}</option>
                  ))}
                  <option value={-1}>自訂座標</option>
                </select>
              </label>
            </div>
            <div className="mb-2">
              <label>
                日期
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="ml-2" />
              </label>
            </div>
            <div className="mb-2 flex flex-wrap gap-x-4 gap-y-2">
              <label>
                緯度
                <input
                  type="number" step="0.001" min="-90" max="90" value={lat}
                  onChange={(e) => { setLat(e.target.value); setCityIndex(-1); }}
                  className="ml-2 w-28"
                />
              </label>
              <label>
                經度
                <input
                  type="number" step="0.001" min="-180" max="180" value={lng}
                  onChange={(e) => { setLng(e.target.value); setCityIndex(-1); }}
                  className="ml-2 w-28"
                />
              </label>
              <label>
                時區 UTC+
                <input
                  type="number" step="0.5" min="-12" max="14" value={tz}
                  onChange={(e) => setTz(e.target.value)}
                  className="ml-2 w-20"
                />
              </label>
            </div>
          </div>
          {result ? (
            <>
              <h2 className="m-3 text-2xl font-bold">太陽</h2>
              <table className="m-3 text-xl [&_td]:border [&_td]:border-gray-300 [&_td]:px-3 [&_td]:py-1">
                <tbody>
                  {rows.map(([label, value]) => (
                    <tr key={label}>
                      <td>{label}</td>
                      <td className="text-right font-bold">{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <h2 className="m-3 text-2xl font-bold">月亮</h2>
              <table className="m-3 text-xl [&_td]:border [&_td]:border-gray-300 [&_td]:px-3 [&_td]:py-1">
                <tbody>
                  {moonRows.map(([label, value]) => (
                    <tr key={label}>
                      <td>{label}</td>
                      <td className="text-right font-bold">{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <p className="m-3 text-xl">請輸入有效的日期與經緯度。</p>
          )}
          <p className="m-3 text-base text-gray-600">
            太陽以 NOAA 公式、月亮以 Meeus 月球位置級數純計算，與公布值誤差約在數分鐘內；實際可見時間受地形與天氣影響。月出月落約每 25 小時一輪，有些日期沒有月出或月落。
          </p>
        </div>
        <div className="flex-1 min-w-0">
          <Ad id={3104445839} />
        </div>
      </div>
    </main>
  );
}
