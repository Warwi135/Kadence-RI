import { Body, Controller, Get, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser, Public, type AuthenticatedUser } from '../../common/decorators.js';
import { createCsrfToken } from '../../common/security.js';
import { LoginDto } from './auth.dto.js';
import { AuthService } from './auth.service.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Get('csrf')
  @ApiOperation({ summary: 'Terbitkan token CSRF untuk sesi browser.' })
  csrf(@Res({ passthrough: true }) response: Response): { csrfToken: string } {
    const csrfToken = createCsrfToken();
    response.cookie('kadence_csrf', csrfToken, this.auth.csrfCookieOptions());
    return { csrfToken };
  }

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'Masuk menggunakan akun lokal.' })
  async login(@Body() body: LoginDto, @Res({ passthrough: true }) response: Response): Promise<{ user: unknown; expiresAt: Date }> {
    const result = await this.auth.login(body.email, body.password);
    response.cookie('kadence_session', result.token, this.auth.cookieOptions());
    return { user: result.user, expiresAt: result.expiresAt };
  }

  @Post('logout')
  @ApiOperation({ summary: 'Akhiri sesi aktif.' })
  async logout(@CurrentUser() user: AuthenticatedUser, @Res({ passthrough: true }) response: Response): Promise<{ success: true }> {
    await this.auth.logout(user.sessionId);
    response.clearCookie('kadence_session', { ...this.auth.cookieOptions(), expires: new Date(0) });
    response.clearCookie('kadence_csrf', { ...this.auth.csrfCookieOptions(), maxAge: 0 });
    return { success: true };
  }

  @Get('me')
  @ApiOperation({ summary: 'Ambil akun dan workspace yang dapat diakses.' })
  me(@CurrentUser() user: AuthenticatedUser): Promise<unknown> {
    return this.auth.me(user.id);
  }
}
