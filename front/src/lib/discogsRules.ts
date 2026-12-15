// 「Discogs から取得」の各項目の「?」に出す説明（docs/90-field-reference.md の「Discogs 読込のマッピング」）。
// 変換の実装は API の DiscogsReleaseMapper（api/app/models/discogs_release_mapper.rb）。
// **ルールを変えたら、ここの説明も合わせて直す。**

export const DISCOGS_FIELD_HELP: { [key: string]: string } = {
  discogs_release_id: [
    '「読込」で使う Discogs の release の番号です。',
    'Discogs のページの URL（discogs.com/release/○○）の数字です。',
  ].join('\n'),
  artist: [
    'Discogs のアーティスト名。複数のときは Discogs のつなぎ方（And・&・with など）でつなぎ、A面とB面で違うときは「A / B」。',
    '先頭の「The」、名前の後ろの「*」と「(2)」などの数字、「"」は省きます。',
    '例: The Beatles → Beatles',
    '例: Mary Jones (2) / The Concords (6) → Mary Jones / Concords',
  ].join('\n'),
  title: [
    '7 inch・10 inch・12 inch：A面とB面（AA面）の最初の曲を「A面の曲 / B面の曲」。',
    '同じ曲の別バージョンは、2つ目の曲名を省きます。',
    '例: Cold Blooded / (Instrumental)、The Payback Part I / Part II',
    '全く同じ曲名なら省きません（Reckless (Edit) / Reckless (Edit)）。',
    'B面が無い盤は、A面の最初の2曲を使います。',
    'LP 系：Discogs のタイトル。日本盤の「= 日本語訳」は省きます。',
  ].join('\n'),
  label: [
    'Discogs の1つ目のレーベル。',
    '先頭の「The」と、末尾の Records・Record・Recordings・Recording・Sounds・Company・Corporation・Group を省きます。',
    '例: Mar-V-Lus Records → Mar-V-Lus',
  ].join('\n'),
  country: 'Discogs の国をそのまま入れます。',
  number: ['Discogs の1つ目のレーベルの品番（Cat#）。先頭がレーベル名なら省きます。', '例: RCA-6274 → 6274'].join('\n'),
  release_year: 'Discogs の発売年。不明（0）なら空にします。',
  format: [
    'Discogs の形式から判断します。',
    '7" → 7 inch、10" → 10 inch、12" → 12 inch、LP → LP、Gatefold → Gatefold LP、2 x Vinyl → 2 LP、3 x Vinyl → 3 LP、Laserdisc → Laserdisc。',
    '判断できなければ空にします。',
  ].join('\n'),
};
