class CsvController < ApplicationController
  require 'csv'
  require 'fileutils'
  require 'discogs'

  # 以前は取込の前に ActionController::BadRequest を投げていた。同じく 400 で返す
  rescue_from Product::SheetHeaderError do |e|
    render plain: e.message, status: :bad_request
  end

  def index
    render :json => {id: 1}
  end

  def new
    Rails.logger.level = 1

    # 商品シートの取込（Product.import_from_sheet!）は、DB が正本の設定（PRODUCT_SAVE=true）なら省く
    Rails.logger.info('スプレットシート取得開始')
    label = GoogleApi::Spreadsheets.new.get_values(ENV['LABEL_SHEET'], ["label!A:B"])
    Rails.logger.info('スプシ取得完了')

    # ジャンルマスタは 2026-09 に DB へ移した（管理画面から編集する）。
    # 以前はここで GENRE_SHEET を読んでいた。復旧が必要なら rake genres:import。
    genre_map = Genre.csv_map

    label_map = {}
    label.values.each do |l|
      next if l[0] == 'label'
      puts l
      label_map[l[0]] = { label: l[0], tag: l[1] }
    end

    # スプレットシートの列を変更してもできるようにチャレンジしたが、
    # 絞り込みが難しいことに気づき断念
    # test = result.values.map.with_index do |r, i|
    #   next if i == 0
    #   hash = {}
    #   result.values[0].each.with_index do |v, i|
    #     hash[v] = r[i]
    #   end
    #   hash
    # end

    # productテーブルに一旦保存する（DB が正本の設定なら省く）
    Product.import_from_sheet!

    products = Product.new.csv_filter(params)

    if params[:platform] == 'discogs'
      discogs_update_listings
    end

    respond_to do |format|
      format.html
      format.csv do |csv|
        send_posts_csv(products, genre_map, label_map)
      end
    end
  end

  private

  def send_posts_csv(products, genre_map, label_map)
    platform = params[:platform]
    csv_data = CSV.generate do |csv|
      case platform
      when 'yahoo_auction'
        # productsからimg_countの最大値を取得
        max_img_count = products.map { |p| p['img_count'].to_i }.max
        header = self.send("#{platform}_header", max_img_count)
        csv << header
      else
        header = self.send("#{platform}_header")
        csv << header
      end
      products.each do |value|
        case platform
        when 'shopify'
          line = self.send("#{platform}_format", value, genre_map, label_map)
          line.each do |l|
            csv << l
          end
        when 'yahoo_auction'
          line = self.send("#{platform}_format", value, genre_map, label_map, max_img_count)
          csv << line
        else
          line = self.send("#{platform}_format", value, genre_map, label_map)
          csv << line
        end
      end
    end
    if File.exist?("./tmp/#{platform}_csv")
      FileUtils.rm_r("./tmp/#{platform}_csv")
    end
    Dir.mkdir("./tmp/#{platform}_csv")
    File.open("./tmp/#{platform}_csv/test.csv", 'w') do |file|
      file.write(csv_data)
    end
    if platform == 'yahoo'
      csv_data = to_shift_jis(csv_data)
    end

    send_data(csv_data, filename: "test.csv")
  end

end
