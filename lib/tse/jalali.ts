// Jalali → Gregorian (algorithm by Borkowski / jalaali-js, public domain).
export function jalaliToGregorian(jy: number, jm: number, jd: number): Date {
  const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  let gy = jy + 621, leapJ = -14, jp = breaks[0], jump = 0;
  for (let i = 1; i < breaks.length; i++) { const jm2 = breaks[i]; jump = jm2 - jp; if (jy < jm2) break; leapJ += Math.floor(jump / 33) * 8 + Math.floor((jump % 33) / 4); jp = jm2; }
  let n = jy - jp; leapJ += Math.floor(n / 33) * 8 + Math.floor(((n % 33) + 3) / 4);
  if (jump % 33 === 4 && jump - n === 4) leapJ += 1;
  const leapG = Math.floor(gy / 4) - Math.floor(((Math.floor(gy / 100) + 1) * 3) / 4) - 150;
  const march = 20 + leapJ - leapG;
  const dayOfYear = jm <= 7 ? (jm - 1) * 31 + jd : 186 + (jm - 7) * 30 + jd;
  return new Date(Date.UTC(gy, 2, march + dayOfYear - 1));
}
