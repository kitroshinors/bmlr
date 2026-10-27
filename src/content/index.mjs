/**
 * Backward-compatible facade for the Milestone 1 manifest API.
 * Re-exports the same symbols from the layered `src/content/` modules.
 */
export { ContentError as ManifestError } from './errors.mjs';
export { MARKDOWN_EXTENSION, PROJECT_DOC_FILES, isCorpusMarkdown, parseFilename } from './metadata/filename.mjs';
export { compareStrings, countBy } from './metadata/stats.mjs';
export { classifyTheme, THEMES, THEME_RULES, DEFAULT_THEME } from './metadata/theme.mjs';
export { scanRootCatalog, scanMigratedCatalog, readDirectory } from './catalog/index.mjs';
export { buildPathMap, readPathMap, validatePathMap, targetPathFor, buildContentStats, hashFile } from './links/path-map.mjs';
export { executeMigration, planMigration, verifyMigration, buildContentManifest, MIGRATION_SCHEMA_VERSION } from './pipeline/migrate.mjs';
