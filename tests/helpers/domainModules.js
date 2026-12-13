// Shared by ESLint and the import graph tests. Browser adapters stay outside this list.
export const domainModules = [
  'src/{constants,math,model,buildingSchema,buildingDefaults,buildingInheritance,buildingGeometry,buildingStore,skylineGenerator,camera}.js',
  'src/{presets,palettes,nameBank,history/timeline}.js',
  'src/storage/{document,identityFields,importValidator}.js',
  'src/{geometry/silhouette,perf/frameTiming,export/buildingSvg}.js',
  'src/types/**/*.ts',
  'src/{names,drafting,input,interaction,app}/**/*.js',
];
