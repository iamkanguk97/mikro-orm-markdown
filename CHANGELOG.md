# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.5.0](https://github.com/iamkanguk97/mikro-orm-markdown/compare/v2.4.0...v2.5.0) (2026-12-23)


### Added

* map array element types to the generic type words ([#226](https://github.com/iamkanguk97/mikro-orm-markdown/issues/226)) ([3a436af](https://github.com/iamkanguk97/mikro-orm-markdown/commit/3a436afb3a25f1d120db3ae2b0391fdde7c2a182))

## [2.4.0](https://github.com/iamkanguk97/mikro-orm-markdown/compare/v2.3.0...v2.4.0) (2026-12-17)


### Added

* show DB column types in the column table and, on request, the ERD ([#211](https://github.com/iamkanguk97/mikro-orm-markdown/issues/211)) ([acceb5f](https://github.com/iamkanguk97/mikro-orm-markdown/commit/acceb5fc71dfd8bdf6327c711e0f705caae89460)), refs [#166](https://github.com/iamkanguk97/mikro-orm-markdown/issues/166)

### Known limitations

* On MySQL and MariaDB the DB column type is shown without `unsigned`: a column created as `int unsigned` appears as `int`. Leave a comment on [#217](https://github.com/iamkanguk97/mikro-orm-markdown/issues/217) if you need it.

## [2.3.0](https://github.com/iamkanguk97/mikro-orm-markdown/compare/v2.2.1...v2.3.0) (2026-12-09)


### Added

* show column types as declared in the Mermaid ERD ([#193](https://github.com/iamkanguk97/mikro-orm-markdown/issues/193)) ([5a2d1b9](https://github.com/iamkanguk97/mikro-orm-markdown/commit/5a2d1b9974ec8232fb265e6018cf82fbcc96a82e))

  A type that contains a comma or a dot, or that the ERD wraps in backticks (for example `geometry(Point,4326)` or `Map<string, number>`), needs Mermaid 11.16 or later. A tool with an older Mermaid shows a syntax error instead of the diagram — see [Troubleshooting](https://iamkanguk97.github.io/mikro-orm-markdown/troubleshooting/#the-erd-shows-a-syntax-error-instead-of-the-diagram).

## [2.2.1](https://github.com/iamkanguk97/mikro-orm-markdown/compare/v2.2.0...v2.2.1) (2026-11-17)


### Fixed

* draw STI columns, relations and constraints on the owning class only ([#186](https://github.com/iamkanguk97/mikro-orm-markdown/issues/186)) ([dfabe92](https://github.com/iamkanguk97/mikro-orm-markdown/commit/dfabe926c51fd2d4f9e982c7d9d416a7c3c27d23)), closes [#144](https://github.com/iamkanguk97/mikro-orm-markdown/issues/144)

## [2.2.0] - 2026-11-16

Column types now use one fixed vocabulary. Every recognized type renders as one of 11 generic words — `string`, `uuid`, `integer`, `float`, `decimal`, `boolean`, `datetime`, `date`, `time`, `json`, `binary` — in both the ERD and the column table, so the same entities read the same on PostgreSQL, MySQL, MariaDB, and SQLite ([#165](https://github.com/iamkanguk97/mikro-orm-markdown/issues/165)). **Regenerating an existing document shows a diff** for the columns listed under "Changed".

### Added

- CLI: when a config that is not a `.ts` file fails because it imports TypeScript entity files, the error now explains why and how to fix it — use a `.ts` config, or import the compiled `.js` entities and pass `--src` with the original TypeScript files. Node's own message is kept and the explanation follows it ([#178](https://github.com/iamkanguk97/mikro-orm-markdown/issues/178))
- Documentation site: a "Column types" guide in English and Korean that lists the generic words, how a declared type is matched to one, and the custom type naming limitation below

### Changed

- `uuid` columns render as `uuid` (was `string`)
- `decimal`, `numeric`, and `money` columns render as `decimal` (was `float`; `money` was passed through)
- `number` columns render as `integer` (was `number`), so an integer column no longer appears as `number` in one place and `integer` in another
- MikroORM's internal type class names no longer reach the output: `JsonType` → `json`, `DecimalType` → `decimal`, `DateType` → `date`, `BigIntType` → `integer`, `BlobType` → `binary`, `IntervalType` → `interval`, PostgreSQL's `FullTextType` → `tsvector`, `ArrayType` and `EnumArrayType` → `array`, and likewise for the rest of the built-in type classes (`StringType`, `IntegerType`, `BooleanType`, …)
- A `Date` property renders as `datetime` (was `Date`); a column declared as the SQL type `date` renders as `date`
- More dialect spellings are recognized instead of being passed through: `citext`, `inet`, `cidr`, `macaddr`, `xml`, `bpchar`, `nchar`, `nvarchar`, and `enum` → `string`; `int2`, `int4`, `int8`, `serial2`, `serial4`, `serial8`, `smallserial` → `integer`; `float4`, `float8` → `float`; `time`, `timetz`, `time with(out) time zone` → `time`; `timestamp with(out) time zone` → `datetime`; `blob`, `bytea`, `binary`, `varbinary`, `buffer`, and the `*blob` sizes → `binary`
- Unchanged: types with no clear generic word still pass through as written — `interval`, `geometry`, `tsvector`, `array`, arrays such as `string[]`, and custom types
- The package is now built with TypeScript 6 and tsup 9. The emitted JavaScript is byte-identical and `engines.node` stays `>=22.17.0`; only developing the package itself needs a newer Node (`^22.22.1 || ^24.11.0 || >=26.0.0`, see CONTRIBUTING) ([#168](https://github.com/iamkanguk97/mikro-orm-markdown/pull/168))

### Fixed

- Contents links no longer open the wrong section when a namespace name collides with a suffixed heading anchor, such as a namespace named `Foo-1` after a repeated `Foo` heading. Suffixes now skip anchors already in use, the way GitHub numbers them ([#155](https://github.com/iamkanguk97/mikro-orm-markdown/issues/155))
- The `excludeColumns` warning "Composite foreign key partially excluded" is reported once per key instead of once per single-table-inheritance subclass ([#157](https://github.com/iamkanguk97/mikro-orm-markdown/issues/157))

### Known limitations

- The generic word comes from the entity type (`type`), not the DB column type (`columnType`). A `number` property forced to a float column with `columnType: 'real'` therefore renders as `integer`, and an `EntitySchema` property that sets only `columnType` (which MikroORM's own types reject — `type` is required there) can render as `unknown`. Declare `type` to get the right word
- Types are matched by name only, ignoring case, so a custom type class named like a recognized type renders as that type's word instead of passing through: `Money` → `decimal`, `Time` → `time`, `Xml` → `string`. Give the class a name that is not a type name (for example `MoneyType`) to keep it in the output

## [2.1.0] - 2026-11-05

Columns can now be left out of the generated document. The new `excludeColumns` option (`--exclude-columns` on the CLI) takes DB column names — typically audit columns such as `created_at` / `updated_at` inherited from a shared base entity — and drops them from every ERD box and column table ([#134](https://github.com/iamkanguk97/mikro-orm-markdown/issues/134)). Contributed by [@smailliwniloc](https://github.com/smailliwniloc). The project also has a documentation site now: https://iamkanguk97.github.io/mikro-orm-markdown/

### Added

- `excludeColumns` option (`--exclude-columns <names...>`) that omits the listed DB column names from every entity. Names match the DB column name exactly, so flattened embedded columns such as `address_street` can be listed too. Excluding a foreign key column also removes its relation edge; a composite foreign key is excluded only when all of its columns are listed, otherwise it is left untouched and a warning is emitted. Index, unique, and check constraints are always kept
- English and Korean documentation site, replacing the scenario showcase ([#153](https://github.com/iamkanguk97/mikro-orm-markdown/pull/153))

### Changed

- `package.json` `homepage` points to the documentation site
- README and documentation examples corrected: the quick-start script quotes `--title` with double quotes (Windows `cmd.exe` ignores single quotes), declares `Author` before `Post` (required when compiled with `emitDecoratorMetadata`), and the JSDoc example gives its property an explicit `type` ([#156](https://github.com/iamkanguk97/mikro-orm-markdown/pull/156))

## [2.0.0] - 2026-11-04

Raises the minimum supported Node.js version from 18.19.0 to **22.17.0**. Node 18 (end of life April 2025) and Node 20 (end of life April 2026) are no longer maintained upstream, and `commander` 15 — a runtime dependency since July 2026 — already required Node >= 22.12, so the old floor had not held for some time. 22.17.0 is also MikroORM 7's floor, so one number now covers both supported MikroORM majors ([#131](https://github.com/iamkanguk97/mikro-orm-markdown/pull/131)). Nothing changes in the generated output or the API; projects already on Node 22.17 or newer can upgrade without any code changes.

### Changed

- **BREAKING:** `engines.node` is now `>=22.17.0` (was `>=18.19.0`). Node 18 and 20 are no longer supported
- The package smoke test always verifies both MikroORM v6 and v7 consumers (the "skip v7 below Node 22.17" branch is gone), and CI runs the consumer jobs on the exact floor (22.17.0) and the current LTS (24.x)
- `@types/node` follows the new floor major (`^22`)
- README (en/ko), CONTRIBUTING, AGENTS.md and the bug-report template state the new requirement

## [1.4.0] - 2026-11-04

Entity descriptions now fall back to the table comment. When an entity class has no JSDoc description, the `comment` option from `@Entity({ comment })` (or `comment` on an `EntitySchema`) is rendered as the entity description in the Markdown section, mirroring the column-level fallback from `@Property({ comment })` that already existed ([#135](https://github.com/iamkanguk97/mikro-orm-markdown/issues/135)). Contributed by [@smailliwniloc](https://github.com/smailliwniloc).

### Added

- Entity description falls back to the table comment (`@Entity({ comment })` / `EntitySchema` `comment`) when the class has no JSDoc description. JSDoc still wins when present, and tag-only JSDoc (for example a lone `@namespace`) falls through to the comment while the tag still applies. The Mermaid ERD does not render entity descriptions, so it is unchanged

## [1.3.0] - 2026-08-26

Closes the 1.2.0 caveat: JSDoc written on schema declarations is now read. Schema-defined entities — `EntitySchema`, and MikroORM 7's `defineEntity()` which builds on it — get their descriptions and tags (`@namespace`, `@erd`, `@describe`, `@hidden`) from the exported schema declaration, and name-only schemas additionally read property JSDoc from inside their `properties` object literal ([#106](https://github.com/iamkanguk97/mikro-orm-markdown/issues/106)). Decorator-based projects are unaffected.

### Added

- JSDoc binds from exported schema declarations (`new EntitySchema({...})` / `defineEntity({...})`). For a class-linked schema (`class:`), entity-level JSDoc merges field by field with the class winning conflicts, `@hidden` applies when either location has it, and property JSDoc comes from the class; for a name-only schema, the declaration is the sole documentation site
- Name-only schemas read property JSDoc from inside the `properties` object literal — MikroORM 7's `properties: (p) => ({...})` builder callback included. In the rendered column table it beats the `comment` property option, which stays the fallback
- A GitHub Pages showcase website renders every scenario end-to-end: https://iamkanguk97.github.io/mikro-orm-markdown/

### Changed

- The "JSDoc unavailable for schema-defined entities" warning now fires only for schema entities whose declaration could not be read — not found in the scanned sources, ambiguous, or found only in comment-stripped compiled JavaScript — instead of unconditionally

### Fixed

- The "TypeScript metadata source unavailable" warning no longer suggests `entitiesTs` when schema-defined entities triggered the fallback — following that advice makes MikroORM discover only the `entitiesTs` entries and silently drop everything in `entities`. It now recommends pinning `metadataProvider` explicitly ([#122](https://github.com/iamkanguk97/mikro-orm-markdown/issues/122))

## [1.2.0] - 2026-08-14

Schema-defined entities — `EntitySchema`, and MikroORM 7's `defineEntity()` which builds on it — are now rendered instead of rejected. One thing to know: JSDoc written on schema declarations (descriptions, `@namespace`, `@hidden`, …) is not read yet, so generation emits a warning naming those entities; JSDoc binding for them is tracked in [#106](https://github.com/iamkanguk97/mikro-orm-markdown/issues/106). Decorator-based projects are unaffected — their output is byte-for-byte unchanged.

### Added

- Schema-defined entities render their metadata-driven output (ERD and column tables) exactly like decorator entities, whether listed as instances in the config or discovered through `.ts`/`.js` globs
- A structured warning ("JSDoc unavailable for schema-defined entities") names every schema-defined entity in the project. It is emitted unconditionally — even when a class-linked schema's class contributed its own JSDoc — so a `@hidden` tag on a schema declaration can never be dropped silently ([#107](https://github.com/iamkanguk97/mikro-orm-markdown/issues/107))

### Changed

- The explicit `--src` coverage check no longer fails over schema-defined entities: they have no class declaration for `--src` to cover, and the warning above already reports the gap

## [1.1.0] - 2026-08-04

Adds MikroORM 7 support alongside MikroORM 6. Two things to know when moving a project to v7: MikroORM 7 moved the decorators out of `@mikro-orm/core` into `@mikro-orm/decorators/legacy` and `@mikro-orm/decorators/es`, so entities must import them from there; and MikroORM 7 requires Node.js >= 22.17, so on Node 18 and 20 only MikroORM 6 is installable. This package's own minimum stays at Node 18.19.0.

### Added

- MikroORM 7 support — the `@mikro-orm/core` and `@mikro-orm/reflection` peer ranges widen from `>=6.0.0 <7` to `>=6.0.0 <8`. Both majors are verified end-to-end against the packed tarball in CI, through the installed ESM API, CJS API, and CLI binary
- Generation adapts to the three metadata shapes MikroORM 7 changed: `MetadataStorage.getAll()` returns a `Map` rather than a plain object, `EntityMetadata.extends` holds the ancestor class rather than its class name, and `EntityMetadata.path` is a `file://` URL rather than a filesystem path. On MikroORM 6 the output is byte-for-byte unchanged

### Changed

- The unsupported-definition error now names `defineEntity()` explicitly. MikroORM 7 recommends `defineEntity()`, which returns an `EntitySchema` and is therefore rejected like any other `EntitySchema` entity — but such a project never mentions `EntitySchema` itself, so the previous message named a concept absent from the user's code. `EntitySchema` and `defineEntity()` remain unsupported; only decorator-based `@Entity()` classes are

## [1.0.0] - 2026-07-30

First major release. Identical in behavior to 0.2.0 — this release promotes the current, extensively hardened feature set to a stable 1.0 API.

### Changed

- The public API — `generateMarkdown()`, `resolveJsDocSources()`, the `mikro-orm-markdown` CLI and its options, and the supported JSDoc tags (`@namespace`, `@erd`, `@describe`, `@hidden`, `@atLeastOne`) — is now stable and covered by semantic versioning: breaking changes will only ship in future major versions

## [0.2.0] - 2026-07-29

### Added

- The CLI renders long guidance warnings and structured errors as readable multi-line sections with detail, impact, and fix lines

### Fixed

- CLI output is written atomically through a same-directory temporary file and rename, so a failed write can no longer truncate or delete an existing document
- Descriptions beginning with list markers or thematic-break lines, or containing `~`, now render as literal text instead of becoming Markdown lists, horizontal rules, or strikethrough
- Composite foreign-key column types stay aligned across multiple FK-as-PK hops, and recursive FK cycles resolve without the previous arbitrary recursion-depth fallback
- Mermaid quoted text encodes `"` and `#` safely, and Unicode or sanitized entity/column identifiers no longer collide in generated diagrams
- JSDoc metadata and explicit `src` coverage bind to source declarations (normalized path plus class identity), so an unrelated class sharing an entity's name can no longer satisfy coverage or leak its tags; embeddable sources are validated in explicit coverage
- Index and unique fidelity: property-level named indexes and uniques are preserved, expression and partial indexes render their metadata instead of empty column lists, and composite one-to-one uniqueness models as a single ordered constraint
- Constraints referencing FK columns of `@hidden` entities are removed from the rendered output
- STI child entities inherit parent property documentation, with child JSDoc overriding the parent's
- `@Formula` callbacks receive physical table and column metadata instead of empty names and TypeScript property keys
- Owning one-to-one relations render inverse participation as zero-or-one, matching the physical schema guarantee
- Entities tagged with an explicit `@namespace default` (or `@erd`/`@describe default`) are no longer dropped from generated documentation
- Metadata discovery errors survive cache-cleanup failures, including non-extensible errors, and cleanup-only failures surface as an `AggregateError`
- A missing `@mikro-orm/reflection` peer is distinguished from a broken transitive import, and the metadata-provider fallback no longer depends on English error text
- Structured warning payloads are gated behind warn-handler arity, so variadic loggers such as `console.warn` keep single-line output

### Changed

- `@mikro-orm/core` and `@mikro-orm/reflection` peer ranges are capped to `>=6.0.0 <7`; MikroORM 7 requires Node >= 22.17 and is tracked as a separate migration target
- The package smoke test now installs the packed tarball with explicit MikroORM v6 peers and generates a real document through the installed ESM API, CJS API, and CLI binary, and CI validates the artifact on Node 18/20/22 consumer jobs without repository dev dependencies
- Internal source and test refactor with no behavior change: shared error-chain/renderable/column-marker/default modules, decomposed diagram/document/CLI builders, and consolidated test helpers

## [0.1.2] - 2026-07-06

### Fixed

- Hidden STI parent entity names no longer leak into child entity captions when the parent is excluded with `@hidden`
- JSDoc extraction now includes getter accessors and constructor parameter properties, including rich inline JSDoc text such as `{@link ...}`
- Markdown escaping now treats underscore emphasis and link-like labels consistently while preserving identifier-style names such as `author_id`
- CLI TypeScript config loading now unregisters the temporary `tsx` loader when it is no longer needed

### Changed

- Mermaid layout and theme CLI options now use Commander's built-in choice validation
- Diagram model construction was moved into the model layer so Mermaid rendering remains focused on output formatting

## [0.1.1] - 2026-07-03

### Fixed

- Scalar properties with `persist: false` (MikroORM shadow properties) are no longer rendered as if they were real database columns in the ERD or the Markdown column table; `@Formula` columns (also `persist: false` internally) are unaffected and continue to render
- A self-referencing owning 1:1 relation (e.g. `Node.twin: Node`) no longer renders a redundant self-loop relation edge in addition to the existing `"self-ref"` column comment — now matches the existing self-referencing m:1 behavior

## [0.1.0] - 2026-06-30

First stable release. All alpha features are considered production-ready.

### Added

- `AGENTS.md` with project overview, source layout, development commands, and conventions for AI agent context
- Planned Features section in README (en/ko) documenting `--check` mode, `--watch` mode, and `EntitySchema` support as upcoming work

## [0.1.0-alpha.5] - 2026-06-29

### Added

- `--mermaid-layout <layout>` and `--mermaid-theme <theme>` CLI options to inject Mermaid YAML frontmatter into each `erDiagram` fence
- `mermaid` option in the programmatic API (`generateMarkdown({ mermaid: { layout, theme } })`) with the same effect
- `MermaidLayout`, `MermaidTheme`, and `MermaidRenderOptions` types exported from the public API
- When neither option is set, output is identical to previous versions — no frontmatter is emitted

## [0.1.0-alpha.4] - 2026-06-29

### Fixed

- `resolveScalarType` now preserves composite primary-key column alignment through FK-as-PK chains
- `resolveScalarType` now falls back to `integer` after depth 5 instead of leaking an entity class name
- Cross-namespace ERD filtering now treats `@describe` as a home namespace when checking `@erd` guests
- Cross-namespace ERD guest entities with no visible primary-key columns are excluded instead of rendering empty boxes

### Changed

- Markdown tables and Mermaid ERDs now render database-specific scalar types as generic, database-agnostic types

## [0.1.0-alpha.3] - 2026-06-29

### Added

- `--tsconfig <path>` CLI option to override the tsconfig used when loading a `.ts` config
- `--src <paths...>` CLI option and `src` programmatic option to read JSDoc from the original `.ts` sources when entities run from compiled JavaScript
- Actual DB table name shown under each entity heading (`*Table: \`name\`*`)
- `@Enum` allowed values listed in the column description (`One of: ...`)
- STI child discriminator value shown in the Extends note
- End-to-end smoke test running the built CLI from the repo root (plus a CI step)
- Type-omitted properties (e.g. `@Property() name: string`) are now documented: when the config picks no metadata provider and `@mikro-orm/reflection` is installed, both the CLI and the programmatic API auto-use `TsMorphMetadataProvider` to read types from your TypeScript sources
- `.ts` configs default to `preferTs: true`, so MikroORM discovers your `entitiesTs` sources without extra config
- `npm pack` smoke test (`test:pack`) that installs the built tarball into a temporary project
- Metadata discovery smoke tests for SQLite, PostgreSQL, MySQL, and MariaDB drivers

### Fixed

- Auto-applying `TsMorphMetadataProvider` no longer breaks explicit-type runtime/JavaScript entity configs when TypeScript source files are unavailable; generation falls back to MikroORM's default provider if the auto provider cannot find source files and the original config can still discover metadata
- `.ts` config loading no longer depends on the current working directory — the tsconfig beside the config file is resolved and passed to `tsx`
- Discovery failures now surface the underlying cause (missing driver, bad entities glob, …) instead of only a generic message
- Parameterized SQL types (e.g. `varchar(255)`) are preserved in the markdown table instead of being sanitized
- Non-abstract STI roots are classified correctly, no longer leaking subclass columns
- `object: true` / `array: true` embeddeds render as a single JSON column
- Non-string `@Formula` return values no longer crash rendering
- `loadJsDoc` never throws on an unreadable source file
- A warning is emitted when `@atLeastOne` cannot be matched to a relation edge
- FK columns referencing a `@hidden` entity are dropped instead of dangling
- Guarded against missing `prop.type` / `prop.fieldNames` during rendering
- Discovery failures from missing decorator metadata now explain that the CLI's `tsx` loader cannot honor `emitDecoratorMetadata`, pointing at `@mikro-orm/reflection` or explicit `type:`/`entity:` attributes
- Config default exports are validated to be a plain object (primitives and arrays are rejected with a clear message)
- Abstract STI parent entities are no longer flagged as errors when `--src` does not cover their source file; a warning is now emitted instead, explaining that `@hidden`/`@namespace` tags will not apply
- `@mikro-orm/reflection` load failures (e.g. version mismatch) now emit a warning via the `onWarn` callback instead of writing directly to `process.stderr`
- Metadata cache (`temp/`) is now always disabled during doc generation regardless of which `metadataProvider` is in use, so `temp/` is never created

### Changed

- Driver-support wording clarified around metadata-based generation and automated SQL driver smoke coverage
- `@Formula` computed columns now render as nullable
- Index and unique constraint properties in the generated document now show actual DB column names (mapped through NamingStrategy) instead of TypeScript property names
- Metadata cache is always disabled for doc generation runs; a user-supplied `metadataCache: { enabled: true }` in the MikroORM config is intentionally overridden to prevent `temp/` from being created

## [0.1.0-alpha.2] - 2026-06-15

### Fixed

- Metadata discovery no longer opens a database connection
- CLI `--src` option help text was cleaned up

### Changed

- Added tag-based npm release automation and repository contribution templates
- Migrated linting and formatting setup to Biome

## [0.1.0-alpha.1] - 2026-06-11

### Added

- CLI (`mikro-orm-markdown`) with `--config`, `--out`, `--title`, `--src` options
- Programmatic API: `generateMarkdown(options)`
- Mermaid `erDiagram` generation from MikroORM entity metadata
- MikroORM-specific concept visualization:
  - `@Embedded` value object columns (flat columns with type annotation)
  - Single Table Inheritance (STI) with discriminator column and hierarchy arrows
  - `@Formula` computed columns (SQL expression shown in Key column)
  - Actual DB column names derived from NamingStrategy
  - Index and constraint documentation
- JSDoc tag-based namespace grouping (`@namespace`, `@erd`, `@describe`, `@hidden`)
- Per-entity column tables with type, key, and description
- ESM + CJS dual package output
