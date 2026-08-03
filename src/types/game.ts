export interface Player {
  id: string;
  name: string;
  company: string;
  score: number;
  decisions: Record<number, RoundDecisions>;
  lastRoundBreakdown?: PlayerRoundResult;
}

export interface SegmentResult {
  marketShare: number;
  expectedSale: number;
  expectedRevenue: number;
  cogs: number;
  grossProfit: number;
  finalMultiplier: number;
  localScore: number;
  qualifies: boolean;
}

export interface CategoryResult {
  categoryId: string;
  categoryName: string;
  segments: {
    premium: SegmentResult;
    standard: SegmentResult;
    basic: SegmentResult;
    discount: SegmentResult;
  };
}

// Mirrors backend models/PlayerRoundResult.js
export interface PlayerRoundResult {
  userId: string;
  simulationId: string;
  groupId: string;
  roundNumber: number;
  perCategory: CategoryResult[];
  totalRevenue: number;
  totalCogs: number;
  totalGrossProfit: number;
  turnoverBonus: number;
  totalOperatingProfit: number;
  costBreakdown: {
    riderCost: number;
    fleetCost: number;
    techCost: number;
    marketingCost: number;
    hrCost: number;
  };
  score: number;
  rank: number;
}

export interface RoundDecisions {
  __completedSections?: string[];
  __activeSection?: string;
  businessModel?: string;
  marketPositioning?: string;
  productCategories: Record<string, CategoryDecision>;
  darkStores: Record<string, DarkStoreDecision>;
  deliveryFleet?: FleetDecision;
  technology: Record<string, boolean>;
  sourcing: Record<string, SourcingDecision>;
  pricing?: PricingDecision;
  marketing: Record<string, MarketingDecision>;
  operations?: OperationsDecision;
  compliance: Record<string, boolean>;
}

export interface CategoryDecision {
  enabled: boolean;
  skus?: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  extras?: Record<string, any>;
}

export interface DarkStoreDecision {
  enabled: boolean;
  count?: number;
  size?: string;
}

export interface FleetDecision {
  ownFleet: boolean;
  riderCount?: number;
  bikeCount?: number;
  electricPercent?: number;
  thirdParty: boolean;
}

export interface SourcingDecision {
  supplier: string;
  leadTime?: number;
  cost?: number;
  quality?: string;
}

export interface PricingDecision {
  strategy: string;
  deliveryCharges: string;
  aov: number;
  margin: number;
}

export interface MarketingDecision {
  enabled: boolean;
  budget?: number;
}

export interface OperationsDecision {
  storeManagers: number;
  pickers: number;
  riders: number;
  techTeam: number;
}

export interface GameState {
  currentRound: number;
  maxRounds: number;
  players: Player[];
  started: boolean;
  finished: boolean;
}