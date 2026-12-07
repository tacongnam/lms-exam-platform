export interface LevelProgress {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
}

/**
 * Deterministic XP-to-Level progression:
 * Level 1: 0-99 XP, Level 2: 100-249 XP, Level 3: 250-449 XP...
 */
export function calculateLevelFromXp(totalXp: number): LevelProgress {
  const safeXp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let threshold = 100;
  let remaining = safeXp;

  while (remaining >= threshold) {
    remaining -= threshold;
    level++;
    threshold += 50;
  }

  return {
    level,
    totalXp: safeXp,
    currentLevelXp: remaining,
    nextLevelXp: threshold,
    progressPercent: Math.min(100, Math.round((remaining / threshold) * 100)),
  };
}
