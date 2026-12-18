import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { WorkspaceMembership, type MembershipDocument } from '../workspaces/workspace.schema.js';
import { User, type UserDocument } from '../users/user.schema.js';

@Injectable()
export class PermissionsService {
  constructor(
    @InjectModel(WorkspaceMembership.name) private readonly memberships: Model<MembershipDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
  ) {}

  async assertWorkspaceAccess(user: AuthenticatedUser, workspaceId: string, write = false): Promise<WorkspaceMembership> {
    if (!Types.ObjectId.isValid(workspaceId)) throw new ForbiddenException({ errorCode: 'INVALID_WORKSPACE', message: 'Workspace tidak valid.' });
    const membership = await this.memberships.findOne({ workspaceId: new Types.ObjectId(workspaceId), userId: new Types.ObjectId(user.id), status: 'ACTIVE' }).lean();
    if (!membership) throw new ForbiddenException({ errorCode: 'WORKSPACE_ACCESS_DENIED', message: 'Anda tidak memiliki akses ke workspace ini.' });
    if (write && (user.role === 'VIEWER' || membership.role === 'VIEWER')) {
      throw new ForbiddenException({ errorCode: 'WORKSPACE_READ_ONLY', message: 'Role Anda hanya dapat melihat workspace ini.' });
    }
    return membership as WorkspaceMembership;
  }

  async assertWorkspaceAdmin(user: AuthenticatedUser, workspaceId: string): Promise<WorkspaceMembership> {
    const membership = await this.assertWorkspaceAccess(user, workspaceId);
    if (membership.role !== 'ADMIN' && user.role !== 'ADMIN') {
      throw new ForbiddenException({ errorCode: 'WORKSPACE_ADMIN_REQUIRED', message: 'Hanya admin workspace yang dapat mengubah akses dokumen.' });
    }
    return membership;
  }

  async assertActiveWorkspaceMembers(workspaceId: string, userIds: string[]): Promise<string[]> {
    if (!userIds.length) return [];
    if (userIds.some((id) => !Types.ObjectId.isValid(id))) {
      throw new ForbiddenException({ errorCode: 'WORKSPACE_MEMBER_INVALID', message: 'Daftar anggota berisi ID yang tidak valid.' });
    }
    const uniqueIds = [...new Set(userIds)];
    const memberships = await this.memberships.find({
      workspaceId: new Types.ObjectId(workspaceId),
      userId: { $in: uniqueIds.map((id) => new Types.ObjectId(id)) },
      status: 'ACTIVE',
    }).select('userId').lean();
    const activeUsers = await this.users.countDocuments({ _id: { $in: uniqueIds.map((id) => new Types.ObjectId(id)) }, status: 'ACTIVE' });
    if (memberships.length !== uniqueIds.length || activeUsers !== uniqueIds.length) {
      throw new ForbiddenException({ errorCode: 'WORKSPACE_MEMBER_INVALID', message: 'Semua penerima akses harus menjadi anggota aktif workspace.' });
    }
    return memberships.map((membership) => String(membership.userId));
  }
}
