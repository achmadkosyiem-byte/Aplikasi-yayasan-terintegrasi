import type { WebsiteDisplayConfig } from '../types/foundation';

export const DEFAULT_WEBSITE_DISPLAY_CONFIG: WebsiteDisplayConfig = {
  showHeroSection: true,
  showHeroPpdbButton: true,
  showStatsStrip: true,
  showBudgetStat: true,
  showAboutSection: true,
  showOrgStructure: true,
  showUnitsSection: true,
  showProgramsSection: true,
  showProgramProgress: true,
  showPpdbSection: true,
  showPpdbCommittee: true,
  showContactSection: true,
  showCentralBoard: true,
  showContactForm: true,
  showLoginButton: true,
  hiddenUnitIds: [],
};

export function resolveWebsiteDisplayConfig(
  raw?: Partial<WebsiteDisplayConfig> | null
): WebsiteDisplayConfig {
  return {
    showHeroSection: raw?.showHeroSection !== false,
    showHeroPpdbButton: raw?.showHeroPpdbButton !== false,
    showStatsStrip: raw?.showStatsStrip !== false,
    showBudgetStat: raw?.showBudgetStat !== false,
    showAboutSection: raw?.showAboutSection !== false,
    showOrgStructure: raw?.showOrgStructure !== false,
    showUnitsSection: raw?.showUnitsSection !== false,
    showProgramsSection: raw?.showProgramsSection !== false,
    showProgramProgress: raw?.showProgramProgress !== false,
    showPpdbSection: raw?.showPpdbSection !== false,
    showPpdbCommittee: raw?.showPpdbCommittee !== false,
    showContactSection: raw?.showContactSection !== false,
    showCentralBoard: raw?.showCentralBoard !== false,
    showContactForm: raw?.showContactForm !== false,
    showLoginButton: raw?.showLoginButton !== false,
    hiddenUnitIds: Array.isArray(raw?.hiddenUnitIds)
      ? Array.from(new Set(raw.hiddenUnitIds.filter((id): id is string => typeof id === 'string' && Boolean(id))))
      : [],
  };
}
