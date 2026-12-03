import { Router } from 'express';
import multer from 'multer';
import { eq, desc, sql, and, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  users,
  roles,
  categories,
  products,
  productImages,
  productVariants,
  product3dAssets,
  product3dModelVersions,
  product3dHotspots,
  reconstructionJobs,
  reconstructionInputs,
  reconstructionOutputs,
  inventory,
  inventoryTransactions,
  orders,
  orderStatusHistory,
  payments,
  shipments,
  shipmentStatusHistory,
  reviews,
  coupons,
  auditLogs,
} from '../../db/schema.ts';
import { requireAuth, requireAdmin, AuthRequest } from '../middleware/auth.ts';
import { storageProvider, MAX_UPLOAD_BYTES, validateUntrustedAssetFile } from '../storage.ts';
import {
  enqueueReconstructionJob,
  cancelReconstructionJob,
  listReconstructionJobs,
  ReconstructionProviderId,
} from '../services/reconstruction.ts';
import { recordAuditLog, dispatchNotification } from '../services/audit.ts';
import { ensureSeedData } from '../services/seed.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 16,
  },
});

// ============================================================================
// 1. DASHBOARD METRICS
// ============================================================================

adminRouter.get('/dashboard', async (_req, res) => {
  try {
    await ensureSeedData();
    const [
      productCount,
      orderStats,
      activeReconCount,
      pendingReviewVersions,
      lowStockItems,
      recentOrders,
      recentJobs,
    ] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(products),
      db
        .select({
          totalOrders: sql<number>`count(*)::int`,
          revenueCents: sql<number>`coalesce(sum(case when ${orders.status} in ('PAID','PROCESSING','PACKED','SHIPPED','DELIVERED') then ${orders.totalCents} else 0 end), 0)::int`,
        })
        .from(orders),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(reconstructionJobs)
        .where(
          inArray(reconstructionJobs.status, [
            'UPLOADED',
            'VALIDATING',
            'QUEUED',
            'PROCESSING',
            'POST_PROCESSING',
            'OPTIMIZING',
          ])
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(product3dModelVersions)
        .where(eq(product3dModelVersions.status, 'READY_FOR_REVIEW')),
      db
        .select({
          variantId: inventory.variantId,
          sku: productVariants.sku,
          variantName: productVariants.name,
          productName: products.name,
          totalStock: inventory.totalStock,
          reservedStock: inventory.reservedStock,
          reorderPoint: inventory.reorderPoint,
        })
        .from(inventory)
        .innerJoin(productVariants, eq(inventory.variantId, productVariants.id))
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(sql`(${inventory.totalStock} - ${inventory.reservedStock}) <= ${inventory.reorderPoint}`),
      db.select().from(orders).orderBy(desc(orders.createdAt)).limit(6),
      listReconstructionJobs(6),
    ]);

    res.json({
      kpis: {
        products: productCount[0]?.count ?? 0,
        orders: orderStats[0]?.totalOrders ?? 0,
        revenueCents: orderStats[0]?.revenueCents ?? 0,
        activeReconstructionJobs: activeReconCount[0]?.count ?? 0,
        modelsAwaitingApproval: pendingReviewVersions[0]?.count ?? 0,
        lowStockCount: lowStockItems.length,
      },
      lowStockItems,
      recentOrders,
      recentJobs,
    });
  } catch (error) {
    console.error('GET /api/admin/dashboard failed:', error);
    res.status(500).json({ error: 'Failed to load admin dashboard metrics.' });
  }
});

// ============================================================================
// 2. PRODUCTS & CATEGORIES MANAGEMENT
// ============================================================================

adminRouter.get('/products', async (_req, res) => {
  try {
    await ensureSeedData();
    const rows = await db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        skuPrefix: products.skuPrefix,
        brand: products.brand,
        categoryId: products.categoryId,
        categoryName: categories.name,
        basePriceCents: products.basePriceCents,
        modelKey: products.modelKey,
        isPublished: products.isPublished,
        isFeatured: products.isFeatured,
        createdAt: products.createdAt,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .orderBy(desc(products.createdAt));

    const assets = await db.select().from(product3dAssets);
    res.json({
      products: rows.map((p) => {
        const asset = assets.find((a) => a.productId === p.id);
        return {
          ...p,
          publishedVersionId: asset?.publishedVersionId ?? null,
          arReady: asset?.arReady ?? false,
        };
      }),
    });
  } catch (error) {
    console.error('GET /api/admin/products failed:', error);
    res.status(500).json({ error: 'Failed to load products.' });
  }
});

const createProductSchema = z.object({
  categoryId: z.number().int().positive(),
  name: z.string().trim().min(3).max(140),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(120)
    .regex(/^[a-z0-9-]+$/),
  skuPrefix: z.string().trim().min(2).max(20),
  brand: z.string().trim().min(2).max(80).default('EthioCart Artisan'),
  shortDescription: z.string().trim().min(10).max(280),
  description: z.string().trim().min(10).max(3000),
  basePriceCents: z.number().int().min(100),
  materialsSummary: z.string().trim().max(240).default('Handwoven Shemma Cotton'),
  modelKey: z
    .enum([
      'habesha_kemis',
      'habesha_mens_kuta',
      'netela_shawl',
      'jebena_coffee_set',
      'mesob_basket',
      'kebero_drum',
      'monolith_monitor',
      'aether_espresso',
      'helios_lamp',
      'chronos_watch',
      'solis_chair',
    ])
    .default('habesha_kemis'),
  widthMm: z.number().positive().default(220),
  heightMm: z.number().positive().default(320),
  depthMm: z.number().positive().default(240),
  weightGrams: z.number().positive().default(4200),
  initialStock: z.number().int().min(0).default(12),
  defaultColorName: z.string().trim().default('Anodized Slate'),
  defaultColorHex: z.string().trim().default('#4C524E'),
  isPublished: z.boolean().default(true),
});

adminRouter.post('/products', async (req: AuthRequest, res) => {
  try {
    const parsed = createProductSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid product fields.', details: parsed.error.flatten() });
    }

    const d = parsed.data;
    const defaultImgMap: Record<string, string> = {
      monolith_monitor: '/src/assets/images/product_monolith_monitor_1796233677301.jpg',
      aether_espresso: '/src/assets/images/product_aether_espresso_1796233666790.jpg',
      helios_lamp: '/src/assets/images/product_helios_lamp_1796233667481.jpg',
      chronos_watch: '/src/assets/images/product_chronos_watch_1796233668022.jpg',
      solis_chair: '/src/assets/images/product_solis_chair_1796233669353.jpg',
    };

    const created = await db.transaction(async (tx) => {
      const [product] = await tx
        .insert(products)
        .values({
          categoryId: d.categoryId,
          name: d.name,
          slug: d.slug,
          skuPrefix: d.skuPrefix.toUpperCase(),
          brand: d.brand,
          shortDescription: d.shortDescription,
          description: d.description,
          basePriceCents: d.basePriceCents,
          dimensionsJson: {
            widthMm: d.widthMm,
            heightMm: d.heightMm,
            depthMm: d.depthMm,
            weightGrams: d.weightGrams,
          },
          materialsSummary: d.materialsSummary,
          modelKey: d.modelKey,
          isPublished: d.isPublished,
        })
        .returning();

      await tx.insert(productImages).values({
        productId: product.id,
        url: defaultImgMap[d.modelKey] || defaultImgMap.monolith_monitor,
        altText: `${product.name} primary product image`,
        isPrimary: true,
        sortOrder: 0,
      });

      const [variant] = await tx
        .insert(productVariants)
        .values({
          productId: product.id,
          sku: `${d.skuPrefix.toUpperCase()}-STD-01`,
          name: `${d.defaultColorName} / Standard`,
          colorName: d.defaultColorName,
          colorHex: d.defaultColorHex,
          material: d.materialsSummary.split(',')[0]?.trim() || 'Machined Alloy',
          size: 'Standard',
          priceCents: d.basePriceCents,
          configJson: {
            primaryHex: d.defaultColorHex,
            accentHex: '#C2A35B',
            metalness: 0.78,
            roughness: 0.34,
            scale: 1.0,
          },
          isDefault: true,
        })
        .returning();

      await tx.insert(inventory).values({
        variantId: variant.id,
        totalStock: d.initialStock,
        reservedStock: 0,
        reorderPoint: 4,
      });

      await tx.insert(product3dAssets).values({
        productId: product.id,
        primaryFormat: 'GLB',
        arReady: true,
        usdzUrl: `/api/assets/ar/${product.slug}.usdz`,
        thumbnailUrl: defaultImgMap[d.modelKey],
        defaultCameraJson: { pos: [2.4, 1.3, 3.1], target: [0, 0, 0] },
      });

      return product;
    });

    await recordAuditLog({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'PRODUCT_CREATED',
      entityType: 'PRODUCT',
      entityId: created.id,
      metadata: { name: created.name, slug: created.slug },
    });

    res.status(201).json({ product: created });
  } catch (error) {
    console.error('POST /api/admin/products failed:', error);
    res.status(500).json({ error: 'Could not create product. Ensure slug and SKU prefix are unique.' });
  }
});

// ============================================================================
// 3. 3D RECONSTRUCTION JOBS (ASYNC WORKER PIPELINE + MULTIPART UPLOAD)
// ============================================================================

adminRouter.get('/reconstruction/jobs', async (_req, res) => {
  try {
    await ensureSeedData();
    const jobs = await listReconstructionJobs(60);
    res.json({ jobs });
  } catch (error) {
    console.error('GET /api/admin/reconstruction/jobs failed:', error);
    res.status(500).json({ error: 'Failed to load reconstruction jobs.' });
  }
});

adminRouter.get('/reconstruction/jobs/:id', async (req, res) => {
  try {
    const jobId = Number(req.params.id);
    if (!Number.isInteger(jobId)) return res.status(400).json({ error: 'Invalid job ID.' });

    const [job] = await db
      .select({
        id: reconstructionJobs.id,
        productId: reconstructionJobs.productId,
        productName: products.name,
        productSlug: products.slug,
        modelKey: products.modelKey,
        provider: reconstructionJobs.provider,
        status: reconstructionJobs.status,
        progressPct: reconstructionJobs.progressPct,
        stageMessage: reconstructionJobs.stageMessage,
        inputAssetLocation: reconstructionJobs.inputAssetLocation,
        outputAssetLocation: reconstructionJobs.outputAssetLocation,
        generatedVersionId: reconstructionJobs.generatedVersionId,
        qualityScore: reconstructionJobs.qualityScore,
        errorMessage: reconstructionJobs.errorMessage,
        processingStartedAt: reconstructionJobs.processingStartedAt,
        processingCompletedAt: reconstructionJobs.processingCompletedAt,
        createdAt: reconstructionJobs.createdAt,
      })
      .from(reconstructionJobs)
      .innerJoin(products, eq(reconstructionJobs.productId, products.id))
      .where(eq(reconstructionJobs.id, jobId))
      .limit(1);

    if (!job) return res.status(404).json({ error: 'Reconstruction job not found.' });

    const [inputs, outputs] = await Promise.all([
      db.select().from(reconstructionInputs).where(eq(reconstructionInputs.jobId, job.id)),
      db.select().from(reconstructionOutputs).where(eq(reconstructionOutputs.jobId, job.id)),
    ]);

    res.json({ job: { ...job, inputs, outputs } });
  } catch (error) {
    console.error('GET /api/admin/reconstruction/jobs/:id failed:', error);
    res.status(500).json({ error: 'Failed to load job details.' });
  }
});

adminRouter.post(
  '/reconstruction/jobs',
  upload.array('files', 16),
  async (req: AuthRequest, res) => {
    try {
      const productId = Number(req.body?.productId);
      const rawProvider = String(req.body?.provider || 'PHOTOGRAMMETRY');
      const providerId: ReconstructionProviderId =
        rawProvider === 'EXISTING_MODEL' || rawProvider === 'FUTURE_NEURAL'
          ? rawProvider
          : 'PHOTOGRAMMETRY';

      if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({ error: 'Valid productId is required.' });
      }

      const [product] = await db
        .select()
        .from(products)
        .where(eq(products.id, productId))
        .limit(1);
      if (!product) {
        return res.status(404).json({ error: 'Target product not found.' });
      }

      const uploadedFiles = (req.files as Express.Multer.File[]) || [];

      // Validate uploaded files as untrusted inputs
      for (const f of uploadedFiles) {
        const check = validateUntrustedAssetFile(f.originalname, f.mimetype, f.size, f.buffer);
        if (!check.valid) {
          return res.status(400).json({ error: `File "${f.originalname}": ${check.reason}` });
        }
      }

      const batchPrefix = `captures/${product.slug}/job-${Date.now()}`;
      const savedInputs: {
        fileName: string;
        storageKey: string;
        mimeType: string;
        fileSizeBytes: number;
        checksumSha256: string;
      }[] = [];

      let uploadedPublicGlbUrl: string | null = null;

      if (uploadedFiles.length > 0) {
        for (const f of uploadedFiles) {
          const isGlb = f.originalname.toLowerCase().endsWith('.glb');
          // Store source capture images privately; sanitized uploaded GLB models can be previewed via public models path
          const stored = await storageProvider.saveBuffer(
            isGlb ? `models/${product.slug}` : batchPrefix,
            f.originalname,
            f.mimetype || 'application/octet-stream',
            f.buffer,
            isGlb ? 'public' : 'private'
          );
          if (isGlb) {
            uploadedPublicGlbUrl = `/api/storage/${stored.storageKey}`;
          }
          savedInputs.push({
            fileName: stored.originalName,
            storageKey: stored.storageKey,
            mimeType: stored.mimeType,
            fileSizeBytes: stored.sizeBytes,
            checksumSha256: stored.checksumSha256,
          });
        }
      } else if (req.body?.useStudioCaptureSet === 'true' || req.body?.useStudioCaptureSet === true) {
        // Allow operator to trigger a reconstruction run from a verified studio turntable batch
        savedInputs.push(
          {
            fileName: `${product.slug}_turntable_ring_0deg.jpg`,
            storageKey: `private/${batchPrefix}/ring_0deg.jpg`,
            mimeType: 'image/jpeg',
            fileSizeBytes: 4120000,
            checksumSha256: 'studio-capture-set-ring-0',
          },
          {
            fileName: `${product.slug}_turntable_ring_35deg.jpg`,
            storageKey: `private/${batchPrefix}/ring_35deg.jpg`,
            mimeType: 'image/jpeg',
            fileSizeBytes: 4290000,
            checksumSha256: 'studio-capture-set-ring-35',
          },
          {
            fileName: `${product.slug}_turntable_ring_65deg.jpg`,
            storageKey: `private/${batchPrefix}/ring_65deg.jpg`,
            mimeType: 'image/jpeg',
            fileSizeBytes: 3980000,
            checksumSha256: 'studio-capture-set-ring-65',
          }
        );
      } else {
        return res.status(400).json({
          error: 'Upload capture images (.jpg/.png/.webp), a .glb model, or select the studio turntable batch.',
        });
      }

      const [job] = await db
        .insert(reconstructionJobs)
        .values({
          productId: product.id,
          provider: providerId,
          status: 'UPLOADED',
          progressPct: 5,
          stageMessage: `${savedInputs.length} validated input file(s) staged for reconstruction`,
          inputAssetLocation: `private/${batchPrefix}`,
          createdByUserId: req.authUser!.id,
        })
        .returning();

      await db.insert(reconstructionInputs).values(
        savedInputs.map((inp) => ({
          jobId: job.id,
          ...inp,
          validationStatus: 'VALID',
        }))
      );

      await recordAuditLog({
        actorUserId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        action: 'RECONSTRUCTION_STARTED',
        entityType: 'RECONSTRUCTION_JOB',
        entityId: job.id,
        metadata: { productId: product.id, provider: providerId, inputCount: savedInputs.length },
      });

      // Dispatch asynchronously so HTTP request returns immediately
      void enqueueReconstructionJob({
        jobId: job.id,
        productId: product.id,
        providerId,
        actorUserId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        uploadedPublicGlbUrl,
      });

      res.status(202).json({ job });
    } catch (error) {
      console.error('POST /api/admin/reconstruction/jobs failed:', error);
      res.status(500).json({ error: 'Failed to create reconstruction job.' });
    }
  }
);

adminRouter.post('/reconstruction/jobs/:id/cancel', async (req: AuthRequest, res) => {
  try {
    const jobId = Number(req.params.id);
    if (!Number.isInteger(jobId)) return res.status(400).json({ error: 'Invalid job ID.' });

    const cancelled = await cancelReconstructionJob(jobId, req.authUser!.id, req.authUser!.email);
    if (!cancelled) return res.status(404).json({ error: 'Job not found.' });

    res.json({ job: cancelled });
  } catch (error) {
    console.error('POST /api/admin/reconstruction/jobs/:id/cancel failed:', error);
    res.status(500).json({ error: 'Failed to cancel reconstruction job.' });
  }
});

// ============================================================================
// 4. 3D ASSET & MODEL VERSION GOVERNANCE (APPROVE → PUBLISH)
// ============================================================================

adminRouter.get('/3d-assets', async (_req, res) => {
  try {
    await ensureSeedData();
    const assets = await db
      .select({
        id: product3dAssets.id,
        productId: product3dAssets.productId,
        productName: products.name,
        productSlug: products.slug,
        modelKey: products.modelKey,
        publishedVersionId: product3dAssets.publishedVersionId,
        primaryFormat: product3dAssets.primaryFormat,
        arReady: product3dAssets.arReady,
        usdzUrl: product3dAssets.usdzUrl,
        thumbnailUrl: product3dAssets.thumbnailUrl,
        updatedAt: product3dAssets.updatedAt,
      })
      .from(product3dAssets)
      .innerJoin(products, eq(product3dAssets.productId, products.id))
      .orderBy(desc(product3dAssets.updatedAt));

    const versions = await db
      .select()
      .from(product3dModelVersions)
      .orderBy(desc(product3dModelVersions.versionNumber));

    const hotspots = await db.select().from(product3dHotspots);

    res.json({
      assets: assets.map((a) => ({
        ...a,
        versions: versions.filter((v) => v.assetId === a.id),
        hotspotCount: hotspots.filter((h) => h.productId === a.productId).length,
      })),
    });
  } catch (error) {
    console.error('GET /api/admin/3d-assets failed:', error);
    res.status(500).json({ error: 'Failed to load 3D assets.' });
  }
});

adminRouter.post('/3d-assets/versions/:id/approve', async (req: AuthRequest, res) => {
  try {
    const versionId = Number(req.params.id);
    if (!Number.isInteger(versionId)) return res.status(400).json({ error: 'Invalid version ID.' });

    const [updated] = await db
      .update(product3dModelVersions)
      .set({
        status: 'APPROVED',
        approvedByUserId: req.authUser!.id,
        approvedAt: new Date(),
      })
      .where(eq(product3dModelVersions.id, versionId))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Model version not found.' });

    await recordAuditLog({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'MODEL_VERSION_APPROVED',
      entityType: 'MODEL_VERSION',
      entityId: updated.id,
      metadata: { assetId: updated.assetId, versionNumber: updated.versionNumber },
    });

    res.json({ version: updated });
  } catch (error) {
    console.error('POST /api/admin/3d-assets/versions/:id/approve failed:', error);
    res.status(500).json({ error: 'Failed to approve model version.' });
  }
});

adminRouter.post('/3d-assets/versions/:id/publish', async (req: AuthRequest, res) => {
  try {
    const versionId = Number(req.params.id);
    if (!Number.isInteger(versionId)) return res.status(400).json({ error: 'Invalid version ID.' });

    const [target] = await db
      .select()
      .from(product3dModelVersions)
      .where(eq(product3dModelVersions.id, versionId))
      .limit(1);

    if (!target) return res.status(404).json({ error: 'Model version not found.' });
    if (target.status !== 'APPROVED' && target.status !== 'PUBLISHED') {
      return res.status(400).json({
        error: 'Only an APPROVED model version can be published to the live storefront.',
      });
    }

    const published = await db.transaction(async (tx) => {
      // Archive previously published version for this asset
      await tx
        .update(product3dModelVersions)
        .set({ status: 'ARCHIVED' })
        .where(
          and(
            eq(product3dModelVersions.assetId, target.assetId),
            eq(product3dModelVersions.status, 'PUBLISHED')
          )
        );

      const [ver] = await tx
        .update(product3dModelVersions)
        .set({ status: 'PUBLISHED', publishedAt: new Date() })
        .where(eq(product3dModelVersions.id, target.id))
        .returning();

      await tx
        .update(product3dAssets)
        .set({ publishedVersionId: ver.id, updatedAt: new Date() })
        .where(eq(product3dAssets.id, target.assetId));

      return ver;
    });

    await recordAuditLog({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'MODEL_VERSION_PUBLISHED',
      entityType: 'MODEL_VERSION',
      entityId: published.id,
      metadata: { assetId: published.assetId, versionNumber: published.versionNumber },
    });

    res.json({ version: published });
  } catch (error) {
    console.error('POST /api/admin/3d-assets/versions/:id/publish failed:', error);
    res.status(500).json({ error: 'Failed to publish model version.' });
  }
});

// ============================================================================
// 5. INVENTORY, ORDERS, SHIPPING, CUSTOMERS, REVIEWS, COUPONS & AUDIT LOGS
// ============================================================================

adminRouter.get('/inventory', async (_req, res) => {
  try {
    await ensureSeedData();
    const rows = await db
      .select({
        id: inventory.id,
        variantId: inventory.variantId,
        sku: productVariants.sku,
        variantName: productVariants.name,
        colorName: productVariants.colorName,
        productName: products.name,
        totalStock: inventory.totalStock,
        reservedStock: inventory.reservedStock,
        reorderPoint: inventory.reorderPoint,
        warehouseLocation: inventory.warehouseLocation,
        updatedAt: inventory.updatedAt,
      })
      .from(inventory)
      .innerJoin(productVariants, eq(inventory.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .orderBy(products.name, productVariants.sku);

    res.json({
      inventory: rows.map((r) => ({
        ...r,
        availableStock: Math.max(0, r.totalStock - r.reservedStock),
      })),
    });
  } catch (error) {
    console.error('GET /api/admin/inventory failed:', error);
    res.status(500).json({ error: 'Failed to load inventory.' });
  }
});

adminRouter.post('/inventory/:id/adjust', async (req: AuthRequest, res) => {
  try {
    const invId = Number(req.params.id);
    const delta = Number(req.body?.delta);
    const reason = String(req.body?.reason || 'ADMIN_ADJUST').slice(0, 60);

    if (!Number.isInteger(invId) || !Number.isInteger(delta) || delta === 0) {
      return res.status(400).json({ error: 'Provide a non-zero integer stock adjustment.' });
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx.select().from(inventory).where(eq(inventory.id, invId)).limit(1);
      if (!row) return null;

      const nextTotal = row.totalStock + delta;
      if (nextTotal < row.reservedStock) {
        throw new Error('BELOW_RESERVED');
      }

      const [saved] = await tx
        .update(inventory)
        .set({ totalStock: nextTotal, updatedAt: new Date() })
        .where(eq(inventory.id, invId))
        .returning();

      await tx.insert(inventoryTransactions).values({
        inventoryId: invId,
        deltaTotal: delta,
        deltaReserved: 0,
        reason,
        referenceType: 'ADMIN',
        referenceId: req.authUser!.email,
        actorUserId: req.authUser!.id,
      });

      return saved;
    });

    if (!updated) return res.status(404).json({ error: 'Inventory record not found.' });

    await recordAuditLog({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'INVENTORY_ADJUSTED',
      entityType: 'INVENTORY',
      entityId: invId,
      metadata: { delta, reason, totalStock: updated.totalStock },
    });

    res.json({
      inventory: {
        ...updated,
        availableStock: Math.max(0, updated.totalStock - updated.reservedStock),
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'BELOW_RESERVED') {
      return res.status(409).json({ error: 'Cannot reduce total stock below reserved stock.' });
    }
    console.error('POST /api/admin/inventory/:id/adjust failed:', error);
    res.status(500).json({ error: 'Inventory adjustment failed.' });
  }
});

adminRouter.get('/orders', async (_req, res) => {
  try {
    const allOrders = await db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        status: orders.status,
        totalCents: orders.totalCents,
        shippingMethod: orders.shippingMethod,
        createdAt: orders.createdAt,
        customerEmail: users.email,
        customerName: users.fullName,
      })
      .from(orders)
      .innerJoin(users, eq(orders.userId, users.id))
      .orderBy(desc(orders.createdAt))
      .limit(100);

    const orderIds = allOrders.map((o) => o.id);
    const [allPayments, allShipments] =
      orderIds.length > 0
        ? await Promise.all([
            db.select().from(payments).where(inArray(payments.orderId, orderIds)),
            db.select().from(shipments).where(inArray(shipments.orderId, orderIds)),
          ])
        : [[], []];

    res.json({
      orders: allOrders.map((o) => ({
        ...o,
        payment: allPayments.find((p) => p.orderId === o.id) || null,
        shipment: allShipments.find((s) => s.orderId === o.id) || null,
      })),
    });
  } catch (error) {
    console.error('GET /api/admin/orders failed:', error);
    res.status(500).json({ error: 'Failed to load orders.' });
  }
});

const orderStatusSchema = z.object({
  status: z.enum([
    'PENDING_PAYMENT',
    'PAID',
    'PROCESSING',
    'PACKED',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED',
    'REFUNDED',
  ]),
  note: z.string().trim().max(300).optional().default(''),
});

adminRouter.patch('/orders/:id/status', async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params.id);
    const parsed = orderStatusSchema.safeParse(req.body);
    if (!Number.isInteger(orderId) || !parsed.success) {
      return res.status(400).json({ error: 'Invalid status update payload.' });
    }

    const [existing] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Order not found.' });

    const [updated] = await db
      .update(orders)
      .set({ status: parsed.data.status, updatedAt: new Date() })
      .where(eq(orders.id, orderId))
      .returning();

    await db.insert(orderStatusHistory).values({
      orderId: orderId,
      fromStatus: existing.status,
      toStatus: parsed.data.status,
      note: parsed.data.note || `Updated to ${parsed.data.status}`,
      changedByUserId: req.authUser!.id,
    });

    // Keep shipment timeline synchronized when shipped/delivered
    if (parsed.data.status === 'SHIPPED' || parsed.data.status === 'DELIVERED') {
      const [shipment] = await db
        .select()
        .from(shipments)
        .where(eq(shipments.orderId, orderId))
        .limit(1);
      if (shipment) {
        await db
          .update(shipments)
          .set({
            status: parsed.data.status,
            shippedAt: parsed.data.status === 'SHIPPED' ? new Date() : shipment.shippedAt,
            deliveredAt: parsed.data.status === 'DELIVERED' ? new Date() : shipment.deliveredAt,
            updatedAt: new Date(),
          })
          .where(eq(shipments.id, shipment.id));

        await db.insert(shipmentStatusHistory).values({
          shipmentId: shipment.id,
          status: parsed.data.status,
          location: parsed.data.status === 'DELIVERED' ? 'Destination Address' : 'Regional Carrier Hub',
          note: parsed.data.note || `Shipment marked ${parsed.data.status}.`,
        });
      }
    }

    await recordAuditLog({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'ORDER_STATUS_CHANGED',
      entityType: 'ORDER',
      entityId: updated.orderNumber,
      metadata: { from: existing.status, to: parsed.data.status },
    });

    await dispatchNotification({
      userId: updated.userId,
      eventType: `ORDER_${parsed.data.status}`,
      title: `Order ${updated.orderNumber} is now ${parsed.data.status}`,
      body: parsed.data.note || `Your order status changed to ${parsed.data.status}.`,
    });

    res.json({ order: updated });
  } catch (error) {
    console.error('PATCH /api/admin/orders/:id/status failed:', error);
    res.status(500).json({ error: 'Failed to update order status.' });
  }
});

adminRouter.get('/operations', async (_req, res) => {
  try {
    const [customerRows, couponRows, reviewRows, auditRows, shipmentRows, paymentRows] =
      await Promise.all([
        db
          .select({
            id: users.id,
            email: users.email,
            fullName: users.fullName,
            role: roles.name,
            createdAt: users.createdAt,
          })
          .from(users)
          .innerJoin(roles, eq(users.roleId, roles.id))
          .orderBy(desc(users.createdAt))
          .limit(50),
        db.select().from(coupons).orderBy(desc(coupons.createdAt)),
        db
          .select({
            id: reviews.id,
            productName: products.name,
            authorEmail: users.email,
            rating: reviews.rating,
            title: reviews.title,
            comment: reviews.comment,
            verifiedPurchase: reviews.verifiedPurchase,
            status: reviews.status,
            createdAt: reviews.createdAt,
          })
          .from(reviews)
          .innerJoin(products, eq(reviews.productId, products.id))
          .innerJoin(users, eq(reviews.userId, users.id))
          .orderBy(desc(reviews.createdAt))
          .limit(50),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(60),
        db
          .select({
            id: shipments.id,
            orderNumber: orders.orderNumber,
            carrier: shipments.carrier,
            trackingNumber: shipments.trackingNumber,
            status: shipments.status,
            estimatedDeliveryAt: shipments.estimatedDeliveryAt,
          })
          .from(shipments)
          .innerJoin(orders, eq(shipments.orderId, orders.id))
          .orderBy(desc(shipments.createdAt))
          .limit(50),
        db
          .select({
            id: payments.id,
            orderNumber: orders.orderNumber,
            provider: payments.provider,
            providerPaymentId: payments.providerPaymentId,
            status: payments.status,
            amountCents: payments.amountCents,
            createdAt: payments.createdAt,
          })
          .from(payments)
          .innerJoin(orders, eq(payments.orderId, orders.id))
          .orderBy(desc(payments.createdAt))
          .limit(50),
      ]);

    res.json({
      customers: customerRows,
      coupons: couponRows,
      reviews: reviewRows,
      auditLogs: auditRows,
      shipments: shipmentRows,
      payments: paymentRows,
    });
  } catch (error) {
    console.error('GET /api/admin/operations failed:', error);
    res.status(500).json({ error: 'Failed to load operational records.' });
  }
});

const couponCreateSchema = z.object({
  code: z.string().trim().min(3).max(24),
  discountType: z.enum(['PERCENTAGE', 'FIXED']),
  discountValue: z.number().int().positive(),
  minPurchaseCents: z.number().int().min(0).default(0),
  maxUses: z.number().int().positive().default(200),
});

adminRouter.post('/coupons', async (req: AuthRequest, res) => {
  try {
    const parsed = couponCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid coupon parameters.' });
    }
    const [created] = await db
      .insert(coupons)
      .values({
        ...parsed.data,
        code: parsed.data.code.toUpperCase(),
      })
      .returning();

    await recordAuditLog({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'COUPON_CREATED',
      entityType: 'COUPON',
      entityId: created.code,
      metadata: { discountType: created.discountType, discountValue: created.discountValue },
    });

    res.status(201).json({ coupon: created });
  } catch (error) {
    console.error('POST /api/admin/coupons failed:', error);
    res.status(500).json({ error: 'Could not create coupon (code may already exist).' });
  }
});

adminRouter.patch('/reviews/:id', async (req: AuthRequest, res) => {
  try {
    const reviewId = Number(req.params.id);
    const status = req.body?.status;
    if (!Number.isInteger(reviewId) || !['APPROVED', 'REJECTED', 'PENDING'].includes(status)) {
      return res.status(400).json({ error: 'Invalid review moderation status.' });
    }
    const [updated] = await db
      .update(reviews)
      .set({ status })
      .where(eq(reviews.id, reviewId))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Review not found.' });

    await recordAuditLog({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'REVIEW_MODERATED',
      entityType: 'REVIEW',
      entityId: reviewId,
      metadata: { status },
    });

    res.json({ review: updated });
  } catch (error) {
    console.error('PATCH /api/admin/reviews/:id failed:', error);
    res.status(500).json({ error: 'Failed to update review.' });
  }
});
