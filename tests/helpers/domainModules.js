// Shared by ESLint and the import graph tests. Browser adapters stay outside this list.
export const domainModules = [
  'src/{constants,math,model,buildingSchema,buildingDefaults,buildingInheritance,buildingGeometry,buildingStore,skylineGenerator,camera}.{js,ts}',
  'src/{presets,palettes,nameBank,history/timeline,zip}.{js,ts}',
  'src/storage/{buildingSections,document,identityFields,importValidator}.{js,ts}',
  'src/{geometry/silhouette,perf/frameTiming,perf/diagnostics,export/buildingSvg}.{js,ts}',
  'src/types/**/*.ts',
  'src/{building,names,drafting,input,interaction,app}/**/*.{js,ts}',
];
