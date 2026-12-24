import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ReactLoading from 'react-loading';
import styled, { keyframes } from 'styled-components';
import { Layout } from '../parts/Layout';
import { EDITABLE_KEYS, FormErrors, FormValues, Panel, PanelTitle, ProductFields } from '../parts/ProductFields';
import { fetchSameRelease, SameReleaseList } from '../parts/SameReleaseList';
import { Button, PrimaryButton } from '../parts/ui';
import { api } from '../lib/api';
import { PRODUCT_NEW_ENABLED } from '../lib/edit';
import { weightForFormat } from '../lib/formatWeight';
import { useProductSave } from '../lib/settings';
import { FilterOptions, ProductKind, SameReleaseItem, SkuStatus } from '../types/product';

// 商品登録（docs/04-product-new.md）。9つのボタンから種類を選び、03 と同じ入力欄で入れる。
//
// **DB に保存するかは API の設定（api/.env の PRODUCT_SAVE=true）で決まる**（POST /api/products が persisted を返す）。
// 保存しない設定のときは入力チェックだけで、その旨を注意書きに出す。03 の保存と同じ。
//
// REACT_APP_PRODUCT_NEW=true のときだけ使える（メニューもそのときだけ押せる）。03 の編集（REACT_APP_PRODUCT_EDIT）とは別に出し入れする。

// 試聴音源の URL は SKU だけが変わる（クライアント依頼）
const mp3Url = (sku: string, key: string) =>
  sku ? `https://solidityrecords.jpn.org/audio/${sku}_${key === 'mp3_A' ? '01' : '02'}.mp3` : '';
const MP3_KEYS = ['mp3_A', 'mp3_B'];

const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

// ボタンを押したときの最初の値。item_condition・format（と連動する weight）はボタンで決まる。
// quantity 1・sales_status In Stock・registration_date 今日は、新しく登録する商品なら必ずそうなる値なので入れておく。
// img_count も 1（2026-12-23 依頼。画像は最低1枚あるため）
const defaultsFor = (kind: ProductKind, sku: string): FormValues => {
  const values: FormValues = Object.fromEntries(EDITABLE_KEYS.map((key) => [key, '']));
  const weight = weightForFormat(kind.format);
  return {
    ...values,
    SKU: sku,
    item_condition: kind.item_condition,
    format: kind.format,
    weight: weight === null ? '' : String(weight),
    quantity: '1',
    img_count: '1',
    sales_status: 'In Stock',
    registration_date: today(),
    mp3_A: mp3Url(sku, 'mp3_A'),
    mp3_B: mp3Url(sku, 'mp3_B'),
  };
};

// ボタンを押したときに入れた SKU の説明。範囲にまだ商品が無ければ範囲の先頭が入る
const suggestNote = (kind: ProductKind) => {
  if (kind.next_sku === null) return '';
  if (kind.ranges.some(([from]) => from === kind.next_sku)) {
    return `${kind.label} の SKU の範囲の最初の番号を自動で入れています（まだ登録がないため）。書き換えもできます。`;
  }
  return `${kind.label} の最新の SKU（${kind.next_sku - 1}）の次の番号を自動で入れています。書き換えもできます。`;
};

const inRange = (kind: ProductKind, sku: number) => kind.ranges.some(([from, to]) => from <= sku && sku <= to);
const rangeText = (kind: ProductKind) => kind.ranges.map(([from, to]) => `${from}〜${to}`).join('、');

const Title = styled.h2`
  margin: 0 0 16px;
  font-size: 22px;
`;
const Lead = styled.p`
  margin: 0 0 16px;
  font-size: 14px;
  color: #555;
`;
const KindGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
  max-width: 820px;
`;
const KindButton = styled.button`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding: 16px;
  border: solid 1px #c9d6ea;
  border-radius: 6px;
  background-color: #fff;
  text-align: left;
  cursor: pointer;
  &:hover:not(:disabled) {
    border-color: #3b5d8f;
    background-color: #f3f7fd;
  }
  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
`;
const KindLabel = styled.span`
  font-size: 17px;
  font-weight: bold;
  color: #222;
`;
const KindSub = styled.span`
  font-size: 12px;
  color: #777;
`;
const Heading = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-bottom: 16px;
`;
const KindName = styled.h2`
  margin: 0;
  font-size: 24px;
`;
const LinkButton = styled.button`
  padding: 0;
  border: none;
  background: none;
  font-size: 14px;
  color: #3b5d8f;
  cursor: pointer;
  &:hover {
    text-decoration: underline;
  }
`;
const Notice = styled.p`
  margin: 0 0 16px;
  padding: 10px 14px;
  border-left: solid 4px #e0b44c;
  background-color: #fdf7e7;
  font-size: 13px;
  color: #6b5416;
`;
const SkuNote = styled.p<{ $type: 'error' | 'warn' | 'info' }>`
  margin: 4px 0 0;
  font-size: 12px;
  color: ${(p) => ({ error: '#c0392b', warn: '#b07d12', info: '#777' })[p.$type]};
`;
// 03 と同じく、ボタンは長いフォームのどこからでも押せるよう画面下に固定する
// 登録できたら（$done）緑にして、登録できたことがひと目で分かるようにする（2026-12-23）
const ActionBar = styled.div<{ $done: boolean }>`
  position: sticky;
  bottom: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 12px;
  margin: 16px -24px -24px;
  padding: ${(p) => (p.$done ? '16px 24px' : '12px 24px')};
  border-top: ${(p) => (p.$done ? 'solid 3px #2e8b57' : 'solid 1px #ddd')};
  background-color: ${(p) => (p.$done ? 'rgba(227, 244, 232, 0.98)' : 'rgba(255, 255, 255, 0.96)')};
  transition: background-color 0.3s;
`;
const pop = keyframes`
  0% { transform: scale(0.4); opacity: 0; }
  70% { transform: scale(1.15); opacity: 1; }
  100% { transform: scale(1); }
`;
const Done = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin-right: auto;
  min-width: 0;
`;
const DoneIcon = styled.span`
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background-color: #2e8b57;
  color: #fff;
  font-size: 20px;
  font-weight: bold;
  animation: ${pop} 0.4s ease-out;
`;
const DoneTitle = styled.p`
  margin: 0;
  font-size: 17px;
  font-weight: bold;
  color: #1e6b3a;
`;
const DoneSub = styled.p`
  margin: 2px 0 0;
  font-size: 13px;
  color: #3f6b4f;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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

export const ProductNew = () => {
  const [kinds, setKinds] = useState<ProductKind[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [options, setOptions] = useState<FilterOptions | null>(null);
  const [kind, setKind] = useState<ProductKind | null>(null);
  const [initialValues, setInitialValues] = useState<FormValues>({});
  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<FormErrors>({});
  const [flash, setFlash] = useState<Flash>(null);
  const [submitting, setSubmitting] = useState(false);
  const [skuStatus, setSkuStatus] = useState<SkuStatus | null>(null);
  // 「登録して次の登録へ」で登録した直前の商品。次の入力を始めるまで画面下に出す（登録できたときは緑にする）
  const [lastRegistered, setLastRegistered] = useState<{ message: string; name: string; saved: boolean } | null>(null);
  const navigate = useNavigate();
  // 「読込」を押したときの、同じ discogs_release_id の商品（2026-12-24）
  const [sameRelease, setSameRelease] = useState<SameReleaseItem[] | null>(null);
  // 自動で入れた SKU と、その説明。SKU を書き換えたら説明は出さない
  const [autoSku, setAutoSku] = useState<{ sku: string; note: string } | null>(null);
  const saveEnabled = useProductSave();

  useEffect(() => {
    api
      .get<{ kinds: ProductKind[] }>('/api/products/kinds')
      .then((res) => setKinds(res.data.kinds))
      .catch((e) => {
        console.log('e', e);
        setLoadError('エラーが発生しました。岡本まで連絡してください');
      });
    api
      .get<FilterOptions>('/api/products/filter_options')
      .then((res) => setOptions(res.data))
      .catch(() => setOptions(null)); // 取れなくても手入力はできるので握りつぶす
  }, []);

  const isDirty = Object.keys(values).some((key) => (values[key] ?? '') !== (initialValues[key] ?? ''));

  // 入力途中でタブを閉じる・再読み込みするときに確認を出す
  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  // 入れた SKU が使えるかを確かめる（打つたびに聞かないよう少し待つ）
  const sku = (values.SKU || '').trim();
  useEffect(() => {
    setSkuStatus(null);
    if (!/^[1-9]\d*$/.test(sku)) return undefined;
    let aborted = false;
    const timer = setTimeout(() => {
      api
        .get<SkuStatus>('/api/products/sku_status', { params: { sku } })
        .then((res) => {
          if (!aborted) setSkuStatus(res.data);
        })
        .catch((e) => console.log('e', e));
    }, 300);
    return () => {
      aborted = true;
      clearTimeout(timer);
    };
  }, [sku]);

  const confirmDiscard = () => !isDirty || window.confirm('入力中の内容は消えます。よろしいですか？');

  const start = (next: ProductKind, nextSku: string, skuNote: string) => {
    const defaults = defaultsFor(next, nextSku);
    setAutoSku(nextSku ? { sku: nextSku, note: skuNote } : null);
    setLastRegistered(null);
    setSameRelease(null);
    setKind(next);
    setInitialValues(defaults);
    setValues(defaults);
    setErrors({});
    setFlash(null);
    window.scrollTo(0, 0);
  };

  // SKU を変えたら、試聴音源の URL も合わせる（手で別の URL にしていたら触らない）
  const handleChange = useCallback((key: string, value: string) => {
    setValues((current) => {
      const next = { ...current, [key]: value };
      if (key === 'SKU') {
        MP3_KEYS.forEach((mp3) => {
          if (!current[mp3] || current[mp3] === mp3Url(current.SKU, mp3)) next[mp3] = mp3Url(value.trim(), mp3);
        });
      }
      return next;
    });
    setFlash(null);
    setLastRegistered(null);
  }, []);

  // 「登録」は登録したら 03 の詳細（編集）画面へ移る。「登録して次の登録へ」は同じ種類のまま SKU を +1 して続ける
  // （依頼「連続で次の登録にいく際は +1」）。どちらも登録できたときだけ進むので、登録を忘れたり SKU が飛んだりしない（2026-12-23）。
  // 保存しない設定では入力チェックだけで、「次の登録へ」はチェックに通ったら進む
  const handleSubmit = (next: boolean) => {
    if (!kind) return;
    setSubmitting(true);
    setErrors({});
    setFlash(null);
    const name = [values.artist, values.title].filter(Boolean).join(' - ');
    api
      .post('/api/products', { product: values })
      .then((res) => {
        if (res.data.persisted && !next) {
          navigate(`/products/${encodeURIComponent(sku)}`, { state: { from: '/products', registered: true } });
          return;
        }
        if (next) {
          start(
            kind,
            String(Number(sku) + 1),
            `前の SKU（${sku}）の次の番号を自動で入れています。書き換えもできます。`,
          );
          setLastRegistered({
            message: res.data.persisted
              ? `SKU ${sku} を登録しました`
              : `SKU ${sku} は入力チェックに通りました（まだ登録はされません）`,
            name,
            saved: !!res.data.persisted,
          });
          return;
        }
        setFlash({ type: 'success', message: '入力内容に問題はありません（まだ登録はされません）' });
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

  const nextSkuText = /^\d+$/.test(sku) ? String(Number(sku) + 1) : '+1';

  const handleChangeKind = () => {
    if (!confirmDiscard()) return;
    setKind(null);
    setValues({});
    setInitialValues({});
  };

  const skuNote = (() => {
    if (!kind || !sku) return null;
    if (!/^[1-9]\d*$/.test(sku)) return <SkuNote $type="error">SKU は数字で入力してください</SkuNote>;
    const notes = [];
    if (autoSku?.sku === sku) {
      notes.push(
        <SkuNote key="auto" $type="info">
          {autoSku.note}
        </SkuNote>,
      );
    }
    if (!inRange(kind, Number(sku))) {
      notes.push(
        <SkuNote key="range" $type="warn">
          {kind.label} の範囲（{rangeText(kind)}）の外です
        </SkuNote>,
      );
    }
    // SKU だけ振ってある空の行（placeholder）は使っていない扱いなので何も出さない（2026-12-23。登録はその行に入る）
    if (skuStatus?.sku === Number(sku)) {
      if (skuStatus.status === 'used') {
        const name = [skuStatus.product?.artist, skuStatus.product?.title].filter(Boolean).join(' - ');
        notes.push(
          <SkuNote key="used" $type="error">
            SKU {sku} はすでに使われています（{name}）
          </SkuNote>,
        );
      }
    }
    return notes;
  })();

  if (!PRODUCT_NEW_ENABLED) {
    return (
      <Layout compact>
        <Message>商品登録は準備中です。</Message>
      </Layout>
    );
  }

  if (!kind) {
    return (
      <Layout compact>
        <Title>商品登録</Title>
        <Lead>登録する商品の種類を選んでください。SKU は種類ごとの範囲で次の番号が入ります（手で直せます）。</Lead>
        {loadError && <Message $error>{loadError}</Message>}
        {!kinds && !loadError && (
          <Loading>
            <ReactLoading type="spinningBubbles" color="#b2cbf3" height="80px" width="80px" />
          </Loading>
        )}
        {kinds && (
          <KindGrid>
            {kinds.map((item) => (
              <KindButton
                key={item.key}
                type="button"
                disabled={item.next_sku === null}
                onClick={() => start(item, item.next_sku === null ? '' : String(item.next_sku), suggestNote(item))}
              >
                <KindLabel>{item.label}</KindLabel>
                <KindSub>
                  {item.next_sku === null ? 'SKU の範囲を使い切っています' : `次の SKU: ${item.next_sku}`}
                </KindSub>
                <KindSub>{rangeText(item)}</KindSub>
              </KindButton>
            ))}
          </KindGrid>
        )}
      </Layout>
    );
  }

  return (
    <Layout compact>
      <Heading>
        <KindName>商品登録：{kind.label}</KindName>
        <LinkButton type="button" onClick={handleChangeKind}>
          種類を選び直す
        </LinkButton>
      </Heading>
      {!saveEnabled && (
        <Notice>
          確認用です。「入力チェック」を押しても内容を確かめるだけで、まだ登録はされません（保存先が決まっていないため）。
          商品の登録はこれまでどおりスプレッドシートで行ってください。
        </Notice>
      )}

      <ProductFields
        values={values}
        initialValues={initialValues}
        errors={errors}
        options={options}
        editable
        newProduct
        onChange={handleChange}
        fieldNotes={{ SKU: skuNote }}
        onDiscogsLoaded={(releaseId) =>
          fetchSameRelease(releaseId)
            .then(setSameRelease)
            .catch((e) => console.log('e', e))
        }
        afterStatus={
          sameRelease && (
            <Panel>
              <PanelTitle>同じ discogs_release_id の商品（{sameRelease.length}件）</PanelTitle>
              <SameReleaseList items={sameRelease} newTab />
            </Panel>
          )
        }
      />

      <ActionBar $done={!!lastRegistered?.saved}>
        {lastRegistered?.saved ? (
          // key をメッセージにして、登録するたびに印の動きをやり直す
          <Done key={lastRegistered.message} role="status">
            <DoneIcon aria-hidden>✓</DoneIcon>
            <div>
              <DoneTitle>{lastRegistered.message}</DoneTitle>
              <DoneSub>{lastRegistered.name}</DoneSub>
            </div>
          </Done>
        ) : lastRegistered ? (
          <Status $type="success">{lastRegistered.message}</Status>
        ) : flash ? (
          <Status $type={flash.type}>{flash.message}</Status>
        ) : (
          <Status $type="info">SKU {sku || '（未入力）'}</Status>
        )}
        <Button type="button" onClick={() => handleSubmit(true)} disabled={submitting || !/^\d+$/.test(sku)}>
          {saveEnabled ? '登録して次の登録へ' : '入力チェックして次の登録へ'}（SKU {nextSkuText}）
        </Button>
        <PrimaryButton type="button" onClick={() => handleSubmit(false)} disabled={submitting}>
          {submitting ? (saveEnabled ? '登録中…' : '確認中…') : saveEnabled ? '登録' : '入力チェック'}
        </PrimaryButton>
      </ActionBar>
    </Layout>
  );
};
