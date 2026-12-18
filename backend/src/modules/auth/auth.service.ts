import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes } from 'node:crypto';
import { Model, Types } from 'mongoose';
import { User, type UserDocument } from '../users/user.schema.js';
import { Workspace, WorkspaceMembership, type WorkspaceDocument, type MembershipDocument } from '../workspaces/workspace.schema.js';
import { Session, type SessionDocument } from './session.schema.js';
import { hashToken, verifyPassword } from '../../common/security.js';
import type { AuthenticatedUser } from '../../common/decorators.js';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(Session.name) private readonly sessions: Model<SessionDocument>,
    @InjectModel(Workspace.name) private readonly workspaces: Model<WorkspaceDocument>,
    @InjectModel(WorkspaceMembership.name) private readonly memberships: Model<MembershipDocument>,
    private readonly config: ConfigService,
  ) {}

  async login(email: string, password: string): Promise<{ user: Omit<AuthenticatedUser, 'sessionId' | 'sessionTokenHash'>; token: string; expiresAt: Date }> {
    const user = await this.users.findOne({ email: email.trim().toLowerCase(), status: 'ACTIVE' }).select('+passwordHash +passwordSalt');
    if (!user || !(await verifyPassword(password, user.passwordSalt, user.passwordHash))) {
      throw new UnauthorizedException({ errorCode: 'INVALID_CREDENTIALS', message: 'Email atau kata sandi tidak sesuai.' });
    }
    const ttlHours = this.config.get<number>('SESSION_TTL_HOURS', 12);
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
    await this.sessions.create({ userId: user._id, tokenHash: hashToken(token), expiresAt });
    user.lastLoginAt = new Date();
    await user.save();
    return {
      user: { id: String(user._id), email: user.email, name: user.name, role: user.role },
      token,
      expiresAt,
    };
  }

  async logout(sessionId: string): Promise<void> {
    if (Types.ObjectId.isValid(sessionId)) await this.sessions.deleteOne({ _id: new Types.ObjectId(sessionId) });
  }

  async me(userId: string): Promise<{ user: { id: string; email: string; name: string; role: string }; workspaces: Array<{ id: string; name: string; role: string }> }> {
    const user = await this.users.findById(userId).lean();
    if (!user) throw new UnauthorizedException({ errorCode: 'USER_NOT_FOUND', message: 'Akun tidak ditemukan.' });
    const memberships = await this.memberships.find({ userId: new Types.ObjectId(userId), status: 'ACTIVE' }).lean();
    const workspaceIds = memberships.map((membership) => membership.workspaceId);
    const workspaces = await this.workspaces.find({ _id: { $in: workspaceIds } }).sort({ name: 1 }).lean();
    const roles = new Map(memberships.map((membership) => [String(membership.workspaceId), membership.role]));
    return {
      user: { id: String(user._id), email: user.email, name: user.name, role: user.role },
      workspaces: workspaces.map((workspace) => ({ id: String(workspace._id), name: workspace.name, role: roles.get(String(workspace._id)) ?? 'VIEWER' })),
    };
  }

  cookieOptions(): { httpOnly: boolean; secure: boolean; sameSite: 'strict'; path: string; expires: Date } {
    const ttlHours = this.config.get<number>('SESSION_TTL_HOURS', 12);
    return {
      httpOnly: true,
      secure: this.config.get<string>('COOKIE_SECURE', 'false') === 'true',
      sameSite: 'strict',
      path: '/',
      expires: new Date(Date.now() + ttlHours * 60 * 60 * 1000),
    };
  }

  csrfCookieOptions(): { httpOnly: boolean; secure: boolean; sameSite: 'strict'; path: string; maxAge: number } {
    return {
      httpOnly: false,
      secure: this.config.get<string>('COOKIE_SECURE', 'false') === 'true',
      sameSite: 'strict',
      path: '/',
      maxAge: 12 * 60 * 60 * 1000,
    };
  }
}

@Injectable()
export class BootstrapService {
  constructor(
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(Workspace.name) private readonly workspaces: Model<WorkspaceDocument>,
    @InjectModel(WorkspaceMembership.name) private readonly memberships: Model<MembershipDocument>,
    private readonly config: ConfigService,
  ) {}

  async run(): Promise<void> {
    const email = this.config.get<string>('BOOTSTRAP_ADMIN_EMAIL')?.trim().toLowerCase();
    const password = this.config.get<string>('BOOTSTRAP_ADMIN_PASSWORD');
    if (!email || !password) return;
    const existing = await this.users.findOne({ email }).select('+passwordHash +passwordSalt');
    let user = existing;
    if (!user) {
      const credentials = await import('../../common/security.js').then(({ hashPassword }) => hashPassword(password));
      user = await this.users.create({ name: 'Kadence Administrator', email, passwordHash: credentials.hash, passwordSalt: credentials.salt, role: 'ADMIN', status: 'ACTIVE' });
    }
    const workspaceName = this.config.get<string>('BOOTSTRAP_WORKSPACE_NAME', 'Kadence Research');
    let workspace = await this.workspaces.findOne({ name: workspaceName, createdBy: user._id });
    if (!workspace) workspace = await this.workspaces.create({ name: workspaceName, description: 'Workspace riset utama.', createdBy: user._id, defaultClassification: 'INTERNAL' });
    await this.memberships.updateOne(
      { workspaceId: workspace._id, userId: user._id },
      { $setOnInsert: { workspaceId: workspace._id, userId: user._id, role: 'ADMIN', status: 'ACTIVE', joinedAt: new Date() } },
      { upsert: true },
    );
  }
}
