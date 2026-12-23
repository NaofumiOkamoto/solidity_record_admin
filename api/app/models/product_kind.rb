# 商品登録（docs/04-product-new.md）の9つのボタン（クライアント依頼・2026-11 の依頼ドキュメント）。
#
# SKU は種類ごとに範囲が決まっている。1つ目の範囲を使い切ったら2つ目の範囲で続ける
# （「Used 7"」が 299999 を超えると「New 7"」の 300000 と重なるため）。
# item_condition と format は押したボタンで最初から入れる。CD と Other の format は決まりが無いので空
# （CD は format の選択肢にも weight の決まりにも無い。2026-12-22 にクライアントへ確認することにした）。
class ProductKind
  Kind = Struct.new(:key, :label, :item_condition, :format, :ranges, keyword_init: true)

  KINDS = [
    Kind.new(key: 'used_lp', label: 'Used LP', item_condition: 'Used', format: 'LP',
             ranges: [1..99_999, 900_000..999_999]),
    Kind.new(key: 'new_lp', label: 'New LP', item_condition: 'New', format: 'LP',
             ranges: [100_000..199_999, 1_000_000..1_099_999]),
    Kind.new(key: 'used_7', label: 'Used 7"', item_condition: 'Used', format: '7 inch',
             ranges: [200_000..299_999, 1_100_000..1_199_999]),
    Kind.new(key: 'new_7', label: 'New 7"', item_condition: 'New', format: '7 inch',
             ranges: [300_000..399_999, 1_200_000..1_299_999]),
    Kind.new(key: 'used_12', label: 'Used 10", 12"', item_condition: 'Used', format: '12 inch',
             ranges: [400_000..499_999, 1_300_000..1_399_999]),
    Kind.new(key: 'new_12', label: 'New 10", 12"', item_condition: 'New', format: '12 inch',
             ranges: [500_000..599_999, 1_400_000..1_499_999]),
    Kind.new(key: 'used_cd', label: 'Used CD', item_condition: 'Used', format: '',
             ranges: [600_000..699_999, 1_500_000..1_599_999]),
    Kind.new(key: 'new_cd', label: 'New CD', item_condition: 'New', format: '',
             ranges: [700_000..799_999, 1_600_000..1_699_999]),
    Kind.new(key: 'other', label: 'Other', item_condition: '', format: '',
             ranges: [800_000..899_999, 1_700_000..1_799_999]),
  ].freeze

  def self.find(key)
    KINDS.find { |kind| kind.key == key }
  end

  # 中身の入った商品。SKU だけ先に振ってある空の行（シートの仮登録行）は使っていない扱いにする。
  # 一覧（ProductSearch#exclude_empty_records）と同じ条件
  def self.filled
    Product.where("COALESCE(artist, '') <> '' OR COALESCE(title, '') <> ''")
  end

  # 次の SKU の提案。範囲の中で中身の入った SKU の最大 +1（無ければ範囲の先頭）。
  # 1つ目の範囲を使い切っていれば2つ目へ。どちらも使い切っていれば nil。
  # DB は CSV 出力のときにしかシートと同じにならないので、シートに後から足した行とは重なりうる（画面で手直しできる）
  def self.next_sku(kind)
    kind.ranges.each do |range|
      max = filled.where(SKU: range).maximum(:SKU)
      candidate = max ? max + 1 : range.begin
      return candidate if range.cover?(candidate)
    end
    nil
  end

  def self.as_json_list
    KINDS.map do |kind|
      {
        key: kind.key,
        label: kind.label,
        item_condition: kind.item_condition,
        format: kind.format,
        ranges: kind.ranges.map { |range| [range.begin, range.end] },
        next_sku: next_sku(kind),
      }
    end
  end
end
