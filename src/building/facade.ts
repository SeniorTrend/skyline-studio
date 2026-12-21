import type { BuildingFacade } from '../types/domain.js';
import { clampArchitecturalColor, DAYTIME_TONES, isCustomHexTone } from '../palettes.js';

export function normalizeFacade({ tone }: Partial<BuildingFacade>): BuildingFacade {
  if (tone && DAYTIME_TONES.some(item => item.key === tone)) return { tone };
  if (tone && isCustomHexTone(tone)) return { tone: clampArchitecturalColor(tone).hex };
  return { tone: DAYTIME_TONES[0].key };
}
