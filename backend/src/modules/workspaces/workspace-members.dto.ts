import { IsEmail, IsIn, IsOptional, MaxLength } from 'class-validator';

export class AddWorkspaceMemberDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsIn(['ADMIN', 'RESEARCHER', 'VIEWER'])
  role!: 'ADMIN' | 'RESEARCHER' | 'VIEWER';
}

export class UpdateWorkspaceMemberDto {
  @IsIn(['ADMIN', 'RESEARCHER', 'VIEWER'])
  @IsOptional()
  role?: 'ADMIN' | 'RESEARCHER' | 'VIEWER';

  @IsIn(['ACTIVE', 'DISABLED'])
  @IsOptional()
  status?: 'ACTIVE' | 'DISABLED';
}
