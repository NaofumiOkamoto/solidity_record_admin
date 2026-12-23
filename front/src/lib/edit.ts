// 商品登録（04）を使えるようにするか。環境変数 REACT_APP_PRODUCT_NEW=true のときだけ（手元の確認用）。
// 画面を出すかだけを決める。DB に保存するかは API の設定（api/.env の PRODUCT_SAVE=true）で別に決まる。
// 2026-12-22 に商品詳細の編集の切り替え（REACT_APP_PRODUCT_EDIT）は無くした（編集はいつでもできる）
export const PRODUCT_NEW_ENABLED = process.env.REACT_APP_PRODUCT_NEW === 'true';
