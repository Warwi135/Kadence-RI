import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { CurrentUser } from '../../common/decorators.js';
import { AskQuestionDto, ChatFeedbackDto } from './chat.dto.js';
import { ChatService } from './chat.service.js';

@ApiTags('chat')
@Controller('chat')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Post('ask')
  @ApiOperation({ summary: 'Ajukan pertanyaan berbasis evidence yang sudah diotorisasi.' })
  ask(@CurrentUser() user: AuthenticatedUser, @Body() body: AskQuestionDto): Promise<Record<string, unknown>> {
    return this.chat.ask(user, body);
  }

  @Get('history/:sessionId')
  @ApiOperation({ summary: 'Ambil riwayat percakapan milik pengguna.' })
  history(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId') sessionId: string,
    @Query('page') page = '1',
    @Query('limit') limit = '30',
  ): Promise<Record<string, unknown>> {
    return this.chat.history(user, sessionId, Math.max(1, Number(page) || 1), Math.min(100, Math.max(1, Number(limit) || 30)));
  }

  @Post('feedback')
  @ApiOperation({ summary: 'Simpan penilaian pengguna atas jawaban.' })
  feedback(@CurrentUser() user: AuthenticatedUser, @Body() body: ChatFeedbackDto): Promise<{ success: true }> {
    return this.chat.feedback(user, body.messageId, body.rating, body.reason);
  }
}
