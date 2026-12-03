import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Box } from 'lucide-react';
import { formatMoney, ProductSummaryDTO } from '../../lib/api';

export function ProductCard({ product }: { product: ProductSummaryDTO }) {
  const [imgError, setImgError] = useState(false);

  return (
    <Link
      to={`/products/${product.slug}`}
      className="group block bg-white rounded-xl border border-[#E4E4E0] overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
    >
      {/* Thumbnail Image — Product cards load optimized thumbnails, never heavy 3D meshes */}
      <div className="relative aspect-[4/3] bg-[#EFEFEA] overflow-hidden">
        {product.primaryImage && !imgError ? (
          <img
            src={product.primaryImage}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-[#5A5D5A] p-4">
            <Box className="w-8 h-8 opacity-40 mb-2" />
            <span className="text-xs font-medium">{product.name}</span>
          </div>
        )}
      </div>

      {/* Uniform Clean Metadata — Zero Pill Spam */}
      <div className="p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-[#5A5D5A]">
          <span>
            {product.brand} · {product.categoryName}
          </span>
          <span className="font-mono">
            {product.hasPublished3D ? '3D Ready' : 'Studio'}
          </span>
        </div>

        <h3 className="text-base font-semibold text-[#141514] mt-1.5 group-hover:text-[#1F4E46] transition-colors">
          {product.name}
        </h3>

        <p className="text-sm text-[#5A5D5A] mt-1 line-clamp-2 leading-relaxed">
          {product.shortDescription}
        </p>

        {/* Finish Swatches & Price Baseline */}
        <div className="mt-4 pt-3 border-t border-[#EFEFEA] flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {product.variants.slice(0, 4).map((v) => (
              <span
                key={v.id}
                title={v.colorName}
                className="w-3.5 h-3.5 rounded-full border border-black/15"
                style={{ backgroundColor: v.colorHex }}
              />
            ))}
            <span className="text-xs text-[#5A5D5A] ml-1 tabular-nums">
              {product.totalAvailableStock > 0 ? `${product.totalAvailableStock} in stock` : 'Out of stock'}
            </span>
          </div>

          <span className="text-[15px] font-semibold font-mono tabular-nums text-[#141514]">
            {formatMoney(product.basePriceCents)}
          </span>
        </div>
      </div>
    </Link>
  );
}
