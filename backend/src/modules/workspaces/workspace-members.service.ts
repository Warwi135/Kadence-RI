import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, type UserDocument } from '../users/user.schema.js';
import { WorkspaceMembership, type MembershipDocument } from './workspace.schema.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import type { AddWorkspaceMemberDto, UpdateWorkspaceMemberDto } from './workspace-members.dto.js';

@Injectable()
export class WorkspaceMembersService {
  constructor(
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(WorkspaceMembership.name) private readonly memberships: Model<MembershipDocument>,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthenticatedUser, workspaceId: string): Promise<Record<string, unknown>> {
    await this.assertManager(user, workspaceId);
    const memberships = await this.memberships.find({ workspaceId: new Types.ObjectId(workspaceId) }).sort({ role: 1, joinedAt: 1 }).lean();
    const users = await this.users.find({ _id: { $in: memberships.map((membership) => membership.userId) } }).select('name email role status').lean();
    const usersById = new Map(users.map((member) => [String(member._id), member]));
    return {
      items: memberships.flatMap((membership) => {
        const member = usersById.get(String(membership.userId));
        return member ? [{ userId: String(member._id), name: member.name, email: member.email, role: membership.role, status: membership.status, accountStatus: member.status, joinedAt: membership.joinedAt }] : [];
      }),
    };
  }

  async add(user: AuthenticatedUser, workspaceId: string, body: AddWorkspaceMemberDto): Promise<Record<string, unknown>> {
    await this.assertManager(user, workspaceId);
    const member = await this.users.findOne({ email: body.email.trim().toLowerCase(), status: 'ACTIVE' }).select('name email role status').lean();
    if (!member) throw new NotFoundException({ errorCode: 'ACTIVE_USER_NOT_FOUND', message: 'Akun aktif dengan email tersebut tidak ditemukan.' });
    const scope = { workspaceId: new Types.ObjectId(workspaceId), userId: member._id };
    const existing = await this.memberships.findOne(scope);
    if (existing) {
      if (existing.role === 'ADMIN' && body.role !== 'ADMIN') await this.assertAnotherAdmin(scope.workspaceId, existing._id);
      existing.role = body.role as 'ADMIN' | 'RESEARCHER' | 'VIEWER';
      existing.status = 'ACTIVE';
      existing.joinedAt = new Date();
      await existing.save();
    } else {
      await this.memberships.create({ ...scope, role: body.role, status: 'ACTIVE', joinedAt: new Date() });
    }
    await this.audit.record({ user, workspaceId, action: 'workspace.member.added', resourceType: 'workspace-member', resourceId: String(member._id), metadata: { role: body.role } });
    return { userId: String(member._id), name: member.name, email: member.email, role: body.role, status: 'ACTIVE' };
  }

  async update(user: AuthenticatedUser, workspaceId: string, userId: string, body: UpdateWorkspaceMemberDto): Promise<Record<string, unknown>> {
    await this.assertManager(user, workspaceId);
    if (!body.role && !body.status) throw new BadRequestException({ errorCode: 'EMPTY_MEMBER_UPDATE', message: 'Pilih role atau status baru.' });
    const workspaceObjectId = new Types.ObjectId(workspaceId);
    if (!Types.ObjectId.isValid(userId)) throw new NotFoundException({ errorCode: 'WORKSPACE_MEMBER_NOT_FOUND', message: 'Anggota workspace tidak ditemukan.' });
    const membership = await this.memberships.findOne({ workspaceId: workspaceObjectId, userId: new Types.ObjectId(userId) });
    if (!membership) throw new NotFoundException({ errorCode: 'WORKSPACE_MEMBER_NOT_FOUND', message: 'Anggota workspace tidak ditemukan.' });
    const nextRole = (body.role ?? membership.role) as 'ADMIN' | 'RESEARCHER' | 'VIEWER';
    const nextStatus = (body.status ?? membership.status) as 'ACTIVE' | 'DISABLED';
    if (membership.role === 'ADMIN' && (nextRole !== 'ADMIN' || nextStatus !== 'ACTIVE')) await this.assertAnotherAdmin(workspaceObjectId, membership._id);
    membership.role = nextRole as 'ADMIN' | 'RESEARCHER' | 'VIEWER';
    membership.status = nextStatus as 'ACTIVE' | 'DISABLED';
    await membership.save();
    await this.audit.record({ user, workspaceId, action: 'workspace.member.updated', resourceType: 'workspace-member', resourceId: userId, metadata: { role: nextRole, status: nextStatus } });
    return { userId, role: nextRole, status: nextStatus };
  }

  private async assertManager(user: AuthenticatedUser, workspaceId: string): Promise<void> {
    if (!Types.ObjectId.isValid(workspaceId)) throw new NotFoundException({ errorCode: 'WORKSPACE_NOT_FOUND', message: 'Workspace tidak ditemukan.' });
    const membership = await this.memberships.findOne({ workspaceId: new Types.ObjectId(workspaceId), userId: new Types.ObjectId(user.id), status: 'ACTIVE' }).lean();
    if (!membership || (membership.role !== 'ADMIN' && user.role !== 'ADMIN')) {
      throw new ForbiddenException({ errorCode: 'WORKSPACE_ADMIN_REQUIRED', message: 'Hanya admin workspace yang dapat mengelola anggota.' });
    }
  }

  private async assertAnotherAdmin(workspaceId: Types.ObjectId, excludedMembershipId: Types.ObjectId): Promise<void> {
    const count = await this.memberships.countDocuments({ workspaceId, _id: { $ne: excludedMembershipId }, role: 'ADMIN', status: 'ACTIVE' });
    if (count === 0) throw new ConflictException({ errorCode: 'WORKSPACE_REQUIRES_ADMIN', message: 'Workspace harus memiliki setidaknya satu admin aktif.' });
  }
}
