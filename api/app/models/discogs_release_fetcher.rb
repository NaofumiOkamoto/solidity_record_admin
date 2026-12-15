require 'net/http'

# Discogs API から release を1件取る（商品詳細の「読込」。docs/03-product-detail.md）。
# トークンは既存の出品まわりと同じ DISCOGS_USER_TOKEN。認証済みで 60 回/分まで（手で押すぶんには問題にならない）。
class DiscogsReleaseFetcher
  ENDPOINT = 'https://api.discogs.com/releases/%<id>d'.freeze
  TIMEOUT = 15

  # 画面にそのまま出すメッセージを持つ
  class Error < StandardError; end
  class NotFound < Error; end

  def fetch(release_id)
    uri = URI(format(ENDPOINT, id: release_id))
    request = Net::HTTP::Get.new(uri)
    request['Authorization'] = "Discogs token=#{ENV['DISCOGS_USER_TOKEN']}" if ENV['DISCOGS_USER_TOKEN'].present?
    request['User-Agent'] = 'SolidityRecordsAdmin/1.0'

    response = Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: TIMEOUT, read_timeout: TIMEOUT) do |http|
      http.request(request)
    end

    case response
    when Net::HTTPSuccess then JSON.parse(response.body)
    when Net::HTTPNotFound then raise NotFound, "Discogs に release #{release_id} が見つかりません"
    when Net::HTTPTooManyRequests then raise Error, 'Discogs の回数制限に達しました。1分ほど待ってから再度お試しください'
    else
      Rails.logger.warn("[DiscogsReleaseFetcher] #{release_id} #{response.code} #{response.body.to_s.truncate(300)}")
      raise Error, 'Discogs から取得できませんでした。時間をおいて再度お試しください'
    end
  rescue Net::OpenTimeout, Net::ReadTimeout, SocketError, SystemCallError, OpenSSL::SSL::SSLError => e
    Rails.logger.warn("[DiscogsReleaseFetcher] #{release_id} #{e.class}: #{e.message}")
    raise Error, 'Discogs に接続できませんでした。時間をおいて再度お試しください'
  end
end
