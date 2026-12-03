import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Heart,
  Check,
  Box,
  Image as ImageIcon,
  Smartphone,
  Star,
  ChevronRight,
} from 'lucide-react';
import { api, formatBytes, formatMoney, ProductDetailDTO } from '../lib/api';
import { Product3DViewer } from '../components/three/Product3DViewer';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  const { addToCart } = useCart();
  const { profile, authError, signInWithGoogle } = useAuth();

  const [viewMode, setViewMode] = useState<'3d' | 'gallery'>('3d');
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [cartFeedback, setCartFeedback] = useState<string | null>(null);
  const [wishlistSaved, setWishlistSaved] = useState(false);
  const [arModalOpen, setArModalOpen] = useState(false);

  // Review form state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery<{ product: ProductDetailDTO }>({
    queryKey: ['product-detail', slug],
    queryFn: async () => (await api.get(`/products/${slug}`)).data,
    enabled: Boolean(slug),
  });

  const product = data?.product;

  useEffect(() => {
    if (product?.variants?.length) {
      const def = product.variants.find((v) => v.isDefault) || product.variants[0];
      setSelectedVariantId(def.id);
      setQuantity(1);
    }
  }, [product?.id]);

  const activeVariant =
    product?.variants.find((v) => v.id === selectedVariantId) || product?.variants[0] || null;

  const handleAddToCart = async () => {
    if (!product || !activeVariant) return;
    setAdding(true);
    setCartFeedback(null);
    try {
      await addToCart({
        productId: product.id,
        variantId: activeVariant.id,
        quantity,
        configuration: {
          color: activeVariant.colorName,
          material: activeVariant.material,
          size: activeVariant.size,
          sku: activeVariant.sku,
        },
      });
      setCartFeedback('Added to bag');
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Could not add item to bag.';
      setCartFeedback(message);
    } finally {
      setAdding(false);
    }
  };

  const handleWishlistToggle = async () => {
    if (!product) return;
    if (!profile) {
      await signInWithGoogle();
      return;
    }
    const { data: res } = await api.post('/wishlist/toggle', {
      productId: product.id,
      variantId: activeVariant?.id,
    });
    setWishlistSaved(Boolean(res.saved));
  };

  const reviewMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post(`/products/${slug}/reviews`, {
          rating: reviewRating,
          title: reviewTitle,
          comment: reviewComment,
        })
      ).data,
    onSuccess: () => {
      setReviewTitle('');
      setReviewComment('');
      setReviewMessage('Review published.');
      void queryClient.invalidateQueries({ queryKey: ['product-detail', slug] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Could not submit review.';
      setReviewMessage(msg);
    },
  });

  if (isLoading) {
    return (
      <div className="max-w-[1360px] mx-auto px-6 py-12">
        <div className="h-[560px] rounded-xl bg-[#EFEFEA] animate-pulse" />
      </div>
    );
  }

  if (isError || !product || !activeVariant) {
    return (
      <div className="max-w-[1360px] mx-auto px-6 py-20 text-center">
        <h1 className="text-2xl font-bold text-[#141514]">Product not found</h1>
        <Link
          to="/products"
          className="inline-block mt-4 px-4 py-2 rounded-lg bg-[#141514] text-white text-sm font-medium"
        >
          Return to Catalog
        </Link>
      </div>
    );
  }

  const publishedVer = product.asset3d?.publishedVersion;

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#5A5D5A] mb-6">
        <Link to="/" className="hover:text-[#141514]">
          Home
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link to={`/categories/${product.categorySlug}`} className="hover:text-[#141514]">
          {product.categoryName}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-[#141514] font-medium">{product.name}</span>
      </nav>

      {/* Main Inspection Grid: Sticky 3D Viewer Left + Contiguous Purchase Module Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Interactive 3D Inspector + Fallback 2D Gallery Switcher */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="inline-flex items-center p-1 bg-[#EFEFEA] rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  viewMode === '3d'
                    ? 'bg-white text-[#141514] shadow-xs'
                    : 'text-[#5A5D5A] hover:text-[#141514]'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>Interactive 3D Inspector</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  viewMode === 'gallery'
                    ? 'bg-white text-[#141514] shadow-xs'
                    : 'text-[#5A5D5A] hover:text-[#141514]'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Studio Photography</span>
              </button>
            </div>

            {product.asset3d?.arReady && (
              <button
                type="button"
                onClick={() => setArModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F4E46] hover:underline cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>AR-Ready Asset Info</span>
              </button>
            )}
          </div>

          {viewMode === '3d' && publishedVer ? (
            <Product3DViewer
              modelKey={product.modelKey}
              productName={product.name}
              variantConfig={activeVariant.configJson}
              hotspots={product.hotspots}
              dimensions={product.dimensionsJson}
              defaultCamera={product.asset3d?.defaultCamera}
              fallbackImageUrl={product.images[0]?.url}
              glbUrl={publishedVer.glbUrl}
              heightClass="h-[460px] lg:h-[580px]"
            />
          ) : (
            <div className="rounded-xl border border-[#E4E4E0] bg-white overflow-hidden">
              <img
                src={product.images[0]?.url}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="w-full h-[460px] lg:h-[580px] object-cover"
              />
            </div>
          )}

          {/* Published 3D Asset Provenance Bar */}
          {publishedVer && (
            <div className="bg-white rounded-xl border border-[#E4E4E0] px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div>
                <p className="font-semibold text-[#141514]">
                  Published 3D Model · Version {publishedVer.versionNumber} ({publishedVer.label})
                </p>
                <p className="text-[#5A5D5A] mt-0.5 font-mono tabular-nums">
                  LOD0 {publishedVer.polyCountLod0.toLocaleString()} tris · LOD1{' '}
                  {publishedVer.polyCountLod1.toLocaleString()} tris · LOD2{' '}
                  {publishedVer.polyCountLod2.toLocaleString()} tris · {formatBytes(publishedVer.fileSizeBytes)}
                </p>
              </div>
              <div className="text-right text-[#5A5D5A] font-mono">
                {publishedVer.textureResolution} · Normals Verified
              </div>
            </div>
          )}
        </div>

        {/* Right: Contiguous Purchase & Customization Module */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#E4E4E0] p-7 lg:sticky lg:top-24">
          <p className="text-xs text-[#5A5D5A]">
            {product.brand} · {product.categoryName} · SKU {activeVariant.sku}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#141514] mt-1.5">
            {product.name}
          </h1>

          <div className="mt-4 flex items-baseline justify-between gap-4 pb-5 border-b border-[#E4E4E0]">
            <span className="text-2xl font-bold font-mono tabular-nums text-[#141514]">
              {formatMoney(activeVariant.priceCents)}
            </span>
            <span
              className={`text-xs font-medium tabular-nums ${
                activeVariant.availableStock > 0 ? 'text-[#1F4E46]' : 'text-red-700'
              }`}
            >
              {activeVariant.availableStock > 0
                ? `${activeVariant.availableStock} units available for dispatch`
                : 'Currently out of stock'}
            </span>
          </div>

          <p className="text-sm text-[#5A5D5A] leading-relaxed mt-5">
            {product.description}
          </p>

          {/* Interactive 3D Variant Selector */}
          <div className="mt-6">
            <div className="flex items-center justify-between text-xs mb-2.5">
              <span className="font-semibold text-[#141514]">Finish & Configuration</span>
              <span className="text-[#5A5D5A]">
                {activeVariant.colorName} · {activeVariant.material} · {activeVariant.size}
              </span>
            </div>

            <div className="space-y-2">
              {product.variants.map((v) => {
                const selected = v.id === activeVariant.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`w-full text-left px-4 py-3 rounded-lg border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#1F4E46] bg-[#F4F8F7]'
                        : 'border-[#E4E4E0] bg-white hover:border-[#141514]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-5 h-5 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: v.colorHex }}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#141514] truncate">{v.name}</p>
                        <p className="text-xs text-[#5A5D5A]">
                          {v.material} · {v.size} · {v.availableStock} in stock
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold font-mono tabular-nums text-[#141514] shrink-0">
                      {formatMoney(v.priceCents)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity + Primary Add to Bag CTA */}
          <div className="mt-6 flex items-center gap-3">
            <div className="flex items-center border border-[#E4E4E0] rounded-lg">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="px-3 py-2.5 text-sm font-medium hover:bg-[#F5F5F2]"
                aria-label="Decrease quantity"
              >
                −
              </button>
              <span className="px-3 text-sm font-mono tabular-nums">{quantity}</span>
              <button
                type="button"
                disabled={quantity >= activeVariant.availableStock}
                onClick={() => setQuantity((q) => Math.min(activeVariant.availableStock, q + 1))}
                className="px-3 py-2.5 text-sm font-medium hover:bg-[#F5F5F2] disabled:opacity-40"
                aria-label="Increase quantity"
              >
                +
              </button>
            </div>

            <button
              type="button"
              disabled={adding || activeVariant.availableStock <= 0}
              onClick={() => void handleAddToCart()}
              className="flex-1 px-5 py-3 rounded-lg bg-[#1F4E46] text-white text-sm font-medium hover:bg-[#173B35] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {adding
                ? 'Updating Bag…'
                : activeVariant.availableStock <= 0
                  ? 'Out of Stock'
                  : `Add to Bag — ${formatMoney(activeVariant.priceCents * quantity)}`}
            </button>

            <button
              type="button"
              onClick={() => void handleWishlistToggle()}
              aria-label="Save to wishlist"
              className={`p-3 rounded-lg border transition-colors cursor-pointer ${
                wishlistSaved
                  ? 'border-[#1F4E46] bg-[#F4F8F7] text-[#1F4E46]'
                  : 'border-[#E4E4E0] text-[#5A5D5A] hover:text-[#141514]'
              }`}
            >
              <Heart className={`w-5 h-5 ${wishlistSaved ? 'fill-current' : ''}`} />
            </button>
          </div>

          {cartFeedback && (
            <p className="text-xs text-[#1F4E46] font-medium mt-3 flex items-center gap-1.5">
              <Check className="w-4 h-4" />
              <span>{cartFeedback}</span>
            </p>
          )}

          {/* Physical Dimensions & Specifications */}
          <div className="mt-7 pt-6 border-t border-[#E4E4E0]">
            <h2 className="text-sm font-semibold text-[#141514] mb-3">
              Technical Specifications & Dimensions
            </h2>
            <dl className="divide-y divide-[#EFEFEA] text-xs">
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[#5A5D5A]">Dimensions (W × H × D)</dt>
                <dd className="font-mono tabular-nums text-[#141514]">
                  {product.dimensionsJson.widthMm} × {product.dimensionsJson.heightMm} ×{' '}
                  {product.dimensionsJson.depthMm} mm
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[#5A5D5A]">Net Weight</dt>
                <dd className="font-mono tabular-nums text-[#141514]">
                  {(product.dimensionsJson.weightGrams / 1000).toFixed(2)} kg
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[#5A5D5A]">Materials</dt>
                <dd className="text-right text-[#141514]">{product.materialsSummary}</dd>
              </div>
              {product.attributes.map((a) => (
                <div key={a.id} className="py-2 flex justify-between gap-4">
                  <dt className="text-[#5A5D5A]">{a.attrKey}</dt>
                  <dd className="text-right text-[#141514]">{a.attrValue}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>

      {/* Interactive Component Hotspots Reference Strip */}
      {product.hotspots.length > 0 && (
        <section className="mt-16 pt-12 border-t border-[#E4E4E0]">
          <h2 className="text-xl font-bold text-[#141514]">3D Component Annotations</h2>
          <p className="text-sm text-[#5A5D5A] mt-1">
            Click any numbered pin inside the 3D viewport above to fly the camera directly to that component.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
            {product.hotspots.map((hs, idx) => (
              <div key={hs.id} className="bg-white rounded-xl border border-[#E4E4E0] p-5">
                <p className="text-xs font-mono text-[#1F4E46]">
                  Pin {idx + 1} · {hs.componentCategory}
                  {hs.measurementLabel ? ` · ${hs.measurementLabel}` : ''}
                </p>
                <h3 className="text-base font-semibold text-[#141514] mt-1.5">{hs.label}</h3>
                <p className="text-sm text-[#5A5D5A] mt-2 leading-relaxed">{hs.description}</p>
                {hs.materialSpec && (
                  <p className="text-xs font-mono text-[#5A5D5A] mt-3 pt-2.5 border-t border-[#EFEFEA]">
                    {hs.materialSpec}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Customer Reviews Section */}
      <section className="mt-16 pt-12 border-t border-[#E4E4E0] grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7">
          <h2 className="text-xl font-bold text-[#141514]">
            Customer Reviews ({product.reviews.length})
          </h2>
          <div className="mt-6 space-y-5">
            {product.reviews.length === 0 ? (
              <p className="text-sm text-[#5A5D5A]">No reviews yet for this product.</p>
            ) : (
              product.reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="bg-white rounded-xl border border-[#E4E4E0] p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1 text-[#1F4E46]">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < rev.rating ? 'fill-current' : 'opacity-25'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-xs text-[#5A5D5A]">
                      {rev.authorName}
                      {rev.verifiedPurchase ? ' · Verified Purchase' : ''}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#141514] mt-2">{rev.title}</h3>
                  <p className="text-sm text-[#5A5D5A] mt-1.5 leading-relaxed">{rev.comment}</p>
                </article>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white rounded-xl border border-[#E4E4E0] p-6">
            <h3 className="text-base font-semibold text-[#141514]">Write a Review</h3>
            {!profile ? (
              <div className="mt-4">
                <p className="text-sm text-[#5A5D5A]">
                  Sign in with your account to leave a review for {product.name}.
                </p>
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="mt-4 px-4 py-2 rounded-lg bg-[#141514] text-white text-sm font-medium hover:bg-[#1F4E46]"
                >
                  Sign In with Google
                </button>
                {authError && (
                  <p className="mt-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {authError}
                  </p>
                )}
              </div>
            ) : (
              <form
                className="mt-4 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  reviewMutation.mutate();
                }}
              >
                <div>
                  <label className="block text-xs font-medium text-[#5A5D5A] mb-1">Rating</label>
                  <select
                    value={reviewRating}
                    onChange={(e) => setReviewRating(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg bg-white"
                  >
                    <option value={5}>5 — Exceptional</option>
                    <option value={4}>4 — Very Good</option>
                    <option value={3}>3 — Solid</option>
                    <option value={2}>2 — Fair</option>
                    <option value={1}>1 — Poor</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A5D5A] mb-1">Headline</label>
                  <input
                    required
                    minLength={3}
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    placeholder="Summarize your impression"
                    className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A5D5A] mb-1">Comment</label>
                  <textarea
                    required
                    minLength={10}
                    rows={3}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="How did the delivered hardware compare to the 3D preview?"
                    className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={reviewMutation.isPending}
                  className="w-full px-4 py-2.5 rounded-lg bg-[#141514] text-white text-sm font-medium hover:bg-[#1F4E46] disabled:opacity-50"
                >
                  {reviewMutation.isPending ? 'Publishing…' : 'Submit Review'}
                </button>
                {reviewMessage && (
                  <p className="text-xs text-[#1F4E46] font-medium">{reviewMessage}</p>
                )}
              </form>
            )}
          </div>
        </div>
      </section>

      {/* AR-Ready Architecture Info Modal */}
      {arModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#141514]/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E4E4E0] max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-[#141514]">AR-Ready 3D Asset Package</h3>
            <p className="text-sm text-[#5A5D5A] mt-2 leading-relaxed">
              This product is registered in the 3D asset pipeline with true-scale millimeter bounds (
              {product.dimensionsJson.widthMm} × {product.dimensionsJson.heightMm} ×{' '}
              {product.dimensionsJson.depthMm} mm) and dual format output targets:
            </p>
            <ul className="mt-4 space-y-2 text-xs font-mono text-[#141514] bg-[#F7F7F5] p-3.5 rounded-lg border border-[#E4E4E0]">
              <li>Web / Android Scene Viewer: GLB (LOD0–LOD2)</li>
              <li>Apple Quick Look Target: {product.asset3d?.usdzUrl || 'USDZ Export Ready'}</li>
              <li>Published Version: v{publishedVer?.versionNumber || 1}</li>
            </ul>
            <button
              type="button"
              onClick={() => setArModalOpen(false)}
              className="mt-5 w-full px-4 py-2.5 rounded-lg bg-[#141514] text-white text-sm font-medium"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
