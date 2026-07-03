import type { PortfolioStatus } from './common';

export interface Portfolio {
  id: string;
  name: string;
  description?: string;
  manager: string;
  status: PortfolioStatus;
  createdAt: string; // ISO datetime
  updatedAt: string;
}

export interface Project {
  id: string;
  portfolioId: string;
  name: string;
  system: string; // 所属系统
  description?: string;
  manager: string;
  status: PortfolioStatus;
  plannedStartDate?: string;
  plannedEndDate?: string;
  createdAt: string;
  updatedAt: string;
}
