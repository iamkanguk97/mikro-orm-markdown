import type { ColumnModel, DiagramModel } from '../model/types.js';
import { DISCRIMINATOR_LABEL, embeddedLabel } from './column-markers.js';
import { escapeMermaidQuotedText, toMermaidAttributeType, toMermaidIdentifier } from './escape.js';

export const MERMAID_LAYOUTS = ['dagre', 'elk', 'elk.stress'] as const;
export type MermaidLayout = (typeof MERMAID_LAYOUTS)[number];

export const MERMAID_THEMES = ['default', 'neutral', 'dark', 'forest', 'base'] as const;
export type MermaidTheme = (typeof MERMAID_THEMES)[number];

/** Optional Mermaid rendering hints injected as YAML frontmatter inside the erDiagram fence. */
export interface MermaidRenderOptions {
  layout?: MermaidLayout;
  theme?: MermaidTheme;
}

/** Which column type the ERD shows: the generic word, or the DB column type from the configured driver. */
export const ERD_COLUMN_TYPES = ['generic', 'db'] as const;
export type ErdColumnType = (typeof ERD_COLUMN_TYPES)[number];
/**
 * The inputs that map to each generic type word: the type names MikroORM stores
 * in `prop.type` after discovery (TypeScript names like `number`, its own
 * `*Type` class names like `JsonType`) plus the dialect spellings users write
 * in `@Property({ type })` for PostgreSQL, MySQL, MariaDB and SQLite.
 */
const INPUTS_BY_GENERIC_TYPE: Record<string, readonly string[]> = {
  string: [
    'string',
    'text',
    'varchar',
    'character varying',
    'character',
    'char',
    'bpchar',
    'nchar',
    'nvarchar',
    'tinytext',
    'mediumtext',
    'longtext',
    'citext',
    'inet',
    'cidr',
    'macaddr',
    'xml',
    'enum',
    'StringType',
    'TextType',
    'CharacterType',
    'EnumType',
  ],
  uuid: ['uuid', 'UuidType'],
  integer: [
    'number',
    'integer',
    'int',
    'int2',
    'int4',
    'int8',
    'smallint',
    'tinyint',
    'mediumint',
    'bigint',
    'serial',
    'serial2',
    'serial4',
    'serial8',
    'smallserial',
    'bigserial',
    'IntegerType',
    'SmallIntType',
    'TinyIntType',
    'MediumIntType',
    'BigIntType',
  ],
  float: ['float', 'float4', 'float8', 'double', 'double precision', 'real', 'FloatType', 'DoubleType'],
  decimal: ['decimal', 'numeric', 'money', 'DecimalType'],
  boolean: ['boolean', 'bool', 'BooleanType'],
  datetime: [
    'datetime',
    'timestamp',
    'timestamptz',
    'timestamp with time zone',
    'timestamp without time zone',
    'DateTimeType',
  ],
  date: ['date', 'DateType'],
  time: ['time', 'timetz', 'time with time zone', 'time without time zone', 'TimeType'],
  json: ['json', 'jsonb', 'JsonType'],
  binary: [
    'blob',
    'tinyblob',
    'mediumblob',
    'longblob',
    'bytea',
    'binary',
    'varbinary',
    'buffer',
    'BlobType',
    'Uint8ArrayType',
  ],
  // Not generic words: these only keep a MikroORM class name out of the output,
  // so the column reads like the plain name the developer declared (`interval`,
  // `array`) or the one the other drivers store (`tsvector`).
  interval: ['IntervalType'],
  tsvector: ['FullTextType'],
  array: ['ArrayType', 'EnumArrayType'],
};

/** Generic type per lowercased base type name, for the case-insensitive lookup. */
const GENERIC_TYPE_BY_BASE_NAME = new Map<string, string>(
  Object.entries(INPUTS_BY_GENERIC_TYPE).flatMap(([genericType, inputs]) =>
    inputs.map((input) => [input.toLowerCase(), genericType] as const)
  )
);

/** The JS class name MikroORM stores for a `Date` property, which holds a date and a time. */
const JS_DATE_CLASS_NAME = 'Date';

/**
 * The TypeScript `readonly` modifier, as in `readonly number[]` and
 * `{ readonly lat: number }`. The first alternative matches a quoted string, so
 * the word inside a string literal type (`"readonly" | "editable"`) is skipped.
 * A backslash keeps the next character inside the string, as in
 * `"say \"readonly mode\""`.
 */
const READONLY_MODIFIER = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|\breadonly\s+/g;

/** A MySQL or MariaDB enum or set column type, which lists its values: `enum('a','b')`. */
const VALUE_LIST_DB_TYPE = /^(?:enum|set)\s*\(/i;

/**
 * The bracket pairs that end an array type, as in `number[]` and `number[][]`.
 * PostgreSQL also accepts a size inside a pair, as in `int[3]`.
 */
const TRAILING_ARRAY_BRACKETS = /(?:\[\d*\])+$/;

/**
 * Maps DB-specific or ORM-internal type strings to RDBMS-agnostic generic types
 * so the generated docs are portable across PostgreSQL, MySQL, SQLite, etc.
 *
 * Matching is case-insensitive, strips a "(…)" parameter list (varchar(255),
 * numeric(10,2), timestamp(6) with time zone) and a MySQL "unsigned"/"signed"
 * modifier, then looks up the base name exactly — a prefix match would confuse
 * e.g. PostgreSQL's `interval` with `int`. The one case-sensitive input is the
 * JS class name `Date` (datetime), which differs from the SQL type `date` only
 * by its capital letter. Unrecognized types pass through unchanged.
 *
 * The TypeScript `readonly` modifier is removed first, so `readonly X` reads
 * exactly as `X` does.
 *
 * An array keeps one `[]` per dimension and only its element type is mapped:
 * `number[]` reads `integer[]` and `numeric(10,2)[][]` reads `decimal[][]`.
 * A PostgreSQL array size says nothing about the element and is left out
 * (`int[3]` reads `integer[]`). Only trailing brackets count as an array, so
 * the SQL `ARRAY` keyword (`integer ARRAY`) passes through unchanged, and so
 * does an array whose element type is not recognized.
 */
export function normalizeType(type: string): string {
  const declared = withoutReadonly(type);
  const arrayType = declared.trim();
  const brackets = TRAILING_ARRAY_BRACKETS.exec(arrayType)?.[0];
  if (brackets === undefined) {
    return toGenericType(declared) ?? declared;
  }

  const elementType = toGenericType(arrayType.slice(0, -brackets.length));
  if (elementType === undefined) {
    return declared;
  }

  const dimensions = brackets.split('[').length - 1;
  return `${elementType}${'[]'.repeat(dimensions)}`;
}

/**
 * Removes every TypeScript `readonly` modifier from a type. The word says
 * nothing about the column, so it never reaches the document.
 */
function withoutReadonly(type: string): string {
  return type.replace(READONLY_MODIFIER, (_match, quoted?: string) => quoted ?? '');
}

/**
 * Removes the `readonly` modifier from a DB column type: MikroORM copies a type
 * it does not know into the DB column type, modifier included. A MySQL or
 * MariaDB value list is returned as it is. It never holds a TypeScript type,
 * and MikroORM writes an apostrophe inside a value unescaped
 * (`enum('it's on','off')`), so the quotes cannot tell where a value ends.
 */
function dbTypeWithoutReadonly(dbType: string): string {
  return VALUE_LIST_DB_TYPE.test(dbType) ? dbType : withoutReadonly(dbType);
}

/** The generic type of a type that is not an array, or undefined when it has none. */
function toGenericType(type: string): string | undefined {
  if (type.trim() === JS_DATE_CLASS_NAME) {
    return 'datetime';
  }

  const t = type.toLowerCase().replace(/\s+/g, ' ').trim();

  // MySQL declares booleans as tinyint(1); match before the generic tinyint -> integer rule.
  if (/^tinyint\s*\(\s*1\s*\)$/.test(t)) {
    return 'boolean';
  }

  const baseName = t
    .replace(/\(.*\)/, '')
    .replace(/\b(un)?signed\b/, '')
    .replace(/\s+/g, ' ')
    .trim();

  return GENERIC_TYPE_BY_BASE_NAME.get(baseName);
}

/**
 * The column's type as the Markdown table shows it: the generic word, followed
 * by the DB column type in parentheses (`string (varchar(255))`). The
 * parentheses are left out when the DB type is the generic word itself
 * (case-insensitive), as with MySQL `datetime`, or when the column has none.
 */
export function describeColumnType(col: ColumnModel): string {
  const generic = normalizeType(col.type);
  const dbType = col.dbType === undefined ? undefined : dbTypeWithoutReadonly(col.dbType);
  if (dbType === undefined || dbType.toLowerCase() === generic.toLowerCase()) {
    return generic;
  }
  return `${generic} (${dbType})`;
}
/**
 * Writes a DB column type for the ERD's type slot. MySQL and MariaDB declare
 * an enum or set as `enum('a','b')`; the quotes are dropped so it reads
 * `enum(a,b)` and its values are kept as they are. In any other type, a
 * TypeScript `readonly` modifier that MikroORM copied into it is removed.
 */
export function toErdDbType(dbType: string): string {
  return VALUE_LIST_DB_TYPE.test(dbType) ? dbType.replace(/'/g, '') : withoutReadonly(dbType);
}
/**
 * Renders a DiagramModel as a Mermaid erDiagram block string.
 * The returned string is ready to embed in a markdown code fence.
 * When `mermaid` options are provided, a YAML frontmatter block is prepended.
 */
export function renderErDiagram(
  model: DiagramModel,
  mermaid?: MermaidRenderOptions,
  erdColumnType: ErdColumnType = 'generic'
): string {
  const lines: string[] = [];
  const entityIdentifiers = createMermaidIdentifierRegistry([
    ...model.entities.map((entity) => entity.className),
    ...model.relations.flatMap((relation) => [relation.fromEntity, relation.toEntity]),
  ]);

  if (mermaid?.layout !== undefined || mermaid?.theme !== undefined) {
    lines.push('---', 'config:');
    if (mermaid.layout !== undefined) {
      lines.push(`  layout: ${mermaid.layout}`);
    }
    if (mermaid.theme !== undefined) {
      lines.push(`  theme: ${mermaid.theme}`);
    }
    lines.push('---');
  }

  lines.push('erDiagram');

  for (const entity of model.entities) {
    const entityIdentifier = entityIdentifiers(entity.className);
    const entityAlias = entityIdentifier === entity.className ? '' : `["${escapeMermaidQuotedText(entity.className)}"]`;
    const attributeIdentifiers = createMermaidIdentifierRegistry(entity.columns.map((column) => column.fieldName));

    lines.push(`  ${entityIdentifier}${entityAlias} {`);
    for (const col of entity.columns) {
      lines.push(`    ${renderColumnLine(col, attributeIdentifiers(col.fieldName), erdColumnType)}`);
    }
    lines.push('  }');
  }

  for (const rel of model.relations) {
    lines.push(
      `  ${entityIdentifiers(rel.fromEntity)} ${rel.fromCardinality}--${rel.toCardinality} ${entityIdentifiers(rel.toEntity)} : "${escapeMermaidQuotedText(rel.label)}"`
    );
  }

  return lines.join('\n');
}

/**
 * Returns a collision-free identifier lookup for the given names. Lookups of
 * names outside the registered set fall back to plain sanitization.
 */
function createMermaidIdentifierRegistry(values: Iterable<string>): (value: string) => string {
  const originals = [...new Set(values)];
  const identifiers = new Map<string, string>();
  const allocated = new Set<string>();

  // Preserve every already-safe ASCII identifier even when an earlier unsafe
  // name sanitizes to the same value. This keeps established output stable.
  for (const original of originals) {
    if (toMermaidIdentifier(original) === original) {
      identifiers.set(original, original);
      allocated.add(original);
    }
  }

  for (const original of originals) {
    if (identifiers.has(original)) {
      continue;
    }

    const baseIdentifier = toMermaidIdentifier(original);
    let identifier = baseIdentifier;
    let suffix = 2;

    while (allocated.has(identifier)) {
      identifier = `${baseIdentifier}_${suffix}`;
      suffix += 1;
    }

    allocated.add(identifier);
    identifiers.set(original, identifier);
  }

  return (value: string): string => identifiers.get(value) ?? toMermaidIdentifier(value);
}

function renderColumnLine(col: ColumnModel, fieldIdentifier: string, erdColumnType: ErdColumnType): string {
  // Priority: PK > UK (FK qualifier omitted — relationship lines already convey FK relationships)
  let qualifier = '';
  if (col.isPrimary) {
    qualifier = ' PK';
  } else if (col.isUnique) {
    qualifier = ' UK';
  }

  // Comment priority (MikroORM-specific markers only — keeps the diagram uncluttered).
  // Renamed columns: FK columns surface their TS name in the markdown table's Key
  // cell ("FK (propName)"); plain renamed scalars show only the DB column name.
  //   1. @Formula SQL expression  — "formula: LENGTH(name)"
  //   2. STI discriminator column — "discriminator"
  //   3. Embedded source type     — "[Address]"
  let comment: string | undefined;
  if (col.formula !== undefined) {
    comment = col.formula ? `formula: ${col.formula}` : 'formula';
  } else if (col.isDiscriminator) {
    comment = DISCRIMINATOR_LABEL;
  } else if (col.embeddedIn !== undefined) {
    comment = embeddedLabel(col.embeddedIn);
  } else if (col.isSelfReference) {
    comment = 'self-ref';
  }

  const commentStr = comment !== undefined ? ` "${escapeMermaidQuotedText(comment)}"` : '';
  // A column without a DB type keeps the generic word in 'db' mode.
  const type = erdColumnType === 'db' && col.dbType !== undefined ? toErdDbType(col.dbType) : normalizeType(col.type);
  return `${toMermaidAttributeType(type)} ${fieldIdentifier}${qualifier}${commentStr}`;
}
