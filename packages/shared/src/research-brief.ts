import type { LocaleCode } from './geo.js';

export interface ResearchBriefView {
  name: string;
  status: string;
  targetCountry: string | null;
  revision: string;
  sourceLocale: LocaleCode | null;
  parts: string[];
  translationAvailable: boolean;
}

export interface ResearchBriefTranslation {
  markdown: string;
}
