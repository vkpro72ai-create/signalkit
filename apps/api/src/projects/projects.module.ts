import { Module } from '@nestjs/common';
import { GeoModule } from '../geo/geo.module';
import { ProjectsService } from './projects.service';
import { ProjectsController } from './projects.controller';
import { LlmModule } from '../llm/llm.module';
import { ResearchBriefService } from './research-brief.service';

@Module({
  imports: [GeoModule, LlmModule],
  controllers: [ProjectsController],
  providers: [ProjectsService, ResearchBriefService],
  exports: [ProjectsService],
})
export class ProjectsModule {}
