// @ts-check
import { LIMITS } from '../constants.js';

// Consume each complete note once, even when many opening parentheses are unmatched.
/** @param {string} text */
export function stripTooltipNotes(text) {
  return text.replace(/[^\n\r\u2028\u2029]+/g, stripLineNotes);
}

/** @param {string} text */
function stripLineNotes(text) {
  let result = '';
  let start = 0;
  while (start < text.length) {
    const open = text.indexOf('(', start);
    if (open === -1) break;
    const end = text.indexOf(')', open + 1);
    if (end === -1) break;
    result += text.slice(start, open);
    start = end + 1;
  }
  return result + text.slice(start);
}

// Built-in architectural glossary so every label & section heading has a clear tooltip
/** @type {Readonly<Record<string, string>>} */
const LABEL_GLOSSARY = {
  'roof bulkhead':
    'Compulsory mechanical/elevator penthouse seated on the flat structural roof slab. Adjust its height, width, and horizontal alignment.',
  'floor zones':
    'Vertical stack of floor-to-floor zones ordered from roof down to lobby. Add Occupied or Mechanical zones. The Lobby stays at the base.',
  'building layer':
    'Choose Foreground or Background z-order layer for overlapping towers on the elevation.',
  'base width':
    `Horizontal footprint width of the tower in meters (${LIMITS.MIN_WIDTH}–${LIMITS.MAX_WIDTH} m).`,
  'position x':
    'Left-edge horizontal coordinate along the East–West skyline corridor in meters.',
  'daytime facade tone':
    'Select from 14 daytime architectural curtain-wall blue and masonry/metallic neutral tones.',
  'divider bar':
    'Choose whether to draw structural transfer-slab divider bars at the Top, Bottom, Both, or None of this zone.',
  'floors':
    `Number of stories in this zone. The structural roof height limit is ${LIMITS.MAX_BUILDING_HEIGHT} m.`,
  'floor height':
    `Floor-to-floor height in meters. Mechanical floors can be up to ${LIMITS.MAX_MECH_FLOOR_HEIGHT} m tall.`,
  'fl height (m)':
    `Floor-to-floor height in meters. Mechanical floors can be up to ${LIMITS.MAX_MECH_FLOOR_HEIGHT} m tall.`,
  'standard deviation':
    'Height spread (standard deviation in meters) for Normal distribution.',
  'height (m)':
    'Vertical height in meters.',
  'width (m)':
    'Horizontal width in meters (clamped inside the building roof slab).',
  'align (%)':
    'Move the footprint from left to right within the available width.',
  'building count':
    `Total number of buildings to generate (${LIMITS.MIN_RANDOM_COUNT}–${LIMITS.MAX_RANDOM_COUNT} per savefile).`,
  'height distribution':
    'A Normal (Gaussian) distribution clusters heights around the mean. Standard deviation controls their spread.',
  'mean (m)':
    'Center target height for Normal (Gaussian) skyline generation.',
  'std dev (m)':
    'Height spread (standard deviation in meters) for Normal distribution.',
  'min height (m)':
    `Minimum generated roof height in meters (${LIMITS.MIN_BUILDING_HEIGHT}–${LIMITS.MAX_BUILDING_HEIGHT} m).`,
  'max height (m)':
    `Maximum generated roof height in meters (up to ${LIMITS.MAX_BUILDING_HEIGHT} m).`,
  'seed':
    'The same seed and settings reproduce the same skyline and main avenue.',
  'savefiles':
    'Multiple named skylines stored locally in your browser with automatic saving.',
  'buildings':
    'Searchable outliner of all towers in the active savefile.',
  'all view':
    'Switch between collapsible Tree subtrees and a Divided unified list when viewing All layers.',
  'name':
    'Building name or civic street address. Click New Name to roll another from the urban name bank.',
  'style':
    'Choose a barcode, centered bar or full louver band for mechanical floors.',
  'autosave':
    'Automatically saves building edits and camera framing to browser storage.',
};

/** @param {string} text */
export function lookupGlossary(text) {
  if (!text) return '';
  const label = text.toLowerCase().replace(/\s+/g, ' ').trim();
  if (Object.hasOwn(LABEL_GLOSSARY, label)) return LABEL_GLOSSARY[label];
  const norm = stripTooltipNotes(label).replace(/\s+/g, ' ').trim();
  if (Object.hasOwn(LABEL_GLOSSARY, norm)) return LABEL_GLOSSARY[norm];
  for (const [key, val] of Object.entries(LABEL_GLOSSARY)) {
    if (norm.startsWith(key)) return val;
  }
  return '';
}
