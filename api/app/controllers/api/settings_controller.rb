module Api
  # 画面の出し分けに使う設定。
  # product_save: 管理画面からの変更を DB に保存するか（Product.save_enabled?）。画面の注意書きを切り替える
  class SettingsController < ApplicationController
    # GET /api/settings
    def show
      render json: { product_save: Product.save_enabled? }
    end
  end
end
