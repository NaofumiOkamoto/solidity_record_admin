import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { api } from '../lib/api';
import { formatGrading } from '../lib/format';
import { SameReleaseItem } from '../types/product';

// 同じ discogs_release_id の他の商品（docs/03-product-detail.md、99 B-6 でクライアント確定）。
// 商品登録（04）でも同じものを置く。「読込」を押したときは、入れた discogs_release_id で引き直す（2026-12-24）。

// 同じ discogs_release_id の商品（sku は除く）。GET /api/products/same_release
export const fetchSameRelease = (releaseId: string, sku?: string) =>
  api
    .get<{ same_release: SameReleaseItem[] }>('/api/products/same_release', {
      params: { discogs_release_id: releaseId, sku: sku || undefined },
    })
    .then((res) => res.data.same_release);

const List = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  font-family: Menlo, Consolas, monospace;
  font-size: 14px;
`;
const Item = styled.li`
  padding: 4px 0;
`;
const ItemLink = styled(Link)`
  color: #3b5d8f;
  text-decoration: none;
  &:hover {
    text-decoration: underline;
  }
`;
// 1行の読み方。値を「/」で並べただけなので、何の値かを見出しの下に固定で出す（クライアント依頼・2026-11）
const Legend = styled.p`
  margin: -6px 0 8px;
  font-family: Menlo, Consolas, monospace;
  font-size: 12px;
  color: #888;
`;
const Empty = styled.p`
  margin: 0;
  font-size: 14px;
  color: #777;
`;

// "200000/EX-/780/7/1"。区切りの位置で項目を読む形式なので、空の値は "—" にせず空のままにする
const formatItem = (item: SameReleaseItem) =>
  [item.SKU, formatGrading(item.record_grading), item.price_jpy, item.price_usd, item.quantity]
    .map((value) => (value == null ? '' : String(value)))
    .join('/');

type Props = {
  items: SameReleaseItem[];
  // 遷移先の詳細でも「一覧に戻る」を効かせるため、一覧の URL を引き継ぐ
  from?: string;
  // 別のタブで開く（商品登録では、入力中の内容を残したまま見られるように）
  newTab?: boolean;
};

export const SameReleaseList = ({ items, from, newTab = false }: Props) => (
  <>
    <Legend>SKU/record_grading/price_jpy/price_usd/quantity</Legend>
    {items.length === 0 ? (
      <Empty>同じ discogs_release_id の商品はありません</Empty>
    ) : (
      <List>
        {items.map((item) => (
          <Item key={item.SKU}>
            <ItemLink
              to={`/products/${item.SKU}`}
              state={{ from }}
              target={newTab ? '_blank' : undefined}
              rel={newTab ? 'noreferrer' : undefined}
            >
              {formatItem(item)}
            </ItemLink>
          </Item>
        ))}
      </List>
    )}
  </>
);
