import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { CurrentUser } from '../../common/decorators.js';
import { AuthService } from '../auth/auth.service.js';
import { WorkspaceMembersService } from './workspace-members.service.js';
import { AddWorkspaceMemberDto, UpdateWorkspaceMemberDto } from './workspace-members.dto.js';

@ApiTags('workspaces')
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly auth: AuthService, private readonly members: WorkspaceMembersService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar workspace yang dimiliki sesi aktif.' })
  async list(@CurrentUser() user: AuthenticatedUser): Promise<Record<string, unknown>> {
    const context = await this.auth.me(user.id);
    return { items: context.workspaces };
  }

  @Get(':workspaceId/members')
  @ApiOperation({ summary: 'Daftar anggota workspace untuk admin yang berwenang.' })
  listMembers(@CurrentUser() user: AuthenticatedUser, @Param('workspaceId') workspaceId: string): Promise<Record<string, unknown>> {
    return this.members.list(user, workspaceId);
  }

  @Post(':workspaceId/members')
  @ApiOperation({ summary: 'Tambahkan akun aktif yang sudah ada ke workspace.' })
  addMember(@CurrentUser() user: AuthenticatedUser, @Param('workspaceId') workspaceId: string, @Body() body: AddWorkspaceMemberDto): Promise<Record<string, unknown>> {
    return this.members.add(user, workspaceId, body);
  }

  @Patch(':workspaceId/members/:userId')
  @ApiOperation({ summary: 'Perbarui role atau status anggota workspace.' })
  updateMember(@CurrentUser() user: AuthenticatedUser, @Param('workspaceId') workspaceId: string, @Param('userId') userId: string, @Body() body: UpdateWorkspaceMemberDto): Promise<Record<string, unknown>> {
    return this.members.update(user, workspaceId, userId, body);
  }
}
