import { IsMongoId, IsString, MaxLength, MinLength } from 'class-validator';

export class AskDashboardDto {
  @IsMongoId()
  workspaceId!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  question!: string;
}
