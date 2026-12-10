/**
 * 休暇日数の表示用フォーマッタ (帯分数表記)
 *
 * 1/8日 精度で以下のように表示:
 *   1    → "1"
 *   1.5  → "1+1/2"
 *   1.75 → "1+3/4"
 *   1.375 → "1+3/8"
 *   0.5  → "1/2"
 *   -0.5 → "-1/2"
 * 1/8 の倍数でない過去データ (例: 0.1) は小数で表示。
 */
export function formatDays(n: number): string {
  if (n === 0) return "0";

  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  const int = Math.floor(abs);
  const frac = abs - int;

  // 8分の何かにする
  const eighths = Math.round(frac * 8);
  const rounded = int + eighths / 8;

  // 1/8 の倍数でない場合は 10進表示にフォールバック
  if (Math.abs(rounded - abs) > 1e-9) {
    return parseFloat(n.toFixed(3)).toString();
  }

  // eighths が 0 なら整数
  if (eighths === 0) return sign + int.toString();
  // eighths が 8 なら繰り上がり
  if (eighths === 8) return sign + (int + 1).toString();

  // 既約分数に
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const g = gcd(eighths, 8);
  const num = eighths / g;
  const den = 8 / g;
  const fracStr = `${num}/${den}`;

  if (int === 0) return sign + fracStr;
  return `${sign}${int}+${fracStr}`;
}
