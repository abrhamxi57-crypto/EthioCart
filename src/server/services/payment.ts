import crypto from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  orders,
  orderItems,
  orderStatusHistory,
  payments,
  paymentTransactions,
  inventory,
  inventoryTransactions,
  shipments,
  shipmentStatusHistory,
} from '../../db/schema.ts';
import { recordAuditLog, dispatchNotification } from './audit.ts';

// Ephemeral in-memory HMAC fallback if PAYMENT_WEBHOOK_SECRET is not configured in env
const EPHEMERAL_WEBHOOK_SECRET = crypto.randomBytes(32).toString('hex');

function getWebhookSecret(): string {
  return process.env.PAYMENT_WEBHOOK_SECRET || EPHEMERAL_WEBHOOK_SECRET;
}

export interface PaymentIntentResult {
  provider: string;
  providerPaymentId: string;
  status: 'PENDING' | 'AUTHORIZED';
  amountCents: number;
  currency: string;
}

export interface PaymentGatewayProvider {
  name: string;
  createPaymentIntent(orderNumber: string, amountCents: number, currency: string): PaymentIntentResult;
  signWebhookPayload(rawPayload: string): string;
  verifyWebhookSignature(rawPayload: string, signature: string): boolean;
}

class PluggableGatewayProvider implements PaymentGatewayProvider {
  name = 'ETHIOCART_BIRR_GATEWAY';

  createPaymentIntent(orderNumber: string, amountCents: number, currency: string): PaymentIntentResult {
    const suffix = crypto.randomBytes(6).toString('hex');
    return {
      provider: this.name,
      providerPaymentId: `pi_${orderNumber.toLowerCase().replace(/[^a-z0-9]/g, '')}_${suffix}`,
      status: 'PENDING',
      amountCents,
      currency,
    };
  }

  signWebhookPayload(rawPayload: string): string {
    return crypto.createHmac('sha256', getWebhookSecret()).update(rawPayload).digest('hex');
  }

  verifyWebhookSignature(rawPayload: string, signature: string): boolean {
    const expected = this.signWebhookPayload(rawPayload);
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }
}

export const paymentProvider: PaymentGatewayProvider = new PluggableGatewayProvider();

export async function processVerifiedPaymentWebhook(params: {
  rawBody: string;
  signature: string;
  providerPaymentId: string;
  idempotencyKey: string;
  eventType: 'WEBHOOK_PAID' | 'WEBHOOK_FAILED' | 'REFUND';
}) {
  if (!paymentProvider.verifyWebhookSignature(params.rawBody, params.signature)) {
    throw new Error('Invalid payment webhook signature.');
  }

  return await db.transaction(async (tx) => {
    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.providerPaymentId, params.providerPaymentId))
      .limit(1);

    if (!payment) {
      throw new Error('Payment record not found for provider reference.');
    }

    // Strict idempotency check
    const existingTx = await tx
      .select()
      .from(paymentTransactions)
      .where(eq(paymentTransactions.idempotencyKey, params.idempotencyKey))
      .limit(1);

    if (existingTx.length > 0) {
      const [order] = await tx.select().from(orders).where(eq(orders.id, payment.orderId)).limit(1);
      return { idempotentReplay: true, payment, order };
    }

    const [order] = await tx.select().from(orders).where(eq(orders.id, payment.orderId)).limit(1);
    if (!order) {
      throw new Error('Order not found for payment.');
    }

    const newPaymentStatus =
      params.eventType === 'WEBHOOK_PAID'
        ? 'PAID'
        : params.eventType === 'REFUND'
          ? 'REFUNDED'
          : 'FAILED';

    await tx
      .update(payments)
      .set({ status: newPaymentStatus, updatedAt: new Date() })
      .where(eq(payments.id, payment.id));

    await tx.insert(paymentTransactions).values({
      paymentId: payment.id,
      idempotencyKey: params.idempotencyKey,
      eventType: params.eventType,
      status: newPaymentStatus,
      amountCents: payment.amountCents,
      payloadJson: { providerPaymentId: params.providerPaymentId, verified: true },
    });

    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));

    if (params.eventType === 'WEBHOOK_PAID' && order.status === 'PENDING_PAYMENT') {
      // Commit reserved stock (decrement both total_stock and reserved_stock atomically)
      for (const item of items) {
        const [inv] = await tx
          .select()
          .from(inventory)
          .where(eq(inventory.variantId, item.variantId))
          .limit(1);

        if (inv) {
          await tx
            .update(inventory)
            .set({
              totalStock: sql`GREATEST(0, ${inventory.totalStock} - ${item.quantity})`,
              reservedStock: sql`GREATEST(0, ${inventory.reservedStock} - ${item.quantity})`,
              updatedAt: new Date(),
            })
            .where(eq(inventory.id, inv.id));

          await tx.insert(inventoryTransactions).values({
            inventoryId: inv.id,
            deltaTotal: -item.quantity,
            deltaReserved: -item.quantity,
            reason: 'ORDER_COMMIT',
            referenceType: 'ORDER',
            referenceId: order.orderNumber,
          });
        }
      }

      await tx
        .update(orders)
        .set({ status: 'PAID', updatedAt: new Date() })
        .where(eq(orders.id, order.id));

      await tx.insert(orderStatusHistory).values({
        orderId: order.id,
        fromStatus: 'PENDING_PAYMENT',
        toStatus: 'PAID',
        note: `Verified payment settlement (${payment.providerPaymentId})`,
      });

      // Provision initial shipment record
      const tracking = `EC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const [shipment] = await tx
        .insert(shipments)
        .values({
          orderId: order.id,
          carrier: order.shippingMethod === 'EXPRESS_AIR' ? 'Ethiopian Express Air' : 'Addis Courier Service',
          serviceMethod: order.shippingMethod,
          trackingNumber: tracking,
          status: 'PROCESSING',
          estimatedDeliveryAt: new Date(
            Date.now() + (order.shippingMethod === 'EXPRESS_AIR' ? 2 : 5) * 86400000
          ),
        })
        .onConflictDoNothing()
        .returning();

      if (shipment) {
        await tx.insert(shipmentStatusHistory).values({
          shipmentId: shipment.id,
          status: 'PROCESSING',
          location: 'Addis Ababa Fulfillment Studio',
          note: 'Order verified in ETB and queued for artisan inspection & packaging.',
        });
      }
    } else if (params.eventType === 'WEBHOOK_FAILED' && order.status === 'PENDING_PAYMENT') {
      // Release reserved inventory
      for (const item of items) {
        const [inv] = await tx
          .select()
          .from(inventory)
          .where(eq(inventory.variantId, item.variantId))
          .limit(1);

        if (inv) {
          await tx
            .update(inventory)
            .set({
              reservedStock: sql`GREATEST(0, ${inventory.reservedStock} - ${item.quantity})`,
              updatedAt: new Date(),
            })
            .where(eq(inventory.id, inv.id));

          await tx.insert(inventoryTransactions).values({
            inventoryId: inv.id,
            deltaTotal: 0,
            deltaReserved: -item.quantity,
            reason: 'ORDER_CANCEL',
            referenceType: 'ORDER',
            referenceId: order.orderNumber,
          });
        }
      }

      await tx
        .update(orders)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(eq(orders.id, order.id));

      await tx.insert(orderStatusHistory).values({
        orderId: order.id,
        fromStatus: 'PENDING_PAYMENT',
        toStatus: 'CANCELLED',
        note: 'Payment failed; reserved inventory released.',
      });
    }

    const [freshOrder] = await tx.select().from(orders).where(eq(orders.id, order.id)).limit(1);

    void recordAuditLog({
      action: `PAYMENT_${newPaymentStatus}`,
      entityType: 'ORDER',
      entityId: order.orderNumber,
      metadata: { providerPaymentId: params.providerPaymentId, status: newPaymentStatus },
    });

    void dispatchNotification({
      userId: order.userId,
      eventType: params.eventType === 'WEBHOOK_PAID' ? 'PAYMENT_CONFIRMED' : 'PAYMENT_FAILED',
      title:
        params.eventType === 'WEBHOOK_PAID'
          ? `Order ${order.orderNumber} Confirmed`
          : `Payment Failed for ${order.orderNumber}`,
      body:
        params.eventType === 'WEBHOOK_PAID'
          ? 'Your payment has been verified and your order is now being prepared for shipment.'
          : 'Your payment could not be completed and reserved stock was released.',
    });

    return { idempotentReplay: false, payment: { ...payment, status: newPaymentStatus }, order: freshOrder };
  });
}
