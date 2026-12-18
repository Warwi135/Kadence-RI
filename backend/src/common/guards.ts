import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { Request } from 'express';
import { PUBLIC_ROUTE, type AuthenticatedRequest } from './decorators.js';
import { constantTimeEqual, hashToken } from './security.js';
import { Session, type SessionDocument } from '../modules/auth/session.schema.js';
import { User, type UserDocument } from '../modules/users/user.schema.js';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectModel(Session.name) private readonly sessions: Model<SessionDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = request.cookies?.kadence_session;
    if (typeof token !== 'string' || token.length < 32) throw new UnauthorizedException({ errorCode: 'SESSION_REQUIRED', message: 'Silakan masuk untuk melanjutkan.' });
    const tokenHash = hashToken(token);
    const session = await this.sessions.findOne({ tokenHash, expiresAt: { $gt: new Date() } }).lean();
    if (!session) throw new UnauthorizedException({ errorCode: 'SESSION_EXPIRED', message: 'Sesi telah berakhir. Silakan masuk kembali.' });
    const user = await this.users.findOne({ _id: session.userId, status: 'ACTIVE' }).lean();
    if (!user) throw new UnauthorizedException({ errorCode: 'USER_INACTIVE', message: 'Akun tidak aktif.' });
    request.user = {
      id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role,
      sessionId: String(session._id),
      sessionTokenHash: tokenHash,
    };
    return true;
  }
}

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
    const cookieToken = request.cookies?.kadence_csrf;
    const headerToken = request.header('x-csrf-token');
    if (typeof cookieToken !== 'string' || typeof headerToken !== 'string' || !constantTimeEqual(cookieToken, headerToken)) {
      throw new ForbiddenException({ errorCode: 'CSRF_VALIDATION_FAILED', message: 'Token keamanan tidak valid. Muat ulang halaman lalu coba lagi.' });
    }
    return true;
  }
}

export const requireObjectId = (value: string, field = 'id'): Types.ObjectId => {
  if (!Types.ObjectId.isValid(value)) throw new ForbiddenException({ errorCode: 'INVALID_IDENTIFIER', message: `${field} tidak valid.` });
  return new Types.ObjectId(value);
};
