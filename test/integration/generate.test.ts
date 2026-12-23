import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  Entity,
  type EntityClass,
  EntitySchema,
  Formula,
  MetadataStorage,
  type Options,
  PrimaryKey,
  Property,
  ReflectMetadataProvider,
} from '@mikro-orm/core';
import { MariaDbDriver } from '@mikro-orm/mariadb';
import { MySqlDriver } from '@mikro-orm/mysql';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { TsMorphMetadataProvider } from '@mikro-orm/reflection';
import { SqliteDriver } from '@mikro-orm/sqlite';
import { describe, expect, it, vi } from 'vitest';
import { generateMarkdown, resolveJsDocSources, StructuredError, type StructuredMessage } from '../../src/index.js';
import { MetadataLoadError } from '../../src/metadata/load.js';
import { CoverageAddress, UnusedCoverageAddress } from '../fixtures/embeddable-coverage/Address.js';
import {
  ErdOnlyEmbeddedOwner,
  HiddenEmbeddedOwner,
  PlainCoverageEntity,
  VisibleEmbeddedOwner,
} from '../fixtures/embeddable-coverage/Owners.js';
import config from '../fixtures/mikro-orm.config.js';
import typeOmittedConfig from '../fixtures/mikro-orm.type-omitted.config.js';
import { CollisionEntity } from '../fixtures/source-identity/entity/CollisionEntity.js';
import {
  DescribedJsDocAddress,
  TableCommentSoftDeletableBase,
  TagOnlyJsDocAddress,
} from '../fixtures/table-comment/Entities.js';
import { inMemorySqliteOptions } from '../helpers/orm.js';
import { COLLISION_DTO_SOURCE, COLLISION_ENTITY_SOURCE, fixturePath } from '../helpers/paths.js';
import { makeTempDir } from '../helpers/temp-dir.js';
import { extractMermaidDiagramSources, parseMermaidDiagram, parseMermaidErSnapshot } from '../render/mermaid-parser.js';

const COMPILED_IDENTITY_SOURCE = fixturePath('source-identity', 'compiled', 'CompiledIdentityEntity.ts');
const COMPILED_IDENTITY_DUPLICATE = fixturePath('source-identity', 'compiled-duplicate', 'CompiledIdentityEntity.ts');
const EMBEDDABLE_ADDRESS_SOURCE = fixturePath('embeddable-coverage', 'Address.ts');
const EMBEDDABLE_OWNERS_SOURCE = fixturePath('embeddable-coverage', 'Owners.ts');

/**
 * A fresh class per call: the decorators register the class in MikroORM's
 * global MetadataStorage, so sharing one class between tests would leak state.
 */
function makeRuntimeJsUser(): EntityClass<object> {
  class RuntimeJsUser {}
  Entity()(RuntimeJsUser);
  PrimaryKey({ type: 'integer' })(RuntimeJsUser.prototype, 'id');
  Property({ type: 'string' })(RuntimeJsUser.prototype, 'name');
  return RuntimeJsUser;
}

function createCompiledIdentityEntity(metadataPath: string): EntityClass<object> {
  class CompiledIdentityEntity {}
  Object.defineProperty(CompiledIdentityEntity, MetadataStorage.PATH_SYMBOL, {
    value: metadataPath,
    writable: true,
  });
  Entity()(CompiledIdentityEntity);
  PrimaryKey({ type: 'integer' })(CompiledIdentityEntity.prototype, 'id');
  Property({ type: 'string' })(CompiledIdentityEntity.prototype, 'name');
  return CompiledIdentityEntity;
}

const sqlDriverSmokeCases = [
  ['SQLite', SqliteDriver, ':memory:'],
  ['PostgreSQL', PostgreSqlDriver, 'mikro_orm_markdown_test'],
  ['MySQL', MySqlDriver, 'mikro_orm_markdown_test'],
  ['MariaDB', MariaDbDriver, 'mikro_orm_markdown_test'],
] as const;

/**
 * One column per surveyed type declaration: [column name, the `type` the
 * developer writes, the generic word expected in the rendered output].
 * It covers every name MikroORM itself knows (its common list plus the
 * PostgreSQL aliases) and the dialect spellings, pass-through types and
 * arrays on top.
 */
const surveyedColumnTypes = [
  ['id', 'number', 'integer'],
  ['c_string', 'string', 'string'],
  ['c_text', 'text', 'string'],
  ['c_varchar', 'varchar', 'string'],
  ['c_varchar_255', 'varchar(255)', 'string'],
  ['c_character_varying', 'character varying', 'string'],
  ['c_character', 'character', 'string'],
  ['c_char', 'char', 'string'],
  ['c_bpchar', 'bpchar', 'string'],
  ['c_citext', 'citext', 'string'],
  ['c_inet', 'inet', 'string'],
  ['c_enum', 'enum', 'string'],
  ['c_uuid', 'uuid', 'uuid'],
  ['c_integer', 'integer', 'integer'],
  ['c_int', 'int', 'integer'],
  ['c_int2', 'int2', 'integer'],
  ['c_int4', 'int4', 'integer'],
  ['c_int8', 'int8', 'integer'],
  ['c_smallint', 'smallint', 'integer'],
  ['c_tinyint', 'tinyint', 'integer'],
  ['c_mediumint', 'mediumint', 'integer'],
  ['c_bigint', 'bigint', 'integer'],
  ['c_serial', 'serial', 'integer'],
  ['c_serial4', 'serial4', 'integer'],
  ['c_serial8', 'serial8', 'integer'],
  ['c_smallserial', 'smallserial', 'integer'],
  ['c_bigserial', 'bigserial', 'integer'],
  ['c_float', 'float', 'float'],
  ['c_float4', 'float4', 'float'],
  ['c_float8', 'float8', 'float'],
  ['c_double', 'double', 'float'],
  ['c_double_precision', 'double precision', 'float'],
  ['c_real', 'real', 'float'],
  ['c_decimal', 'decimal', 'decimal'],
  ['c_numeric', 'numeric', 'decimal'],
  ['c_numeric_10_2', 'numeric(10,2)', 'decimal'],
  ['c_money', 'money', 'decimal'],
  ['c_boolean', 'boolean', 'boolean'],
  ['c_bool', 'bool', 'boolean'],
  ['c_js_date', 'Date', 'datetime'],
  ['c_datetime', 'datetime', 'datetime'],
  ['c_timestamp', 'timestamp', 'datetime'],
  ['c_timestamptz', 'timestamptz', 'datetime'],
  ['c_date', 'date', 'date'],
  ['c_time', 'time', 'time'],
  ['c_timetz', 'timetz', 'time'],
  ['c_json', 'json', 'json'],
  ['c_jsonb', 'jsonb', 'json'],
  ['c_object', 'object', 'json'],
  ['c_blob', 'blob', 'binary'],
  ['c_bytea', 'bytea', 'binary'],
  ['c_buffer', 'buffer', 'binary'],
  ['c_uint8array', 'uint8array', 'binary'],
  ['c_interval', 'interval', 'interval'],
  ['c_geometry', 'geometry', 'geometry'],
  ['c_tsvector', 'tsvector', 'tsvector'],
  ['c_array', 'array', 'array'],
  ['c_number_array', 'number[]', 'integer[]'],
  ['c_varchar_array', 'varchar(20)[]', 'string[]'],
  ['c_numeric_array', 'numeric(10,2)[]', 'decimal[]'],
  ['c_date_array', 'Date[]', 'datetime[]'],
  ['c_string_array', 'string[]', 'string[]'],
  ['c_readonly_array', 'readonly number[]', 'integer[]'],
  ['c_sized_array', 'int[3]', 'integer[]'],
] as const;

const expectedSurveyedTypes = Object.fromEntries(surveyedColumnTypes.map(([name, , generic]) => [name, generic]));

/** A fresh schema per call: discovery rewrites `prop.type` in place, which would leak between drivers. */
function makeColumnSurveySchema(): EntitySchema {
  return new EntitySchema({
    name: 'ColumnSurveySchema',
    properties: Object.fromEntries(
      surveyedColumnTypes.map(([name, type]) => [name, name === 'id' ? { type, primary: true } : { type }])
    ),
  });
}

/** The same columns declared through decorators; a fresh class per call (see makeRuntimeJsUser). */
function makeColumnSurveyDecoratorEntity(): EntityClass<object> {
  class ColumnSurveyDecorator {}
  Entity()(ColumnSurveyDecorator);
  for (const [name, type] of surveyedColumnTypes) {
    const decorate = name === 'id' ? PrimaryKey({ type }) : Property({ type });
    decorate(ColumnSurveyDecorator.prototype, name);
  }
  return ColumnSurveyDecorator;
}

/** Column name → type word, read from the entity's box in the Mermaid ERD. */
function readErdColumnTypes(md: string, entityName: string): Record<string, string> {
  const boxStart = md.indexOf(`  ${entityName} {`);
  const box = md.slice(boxStart, md.indexOf('\n  }', boxStart));
  const columnLines = box.split('\n').slice(1);
  return Object.fromEntries(
    columnLines.map((line) => {
      const [type, name] = line.trim().split(' ');
      return [name, type];
    })
  );
}

/** The generic word of each Type cell, without the parenthesized DB type. */
function withoutDbTypes(cells: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(cells).map(([name, cell]) => [name, cell.split(' (')[0] ?? cell]));
}
/**
 * Column name → Type cell, read from the entity's Markdown table. The cell is
 * returned as a reader sees it: the backslashes that escape an array type's
 * brackets (`integer\[\]`) are taken off.
 */
function readTableColumnTypes(md: string, entityName: string): Record<string, string> {
  const sectionStart = md.indexOf(`### ${entityName}\n`);
  const nextSection = md.indexOf('\n### ', sectionStart + 1);
  const section = md.slice(sectionStart, nextSection === -1 ? undefined : nextSection);
  const rows = section.split('\n').filter((line) => line.startsWith('| ') && !line.startsWith('| Column |'));
  return Object.fromEntries(
    rows.map((row) => {
      const [, name, type] = row.split('|').map((cell) => cell.trim());
      return [name, type?.replace(/\\([[\]])/g, '$1')];
    })
  );
}

describe('generateMarkdown', () => {
  it('returns a non-empty markdown string', async () => {
    const md = await generateMarkdown({
      orm: config,
      title: 'Integration Test',
    });
    expect(typeof md).toBe('string');
    expect(md.length).toBeGreaterThan(0);
  });

  it('includes the provided title as H1', async () => {
    const md = await generateMarkdown({ orm: config, title: 'My Schema' });
    expect(md.startsWith('# My Schema')).toBe(true);
  });

  it('defaults title to "Database Schema" when not provided', async () => {
    const md = await generateMarkdown({ orm: config });
    expect(md.startsWith('# Database Schema')).toBe(true);
  });

  it('generates valid-looking Mermaid blocks', async () => {
    const md = await generateMarkdown({ orm: config });
    expect(md).toContain('```mermaid');
    expect(md).toContain('erDiagram');
    expect(md).toContain('```');
  });

  it('automatically derives JSDoc namespaces from entity source files without extra config', async () => {
    const md = await generateMarkdown({ orm: config, title: 'Auto JSDoc' });
    expect(md).toContain('## Blog');
    expect(md).toContain('### Author');
    expect(md).toContain('> 글 작성자');
  });

  it('renders description paragraph below the H1 title', async () => {
    const md = await generateMarkdown({
      orm: config,
      title: 'T',
      description: '주문 도메인 스키마입니다.',
    });
    expect(md).toContain('주문 도메인 스키마입니다.');
    const titleIndex = md.indexOf('# T');
    const descIndex = md.indexOf('주문 도메인 스키마입니다.');
    expect(descIndex).toBeGreaterThan(titleIndex);
  });

  it('auto-applies TsMorphMetadataProvider via programmatic API when no metadataProvider is set', async () => {
    const { TsMorphMetadataProvider } = await import('@mikro-orm/reflection');

    // This fixture intentionally omits @Property({ type: ... }); discovery only
    // succeeds when generateMarkdown injects TsMorphMetadataProvider.
    const md = await generateMarkdown({ orm: typeOmittedConfig, title: 'API Provider Test' });
    expect(md.startsWith('# API Provider Test')).toBe(true);
    expect(md).toContain('| name | string (text) |');

    // Calling generateMarkdown with an already-set metadataProvider must be a no-op.
    const configWithProvider = { ...typeOmittedConfig, metadataProvider: TsMorphMetadataProvider };
    const md2 = await generateMarkdown({ orm: configWithProvider, title: 'API Provider Test 2' });
    expect(md2.startsWith('# API Provider Test 2')).toBe(true);
    expect(md2).toContain('| name | string (text) |');
  });

  it('falls back to the default provider with a structured warning when TsMorph has no source file', async () => {
    const RuntimeJsUser = makeRuntimeJsUser();
    const structuredWarnings: StructuredMessage[] = [];

    const md = await generateMarkdown({
      orm: inMemorySqliteOptions([RuntimeJsUser]),
      title: 'Runtime JS',
      onWarn: (_message: string, warning?: StructuredMessage) => {
        if (warning !== undefined) {
          structuredWarnings.push(warning);
        }
      },
    });

    expect(md.startsWith('# Runtime JS')).toBe(true);
    expect(md).toContain('### RuntimeJsUser');
    expect(md).toContain('| name | string (text) |');
    expect(structuredWarnings).toContainEqual(
      expect.objectContaining({
        title: 'TypeScript metadata source unavailable',
        detail: expect.stringContaining('original metadata provider'),
        fix: expect.stringContaining('entitiesTs'),
      })
    );
  });

  it('does not hide arbitrary failures from the auto-injected metadata provider', async () => {
    const injectedFailure = new Error('Source file parser not found arbitrary failure');
    vi.spyOn(TsMorphMetadataProvider.prototype, 'loadEntityMetadata').mockImplementation(() => {
      throw injectedFailure;
    });

    const error = await generateMarkdown({ orm: config }).then(
      () => undefined,
      (cause: unknown) => cause
    );

    expect(error).toBeInstanceOf(MetadataLoadError);
    expect((error as MetadataLoadError).cause).toBe(injectedFailure);
  });

  it('keeps the auto-injected provider failure primary when fallback also fails', async () => {
    const RuntimeJsUser = makeRuntimeJsUser();
    const fallbackFailure = new Error('configured provider failed');
    const fallbackSpy = vi.spyOn(ReflectMetadataProvider.prototype, 'loadEntityMetadata').mockImplementation(() => {
      throw fallbackFailure;
    });
    const structuredWarnings: StructuredMessage[] = [];

    const error = await generateMarkdown({
      orm: inMemorySqliteOptions([RuntimeJsUser]),
      onWarn: (_message: string, warning?: StructuredMessage) => {
        if (warning !== undefined) {
          structuredWarnings.push(warning);
        }
      },
    }).then(
      () => undefined,
      (cause: unknown) => cause
    );

    expect(fallbackSpy).toHaveBeenCalled();
    expect(error).toBeInstanceOf(MetadataLoadError);
    expect((error as MetadataLoadError).cause).toMatchObject({ name: 'MissingTsMorphSourceError' });
    expect((error as MetadataLoadError).cause).not.toBe(fallbackFailure);
    expect(structuredWarnings).not.toContainEqual(
      expect.objectContaining({ title: 'TypeScript metadata source unavailable' })
    );
  });

  // The auto-injected TsMorph provider crashes on schema entities in .ts
  // sources with MikroORM's MetadataError (there is no class declaration to
  // analyse), so generation only proceeds through the fallback retry. Schema
  // declarations then bind their own JSDoc (#106 step 4): the Catalog
  // fixture's @hidden — the #107 regression pin — must actually hide it, and
  // the Showcase fixture's description and @namespace must land.
  it('binds schema-declaration JSDoc for glob-discovered .ts schema entities', async () => {
    const structuredWarnings: StructuredMessage[] = [];

    const md = await generateMarkdown({
      orm: inMemorySqliteOptions(['./test/fixtures/entity-schema-ts/*.ts']),
      onWarn: (_message: string, warning?: StructuredMessage) => {
        if (warning !== undefined) {
          structuredWarnings.push(warning);
        }
      },
    });

    expect(md).not.toContain('### Catalog');
    expect(md).toContain('## Storefront');
    expect(md).toContain('### Showcase');
    expect(md).toContain('> Featured storefront showcase.');
    // Property JSDoc inside the schema object literal binds and beats the
    // comment option in the Description column (#106).
    expect(md).toContain('Display label shown on the storefront tile.');
    expect(md).not.toContain('Comment fallback for the label.');
    expect(structuredWarnings).not.toContainEqual(
      expect.objectContaining({ title: 'JSDoc unavailable for schema-defined entities' })
    );
    // The fallback warning must not advise `entitiesTs` for the schema-entity
    // cause — following that advice drops every `entities` entry; pinning
    // `metadataProvider` is the working fix (#122). The new text may still
    // mention entitiesTs, but only to warn against it.
    const fallbackWarning = structuredWarnings.find(
      (warning) => warning.title === 'TypeScript metadata source unavailable'
    );
    expect(fallbackWarning?.fix).toContain('Pin `metadataProvider` explicitly');
    expect(fallbackWarning?.fix).not.toContain('Configure `entitiesTs`');
  });

  // Same pipeline, other provider failure flavor: for a compiled .js glob the
  // provider throws MissingTsMorphSourceError instead of MetadataError. The
  // fixture's comments survive (they are handwritten, not build output), so
  // both schema styles bind: the class-linked Book merges with the class
  // winning the description conflict, and name-only Publisher binds the
  // schema-side JSDoc directly. The compiled-JS warning still fires — a real
  // build would have stripped the comments.
  it('binds schema-declaration JSDoc from .js sources when comments survive', async () => {
    const structuredWarnings: StructuredMessage[] = [];

    const md = await generateMarkdown({
      orm: inMemorySqliteOptions(['./test/fixtures/entity-schema/*.js']),
      onWarn: (_message: string, warning?: StructuredMessage) => {
        if (warning !== undefined) {
          structuredWarnings.push(warning);
        }
      },
    });

    expect(md).toContain('## Catalog');
    expect(md).toContain('### Book');
    expect(md).toContain('### Publisher');
    expect(md).toContain('> Class-side description for Book.');
    expect(md).not.toContain('Schema-side description for Book');
    expect(md).toContain('> Name-only Publisher declared as EntitySchema.');
    expect(structuredWarnings).not.toContainEqual(
      expect.objectContaining({ title: 'JSDoc unavailable for schema-defined entities' })
    );
    expect(structuredWarnings).toContainEqual(expect.objectContaining({ title: 'JSDoc source unavailable' }));
  });

  // Instance-listed schemas have no meta.path at all, so no JSDoc source
  // exists to read — the warning is the only thing standing between a @hidden
  // tag and a silent leak (#107's second discovery flavor).
  it('renders instance-listed schema entities and warns about their unread JSDoc', async () => {
    const schema = new EntitySchema({
      name: 'InstanceListedSchemaUser',
      properties: {
        id: { primary: true, type: 'number' },
        name: { type: 'string' },
      },
    });
    const structuredWarnings: StructuredMessage[] = [];

    const md = await generateMarkdown({
      orm: inMemorySqliteOptions([schema]),
      onWarn: (_message: string, warning?: StructuredMessage) => {
        if (warning !== undefined) {
          structuredWarnings.push(warning);
        }
      },
    });

    expect(md).toContain('### InstanceListedSchemaUser');
    expect(md).toContain('| name | string (text) |');
    expect(structuredWarnings).toContainEqual(
      expect.objectContaining({
        title: 'JSDoc unavailable for schema-defined entities',
        detail: expect.stringContaining('InstanceListedSchemaUser'),
      })
    );
  });

  // Schema entities have no class declaration for --src to cover, so the
  // explicit-src coverage assertion must not fail generation over them — the
  // schema-JSDoc warning already reports the gap.
  it('does not fail explicit src coverage over schema-defined entities', async () => {
    const schema = new EntitySchema({
      name: 'SrcExemptSchemaUser',
      properties: {
        id: { primary: true, type: 'number' },
      },
    });
    const structuredWarnings: StructuredMessage[] = [];

    const md = await generateMarkdown({
      orm: inMemorySqliteOptions([schema]),
      src: ['./test/fixtures/entities/Author.ts'],
      onWarn: (_message: string, warning?: StructuredMessage) => {
        if (warning !== undefined) {
          structuredWarnings.push(warning);
        }
      },
    });

    expect(md).toContain('### SrcExemptSchemaUser');
    expect(structuredWarnings).toContainEqual(
      expect.objectContaining({
        title: 'JSDoc unavailable for schema-defined entities',
        detail: expect.stringContaining('SrcExemptSchemaUser'),
      })
    );
  });

  // Instance-listed schemas have no path signal at all; explicit --src is the
  // route to their declaration. It matches by unique entity name among schema
  // declarations, and the declaration's @hidden applies (#106 step 4).
  it('binds instance-listed schema declarations through explicit src by name match', async () => {
    const dir = makeTempDir('schema-src-bind-');
    const declarationPath = path.join(dir, 'SrcBoundSchemaUser.ts');
    fs.writeFileSync(
      declarationPath,
      [
        "import { EntitySchema } from '@mikro-orm/core';",
        '',
        '/**',
        ' * Declared hidden at the schema declaration.',
        ' *',
        ' * @hidden',
        ' */',
        'export const SrcBoundSchemaUserSchema = new EntitySchema({',
        "  name: 'SrcBoundSchemaUser',",
        "  properties: { id: { primary: true, type: 'number' } },",
        '});',
        '',
      ].join('\n')
    );
    const schema = new EntitySchema({
      name: 'SrcBoundSchemaUser',
      properties: {
        id: { primary: true, type: 'number' },
      },
    });
    const structuredWarnings: StructuredMessage[] = [];

    const md = await generateMarkdown({
      orm: inMemorySqliteOptions([schema]),
      src: [declarationPath],
      onWarn: (_message: string, warning?: StructuredMessage) => {
        if (warning !== undefined) {
          structuredWarnings.push(warning);
        }
      },
    });

    expect(md).not.toContain('### SrcBoundSchemaUser');
    expect(structuredWarnings).not.toContainEqual(
      expect.objectContaining({ title: 'JSDoc unavailable for schema-defined entities' })
    );
  });

  // Two schema declarations with the same entity name make a name match
  // ambiguous. Binding must refuse to guess — applying the wrong file's tags
  // is worse than not binding — so the entity stays visible and warned about.
  it('keeps warning when same-named schema declarations are ambiguous', async () => {
    const dir = makeTempDir('schema-src-ambiguous-');
    const declarationSource = (description: string): string =>
      [
        "import { EntitySchema } from '@mikro-orm/core';",
        '',
        `/** ${description} @hidden */`,
        'export const AmbiguousSchemaUserSchema = new EntitySchema({',
        "  name: 'AmbiguousSchemaUser',",
        "  properties: { id: { primary: true, type: 'number' } },",
        '});',
        '',
      ].join('\n');
    const firstPath = path.join(dir, 'First.ts');
    const secondPath = path.join(dir, 'Second.ts');
    fs.writeFileSync(firstPath, declarationSource('First candidate.'));
    fs.writeFileSync(secondPath, declarationSource('Second candidate.'));
    const schema = new EntitySchema({
      name: 'AmbiguousSchemaUser',
      properties: {
        id: { primary: true, type: 'number' },
      },
    });
    const structuredWarnings: StructuredMessage[] = [];

    const md = await generateMarkdown({
      orm: inMemorySqliteOptions([schema]),
      src: [firstPath, secondPath],
      onWarn: (_message: string, warning?: StructuredMessage) => {
        if (warning !== undefined) {
          structuredWarnings.push(warning);
        }
      },
    });

    expect(md).toContain('### AmbiguousSchemaUser');
    expect(structuredWarnings).toContainEqual(
      expect.objectContaining({
        title: 'JSDoc unavailable for schema-defined entities',
        detail: expect.stringContaining('AmbiguousSchemaUser'),
      })
    );
  });

  it.each(sqlDriverSmokeCases)(
    'generates markdown from %s metadata without a live database connection',
    async (name, driver, dbName) => {
      const connectSpy = vi.spyOn(driver.prototype, 'connect');

      const md = await generateMarkdown({
        orm: {
          ...config,
          driver,
          dbName,
        },
        title: `${name} Driver Smoke`,
      });

      expect(connectSpy).not.toHaveBeenCalled();
      expect(md.startsWith(`# ${name} Driver Smoke`)).toBe(true);
      expect(md).toContain('```mermaid');
      expect(md).toContain('erDiagram');
      expect(md).toContain('### Author');
      expect(md).toContain('### Post');
      expect(md).toContain('| name |');
      expect(md).toContain('Post }|--|| Author : "author"');
    }
  );

  // MikroORM stores a different `prop.type` for some declarations depending on
  // the driver (int8 is `BigIntType` on PostgreSQL and `int8` elsewhere) and
  // rewrites others to its own class names (json → `JsonType`). The generic
  // words hide both, so one set of entities documents the same on every driver.
  it.each(sqlDriverSmokeCases)(
    'renders the same generic column types from %s metadata in the ERD and the table',
    async (_name, driver, dbName) => {
      const md = await generateMarkdown({
        orm: { driver, dbName, entities: [makeColumnSurveySchema(), makeColumnSurveyDecoratorEntity()] },
        onWarn: () => {},
      });

      for (const entityName of ['ColumnSurveySchema', 'ColumnSurveyDecorator']) {
        expect(readErdColumnTypes(md, entityName)).toEqual(expectedSurveyedTypes);
        expect(withoutDbTypes(readTableColumnTypes(md, entityName))).toEqual(expectedSurveyedTypes);
      }
      // No MikroORM type class name (JsonType, BigIntType, IntervalType, …) reaches the output.
      expect(md).not.toMatch(/\w+Type\b/);
    }
  );

  describe('DB column types', () => {
    /** A fresh pair per call (discovery rewrites schemas in place): a parent with an enum and a child that points at it. */
    function makeForeignKeySchemas(): EntitySchema[] {
      return [
        new EntitySchema({
          name: 'DbTypeAuthor',
          properties: {
            id: { type: 'number', primary: true },
            status: { enum: true, items: ['active', 'banned'], type: 'string' },
          },
        }),
        new EntitySchema({
          name: 'DbTypeBook',
          properties: {
            id: { type: 'number', primary: true },
            author: { kind: 'm:1', entity: 'DbTypeAuthor' },
          },
        }),
      ];
    }

    /** Column → [Type cell, ERD type in 'db' mode] for the survey columns whose DB type differs per driver. */
    const expectedBySurveyDriver = {
      SQLite: {
        id: ['integer', 'integer'],
        c_string: ['string (text)', 'text'],
        c_float8: ['float (float8)', 'float8'],
        c_datetime: ['datetime', 'datetime'],
        c_json: ['json', 'json'],
        c_boolean: ['boolean (integer)', 'integer'],
        c_number_array: ['integer[] (text)', 'text'],
      },
      PostgreSQL: {
        id: ['integer (serial)', 'serial'],
        c_string: ['string (varchar(255))', 'varchar(255)'],
        c_float8: ['float (double precision)', 'double precision'],
        c_datetime: ['datetime (timestamptz)', 'timestamptz'],
        c_json: ['json (jsonb)', 'jsonb'],
        c_boolean: ['boolean', 'boolean'],
        c_number_array: ['integer[] (text[])', 'text[]'],
      },
      MySQL: {
        id: ['integer (int)', 'int'],
        c_string: ['string (varchar(255))', 'varchar(255)'],
        c_float8: ['float (float8)', 'float8'],
        c_datetime: ['datetime', 'datetime'],
        c_json: ['json', 'json'],
        c_boolean: ['boolean (tinyint(1))', 'tinyint(1)'],
        c_number_array: ['integer[] (text)', 'text'],
      },
      MariaDB: {
        id: ['integer (int)', 'int'],
        c_string: ['string (varchar(255))', 'varchar(255)'],
        c_float8: ['float (float8)', 'float8'],
        c_datetime: ['datetime', 'datetime'],
        c_json: ['json', 'json'],
        c_boolean: ['boolean (tinyint(1))', 'tinyint(1)'],
        c_number_array: ['integer[] (text)', 'text'],
      },
    } as const;

    it.each(sqlDriverSmokeCases)(
      'shows the %s column types in the table and, on request, in the ERD',
      async (name, driver, dbName) => {
        const orm = (): Options => ({ driver, dbName, entities: [makeColumnSurveySchema()] });
        const [tableMd, erdMd, genericMd] = await Promise.all([
          generateMarkdown({ orm: orm(), onWarn: () => {} }),
          generateMarkdown({ orm: orm(), erdColumnType: 'db', onWarn: () => {} }),
          generateMarkdown({ orm: orm(), erdColumnType: 'generic', onWarn: () => {} }),
        ]);
        const expected = expectedBySurveyDriver[name];
        const tableCells = readTableColumnTypes(tableMd, 'ColumnSurveySchema');
        const snapshot = await parseMermaidErSnapshot(extractMermaidDiagramSources(erdMd)[0] ?? '');
        const erdTypes = Object.fromEntries(
          (snapshot.entities[0]?.attributes ?? []).map((attribute, index) => [
            attribute,
            snapshot.entities[0]?.attributeTypes[index],
          ])
        );
        for (const [column, [cell, erdType]] of Object.entries(expected)) {
          expect(tableCells[column]).toBe(cell);
          expect(erdTypes[column]).toBe(erdType);
        }
        // 'db' only changes the ERD; the table is identical and 'generic' is the default.
        expect(readTableColumnTypes(erdMd, 'ColumnSurveySchema')).toEqual(tableCells);
        expect(genericMd).toBe(tableMd);
        expect(readErdColumnTypes(genericMd, 'ColumnSurveySchema')).toMatchObject(
          Object.fromEntries(Object.keys(expected).map((column) => [column, expectedSurveyedTypes[column]]))
        );
      }
    );

    it('takes a foreign key column type from the FK property, not the referenced entity', async () => {
      const postgres = async (erdColumnType: 'generic' | 'db'): Promise<string> =>
        generateMarkdown({
          orm: { driver: PostgreSqlDriver, dbName: 'mikro_orm_markdown_test', entities: makeForeignKeySchemas() },
          erdColumnType,
          onWarn: () => {},
        });
      const md = await postgres('db');
      // The referenced id is `serial`; the column that stores it is a plain `int`.
      expect(readTableColumnTypes(md, 'DbTypeAuthor').id).toBe('integer (serial)');
      expect(readTableColumnTypes(md, 'DbTypeBook').author_id).toBe('integer (int)');
      expect(readErdColumnTypes(md, 'DbTypeBook').author_id).toBe('int');
      expect(readErdColumnTypes(await postgres('generic'), 'DbTypeBook').author_id).toBe('integer');
    });

    it('shows only the generic word for a @Formula column, which has no physical column', async () => {
      const entities = (): EntitySchema[] => [
        new EntitySchema({
          name: 'DbTypeFormula',
          properties: {
            id: { type: 'number', primary: true },
            name: { type: 'string' },
            nameLength: { type: 'integer', formula: 'LENGTH(name)' },
          },
        }),
      ];
      const orm = (): Options => ({
        driver: PostgreSqlDriver,
        dbName: 'mikro_orm_markdown_test',
        entities: entities(),
      });
      const [tableMd, erdMd] = await Promise.all([
        generateMarkdown({ orm: orm(), onWarn: () => {} }),
        generateMarkdown({ orm: orm(), erdColumnType: 'db', onWarn: () => {} }),
      ]);

      expect(readTableColumnTypes(tableMd, 'DbTypeFormula').name_length).toBe('integer');
      expect(readTableColumnTypes(tableMd, 'DbTypeFormula').name).toBe('string (varchar(255))');
      expect(readErdColumnTypes(erdMd, 'DbTypeFormula').name_length).toBe('integer');
    });

    // MikroORM stores an array as text whatever its element type: `text[]` on PostgreSQL.
    // Only `columnType` changes the column, and the generic word does not follow it.
    it('shows the DB type MikroORM stores an array in, and the one a developer sets with columnType', async () => {
      const md = await generateMarkdown({
        orm: {
          driver: PostgreSqlDriver,
          dbName: 'mikro_orm_markdown_test',
          entities: [
            new EntitySchema({
              name: 'DbTypeArray',
              properties: {
                id: { type: 'number', primary: true },
                scores: { type: 'number[]' },
                ranks: { type: 'number[]', columnType: 'int[]' },
              },
            }),
          ],
        },
        onWarn: () => {},
      });

      expect(readTableColumnTypes(md, 'DbTypeArray').scores).toBe('integer[] (text[])');
      expect(readTableColumnTypes(md, 'DbTypeArray').ranks).toBe('integer[] (int[])');
      expect(readErdColumnTypes(md, 'DbTypeArray')).toMatchObject({ scores: 'integer[]', ranks: 'integer[]' });
    });

    it('writes a MySQL enum without quotes in the ERD and as declared in the table', async () => {
      const md = await generateMarkdown({
        orm: { driver: MySqlDriver, dbName: 'mikro_orm_markdown_test', entities: makeForeignKeySchemas() },
        erdColumnType: 'db',
        onWarn: () => {},
      });
      const [fence] = extractMermaidDiagramSources(md);

      expect(readTableColumnTypes(md, 'DbTypeAuthor').status).toBe("string (enum('active','banned'))");
      expect(readErdColumnTypes(md, 'DbTypeAuthor').status).toBe('enum(active,banned)');
      await expect(parseMermaidDiagram(fence ?? '')).resolves.toMatchObject({ diagramType: 'er' });
    });
  });

  it('rejects explicit src paths that match no source files', async () => {
    const pending = generateMarkdown({
      orm: config,
      src: ['./test/fixtures/entities/no-match-*.ts'],
    });

    await expect(pending).rejects.toThrow('No source files matched the explicit src paths');
    await expect(pending).rejects.toBeInstanceOf(StructuredError);
    await expect(pending).rejects.toMatchObject({
      structured: { title: 'No JSDoc sources matched the explicit src paths' },
    });
  });

  it('rejects explicit src paths that omit discovered entity declarations', async () => {
    const pending = generateMarkdown({
      orm: config,
      src: ['./test/fixtures/entities/Author.ts'],
    });

    await expect(pending).rejects.toThrow(
      'Explicit src paths did not include source declarations for discovered entities'
    );
    await expect(pending).rejects.toBeInstanceOf(StructuredError);
    await expect(pending).rejects.toMatchObject({
      structured: { title: 'Entities missing from the explicit src paths' },
    });
  });

  it('rejects missing concrete entity sources before building the document model', async () => {
    const formula = vi.fn(() => '1');
    class MissingFormulaEntity {}
    Object.defineProperty(MissingFormulaEntity, MetadataStorage.PATH_SYMBOL, {
      value: '/virtual/dist/MissingFormulaEntity.js',
      writable: true,
    });
    Entity()(MissingFormulaEntity);
    PrimaryKey({ type: 'integer' })(MissingFormulaEntity.prototype, 'id');
    Formula(formula, { type: 'integer' })(MissingFormulaEntity.prototype, 'computed');

    const pending = generateMarkdown({
      orm: inMemorySqliteOptions([MissingFormulaEntity]),
      src: [COLLISION_DTO_SOURCE],
    });

    await expect(pending).rejects.toMatchObject({
      structured: { title: 'Entities missing from the explicit src paths' },
    });
    expect(formula).not.toHaveBeenCalled();
  });

  it('rejects explicit src paths that omit an embeddable contributing descriptions to a text entity', async () => {
    const pending = generateMarkdown({
      orm: inMemorySqliteOptions([VisibleEmbeddedOwner, CoverageAddress]),
      src: [EMBEDDABLE_OWNERS_SOURCE],
    });

    await expect(pending).rejects.toBeInstanceOf(StructuredError);
    await expect(pending).rejects.toMatchObject({
      structured: { title: 'Entities missing from the explicit src paths' },
    });
    await expect(pending).rejects.toThrow('CoverageAddress');
  });

  it('preserves flattened property descriptions when the contributing embeddable source is included', async () => {
    const md = await generateMarkdown({
      orm: inMemorySqliteOptions([VisibleEmbeddedOwner, CoverageAddress]),
      src: [EMBEDDABLE_OWNERS_SOURCE, EMBEDDABLE_ADDRESS_SOURCE],
    });

    expect(md).toContain(
      '| address_street | string (text) | \\[CoverageAddress\\] |  | Street description from the embeddable source. |'
    );
  });

  it.each([
    ['hidden', HiddenEmbeddedOwner],
    ['ERD-only', ErdOnlyEmbeddedOwner],
  ])('does not require an embeddable used only by a %s entity', async (_kind, owner) => {
    await expect(
      generateMarkdown({
        orm: inMemorySqliteOptions([owner, CoverageAddress]),
        src: [EMBEDDABLE_OWNERS_SOURCE],
      })
    ).resolves.toEqual(expect.any(String));
  });

  it('does not require a configured embeddable that contributes no rendered column', async () => {
    await expect(
      generateMarkdown({
        orm: inMemorySqliteOptions([PlainCoverageEntity, UnusedCoverageAddress]),
        src: [EMBEDDABLE_OWNERS_SOURCE],
      })
    ).resolves.toContain('### PlainCoverageEntity');
  });

  it('does not let a same-named DTO satisfy explicit src coverage for a TypeScript entity', async () => {
    const pending = generateMarkdown({
      orm: inMemorySqliteOptions([CollisionEntity]),
      src: [COLLISION_DTO_SOURCE],
    });

    await expect(pending).rejects.toBeInstanceOf(StructuredError);
    await expect(pending).rejects.toMatchObject({
      structured: { title: 'Entities missing from the explicit src paths' },
    });
    await expect(pending).rejects.toThrow('CollisionEntity');
  });

  it('binds the exact normalized TypeScript entity source and ignores same-named DTO JSDoc', async () => {
    const entitySourceWithParentSegment = `${path.dirname(COLLISION_ENTITY_SOURCE)}${path.sep}..${path.sep}entity${path.sep}CollisionEntity.ts`;

    const md = await generateMarkdown({
      orm: inMemorySqliteOptions([CollisionEntity]),
      src: [entitySourceWithParentSegment, COLLISION_DTO_SOURCE],
    });

    expect(md).toContain('## EntityNamespace');
    expect(md).toContain('### CollisionEntity');
    expect(md).toContain('> Entity source description');
    expect(md).toContain('| name | string (text) |  |  | Entity name description |');
    expect(md).not.toContain('DtoNamespace');
    expect(md).not.toContain('DtoErdNamespace');
    expect(md).not.toContain('DtoDescribeNamespace');
    expect(md).not.toContain('DTO poison description');
    expect(md).not.toContain('DTO poison property description');
  });

  it('uses the sole class-name candidate when compiled JavaScript metadata points to an explicit TypeScript src', async () => {
    const CompiledIdentityEntity = createCompiledIdentityEntity('/virtual/dist/CompiledIdentityEntity.js');

    const md = await generateMarkdown({
      orm: inMemorySqliteOptions([CompiledIdentityEntity]),
      src: [COMPILED_IDENTITY_SOURCE],
    });

    expect(md).toContain('## CompiledSourceNamespace');
    expect(md).toContain('> Compiled source description');
    expect(md).toContain('Compiled source name description');
  });

  it('uses the sole TypeScript candidate for extensionless bundled metadata', async () => {
    const CompiledIdentityEntity = createCompiledIdentityEntity('/virtual/bundle/CompiledIdentityEntity');

    const md = await generateMarkdown({
      orm: inMemorySqliteOptions([CompiledIdentityEntity]),
      src: [COMPILED_IDENTITY_SOURCE],
    });

    expect(md).toContain('## CompiledSourceNamespace');
    expect(md).toContain('> Compiled source description');
    expect(md).toContain('Compiled source name description');
  });

  it('keeps the structured coverage error when no TypeScript declaration matches a compiled entity', async () => {
    const CompiledIdentityEntity = createCompiledIdentityEntity('/virtual/dist/missing/CompiledIdentityEntity.js');

    const pending = generateMarkdown({
      orm: inMemorySqliteOptions([CompiledIdentityEntity]),
      src: [COLLISION_DTO_SOURCE],
    });

    await expect(pending).rejects.toBeInstanceOf(StructuredError);
    await expect(pending).rejects.toMatchObject({
      structured: { title: 'Entities missing from the explicit src paths' },
    });
    await expect(pending).rejects.toThrow('CompiledIdentityEntity');
  });

  it('rejects multiple same-named TypeScript candidates for compiled JavaScript metadata', async () => {
    const CompiledIdentityEntity = createCompiledIdentityEntity('/virtual/dist/ambiguous/CompiledIdentityEntity.js');

    const pending = generateMarkdown({
      orm: inMemorySqliteOptions([CompiledIdentityEntity]),
      src: [COMPILED_IDENTITY_SOURCE, COMPILED_IDENTITY_DUPLICATE],
    });

    await expect(pending).rejects.toBeInstanceOf(StructuredError);
    await expect(pending).rejects.toMatchObject({
      structured: {
        title: 'Ambiguous JSDoc source declarations',
        detail: expect.stringContaining('CompiledIdentityEntity'),
        fix: expect.stringContaining('--src'),
      },
    });
    await expect(pending).rejects.toThrow(COMPILED_IDENTITY_SOURCE);
    await expect(pending).rejects.toThrow(COMPILED_IDENTITY_DUPLICATE);
  });
});

describe('resolveJsDocSources', () => {
  it('prefers explicit src paths over discovered source paths', () => {
    const onWarn = vi.fn();
    const result = resolveJsDocSources(['/build/User.js'], ['./src/**/*.ts'], onWarn);
    expect(result).toEqual(['./src/**/*.ts']);
    expect(onWarn).not.toHaveBeenCalled();
  });

  it('warns when entities were discovered from compiled JavaScript and no src is given', () => {
    const onWarn = vi.fn();
    const result = resolveJsDocSources(['/build/User.js', '/build/Post.cjs'], undefined, onWarn);
    expect(result).toEqual(['/build/User.js', '/build/Post.cjs']);
    expect(onWarn).toHaveBeenCalledOnce();
    expect(String(onWarn.mock.calls[0]?.[0])).toContain('--src');
  });

  it('passes a structured warning alongside the flat message to two-parameter handlers', () => {
    const calls: [string, StructuredMessage | undefined][] = [];
    resolveJsDocSources(['/build/User.js'], undefined, (message, warning) => {
      calls.push([message, warning]);
    });

    expect(calls).toHaveLength(1);
    const [message, warning] = calls[0] ?? ['', undefined];
    expect(warning).toMatchObject({ title: 'JSDoc source unavailable' });
    expect(warning?.impact).toContain('Hidden entities may be exposed in the generated document.');
    expect(warning?.fix).toContain('--src');
    // The flat message stays self-contained: it carries the detail, impact, and fix.
    expect(message).toContain(warning?.detail);
    expect(message).toContain(warning?.fix);
  });

  it('passes only the flat message to variadic handlers like console.warn', () => {
    const calls: unknown[][] = [];
    resolveJsDocSources(['/build/User.js'], undefined, (...args: unknown[]) => {
      calls.push(args);
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]).toHaveLength(1);
    expect(String(calls[0]?.[0])).toContain('--src');
  });

  it('does not warn when discovered sources are TypeScript files', () => {
    const onWarn = vi.fn();
    const result = resolveJsDocSources(['/src/User.ts'], undefined, onWarn);
    expect(result).toEqual(['/src/User.ts']);
    expect(onWarn).not.toHaveBeenCalled();
  });
});

describe('generateMarkdown — table comment fallback', () => {
  it('uses the table comment from real discovery as the description for decorator and schema entities', async () => {
    // Fresh runtime-decorated classes have no source file, so no JSDoc: the
    // table comment is the only description available.
    class CommentedAccount {}
    Entity({ comment: 'Each row represents a customer account' })(CommentedAccount);
    PrimaryKey({ type: 'integer' })(CommentedAccount.prototype, 'id');

    class UncommentedAccount {}
    Entity()(UncommentedAccount);
    PrimaryKey({ type: 'integer' })(UncommentedAccount.prototype, 'id');

    const commentedSchema = new EntitySchema({
      name: 'CommentedLedger',
      comment: 'Append-only ledger entries',
      properties: { id: { type: 'integer', primary: true } },
    });

    const md = await generateMarkdown({
      orm: {
        ...inMemorySqliteOptions([CommentedAccount, UncommentedAccount, commentedSchema]),
        metadataProvider: ReflectMetadataProvider,
      },
      onWarn: () => {},
    });

    expect(md).toContain('*Table: `commented_account`*\n\n> Each row represents a customer account');
    expect(md).toContain('*Table: `commented_ledger`*\n\n> Append-only ledger entries');
    expect(md).toMatch(/\*Table: `uncommented_account`\*\n\n\| Column/);
  });

  // Regression: a real tag-only class JSDoc (`/** @namespace Core */`) parses to
  // no description, so the table comment fills in while the tag still applies.
  it('uses the table comment when the parsed class JSDoc carries only tags, and JSDoc text still wins', async () => {
    const md = await generateMarkdown({
      orm: inMemorySqliteOptions([TagOnlyJsDocAddress, DescribedJsDocAddress, TableCommentSoftDeletableBase]),
    });

    const core = md.slice(md.indexOf('## Core'));
    expect(core).toContain('*Table: `tag_only_address`*\n\n> Each row represents a single postal address\n\n');
    expect(core).toContain('*Table: `described_address`*\n\n> JSDoc description that must win over the table comment.');
    expect(md).not.toContain('Table comment that must not render');
    expect(md).not.toContain('@namespace');
  });
});

describe('generateMarkdown — excludeColumns', () => {
  it('omits listed columns from the ERD and column tables, drops the FK edge, and keeps constraints', async () => {
    const baseline = await generateMarkdown({ orm: config });
    const md = await generateMarkdown({ orm: config, excludeColumns: ['body', 'author_id', 'address_zip_code'] });

    // Sanity: the fixture really renders these lines without the option.
    expect(baseline).toContain('    integer author_id');
    expect(baseline).toContain('Post }|--|| Author : "author"');
    expect(baseline).toContain('| address_zip_code |');

    // Scalar, FK, and flattened embedded columns are gone from both renderers.
    expect(md).not.toContain('    string body');
    expect(md).not.toContain('| body |');
    expect(md).not.toContain('    integer author_id');
    expect(md).not.toContain('| author_id |');
    expect(md).not.toContain('    string address_zip_code');
    expect(md).not.toContain('| address_zip_code |');

    // The excluded FK's edge is removed; unrelated edges and columns stay.
    expect(md).not.toContain('Post }|--|| Author : "author"');
    expect(md).toContain('Post }o--o{ Tag : "tags"');
    expect(md).toContain('| address_street |');

    // Constraints describe the real schema and are kept.
    expect(md).toContain('- Index: (author_id)');
  });
});
