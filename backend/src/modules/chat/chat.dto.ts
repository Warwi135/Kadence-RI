import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsMongoId, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class ChatFiltersDto {
  @IsString()
  @IsOptional()
  industry?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(new Date().getFullYear() + 2)
  @IsOptional()
  year?: number;

  @IsString()
  @IsOptional()
  methodology?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];
}

export class AskQuestionDto {
  @IsMongoId()
  workspaceId!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  question!: string;

  @IsMongoId()
  @IsOptional()
  sessionId?: string;

  @IsArray()
  @ArrayMaxSize(100)
  @IsMongoId({ each: true })
  @IsOptional()
  documentIds?: string[];

  @IsObject()
  @IsOptional()
  filters: ChatFiltersDto = {};

  @IsString()
  @IsIn(['concise', 'detailed', 'evidence_only'])
  responseMode: 'concise' | 'detailed' | 'evidence_only' = 'concise';
}

export class ChatFeedbackDto {
  @IsMongoId()
  messageId!: string;

  @IsString()
  @IsIn(['helpful', 'not_helpful'])
  rating!: 'helpful' | 'not_helpful';

  @IsString()
  @MaxLength(500)
  @IsOptional()
  reason?: string;
}
