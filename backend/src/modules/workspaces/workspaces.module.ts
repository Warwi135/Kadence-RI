import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { WorkspacesController } from './workspaces.controller.js';
import { AuthModule } from '../auth/auth.module.js';
import { WorkspaceMembership, WorkspaceMembershipSchema } from './workspace.schema.js';
import { User, UserSchema } from '../users/user.schema.js';
import { AuditModule } from '../audit/audit.module.js';
import { WorkspaceMembersService } from './workspace-members.service.js';

@Module({
  imports: [AuthModule, AuditModule, MongooseModule.forFeature([
    { name: WorkspaceMembership.name, schema: WorkspaceMembershipSchema },
    { name: User.name, schema: UserSchema },
  ])],
  controllers: [WorkspacesController],
  providers: [WorkspaceMembersService],
})
export class WorkspacesModule {}
