Rails.application.routes.draw do
  # Define your application routes per the DSL in https://guides.rubyonrails.org/routing.html

  # Defines the root path route ("/")
  # root "articles#index"

  get 'csv', to: 'csv#index'
  get 'csv/new', to: 'csv#new'
  get 'delete_product_csv/new', to: 'delete_product_csv#new'

  namespace :api do
    resources :products, only: %i[index show create update], param: :sku do
      collection do
        get :filter_options
        get :suggestions
        get :kinds
        get :sku_status
        get :same_release
      end
      member do
        patch :inventory
        patch :sku, action: :change_sku
      end
    end
    get 'settings', to: 'settings#show'
    resources :genres, only: %i[index create update destroy]
    get 'discogs/releases/:id', to: 'discogs#release'
    get 'discogs/releases/:id/raw', to: 'discogs#raw'
    resources :description_templates, only: %i[index create update destroy] do
      collection do
        post :translate
      end
    end
  end
end
