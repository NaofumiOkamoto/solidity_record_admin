import { Fragment, ReactNode, useState } from 'react';
import styled from 'styled-components';
import { DescriptionPicker } from './DescriptionPicker';
import { DISCOGS_KEYS, DiscogsPreview, discogsErrorMessage, fetchDiscogsRelease } from './DiscogsImport';
import { GenrePicker } from './GenrePicker';
import { Help, Tip } from './MasterTable';
import { SuggestColumn, Suggestions } from './Suggestions';
import { Button, FieldLabel, Input, Select } from './ui';
import { apiBaseUrl } from '../lib/api';
import { DescriptionTarget } from '../lib/descriptionTemplates';
import { DISCOGS_FIELD_HELP } from '../lib/discogsRules';
import { FORMAT_WEIGHT_HINT, weightForFormat } from '../lib/formatWeight';
import { FilterOptions, ProductDetail } from '../types/product';

// 商品の入力欄一式（docs/03-product-detail.md）。詳細兼編集（/products/:sku）と、
// 今後の商品登録（/products/new・04）で共通に使う。値と変更処理は呼び出し側が持つ。
//
// 項目の並びは docs/90-field-reference.md のセクション1〜3（商品登録モックの左・中・右列）。
// ただし左列は「Discogs 読込で埋まる項目」とそれ以外に分け、読込ボタンを埋まる項目の真上に置く。
// 値は DB のまま扱う（グレードの "VG_VG+" など）。スプレッドシートで入力するのと同じ形にそろえるため。

// フォームの値はすべて文字列で持つ。数値欄に "abc" と打たれても消さずに API へ送り、
// API の入力チェックでエラーを返させる（画面で弾くと、何が悪いのか利用者に伝わらない）
export type FormValues = { [key: string]: string };
export type FormErrors = { [key: string]: string[] };

type Kind =
  | 'text'
  | 'integer'
  // 0 以上の整数。右端の ▲▼ で1ずつ増減できる（type="number"）
  | 'count'
  | 'decimal'
  | 'textarea'
  | 'link'
  | 'date'
  | 'genre'
  // 候補から選ぶが、候補に無い値も入力できる
  | 'combo'
  // 候補からのみ選ぶ
  | 'select';

export type Field = {
  key: keyof ProductDetail;
  kind?: Kind;
  // 選択肢。options（実データ）から引く列名か、固定の候補
  choices?: keyof FilterOptions | readonly string[];
  // 固定の候補の後ろに足す、実データの値を引く列名。固定の候補に無い値だけ足す
  moreChoices?: (keyof FilterOptions)[];
  // moreChoices の並べ方（省略時は文字の順）
  sortMore?: (a: string, b: string) => number;
  // 編集可能な画面でも入力させない
  readOnly?: boolean;
  // readOnly でも、商品登録（newProduct）では入力させる（SKU）
  editableOnNew?: boolean;
  // 入力欄の下に出す説明（編集できるときだけ）
  hint?: string;
  // 項目名の横の「?」に出す説明（ホバーかフォーカスで出る。閲覧のみでも出す）
  help?: string;
  // 打った文字に合う実データの値を候補に出す（Suggestions）
  suggest?: SuggestColumn;
  // 日本語の説明文の欄に「定型文から選ぶ」を付ける。英語の欄（_jp → _en）も一緒に書き換える
  templates?: DescriptionTarget;
};

const GRADES = ['M', 'NM', 'EX+', 'EX', 'EX-', 'VG+', 'VG', 'VG-', 'G+', 'G'] as const;
// グレードは record / cover で同じ尺度なので、両方の列の実データから中間の値を拾う
const GRADE_COLUMNS: (keyof FilterOptions)[] = ['record_grading', 'cover_grading'];

// "VG_VG+" → [6, 5]。GRADES に無い部分は後ろに回す
const gradeRank = (value: string) =>
  value.split('_').map((part) => {
    const index = (GRADES as readonly string[]).indexOf(part);
    return index === -1 ? GRADES.length : index;
  });

// 良いグレードから順に並べる（先頭の部分で比べ、同じなら次の部分で比べる）
const compareGrades = (a: string, b: string) => {
  const [ra, rb] = [gradeRank(a), gradeRank(b)];
  for (let i = 0; i < Math.max(ra.length, rb.length); i += 1) {
    const diff = (ra[i] ?? -1) - (rb[i] ?? -1);
    if (diff !== 0) return diff;
  }
  return a.localeCompare(b);
};
const ITEM_CONDITIONS = ['New', 'Used'] as const;

// format の正しい書き方（weight の自動入力・Discogs の変換と同じ）。実データには「2LP」「10inch」のような
// 書き方違いもあるので、プルダウンではこれを先に並べ、後ろに実データの他の値を足す（2026-12-22）
const FORMATS = ['7 inch', '10 inch', '12 inch', 'LP', 'Gatefold LP', '2 LP', '3 LP', 'Laserdisc'] as const;

type Section = {
  title: string;
  // 呼び出し側から、このパネルの直後に差し込むものを渡せるようにする目印（Props の afterStatus）
  slot?: 'status';
  note?: string;
  discogs?: boolean;
  // 値が入っている項目だけ出す。1つも無ければパネルごと出さない
  onlyFilled?: boolean;
  fields: Field[];
};

// 3列。各列に縦にパネルを積む
const COLUMNS: Section[][] = [
  [
    {
      title: 'Discogs から取得',
      note: '「読込」で discogs_release_id から自動入力される項目',
      discogs: true,
      // 90 の Discogs 読込マッピングのうち、フォームに載る項目。
      // genre は Discogs のジャンル体系と1対1に対応しないので含めない（手で選ぶ）
      fields: [
        { key: 'discogs_release_id', kind: 'integer', help: DISCOGS_FIELD_HELP.discogs_release_id },
        { key: 'artist', help: DISCOGS_FIELD_HELP.artist, suggest: 'artist' },
        { key: 'title', help: DISCOGS_FIELD_HELP.title },
        { key: 'label', help: DISCOGS_FIELD_HELP.label, suggest: 'label' },
        { key: 'country', kind: 'combo', choices: 'country', help: DISCOGS_FIELD_HELP.country },
        { key: 'number', help: DISCOGS_FIELD_HELP.number },
        { key: 'release_year', kind: 'integer', help: DISCOGS_FIELD_HELP.release_year },
      ],
    },
    {
      title: '基本情報',
      fields: [
        // SKU は商品画像・試聴音源のファイル名や Shopify の Handle に使われており、変えると影響が大きい。
        // 通常の入力欄では変えさせず、専用の操作を用意する（docs/03「SKU の変更」。未実装）
        // 商品登録（04）では入力する（ボタンごとの次の番号を最初から入れておき、手で直せる）
        { key: 'SKU', readOnly: true, editableOnNew: true },
        { key: 'genre', kind: 'genre' },
        { key: 'item_condition', kind: 'select', choices: ITEM_CONDITIONS },
        // Discogs 読込では入れず、プルダウンで選ぶ（クライアント依頼・2026-12-22）。選ぶと weight も入る
        { key: 'format', kind: 'select', choices: FORMATS, moreChoices: ['format'] },
      ],
    },
  ],
  [
    {
      title: 'コンディション・メディア',
      fields: [
        // 固定の10段階の後ろに、実データにある中間の値（VG_VG+ など。2026-11 時点で全体の3割）を足す
        { key: 'record_grading', kind: 'combo', choices: GRADES, moreChoices: GRADE_COLUMNS, sortMore: compareGrades },
        { key: 'cover_grading', kind: 'combo', choices: GRADES, moreChoices: GRADE_COLUMNS, sortMore: compareGrades },
        { key: 'record_description_jp', kind: 'textarea', templates: 'record' },
        { key: 'record_description_en', kind: 'textarea' },
        { key: 'cover_description_jp', kind: 'textarea', templates: 'cover' },
        { key: 'cover_description_en', kind: 'textarea' },
        { key: 'mp3_A', kind: 'link' },
        { key: 'mp3_B', kind: 'link' },
        { key: 'weight', kind: 'integer', hint: FORMAT_WEIGHT_HINT },
        { key: 'img_count', kind: 'integer' },
      ],
    },
  ],
  [
    {
      title: '価格・在庫・ステータス',
      slot: 'status',
      fields: [
        { key: 'price_jpy', kind: 'integer' },
        { key: 'price_usd', kind: 'decimal' },
        { key: 'cost_price' },
        { key: 'quantity', kind: 'count' },
        { key: 'registration_date', kind: 'date' },
        { key: 'sold_date', kind: 'date', hint: '入力すると sales_status を Sold Out、quantity を 0 にします' },
        // yahoo_auction_2 のような連番付きの値があるので、候補に無い値も入れられるようにする
        { key: 'sold_site', kind: 'combo', choices: 'sold_site' },
        { key: 'sales_status', kind: 'combo', choices: 'sales_status' },
      ],
    },
    {
      // 補足の文（クライアント依頼「新たな列 details」。DB にだけある列）。出品文のどこに出すかは確認中（2026-12-23）。
      // 価格・在庫・ステータスの下に別の枠で置く（2026-12-23）
      title: 'details',
      fields: [{ key: 'details', kind: 'textarea', hint: '出品文のどこに出すかを確認中のため、まだ CSV には出ません' }],
    },
    {
      // 編集できるようになってもフォームでは触らせない項目。
      // recoding_date / track_list / personnel は eBay の商品説明にだけ出る（99 B-1 で登録フォーム不要と確定）。
      // discogs_listing_id は Discogs API から書き戻す列で、人が触ってはいけない（90 参照）
      title: 'その他の情報（この画面では編集しない）',
      onlyFilled: true,
      fields: [
        { key: 'recoding_date', readOnly: true },
        { key: 'track_list', kind: 'textarea', readOnly: true },
        { key: 'personnel', kind: 'textarea', readOnly: true },
        { key: 'discogs_listing_id', readOnly: true },
      ],
    },
  ],
];

// フォームで扱う列（読み取り専用の項目を除く）。API の Product::EDITABLE_COLUMNS と対応する
export const EDITABLE_KEYS: string[] = COLUMNS.flat()
  .flatMap((section) => section.fields)
  .filter((field) => !field.readOnly)
  .map((field) => field.key);

export const toFormValues = (product: ProductDetail): FormValues => {
  const values: FormValues = {};
  Object.entries(product).forEach(([key, value]) => {
    values[key] = value == null ? '' : String(value);
  });
  return values;
};

// "2_10" → [2, 10]
const parseGenreIds = (value: string) =>
  value
    .split('_')
    .filter((id) => /^\d+$/.test(id))
    .map(Number);

const Columns = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  align-items: start;
  @media (max-width: 1199px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  @media (max-width: 779px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;
const Column = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;
export const Panel = styled.section`
  background-color: #fff;
  border: solid 1px #ddd;
  border-radius: 4px;
  padding: 12px 16px;
`;
// Discogs で埋まる項目のまとまり。他のパネルと区別できるよう枠と背景の色を変える
const DiscogsPanel = styled(Panel)`
  border-color: #b2cbf3;
  background-color: #f6f9fe;
`;
export const PanelTitle = styled.h3`
  margin: 0 0 12px;
  font-size: 14px;
  color: #555;
`;
const PanelNote = styled.p`
  margin: -6px 0 12px;
  font-size: 12px;
  color: #777;
`;
export const Fields = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;
const InlineRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;
const ControlGrow = styled.div`
  flex: 1;
  min-width: 0;
`;
const ReleaseIdRow = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 8px;
  & > :first-child {
    flex: 1;
  }
`;
// 「?」の説明。入力欄より前面に出す（MasterTable の Tip は表の見出し用で z-index が低い）
const FieldTip = styled(Tip)`
  z-index: 10;
  width: 320px;
`;
const ReleaseLinks = styled.div`
  display: flex;
  gap: 14px;
  margin-top: 4px;
  font-size: 12px;
`;
const LoadButton = styled(Button)`
  flex-shrink: 0;
  padding: 6px 14px;
`;
// 読込の結果（どの盤から取ったか・失敗の理由）
const LoadMessage = styled.p<{ $error?: boolean }>`
  margin: 4px 0 0;
  font-size: 12px;
  color: ${(p) => (p.$error ? '#c0392b' : '#555')};
`;
const OpenLink = styled.a`
  flex-shrink: 0;
  font-size: 13px;
  color: #3b5d8f;
`;
// 読み取り専用でも値は選択してコピーできるよう、disabled ではなく readOnly にする。
// 入力できそうに見えないよう背景だけ落とす
const TextInput = styled(Input)<{ $invalid?: boolean }>`
  ${(p) => (p.$invalid ? 'border-color: #c0392b;' : '')}
  &:read-only {
    background-color: #f7f7f7;
    color: #222;
  }
`;
const TextArea = styled.textarea<{ $invalid?: boolean }>`
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  border: solid 1px ${(p) => (p.$invalid ? '#c0392b' : '#b3b3b3')};
  border-radius: 2px;
  font-size: 14px;
  font-family: inherit;
  resize: vertical;
  &:read-only {
    background-color: #f7f7f7;
    color: #222;
  }
`;
const SelectInput = styled(Select)<{ $invalid?: boolean }>`
  ${(p) => (p.$invalid ? 'border-color: #c0392b;' : '')}
`;
const Hint = styled.p`
  margin: 4px 0 0;
  font-size: 12px;
  color: #777;
`;
const ErrorText = styled.p`
  margin: 4px 0 0;
  font-size: 12px;
  color: #c0392b;
`;
// 変更した項目の目印
const Changed = styled.span`
  margin-left: 6px;
  font-size: 11px;
  color: #b07d12;
`;
// Discogs 読込で取り込んだ項目。入力欄を薄い青にし、項目名の横に「Discogs から」と出す
const ImportedTag = styled.span`
  margin-left: 6px;
  padding: 0 5px;
  border-radius: 3px;
  background-color: #dfe9f7;
  color: #2f5a94;
  font-size: 11px;
`;
const FieldWrap = styled.div<{ $imported: boolean }>`
  ${(p) =>
    p.$imported &&
    `
    input, textarea, select {
      background-color: #eef4fc;
      border-color: #7d9fcf;
    }
  `}
`;
const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
`;
const Chip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 4px 2px 10px;
  border-radius: 12px;
  background-color: #eef3fa;
  font-size: 13px;
`;
const ChipRemove = styled.button`
  border: none;
  background: none;
  padding: 0 4px;
  font-size: 14px;
  color: #777;
  cursor: pointer;
  &:hover {
    color: #c0392b;
  }
`;
const PickButton = styled(Button)<{ $invalid?: boolean }>`
  padding: 6px 14px;
  font-weight: normal;
  font-size: 13px;
  ${(p) => (p.$invalid ? 'border-color: #c0392b;' : '')}
`;
const TemplateButton = styled(Button)`
  margin-top: 6px;
  padding: 4px 12px;
  font-weight: normal;
  font-size: 12px;
`;
const Placeholder = styled.span`
  font-size: 13px;
  color: #bbb;
`;

type Props = {
  values: FormValues;
  // 読み込んだ時点の値。変更した項目に目印を付けるために使う
  initialValues: FormValues;
  errors: FormErrors;
  options: FilterOptions | null;
  editable: boolean;
  onChange: (key: string, value: string) => void;
  // 「価格・在庫・ステータス」の直後（3列目の sales_status の下）に出すもの。
  // 詳細では「同じ discogs_release_id の商品」を置く（クライアント依頼・2026-11。開いたらスクロールせずに見えるように）
  afterStatus?: ReactNode;
  // 商品登録（04）の画面か。SKU を入力できるようにする
  newProduct?: boolean;
  // 項目の下に出す、画面側からのお知らせ（商品登録の SKU の重複など）
  fieldNotes?: { [key: string]: ReactNode };
  // 入力欄の右に置くボタンなど（03 の SKU の「SKU を変更」）
  fieldActions?: { [key: string]: ReactNode };
  // Discogs の「読込」ができたとき（同じ discogs_release_id の商品を引き直すため）
  onDiscogsLoaded?: (releaseId: string) => void;
};

export const ProductFields = ({
  values,
  initialValues,
  errors,
  options,
  editable,
  onChange,
  afterStatus,
  newProduct = false,
  fieldNotes = {},
  fieldActions = {},
  onDiscogsLoaded,
}: Props) => {
  const genres = options?.genres || [];
  const [genrePickerOpen, setGenrePickerOpen] = useState(false);
  // 閲覧のみの画面で Discogs の値を見せるモーダル
  const [discogsOpen, setDiscogsOpen] = useState(false);
  const [discogsLoading, setDiscogsLoading] = useState(false);
  const [discogsResult, setDiscogsResult] = useState<{ error: string } | { release: { title: string } } | null>(null);
  // Discogs 読込で取り込んだ値（項目 → 値）。取り込んだ項目を強調し続けるために使う（数秒で消すと、目を離した間に
  // どれを取り込んだか分からなくなるため。2026-12-16）
  const [imported, setImported] = useState<FormValues>({});
  const releaseId = (values.discogs_release_id || '').trim();
  const validReleaseId = /^[1-9]\d*$/.test(releaseId);

  // 値を変える。format を変えたら weight も合わせる（クライアント依頼。条件に無い format なら weight はそのまま）。
  // 手入力でも Discogs 読込でも同じように連動させるため、ここを通す
  const update = (key: string, value: string) => {
    onChange(key, value);
    if (key === 'format') {
      const weight = weightForFormat(value);
      if (weight !== null) onChange('weight', String(weight));
    }
  };
  const [templateTarget, setTemplateTarget] = useState<DescriptionTarget | null>(null);

  // 「読込」。確認なしで「Discogs から取得」の全項目を Discogs の値にする（Discogs に無い項目は空にする）。
  // 当初は差分を見せて項目ごとに選ばせていたが、クライアント依頼で変更（2026-12-22）
  const loadDiscogs = () => {
    if (!editable) {
      setDiscogsOpen(true);
      return;
    }
    setDiscogsLoading(true);
    setDiscogsResult(null);
    fetchDiscogsRelease(releaseId)
      .then(({ values: next, release }) => {
        Object.entries(next).forEach(([key, value]) => update(key, value));
        setImported(next);
        setDiscogsResult({ release });
        onDiscogsLoaded?.(releaseId);
      })
      .catch((e) => {
        console.log('e', e);
        setDiscogsResult({ error: discogsErrorMessage(e) });
      })
      .finally(() => setDiscogsLoading(false));
  };

  // 「クリア」。discogs_release_id だけ残して「Discogs から取得」の項目を空にする。
  // React で書き換えた値はブラウザの command + Z では戻らないため、ID を残してもう一度「読込」で戻せるようにする
  const clearDiscogs = () => {
    DISCOGS_KEYS.forEach((key) => update(key, ''));
    setImported({});
    setDiscogsResult(null);
  };
  const discogsFilled = DISCOGS_KEYS.some((key) => (values[key] ?? '') !== '');

  const valuesOf = (column: keyof FilterOptions): string[] => {
    const list = options?.[column];
    return Array.isArray(list) ? (list as { value?: string }[]).map((item) => item.value || '').filter(Boolean) : [];
  };

  const choicesOf = (field: Field): string[] => {
    if (!field.choices) return [];
    if (typeof field.choices === 'string') return valuesOf(field.choices);
    const fixed = [...field.choices];
    if (!field.moreChoices) return fixed;
    const more = Array.from(new Set(field.moreChoices.flatMap(valuesOf)))
      .filter((value) => !fixed.includes(value))
      .sort(field.sortMore);
    return [...fixed, ...more];
  };

  const genreName = (id: number) => {
    const genre = genres.find((item) => item.id === id);
    // マスタに無い id も黙って捨てず、あることが分かるように出す
    return genre ? genre.sub : `id ${id}（マスタに無し）`;
  };

  const renderGenre = (field: Field, id: string, readOnly: boolean, invalid: boolean) => {
    const ids = parseGenreIds(values.genre || '');
    if (readOnly) {
      return <TextInput id={id} value={ids.map(genreName).join('、')} readOnly />;
    }
    const setIds = (next: number[]) => onChange(field.key, next.join('_'));
    return (
      <>
        <Chips>
          {ids.length === 0 && <Placeholder>未選択</Placeholder>}
          {ids.map((genreId) => (
            <Chip key={genreId}>
              {genreName(genreId)}
              <ChipRemove
                type="button"
                aria-label={`${genreName(genreId)} を外す`}
                onClick={() => setIds(ids.filter((item) => item !== genreId))}
              >
                ×
              </ChipRemove>
            </Chip>
          ))}
        </Chips>
        <PickButton id={id} type="button" $invalid={invalid} onClick={() => setGenrePickerOpen(true)}>
          ジャンルを選択…
        </PickButton>
        <GenrePicker
          open={genrePickerOpen}
          genres={genres}
          selected={ids}
          onApply={setIds}
          onClose={() => setGenrePickerOpen(false)}
        />
      </>
    );
  };

  const renderControl = (field: Field) => {
    const id = `product-${field.key}`;
    const value = values[field.key] ?? '';
    const readOnly = !editable || (!!field.readOnly && !(newProduct && field.editableOnNew));
    const invalid = !!errors[field.key];
    const change = (next: string) => {
      update(field.key, next);
      // 売れた日を入れたら在庫を落とす（クライアント依頼）。日付を消したときは戻さない。
      // 戻すべき値（売れる前の quantity）が分からず、取り消しは「元に戻す」で足りるため
      if (field.key === 'sold_date' && next) {
        onChange('sales_status', 'Sold Out');
        onChange('quantity', '0');
      }
    };
    const listId = `${id}-choices`;

    switch (field.kind) {
      case 'genre':
        return renderGenre(field, id, readOnly, invalid);
      case 'textarea':
        return (
          <TextArea
            id={id}
            value={value}
            rows={3}
            readOnly={readOnly}
            $invalid={invalid}
            onChange={(e) => change(e.target.value)}
          />
        );
      case 'link':
        return (
          <InlineRow>
            <TextInput
              id={id}
              value={value}
              readOnly={readOnly}
              $invalid={invalid}
              onChange={(e) => change(e.target.value)}
            />
            {value && (
              <OpenLink href={value} target="_blank" rel="noreferrer">
                開く
              </OpenLink>
            )}
          </InlineRow>
        );
      case 'select': {
        if (readOnly) return <TextInput id={id} value={value} readOnly />;
        const choices = choicesOf(field);
        return (
          <SelectInput id={id} value={value} $invalid={invalid} onChange={(e) => change(e.target.value)}>
            <option value="">（未選択）</option>
            {/* 既存データに候補外の値が入っていても、消さずに見えるようにする */}
            {value && !choices.includes(value) && <option value={value}>{value}</option>}
            {choices.map((choice) => (
              <option key={choice} value={choice}>
                {choice}
              </option>
            ))}
          </SelectInput>
        );
      }
      case 'combo':
        return (
          <>
            <TextInput
              id={id}
              value={value}
              readOnly={readOnly}
              $invalid={invalid}
              list={readOnly ? undefined : listId}
              autoComplete="off"
              onChange={(e) => change(e.target.value)}
            />
            {!readOnly && (
              <datalist id={listId}>
                {choicesOf(field).map((choice) => (
                  <option key={choice} value={choice} />
                ))}
              </datalist>
            )}
          </>
        );
      case 'date':
        return (
          <TextInput
            id={id}
            type={readOnly ? 'text' : 'date'}
            value={value}
            readOnly={readOnly}
            $invalid={invalid}
            onChange={(e) => change(e.target.value)}
          />
        );
      default:
        return (
          <>
            <TextInput
              id={id}
              value={value}
              readOnly={readOnly}
              $invalid={invalid}
              type={field.kind === 'count' && !readOnly ? 'number' : 'text'}
              min={field.kind === 'count' ? 0 : undefined}
              step={field.kind === 'count' ? 1 : undefined}
              inputMode={
                field.kind === 'integer' || field.kind === 'count'
                  ? 'numeric'
                  : field.kind === 'decimal'
                    ? 'decimal'
                    : undefined
              }
              list={field.suggest && !readOnly ? listId : undefined}
              autoComplete={field.suggest ? 'off' : undefined}
              onChange={(e) => change(e.target.value)}
            />
            {field.suggest && !readOnly && <Suggestions id={listId} column={field.suggest} value={value} />}
          </>
        );
    }
  };

  // Discogs 読込で取り込んだ値のまま残っている項目。手で書き換えたり「元に戻す」で戻したりすると外れる
  const isImported = (key: string) => key in imported && (values[key] ?? '') === imported[key];

  const renderField = (field: Field) => (
    <FieldWrap key={field.key} $imported={editable && isImported(field.key)}>
      <FieldLabel htmlFor={`product-${field.key}`}>
        {field.key}
        {field.help && (
          <Help tabIndex={0} role="note" aria-label={field.help}>
            ?<FieldTip $align="left">{field.help}</FieldTip>
          </Help>
        )}
        {editable && (values[field.key] ?? '') !== (initialValues[field.key] ?? '') && <Changed>変更あり</Changed>}
        {editable && isImported(field.key) && <ImportedTag>Discogs から</ImportedTag>}
      </FieldLabel>
      {fieldActions[field.key] ? (
        <InlineRow>
          <ControlGrow>{renderControl(field)}</ControlGrow>
          {fieldActions[field.key]}
        </InlineRow>
      ) : (
        renderControl(field)
      )}
      {/* 閲覧のみの画面（本番）でも、操作のイメージを見てもらえるよう開けるようにする。反映はできない */}
      {field.templates && (
        <TemplateButton type="button" onClick={() => setTemplateTarget(field.templates || null)}>
          定型文から選ぶ…
        </TemplateButton>
      )}
      {editable && field.hint && <Hint>{field.hint}</Hint>}
      {fieldNotes[field.key]}
      {errors[field.key]?.map((message) => (
        <ErrorText key={message}>
          {field.key}
          {message}
        </ErrorText>
      ))}
    </FieldWrap>
  );

  return (
    <Columns>
      {COLUMNS.map((sections) => (
        <Column key={sections[0].title}>
          {sections.map((section) => {
            const SectionPanel = section.discogs ? DiscogsPanel : Panel;
            const fields = section.onlyFilled
              ? section.fields.filter((field) => initialValues[field.key])
              : section.fields;
            if (fields.length === 0) return null;
            return (
              <Fragment key={section.title}>
                <SectionPanel>
                  <PanelTitle>{section.title}</PanelTitle>
                  {section.note && <PanelNote>{section.note}</PanelNote>}
                  <Fields>
                    {fields.map((field) =>
                      field.key === 'discogs_release_id' ? (
                        <div key={field.key}>
                          <ReleaseIdRow>
                            {renderField(field)}
                            {/* 閲覧のみでも押せる（Discogs の値を見るだけ）。docs/03 の「Discogs 読込」 */}
                            <LoadButton
                              type="button"
                              disabled={!validReleaseId || discogsLoading}
                              title={validReleaseId ? 'Discogs から読み込む' : 'discogs_release_id を入れてください'}
                              onClick={loadDiscogs}
                            >
                              {discogsLoading ? '読込中…' : '読込'}
                            </LoadButton>
                            {editable && (
                              <LoadButton
                                type="button"
                                disabled={!discogsFilled || discogsLoading}
                                title="discogs_release_id 以外の「Discogs から取得」の項目を空にする"
                                onClick={clearDiscogs}
                              >
                                クリア
                              </LoadButton>
                            )}
                          </ReleaseIdRow>
                          {discogsResult &&
                            ('error' in discogsResult ? (
                              <LoadMessage $error>{discogsResult.error}</LoadMessage>
                            ) : (
                              <LoadMessage>
                                {/* ページを開くのは下の「Discogs のページ」に任せ、ここはどの盤を読んだかだけ出す */}
                                読み込みました: {discogsResult.release.title}
                              </LoadMessage>
                            ))}
                          {/* 取り込む値の元を確かめられるよう、商品ページと API の JSON へのリンクを出す */}
                          {validReleaseId && (
                            <ReleaseLinks>
                              <OpenLink
                                href={`https://www.discogs.com/release/${releaseId}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Discogs のページ
                              </OpenLink>
                              <OpenLink
                                // api.discogs.com を直接開くと、一部の release は認証が要ると断られるので、
                                // こちらの API がトークンを付けて取った JSON を開く
                                href={`${apiBaseUrl}/api/discogs/releases/${releaseId}/raw`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                API（JSON）
                              </OpenLink>
                            </ReleaseLinks>
                          )}
                        </div>
                      ) : (
                        renderField(field)
                      ),
                    )}
                  </Fields>
                </SectionPanel>
                {section.slot === 'status' && afterStatus}
              </Fragment>
            );
          })}
        </Column>
      ))}
      {discogsOpen && <DiscogsPreview releaseId={releaseId} current={values} onClose={() => setDiscogsOpen(false)} />}
      {templateTarget && (
        <DescriptionPicker
          open
          target={templateTarget}
          readOnly={!editable}
          jp={values[`${templateTarget}_description_jp`] || ''}
          en={values[`${templateTarget}_description_en`] || ''}
          onApply={({ jp, en }) => {
            onChange(`${templateTarget}_description_jp`, jp);
            onChange(`${templateTarget}_description_en`, en);
          }}
          onClose={() => setTemplateTarget(null)}
        />
      )}
    </Columns>
  );
};
