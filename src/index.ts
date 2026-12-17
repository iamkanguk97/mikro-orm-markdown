import type { EntityMetadata, Options } from '@mikro-orm/core';
import { MetadataError } from '@mikro-orm/core';
import { DEFAULT_TITLE } from './defaults.js';
import {
  bindJsDocToEntitySources,
  bindSchemaJsDoc,
  type JsDocResult,
  type LoadedJsDocResult,
  loadJsDoc,
} from './docs/jsdoc.js';
import { causeChain } from './error-chain.js';
import { emitWarning, StructuredError, type WarnHandler } from './messages.js';
import {
  collectConfiguredEntitySourceStrings,
  type LoadedEntityMetadata,
  loadEntityMetadata,
} from './metadata/load.js';
import { isRenderableMeta } from './metadata/renderable.js';
import { buildDocumentModel, type DocumentModel } from './model/build.js';
import { MissingTsMorphSourceError, withTsMorphMetadataProvider } from './provider.js';
import { renderMarkdown } from './render/markdown.js';
import type { ErdColumnType, MermaidRenderOptions } from './render/mermaid.js';

export type { StructuredMessage, WarnHandler } from './messages.js';
export { StructuredError } from './messages.js';
export { MetadataLoadError } from './metadata/load.js';
export type { ErdColumnType, MermaidLayout, MermaidRenderOptions, MermaidTheme } from './render/mermaid.js';

/** Options for the programmatic API. */
export interface GenerateMarkdownOptions {
  /** MikroORM configuration (driver, entities, dbName, …). */
  orm: Options;
  /** Title shown as the H1 heading in the generated document. */
  title?: string;
  /** Optional description paragraph rendered below the H1 heading. */
  description?: string;
  /**
   * Source globs/paths (`.ts`) to read JSDoc from. Use this when your entities
   * run from compiled JavaScript (`entities: ['./dist/**\/*.js']`): build tools
   * strip comments, so descriptions and `@namespace`/`@hidden` tags would
   * otherwise be lost. Defaults to each entity's own discovered source file.
   */
  src?: string[];
  /**
   * Receives non-fatal warnings (e.g. JSDoc cannot be read from compiled JS).
   * The first argument is always a flat, self-contained message. Handlers that
   * declare a second parameter also receive a `StructuredMessage` for long
   * guidance warnings; variadic loggers passed directly (`onWarn: console.warn`)
   * keep receiving just the string.
   */
  onWarn?: WarnHandler;
  /**
   * Optional Mermaid rendering options. When provided, a YAML frontmatter block
   * is prepended to each erDiagram fence. Omit to preserve default viewer behavior.
   */
  mermaid?: MermaidRenderOptions;
  /**
   * Which type the ERD shows for each column. `'generic'` (default) shows the
   * database-neutral word (`string`, `integer`). `'db'` shows the DB column
   * type of the configured driver instead (`varchar(255)`, `timestamptz`).
   * The Markdown table is not affected: it always shows the generic word
   * followed by the DB type in parentheses.
   *
   * Types with a comma or a space (`numeric(10,2)`, `double precision`) need
   * Mermaid 11.16 or later to draw.
   */
  erdColumnType?: ErdColumnType;
  /**
   * DB column names to omit from every entity's ERD box and column table,
   * e.g. shared audit columns like `['created_at', 'updated_at']`. Matching is
   * exact. Excluding all columns of a foreign key also removes its relation
   * edge. Index, unique, and check constraints are always kept, even when they
   * cover an excluded column.
   */
  excludeColumns?: string[];
}

/** File extensions produced by a TypeScript build, where comments are stripped. */
const COMPILED_JS = /\.(c|m)?js$/i;

/**
 * Decides which files JSDoc should be read from.
 *
 * When the caller provides `src`, those paths win. Otherwise we fall back to the
 * source files MikroORM discovered each entity from — and if those are compiled
 * JavaScript, JSDoc (descriptions, `@namespace`, and crucially `@hidden`) is
 * gone, so we warn the user and point them at `src`.
 */
/** True when the caller provided explicit JSDoc source paths. */
function hasExplicitSrc(src: string[] | undefined): src is string[] {
  return src !== undefined && src.length > 0;
}

export function resolveJsDocSources(sourcePaths: string[], src: string[] | undefined, onWarn?: WarnHandler): string[] {
  if (hasExplicitSrc(src)) {
    return src;
  }

  if (sourcePaths.some((p) => COMPILED_JS.test(p))) {
    emitWarning(onWarn, {
      title: 'JSDoc source unavailable',
      detail:
        'Entities were discovered from compiled JavaScript, so JSDoc comments cannot be read ' +
        '(build tools strip comments).',
      impact: [
        'Descriptions may be missing.',
        '@namespace and @hidden tags will not be applied.',
        'Hidden entities may be exposed in the generated document.',
      ],
      fix:
        'Pass --src "<glob to your .ts sources>" (or the `src` option) to read JSDoc ' +
        'from the original TypeScript files.',
    });
  }

  return sourcePaths;
}

function assertExplicitJsDocSourcesMatched(jsDocResult: JsDocResult, src: string[]): void {
  if (jsDocResult.sourceFileCount === 0) {
    throw new StructuredError({
      title: 'No JSDoc sources matched the explicit src paths',
      detail: `No source files matched the explicit src paths: ${src.join(', ')}.`,
      impact: ['Without matching TypeScript sources, JSDoc tags such as @namespace and @hidden cannot be read.'],
      fix: 'Check the --src glob/path (or the `src` option) so it matches your TypeScript entity sources.',
    });
  }
}

function collectRequiredEmbeddableClassNames(docModel: DocumentModel): Set<string> {
  const classNames = new Set<string>();

  for (const group of docModel.groups) {
    for (const entity of group.textEntities) {
      for (const column of entity.model.columns) {
        if (column.embeddedIn !== undefined && column.embeddedPropName !== undefined) {
          classNames.add(column.embeddedIn);
        }
      }
    }
  }

  return classNames;
}

function assertExplicitEntityJsDocSourceCoverage(
  metas: EntityMetadata[],
  jsDocResult: JsDocResult,
  schemaEntityClassNames: ReadonlySet<string>,
  onWarn?: WarnHandler
): void {
  // Schema-defined entities have no class declaration for --src to cover, so
  // demanding one would fail every valid config that mixes in a schema entity.
  // Their JSDoc gap is already reported by warnSchemaEntityJsDocUnavailable.
  const coverable = metas.filter((meta) => isRenderableMeta(meta) && !schemaEntityClassNames.has(meta.className));

  const missingConcrete = coverable
    .filter((meta) => !meta.abstract)
    .map((meta) => meta.className)
    .filter((className) => !jsDocResult.classNames.has(className));

  if (missingConcrete.length > 0) {
    throw missingSrcCoverageError(
      `Explicit src paths did not include source declarations for discovered entities: ${missingConcrete.join(', ')}.`,
      ['JSDoc tags such as @namespace and @hidden for the missing entities cannot be read.'],
      'Check that --src (or the `src` option) points at all TypeScript entity files.'
    );
  }

  // Abstract STI parents appear in the diagram but are often defined in a separate
  // base-class file that --src may not cover. Warn rather than error so the user
  // knows @hidden/@namespace won't apply to them.
  const missingAbstract = coverable
    .filter((meta) => meta.abstract)
    .map((meta) => meta.className)
    .filter((className) => !jsDocResult.classNames.has(className));

  if (missingAbstract.length > 0) {
    emitWarning(onWarn, {
      title: 'Abstract STI parent entities missing from src paths',
      detail: `Abstract STI parent entities were not found in the explicit src paths: ${missingAbstract.join(', ')}.`,
      impact: ['@hidden and @namespace tags for these entities will not be applied.'],
      fix: 'Include their source files in --src to enable JSDoc tags for them.',
    });
  }
}

function assertExplicitEmbeddableJsDocSourceCoverage(jsDocResult: JsDocResult, docModel: DocumentModel): void {
  const missingEmbeddables = [...collectRequiredEmbeddableClassNames(docModel)].filter(
    (className) => !jsDocResult.classNames.has(className)
  );

  if (missingEmbeddables.length > 0) {
    throw missingSrcCoverageError(
      'Explicit src paths did not include source declarations for document-contributing embeddables: ' +
        `${missingEmbeddables.join(', ')}.`,
      ['Property descriptions for the missing embeddables cannot be read.'],
      'Check that --src (or the `src` option) points at all required TypeScript source files.'
    );
  }
}

/**
 * Both explicit-src coverage failures share one title on purpose: each means
 * "your --src does not cover everything the document needs"; the detail line
 * names what exactly is missing.
 */
function missingSrcCoverageError(detail: string, impact: string[], fix: string): StructuredError {
  return new StructuredError({
    title: 'Entities missing from the explicit src paths',
    detail,
    impact,
    fix,
  });
}

/**
 * Layers schema-declaration JSDoc over the class-bound result, then warns for
 * the schema entities whose declaration could not be read with confidence —
 * so a @hidden written on an unread declaration is never dropped silently
 * (#107). Class-linked declarations merge per the #106 precedence rules
 * (class wins field by field, @hidden OR'd) inside bindSchemaJsDoc.
 */
function bindSchemaJsDocWithWarning(
  loadedJsDoc: LoadedJsDocResult,
  classBoundJsDoc: JsDocResult,
  schemaEntityClassNames: ReadonlySet<string>,
  entitySourcePaths: ReadonlyMap<string, string>,
  onWarn?: WarnHandler
): JsDocResult {
  const schemaEntitySourcePaths = new Map(
    [...schemaEntityClassNames].map((name) => [name, entitySourcePaths.get(name)])
  );
  const { jsDocResult, jsDocReadEntityNames } = bindSchemaJsDoc(loadedJsDoc, classBoundJsDoc, schemaEntitySourcePaths);
  warnSchemaEntityJsDocUnavailable(
    [...schemaEntityClassNames].filter((name) => !jsDocReadEntityNames.has(name)),
    onWarn
  );
  return jsDocResult;
}

/**
 * Schema-defined entities (EntitySchema, and MikroORM 7's defineEntity() which
 * is built on it) read their JSDoc from the exported schema declaration
 * (#106). This warning covers the ones whose declaration could not be read:
 * not found in the scanned sources, ambiguous, or found only in compiled
 * JavaScript with no comments left.
 */
function warnSchemaEntityJsDocUnavailable(entityNames: string[], onWarn?: WarnHandler): void {
  if (entityNames.length === 0) {
    return;
  }
  const names = [...entityNames].sort();

  emitWarning(onWarn, {
    title: 'JSDoc unavailable for schema-defined entities',
    detail:
      `JSDoc could not be read for these schema-defined entities: ${names.join(', ')}. ` +
      'Their schema declarations were not found in the scanned sources, or were found only in compiled ' +
      'JavaScript where build tools strip comments.',
    impact: [
      'Descriptions written on these declarations will be missing.',
      '@namespace and @hidden tags on these declarations are not applied.',
      'Entities marked @hidden may appear in the generated document.',
    ],
    fix: 'Pass --src "<glob to your .ts sources>" (or the `src` option) pointing at the files declaring these schemas.',
  });
}

function hasMissingTsMorphSourceError(err: unknown): boolean {
  return causeChain(err).some((entry) => entry instanceof MissingTsMorphSourceError);
}

/**
 * True when MikroORM's own metadata analysis failed. The TsMorph provider
 * raises `MetadataError` ("Source class for entity X not found") for every
 * EntitySchema-defined entity in a `.ts` source, because there is no class
 * declaration to analyse. Matched by class and by `name` so the check holds
 * across both supported MikroORM majors and across duplicated
 * `@mikro-orm/core` module instances.
 */
function hasMikroOrmMetadataError(err: unknown): boolean {
  return causeChain(err).some(
    (entry) => entry instanceof MetadataError || (entry instanceof Error && entry.name === 'MetadataError')
  );
}

async function loadEntityMetadataWithTsMorphFallback(
  originalOrm: Options,
  effectiveOrm: Options,
  onWarn?: WarnHandler
): Promise<LoadedEntityMetadata> {
  try {
    return await loadEntityMetadata(effectiveOrm);
  } catch (err) {
    const wasAutoInjected = originalOrm.metadataProvider === undefined && effectiveOrm.metadataProvider !== undefined;
    // Retry without the auto-injected provider only when the failure came from
    // TsMorph source analysis: this package's own missing-source sentinel, or
    // MikroORM's MetadataError (see hasMikroOrmMetadataError). Arbitrary
    // errors keep propagating untouched.
    if (!wasAutoInjected || !(hasMissingTsMorphSourceError(err) || hasMikroOrmMetadataError(err))) {
      throw err;
    }

    let loaded: LoadedEntityMetadata;
    try {
      loaded = await loadEntityMetadata(originalOrm);
    } catch {
      // The retry exists only to recover from provider-inflicted failures;
      // when it fails too, the original error is the more accurate diagnosis.
      throw err;
    }

    // The fix branches by cause (#122): when schema-defined entities are in
    // play, suggesting `entitiesTs` is actively harmful — MikroORM would then
    // discover only the `entitiesTs` entries and silently drop everything in
    // `entities` (verified empirically in PR #119). Pinning the provider the
    // retry just succeeded with is the always-working advice for that case.
    const hasSchemaEntities = loaded.schemaEntityClassNames.size > 0 || loaded.unconfirmedEntityClassNames.size > 0;
    emitWarning(onWarn, {
      title: 'TypeScript metadata source unavailable',
      detail:
        'The automatically selected TypeScript metadata provider could not analyse the sources for every entity, ' +
        'so generation succeeded by retrying with the original metadata provider.',
      impact: ['Type information will come from runtime decorator metadata instead of TypeScript source analysis.'],
      fix: hasSchemaEntities
        ? 'Pin `metadataProvider` explicitly in the ORM config (e.g. `ReflectMetadataProvider`): the TypeScript ' +
          'provider cannot analyse schema-defined entities, and configuring `entitiesTs` would make MikroORM ' +
          'discover only those entries.'
        : 'Configure `entitiesTs` to point at the original TypeScript entity sources when source analysis is required.',
    });
    return loaded;
  }
}

/**
 * Generates a Mermaid ERD + markdown documentation document from MikroORM
 * entity metadata.
 *
 * JSDoc tags (@namespace, @erd, @describe, @hidden) and descriptions are
 * read directly from each entity's own source file — no separate path needs
 * to be specified. When entities run from compiled JavaScript (where comments
 * are stripped), pass `src` to read JSDoc from the original `.ts` files.
 *
 * @example
 * ```ts
 * import { generateMarkdown } from 'mikro-orm-markdown';
 * import ormConfig from './mikro-orm.config.js';
 *
 * const markdown = await generateMarkdown({
 *   orm: ormConfig,
 *   title: 'My Database',
 * });
 * ```
 */
export async function generateMarkdown(options: GenerateMarkdownOptions): Promise<string> {
  const { orm, title = DEFAULT_TITLE, description, src, onWarn, mermaid, excludeColumns, erdColumnType } = options;

  const effectiveOrm = await withTsMorphMetadataProvider(orm);
  const loaded = await loadEntityMetadataWithTsMorphFallback(orm, effectiveOrm, onWarn);
  const { metas, sourcePaths, entitySourcePaths } = loaded;
  const schemaEntityClassNames = new Set([...loaded.schemaEntityClassNames, ...loaded.unconfirmedEntityClassNames]);
  const hasSchemaEntities = schemaEntityClassNames.size > 0;
  const explicitSrc = hasExplicitSrc(src);
  const jsDocSourcePaths = resolveJsDocSources(sourcePaths, src, onWarn);
  // Schema entities often carry no meta.path (v7 never sets it), so widen the
  // scan with the config's own entity strings — never overriding an explicit
  // src, and never touching the decorator-only path.
  const scanPaths =
    hasSchemaEntities && !explicitSrc
      ? [...new Set([...jsDocSourcePaths, ...collectConfiguredEntitySourceStrings(orm)])]
      : jsDocSourcePaths;
  const loadedJsDoc = loadJsDoc(scanPaths, onWarn, { scanSchemaDeclarations: hasSchemaEntities });
  const classBoundJsDoc = bindJsDocToEntitySources(loadedJsDoc, entitySourcePaths, {
    allowCompiledSourceFallback: explicitSrc,
  });
  const jsDocResult = hasSchemaEntities
    ? bindSchemaJsDocWithWarning(loadedJsDoc, classBoundJsDoc, schemaEntityClassNames, entitySourcePaths, onWarn)
    : classBoundJsDoc;
  if (explicitSrc) {
    assertExplicitJsDocSourcesMatched(jsDocResult, src);
    assertExplicitEntityJsDocSourceCoverage(metas, jsDocResult, schemaEntityClassNames, onWarn);
  }
  const docModel = buildDocumentModel(metas, jsDocResult, title, { description, onWarn, excludeColumns });
  if (explicitSrc) {
    assertExplicitEmbeddableJsDocSourceCoverage(jsDocResult, docModel);
  }
  return renderMarkdown(docModel, mermaid, erdColumnType);
}
