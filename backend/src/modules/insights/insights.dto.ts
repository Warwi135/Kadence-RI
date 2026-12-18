import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CompareStudiesDto {
  @IsMongoId()
  workspaceId!: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(20)
  @IsMongoId({ each: true })
  documentIds!: string[];

  @IsString()
  @MinLength(5)
  @MaxLength(1500)
  question!: string;

  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  @IsOptional()
  comparisonDimensions?: string[];

  @IsString()
  @IsIn(['comparison', 'trend', 'contradiction', 'gap'])
  @IsOptional()
  analysisType?: string;
}

export class ListInsightsDto {
  @IsMongoId()
  workspaceId!: string;

  @IsInt()
  @Min(1)
  @Max(1000000)
  @IsOptional()
  page?: number;

  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit?: number;

  @IsString()
  @IsIn(['comparison', 'trend', 'contradiction', 'gap'])
  @IsOptional()
  type?: string;

  @IsString()
  @IsIn(['SAVED', 'ARCHIVED'])
  @IsOptional()
  status = 'SAVED';
}
