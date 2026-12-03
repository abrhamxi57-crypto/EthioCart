import { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal } from 'lucide-react';
import { api, CategoryDTO, ProductSummaryDTO } from '../lib/api';
import { ProductCard } from '../components/catalog/ProductCard';

export function CatalogPage() {
  const { slug: categoryParam } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const [keyword, setKeyword] = useState(searchParams.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState(categoryParam || searchParams.get('category') || 'all');
  const [sort, setSort] = useState(searchParams.get('sort') || 'featured');
  const [inStockOnly, setInStockOnly] = useState(searchParams.get('inStock') === 'true');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');

  useEffect(() => {
    if (categoryParam) {
      setSelectedCategory(categoryParam);
    }
  }, [categoryParam]);

  const { data: categoriesData } = useQuery<{ categories: CategoryDTO[] }>({
    queryKey: ['categories'],
    queryFn: async () => (await api.get('/categories')).data,
  });

  const { data: productsData, isLoading, isError } = useQuery<{
    products: ProductSummaryDTO[];
    pagination: { page: number; total: number; totalPages: number };
  }>({
    queryKey: ['catalog-products', keyword, selectedCategory, sort, inStockOnly, maxPrice],
    queryFn: async () => {
      const params: Record<string, string> = { sort };
      if (keyword.trim()) params.q = keyword.trim();
      if (selectedCategory && selectedCategory !== 'all') params.category = selectedCategory;
      if (inStockOnly) params.inStock = 'true';
      if (maxPrice) params.maxPrice = maxPrice;
      return (await api.get('/products', { params })).data;
    },
  });

  const categories = categoriesData?.categories || [];
  const products = productsData?.products || [];

  const handleCategoryClick = (catSlug: string) => {
    setSelectedCategory(catSlug);
    const next = new URLSearchParams(searchParams);
    if (catSlug === 'all') next.delete('category');
    else next.set('category', catSlug);
    setSearchParams(next);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[#E4E4E0]">
        <div>
          <p className="text-xs font-medium text-[#5A5D5A]">
            Reconstructed 3D Storefront · Authoritative Inventory
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-[#141514] mt-1">
            Product Catalog
          </h1>
        </div>
        <p className="text-sm text-[#5A5D5A] tabular-nums">
          {productsData?.pagination?.total ?? products.length} verified products
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Interactive Category Segmented Filter Buttons */}
        <div className="flex items-center gap-1 p-1 bg-[#EFEFEA] rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => handleCategoryClick('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-white text-[#141514] shadow-xs'
                : 'text-[#5A5D5A] hover:text-[#141514]'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleCategoryClick(cat.slug)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                selectedCategory === cat.slug
                  ? 'bg-white text-[#141514] shadow-xs'
                  : 'text-[#5A5D5A] hover:text-[#141514]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Search, Price, Availability, Sort */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-[#5A5D5A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Search name, brand, material…"
              className="pl-9 pr-3 py-2 text-sm bg-white border border-[#E4E4E0] rounded-lg w-full sm:w-64 focus:outline-none focus:border-[#1F4E46]"
            />
          </div>

          <select
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            aria-label="Maximum price"
            className="px-3 py-2 text-sm bg-white border border-[#E4E4E0] rounded-lg focus:outline-none focus:border-[#1F4E46]"
          >
            <option value="">Any Price</option>
            <option value="5000">Under 5,000 ETB</option>
            <option value="8000">Under 8,000 ETB</option>
            <option value="12000">Under 12,000 ETB</option>
          </select>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#141514] px-3 py-2 bg-white border border-[#E4E4E0] rounded-lg cursor-pointer">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="accent-[#1F4E46]"
            />
            <span>In Stock Only</span>
          </label>

          <div className="inline-flex items-center gap-1.5">
            <SlidersHorizontal className="w-4 h-4 text-[#5A5D5A]" />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort products"
              className="px-3 py-2 text-sm bg-white border border-[#E4E4E0] rounded-lg focus:outline-none focus:border-[#1F4E46]"
            >
              <option value="featured">Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="newest">Newest</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-7 py-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-96 rounded-xl bg-[#EFEFEA] animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <div className="py-16 text-center bg-white rounded-xl border border-[#E4E4E0]">
          <p className="text-sm font-medium text-[#141514]">Could not load products right now.</p>
          <p className="text-xs text-[#5A5D5A] mt-1">Please try refreshing the page.</p>
        </div>
      ) : products.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-xl border border-[#E4E4E0]">
          <p className="text-sm font-medium text-[#141514]">No matching products found</p>
          <p className="text-xs text-[#5A5D5A] mt-1">
            Try clearing your price limit or searching a broader keyword.
          </p>
          <button
            type="button"
            onClick={() => {
              setKeyword('');
              setSelectedCategory('all');
              setMaxPrice('');
              setInStockOnly(false);
            }}
            className="mt-4 px-4 py-2 rounded-lg bg-[#141514] text-white text-xs font-medium"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-7 py-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
