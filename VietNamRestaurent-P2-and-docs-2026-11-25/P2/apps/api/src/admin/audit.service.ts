import { Inject, Injectable } from '@nestjs/common';
import { PRISMA, Db, Tx } from '../prisma/prisma.module';

export interface Actor { type: 'ADMIN' | 'PLAYER' | 'SYSTEM'; id?: string; email?: string }
export interface AuditInput {
  actor: Actor; action: string; targetType?: string; targetId?: string; metadata?: Record<string, unknown>; requestId?: string;
}

const SENSITIVE = /password|secret|token|hash/i;
function redact(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(redact);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, SENSITIVE.test(k) ? '[redacted]' : redact(x)]));
  }
  return typeof v === 'bigint' ? v.toString() : v;
}

@Injectable()
export class AuditService {
  constructor(@Inject(PRISMA) private readonly db: Db) {}

  /** Writes an audit row; pass `tx` to commit it atomically with the audited change. */
  async record(input: AuditInput, tx?: Tx) {
    const client = tx ?? this.db;
    return client.auditEvent.create({
      data: {
        actorType: input.actor.type, actorId: input.actor.id, actorEmail: input.actor.email,
        action: input.action, targetType: input.targetType, targetId: input.targetId,
        metadata: input.metadata ? (redact(input.metadata) as any) : undefined, requestId: input.requestId,
      },
    });
  }
}
