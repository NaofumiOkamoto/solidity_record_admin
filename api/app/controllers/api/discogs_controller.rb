module Api
  # 商品詳細の「読込」（docs/03-product-detail.md の「Discogs 読込」）。
  # Discogs の release を取り、クライアントのルールで入力欄の値に変換して返す（DiscogsReleaseMapper）。保存はしない
  class DiscogsController < ApplicationController
    # GET /api/discogs/releases/:id
    def release
      return render_invalid_id unless valid_id?

      release = DiscogsReleaseFetcher.new.fetch(params[:id].to_i)
      render json: {
        values: DiscogsReleaseMapper.new(release).to_h,
        # 画面で「どの盤から取ったか」を見せる
        release: { id: release['id'], title: release['title'], uri: release['uri'] },
      }
    rescue DiscogsReleaseFetcher::NotFound => e
      render json: { errors: [e.message] }, status: :not_found
    rescue DiscogsReleaseFetcher::Error => e
      render json: { errors: [e.message] }, status: :bad_gateway
    end

    # GET /api/discogs/releases/:id/raw
    # Discogs の release の JSON をそのまま返す（商品詳細の「API（JSON）」リンク）。
    # Discogs は一部の release を認証無しでは返さない（"You must authenticate to access this resource."）ため、
    # ブラウザから api.discogs.com を直接開かせず、ここでトークンを付けて取る。トークンは返さない
    def raw
      return render_invalid_id unless valid_id?

      render json: DiscogsReleaseFetcher.new.fetch(params[:id].to_i)
    rescue DiscogsReleaseFetcher::NotFound => e
      render json: { errors: [e.message] }, status: :not_found
    rescue DiscogsReleaseFetcher::Error => e
      render json: { errors: [e.message] }, status: :bad_gateway
    end

    private

    def valid_id?
      params[:id].to_s.match?(/\A[1-9]\d*\z/)
    end

    def render_invalid_id
      render json: { errors: ['discogs_release_id を数字で入力してください'] }, status: :unprocessable_entity
    end
  end
end
