import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, CategoryDTO, formatMoney } from '../../lib/api';

export function AdminProductsPage() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [form, setForm] = useState({
    categoryId: 1,
    name: '',
    slug: '',
    skuPrefix: '',
    brand: 'EthioCart Artisan',
    shortDescription: '',
    description: '',
    priceDollars: '5500',
    materialsSummary: 'Handwoven Shemma Cotton, Silk Tibeb Thread',
    modelKey: 'habesha_kemis',
    initialStock: '10',
  });

  const { data: catData } = useQuery<{ categories: CategoryDTO[] }>({
    queryKey: ['categories'],
    queryFn: async () => (await api.get('/categories')).data,
  });

  const { data: prodData, isLoading } = useQuery({
    queryKey: ['admin-products-list'],
    queryFn: async () => (await api.get('/admin/products')).data,
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/admin/products', {
          categoryId: Number(form.categoryId || catData?.categories?.[0]?.id || 1),
          name: form.name,
          slug: form.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
          skuPrefix: form.skuPrefix.toUpperCase(),
          brand: form.brand,
          shortDescription: form.shortDescription,
          description: form.description,
          basePriceCents: Math.round(Number(form.priceDollars) * 100),
          materialsSummary: form.materialsSummary,
          modelKey: form.modelKey,
          initialStock: Number(form.initialStock) || 10,
        })
      ).data,
    onSuccess: (res) => {
      setShowCreate(false);
      setFeedback(
        `Created "${res.product.name}". Next: open Reconstruction Jobs to upload captures and publish a 3D model.`
      );
      setForm({
        ...form,
        name: '',
        slug: '',
        skuPrefix: '',
        shortDescription: '',
        description: '',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin-products-list'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Could not create product.';
      setFeedback(msg);
    },
  });

  const products = prodData?.products || [];
  const categories = catData?.categories || [];

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-[#E4E4E0] flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#5A5D5A]">Catalog & 3D Asset Linking</p>
          <h1 className="text-2xl font-bold tracking-tight text-[#141514] mt-1">Products</h1>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="px-4 py-2 rounded-lg bg-[#1F4E46] text-white text-xs font-medium hover:bg-[#173B35] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{showCreate ? 'Close Form' : 'Create Product'}</span>
        </button>
      </div>

      {feedback && (
        <div className="bg-[#F4F8F7] border border-[#1F4E46]/30 text-[#1F4E46] rounded-xl px-4 py-3 text-xs font-medium">
          {feedback}
        </div>
      )}

      {showCreate && (
        <form
          className="bg-white rounded-xl border border-[#E4E4E0] p-6 grid grid-cols-1 md:grid-cols-2 gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
        >
          <div>
            <label className="block text-xs font-medium text-[#5A5D5A] mb-1">Product Name</label>
            <input
              required
              minLength={3}
              value={form.name}
              onChange={(e) =>
                setForm({
                  ...form,
                  name: e.target.value,
                  slug: e.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-|-$/g, ''),
                })
              }
              placeholder="Apex Studio Preamp MK2"
              className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5A5D5A] mb-1">URL Slug</label>
            <input
              required
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
              placeholder="apex-studio-preamp-mk2"
              className="w-full px-3 py-2 text-sm font-mono border border-[#E4E4E0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5A5D5A] mb-1">Category</label>
            <select
              value={form.categoryId || categories[0]?.id || 1}
              onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg bg-white"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5A5D5A] mb-1">SKU Prefix</label>
              <input
                required
                value={form.skuPrefix}
                onChange={(e) => setForm({ ...form, skuPrefix: e.target.value })}
                placeholder="FW-APX"
                className="w-full px-3 py-2 text-sm font-mono border border-[#E4E4E0] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A5D5A] mb-1">
                Base Price (ETB)
              </label>
              <input
                required
                type="number"
                min={10}
                value={form.priceDollars}
                onChange={(e) => setForm({ ...form, priceDollars: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-[#E4E4E0] rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5A5D5A] mb-1">
              Base 3D Rig Template
            </label>
            <select
              value={form.modelKey}
              onChange={(e) => setForm({ ...form, modelKey: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg bg-white"
            >
              <option value="habesha_kemis">Women's Habesha Kemis (3D Model)</option>
              <option value="habesha_mens_kuta">Men's Kuta & Tunic (3D Model)</option>
              <option value="netela_shawl">Netela & Gabi Shawl (3D Model)</option>
              <option value="jebena_coffee_set">Jebena & Rekebot Coffee Set</option>
              <option value="mesob_basket">Harari Woven Mesob Table</option>
              <option value="kebero_drum">Wanza Wood Kebero Drum</option>
              <option value="monolith_monitor">Studio Monitor Chassis</option>
              <option value="aether_espresso">Espresso Thermal Instrument</option>
              <option value="helios_lamp">Articulated Drafting Luminaire</option>
              <option value="chronos_watch">Mechanical Chronograph</option>
              <option value="solis_chair">Bentwood Lounge Chair</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5A5D5A] mb-1">Initial Stock</label>
            <input
              type="number"
              min={0}
              value={form.initialStock}
              onChange={(e) => setForm({ ...form, initialStock: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-[#E4E4E0] rounded-lg"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#5A5D5A] mb-1">
              Short Description
            </label>
            <input
              required
              minLength={10}
              value={form.shortDescription}
              onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
              placeholder="Concise one-line hardware summary"
              className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#5A5D5A] mb-1">
              Full Technical Description
            </label>
            <textarea
              required
              minLength={10}
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Detailed materials, acoustic/mechanical specifications, and capture tolerances"
              className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
            />
          </div>
          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="px-5 py-2.5 rounded-lg bg-[#141514] text-white text-sm font-medium hover:bg-[#1F4E46]"
            >
              {createMutation.isPending ? 'Creating…' : 'Create Product Record'}
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="h-64 rounded-xl bg-[#EFEFEA] animate-pulse" />
      ) : (
        <div className="bg-white rounded-xl border border-[#E4E4E0] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E4E4E0] bg-[#FAFAF8] text-[#5A5D5A]">
              <tr>
                <th className="py-3 px-4 font-medium">Product</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Base Price</th>
                <th className="py-3 px-4 font-medium">3D Model State</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFEA]">
              {products.map(
                (p: {
                  id: number;
                  name: string;
                  slug: string;
                  skuPrefix: string;
                  categoryName: string;
                  basePriceCents: number;
                  publishedVersionId: number | null;
                }) => (
                  <tr key={p.id} className="hover:bg-[#FAFAF8]">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#141514]">{p.name}</p>
                      <p className="font-mono text-[#5A5D5A]">{p.skuPrefix}</p>
                    </td>
                    <td className="py-3 px-4 text-[#5A5D5A]">{p.categoryName}</td>
                    <td className="py-3 px-4 font-mono tabular-nums font-medium text-[#141514]">
                      {formatMoney(p.basePriceCents)}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {p.publishedVersionId ? (
                        <span className="text-[#1F4E46]">Published (#{p.publishedVersionId})</span>
                      ) : (
                        <span className="text-amber-700">Awaiting 3D Publish</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-3">
                      <Link
                        to={`/products/${p.slug}`}
                        className="text-[#1F4E46] font-medium hover:underline"
                      >
                        Storefront
                      </Link>
                      <Link
                        to="/admin/reconstruction"
                        className="text-[#141514] font-medium hover:underline"
                      >
                        Reconstruct
                      </Link>
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
