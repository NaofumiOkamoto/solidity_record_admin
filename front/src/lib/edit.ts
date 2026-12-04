// 商品の編集を有効にするか。環境変数 REACT_APP_PRODUCT_EDIT=true のときだけ有効（手元の確認用）。
// 本番では入れない。商品詳細の編集は保存されず、一覧の在庫数・sold_site の変更は次の CSV 出力で
// スプレッドシートの値に戻るため、本番で触れると「保存できた」と誤解される。
export const PRODUCT_EDITABLE = process.env.REACT_APP_PRODUCT_EDIT === 'true';
