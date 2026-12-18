import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { Socket } from 'node:net';

@Injectable()
export class HealthService {
  constructor(private readonly config: ConfigService, @InjectConnection() private readonly connection: Connection) {}

  async check(): Promise<Record<string, unknown>> {
    const checks = await Promise.all([
      Promise.resolve({ name: 'mongodb', ok: this.connection.readyState === 1 }),
      this.checkHttp('qdrant', `${this.config.get<string>('QDRANT_URL')}/readyz`),
      this.checkHttp('documentProcessor', `${this.config.get<string>('PROCESSOR_URL')}/health`),
      this.checkRedis(),
    ]);
    const healthy = checks.every((check) => check.ok);
    return { status: healthy ? 'ok' : 'degraded', timestamp: new Date().toISOString(), checks };
  }

  private async checkHttp(name: string, url: string): Promise<{ name: string; ok: boolean }> {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1800) });
      return { name, ok: response.ok };
    } catch {
      return { name, ok: false };
    }
  }

  private checkRedis(): Promise<{ name: string; ok: boolean }> {
    const host = this.config.get<string>('REDIS_HOST', 'localhost');
    const port = this.config.get<number>('REDIS_PORT', 6379);
    return new Promise((resolve) => {
      const socket = new Socket();
      let settled = false;
      const finish = (ok: boolean): void => {
        if (settled) return;
        settled = true;
        socket.destroy();
        resolve({ name: 'redis', ok });
      };
      socket.setTimeout(1500);
      socket.once('connect', () => socket.write('*1\r\n$4\r\nPING\r\n'));
      socket.once('data', (data) => finish(data.toString().includes('PONG')));
      socket.once('error', () => finish(false));
      socket.once('timeout', () => finish(false));
      socket.connect(port, host);
    });
  }
}
