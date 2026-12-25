require_relative "boot"

require "rails/all"

# Require the gems listed in Gemfile, including any gems
# you've limited to :test, :development, or :production.
Bundler.require(*Rails.groups)

module Api
  class Application < Rails::Application
    # Initialize configuration defaults for originally generated Rails version.
    config.load_defaults 7.0

    # Configuration for the application, engines, and railties goes here.
    #
    # These settings can be overridden in specific environments using the files
    # in config/environments, which are processed later.
    #
    # 日付は日本時間で扱う（Date.current など）。未設定だと UTC になり、日本時間の 0〜9 時に「今日」が前の日になる
    # （一覧で在庫数を 0 にしたときの sold_date が前日になっていた。2026-12-25）。DB に入る時刻は UTC のまま
    config.time_zone = "Tokyo"
    # config.eager_load_paths << Rails.root.join("extras")

    # Only loads a smaller set of middleware suitable for API only apps.
    # Middleware like session, flash, cookies can be added back manually.
    # Skip views, helpers and assets when generating a new resource.
    config.api_only = true

    # API が返すバリデーションエラーをそのまま画面に出すため、日本語にしておく
    config.i18n.default_locale = :ja
    config.paths.add "lib", eager_load: true # 適当な場所に追記
    # config.autoload_paths += Dir.glob("#{config.root}/app/lib")
  end
end
