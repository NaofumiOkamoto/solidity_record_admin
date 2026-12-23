import { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { api } from '../lib/api';
import { Product } from '../types/product';

// 商品一覧で在庫数と sold_site を変える部品（docs/02-product-list.md の「在庫数・sold_site の変更」）。
// PATCH /api/products/:sku/inventory で DB を書き換える（DB が正本の設定。api/.env の PRODUCT_SAVE=true）。
// それ以外の設定のときは API が連動した値を返すだけで保存しない。
// その場合も一覧の行は差し替える（画面を読み込み直すと戻る。一覧の注意書きで伝える）
// 在庫数を 0 にすると sold_date・sales_status も連動して変わるので、API が返した値をそのまま一覧に戻す。

// API が返す列（連動して変わったものも含む）
export type InventoryPatch = Pick<Product, 'quantity' | 'sold_date' | 'sold_site'> & { sales_status: string | null };

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

// 連打してもまとめて1回で保存するための待ち時間
const QUANTITY_SAVE_DELAY = 800;
// 「保存しました」の印を消すまで
const SAVED_MARK_DURATION = 2000;

// 一覧の右端の2列に入るので、13インチ（ウィンドウ幅 約1200px）で切れない大きさにしている（2026-12-04）
const Wrap = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 2px;
`;
const StepButton = styled.button`
  width: 18px;
  height: 18px;
  padding: 0;
  border: solid 1px #b3b3b3;
  border-radius: 3px;
  background-color: #fff;
  color: #333;
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  &:hover:not(:disabled) {
    background-color: #eef3fa;
  }
  &:disabled {
    color: #ccc;
    cursor: default;
  }
`;
const Value = styled.span`
  min-width: 16px;
  text-align: center;
`;
const SiteSelect = styled.select`
  max-width: 100px;
  padding: 1px 2px;
  border: solid 1px #b3b3b3;
  border-radius: 3px;
  background-color: #fff;
  font-size: 12px;
`;
const Mark = styled.span<{ $state: SaveState }>`
  width: 10px;
  font-size: 11px;
  color: ${(p) => (p.$state === 'error' ? '#c0392b' : p.$state === 'saved' ? '#2f6b26' : '#999')};
`;

const errorMessage = (e) => {
  const errors = e?.response?.data?.errors;
  if (errors && typeof errors === 'object') {
    return Object.entries(errors)
      .map(([key, messages]) => `${key}${(messages as string[]).join('、')}`)
      .join(' / ');
  }
  return '保存に失敗しました';
};

// 保存の状態と、保存処理（成功したら onSaved に返す）
const useSave = (sku: number, onSaved: (sku: number, patch: InventoryPatch) => void) => {
  const [state, setState] = useState<SaveState>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    if (state !== 'saved') return;
    const timer = setTimeout(() => setState('idle'), SAVED_MARK_DURATION);
    return () => clearTimeout(timer);
  }, [state]);

  const save = async (attrs: { quantity?: number; sold_site?: string }) => {
    setState('saving');
    setError('');
    try {
      const res = await api.patch<{ product: InventoryPatch }>(`/api/products/${sku}/inventory`, { product: attrs });
      onSaved(sku, res.data.product);
      setState('saved');
      return true;
    } catch (e) {
      console.log('e', e);
      setError(errorMessage(e));
      setState('error');
      return false;
    }
  };

  const mark = (
    <Mark $state={state} title={state === 'error' ? error : undefined} aria-live="polite">
      {state === 'saving' ? '…' : state === 'saved' ? '✓' : state === 'error' ? '!' : ''}
    </Mark>
  );
  return { save, mark };
};

type Props = {
  product: Product;
  onSaved: (sku: number, patch: InventoryPatch) => void;
};

export const QuantityEditor = ({ product, onSaved }: Props) => {
  const saved = product.quantity ?? 0;
  const [value, setValue] = useState(saved);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const { save, mark } = useSave(product.SKU, onSaved);

  // 保存後や再検索で一覧の値が変わったら合わせる
  useEffect(() => setValue(saved), [saved]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (next: number) => {
    if (next < 0) return;
    setValue(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      if (next === saved) return;
      // 失敗したら一覧の値（保存済みの値）に戻す
      if (!(await save({ quantity: next }))) setValue(saved);
    }, QUANTITY_SAVE_DELAY);
  };

  return (
    <Wrap>
      <StepButton type="button" aria-label="在庫を1減らす" disabled={value <= 0} onClick={() => change(value - 1)}>
        −
      </StepButton>
      <Value>{value}</Value>
      <StepButton type="button" aria-label="在庫を1増やす" onClick={() => change(value + 1)}>
        ＋
      </StepButton>
      {mark}
    </Wrap>
  );
};

export const SoldSiteEditor = ({ product, onSaved, choices }: Props & { choices: string[] }) => {
  const { save, mark } = useSave(product.SKU, onSaved);
  const current = product.sold_site || '';
  // 今の値が選択肢に無くても（表記ゆれなど）選ばれた状態で出す
  const options = current && !choices.includes(current) ? [current, ...choices] : choices;

  return (
    <Wrap>
      <SiteSelect
        value={current}
        aria-label="sold_site"
        onChange={(e) => {
          if (e.target.value !== current) save({ sold_site: e.target.value });
        }}
      >
        <option value="">（なし）</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </SiteSelect>
      {mark}
    </Wrap>
  );
};
