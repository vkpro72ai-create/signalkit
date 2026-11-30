import type { LocaleCode } from './geo.js';

export interface ReferenceSource {
  id: string;
  url: string;
  title: string;
  kind: 'app_store' | 'website';
  collectedAt: string;
}

export interface ReferenceFinding {
  finding: string;
  sourceId?: string;
  quote?: string;
  status: 'observed' | 'hypothesis';
}

export interface ExpansionDirection {
  name: string;
  buyer: string;
  problem: string;
  advantage: string;
  expansion: string;
  monetization: string;
  tradeoff: string;
}

export interface ReferenceExpansionReport {
  summary: string;
  strengths: ReferenceFinding[];
  gaps: ReferenceFinding[];
  adjacentOpportunities: ExpansionDirection[];
  recommended: ExpansionDirection & {
    thesis: string;
    whyNow: string;
    mvp: string[];
    validation: string[];
    stopCondition: string;
    upsideMechanisms: string[];
  };
  unknowns: string[];
}

export interface ReferenceExpansionView {
  nicheId: string;
  projectId: string;
  language: LocaleCode;
  sources: ReferenceSource[];
  unavailableSourceCount: number;
  report: ReferenceExpansionReport;
}

export interface ReferenceExpansionInput {
  url: string;
  projectId?: string;
  relatedUrls?: string[];
  angle?: string;
  language?: LocaleCode;
}
