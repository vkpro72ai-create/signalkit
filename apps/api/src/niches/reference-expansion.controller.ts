import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { SUPPORTED_LOCALES, type LocaleCode, type ReferenceExpansionInput } from '@signalkit/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/auth.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { ReferenceExpansionService } from './reference-expansion.service';

class ExpandReferenceDto implements ReferenceExpansionInput {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  projectId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @IsString({ each: true })
  @MaxLength(2048, { each: true })
  relatedUrls?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(1200)
  angle?: string;

  @IsOptional()
  @IsIn(SUPPORTED_LOCALES)
  language?: LocaleCode;
}

@Controller('workspaces/:workspaceId')
export class ReferenceExpansionController {
  constructor(private readonly references: ReferenceExpansionService) {}

  @Post('reference-expansions')
  @RequirePermissions('niche:discover', 'project:create')
  expand(@Param('workspaceId') workspaceId: string, @CurrentUser() user: JwtPayload, @Body() input: ExpandReferenceDto) {
    return this.references.expand(workspaceId, user.sub, input);
  }

  @Get('niches/:nicheId/reference-expansion')
  @RequirePermissions('niche:read')
  get(@Param('workspaceId') workspaceId: string, @Param('nicheId') nicheId: string) {
    return this.references.get(workspaceId, nicheId);
  }
}
