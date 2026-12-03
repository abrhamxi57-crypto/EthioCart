import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Layers, ShieldCheck, Box, Cpu } from 'lucide-react';
import { api, formatMoney, ProductDetailDTO, ProductSummaryDTO } from '../lib/api';
import { Product3DViewer } from '../components/three/Product3DViewer';
import { ProductCard } from '../components/catalog/ProductCard';
import { useCart } from '../context/CartContext';

const PIPELINE_STEPS = [
  {
    index: '01',
    title: 'Multi-Angle Studio Capture',
    detail:
      'Cross-polarized turntable image sequences or CAD scans are uploaded into isolated private object storage with strict MIME and file-signature validation.',
  },
  {
    index: '02',
    title: 'Async Reconstruction Worker',
    detail:
      'Decoupled worker queues process photogrammetry or existing GLB uploads outside HTTP request threads, tracking every stage from VALIDATING to OPTIMIZING.',
  },
  {
    index: '03',
    title: 'LOD Optimization & Validation',
    detail:
      'Meshes are decimated into LOD0, LOD1, and LOD2 WebGL targets alongside Apple AR USDZ exports with automated normal, texture, and file-size checks.',
  },
  {
    index: '04',
    title: 'Approval & Live Customization',
    detail:
      'Administrators inspect each draft model version in 3D before approving and publishing it to the storefront, where variants drive live PBR materials and stock.',
  },
];

export function HomePage() {
  const { addToCart } = useCart();
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [adding, setAdding] = useState(false);

  const { data: catalogData } = useQuery<{ products: ProductSummaryDTO[] }>({
    queryKey: ['home-products'],
    queryFn: async () => (await api.get('/products')).data,
  });

  const { data: heroProductData } = useQuery<{ product: ProductDetailDTO }>({
    queryKey: ['hero-product-habesha-kemis'],
    queryFn: async () => (await api.get('/products/royal-shemma-habesha-kemis')).data,
  });

  const heroProduct = heroProductData?.product;
  const activeVariant = useMemo(() => {
    if (!heroProduct?.variants?.length) return null;
    return heroProduct.variants[selectedVariantIdx] || heroProduct.variants[0];
  }, [heroProduct, selectedVariantIdx]);

  const featuredProducts = (catalogData?.products || []).slice(0, 3);

  const handleQuickAddHero = async () => {
    if (!heroProduct || !activeVariant) return;
    setAdding(true);
    try {
      await addToCart({
        productId: heroProduct.id,
        variantId: activeVariant.id,
        quantity: 1,
        configuration: {
          color: activeVariant.colorName,
          material: activeVariant.material,
          size: activeVariant.size,
        },
      });
    } finally {
      setAdding(false);
    }
  };

  return (
    <div>
      {/* SECTION 1: IMMERSIVE INTERACTIVE 3D HERO */}
      <section className="max-w-[1360px] mx-auto px-6 pt-10 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          {/* Left Focal Copy + Live Hero Variant Control */}
          <div className="lg:col-span-5 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs font-medium text-[#5A5D5A]">
                Ethiopian Heritage · 3D Model Try-On · ETB Birr Checkout
              </p>

              <h1 className="text-[clamp(2.25rem,3.8vw,3.5rem)] font-bold tracking-tight text-[#141514] leading-[1.08] mt-3">
                Try Ethiopian attire on a 3D model before it ships.
              </h1>

              <p className="text-base text-[#5A5D5A] leading-relaxed mt-5 max-w-lg">
                EthioCart brings handwoven Habesha Kemis, Men&apos;s Kuta, Netela shawls, Jebena coffee sets, Mesob tables, and Kebero drums into interactive 3D. Change outfits, Tibeb weaves, and drapes directly on the 3D model and check out in Ethiopian Birr.
              </p>

              {/* Hero Live Variant Switcher driving the 3D viewport immediately */}
              {heroProduct && activeVariant && (
                <div className="mt-7 pt-6 border-t border-[#E4E4E0]">
                  <div className="flex items-baseline justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#5A5D5A]">Featured 3D Try-On Garment</p>
                      <p className="text-sm font-semibold text-[#141514] mt-0.5">
                        {heroProduct.name}
                      </p>
                    </div>
                    <span className="text-lg font-bold font-mono tabular-nums text-[#141514]">
                      {formatMoney(activeVariant.priceCents)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-4">
                    {heroProduct.variants.map((v, idx) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantIdx(idx)}
                        className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                          idx === selectedVariantIdx
                            ? 'bg-[#141514] text-white border-[#141514]'
                            : 'bg-white text-[#141514] border-[#E4E4E0] hover:border-[#141514]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-white/40"
                          style={{ backgroundColor: v.colorHex }}
                        />
                        <span>{v.colorName}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 mt-6">
                    <button
                      type="button"
                      disabled={adding || activeVariant.availableStock <= 0}
                      onClick={() => void handleQuickAddHero()}
                      className="px-5 py-2.5 rounded-lg bg-[#1F4E46] text-white text-sm font-medium hover:bg-[#173B35] transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      {adding ? 'Adding to Bag…' : `Add ${activeVariant.colorName} to Bag`}
                    </button>
                    <Link
                      to={`/products/${heroProduct.slug}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D4D4CE] bg-white text-sm font-medium text-[#141514] hover:bg-[#F0F0EC] whitespace-nowrap"
                    >
                      <span>Full 3D Inspection</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Quiet Quantitative Trust Row */}
            <div className="grid grid-cols-3 gap-4 pt-8 mt-8 border-t border-[#E4E4E0] text-xs">
              <div>
                <p className="font-mono text-base font-semibold text-[#141514] tabular-nums">±0.08 mm</p>
                <p className="text-[#5A5D5A] mt-0.5">Scan accuracy</p>
              </div>
              <div>
                <p className="font-mono text-base font-semibold text-[#141514] tabular-nums">LOD0–LOD2</p>
                <p className="text-[#5A5D5A] mt-0.5">Adaptive WebGL</p>
              </div>
              <div>
                <p className="font-mono text-base font-semibold text-[#141514] tabular-nums">GLB + USDZ</p>
                <p className="text-[#5A5D5A] mt-0.5">AR-ready assets</p>
              </div>
            </div>
          </div>

          {/* Right Dominant Visual Anchor: Live Interactive 3D Viewport */}
          <div className="lg:col-span-7 flex flex-col">
            <Product3DViewer
              modelKey={heroProduct?.modelKey || 'habesha_kemis'}
              productName={heroProduct?.name || 'Royal Shemma Habesha Kemis'}
              variantConfig={
                activeVariant?.configJson || {
                  primaryHex: '#F6F3EC',
                  accentHex: '#1F4E46',
                  trimHex: '#C89D3C',
                  garmentStyle: 'kemis_netela',
                  hasShawl: true,
                  metalness: 0.04,
                  roughness: 0.84,
                  scale: 1.0,
                }
              }
              hotspots={heroProduct?.hotspots || []}
              dimensions={heroProduct?.dimensionsJson}
              defaultCamera={heroProduct?.asset3d?.defaultCamera || { pos: [0.3, 0.35, 3.2], target: [0, 0.05, 0] }}
              fallbackImageUrl={heroProduct?.primaryImage}
              heightClass="h-[460px] lg:h-[580px]"
            />
          </div>
        </div>
      </section>

      {/* SECTION 2: FEATURED RECONSTRUCTED COLLECTION */}
      <section className="max-w-[1360px] mx-auto px-6 py-16 border-t border-[#E4E4E0]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-medium text-[#5A5D5A]">Published Ethiopian 3D Catalog</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#141514] mt-1">
              Traditional Attire & Cultural Equipment
            </h2>
          </div>
          <Link
            to="/products"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1F4E46] hover:underline whitespace-nowrap"
          >
            <span>Browse All Products</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
          {featuredProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* SECTION 3: 3D RECONSTRUCTION PIPELINE ARCHITECTURE */}
      <section id="pipeline" className="max-w-[1360px] mx-auto px-6 py-16 border-t border-[#E4E4E0]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-6">
            <p className="text-xs font-medium text-[#5A5D5A]">
              Real Product → Photogrammetry → Approved WebGL Asset
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#141514] mt-2">
              A governed 3D asset pipeline built for real commerce.
            </h2>
            <p className="text-sm text-[#5A5D5A] leading-relaxed mt-4">
              Every 3D model on EthioCart is tracked as a versioned asset with capture provenance, polygon budgets, and explicit human approval. Try traditional outfits directly on the 3D mannequin before ordering.
            </p>

            <div className="mt-6 rounded-xl overflow-hidden border border-[#E4E4E0] bg-white">
              <img
                src="/images/ethiocart/jebena_coffee_set.jpg"
                alt="Traditional Ethiopian black clay Jebena coffee ceremony set on wooden Rekebot tray"
                referrerPolicy="no-referrer"
                className="w-full aspect-[16/9] object-cover"
              />
              <div className="px-5 py-3.5 flex items-center justify-between text-xs text-[#5A5D5A] border-t border-[#E4E4E0]">
                <span>Addis Ababa Heritage Capture Studio · 96-angle calibrated array</span>
                <Link to="/admin/reconstruction" className="font-medium text-[#1F4E46] hover:underline">
                  Open Reconstruction Console
                </Link>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            {PIPELINE_STEPS.map((step) => (
              <div
                key={step.index}
                className="pb-6 border-b border-[#E4E4E0] last:border-b-0 last:pb-0"
              >
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-xs text-[#1F4E46] font-medium">{step.index}.</span>
                  <h3 className="text-base font-semibold text-[#141514]">{step.title}</h3>
                </div>
                <p className="text-sm text-[#5A5D5A] leading-relaxed mt-2 pl-7">
                  {step.detail}
                </p>
              </div>
            ))}

            <div className="pt-4 pl-7 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs text-[#5A5D5A]">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#1F4E46] shrink-0" />
                <span>Async Worker Queue</span>
              </div>
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#1F4E46] shrink-0" />
                <span>LOD0 / LOD1 / LOD2</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#1F4E46] shrink-0" />
                <span>Manual QA Gate</span>
              </div>
              <div className="flex items-center gap-2">
                <Box className="w-4 h-4 text-[#1F4E46] shrink-0" />
                <span>GLB + USDZ Ready</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
