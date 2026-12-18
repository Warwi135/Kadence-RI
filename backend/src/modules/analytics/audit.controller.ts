import { Controller, ForbiddenException, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { CurrentUser } from '../../common/decorators.js';
import { AuditService } from '../audit/audit.service.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import { ProviderPolicyService } from '../providers/provider-policy.service.js';

@ApiTags('admin')
@Controller('admin')
export class AuditController {
  constructor(private readonly audit: AuditService, private readonly permissions: PermissionsService, private readonly providerPolicy: ProviderPolicyService) {}

  @Get('provider-policy')
  @ApiOperation({ summary: 'Lihat konfigurasi provider tanpa membuka secret.' })
  async policy(@CurrentUser() user: AuthenticatedUser, @Query('workspaceId') workspaceId: string): Promise<Record<string, unknown>> {
    const membership = await this.permissions.assertWorkspaceAccess(user, workspaceId);
    if (user.role !== 'ADMIN' && membership.role !== 'ADMIN') throw new ForbiddenException({ errorCode: 'ADMIN_ACCESS_REQUIRED', message: 'Hanya admin workspace yang dapat melihat kebijakan provider.' });
    return { policy: this.providerPolicy.summary() };
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Ambil audit log yang sudah direduksi untuk admin workspace.' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('workspaceId') workspaceId: string,
    @Query('page') pageValue = '1',
    @Query('limit') limitValue = '30',
  ): Promise<Record<string, unknown>> {
    const membership = await this.permissions.assertWorkspaceAccess(user, workspaceId);
    if (user.role !== 'ADMIN' && membership.role !== 'ADMIN') throw new ForbiddenException({ errorCode: 'ADMIN_ACCESS_REQUIRED', message: 'Hanya admin workspace yang dapat melihat audit log.' });
    const page = Math.max(1, Number(pageValue) || 1);
    const limit = Math.min(100, Math.max(1, Number(limitValue) || 30));
    return this.audit.list(workspaceId, page, limit);
  }
}
