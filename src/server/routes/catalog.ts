import { Router } from 'express';
import { eq, and, desc, asc, ilike, or, gte, lte, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  categories,
  products,
  productImages,
  productVariants,
  productAttributes,
  product3dAssets,
  product3dModelVersions,
  product3dHotspots,
  inventory,
  reviews,
  users,
  orders,
  orderItems,
} from '../../db/schema.ts';
import { ensureSeedData } from '../services/seed.ts';
import { requireAuth, AuthRequest } from '../middleware/auth.ts';
import { recordAuditLog } from '../services/audit.ts';

export const catalogRouter = Router();

catalogRouter.get('/categories', async (_req, res) => {
  try {
    await ensureSeedData();
    const rows = await db
      .select()
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
    res.json({ categories: rows });
  } catch (error) {
    console.error('GET /api/categories failed:', error);
    res.status(500).json({ error: 'Failed to load categories.' });
  }
});

catalogRouter.get('/products', async (req, res) => {
  try {
    await ensureSeedData();

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const brand = typeof req.query.brand === 'string' ? req.query.brand.trim() : '';
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const inStockOnly = req.query.inStock === 'true';
    const featuredOnly = req.query.featured === 'true';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'featured';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 24));

    const conditions = [eq(products.isPublished, true)];

    if (categorySlug && categorySlug !== 'all') {
      const [cat] = await db
        .select()
        .from(categories)
        .where(eq(categories.slug, categorySlug))
        .limit(1);
      if (!cat) {
        return res.json({ products: [], pagination: { page, limit, total: 0, totalPages: 0 } });
      }
      conditions.push(eq(products.categoryId, cat.id));
    }

    if (brand) {
      conditions.push(ilike(products.brand, `%${brand}%`));
    }
    if (featuredOnly) {
      conditions.push(eq(products.isFeatured, true));
    }
    if (q) {
      const searchCond = or(
        ilike(products.name, `%${q}%`),
        ilike(products.shortDescription, `%${q}%`),
        ilike(products.brand, `%${q}%`),
        ilike(products.materialsSummary, `%${q}%`)
      );
      if (searchCond) conditions.push(searchCond);
    }
    if (minPrice !== null && !Number.isNaN(minPrice)) {
      conditions.push(gte(products.basePriceCents, Math.round(minPrice * 100)));
    }
    if (maxPrice !== null && !Number.isNaN(maxPrice)) {
      conditions.push(lte(products.basePriceCents, Math.round(maxPrice * 100)));
    }

    const orderByClause =
      sort === 'price_asc'
        ? [asc(products.basePriceCents)]
        : sort === 'price_desc'
          ? [desc(products.basePriceCents)]
          : sort === 'newest'
            ? [desc(products.createdAt)]
            : [desc(products.isFeatured), asc(products.id)];

    const productRows = await db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        categoryName: categories.name,
        categorySlug: categories.slug,
        name: products.name,
        slug: products.slug,
        skuPrefix: products.skuPrefix,
        brand: products.brand,
        shortDescription: products.shortDescription,
        basePriceCents: products.basePriceCents,
        dimensionsJson: products.dimensionsJson,
        materialsSummary: products.materialsSummary,
        modelKey: products.modelKey,
        isFeatured: products.isFeatured,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(and(...conditions))
      .orderBy(...orderByClause);

    if (productRows.length === 0) {
      return res.json({ products: [], pagination: { page, limit, total: 0, totalPages: 0 } });
    }

    const productIds = productRows.map((p) => p.id);

    const [images, variants, assets] = await Promise.all([
      db
        .select()
        .from(productImages)
        .where(inArray(productImages.productId, productIds))
        .orderBy(asc(productImages.sortOrder)),
      db
        .select({
          id: productVariants.id,
          productId: productVariants.productId,
          sku: productVariants.sku,
          name: productVariants.name,
          colorName: productVariants.colorName,
          colorHex: productVariants.colorHex,
          material: productVariants.material,
          size: productVariants.size,
          priceCents: productVariants.priceCents,
          configJson: productVariants.configJson,
          isDefault: productVariants.isDefault,
          totalStock: inventory.totalStock,
          reservedStock: inventory.reservedStock,
        })
        .from(productVariants)
        .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
        .where(and(inArray(productVariants.productId, productIds), eq(productVariants.active, true)))
        .orderBy(desc(productVariants.isDefault), asc(productVariants.id)),
      db
        .select({
          productId: product3dAssets.productId,
          publishedVersionId: product3dAssets.publishedVersionId,
          arReady: product3dAssets.arReady,
          primaryFormat: product3dAssets.primaryFormat,
        })
        .from(product3dAssets)
        .where(inArray(product3dAssets.productId, productIds)),
    ]);

    const enriched = productRows
      .map((p) => {
        const pImages = images.filter((i) => i.productId === p.id);
        const pVariants = variants
          .filter((v) => v.productId === p.id)
          .map((v) => ({
            ...v,
            availableStock: Math.max(0, (v.totalStock ?? 0) - (v.reservedStock ?? 0)),
          }));
        const totalAvailable = pVariants.reduce((sum, v) => sum + v.availableStock, 0);
        const asset = assets.find((a) => a.productId === p.id);

        return {
          ...p,
          primaryImage: pImages[0]?.url || '',
          images: pImages,
          variants: pVariants,
          totalAvailableStock: totalAvailable,
          hasPublished3D: Boolean(asset?.publishedVersionId),
          arReady: Boolean(asset?.arReady),
        };
      })
      .filter((p) => (!inStockOnly ? true : p.totalAvailableStock > 0));

    const total = enriched.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const sliced = enriched.slice((page - 1) * limit, page * limit);

    res.json({
      products: sliced,
      pagination: { page, limit, total, totalPages },
    });
  } catch (error) {
    console.error('GET /api/products failed:', error);
    res.status(500).json({ error: 'Failed to load products.' });
  }
});

catalogRouter.get('/products/:slug', async (req, res) => {
  try {
    await ensureSeedData();
    const { slug } = req.params;

    const [product] = await db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        categoryName: categories.name,
        categorySlug: categories.slug,
        name: products.name,
        slug: products.slug,
        skuPrefix: products.skuPrefix,
        brand: products.brand,
        shortDescription: products.shortDescription,
        description: products.description,
        basePriceCents: products.basePriceCents,
        dimensionsJson: products.dimensionsJson,
        materialsSummary: products.materialsSummary,
        modelKey: products.modelKey,
        isPublished: products.isPublished,
        isFeatured: products.isFeatured,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(and(eq(products.slug, slug), eq(products.isPublished, true)))
      .limit(1);

    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const [images, variants, attrs, hotspots, assetRows, productReviews] = await Promise.all([
      db
        .select()
        .from(productImages)
        .where(eq(productImages.productId, product.id))
        .orderBy(asc(productImages.sortOrder)),
      db
        .select({
          id: productVariants.id,
          sku: productVariants.sku,
          name: productVariants.name,
          colorName: productVariants.colorName,
          colorHex: productVariants.colorHex,
          material: productVariants.material,
          size: productVariants.size,
          priceCents: productVariants.priceCents,
          configJson: productVariants.configJson,
          isDefault: productVariants.isDefault,
          totalStock: inventory.totalStock,
          reservedStock: inventory.reservedStock,
        })
        .from(productVariants)
        .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
        .where(and(eq(productVariants.productId, product.id), eq(productVariants.active, true)))
        .orderBy(desc(productVariants.isDefault), asc(productVariants.id)),
      db
        .select()
        .from(productAttributes)
        .where(eq(productAttributes.productId, product.id))
        .orderBy(asc(productAttributes.sortOrder)),
      db
        .select()
        .from(product3dHotspots)
        .where(eq(product3dHotspots.productId, product.id))
        .orderBy(asc(product3dHotspots.sortOrder)),
      db
        .select()
        .from(product3dAssets)
        .where(eq(product3dAssets.productId, product.id))
        .limit(1),
      db
        .select({
          id: reviews.id,
          rating: reviews.rating,
          title: reviews.title,
          comment: reviews.comment,
          verifiedPurchase: reviews.verifiedPurchase,
          createdAt: reviews.createdAt,
          authorName: users.fullName,
        })
        .from(reviews)
        .innerJoin(users, eq(reviews.userId, users.id))
        .where(and(eq(reviews.productId, product.id), eq(reviews.status, 'APPROVED')))
        .orderBy(desc(reviews.createdAt)),
    ]);

    const asset = assetRows[0] || null;
    let publishedModelVersion = null;
    if (asset?.publishedVersionId) {
      const [ver] = await db
        .select()
        .from(product3dModelVersions)
        .where(
          and(
            eq(product3dModelVersions.id, asset.publishedVersionId),
            eq(product3dModelVersions.status, 'PUBLISHED')
          )
        )
        .limit(1);
      publishedModelVersion = ver || null;
    }

    res.json({
      product: {
        ...product,
        images,
        variants: variants.map((v) => ({
          ...v,
          availableStock: Math.max(0, (v.totalStock ?? 0) - (v.reservedStock ?? 0)),
        })),
        attributes: attrs,
        hotspots,
        asset3d: asset
          ? {
              id: asset.id,
              primaryFormat: asset.primaryFormat,
              arReady: asset.arReady,
              usdzUrl: asset.usdzUrl,
              defaultCamera: asset.defaultCameraJson,
              publishedVersion: publishedModelVersion,
            }
          : null,
        reviews: productReviews,
      },
    });
  } catch (error) {
    console.error('GET /api/products/:slug failed:', error);
    res.status(500).json({ error: 'Failed to load product details.' });
  }
});

const reviewBodySchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(3).max(120),
  comment: z.string().trim().min(10).max(1500),
});

catalogRouter.post('/products/:slug/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = reviewBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid review data.', details: parsed.error.flatten() });
    }

    const slugParam = String(req.params.slug || '');
    const [product] = await db
      .select()
      .from(products)
      .where(eq(products.slug, slugParam))
      .limit(1);

    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    // Check whether user purchased this product
    const priorPurchase = await db
      .select({ id: orderItems.id })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(
        and(
          eq(orders.userId, req.authUser!.id),
          eq(orderItems.productId, product.id),
          inArray(orders.status, ['PAID', 'PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED'])
        )
      )
      .limit(1);

    const [inserted] = await db
      .insert(reviews)
      .values({
        productId: product.id,
        userId: req.authUser!.id,
        rating: parsed.data.rating,
        title: parsed.data.title,
        comment: parsed.data.comment,
        verifiedPurchase: priorPurchase.length > 0,
        status: 'APPROVED',
      })
      .onConflictDoUpdate({
        target: [reviews.userId, reviews.productId],
        set: {
          rating: parsed.data.rating,
          title: parsed.data.title,
          comment: parsed.data.comment,
          verifiedPurchase: priorPurchase.length > 0,
        },
      })
      .returning();

    await recordAuditLog({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'REVIEW_SUBMITTED',
      entityType: 'PRODUCT',
      entityId: product.id,
      metadata: { rating: parsed.data.rating, verifiedPurchase: priorPurchase.length > 0 },
    });

    res.status(201).json({ review: inserted });
  } catch (error) {
    console.error('POST /api/products/:slug/reviews failed:', error);
    res.status(500).json({ error: 'Could not save product review.' });
  }
});
