# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[7.0].define(version: 2026_12_23_120000) do
  create_table "description_templates", charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.string "target", null: false
    t.string "category", null: false
    t.text "jp", null: false
    t.text "en", null: false
    t.text "en_both"
    t.string "note"
    t.integer "position", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["target", "position"], name: "index_description_templates_on_target_and_position"
  end

  create_table "genres", id: :integer, charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.string "main", null: false
    t.string "sub", null: false
    t.text "yahoo_path", null: false
    t.string "tags"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "mercari_keywords"
    t.string "ebay_category"
    t.string "yahoo_auction_category"
  end

  create_table "products", primary_key: "SKU", id: :integer, default: nil, charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci", force: :cascade do |t|
    t.string "artist"
    t.string "title"
    t.string "label"
    t.string "country"
    t.string "number"
    t.integer "release_year"
    t.string "recoding_date"
    t.string "genre"
    t.string "format"
    t.string "pic_url"
    t.string "barcode"
    t.string "track_list"
    t.string "personnel"
    t.string "musical_instrument"
    t.string "item_condition"
    t.string "cover_grading"
    t.string "cover_description_en"
    t.string "cover_description_jp"
    t.string "mp3_A"
    t.string "mp3_B"
    t.string "record_description_jp"
    t.string "record_description_en"
    t.string "record_grading"
    t.integer "weight"
    t.integer "img_count"
    t.integer "price_jpy"
    t.float "price_usd"
    t.integer "discogs_release_id"
    t.bigint "discogs_listing_id"
    t.float "ebay_price"
    t.integer "ebay_id"
    t.integer "master_id"
    t.string "cost_price"
    t.string "buying_date"
    t.date "registration_date"
    t.integer "quantity"
    t.string "youtube_A"
    t.string "youtube_B"
    t.date "sold_date"
    t.string "sold_site"
    t.string "product_status"
    t.string "sales_status"
    t.string "ishii_memo"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.text "details"
    t.index ["discogs_release_id"], name: "index_products_on_discogs_release_id"
    t.index ["registration_date"], name: "index_products_on_registration_date"
    t.index ["sales_status"], name: "index_products_on_sales_status"
    t.index ["sold_date"], name: "index_products_on_sold_date"
    t.index ["sold_site"], name: "index_products_on_sold_site"
  end

end
