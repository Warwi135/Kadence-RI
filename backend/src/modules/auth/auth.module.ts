import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthController } from './auth.controller.js';
import { AuthService, BootstrapService } from './auth.service.js';
import { Session, SessionSchema } from './session.schema.js';
import { User, UserSchema } from '../users/user.schema.js';
import { Workspace, WorkspaceMembership, WorkspaceMembershipSchema, WorkspaceSchema } from '../workspaces/workspace.schema.js';
import { SessionGuard, CsrfGuard } from '../../common/guards.js';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Session.name, schema: SessionSchema },
    { name: User.name, schema: UserSchema },
    { name: Workspace.name, schema: WorkspaceSchema },
    { name: WorkspaceMembership.name, schema: WorkspaceMembershipSchema },
  ])],
  controllers: [AuthController],
  providers: [AuthService, BootstrapService, SessionGuard, CsrfGuard],
  exports: [AuthService, BootstrapService, SessionGuard, CsrfGuard, MongooseModule],
})
export class AuthModule {}
