// Urban architectural name bank facade — re-exports lexicons, complex parser, and generator.

export {
  STANDALONE_THOROUGHFARES,
  STREET_BASES,
  NUMBERED_CROSS_STREETS,
  DIRECTIONALS,
  COMPLEX_ROOTS,
  COMPLEX_TYPES,
  BUILDING_ORDINALS,
  INTERSECTION_PAIRS,
  STANDALONE_ROOTS,
  TWO_WORD_TYPOLOGIES,
  STANDALONE_TYPOLOGIES,
  THE_PROPER_NAMES,
} from './names/lexicons.js';

export {
  parseNumberedComplexName,
  formatNumberedComplex,
  getExistingComplexTracks,
} from './names/complexParser.js';

export { pickMainAvenue, generateBuildingName } from './names/generator.js';
