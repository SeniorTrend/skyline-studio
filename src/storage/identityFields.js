// @ts-check
// Keep v1 savefiles, workspace manifests and IndexedDB histories readable by older clients.
/** @type {[string, string][]} */
const fields = [
  ['id', 'key'],
  ['taperGroupId', 'taperGroupKey'],
  ['activeSaveId', 'activeSaveKey'],
  ['defaultSaveId', 'defaultSaveKey'],
  ['selectedId', 'selectedBuildingKey'],
  ['rootId', 'rootKey'],
  ['headId', 'headKey'],
  ['parentId', 'parentKey'],
  ['childIds', 'childKeys'],
];
const internal = new Map(fields);
const external = new Map(fields.map(([stored, local]) => [local, stored]));

/** @param {unknown} value @param {Map<string, string>} names @returns {unknown} */
function translate(value, names) {
  if (Array.isArray(value)) return value.map((item) => translate(item, names));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([name, item]) => [
    names.get(name) ?? name, translate(item, names),
  ]));
}

/** @param {unknown} value */
export function readIdentityFields(value) {
  return translate(value, internal);
}

/** @param {unknown} value */
export function writeIdentityFields(value) {
  return translate(value, external);
}
