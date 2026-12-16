import { useEffect, useState } from 'react';
import { api } from '../lib/api';

// 入力欄の候補（クライアント依頼「手動で入力する際、入力履歴があるものは予測で出るように」）。
// 打った文字に合う実データの値を GET /api/products/suggestions で取り、<datalist> に入れる。
// 入力欄の側で list={id} を指定して使う。商品詳細の artist・label と、商品検索の artist・label で共用
export type SuggestColumn = 'artist' | 'label';

// 打つたびに取りに行かないよう、打ち終わってから少し待つ
const DELAY = 250;

type Props = {
  id: string;
  column: SuggestColumn;
  value: string;
};

export const Suggestions = ({ id, column, value }: Props) => {
  const [values, setValues] = useState<string[]>([]);

  useEffect(() => {
    const q = value.trim();
    if (q === '') {
      setValues([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      api
        .get<{ values: string[] }>('/api/products/suggestions', { params: { column, q } })
        .then((res) => !cancelled && setValues(res.data.values))
        .catch((e) => console.log('e', e));
    }, DELAY);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [column, value]);

  return (
    <datalist id={id}>
      {values
        // 打った値と同じ候補だけなら出さない（選び終わった後に候補が残り続けないように）
        .filter((option) => option !== value)
        .map((option) => (
          <option key={option} value={option} />
        ))}
    </datalist>
  );
};
