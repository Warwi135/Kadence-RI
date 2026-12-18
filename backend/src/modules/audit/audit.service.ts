import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuditLog, type AuditLogDocument } from './audit.schema.js';
import type { AuthenticatedUser } from '../../common/decorators.js';

@Injectable()
export class AuditService {
  constructor(@InjectModel(AuditLog.name) private readonly logs: Model<AuditLogDocument>) {}

  async record(input: {
    user?: AuthenticatedUser;
    workspaceId?: string;
    action: string;
    resourceType: string;
    resourceId?: string;
    metadata?: Record<string, string | number | boolean | null>;
  }): Promise<void> {
    await this.logs.create({
      userId: input.user?.id && Types.ObjectId.isValid(input.user.id) ? new Types.ObjectId(input.user.id) : null,
      workspaceId: input.workspaceId && Types.ObjectId.isValid(input.workspaceId) ? new Types.ObjectId(input.workspaceId) : null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      metadataRedacted: input.metadata ?? {},
    });
  }

  async list(workspaceId: string, page: number, limit: number): Promise<{ items: AuditLog[]; pagination: { page: number; limit: number; total: number } }> {
    const filter = { workspaceId: new Types.ObjectId(workspaceId) };
    const [items, total] = await Promise.all([
      this.logs.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      this.logs.countDocuments(filter),
    ]);
    return { items: items as unknown as AuditLog[], pagination: { page, limit, total } };
  }
}
