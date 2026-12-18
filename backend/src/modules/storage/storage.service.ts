import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createReadStream } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

@Injectable()
export class StorageService {
  private readonly root: string;

  constructor(config: ConfigService) {
    this.root = path.resolve(config.get<string>('STORAGE_ROOT', './storage'));
  }

  async stageDirectory(): Promise<string> {
    const directory = path.join(this.root, '.staging');
    await mkdir(directory, { recursive: true });
    return directory;
  }

  async storeOriginal(temporaryPath: string, workspaceId: string, documentId: string, fileName: string): Promise<string> {
    const safeName = this.safeFileName(fileName);
    const key = path.posix.join('original', workspaceId, documentId, `${randomUUID()}-${safeName}`);
    const destination = this.resolve(key);
    await mkdir(path.dirname(destination), { recursive: true });
    await rename(temporaryPath, destination);
    return key;
  }

  async saveArtifact(key: string, contents: string | Buffer): Promise<void> {
    const destination = this.resolve(key);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, contents, { flag: 'w' });
  }

  resolve(key: string): string {
    if (!key || path.isAbsolute(key) || key.includes('..') || key.includes('\\')) {
      throw new InternalServerErrorException({ errorCode: 'INVALID_STORAGE_KEY', message: 'Kunci penyimpanan tidak valid.' });
    }
    const resolved = path.resolve(this.root, key);
    if (!resolved.startsWith(`${this.root}${path.sep}`)) {
      throw new InternalServerErrorException({ errorCode: 'INVALID_STORAGE_KEY', message: 'Kunci penyimpanan berada di luar root.' });
    }
    return resolved;
  }

  openReadStream(key: string): NodeJS.ReadableStream {
    return createReadStream(this.resolve(key));
  }

  async removeTemporary(filePath: string): Promise<void> {
    if (filePath) await rm(filePath, { force: true });
  }

  async removeDocumentFiles(workspaceId: string, documentId: string, originalKey?: string | null): Promise<void> {
    const directories = [
      path.join(this.root, 'original', workspaceId, documentId),
      path.join(this.root, 'structured', 'json', workspaceId),
      path.join(this.root, 'structured', 'markdown', workspaceId),
    ];
    if (originalKey) await rm(this.resolve(originalKey), { force: true });
    await rm(directories[0], { recursive: true, force: true });
    await rm(path.join(directories[1], `${documentId}.json`), { force: true });
    await rm(path.join(directories[2], `${documentId}.md`), { force: true });
  }

  private safeFileName(name: string): string {
    const leaf = path.basename(name.normalize('NFKD')).replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 180);
    return leaf && leaf !== '.' && leaf !== '..' ? leaf : 'research.pdf';
  }
}
