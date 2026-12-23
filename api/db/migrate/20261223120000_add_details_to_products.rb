# 商品の補足の文（クライアント依頼「新たな列 details を作り、文章が入っている場合は各テンプレの指定の場所に表示」）。
# DB にだけある列で、スプレッドシートの取込（spreadsheets_to_db_save）では触らない。
# 出品文のどこに出すかはクライアントに確認中（2026-12-23）。それまでは CSV には出さない
class AddDetailsToProducts < ActiveRecord::Migration[7.0]
  def change
    add_column :products, :details, :text
  end
end
