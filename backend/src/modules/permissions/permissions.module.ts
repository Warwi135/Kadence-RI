import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { WorkspaceMembership, WorkspaceMembershipSchema } from '../workspaces/workspace.schema.js';
import { User, UserSchema } from '../users/user.schema.js';
import { PermissionsService } from './permissions.service.js';

@Module({
  imports: [MongooseModule.forFeature([
    { name: WorkspaceMembership.name, schema: WorkspaceMembershipSchema },
    { name: User.name, schema: UserSchema },
  ])],
  providers: [PermissionsService],
  exports: [PermissionsService],
})
export class PermissionsModule {}
