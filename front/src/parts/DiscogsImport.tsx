import { useEffect, useState } from 'react';
import styled from 'styled-components';
import { Modal, ModalFooter, ModalHeader, ModalList, ModalTitle } from './Modal';
import { Button } from './ui';
import { api } from '../lib/api';

// Discogs 読込（docs/03-product-detail.md の「Discogs 読込」）。
// GET /api/discogs/releases/:id で、クライアントのルールで変換した値をもらう。
// 編集できる画面では確認なしで全項目を欄に入れる（クライアント依頼・2026-12-22）。
// 閲覧のみの画面（本番）では欄に入れられないので、モーダル（DiscogsPreview）で値を見せるだけにする。

// Discogs から入る項目（左列の「Discogs から取得」の並び。discogs_release_id は除く）。
// format は API が返すが入れない（クライアント依頼・2026-12-22。format ごとに登録を分けるため、人が選ぶ）
export const DISCOGS_KEYS = ['artist', 'title', 'label', 'country', 'number', 'release_year'] as const;
type Key = (typeof DISCOGS_KEYS)[number];

type Response = {
  values: { [key in Key]: string | number | null };
  release: { id: number; title: string; uri: string };
};

export type DiscogsRelease = {
  // 欄に入れる値。Discogs に無い項目は空文字
  values: { [key in Key]: string };
  release: Response['release'];
};

const text = (value: string | number | null | undefined) => (value == null ? '' : String(value));

export const fetchDiscogsRelease = (releaseId: string): Promise<DiscogsRelease> =>
  api.get<Response>(`/api/discogs/releases/${encodeURIComponent(releaseId)}`).then((res) => ({
    values: Object.fromEntries(
      DISCOGS_KEYS.map((key) => [key, text(res.data.values[key])]),
    ) as DiscogsRelease['values'],
    release: res.data.release,
  }));

export const discogsErrorMessage = (e: any): string =>
  e?.response?.data?.errors?.join(' / ') || 'Discogs から取得できませんでした。';

type Props = {
  releaseId: string;
  current: { [key: string]: string };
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
// 今の値と Discogs の値が違う行は目立たせ、同じ行は薄くする
const Row = styled.tr<{ $state: 'diff' | 'same' }>`
  background-color: ${(p) => (p.$state === 'diff' ? '#fff8e1' : 'transparent')};
  ${(p) => p.$state === 'same' && '& td { color: #aaa; }'}
`;
const Current = styled.td`
  color: #777;
`;
const After = styled.td<{ $diff: boolean }>`
  font-weight: ${(p) => (p.$diff ? 'bold' : 'normal')};
  color: ${(p) => (p.$diff ? '#2f5a94' : 'inherit')};
`;
const Empty = styled.span`
  color: #ccc;
`;

// 閲覧のみの画面で、読み込んだら入る値を見せる
export const DiscogsPreview = (props: Props) => (
  <Modal open onClose={props.onClose}>
    <DiscogsPreviewBody {...props} />
  </Modal>
);

const DiscogsPreviewBody = ({ releaseId, current, onClose }: Props) => {
  const [data, setData] = useState<DiscogsRelease | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchDiscogsRelease(releaseId)
      .then(setData)
      .catch((e) => {
        console.log('e', e);
        setError(discogsErrorMessage(e));
      });
  }, [releaseId]);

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
        <Notice>閲覧のみのため、Discogs の値を確かめるところまでで、欄には反映できません。</Notice>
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
                <th>項目</th>
                <th>今の値</th>
                <th>Discogs の値</th>
              </tr>
            </thead>
            <tbody>
              {DISCOGS_KEYS.map((key) => {
                const before = current[key] || '';
                const after = data.values[key];
                return (
                  <Row key={key} $state={before === after ? 'same' : 'diff'}>
                    <KeyCell>{key}</KeyCell>
                    <Current>{before || <Empty>（空）</Empty>}</Current>
                    <After $diff={before !== after}>{after || <Empty>（Discogs に無し）</Empty>}</After>
                  </Row>
                );
              })}
            </tbody>
          </Table>
        )}
      </ModalList>
      <ModalFooter>
        <Button type="button" onClick={onClose}>
          閉じる
        </Button>
      </ModalFooter>
    </>
  );
};
