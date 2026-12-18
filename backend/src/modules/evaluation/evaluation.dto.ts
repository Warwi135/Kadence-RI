import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsMongoId, IsNumber, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

export class EvaluationCitationDto {
  @IsMongoId()
  documentId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  page!: number;
}

export class EvaluationQuestionDto {
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  question!: string;

  @IsString()
  @MaxLength(12000)
  @IsOptional()
  expectedAnswer = '';

  @IsArray()
  @ArrayMaxSize(50)
  @IsMongoId({ each: true })
  @IsOptional()
  expectedDocumentIds: string[] = [];

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => EvaluationCitationDto)
  @IsOptional()
  expectedCitations: EvaluationCitationDto[] = [];
}

export class CreateEvaluationDatasetDto {
  @IsMongoId()
  workspaceId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsString()
  @MaxLength(1000)
  @IsOptional()
  description = '';

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => EvaluationQuestionDto)
  items!: EvaluationQuestionDto[];
}

export class EvaluationConfigDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  topK = 8;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  minimumRelevanceScore = 0.12;

  @Type(() => Number)
  @IsInt()
  @Min(1000)
  @Max(24000)
  maxContextChars = 12000;
}

export class StartEvaluationDto {
  @IsMongoId()
  datasetId!: string;

  @ValidateNested()
  @Type(() => EvaluationConfigDto)
  configuration: EvaluationConfigDto = new EvaluationConfigDto();
}

export class ReviewEvaluationDto {
  @IsString()
  @MinLength(3)
  @MaxLength(3000)
  notes!: string;

  @IsObject()
  scores!: Record<string, number | boolean | string>;
}
