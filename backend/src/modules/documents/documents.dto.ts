import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsMongoId, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';

const parseTags = ({ value }: { value: unknown }): string[] => {
  if (Array.isArray(value)) return value.map(String).map((tag) => tag.trim()).filter(Boolean).slice(0, 20);
  if (typeof value !== 'string' || !value.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String).map((tag) => tag.trim()).filter(Boolean).slice(0, 20);
  } catch {}
  return value.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 20);
};

const parseUserIds = ({ value }: { value: unknown }): string[] => {
  if (Array.isArray(value)) return value.map(String).filter(Boolean).slice(0, 50);
  if (typeof value !== 'string' || !value.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean).slice(0, 50);
  } catch {}
  return value.split(',').map((id) => id.trim()).filter(Boolean).slice(0, 50);
};

export class UploadDocumentDto {
  @IsString()
  @Length(1, 240)
  title!: string;

  @IsString()
  @MaxLength(120)
  @IsOptional()
  industry = '';

  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(new Date().getFullYear() + 2)
  @IsOptional()
  year?: number;

  @IsString()
  @MaxLength(160)
  @IsOptional()
  methodology = '';

  @Transform(parseTags)
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags: string[] = [];

  @IsString()
  @IsIn(['PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'HIGHLY_CONFIDENTIAL'])
  classification: 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL' = 'INTERNAL';

  @IsString()
  @Length(24, 24)
  workspaceId!: string;

  @Transform(parseUserIds)
  @IsArray()
  @ArrayMaxSize(50)
  @IsMongoId({ each: true })
  @IsOptional()
  accessUserIds: string[] = [];
}

export class ListDocumentsDto {
  @IsString()
  @Length(24, 24)
  workspaceId!: string;

  @IsString()
  @MaxLength(120)
  @IsOptional()
  industry?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @IsOptional()
  year?: number;

  @IsString()
  @MaxLength(160)
  @IsOptional()
  methodology?: string;

  @IsString()
  @IsIn(['UPLOADED', 'PROCESSING', 'READY', 'FAILED', 'DELETED'])
  @IsOptional()
  status?: string;

  @IsString()
  @MaxLength(60)
  @IsOptional()
  tag?: string;

  @IsString()
  @MaxLength(200)
  @IsOptional()
  search?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit = 20;

  @IsString()
  @IsIn(['createdAt', 'title', 'year', 'updatedAt'])
  @IsOptional()
  sort = 'createdAt';

  @IsString()
  @IsIn(['asc', 'desc'])
  @IsOptional()
  order = 'desc';
}
