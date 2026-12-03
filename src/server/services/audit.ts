import { db } from '../../db/index.ts';
import { auditLogs, notifications } from '../../db/schema.ts';

const SENSITIVE_KEY_PATTERN = /(password|secret|token|authorization|apikey|key)/i;

function sanitizeMetadata(input: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) {
      clean[k] = '[REDACTED]';
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      clean[k] = sanitizeMetadata(v as Record<string, unknown>);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

export async function recordAuditLog(params: {
  actorUserId?: number | null;
  actorEmail?: string;
  action: string;
  entityType: string;
  entityId: string | number;
  metadata?: Record<string, unknown>;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: params.actorUserId ?? null,
      actorEmail: params.actorEmail || 'system',
      action: params.action,
      entityType: params.entityType,
      entityId: String(params.entityId),
      metadataJson: sanitizeMetadata(params.metadata || {}),
    });
  } catch (error) {
    console.error('Audit log write failed:', error);
  }
}

export async function dispatchNotification(params: {
  userId?: number | null;
  channel?: 'EMAIL' | 'SMS' | 'PUSH';
  eventType: string;
  title: string;
  body: string;
}) {
  try {
    await db.insert(notifications).values({
      userId: params.userId ?? null,
      channel: params.channel || 'EMAIL',
      eventType: params.eventType,
      title: params.title,
      body: params.body,
      status: 'SENT',
    });
  } catch (error) {
    console.error('Notification dispatch failed:', error);
  }
}
