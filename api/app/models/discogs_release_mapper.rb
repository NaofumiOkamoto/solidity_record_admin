# Discogs の release（API の JSON）を、商品の入力欄の値に変換する（docs/03-product-detail.md の「Discogs 読込」）。
# 変換のルールはクライアント依頼（2026-12 の依頼ドキュメント「discogs からの取得」）による。
#
#   artist        "The"・"*"（盤の表記）・"(2)"（同名の区別）・引用符を省く。複数のアーティストは Discogs の join でつなぐ
#   title         7"・10"・12" は A面と B面の曲名を「A / B」に。同じ曲の別バージョンは「曲名 / (Instrumental)」の形に縮める。
#                 LP 系は release のタイトル（日本盤の「= 日本語訳」は省く）
#   label         "The" と末尾の Records などを省く（LABEL_SUFFIXES）
#   number        品番の先頭がレーベル名なら省く（RCA-6274 → 6274）
#   country / release_year  そのまま（year が 0 なら空）
#   format        7" → 7 inch、2 x Vinyl → 2 LP、Gatefold → Gatefold LP など。判断できなければ空
class DiscogsReleaseMapper
  # label の末尾から省く語。クライアントから「思い付く範囲なので追加あるかも」とのこと。足すときはここに
  LABEL_SUFFIXES = %w[Records Record Recordings Recording Sounds Company Corporation Group].freeze

  # 曲名の後ろに付いて、同じ曲の別バージョンを表す語（The Payback Part I / Part II）
  VERSION_WORDS = %w[Part Pt Pt.].freeze

  # 一覧の format のプルダウン（docs/90）。SINGLE_FORMATS は A面・B面の曲名から title を作る
  SINGLE_FORMATS = ['7 inch', '10 inch', '12 inch'].freeze

  def initialize(release)
    @release = release
  end

  def to_h
    {
      artist: artist,
      title: title,
      label: label,
      number: number,
      country: @release['country'].presence,
      release_year: @release['year'].to_i.positive? ? @release['year'].to_i : nil,
      format: format,
    }
  end

  # 先頭の "The" は、全体の先頭と、A面・B面でアーティストが違うとき（"/" でつなぐ）のそれぞれの先頭だけ省く。
  # 「Frankie Valli And The Four Seasons」の途中の The は残す
  def artist
    joined = join_artists(@release['artists'])
    joined&.split(' / ')&.map { |part| strip_leading_the(part) }&.join(' / ')
  end

  def label
    name = clean_label(first_label&.dig('name'))
    name.presence
  end

  # 品番の先頭がレーベル名（省く前・省いた後のどちらか）と同じなら、区切り（空白・- ・ .）ごと省く
  def number
    catno = first_label&.dig('catno').to_s.strip
    return nil if catno.blank? || catno.casecmp?('none')

    names = [strip_disambiguation(first_label['name'].to_s), label.to_s].reject(&:blank?).uniq
    names.each do |name|
      stripped = catno.sub(/\A#{Regexp.escape(name)}[\s\-.]+/i, '')
      return stripped if stripped != catno && stripped.present?
    end
    catno
  end

  def format
    vinyl = Array(@release['formats']).find { |f| f['name'] == 'Vinyl' }
    return 'Laserdisc' if vinyl.nil? && Array(@release['formats']).any? { |f| f['name'] == 'Laserdisc' }
    return nil if vinyl.nil?

    descriptions = Array(vinyl['descriptions'])
    qty = vinyl['qty'].to_i
    gatefold = vinyl['text'].to_s.match?(/gatefold/i) || descriptions.any? { |d| d.match?(/gatefold/i) }

    if descriptions.include?('LP')
      return "#{qty} LP" if qty.between?(2, 3)
      return 'Gatefold LP' if gatefold

      return 'LP'
    end
    return '7 inch' if descriptions.include?('7"')
    return '10 inch' if descriptions.include?('10"')
    return '12 inch' if descriptions.include?('12"')

    nil
  end

  def title
    return single_title if SINGLE_FORMATS.include?(format)

    # LP 系は release のタイトル。日本盤は「A Love Supreme = 至上の愛」のように訳が付くので省く
    @release['title'].to_s.split(/\s+=\s+/).first.to_s.strip.presence
  end

  private

  def first_label
    Array(@release['labels']).first
  end

  # 7" などは A面と B面（AA面）の最初の曲。面が1つしか無ければ（A1・A2 だけ）最初の2曲
  def single_title
    tracks = Array(@release['tracklist']).select { |t| t['type_'].in?([nil, 'track']) && t['title'].present? }
    return @release['title'].presence if tracks.size < 2

    by_side = tracks.group_by { |t| t['position'].to_s[/\A[A-Za-z]+/].to_s.upcase }
    a, b = by_side.size >= 2 ? by_side.values.first(2).map(&:first) : tracks.first(2)
    "#{a['title'].strip} / #{shorten_second(a['title'].strip, b['title'].strip)}"
  end

  # 同じ曲の別バージョンなら、2つ目から曲名を省く。
  #   Cold Blooded / Cold Blooded (Instrumental)         → (Instrumental)
  #   Let's Clean Up The Ghetto (Vocal) / ... (Instrumental) → (Instrumental)
  #   The Payback Part I / The Payback Part II           → Part II
  # 全く同じ（Reckless (Edit) / Reckless (Edit)）や、残りが空になる（Drop It On The One (Radio Edit) / Drop It On The One）
  # 場合は省かない。たまたま先頭の語が同じだけ（I Miss Her / I Need You）の場合も省かない
  def shorten_second(first, second)
    return second if first == second

    a = first.split
    b = second.split
    common = a.zip(b).take_while { |x, y| x == y }.size
    common -= 1 while common.positive? && VERSION_WORDS.include?(a[common - 1])
    return second if common.zero?

    rest_a = a.drop(common).join(' ')
    rest_b = b.drop(common).join(' ')
    return second if rest_b.empty?
    return second unless version_part?(rest_a) && version_part?(rest_b)

    rest_b
  end

  # 曲名の後ろに付くバージョン表記か（空・括弧書き・Part ○）
  def version_part?(text)
    text.empty? || text.match?(/\A\(.*\)\z/) || text.match?(/\A(?:#{VERSION_WORDS.map { |w| Regexp.escape(w) }.join('|')})\s/)
  end

  # Discogs の artists[] を join（"And" "/" "with" "&" など）でつなぐ。区切りが "/" や "," のときは前に空白を入れない
  def join_artists(artists)
    list = Array(artists)
    return nil if list.empty?

    list.each_with_index.map do |artist, index|
      name = clean_artist(display_name(artist))
      join = artist['join'].to_s.strip
      next name if index == list.size - 1 || join.empty?

      join == ',' ? "#{name}, " : "#{name} #{join} "
    end.join.strip.presence
  end

  # 盤に印刷された表記（anv。Discogs のページでは名前の後ろに * が付く）があればそれを使う。
  # ただし日本盤などで日本語の表記のときは正式名を使う
  def display_name(artist)
    anv = artist['anv'].to_s.strip
    anv.present? && anv.ascii_only? ? anv : artist['name'].to_s
  end

  def clean_artist(name)
    strip_disambiguation(name).delete('"“”').delete('*').squeeze(' ').strip
  end

  def clean_label(name)
    return '' if name.blank?

    label = strip_leading_the(strip_disambiguation(name))
    # 「The Flying Record Company」のように複数付いていることがあるので、無くなるまで省く
    loop do
      stripped = label.sub(/\s+(?:#{LABEL_SUFFIXES.join('|')})\z/i, '')
      break if stripped == label || stripped.blank?

      label = stripped
    end
    label.strip
  end

  # 「Mary Jones (2)」の (2) は Discogs が同名のアーティストを区別する番号
  def strip_disambiguation(name)
    name.to_s.sub(/\s*\(\d+\)\z/, '').strip
  end

  def strip_leading_the(name)
    name.sub(/\AThe\s+/i, '')
  end
end
