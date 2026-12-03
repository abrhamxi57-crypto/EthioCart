import crypto from 'node:crypto';
import { Router } from 'express';
import { eq, and, desc, sql, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  users,
  addresses,
  carts,
  cartItems,
  wishlists,
  wishlistItems,
  products,
  productImages,
  productVariants,
  inventory,
  inventoryTransactions,
  coupons,
  couponUsage,
  orders,
  orderItems,
  orderStatusHistory,
  payments,
  paymentTransactions,
  shipments,
  shipmentStatusHistory,
} from '../../db/schema.ts';
import { optionalAuth, requireAuth, AuthRequest } from '../middleware/auth.ts';
import { ensureSeedData } from '../services/seed.ts';
import { paymentProvider, processVerifiedPaymentWebhook } from '../services/payment.ts';
import { recordAuditLog, dispatchNotification } from '../services/audit.ts';

export const commerceRouter = Router();

const SHIPPING_METHODS: Record<string, { label: string; costCents: number; eta: string }> = {
  STANDARD_GROUND: { label: 'Addis Ababa & Regional Courier', costCents: 0, eta: '3–5 business days' },
  EXPRESS_AIR: { label: 'Ethiopian Express Air Cargo', costCents: 45000, eta: '1–2 business days' },
  WHITE_GLOVE: { label: 'Artisan White-Glove Delivery', costCents: 95000, eta: 'Scheduled window' },
};

async function resolveCart(req: AuthRequest) {
  const guestTokenHeader = req.headers['x-guest-cart-token'];
  const guestToken =
    typeof guestTokenHeader === 'string' && guestTokenHeader.length >= 8
      ? guestTokenHeader.slice(0, 64)
      : null;

  if (req.authUser) {
    let [userCart] = await db
      .select()
      .from(carts)
      .where(eq(carts.userId, req.authUser.id))
      .limit(1);

    if (!userCart) {
      const [created] = await db
        .insert(carts)
        .values({ userId: req.authUser.id })
        .onConflictDoNothing()
        .returning();
      userCart =
        created ||
        (await db.select().from(carts).where(eq(carts.userId, req.authUser.id)).limit(1))[0];
    }

    // Merge guest cart items on sign-in if guestToken provided
    if (guestToken) {
      const [guestCart] = await db
        .select()
        .from(carts)
        .where(eq(carts.guestToken, guestToken))
        .limit(1);
      if (guestCart && guestCart.id !== userCart.id) {
        const gItems = await db
          .select()
          .from(cartItems)
          .where(eq(cartItems.cartId, guestCart.id));
        for (const gi of gItems) {
          const [existing] = await db
            .select()
            .from(cartItems)
            .where(and(eq(cartItems.cartId, userCart.id), eq(cartItems.variantId, gi.variantId)))
            .limit(1);
          if (existing) {
            await db
              .update(cartItems)
              .set({ quantity: existing.quantity + gi.quantity, updatedAt: new Date() })
              .where(eq(cartItems.id, existing.id));
          } else {
            await db.insert(cartItems).values({
              cartId: userCart.id,
              productId: gi.productId,
              variantId: gi.variantId,
              quantity: gi.quantity,
              configurationJson: gi.configurationJson,
            });
          }
        }
        await db.delete(carts).where(eq(carts.id, guestCart.id));
      }
    }

    return userCart;
  }

  if (guestToken) {
    const [existing] = await db
      .select()
      .from(carts)
      .where(eq(carts.guestToken, guestToken))
      .limit(1);
    if (existing) return existing;

    const [created] = await db
      .insert(carts)
      .values({ guestToken })
      .onConflictDoNothing()
      .returning();
    if (created) return created;
    return (await db.select().from(carts).where(eq(carts.guestToken, guestToken)).limit(1))[0];
  }

  return null;
}

async function hydrateCart(cartId: number) {
  const rows = await db
    .select({
      id: cartItems.id,
      productId: cartItems.productId,
      variantId: cartItems.variantId,
      quantity: cartItems.quantity,
      configurationJson: cartItems.configurationJson,
      productName: products.name,
      productSlug: products.slug,
      variantName: productVariants.name,
      sku: productVariants.sku,
      colorName: productVariants.colorName,
      colorHex: productVariants.colorHex,
      material: productVariants.material,
      size: productVariants.size,
      unitPriceCents: productVariants.priceCents,
      totalStock: inventory.totalStock,
      reservedStock: inventory.reservedStock,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .innerJoin(productVariants, eq(cartItems.variantId, productVariants.id))
    .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
    .where(eq(cartItems.cartId, cartId))
    .orderBy(desc(cartItems.createdAt));

  const productIds = Array.from(new Set(rows.map((r) => r.productId)));
  const imgs =
    productIds.length > 0
      ? await db
          .select()
          .from(productImages)
          .where(inArray(productImages.productId, productIds))
      : [];

  const items = rows.map((r) => {
    const img = imgs.find((i) => i.productId === r.productId);
    const availableStock = Math.max(0, (r.totalStock ?? 0) - (r.reservedStock ?? 0));
    return {
      ...r,
      imageUrl: img?.url || '',
      availableStock,
      subtotalCents: r.unitPriceCents * r.quantity,
    };
  });

  const subtotalCents = items.reduce((sum, i) => sum + i.subtotalCents, 0);
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return { cartId, items, subtotalCents, itemCount };
}

// ----------------------------------------------------------------------------
// PROFILE & ADDRESSES
// ----------------------------------------------------------------------------

commerceRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userAddresses = await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, req.authUser!.id))
      .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));

    res.json({ user: req.authUser, addresses: userAddresses });
  } catch (error) {
    console.error('GET /api/me failed:', error);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

const profileSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).optional().default(''),
});

commerceRouter.patch('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid profile details.' });
    }
    const [updated] = await db
      .update(users)
      .set({
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.authUser!.id))
      .returning();

    res.json({ user: { ...req.authUser, fullName: updated.fullName, phone: updated.phone } });
  } catch (error) {
    console.error('PATCH /api/me failed:', error);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

const addressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  recipientName: z.string().trim().min(2).max(120),
  line1: z.string().trim().min(3).max(180),
  line2: z.string().trim().max(180).optional().default(''),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().max(100).optional().default(''),
  postalCode: z.string().trim().min(2).max(30),
  country: z.string().trim().min(2).max(60).default('US'),
  phone: z.string().trim().max(40).optional().default(''),
  isDefault: z.boolean().optional().default(false),
});

commerceRouter.post('/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid address fields.' });
    }

    if (parsed.data.isDefault) {
      await db
        .update(addresses)
        .set({ isDefault: false })
        .where(eq(addresses.userId, req.authUser!.id));
    }

    const [created] = await db
      .insert(addresses)
      .values({ ...parsed.data, userId: req.authUser!.id })
      .returning();

    res.status(201).json({ address: created });
  } catch (error) {
    console.error('POST /api/addresses failed:', error);
    res.status(500).json({ error: 'Failed to save address.' });
  }
});

commerceRouter.delete('/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const addrId = Number(req.params.id);
    if (!Number.isInteger(addrId)) return res.status(400).json({ error: 'Invalid address ID.' });

    await db
      .delete(addresses)
      .where(and(eq(addresses.id, addrId), eq(addresses.userId, req.authUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/addresses/:id failed:', error);
    res.status(500).json({ error: 'Failed to delete address.' });
  }
});

// ----------------------------------------------------------------------------
// CART (AUTHORITATIVE SERVER PRICING)
// ----------------------------------------------------------------------------

commerceRouter.get('/cart', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const cart = await resolveCart(req);
    if (!cart) {
      return res.json({ cartId: null, items: [], subtotalCents: 0, itemCount: 0 });
    }
    res.json(await hydrateCart(cart.id));
  } catch (error) {
    console.error('GET /api/cart failed:', error);
    res.status(500).json({ error: 'Failed to load cart.' });
  }
});

const addToCartSchema = z.object({
  productId: z.number().int().positive(),
  variantId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(20).default(1),
  configuration: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});

commerceRouter.post('/cart/items', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const parsed = addToCartSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid cart item payload.' });
    }

    const cart = await resolveCart(req);
    if (!cart) {
      return res.status(400).json({ error: 'Missing cart session token or user authentication.' });
    }

    const [variant] = await db
      .select({
        id: productVariants.id,
        productId: productVariants.productId,
        colorName: productVariants.colorName,
        material: productVariants.material,
        size: productVariants.size,
        totalStock: inventory.totalStock,
        reservedStock: inventory.reservedStock,
      })
      .from(productVariants)
      .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
      .where(
        and(
          eq(productVariants.id, parsed.data.variantId),
          eq(productVariants.productId, parsed.data.productId),
          eq(productVariants.active, true)
        )
      )
      .limit(1);

    if (!variant) {
      return res.status(404).json({ error: 'Selected variant is unavailable.' });
    }

    const availableStock = Math.max(0, (variant.totalStock ?? 0) - (variant.reservedStock ?? 0));

    const [existing] = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.variantId, variant.id)))
      .limit(1);

    const desiredQty = (existing?.quantity || 0) + parsed.data.quantity;
    if (desiredQty > availableStock) {
      return res.status(409).json({
        error: `Only ${availableStock} unit(s) currently available for this finish.`,
      });
    }

    const configSnapshot = {
      color: variant.colorName,
      material: variant.material,
      size: variant.size,
      ...(parsed.data.configuration || {}),
    };

    if (existing) {
      await db
        .update(cartItems)
        .set({
          quantity: desiredQty,
          configurationJson: configSnapshot,
          updatedAt: new Date(),
        })
        .where(eq(cartItems.id, existing.id));
    } else {
      await db.insert(cartItems).values({
        cartId: cart.id,
        productId: variant.productId,
        variantId: variant.id,
        quantity: parsed.data.quantity,
        configurationJson: configSnapshot,
      });
    }

    res.status(201).json(await hydrateCart(cart.id));
  } catch (error) {
    console.error('POST /api/cart/items failed:', error);
    res.status(500).json({ error: 'Could not add item to bag.' });
  }
});

commerceRouter.patch('/cart/items/:id', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const itemId = Number(req.params.id);
    const quantity = Number(req.body?.quantity);
    if (!Number.isInteger(itemId) || !Number.isInteger(quantity) || quantity < 0 || quantity > 20) {
      return res.status(400).json({ error: 'Invalid quantity.' });
    }

    const cart = await resolveCart(req);
    if (!cart) return res.status(404).json({ error: 'Cart not found.' });

    const [item] = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cart.id)))
      .limit(1);

    if (!item) return res.status(404).json({ error: 'Cart item not found.' });

    if (quantity === 0) {
      await db.delete(cartItems).where(eq(cartItems.id, item.id));
    } else {
      const [inv] = await db
        .select()
        .from(inventory)
        .where(eq(inventory.variantId, item.variantId))
        .limit(1);
      const available = Math.max(0, (inv?.totalStock ?? 0) - (inv?.reservedStock ?? 0));
      if (quantity > available) {
        return res.status(409).json({ error: `Only ${available} unit(s) available.` });
      }
      await db
        .update(cartItems)
        .set({ quantity, updatedAt: new Date() })
        .where(eq(cartItems.id, item.id));
    }

    res.json(await hydrateCart(cart.id));
  } catch (error) {
    console.error('PATCH /api/cart/items/:id failed:', error);
    res.status(500).json({ error: 'Failed to update cart item.' });
  }
});

commerceRouter.delete('/cart/items/:id', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const itemId = Number(req.params.id);
    const cart = await resolveCart(req);
    if (!cart || !Number.isInteger(itemId)) {
      return res.status(400).json({ error: 'Invalid request.' });
    }
    await db
      .delete(cartItems)
      .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cart.id)));
    res.json(await hydrateCart(cart.id));
  } catch (error) {
    console.error('DELETE /api/cart/items/:id failed:', error);
    res.status(500).json({ error: 'Failed to remove item.' });
  }
});

// ----------------------------------------------------------------------------
// WISHLIST
// ----------------------------------------------------------------------------

commerceRouter.get('/wishlist', requireAuth, async (req: AuthRequest, res) => {
  try {
    let [wl] = await db
      .select()
      .from(wishlists)
      .where(eq(wishlists.userId, req.authUser!.id))
      .limit(1);

    if (!wl) {
      return res.json({ items: [] });
    }

    const rows = await db
      .select({
        id: wishlistItems.id,
        productId: products.id,
        productName: products.name,
        slug: products.slug,
        brand: products.brand,
        basePriceCents: products.basePriceCents,
        variantId: wishlistItems.variantId,
      })
      .from(wishlistItems)
      .innerJoin(products, eq(wishlistItems.productId, products.id))
      .where(eq(wishlistItems.wishlistId, wl.id))
      .orderBy(desc(wishlistItems.createdAt));

    const pids = rows.map((r) => r.productId);
    const imgs =
      pids.length > 0
        ? await db.select().from(productImages).where(inArray(productImages.productId, pids))
        : [];

    res.json({
      items: rows.map((r) => ({
        ...r,
        imageUrl: imgs.find((i) => i.productId === r.productId)?.url || '',
      })),
    });
  } catch (error) {
    console.error('GET /api/wishlist failed:', error);
    res.status(500).json({ error: 'Failed to load wishlist.' });
  }
});

commerceRouter.post('/wishlist/toggle', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.body?.productId);
    const variantId = req.body?.variantId ? Number(req.body.variantId) : null;
    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }

    let [wl] = await db
      .select()
      .from(wishlists)
      .where(eq(wishlists.userId, req.authUser!.id))
      .limit(1);

    if (!wl) {
      const [created] = await db
        .insert(wishlists)
        .values({ userId: req.authUser!.id })
        .onConflictDoNothing()
        .returning();
      wl =
        created ||
        (await db.select().from(wishlists).where(eq(wishlists.userId, req.authUser!.id)).limit(1))[0];
    }

    const [existing] = await db
      .select()
      .from(wishlistItems)
      .where(and(eq(wishlistItems.wishlistId, wl.id), eq(wishlistItems.productId, productId)))
      .limit(1);

    if (existing) {
      await db.delete(wishlistItems).where(eq(wishlistItems.id, existing.id));
      return res.json({ saved: false });
    }

    await db.insert(wishlistItems).values({
      wishlistId: wl.id,
      productId,
      variantId: variantId && Number.isInteger(variantId) ? variantId : null,
    });
    res.json({ saved: true });
  } catch (error) {
    console.error('POST /api/wishlist/toggle failed:', error);
    res.status(500).json({ error: 'Failed to update wishlist.' });
  }
});

// ----------------------------------------------------------------------------
// COUPON VALIDATION
// ----------------------------------------------------------------------------

async function evaluateCoupon(code: string, subtotalCents: number, userId: number) {
  const normalized = code.trim().toUpperCase();
  const [coupon] = await db
    .select()
    .from(coupons)
    .where(and(eq(coupons.code, normalized), eq(coupons.active, true)))
    .limit(1);

  if (!coupon) {
    return { valid: false as const, error: 'Coupon code is invalid or inactive.' };
  }
  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
    return { valid: false as const, error: 'Coupon code has expired.' };
  }
  if (coupon.usedCount >= coupon.maxUses) {
    return { valid: false as const, error: 'Coupon redemption limit has been reached.' };
  }
  if (subtotalCents < coupon.minPurchaseCents) {
    return {
      valid: false as const,
      error: `Minimum order of ${(coupon.minPurchaseCents / 100).toLocaleString()} ETB required.`,
    };
  }

  const userUses = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(couponUsage)
    .where(and(eq(couponUsage.couponId, coupon.id), eq(couponUsage.userId, userId)));

  if ((userUses[0]?.count ?? 0) >= coupon.maxUsesPerUser) {
    return { valid: false as const, error: 'You have already redeemed this coupon.' };
  }

  const discountCents =
    coupon.discountType === 'PERCENTAGE'
      ? Math.min(subtotalCents, Math.round((subtotalCents * coupon.discountValue) / 100))
      : Math.min(subtotalCents, coupon.discountValue);

  return { valid: true as const, coupon, discountCents };
}

commerceRouter.post('/coupons/validate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const code = String(req.body?.code || '');
    const cart = await resolveCart(req);
    if (!cart) return res.status(400).json({ error: 'Cart is empty.' });

    const hydrated = await hydrateCart(cart.id);
    if (hydrated.subtotalCents <= 0) {
      return res.status(400).json({ error: 'Add items before applying a coupon.' });
    }

    const result = await evaluateCoupon(code, hydrated.subtotalCents, req.authUser!.id);
    if (!result.valid) {
      return res.status(400).json({ error: result.error });
    }

    res.json({
      valid: true,
      code: result.coupon.code,
      discountType: result.coupon.discountType,
      discountValue: result.coupon.discountValue,
      discountCents: result.discountCents,
    });
  } catch (error) {
    console.error('POST /api/coupons/validate failed:', error);
    res.status(500).json({ error: 'Failed to validate coupon.' });
  }
});

// ----------------------------------------------------------------------------
// CHECKOUT, TRANSACTIONAL INVENTORY RESERVATION & VERIFIED PAYMENT WEBHOOKS
// ----------------------------------------------------------------------------

const checkoutSchema = z.object({
  shippingMethod: z.enum(['STANDARD_GROUND', 'EXPRESS_AIR', 'WHITE_GLOVE']).default('STANDARD_GROUND'),
  couponCode: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(500).optional().default(''),
  shippingAddress: z.object({
    recipientName: z.string().trim().min(2).max(120),
    line1: z.string().trim().min(3).max(180),
    line2: z.string().trim().max(180).optional().default(''),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().max(100).optional().default(''),
    postalCode: z.string().trim().min(2).max(30),
    country: z.string().trim().min(2).max(60),
    phone: z.string().trim().max(40).optional().default(''),
  }),
});

commerceRouter.post('/checkout', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please complete all required shipping fields.' });
    }

    const cart = await resolveCart(req);
    if (!cart) {
      return res.status(400).json({ error: 'Your shopping bag is empty.' });
    }

    const hydrated = await hydrateCart(cart.id);
    if (hydrated.items.length === 0) {
      return res.status(400).json({ error: 'Your shopping bag is empty.' });
    }

    // Authoritative coupon recalculation on server
    let discountCents = 0;
    let appliedCouponId: number | null = null;
    let appliedCouponCode: string | null = null;

    if (parsed.data.couponCode) {
      const couponRes = await evaluateCoupon(
        parsed.data.couponCode,
        hydrated.subtotalCents,
        req.authUser!.id
      );
      if (!couponRes.valid) {
        return res.status(400).json({ error: couponRes.error });
      }
      discountCents = couponRes.discountCents;
      appliedCouponId = couponRes.coupon.id;
      appliedCouponCode = couponRes.coupon.code;
    }

    const shippingOption = SHIPPING_METHODS[parsed.data.shippingMethod];
    const shippingCents = shippingOption.costCents;
    const taxableBase = Math.max(0, hydrated.subtotalCents - discountCents);
    const taxCents = Math.round(taxableBase * 0.15);
    const totalCents = taxableBase + shippingCents + taxCents;

    const orderNumber = `EC-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const created = await db.transaction(async (tx) => {
      // Reserve stock atomically inside transaction to prevent overselling
      for (const item of hydrated.items) {
        const [inv] = await tx
          .select()
          .from(inventory)
          .where(eq(inventory.variantId, item.variantId))
          .limit(1);

        const available = (inv?.totalStock ?? 0) - (inv?.reservedStock ?? 0);
        if (!inv || available < item.quantity) {
          throw new Error(`INSUFFICIENT_STOCK:${item.productName} (${item.variantName})`);
        }

        await tx
          .update(inventory)
          .set({
            reservedStock: sql`${inventory.reservedStock} + ${item.quantity}`,
            updatedAt: new Date(),
          })
          .where(eq(inventory.id, inv.id));

        await tx.insert(inventoryTransactions).values({
          inventoryId: inv.id,
          deltaTotal: 0,
          deltaReserved: item.quantity,
          reason: 'ORDER_RESERVE',
          referenceType: 'ORDER',
          referenceId: orderNumber,
          actorUserId: req.authUser!.id,
        });
      }

      const [order] = await tx
        .insert(orders)
        .values({
          orderNumber,
          userId: req.authUser!.id,
          status: 'PENDING_PAYMENT',
          subtotalCents: hydrated.subtotalCents,
          discountCents,
          shippingCents,
          taxCents,
          totalCents,
          couponCode: appliedCouponCode,
          shippingMethod: parsed.data.shippingMethod,
          shippingAddressJson: parsed.data.shippingAddress,
          notes: parsed.data.notes,
        })
        .returning();

      await tx.insert(orderItems).values(
        hydrated.items.map((item) => ({
          orderId: order.id,
          productId: item.productId,
          variantId: item.variantId,
          productName: item.productName,
          variantName: item.variantName,
          sku: item.sku,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          subtotalCents: item.subtotalCents,
          configurationJson: item.configurationJson,
        }))
      );

      await tx.insert(orderStatusHistory).values({
        orderId: order.id,
        fromStatus: null,
        toStatus: 'PENDING_PAYMENT',
        note: 'Order created with authoritative totals and reserved inventory.',
        changedByUserId: req.authUser!.id,
      });

      if (appliedCouponId) {
        await tx
          .update(coupons)
          .set({ usedCount: sql`${coupons.usedCount} + 1` })
          .where(eq(coupons.id, appliedCouponId));

        await tx.insert(couponUsage).values({
          couponId: appliedCouponId,
          userId: req.authUser!.id,
          orderId: order.id,
        });
      }

      const intent = paymentProvider.createPaymentIntent(orderNumber, totalCents, 'ETB');
      const [payment] = await tx
        .insert(payments)
        .values({
          orderId: order.id,
          provider: intent.provider,
          providerPaymentId: intent.providerPaymentId,
          status: 'PENDING',
          amountCents: totalCents,
          currency: intent.currency,
        })
        .returning();

      await tx.insert(paymentTransactions).values({
        paymentId: payment.id,
        idempotencyKey: `intent:${intent.providerPaymentId}`,
        eventType: 'INTENT_CREATED',
        status: 'PENDING',
        amountCents: totalCents,
        payloadJson: { orderNumber, provider: intent.provider },
      });

      // Clear cart after reserving order
      await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));

      return { order, payment };
    });

    await recordAuditLog({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'ORDER_CREATED',
      entityType: 'ORDER',
      entityId: created.order.orderNumber,
      metadata: { totalCents, itemCount: hydrated.itemCount },
    });

    await dispatchNotification({
      userId: req.authUser!.id,
      eventType: 'ORDER_CREATED',
      title: `Order ${created.order.orderNumber} Pending Payment`,
      body: `Inventory has been reserved for your order ($${(totalCents / 100).toFixed(2)}).`,
    });

    res.status(201).json({
      order: created.order,
      payment: {
        id: created.payment.id,
        provider: created.payment.provider,
        providerPaymentId: created.payment.providerPaymentId,
        status: created.payment.status,
        amountCents: created.payment.amountCents,
      },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.startsWith('INSUFFICIENT_STOCK:')) {
      return res.status(409).json({
        error: `Insufficient stock for ${msg.slice('INSUFFICIENT_STOCK:'.length)}. Please adjust your bag.`,
      });
    }
    console.error('POST /api/checkout failed:', error);
    res.status(500).json({ error: 'Checkout failed. Please try again.' });
  }
});

// External idempotent webhook endpoint (signed by payment gateway HMAC)
commerceRouter.post('/payments/webhook', async (req, res) => {
  try {
    const signature = String(req.headers['x-payment-signature'] || '');
    const rawBody = JSON.stringify(req.body || {});
    const { providerPaymentId, idempotencyKey, eventType } = req.body || {};

    if (!providerPaymentId || !idempotencyKey || !eventType) {
      return res.status(400).json({ error: 'Missing required webhook fields.' });
    }

    const result = await processVerifiedPaymentWebhook({
      rawBody,
      signature,
      providerPaymentId,
      idempotencyKey,
      eventType,
    });

    res.json({ received: true, idempotentReplay: result.idempotentReplay, status: result.payment.status });
  } catch (error) {
    console.error('POST /api/payments/webhook failed:', error);
    res.status(400).json({ error: 'Webhook verification failed.' });
  }
});

// Server-side gateway authorization handoff: verifies order ownership, invokes gateway adapter
// which signs and verifies an idempotent webhook settlement (frontend never mutates order status directly)
commerceRouter.post('/payments/authorize', requireAuth, async (req: AuthRequest, res) => {
  try {
    const providerPaymentId = String(req.body?.providerPaymentId || '');
    const outcome = req.body?.outcome === 'FAIL' ? 'WEBHOOK_FAILED' : 'WEBHOOK_PAID';

    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.providerPaymentId, providerPaymentId))
      .limit(1);

    if (!payment) {
      return res.status(404).json({ error: 'Payment session not found.' });
    }

    const [order] = await db.select().from(orders).where(eq(orders.id, payment.orderId)).limit(1);
    if (!order || order.userId !== req.authUser!.id) {
      return res.status(403).json({ error: 'Not authorized to confirm this payment session.' });
    }

    const payload = {
      providerPaymentId,
      idempotencyKey: `settle:${providerPaymentId}:${outcome}`,
      eventType: outcome as 'WEBHOOK_PAID' | 'WEBHOOK_FAILED',
    };
    const rawBody = JSON.stringify(payload);
    const signature = paymentProvider.signWebhookPayload(rawBody);

    const settled = await processVerifiedPaymentWebhook({
      rawBody,
      signature,
      providerPaymentId: payload.providerPaymentId,
      idempotencyKey: payload.idempotencyKey,
      eventType: payload.eventType,
    });

    res.json({
      order: settled.order,
      payment: settled.payment,
      idempotentReplay: settled.idempotentReplay,
    });
  } catch (error) {
    console.error('POST /api/payments/authorize failed:', error);
    res.status(500).json({ error: 'Payment verification failed.' });
  }
});

// ----------------------------------------------------------------------------
// CUSTOMER ORDERS (STRICTLY SCOPED TO LOGGED-IN USER)
// ----------------------------------------------------------------------------

commerceRouter.get('/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, req.authUser!.id))
      .orderBy(desc(orders.createdAt));

    if (userOrders.length === 0) {
      return res.json({ orders: [] });
    }

    const orderIds = userOrders.map((o) => o.id);
    const [items, orderPayments, orderShipments] = await Promise.all([
      db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)),
      db.select().from(payments).where(inArray(payments.orderId, orderIds)),
      db.select().from(shipments).where(inArray(shipments.orderId, orderIds)),
    ]);

    res.json({
      orders: userOrders.map((o) => ({
        ...o,
        items: items.filter((i) => i.orderId === o.id),
        payment: orderPayments.find((p) => p.orderId === o.id) || null,
        shipment: orderShipments.find((s) => s.orderId === o.id) || null,
      })),
    });
  } catch (error) {
    console.error('GET /api/orders failed:', error);
    res.status(500).json({ error: 'Failed to load orders.' });
  }
});

commerceRouter.get('/orders/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId)) {
      return res.status(400).json({ error: 'Invalid order ID.' });
    }

    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!order) return res.status(404).json({ error: 'Order not found.' });

    // Strict ownership boundary: customers can only read their own orders
    if (order.userId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      return res.status(403).json({ error: 'You do not have permission to view this order.' });
    }

    const [items, history, [payment], [shipment]] = await Promise.all([
      db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
      db
        .select()
        .from(orderStatusHistory)
        .where(eq(orderStatusHistory.orderId, order.id))
        .orderBy(desc(orderStatusHistory.createdAt)),
      db.select().from(payments).where(eq(payments.orderId, order.id)).limit(1),
      db.select().from(shipments).where(eq(shipments.orderId, order.id)).limit(1),
    ]);

    const shipmentEvents = shipment
      ? await db
          .select()
          .from(shipmentStatusHistory)
          .where(eq(shipmentStatusHistory.shipmentId, shipment.id))
          .orderBy(desc(shipmentStatusHistory.createdAt))
      : [];

    res.json({
      order: {
        ...order,
        items,
        statusHistory: history,
        payment: payment || null,
        shipment: shipment ? { ...shipment, events: shipmentEvents } : null,
      },
    });
  } catch (error) {
    console.error('GET /api/orders/:id failed:', error);
    res.status(500).json({ error: 'Failed to load order details.' });
  }
});
