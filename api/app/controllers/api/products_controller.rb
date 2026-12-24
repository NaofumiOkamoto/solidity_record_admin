module Api
  # 商品一覧・検索（docs/02-product-list.md）と商品詳細（docs/03-product-detail.md）。
  # 更新（update）・登録（create）・一覧での在庫数と sold_site の変更（inventory）は、
  # 保存する設定（Product.save_enabled?）のときだけ DB に保存し、それ以外は入力チェックだけ行う。
  class ProductsController < ApplicationController
    # GET /api/products
    def index
      search = ProductSearch.new(params)

      render json: {
        products: search.records.as_json(only: ProductSearch::LIST_COLUMNS),
        meta: search.meta,
      }
    end

    # GET /api/products/:sku
    # 商品詳細（docs/03-product-detail.md）。
    # genre は id の連結なので、名前を出すためのジャンルも一緒に返す。
    # GET /api/genres は商品件数の集計を伴うため、詳細のたびには呼ばせない。
    def show
      product = find_product
      return render_not_found if product.nil?

      render json: {
        product: product.as_json(only: Product::DETAIL_COLUMNS),
        genres: Genre.where(id: product.genre_ids).order(:id).as_json(only: %w[id main sub]),
        same_release: product.same_release_products.as_json(only: Product::SAME_RELEASE_COLUMNS),
      }
    end

    # PATCH /api/products/:sku
    # 入力チェックをして、保存する設定（Product.save_enabled?。api/.env の PRODUCT_SAVE=true）のときだけ DB に保存する。
    # 保存したかは persisted で返す
    def update
      product = find_product
      return render_not_found if product.nil?

      product.assign_attributes(product_params)
      return render_errors(product) unless product.valid?(:admin_form)

      persisted = Product.save_enabled? && product.save(context: :admin_form)
      render json: { product: product.as_json(only: Product::DETAIL_COLUMNS), persisted: persisted }
    end

    # POST /api/products
    # 商品登録（docs/04-product-new.md）。update と同じく、保存する設定のときだけ DB に保存する。
    # SKU は登録でだけ受け取る。数字であること、中身の入った商品と重ならないことを確かめる。
    # SKU だけ振ってある空の行（シートの仮登録行）があれば、その行に入れる
    def create
      sku = params.require(:product)[:SKU].to_s.strip
      sku_errors = sku_errors(sku)
      product = (Product.find_by(SKU: sku.to_i) if sku_errors.empty?) || Product.new
      product.assign_attributes(product_params)
      product.valid?(:admin_form)
      sku_errors.each { |message| product.errors.add(:SKU, message) }
      return render_errors(product) if product.errors.any?

      product.SKU = sku.to_i
      persisted = Product.save_enabled? && product.save(context: :admin_form)
      render json: { product: product.as_json(only: Product::DETAIL_COLUMNS), persisted: persisted }
    end

    # PATCH /api/products/:sku/sku
    # SKU の変更（Product#change_sku）。保存しない設定では確かめるだけ（persisted: false）
    def change_sku
      product = find_product
      return render_not_found if product.nil?

      new_sku = product.change_sku(params[:new_sku])
      return render_errors(product) if new_sku.nil?

      render json: { sku: new_sku, persisted: Product.save_enabled? }
    end

    # GET /api/products/same_release?discogs_release_id=...&sku=...
    # 同じ discogs_release_id の商品（sku は除く）。商品登録・編集で「読込」を押したときに出す（2026-12-24）
    def same_release
      render json: {
        same_release: Product.same_release(params[:discogs_release_id], except_sku: params[:sku].presence&.to_i)
                             .as_json(only: Product::SAME_RELEASE_COLUMNS),
      }
    end

    # GET /api/products/kinds
    # 商品登録の9つのボタンと、それぞれの SKU の範囲・次の SKU の提案（ProductKind）
    def kinds
      render json: { kinds: ProductKind.as_json_list }
    end

    # GET /api/products/sku_status?sku=...
    # 商品登録で入れた SKU が使えるか。free（無い）/ placeholder（SKU だけ振ってある空の行）/ used（中身がある）
    def sku_status
      sku = params[:sku].to_s
      unless sku.match?(/\A[1-9]\d*\z/)
        return render json: { errors: { SKU: ['は数字で入力してください'] } }, status: :unprocessable_entity
      end

      product = Product.find_by(SKU: sku.to_i)
      used = product.present? && (product.artist.present? || product.title.present?)
      render json: {
        sku: sku.to_i,
        status: product.nil? ? 'free' : (used ? 'used' : 'placeholder'),
        product: used ? product.as_json(only: %w[artist title]) : nil,
      }
    end

    # PATCH /api/products/:sku/inventory
    # 一覧での在庫数・sold_site の変更（Product#update_inventory）。保存する設定のときだけ DB に保存する
    # （それでも次の CSV 出力でシートの値に戻る）。連動して変わった列も含めて返す
    def inventory
      product = find_product
      return render_not_found if product.nil?

      if product.update_inventory(params.require(:product).permit(:quantity, :sold_site).to_h.symbolize_keys)
        render json: { product: product.as_json(only: Product::INVENTORY_COLUMNS), persisted: Product.save_enabled? }
      else
        render_errors(product)
      end
    end

    # GET /api/products/suggestions?column=artist&q=...
    # 入力欄の候補（ProductSearch.suggestions）
    def suggestions
      render json: { values: ProductSearch.suggestions(params[:column].to_s, params[:q]) }
    end

    # GET /api/products/filter_options
    # 検索フォームのプルダウンの選択肢を実データから返す
    def filter_options
      render json: ProductSearch.filter_options
    end

    private

    # "abc" を to_i すると 0 になり SKU=0 を引いてしまうので、数字以外は最初から見つからない扱い
    def find_product
      Product.find_by(SKU: params[:sku]) if params[:sku].match?(/\A\d+\z/)
    end

    def sku_errors(sku)
      return ['を入力してください'] if sku.blank?
      return ['は数字で入力してください'] unless sku.match?(/\A[1-9]\d*\z/)
      return ['はすでに使われています'] if ProductKind.filled.exists?(SKU: sku.to_i)

      []
    end

    def render_errors(product)
      render json: { errors: product.errors.to_hash }, status: :unprocessable_entity
    end

    def render_not_found
      render json: { errors: { SKU: ['が見つかりません'] } }, status: :not_found
    end

    def product_params
      params.require(:product).permit(*Product::EDITABLE_COLUMNS)
    end
  end
end
