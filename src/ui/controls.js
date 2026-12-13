// @ts-check
// Shared controls must exist on both pages. Optional, surface-specific controls use nullable lookups.
/**
 * @template {HTMLElement} T
 * @param {string} name
 * @param {{new(): T}} kind
 */
export function requiredControl(name, kind) {
  const element = document.getElementById(name);
  if (!(element instanceof kind)) throw new Error('Missing or invalid Studio control ' + name);
  return element;
}

/** @param {string} name */
export const requiredElement = name => requiredControl(name, HTMLElement);
/** @param {string} name */
export const requiredInput = name => requiredControl(name, HTMLInputElement);
/** @param {string} name */
export const requiredButton = name => requiredControl(name, HTMLButtonElement);
/** @param {string} name */
export const requiredSelect = name => requiredControl(name, HTMLSelectElement);
/** @param {string} name */
export const requiredDialog = name => requiredControl(name, HTMLDialogElement);
/** @param {string} name */
export const requiredTextarea = name => requiredControl(name, HTMLTextAreaElement);

/** @param {string} selector */
export function matchingControls(selector) {
  return Array.from(document.querySelectorAll(selector)).filter(element => element instanceof HTMLElement);
}
