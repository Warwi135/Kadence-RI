import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class GenerateReportDto {
  @IsMongoId()
  workspaceId!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(240)
  title!: string;

  @IsString()
  @IsIn(['executive_summary', 'research_brief', 'comparative_report', 'findings', 'opportunity_risk'])
  reportType!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsMongoId({ each: true })
  documentIds!: string[];

  @IsString()
  @MaxLength(4000)
  @IsOptional()
  instructions = '';

  @IsString()
  @IsIn(['draft', 'pdf', 'docx', 'pptx'])
  outputFormat: 'draft' | 'pdf' | 'docx' | 'pptx' = 'draft';
}

export class UpdateReportDto {
  @IsString()
  @MinLength(1)
  @MaxLength(50000)
  content!: string;
}

export class ListReportsDto {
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
  @IsIn(['executive_summary', 'research_brief', 'comparative_report', 'findings', 'opportunity_risk'])
  @IsOptional()
  type?: string;
}
