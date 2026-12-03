import axios from 'axios';

export const api = axios.create({
  baseURL: '/api',
  timeout: 20000,
});

// Token provider registered in memory by AuthContext (never persisted in localStorage)
let tokenGetter: (() => Promise<string | null>) | null = null;

export function registerAuthTokenGetter(fn: () => Promise<string | null>) {
  tokenGetter = fn;
}

// Guest cart session identifier (anonymous cart only, never auth credentials)
let guestCartToken = '';
export function getGuestCartToken(): string {
  if (!guestCartToken) {
    try {
      const existing = window.sessionStorage.getItem('fw_guest_cart_id');
      if (existing) {
        guestCartToken = existing;
      } else {
        guestCartToken = `g_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
        window.sessionStorage.setItem('fw_guest_cart_id', guestCartToken);
      }
    } catch {
      guestCartToken = `g_${Math.random().toString(36).slice(2)}`;
    }
  }
  return guestCartToken;
}

api.interceptors.request.use(async (config) => {
  config.headers = config.headers || {};
  config.headers['X-Guest-Cart-Token'] = getGuestCartToken();
  if (tokenGetter) {
    const token = await tokenGetter();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat('en-ET', {
    style: 'currency',
    currency: 'ETB',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

// ============================================================================
// SHARED DOMAIN TYPES
// ============================================================================

export interface CategoryDTO {
  id: number;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}

export type GarmentStyleKey =
  | 'kemis_netela'
  | 'kemis_ceremonial'
  | 'kemis_modern'
  | 'kemis_sweetheart'
  | 'kemis_maroon_gown'
  | 'kemis_emerald_ruffle'
  | 'kuta_tunic'
  | 'mens_cross_tunic'
  | 'bernos_cloak'
  | 'netela_cross'
  | 'gabi_wrap';

export interface VariantConfig3D {
  primaryHex: string;
  accentHex: string;
  trimHex?: string;
  garmentStyle?: GarmentStyleKey;
  hasShawl?: boolean;
  metalness: number;
  roughness: number;
  scale: number;
  trimLabel?: string;
  finishCode?: string;
}

export interface ProductVariantDTO {
  id: number;
  productId?: number;
  sku: string;
  name: string;
  colorName: string;
  colorHex: string;
  material: string;
  size: string;
  priceCents: number;
  configJson: VariantConfig3D;
  isDefault: boolean;
  totalStock?: number | null;
  reservedStock?: number | null;
  availableStock: number;
}

export interface ProductHotspotDTO {
  id: number;
  productId: number;
  label: string;
  componentCategory: string;
  description: string;
  materialSpec: string;
  measurementLabel: string;
  posX: number;
  posY: number;
  posZ: number;
  cameraX: number;
  cameraY: number;
  cameraZ: number;
}

export interface ModelVersionDTO {
  id: number;
  assetId: number;
  versionNumber: number;
  label: string;
  status: string;
  sourceType: string;
  glbUrl: string | null;
  lod0Url: string | null;
  lod1Url: string | null;
  lod2Url: string | null;
  usdzUrl: string | null;
  polyCountLod0: number;
  polyCountLod1: number;
  polyCountLod2: number;
  fileSizeBytes: number;
  textureResolution: string;
  normalValidated: boolean;
  materialValidated: boolean;
  optimizationNotes: string;
  approvedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
}

export interface ProductSummaryDTO {
  id: number;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  name: string;
  slug: string;
  skuPrefix: string;
  brand: string;
  shortDescription: string;
  basePriceCents: number;
  dimensionsJson: { widthMm: number; heightMm: number; depthMm: number; weightGrams: number };
  materialsSummary: string;
  modelKey: string;
  isFeatured: boolean;
  primaryImage: string;
  images: { id: number; url: string; altText: string; isPrimary: boolean }[];
  variants: ProductVariantDTO[];
  totalAvailableStock: number;
  hasPublished3D: boolean;
  arReady: boolean;
}

export interface ProductDetailDTO extends ProductSummaryDTO {
  description: string;
  attributes: { id: number; attrKey: string; attrValue: string }[];
  hotspots: ProductHotspotDTO[];
  asset3d: {
    id: number;
    primaryFormat: string;
    arReady: boolean;
    usdzUrl: string | null;
    defaultCamera: { pos: [number, number, number]; target: [number, number, number] };
    publishedVersion: ModelVersionDTO | null;
  } | null;
  reviews: {
    id: number;
    rating: number;
    title: string;
    comment: string;
    verifiedPurchase: boolean;
    createdAt: string;
    authorName: string;
  }[];
}

export interface CartItemDTO {
  id: number;
  productId: number;
  variantId: number;
  quantity: number;
  configurationJson: Record<string, string | number | boolean>;
  productName: string;
  productSlug: string;
  variantName: string;
  sku: string;
  colorName: string;
  colorHex: string;
  material: string;
  size: string;
  unitPriceCents: number;
  availableStock: number;
  subtotalCents: number;
  imageUrl: string;
}

export interface CartDTO {
  cartId: number | null;
  items: CartItemDTO[];
  subtotalCents: number;
  itemCount: number;
}
