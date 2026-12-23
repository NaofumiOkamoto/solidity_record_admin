import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Csv } from './page/CsvCreate';
import { DescriptionTemplateList } from './page/DescriptionTemplateList';
import { GenreList } from './page/GenreList';
import { Layout } from './parts/Layout';
import { ProductForm } from './page/ProductForm';
import { ProductList } from './page/ProductList';
import { ProductNew } from './page/ProductNew';
import { Top } from './page/Top';

export const App = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Top />} />
        <Route path="/products" element={<ProductList />} />
        <Route path="/products/new" element={<ProductNew />} />
        <Route path="/products/:sku" element={<ProductForm />} />
        <Route path="/genres" element={<GenreList />} />
        <Route path="/description-templates" element={<DescriptionTemplateList />} />
        <Route
          path="/csv"
          element={
            <Layout>
              <Csv />
            </Layout>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}
