import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { LUCIDE_ICONS, renderIconSvg } from '../src/ui/icons.js';

describe('Lucide icon registry (src/ui/icons.js)', () => {
  test('renders crisp 24x24 SVG markup for every registered icon including cut, copy, and paste', () => {
    for (const required of [
      'scissors',
      'copy',
      'clipboard-paste',
      'building-2',
      'trash-2',
      'scan',
      'eye',
      'eye-off',
      'lock',
      'unlock',
      'undo-2',
      'redo-2',
      'upload',
      'download',
      'info',
      'help-circle',
      'keyboard',
      'arrow-up',
      'arrow-down',
      'x',
      'file-plus',
      'check-square',
      'align-left',
      'align-center',
      'align-right',
      'chevron-down',
      'bring-to-front',
      'send-to-back',
      'menu',
    ]) {
      assert.ok(LUCIDE_ICONS[required], `Missing required icon: ${required}`);
    }
    for (const name of Object.keys(LUCIDE_ICONS)) {
      const svg = renderIconSvg(name, { size: 16 });
      assert.ok(svg.startsWith('<svg '), `Icon ${name} must render <svg>`);
      assert.ok(svg.includes('viewBox="0 0 24 24"'), `Icon ${name} must use 24x24 viewBox`);
      assert.ok(svg.endsWith('</svg>'), `Icon ${name} must close </svg>`);
    }
    assert.equal(renderIconSvg('non-existent-icon'), '');
  });
});
