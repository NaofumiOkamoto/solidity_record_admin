// 画面の一覧。トップのタイルとヘッダーのリンクの両方がここを参照する。
// 並び順と活性／非活性をここだけで決められるようにするため、定義を1か所に置く。
// enabled: false は未実装のもの。公開するときは true にする。
// group を付けたものは、ヘッダーではその名前のドロップダウンにまとめる（トップのタイルは1つずつ並べる）。
import { PRODUCT_NEW_ENABLED } from './edit';

export type Menu = {
  label: string;
  to: string;
  enabled: boolean;
  note?: string;
  group?: string;
};

export const MENUS: Menu[] = [
  // 登録はまだ保存されない（入力チェックのみ）ので、REACT_APP_PRODUCT_NEW=true のときだけ押せる（lib/edit.ts）
  { label: '商品登録', to: '/products/new', enabled: PRODUCT_NEW_ENABLED, note: '準備中' },
  { label: '商品一覧', to: '/products', enabled: true },
  { label: 'CSV 出力', to: '/csv', enabled: true },
  { label: 'ダッシュボード', to: '/dashboard', enabled: false, note: '準備中' },
  { label: 'ジャンル', to: '/genres', enabled: true, group: 'マスタ' },
  { label: '定型文', to: '/description-templates', enabled: true, group: 'マスタ' },
];
