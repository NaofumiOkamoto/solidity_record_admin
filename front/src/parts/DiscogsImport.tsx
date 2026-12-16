import { useEffect, useState } from 'react';
import styled from 'styled-components';
import { Modal, ModalFooter, ModalHeader, ModalList, ModalTitle } from './Modal';
import { Button, PrimaryButton } from './ui';
import { api } from '../lib/api';

// Discogs 読込のモーダル（docs/03-product-detail.md の「Discogs 読込」）。
// GET /api/discogs/releases/:id で、クライアントのルールで変換した値をもらい、今の値と並べて項目ごとに取り込むかを選ぶ。
// 人が直した値（title の表記など）を上書きしないよう、値が入っている項目は最初はチェックを外しておく。
// 閲覧のみの画面（readOnly）でも開け、Discogs の値を見るところまでできる（「反映」は出さない）。

// Discogs から入る項目（左列の「Discogs から取得」の並び）
const KEYS = ['artist', 'title', 'label', 'country', 'number', 'release_year', 'format'] as const;
type Key = (typeof KEYS)[number];

type Response = {
  values: { [key in Key]: string | number | null };
  release: { id: number; title: string; uri: string };
};

type Props = {
  releaseId: string;
  current: { [key: string]: string };
  readOnly: boolean;
  onApply: (values: { [key: string]: string }) => void;
  onClose: () => void;
};

const Notice = styled.p`
  margin: 6px 0 0;
  font-size: 12px;
  color: #b07d12;
`;
const Source = styled.p`
  margin: 6px 0 0;
  font-size: 12px;
  color: #555;
`;
const Message = styled.p<{ $error?: boolean }>`
  margin: 16px 0;
  font-size: 13px;
  color: ${(p) => (p.$error ? '#c0392b' : '#888')};
`;
const Table = styled.table`
  width: 100%;
  margin-top: 8px;
  border-collapse: collapse;
  font-size: 13px;
  th,
  td {
    padding: 6px 8px;
    border-bottom: solid 1px #eee;
    text-align: left;
    vertical-align: top;
  }
  th {
    font-size: 12px;
    color: #777;
    font-weight: normal;
  }
`;
const KeyCell = styled.td`
  white-space: nowrap;
  color: #555;
`;
// 今の値と Discogs の値が違う行（取り込める行）は目立たせ、同じ行は薄くする
const Row = styled.tr<{ $state: 'diff' | 'same' | 'none' }>`
  background-color: ${(p) => (p.$state === 'diff' ? '#fff8e1' : 'transparent')};
  ${(p) => p.$state === 'same' && '& td { color: #aaa; }'}
`;
// 違う行では、今の値に取り消し線を引いて「これが変わる」と分かるようにする
const Current = styled.td<{ $replaced: boolean }>`
  color: #777;
  text-decoration: ${(p) => (p.$replaced ? 'line-through' : 'none')};
`;
const After = styled.td<{ $diff: boolean }>`
  font-weight: ${(p) => (p.$diff ? 'bold' : 'normal')};
  color: ${(p) => (p.$diff ? '#2f5a94' : 'inherit')};
`;
const Same = styled.span`
  font-size: 12px;
  color: #aaa;
`;
const Empty = styled.span`
  color: #ccc;
`;
const CheckCell = styled.td`
  width: 28px;
  & input {
    width: 16px;
    height: 16px;
    margin: 0;
  }
`;

const text = (value: string | number | null | undefined) => (value == null ? '' : String(value));

export const DiscogsImport = (props: Props) => (
  <Modal open onClose={props.onClose}>
    <DiscogsImportBody {...props} />
  </Modal>
);

const DiscogsImportBody = ({ releaseId, current, readOnly, onApply, onClose }: Props) => {
  const [data, setData] = useState<Response | null>(null);
  const [error, setError] = useState('');
  const [checked, setChecked] = useState<Key[]>([]);

  useEffect(() => {
    api
      .get<Response>(`/api/discogs/releases/${encodeURIComponent(releaseId)}`)
      .then((res) => {
        setData(res.data);
        // 今が空で、Discogs に値がある項目だけ最初からチェック
        setChecked(KEYS.filter((key) => !current[key] && text(res.data.values[key]) !== ''));
      })
      .catch((e) => {
        console.log('e', e);
        setError(e?.response?.data?.errors?.join(' / ') || 'Discogs から取得できませんでした。');
      });
    // 開いたときに1回だけ取る（current は開いた時点の値で比べる）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [releaseId]);

  const toggle = (key: Key) =>
    setChecked((list) => (list.includes(key) ? list.filter((item) => item !== key) : [...list, key]));

  const apply = () => {
    if (!data) return;
    onApply(Object.fromEntries(checked.map((key) => [key, text(data.values[key])])));
    onClose();
  };

  return (
    <>
      <ModalHeader>
        <ModalTitle>Discogs から読込（release {releaseId}）</ModalTitle>
        {data && (
          <Source>
            <a href={data.release.uri} target="_blank" rel="noopener noreferrer">
              {data.release.title}
            </a>
            （Discogs のページを別タブで開きます）
          </Source>
        )}
        {readOnly && <Notice>閲覧のみのため、Discogs の値を確かめるところまでで、欄には反映できません。</Notice>}
      </ModalHeader>
      <ModalList>
        {error ? (
          <Message $error>{error}</Message>
        ) : !data ? (
          <Message>読み込み中…</Message>
        ) : (
          <Table>
            <thead>
              <tr>
                {!readOnly && <th />}
                <th>項目</th>
                <th>今の値</th>
                <th>Discogs の値</th>
              </tr>
            </thead>
            <tbody>
              {KEYS.map((key) => {
                const before = current[key] || '';
                const after = text(data.values[key]);
                const same = before === after;
                const diff = !same && after !== '';
                return (
                  <Row key={key} $state={diff ? 'diff' : same ? 'same' : 'none'}>
                    {!readOnly && (
                      <CheckCell>
                        {!same && after !== '' && (
                          <input
                            type="checkbox"
                            aria-label={`${key} を取り込む`}
                            checked={checked.includes(key)}
                            onChange={() => toggle(key)}
                          />
                        )}
                      </CheckCell>
                    )}
                    <KeyCell>{key}</KeyCell>
                    <Current $replaced={diff && before !== ''}>{before || <Empty>（空）</Empty>}</Current>
                    <After $diff={diff}>
                      {after || <Empty>（Discogs に無し）</Empty>}
                      {same && after !== '' && <Same>（同じ）</Same>}
                    </After>
                  </Row>
                );
              })}
            </tbody>
          </Table>
        )}
      </ModalList>
      <ModalFooter>
        <Button type="button" onClick={onClose}>
          {readOnly ? '閉じる' : 'キャンセル'}
        </Button>
        {!readOnly && (
          <PrimaryButton type="button" onClick={apply} disabled={!data || checked.length === 0}>
            チェックした項目を反映
          </PrimaryButton>
        )}
      </ModalFooter>
    </>
  );
};
