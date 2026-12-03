import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  doublePrecision,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// ============================================================================
// 1. IDENTITY, RBAC & CUSTOMER ADDRESSES
// ============================================================================

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(), // 'CUSTOMER' | 'ADMIN' | 'MODEL_OPERATOR'
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(), // Firebase Auth UID
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull().default(''),
    phone: text('phone').notNull().default(''),
    roleId: integer('role_id')
      .references(() => roles.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_users_uid').on(t.uid), index('idx_users_email').on(t.email)]
);

export const addresses = pgTable(
  'addresses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    label: text('label').notNull().default('Home'),
    recipientName: text('recipient_name').notNull(),
    line1: text('line1').notNull(),
    line2: text('line2').notNull().default(''),
    city: text('city').notNull(),
    state: text('state').notNull().default(''),
    postalCode: text('postal_code').notNull(),
    country: text('country').notNull().default('US'),
    phone: text('phone').notNull().default(''),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_addresses_user').on(t.userId)]
);

// ============================================================================
// 2. CATALOG: CATEGORIES, PRODUCTS, IMAGES, VARIANTS & ATTRIBUTES
// ============================================================================

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id')
      .references(() => categories.id)
      .notNull(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    skuPrefix: text('sku_prefix').notNull().unique(),
    brand: text('brand').notNull().default('EthioCart Artisan'),
    shortDescription: text('short_description').notNull(),
    description: text('description').notNull(),
    basePriceCents: integer('base_price_cents').notNull(),
    dimensionsJson: jsonb('dimensions_json')
      .$type<{ widthMm: number; heightMm: number; depthMm: number; weightGrams: number }>()
      .notNull(),
    materialsSummary: text('materials_summary').notNull().default(''),
    modelKey: text('model_key').notNull().default('monolith_monitor'),
    isPublished: boolean('is_published').notNull().default(true),
    isFeatured: boolean('is_featured').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_products_category').on(t.categoryId),
    index('idx_products_slug').on(t.slug),
  ]
);

export const productImages = pgTable(
  'product_images',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    url: text('url').notNull(),
    altText: text('alt_text').notNull().default(''),
    isPrimary: boolean('is_primary').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_product_images_product').on(t.productId)]
);

export const productVariants = pgTable(
  'product_variants',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    sku: text('sku').notNull().unique(),
    name: text('name').notNull(),
    colorName: text('color_name').notNull(),
    colorHex: text('color_hex').notNull(),
    material: text('material').notNull(),
    size: text('size').notNull().default('Standard'),
    priceCents: integer('price_cents').notNull(),
    configJson: jsonb('config_json')
      .$type<{
        primaryHex: string;
        accentHex: string;
        metalness: number;
        roughness: number;
        scale: number;
        trimLabel?: string;
        finishCode?: string;
      }>()
      .notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_variants_product').on(t.productId)]
);

export const productAttributes = pgTable(
  'product_attributes',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    attrKey: text('attr_key').notNull(),
    attrValue: text('attr_value').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('idx_product_attrs_product').on(t.productId)]
);

// ============================================================================
// 3. 3D ASSET MANAGEMENT, MODEL VERSIONS & INTERACTIVE HOTSPOTS
// ============================================================================

export const product3dAssets = pgTable(
  'product_3d_assets',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    publishedVersionId: integer('published_version_id'),
    primaryFormat: text('primary_format').notNull().default('GLB'),
    arReady: boolean('ar_ready').notNull().default(true),
    usdzUrl: text('usdz_url'),
    thumbnailUrl: text('thumbnail_url'),
    defaultCameraJson: jsonb('default_camera_json')
      .$type<{ pos: [number, number, number]; target: [number, number, number] }>()
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_3d_assets_product').on(t.productId)]
);

export const product3dModelVersions = pgTable(
  'product_3d_model_versions',
  {
    id: serial('id').primaryKey(),
    assetId: integer('asset_id')
      .references(() => product3dAssets.id, { onDelete: 'cascade' })
      .notNull(),
    versionNumber: integer('version_number').notNull(),
    label: text('label').notNull().default('Reconstruction Build'),
    status: text('status').notNull().default('DRAFT'), // DRAFT | OPTIMIZING | READY_FOR_REVIEW | APPROVED | PUBLISHED | ARCHIVED
    sourceType: text('source_type').notNull().default('PHOTOGRAMMETRY'), // PHOTOGRAMMETRY | EXISTING_GLB | PROCEDURAL_CAD
    glbUrl: text('glb_url'),
    lod0Url: text('lod0_url'),
    lod1Url: text('lod1_url'),
    lod2Url: text('lod2_url'),
    usdzUrl: text('usdz_url'),
    polyCountLod0: integer('poly_count_lod0').notNull().default(48000),
    polyCountLod1: integer('poly_count_lod1').notNull().default(18500),
    polyCountLod2: integer('poly_count_lod2').notNull().default(6200),
    fileSizeBytes: integer('file_size_bytes').notNull().default(2450000),
    textureResolution: text('texture_resolution').notNull().default('2048x2048 KTX2/WebP'),
    normalValidated: boolean('normal_validated').notNull().default(true),
    materialValidated: boolean('material_validated').notNull().default(true),
    optimizationNotes: text('optimization_notes').notNull().default(''),
    approvedByUserId: integer('approved_by_user_id').references(() => users.id),
    approvedAt: timestamp('approved_at'),
    publishedAt: timestamp('published_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_asset_version').on(t.assetId, t.versionNumber),
    index('idx_model_versions_asset').on(t.assetId),
  ]
);

export const product3dHotspots = pgTable(
  'product_3d_hotspots',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    label: text('label').notNull(),
    componentCategory: text('component_category').notNull().default('Hardware'),
    description: text('description').notNull(),
    materialSpec: text('material_spec').notNull().default(''),
    measurementLabel: text('measurement_label').notNull().default(''),
    posX: doublePrecision('pos_x').notNull(),
    posY: doublePrecision('pos_y').notNull(),
    posZ: doublePrecision('pos_z').notNull(),
    cameraX: doublePrecision('camera_x').notNull(),
    cameraY: doublePrecision('camera_y').notNull(),
    cameraZ: doublePrecision('camera_z').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('idx_hotspots_product').on(t.productId)]
);

// ============================================================================
// 4. DECOUPLED 3D RECONSTRUCTION PIPELINE & ASYNC JOBS
// ============================================================================

export const reconstructionJobs = pgTable(
  'reconstruction_jobs',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    provider: text('provider').notNull().default('PHOTOGRAMMETRY'), // PHOTOGRAMMETRY | EXISTING_MODEL | FUTURE_NEURAL
    status: text('status').notNull().default('UPLOADED'), // UPLOADED | VALIDATING | QUEUED | PROCESSING | POST_PROCESSING | OPTIMIZING | COMPLETED | FAILED | CANCELLED
    progressPct: integer('progress_pct').notNull().default(0),
    stageMessage: text('stage_message').notNull().default('Awaiting validation'),
    inputAssetLocation: text('input_asset_location').notNull(),
    outputAssetLocation: text('output_asset_location'),
    generatedVersionId: integer('generated_version_id').references(() => product3dModelVersions.id),
    qualityScore: doublePrecision('quality_score'),
    errorMessage: text('error_message'),
    createdByUserId: integer('created_by_user_id').references(() => users.id),
    processingStartedAt: timestamp('processing_started_at'),
    processingCompletedAt: timestamp('processing_completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_recon_jobs_product').on(t.productId),
    index('idx_recon_jobs_status').on(t.status),
  ]
);

export const reconstructionInputs = pgTable(
  'reconstruction_inputs',
  {
    id: serial('id').primaryKey(),
    jobId: integer('job_id')
      .references(() => reconstructionJobs.id, { onDelete: 'cascade' })
      .notNull(),
    fileName: text('file_name').notNull(),
    storageKey: text('storage_key').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    validationStatus: text('validation_status').notNull().default('VALID'), // VALID | REJECTED | PENDING
    checksumSha256: text('checksum_sha256').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_recon_inputs_job').on(t.jobId)]
);

export const reconstructionOutputs = pgTable(
  'reconstruction_outputs',
  {
    id: serial('id').primaryKey(),
    jobId: integer('job_id')
      .references(() => reconstructionJobs.id, { onDelete: 'cascade' })
      .notNull(),
    assetType: text('asset_type').notNull(), // RAW_MESH | OPTIMIZED_GLB | LOD0 | LOD1 | LOD2 | USDZ | TEXTURE_ATLAS
    storageKey: text('storage_key').notNull(),
    format: text('format').notNull().default('GLB'),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    polyCount: integer('poly_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_recon_outputs_job').on(t.jobId)]
);

// ============================================================================
// 5. TRANSACTIONAL INVENTORY MANAGEMENT
// ============================================================================

export const inventory = pgTable(
  'inventory',
  {
    id: serial('id').primaryKey(),
    variantId: integer('variant_id')
      .references(() => productVariants.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    totalStock: integer('total_stock').notNull().default(0),
    reservedStock: integer('reserved_stock').notNull().default(0),
    reorderPoint: integer('reorder_point').notNull().default(5),
    warehouseLocation: text('warehouse_location').notNull().default('EU-FRA-01'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_inventory_variant').on(t.variantId)]
);

export const inventoryTransactions = pgTable(
  'inventory_transactions',
  {
    id: serial('id').primaryKey(),
    inventoryId: integer('inventory_id')
      .references(() => inventory.id, { onDelete: 'cascade' })
      .notNull(),
    deltaTotal: integer('delta_total').notNull().default(0),
    deltaReserved: integer('delta_reserved').notNull().default(0),
    reason: text('reason').notNull(), // 'ORDER_RESERVE' | 'ORDER_COMMIT' | 'ORDER_CANCEL' | 'RESTOCK' | 'ADMIN_ADJUST'
    referenceType: text('reference_type').notNull().default('MANUAL'),
    referenceId: text('reference_id').notNull().default(''),
    actorUserId: integer('actor_user_id').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_inv_tx_inventory').on(t.inventoryId)]
);

// ============================================================================
// 6. CART & WISHLIST
// ============================================================================

export const carts = pgTable(
  'carts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .unique(),
    guestToken: text('guest_token').unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_carts_user').on(t.userId)]
);

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    cartId: integer('cart_id')
      .references(() => carts.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantId: integer('variant_id')
      .references(() => productVariants.id, { onDelete: 'cascade' })
      .notNull(),
    quantity: integer('quantity').notNull().default(1),
    configurationJson: jsonb('configuration_json')
      .$type<Record<string, string | number | boolean>>()
      .notNull()
      .default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_cart_items_cart').on(t.cartId)]
);

export const wishlists = pgTable('wishlists', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const wishlistItems = pgTable(
  'wishlist_items',
  {
    id: serial('id').primaryKey(),
    wishlistId: integer('wishlist_id')
      .references(() => wishlists.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantId: integer('variant_id').references(() => productVariants.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('uq_wishlist_product').on(t.wishlistId, t.productId)]
);

// ============================================================================
// 7. COUPONS, ORDERS, PAYMENTS & SHIPPING
// ============================================================================

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  discountType: text('discount_type').notNull(), // 'PERCENTAGE' | 'FIXED'
  discountValue: integer('discount_value').notNull(), // percent (1-90) or cents
  minPurchaseCents: integer('min_purchase_cents').notNull().default(0),
  maxUses: integer('max_uses').notNull().default(1000),
  maxUsesPerUser: integer('max_uses_per_user').notNull().default(1),
  usedCount: integer('used_count').notNull().default(0),
  expiresAt: timestamp('expires_at'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const couponUsage = pgTable(
  'coupon_usage',
  {
    id: serial('id').primaryKey(),
    couponId: integer('coupon_id')
      .references(() => coupons.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    orderId: integer('order_id').notNull(),
    usedAt: timestamp('used_at').defaultNow().notNull(),
  },
  (t) => [index('idx_coupon_usage_coupon_user').on(t.couponId, t.userId)]
);

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    status: text('status').notNull().default('PENDING_PAYMENT'), // PENDING_PAYMENT | PAID | PROCESSING | PACKED | SHIPPED | DELIVERED | CANCELLED | REFUNDED
    subtotalCents: integer('subtotal_cents').notNull(),
    discountCents: integer('discount_cents').notNull().default(0),
    shippingCents: integer('shipping_cents').notNull().default(0),
    taxCents: integer('tax_cents').notNull().default(0),
    totalCents: integer('total_cents').notNull(),
    couponCode: text('coupon_code'),
    shippingMethod: text('shipping_method').notNull().default('STANDARD_GROUND'),
    shippingAddressJson: jsonb('shipping_address_json')
      .$type<{
        recipientName: string;
        line1: string;
        line2?: string;
        city: string;
        state?: string;
        postalCode: string;
        country: string;
        phone?: string;
      }>()
      .notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_orders_user').on(t.userId),
    index('idx_orders_status').on(t.status),
  ]
);

export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id)
      .notNull(),
    variantId: integer('variant_id')
      .references(() => productVariants.id)
      .notNull(),
    productName: text('product_name').notNull(),
    variantName: text('variant_name').notNull(),
    sku: text('sku').notNull(),
    quantity: integer('quantity').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
    subtotalCents: integer('subtotal_cents').notNull(),
    configurationJson: jsonb('configuration_json')
      .$type<Record<string, string | number | boolean>>()
      .notNull()
      .default({}),
  },
  (t) => [index('idx_order_items_order').on(t.orderId)]
);

export const orderStatusHistory = pgTable(
  'order_status_history',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    fromStatus: text('from_status'),
    toStatus: text('to_status').notNull(),
    note: text('note').notNull().default(''),
    changedByUserId: integer('changed_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_order_history_order').on(t.orderId)]
);

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    provider: text('provider').notNull().default('STRIPE_GATEWAY'),
    providerPaymentId: text('provider_payment_id').notNull().unique(),
    status: text('status').notNull().default('PENDING'), // PENDING | AUTHORIZED | PAID | FAILED | CANCELLED | REFUNDED
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull().default('ETB'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_payments_order').on(t.orderId)]
);

export const paymentTransactions = pgTable(
  'payment_transactions',
  {
    id: serial('id').primaryKey(),
    paymentId: integer('payment_id')
      .references(() => payments.id, { onDelete: 'cascade' })
      .notNull(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    eventType: text('event_type').notNull(), // 'INTENT_CREATED' | 'WEBHOOK_PAID' | 'WEBHOOK_FAILED' | 'REFUND'
    status: text('status').notNull(),
    amountCents: integer('amount_cents').notNull(),
    payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
    processedAt: timestamp('processed_at').defaultNow().notNull(),
  },
  (t) => [index('idx_payment_tx_payment').on(t.paymentId)]
);

export const shipments = pgTable(
  'shipments',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    carrier: text('carrier').notNull().default('DHL Express'),
    serviceMethod: text('service_method').notNull().default('Insured Air Freight'),
    trackingNumber: text('tracking_number').notNull().unique(),
    status: text('status').notNull().default('PENDING'), // PENDING | PROCESSING | SHIPPED | IN_TRANSIT | DELIVERED | FAILED | RETURNED
    estimatedDeliveryAt: timestamp('estimated_delivery_at'),
    shippedAt: timestamp('shipped_at'),
    deliveredAt: timestamp('delivered_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('idx_shipments_order').on(t.orderId)]
);

export const shipmentStatusHistory = pgTable(
  'shipment_status_history',
  {
    id: serial('id').primaryKey(),
    shipmentId: integer('shipment_id')
      .references(() => shipments.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull(),
    location: text('location').notNull().default('Fulfillment Hub'),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_shipment_history_shipment').on(t.shipmentId)]
);

// ============================================================================
// 8. REVIEWS, NOTIFICATIONS & AUDIT LOGS
// ============================================================================

export const reviews = pgTable(
  'reviews',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    rating: integer('rating').notNull(), // 1-5
    title: text('title').notNull(),
    comment: text('comment').notNull(),
    verifiedPurchase: boolean('verified_purchase').notNull().default(false),
    status: text('status').notNull().default('APPROVED'), // PENDING | APPROVED | REJECTED
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_reviews_product').on(t.productId),
    uniqueIndex('uq_review_user_product').on(t.userId, t.productId),
  ]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    channel: text('channel').notNull().default('EMAIL'), // EMAIL | SMS | PUSH
    eventType: text('event_type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    status: text('status').notNull().default('QUEUED'), // QUEUED | SENT | FAILED
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_notifications_user').on(t.userId)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id),
    actorEmail: text('actor_email').notNull().default('system'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_audit_entity').on(t.entityType, t.entityId),
    index('idx_audit_created').on(t.createdAt),
  ]
);
