import { useEffect, useState } from 'react';
import styled from 'styled-components';
import { Modal, ModalFooter, ModalHeader, ModalList, ModalTitle } from './Modal';
import { Button, Input, PrimaryButton } from './ui';
import { api } from '../lib/api';
import { SkuStatus } from '../types/product';

// SKU の変更（docs/03-product-detail.md の「SKU の変更」）。SKU は画像・試聴音源のファイル名や Shopify の Handle に
// 使われているので、通常の入力欄にはせずこのモーダルで変える。影響を見せ、変更先が空いているかを確かめてから変える。
// PATCH /api/products/:sku/sku。保存しない設定（api/.env の PRODUCT_SAVE）では確かめるだけ

type Props = {
  sku: string;
  onClose: () => void;
  // 変えたら新しい SKU を渡す（画面はその SKU に移る）
  onChanged: (newSku: string) => void;
};

const Lead = styled.p`
  margin: 6px 0 0;
  font-size: 13px;
  color: #555;
`;
const Impacts = styled.ul`
  margin: 12px 0;
  padding: 10px 14px 10px 30px;
  border-left: solid 4px #e0b44c;
  background-color: #fdf7e7;
  font-size: 13px;
  color: #6b5416;
  & li + li {
    margin-top: 4px;
  }
`;
const Row = styled.label`
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
`;
const SkuInput = styled(Input)`
  width: 160px;
`;
const Note = styled.p<{ $type: 'error' | 'success' | 'info' }>`
  margin: 6px 0 0;
  font-size: 12px;
  color: ${(p) => ({ error: '#c0392b', success: '#1e6b3a', info: '#777' })[p.$type]};
`;

export const SkuChange = (props: Props) => (
  <Modal open onClose={props.onClose}>
    <SkuChangeBody {...props} />
  </Modal>
);

const SkuChangeBody = ({ sku, onClose, onChanged }: Props) => {
  const [newSku, setNewSku] = useState('');
  const [status, setStatus] = useState<SkuStatus | null>(null);
  const [error, setError] = useState('');
  const [checked, setChecked] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const value = newSku.trim();
  const valid = /^[1-9]\d*$/.test(value) && value !== sku;

  // 打ち終わってから、変更先が空いているかを聞く
  useEffect(() => {
    setStatus(null);
    setError('');
    setChecked('');
    if (!valid) return undefined;
    let aborted = false;
    const timer = setTimeout(() => {
      api
        .get<SkuStatus>('/api/products/sku_status', { params: { sku: value } })
        .then((res) => {
          if (!aborted) setStatus(res.data);
        })
        .catch((e) => console.log('e', e));
    }, 300);
    return () => {
      aborted = true;
      clearTimeout(timer);
    };
  }, [value, valid]);

  const used = status?.sku === Number(value) && status.status === 'used';

  const submit = () => {
    setSubmitting(true);
    setError('');
    api
      .patch<{ sku: number; persisted: boolean }>(`/api/products/${encodeURIComponent(sku)}/sku`, { new_sku: value })
      .then((res) => {
        if (res.data.persisted) {
          onChanged(String(res.data.sku));
        } else {
          setChecked(value);
        }
      })
      .catch((e) => {
        console.log('e', e);
        const messages = e.response?.data?.errors?.SKU;
        setError(messages ? `SKU ${messages.join('、')}` : 'エラーが発生しました。岡本まで連絡してください');
      })
      .finally(() => setSubmitting(false));
  };

  return (
    <>
      <ModalHeader>
        <ModalTitle>SKU を変更（今の SKU {sku}）</ModalTitle>
        <Lead>SKU は次のものに使われています。変える前に確かめてください。</Lead>
      </ModalHeader>
      <ModalList>
        <Impacts>
          <li>
            画像のファイル名（{sku}.jpg・{sku}_1.jpg …）：<strong>変わりません。</strong>
            画像が見つからなくなるので、ファイル名も新しい SKU に変えてください
          </li>
          <li>
            試聴音源（audio/{sku}_01.mp3・_02.mp3）：URL は新しい SKU に合わせて書き換えます。
            <strong>音源のファイル名は変わらない</strong>ので、ファイルも変えてください
          </li>
          <li>
            Shopify の Handle（SKU 203823 以上は SKU そのもの）：次の CSV で
            <strong>別の商品として登録され、元の商品が残ります。</strong>元の商品は Shopify で消してください
          </li>
        </Impacts>
        <Row>
          新しい SKU
          <SkuInput
            value={newSku}
            inputMode="numeric"
            autoFocus
            onChange={(e) => setNewSku(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && valid && !used && !submitting && submit()}
          />
        </Row>
        {value && !/^[1-9]\d*$/.test(value) && <Note $type="error">数字で入力してください</Note>}
        {value === sku && <Note $type="error">今と同じ SKU です</Note>}
        {used && (
          <Note $type="error">
            SKU {value} はすでに使われています（
            {[status?.product?.artist, status?.product?.title].filter(Boolean).join(' - ')}）
          </Note>
        )}
        {error && <Note $type="error">{error}</Note>}
        {checked && checked === value && (
          <Note $type="success">SKU {checked} に変えられます（確認用のため、まだ変更はされません）</Note>
        )}
      </ModalList>
      <ModalFooter>
        <Button type="button" onClick={onClose}>
          キャンセル
        </Button>
        <PrimaryButton type="button" onClick={submit} disabled={!valid || used || submitting}>
          {submitting ? '変更中…' : 'SKU を変更'}
        </PrimaryButton>
      </ModalFooter>
    </>
  );
};
