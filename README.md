# mikro-orm-markdown

<p align="center">
  <img src="https://raw.githubusercontent.com/iamkanguk97/mikro-orm-markdown/main/assets/logo.png" alt="mikro-orm-markdown MikroORM ERD generator logo" width="400" />
</p>

**mikro-orm-markdown** is a MikroORM ERD generator that creates **Mermaid ER diagrams** and **Markdown database schema documentation** from your [MikroORM](https://mikro-orm.io) entities.

Use the CLI or TypeScript API to document entity columns, relations, indexes, constraints, and JSDoc descriptions without connecting to a live database.

[![npm version](https://img.shields.io/npm/v/mikro-orm-markdown)](https://www.npmjs.com/package/mikro-orm-markdown)
[![npm downloads](https://img.shields.io/npm/dm/mikro-orm-markdown)](https://www.npmjs.com/package/mikro-orm-markdown)
[![CI](https://github.com/iamkanguk97/mikro-orm-markdown/actions/workflows/ci.yml/badge.svg)](https://github.com/iamkanguk97/mikro-orm-markdown/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**[Documentation](https://iamkanguk97.github.io/mikro-orm-markdown/)** · [한국어 문서](https://github.com/iamkanguk97/mikro-orm-markdown/blob/main/README.ko.md)

See the [MikroORM ERD example output](https://github.com/iamkanguk97/mikro-orm-markdown/blob/main/examples/ERD.md).

Agent users (Claude Code and other Agent Skills-compatible tools) can optionally use the Agent Skill at `skills/mikro-orm-markdown/` to set up and troubleshoot this tool — it is not part of the npm package.

> Heavily inspired by [prisma-markdown](https://github.com/samchon/prisma-markdown) by [@samchon](https://github.com/samchon). Thank you for the great idea.

## Features

- **Mermaid ERD diagrams** generated from MikroORM entity metadata
- **Markdown schema documentation** with per-entity column tables, actual DB column names, keys, nullability, descriptions, indexes, and constraints
- **JSDoc-driven grouping and visibility** via `@namespace`, `@erd`, `@describe`, and `@hidden`
- **No live database connection required** — uses MikroORM metadata discovery from your config
- **Works across common SQL drivers** — covered by smoke tests for SQLite, PostgreSQL, MySQL, and MariaDB

### MikroORM-specific concepts

Beyond what Prisma-based tools can express, `mikro-orm-markdown` also visualizes concepts unique to MikroORM:

- **Embeddable** — a value object stored inside the owning entity's table, either as flattened columns (e.g. `address_street`, `address_city`) or as a JSON column depending on the `@Embedded` options. No separate table is created.
- **Single Table Inheritance (STI)** — subclasses like `Dog` and `Cat` share one `animals` table. A discriminator column (e.g. `type`) distinguishes which subclass each row belongs to.
- **@Formula** — a virtual column with no physical DB column. Its value is computed by a SQL expression at SELECT time (e.g. `LENGTH(name)`).

## Requirements

- **Node.js >= 22.17**
- **MikroORM 6 or 7** — `@mikro-orm/core` is a peer dependency with the range `>=6.0.0 <8`.
- **A MikroORM config file** — the CLI expects a default export of a plain MikroORM options object.
- **The matching MikroORM driver package** — for example `@mikro-orm/postgresql`, `@mikro-orm/mysql`, `@mikro-orm/mariadb`, or `@mikro-orm/sqlite`. A live database connection is not required, but MikroORM still needs the driver to discover metadata.
- **Decorator or schema-defined entities** — `@Entity()` classes read JSDoc from the class. Entities defined with `EntitySchema` (or MikroORM 7's `defineEntity()`, which builds on it) render identically and read JSDoc from the exported schema declaration — see [Schema-defined entities](#schema-defined-entities).
- **On MikroORM 7, import decorators from `@mikro-orm/decorators`** — v7 moved them out of `@mikro-orm/core` into `@mikro-orm/decorators/legacy` (TypeScript `experimentalDecorators`) and `@mikro-orm/decorators/es` (ES-standard decorators). Both work with this tool; on v6 they stay in `@mikro-orm/core`.
- **Resolvable property types** — each entity property's type must be known during MikroORM discovery. Use explicit decorator options such as `type:` / `entity:`, or install `@mikro-orm/reflection` so the CLI can auto-use `TsMorphMetadataProvider` for TypeScript sources.
- **`tsx` for TypeScript config files** — required when loading a `.ts` MikroORM config through the CLI. A `.js` config needs no extra package, but the CLI registers `tsx` only for `.ts` configs, so any `.ts` entity file a `.js` config imports is loaded by Node.js itself. That works only on Node.js 22.18+ for schema-defined entities written in erasable-only TypeScript; decorator-based entities fail to load. Otherwise, import compiled `.js` entities or use a `.ts` config.

> If you install `@mikro-orm/reflection`, keep it at the **same exact version** as `@mikro-orm/core`. MikroORM expects official `@mikro-orm/*` packages to share one version, and mismatches can fail discovery.

## Installation

```bash
npm install -D mikro-orm-markdown
# or
pnpm add -D mikro-orm-markdown
```

## Quick Start

Add a script to your `package.json`, pointing `--config` at your MikroORM config file:

```json
{
  "scripts": {
    "erd": "mikro-orm-markdown --config ./mikro-orm.config.ts --out ./ERD.md --title \"My Database\""
  }
}
```

- **`.ts` config** — install `tsx` as a dev dependency (`npm install -D tsx`); the CLI loads it automatically and defaults MikroORM discovery to `entitiesTs` unless you explicitly set `preferTs`.
- **`.js` config** — no extra packages needed. Can be hand-written, or your own build output (e.g. `./dist/mikro-orm.config.js`). If it imports `.ts` entity files, see the `tsx` note under [Requirements](#requirements).

Then run:

```bash
npm run erd
```

## CLI Options

| Option                 | Default           | Description                                                                      |
| ---------------------- | ----------------- | -------------------------------------------------------------------------------- |
| `-c, --config <path>`  | _(required)_      | Path to MikroORM config file                                                     |
| `-o, --out <path>`     | `./ERD.md`        | Output Markdown file path                                                        |
| `-t, --title <string>` | `Database Schema` | H1 heading of the generated document                                             |
| `-d, --description <string>` | —           | Optional description paragraph shown below the title                            |
| `--tsconfig <path>`    | —                 | `tsconfig.json` used when loading a `.ts` config; defaults to the nearest one beside the config file |
| `--src <paths...>`     | —                 | Original TypeScript entity source paths/globs; only needed when MikroORM discovers entities from compiled JavaScript |
| `--exclude-columns <names...>` | —         | DB column names to omit from every entity. See [Excluding columns](#excluding-columns). |
| `--erd-column-type <type>` | `generic`     | Type shown in the ERD: `generic` word or `db` column type of the configured driver. See [Column types](https://iamkanguk97.github.io/mikro-orm-markdown/guides/column-types/#db-column-types). |
| `--mermaid-layout <layout>` | —            | Mermaid layout engine (`dagre\|elk\|elk.stress`). Omit to use the viewer's default. |
| `--mermaid-theme <theme>`   | —            | Mermaid theme (`default\|neutral\|dark\|forest\|base`). Omit to use the viewer's default. |

> For a long or multiline description, use the [programmatic API](#programmatic-api) instead — it accepts any string directly, without shell quoting limits.

### Excluding columns

Audit columns inherited from a shared base entity (`created_at`, `updated_at`, …) repeat on every table. List their DB column names to drop them from every ERD box and column table:

```bash
mikro-orm-markdown --config ./mikro-orm.config.ts --exclude-columns created_at updated_at deleted_at
```

- Names are matched exactly against the DB column name (as shown in the output), not the TypeScript property name. Flattened embedded columns such as `address_street` can be listed too.
- Excluding a foreign key column also removes its relation edge from the ERD. Only edges backed by a column on the entity can be removed this way — `@ManyToOne` and the owning side of `@OneToOne`; a `@ManyToMany` edge has no column on the entity, so it stays. For a composite foreign key, list all of its columns; listing only some leaves the key untouched and emits a warning.
- An entity that `@erd` places in another namespace's diagram is drawn there with only its primary-key columns. Excluding all of them (for example `--exclude-columns id`) removes that entity, and its relation edges, from the other namespace's diagram; its own section is unaffected apart from the dropped columns.
- Index, unique, and check constraints are always kept, even when they cover an excluded column — they describe the real schema, so `UNIQUE (email, deleted_at)` still renders after `deleted_at` is excluded.

## JSDoc Tags

Annotate your entity classes — or exported schema declarations, see [below](#schema-defined-entities) — to control sections and visibility in the generated document. JSDoc comments are read from TypeScript entity source files.

> **Recommended setup:** Use a `.ts` MikroORM config with `entitiesTs` pointing at your source entities. In this setup, JSDoc is read from the original TypeScript files and `--src` is not needed.

```typescript
/**
 * Blog post authored by a registered user.
 * @namespace Blog
 */
@Entity()
export class Post {
  /** Post title */
  @Property({ type: 'string' })
  title!: string;
}
```

Plain JSDoc text (no tag) becomes a description: text above a **class** describes the entity, and text above a **property** describes its column. When a property has no JSDoc, its `@Property({ comment })` value (the DDL column comment) is used as the column description instead. Likewise, when a class has no JSDoc description, its `@Entity({ comment })` value (the DDL table comment, or `comment` on an `EntitySchema`) is used as the entity description.

| Tag                 | Description                                         |
| ------------------- | --------------------------------------------------- |
| `@namespace <Name>` | Include entity in section `Name` (ERD + text table) |
| `@erd <Name>`       | Include in section `Name`'s ERD diagram only        |
| `@describe <Name>`  | Include in section `Name`'s text table only         |
| `@hidden`           | Exclude entity from the entire document             |

Entities with no tag are placed in the `default` section.
An entity can carry multiple tags to appear in more than one section.

### Schema-defined entities

Entities defined with [`EntitySchema`](https://mikro-orm.io/docs/entity-schema) — or MikroORM 7's `defineEntity()`, which builds on it — read JSDoc from the exported schema declaration. Descriptions and every tag above work the same way:

```typescript
/**
 * Blog post declared without a decorator class.
 * @namespace Blog
 */
export const PostSchema = new EntitySchema({
  name: 'Post',
  properties: {
    id: { primary: true, type: 'integer' },
    /** Post title */
    title: { type: 'string' },
  },
});
```

- **Name-only schemas** (no `class:` link, like the example above) also read property JSDoc from inside the `properties` object literal — MikroORM 7's `properties: (p) => ({...})` builder callback included. In the column table it beats the `comment` property option, which stays the fallback.
- **Class-linked schemas** (`class:`) read property JSDoc from the class. Entity-level JSDoc merges field by field with the class winning conflicts, and `@hidden` applies when either location has it.
- A warning names any schema-defined entity whose declaration could not be read — not found in the scanned sources, ambiguous, or found only in comment-stripped compiled JavaScript — so a `@hidden` written there is never dropped silently.

### Compiled JavaScript Builds

If your MikroORM config discovers entities from compiled `.js` files, such as `entities: ['./dist/**/*.js']`, entity structure can still be discovered, but JSDoc comments may have been stripped.

That means descriptions and tags such as `@namespace` and `@hidden` cannot be read from those `.js` files.

Use `--src` only in this case:

```bash
mikro-orm-markdown \
  --config ./dist/mikro-orm.config.js \
  --src "src/**/*.entity.ts"
```

If `--src` matches no files or omits discovered entity declarations, generation fails instead of silently producing incomplete documentation.

### Relation Cardinality: `@atLeastOne`

`@atLeastOne` is a JSDoc tag, not a TypeScript decorator.

A collection relation (`1:N` or `M:N`) renders as _zero-or-more_ by default. Tag the collection property with `@atLeastOne` to render that collection side as _one-or-more_ instead:

```typescript
@Entity()
export class Author {
  /** @atLeastOne */
  @OneToMany(() => Post, (post) => post.author)
  posts = new Collection<Post>(this);
}
```

This turns the ERD edge `Post }o--|| Author` into `Post }|--|| Author`. It is a documentation hint only — MikroORM has no schema-level minimum, and the count is not enforced. (Mermaid distinguishes only zero-or-more vs. one-or-more, so no larger minimum can be expressed.)

A relation edge has **two ends, set independently**:

- **Single (1) side** (`@ManyToOne`, or the owning `@OneToOne`) — read from your schema automatically, no tag needed: _exactly-one_ (`||`) by default, _zero-or-one_ (`o|`) when `nullable: true`. The inverse side of an owning one-to-one is always _zero-or-one_ — a unique FK caps references at one but does not require one.
- **Collection (N) side** (`@OneToMany` / `@ManyToMany`) — _zero-or-more_ by default; `@atLeastOne` raises that side to _one-or-more_ (`}o` → `}|`, or `o{` → `|{`, depending on which side of the edge the collection is rendered on).

The four combinations (`Post` ↔ `Author`):

```text
Post }o--|| Author   →  author 0+ posts,  post exactly 1 author   (default)
Post }o--o| Author   →  author 0+ posts,  post 0-or-1 author      (nullable: true)
Post }|--|| Author   →  author 1+ posts,  post exactly 1 author   (@atLeastOne)
Post }|--o| Author   →  author 1+ posts,  post 0-or-1 author      (both)
```

> **NestJS Swagger**: these five tags are custom to `mikro-orm-markdown` — Swagger ignores them, so there is no functional conflict even when entity classes double as DTOs. (With Swagger comment introspection enabled, plain untagged JSDoc descriptions may still appear in your Swagger docs.)

## Output Example

Given these entities:

```typescript
/** @namespace Blog */
@Entity()
export class Author {
  @PrimaryKey({ type: 'integer' })
  id!: number;

  @Property({ type: 'string' })
  name!: string;

  @Property({ type: 'string', unique: true })
  email!: string;

  /** @atLeastOne */
  @OneToMany({ entity: () => Post, mappedBy: 'author' })
  posts = new Collection<Post>(this);
}

/**
 * Blog post authored by a registered user.
 * @namespace Blog
 */
@Entity()
export class Post {
  @PrimaryKey({ type: 'integer' })
  id!: number;

  /** Post title */
  @Property({ type: 'string' })
  title!: string;

  @Property({ type: 'text', nullable: true })
  body?: string;

  @ManyToOne({ entity: () => Author })
  author!: Author;
}
```

> Imports are omitted. Explicit `type:` options keep the example working without `@mikro-orm/reflection`.

Both entities share the `@namespace Blog` tag, so they land in one `## Blog` section. With MikroORM's default naming strategy, the generated `ERD.md` contains an ERD like this:

```mermaid
erDiagram
  Post {
    integer id PK
    string title
    string body
    integer author_id FK
  }
  Author {
    integer id PK
    string name
    string email UK
  }
  Post }|--|| Author : "author"
```

**How the code maps to the output:**

- `@namespace Blog` → both entities are grouped under the `## Blog` section
- `@ManyToOne({ entity: () => Author })` → the `Post` to `Author` relation line and the `author_id FK` column
- `@atLeastOne` on `Author.posts` → the collection side is rendered as one-or-more: `Post }|--|| Author`
- `unique: true` on `email` → `email` is marked `UK` (unique key)
- `@Property({ nullable: true })` on `body` → the `Nullable` cell is marked `Y`
- `/** Post title */` → fills the **Description** cell for `title`

Each entity also gets a column table. For example, the generated `Post` section looks like this:

```markdown
### Post

*Table: `post`*

> Blog post authored by a registered user.

| Column    | Type                    | Key         | Nullable | Description |
| --------- | ----------------------- | ----------- | -------- | ----------- |
| id        | integer (serial)        | PK          |          |             |
| title     | string (varchar(255))   |             |          | Post title  |
| body      | string (text)           |             | Y        |             |
| author_id | integer (int)           | FK (author) |          |             |
```
The Type cell shows the database-neutral word followed by the DB column type of the configured driver in parentheses (PostgreSQL here). The parentheses are left out when the DB type is the word itself, such as MySQL `datetime`. The ERD shows the word only; pass `--erd-column-type db` (`erdColumnType: 'db'` in the API) to draw the DB column type there instead. Types with a comma or a space, such as `numeric(10,2)` and `double precision`, need Mermaid 11.16 or later.

MikroORM-specific annotations in the generated output:

| Annotation         | Meaning                                              |
| ------------------ | ---------------------------------------------------- |
| `formula: <expr>`  | Mermaid comment for an `@Formula` computed column    |
| `[EmbeddableType]` | Flat column inlined from an `@Embedded` value object |
| `discriminator`    | STI discriminator column                             |

## Notes

### Single Table Inheritance (STI)

STI is a pattern where multiple entity classes share a single database table, using a discriminator column to tell rows apart.

```typescript
@Entity({ discriminatorColumn: 'type', abstract: true })
export class Animal {
  @PrimaryKey({ type: 'integer' })
  id!: number;

  @Property({ type: 'string' })
  name!: string;
}

@Entity({ discriminatorValue: 'dog' })
export class Dog extends Animal {
  @Property({ type: 'string', nullable: true })
  breed?: string;
}
```

When an entity uses `discriminatorColumn`, `mikro-orm-markdown` detects it automatically. Even though the subclasses share one physical table, each class is drawn as its **own box** so the diagram shows the effective shape of every subclass:

```mermaid
erDiagram
  Animal {
    integer id PK
    string name
    string type "discriminator"
  }
  Dog {
    integer id PK
    string name
    string type
    string breed
  }
```

The root (`Animal`) lists only the shared columns and marks the discriminator (`type`); each subclass (`Dog`) repeats the inherited columns and adds its own.

The generated Markdown table also includes STI notes, such as `STI root — discriminator column: type` on the root and `Extends Animal (Single Table Inheritance, discriminator value: dog)` on each subclass.

Index, unique, and check constraints follow the same idea as columns. A constraint that names properties is listed only on the classes that have all of those properties, so one on a subclass-only property stays off the root and sibling subclasses. A constraint written as a raw SQL `expression` is listed on the root and on every subclass, because MikroORM does not record which class declared it and the SQL text is not parsed.

## Troubleshooting

**"No entities were discovered"**

Your MikroORM config found zero entities. This usually means the entity path doesn't match how the CLI is loading your config:

- If you're using a `.ts` config (the CLI loads `tsx` automatically and defaults to `preferTs: true`), make sure `entitiesTs` points to your TypeScript source files.
- If you're using a compiled `.js` config, make sure `entities` points to the **built output** (e.g. `./dist/**/*.entity.js`) and that you've run your build first.
- MikroORM uses `entitiesTs` when running in TypeScript mode and `entities` otherwise — if you use folder/file-based discovery, specify both.

**"Please provide either 'type' or 'entity' attribute"**

MikroORM could not resolve a property type during metadata discovery. The CLI loads `.ts` configs through `tsx`, so enabling `emitDecoratorMetadata` alone will not fix this path.

Fix it in one of these ways:

- Add explicit decorator options, such as `@Property({ type: 'string' })` or `@ManyToOne({ entity: () => User })`.
- Install `@mikro-orm/reflection` at the same exact version as `@mikro-orm/core` so the CLI can auto-use `TsMorphMetadataProvider`.

**"Cannot find module '@/...'" (path aliases)**

If your config or entities use `tsconfig` path aliases (e.g. `@/entities/user`), `tsx` may fail to resolve them when it cannot find the right `tsconfig.json`. Keeping the config file at your project root (next to `tsconfig.json`) avoids this. If your config lives elsewhere, pass the right file explicitly:

```bash
mikro-orm-markdown --config ./packages/api/mikro-orm.config.ts --tsconfig ./packages/api/tsconfig.json
```

**JSDoc tags are missing, or `@hidden` entities appear**

Your entities were probably discovered from compiled JavaScript. Build tools may strip comments from `.js` files, so descriptions, `@namespace`, and `@hidden` cannot be read there.

Prefer a `.ts` config with `entitiesTs` pointing at your source files. If you must run from compiled `.js`, pass the original TypeScript sources:

```bash
mikro-orm-markdown --config ./dist/mikro-orm.config.js --src "src/**/*.entity.ts"
```

**A constraint appears on an STI class that did not declare it**

In Single Table Inheritance every class shares one table, and MikroORM merges the class-level indexes, uniques, and checks of every subclass into one list without recording which class declared them.

- A constraint that names properties (`@Index({ properties: ['breed'] })`) is listed only on the classes that have all of those properties.
- A constraint written as a raw SQL `expression` is listed on the root and on every subclass, because the SQL text is not parsed to find its columns.

To keep a constraint in one subclass's section, declare it with `properties` instead of `expression` where possible.

**A subclass-only property appears on the STI root and on other subclasses**

On MikroORM v6 and on v7 before 7.1.5, a property that two or more subclasses each declare under the same name is reported as a root property. It then shows up on the root and on every subclass — column, relation edge, and property-level index or unique. This comes from MikroORM's metadata and cannot be told apart from a property the root really declares. Upgrading to MikroORM v7.1.5 or later fixes it.

**Config file requirements**

The config file must have a **default export** of a plain configuration object:

```typescript
export default defineConfig({ ... }); // ✅
export const config = defineConfig({ ... }); // ❌ named export not supported
export default async () => defineConfig({ ... }); // ❌ functions/Promises not supported
```

If you need to resolve the config asynchronously, use the programmatic API instead (see below).

## Advanced Usage

### Programmatic API

If you need to integrate ERD generation into a custom build script or process the output programmatically:

```typescript
import { writeFile } from 'node:fs/promises';
import { generateMarkdown } from 'mikro-orm-markdown';
import ormConfig from './mikro-orm.config.js';

const markdown = await generateMarkdown({
  orm: ormConfig,
  title: 'My Database',
  description: 'Schema documentation generated from MikroORM metadata.',
});

await writeFile('./ERD.md', markdown, 'utf-8');
```

Programmatic options:

| Option | Description |
| ------ | ----------- |
| `orm` | MikroORM options object. Required. |
| `title` | H1 title. Defaults to `Database Schema`. |
| `description` | Optional paragraph below the title. Unlike the CLI flag, this can be any string without shell quoting concerns. |
| `src` | Original TypeScript entity source paths/globs. Only needed when `orm.entities` discovers compiled JavaScript. |
| `onWarn` | Callback for non-fatal warnings, such as compiled JavaScript JSDoc loss. Always receives a plain message string. Handlers that declare a second parameter also receive a structured `{ title, detail, impact, fix }` object for long guidance warnings; variadic loggers passed directly (e.g. `console.warn`) keep receiving just the string. |
| `mermaid` | Optional Mermaid rendering options. See [Mermaid rendering options](#mermaid-rendering-options) below. |
| `erdColumnType` | `'generic'` (default) or `'db'`. Chooses the type the ERD shows: the generic word or the DB column type of the configured driver. The column table is not affected. |
| `excludeColumns` | DB column names to omit from every entity, e.g. `['created_at', 'updated_at']`. See [Excluding columns](#excluding-columns). |

If your MikroORM config is asynchronous, resolve it yourself and pass the resulting options object:

```typescript
const ormConfig = await createOrmConfig();
const markdown = await generateMarkdown({ orm: ormConfig });
```

### Mermaid rendering options

By default, mikro-orm-markdown does not emit Mermaid frontmatter config. This preserves each Markdown viewer's default Mermaid rendering behavior.

You can opt into Mermaid rendering options via the CLI:

```bash
mikro-orm-markdown --config ./mikro-orm.config.ts --mermaid-layout elk --mermaid-theme neutral
```

Or via the programmatic API:

```typescript
const markdown = await generateMarkdown({
  orm: ormConfig,
  mermaid: {
    layout: 'elk',
    theme: 'forest',
  },
});
```

When a layout or theme is set, a YAML frontmatter block is prepended to each `erDiagram` fence:

````markdown
```mermaid
---
config:
  layout: elk
  theme: forest
---
erDiagram
  ...
```
````

**Available layout values:**

| Value | Description |
| ----- | ----------- |
| `dagre` | Mermaid's default layered layout. |
| `elk` | Alternative layout engine; can improve line routing on larger or denser ERDs. |
| `elk.stress` | ELK stress layout variant. Support varies by Mermaid version and viewer. |

**Available theme values:** `default`, `neutral`, `dark`, `forest`, `base`.

> Viewer support for `elk` and theme values varies. If no `--mermaid-layout` or `--mermaid-theme` is provided, no frontmatter is emitted.

## License

MIT
