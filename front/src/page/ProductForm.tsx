import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import ReactLoading from 'react-loading';
import styled from 'styled-components';
import { Layout } from '../parts/Layout';
import {
  EDITABLE_KEYS,
  FormErrors,
  FormValues,
  Panel,
  PanelTitle,
  ProductFields,
  toFormValues,
} from '../parts/ProductFields';
import { fetchSameRelease, SameReleaseList } from '../parts/SameReleaseList';
import { SkuChange } from '../parts/SkuChange';
import { Button, PrimaryButton } from '../parts/ui';
import { api } from '../lib/api';
import { useProductSave } from '../lib/settings';
import { formatArtist, FromListState } from '../lib/format';
import { FilterOptions, ProductDetailResponse, SameReleaseItem } from '../types/product';

// 商品の詳細兼編集画面（docs/03-product-detail.md）。詳細と編集を別画面にせず、ここ1つで扱う。
//
// 編集はいつでもできる。**DB に保存するかは API の設定（api/.env の PRODUCT_SAVE=true）で決まる**
// （PATCH /api/products/:sku が persisted を返す）。保存しない設定のときは入力チェックだけで、その旨を注意書きに出す。
// 2026-12-22 までは REACT_APP_PRODUCT_EDIT=true のときだけ編集できる形だった

const BackLink = styled(Link)`
  flex-shrink: 0;
  font-size: 14px;
  color: #3b5d8f;
  text-decoration: none;
  &:hover {
    text-decoration: underline;
  }
`;
// 「一覧に戻る」・SKU・在庫・アーティスト名と曲名を1行に並べる。狭い画面では折り返す
const Heading = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-bottom: 16px;
`;
const SkuLine = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
`;
const Sku = styled.h2`
  margin: 0;
  font-size: 24px;
`;
const Badge = styled.span<{ $inStock: boolean }>`
  padding: 2px 10px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: bold;
  color: ${(p) => (p.$inStock ? '#1e6b3a' : '#777')};
  background-color: ${(p) => (p.$inStock ? '#e3f4e8' : '#eee')};
`;
const Name = styled.p`
  margin: 0;
  min-width: 0;
  font-size: 16px;
  color: #333;
`;
const Registered = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 16px;
  padding: 12px 16px;
  border-left: solid 4px #2e8b57;
  border-radius: 4px;
  background-color: #e3f4e8;
  font-size: 15px;
  font-weight: bold;
  color: #1e6b3a;
`;
const RegisteredIcon = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background-color: #2e8b57;
  color: #fff;
  font-size: 15px;
`;
// 基本情報の SKU の欄の右に置く（2026-12-23）
const SkuChangeButton = styled.button`
  flex-shrink: 0;
  padding: 6px 12px;
  border: solid 1px #c9d6ea;
  border-radius: 4px;
  background-color: #fff;
  font-size: 12px;
  color: #3b5d8f;
  cursor: pointer;
  &:hover:not(:disabled) {
    background-color: #f3f7fd;
  }
  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
`;
const Notice = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 0 0 16px;
  padding: 10px 14px;
  border-left: solid 4px #e0b44c;
  background-color: #fdf7e7;
  font-size: 13px;
  color: #6b5416;
  & > p {
    margin: 0;
  }
`;
// まだできていないこと・検討中のことは、注意書きが長くならないようツールチップに入れる。
// マウスを乗せるか、Tab でフォーカスすると開く
const TipWrap = styled.span`
  position: relative;
  margin-left: auto;
  &:hover > div,
  &:focus-within > div {
    display: block;
  }
`;
const TipTrigger = styled.button`
  padding: 0;
  border: none;
  background: none;
  font-size: 12px;
  color: #8a6d1d;
  text-decoration: underline dotted;
  cursor: help;
`;
const Tip = styled.div`
  display: none;
  position: absolute;
  top: 100%;
  right: 0;
  z-index: 3;
  width: min(520px, calc(100vw - 48px));
  margin-top: 6px;
  padding: 10px 14px;
  border: solid 1px #ddd;
  border-radius: 4px;
  background-color: #fff;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
  font-size: 12px;
  color: #333;
  & p {
    margin: 0;
    font-weight: bold;
  }
  & ul {
    margin: 4px 0 0;
    padding-left: 18px;
  }
  & ul + p {
    margin-top: 10px;
  }
`;

// 注意書きのツールチップに出す、まだできていないこと。実装したらここから消す。
// 保存しない設定のときは先頭に「保存」を足す
const SAVE_NOT_YET =
  '保存：「保存」「SKU を変更」を押しても入力内容のチェックだけで、DB にもスプレッドシートにも書き込みません';
const NOT_YET: string[] = [
  'レーベルのマスタ：Shopify の Tags に付けるレーベルの一覧は、まだスプレッドシート（label タブ）で管理しています。今後、ジャンルと同じく管理画面の「マスタ」で編集できるようにします',
];

// クライアントから依頼があり、作り方を検討中のこと（2026-11 の依頼ドキュメント）。決まったら NOT_YET に移す
const UNDER_CONSIDERATION = [
  'details 欄の出品文への表示：入力と保存はできますが、各出品先の文のどこに出すかを確認中のため、まだ CSV には出ません',
];
// 保存ボタンは長いフォームのどこからでも押せるよう、画面下に固定する
const ActionBar = styled.div`
  position: sticky;
  bottom: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 12px;
  margin: 16px -24px -24px;
  padding: 12px 24px;
  border-top: solid 1px #ddd;
  background-color: rgba(255, 255, 255, 0.96);
`;
const Status = styled.p<{ $type: 'success' | 'error' | 'info' }>`
  margin: 0 auto 0 0;
  font-size: 13px;
  color: ${(p) => ({ success: '#1e6b3a', error: '#c0392b', info: '#777' })[p.$type]};
`;
const Loading = styled.div`
  display: flex;
  justify-content: center;
  padding: 60px;
`;
const Message = styled.p<{ $error?: boolean }>`
  padding: 40px;
  text-align: center;
  color: ${(p) => (p.$error ? '#c0392b' : '#555')};
`;

type Flash = { type: 'success' | 'error'; message: string } | null;

export const ProductForm = () => {
  const { sku = '' } = useParams();
  const location = useLocation();
  // 一覧から来たときは、検索条件ごと一覧に戻す。URL 直打ちなどで無ければ一覧の初期表示へ
  const from = (location.state as FromListState)?.from;
  // 商品登録（04）の「登録」から来たとき・SKU を変えたとき。できたことを上に出す（2026-12-23）
  const arrival = location.state as { registered?: boolean; skuChangedFrom?: string } | null;
  const registered = !!arrival?.registered;
  const skuChangedFrom = arrival?.skuChangedFrom;
  const navigate = useNavigate();
  const [skuChangeOpen, setSkuChangeOpen] = useState(false);
  const backTo = from || '/products';

  const [initialValues, setInitialValues] = useState<FormValues | null>(null);
  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<FormErrors>({});
  const [options, setOptions] = useState<FilterOptions | null>(null);
  const [sameRelease, setSameRelease] = useState<SameReleaseItem[]>([]);
  // 「同じ discogs_release_id の商品」を引いた release_id。開いたときは保存済みの値、「読込」を押したらその値
  const [sameReleaseId, setSameReleaseId] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [flash, setFlash] = useState<Flash>(null);
  const saveEnabled = useProductSave();
  const notYet = saveEnabled ? NOT_YET : [SAVE_NOT_YET, ...NOT_YET];

  // プルダウンの選択肢とジャンルマスタ。一覧の検索フォームと同じものを使う
  useEffect(() => {
    api
      .get<FilterOptions>('/api/products/filter_options')
      .then((res) => setOptions(res.data))
      .catch(() => setOptions(null)); // 取れなくても手入力はできるので握りつぶす
  }, []);

  useEffect(() => {
    let aborted = false;
    setIsLoading(true);
    setNotFound(false);
    setLoadError('');
    setErrors({});
    setFlash(null);
    api
      .get<ProductDetailResponse>(`/api/products/${encodeURIComponent(sku)}`)
      .then((res) => {
        if (aborted) return;
        const loaded = toFormValues(res.data.product);
        setInitialValues(loaded);
        setValues(loaded);
        setSameRelease(res.data.same_release);
        setSameReleaseId(loaded.discogs_release_id);
      })
      .catch((e) => {
        if (aborted) return;
        setInitialValues(null);
        // 一覧へ自動で飛ばさない。打ち間違いか商品が消えたのかを利用者が判断できるよう、ここで伝える
        if (e.response?.status === 404) {
          setNotFound(true);
        } else {
          console.log('e', e);
          setLoadError('エラーが発生しました。岡本まで連絡してください');
        }
      })
      .finally(() => {
        if (!aborted) setIsLoading(false);
      });
    // 同じ release の商品へ移ったときに、前の商品のスクロール位置のまま表示されないようにする
    window.scrollTo({ top: 0 });
    return () => {
      aborted = true;
    };
  }, [sku]);

  const changedKeys = initialValues
    ? EDITABLE_KEYS.filter((key) => (values[key] ?? '') !== (initialValues[key] ?? ''))
    : [];
  const isDirty = changedKeys.length > 0;

  // 未保存の変更があるままタブを閉じる・再読み込みするときに確認を出す
  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  const handleChange = useCallback((key: string, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setFlash(null);
  }, []);

  const handleReset = () => {
    if (initialValues) setValues(initialValues);
    setErrors({});
    setFlash(null);
  };

  const handleSave = () => {
    if (!initialValues) return;
    // 変えた項目だけ送る。保存先がスプレッドシートになった場合も、触っていないセルを書き換えずに済む
    const payload = Object.fromEntries(changedKeys.map((key) => [key, values[key]]));
    setSubmitting(true);
    setErrors({});
    setFlash(null);
    api
      .patch(`/api/products/${encodeURIComponent(sku)}`, { product: payload })
      .then((res) => {
        if (res.data.persisted) {
          const saved = toFormValues(res.data.product);
          setInitialValues(saved);
          setValues(saved);
          setFlash({ type: 'success', message: '保存しました' });
        } else {
          setFlash({ type: 'success', message: '入力内容に問題はありません（まだ保存はされません）' });
        }
      })
      .catch((e) => {
        if (e.response?.status === 422) {
          setErrors(e.response.data.errors || {});
          setFlash({ type: 'error', message: '入力内容を確認してください' });
        } else {
          console.log('e', e);
          setFlash({ type: 'error', message: 'エラーが発生しました。岡本まで連絡してください' });
        }
      })
      .finally(() => setSubmitting(false));
  };

  const hasReleaseId = !!sameReleaseId && sameReleaseId !== '0';

  const handleDiscogsLoaded = (releaseId: string) =>
    fetchSameRelease(releaseId, sku)
      .then((items) => {
        setSameRelease(items);
        setSameReleaseId(releaseId);
      })
      .catch((e) => console.log('e', e));
  const quantity = initialValues?.quantity;

  return (
    <Layout compact>
      <Heading>
        <BackLink to={backTo}>← 一覧に戻る</BackLink>
        {!isLoading && initialValues && (
          <>
            <SkuLine>
              <Sku>SKU {initialValues.SKU}</Sku>
              {quantity !== '' && (
                <Badge $inStock={Number(quantity) >= 1}>{Number(quantity) >= 1 ? '在庫あり' : '在庫なし'}</Badge>
              )}
            </SkuLine>
            <Name>
              {[formatArtist(initialValues.artist), initialValues.title].filter((value) => value).join(' - ')}
            </Name>
          </>
        )}
        {/* まだできていないこと・検討中のことは、見出しの行の右端に置く（2026-12-23） */}
        {!isLoading && initialValues && (
          <TipWrap>
            <TipTrigger type="button">未対応・検討中の機能</TipTrigger>
            <Tip role="tooltip">
              {notYet.length > 0 && (
                <>
                  <p>まだできていないこと</p>
                  <ul>
                    {notYet.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </>
              )}
              <p>検討中のこと</p>
              <ul>
                {UNDER_CONSIDERATION.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </Tip>
          </TipWrap>
        )}
      </Heading>

      {isLoading && (
        <Loading>
          <ReactLoading type="spinningBubbles" color="#b2cbf3" height="80px" width="80px" />
        </Loading>
      )}

      {!isLoading && notFound && <Message>SKU {sku} の商品は見つかりません</Message>}
      {!isLoading && loadError && <Message $error>{loadError}</Message>}

      {!isLoading && initialValues && (
        <>
          {(registered || skuChangedFrom) && (
            <Registered role="status">
              <RegisteredIcon aria-hidden>✓</RegisteredIcon>
              {registered
                ? `SKU ${sku} を登録しました。このまま修正もできます。`
                : `SKU を ${skuChangedFrom} から ${sku} に変えました。画像・音源のファイル名と Shopify の元の商品も直してください。`}
            </Registered>
          )}
          {!saveEnabled && (
            <Notice>
              <p>編集の確認用です（保存されません）。商品の修正はこれまでどおりスプレッドシートで行ってください。</p>
            </Notice>
          )}

          <ProductFields
            values={values}
            initialValues={initialValues}
            errors={errors}
            options={options}
            editable
            onChange={handleChange}
            onDiscogsLoaded={handleDiscogsLoaded}
            fieldActions={{
              SKU: (
                <SkuChangeButton
                  type="button"
                  onClick={() => setSkuChangeOpen(true)}
                  disabled={isDirty}
                  title={isDirty ? '先に変更を保存するか、元に戻してください' : undefined}
                >
                  SKU を変更
                </SkuChangeButton>
              ),
            }}
            afterStatus={
              hasReleaseId && (
                <Panel>
                  <PanelTitle>同じ discogs_release_id の商品（{sameRelease.length}件）</PanelTitle>
                  <SameReleaseList items={sameRelease} from={from} />
                </Panel>
              )
            }
          />

          <ActionBar>
            {flash ? (
              <Status $type={flash.type}>{flash.message}</Status>
            ) : (
              <Status $type="info">{isDirty ? `${changedKeys.length}項目を変更中` : '変更はありません'}</Status>
            )}
            <Button type="button" onClick={handleReset} disabled={!isDirty || submitting}>
              元に戻す
            </Button>
            <PrimaryButton type="button" onClick={handleSave} disabled={!isDirty || submitting}>
              {submitting ? (saveEnabled ? '保存中…' : '確認中…') : '保存'}
            </PrimaryButton>
          </ActionBar>
        </>
      )}
      {skuChangeOpen && (
        <SkuChange
          sku={sku}
          onClose={() => setSkuChangeOpen(false)}
          onChanged={(newSku) => {
            setSkuChangeOpen(false);
            // 前の SKU の URL は無くなるので、履歴は差し替える
            navigate(`/products/${encodeURIComponent(newSku)}`, {
              replace: true,
              state: { from, skuChangedFrom: sku },
            });
          }}
        />
      )}
    </Layout>
  );
};
