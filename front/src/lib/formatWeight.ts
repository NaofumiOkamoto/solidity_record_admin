// format から weight（g）を決める（クライアント依頼・2026-11 の依頼ドキュメント「weightはformatによって自動入力」）。
// 実データ（2026-12）でもほぼこの値になっている（7 inch の 19,042 件が 35、LP の 1,555 件が 300 など）。
const WEIGHTS: { [normalized: string]: number } = {
  '7inch': 35,
  '10inch': 300,
  '12inch': 300,
  lp: 300,
  laserdisc: 300,
  gatefoldlp: 600,
  '2lp': 900,
  '3lp': 1200,
};

// 実データには「2LP」と「2 LP」、「10inch」と「10 inch」の表記ゆれがあるので、空白と大文字小文字を無視して引く。
// 条件に無い format なら null（weight は変えない）
export const weightForFormat = (format: string): number | null =>
  WEIGHTS[format.replace(/\s+/g, '').toLowerCase()] ?? null;

// 「?」やヒントに出す説明
export const FORMAT_WEIGHT_HINT =
  'format を選ぶと自動で入ります（7 inch 35 / 10・12 inch・LP・Laserdisc 300 / Gatefold LP 600 / 2 LP 900 / 3 LP 1200）';
