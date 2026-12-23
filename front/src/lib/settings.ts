import { useEffect, useState } from 'react';
import { api } from './api';

// API の設定（GET /api/settings）。画面の注意書きの出し分けに使う。
// product_save: 管理画面からの変更（03 の編集・04 の登録・02 の在庫数と sold_site）を DB に保存するか。
// API の api/.env の PRODUCT_SAVE=true で切り替える（保存の本番リリース）。実際に保存するかは API が決めるので、
// ここは表示のためだけに使う
type Settings = { product_save: boolean };

// 画面を移るたびに聞かないよう、1回取ったら使い回す。失敗したら次に使うときにもう一度聞く
let cache: Promise<Settings> | null = null;
const fetchSettings = () => {
  if (!cache) {
    cache = api
      .get<Settings>('/api/settings')
      .then((res) => res.data)
      .catch((e) => {
        cache = null;
        throw e;
      });
  }
  return cache;
};

// 保存する設定か。取れるまで・取れなかったときは false（「保存されません」と出すほうが安全なため）
export const useProductSave = () => {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let aborted = false;
    fetchSettings()
      .then((settings) => {
        if (!aborted) setEnabled(settings.product_save);
      })
      .catch((e) => console.log('e', e));
    return () => {
      aborted = true;
    };
  }, []);
  return enabled;
};
