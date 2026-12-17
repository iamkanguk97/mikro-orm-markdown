---
title: Column types
description: How column types are rendered as a fixed set of generic words.
---

Every recognized column type renders as one of 11 generic words, in both the ERD and the column table. The same entities therefore read the same on PostgreSQL, MySQL, MariaDB, and SQLite.

| Word | Declared as |
|---|---|
| `string` | `string`, `text`, `varchar`, `char`, `citext`, `inet`, `xml`, `enum`, … |
| `uuid` | `uuid` |
| `integer` | `number`, `integer`, `int`, `smallint`, `bigint`, `serial`, … |
| `float` | `float`, `double`, `double precision`, `real` |
| `decimal` | `decimal`, `numeric`, `money` |
| `boolean` | `boolean`, `bool`, `tinyint(1)` |
| `datetime` | `Date`, `datetime`, `timestamp`, `timestamptz` |
| `date` | `date` |
| `time` | `time`, `timetz` |
| `json` | `json`, `jsonb` |
| `binary` | `blob`, `bytea`, `binary`, `varbinary`, `Buffer`, `Uint8Array` |

## How matching works

- Names are matched without regard to case, and a length or precision is ignored: `VARCHAR(255)` renders as `string`, `numeric(10,2)` as `decimal`.
- The one exception to case is `Date`. A JavaScript `Date` property holds a date and a time, so it renders as `datetime`; the SQL type `date` renders as `date`.
- The word comes from the entity type (`type`), not the DB column type (`columnType`). A `number` property forced to a float column with `columnType: 'real'` still renders as `integer`. The column table also shows the DB column type, see [DB column types](#db-column-types).
- A type with no generic word is written as declared: `interval`, `geometry`, `tsvector`, `string[]`, and custom types such as `PointType`.

## DB column types
The word hides what the database stores: `@Property({ columnType: 'citext' })` and `varchar(255)` are both `string`. The column table therefore adds the DB column type of the configured driver in parentheses. MikroORM computes it during discovery, so no database connection is needed.
| Column | Type (PostgreSQL) |
|---|---|
| name | `string (varchar(255))` |
| email | `string (citext)` |
| id | `integer (serial)` |
| price | `decimal (numeric(10,2))` |
| meta | `json (jsonb)` |
| created_at | `datetime (timestamptz)` |
- The word is the same on every driver; only the part in parentheses follows the driver.
- The parentheses are left out when the DB type is the word itself, ignoring case: MySQL `datetime` stays `datetime`.
- A foreign key column shows the type of the FK property itself, not the referenced entity's. A `serial` primary key is stored in a referencing column as `int`.
- A `@Formula` column has no physical column, so it shows only the generic word.
### Showing the DB type in the ERD
The ERD shows the generic word by default. To draw the DB column type there instead, set `erdColumnType: 'db'` (CLI: `--erd-column-type db`). The ERD shows one type, never both, and the column table is not affected.
```bash
mikro-orm-markdown --config ./mikro-orm.config.ts --erd-column-type db
```
Without the option the output is unchanged. In `db` mode the ERD follows the driver: the same string column is `varchar(255)` on PostgreSQL and MySQL and `text` on SQLite.
A MySQL or MariaDB enum is written without its quotes, `enum('active','banned')` as `enum(active,banned)`. A column with no DB type keeps its generic word.
Mermaid draws `varchar(255)`, `timestamptz`, and `text[]` on every version it has been tested with (back to 10.9). A type with a comma (`numeric(10,2)`, `enum(a,b)`) or a space (`double precision`) needs Mermaid 11.16 or later, as described [below](#types-written-as-declared-in-the-erd).
## Types written as declared, in the ERD

The ERD draws such a type with the same spelling as the column table. Only the Mermaid source differs, in two ways:

- A type is wrapped in backticks when it contains anything other than letters, digits, and `_ - [ ] ( ) . ,`, or when it does not start with a letter or `_`. So is a type that Mermaid would read as something else: one that starts with the word `pk`, `fk`, or `uk`, and one such as `_x_`, whose underscores Mermaid would draw as emphasis.
- Inside backticks, characters that Mermaid would read as markup, such as `<`, `>`, `#`, and `*`, are written as Mermaid entity codes such as `#lt;`.

| Declared as | Mermaid source | Drawn as |
|---|---|---|
| `string[]` | `string[]` | `string[]` |
| `geometry(Point,4326)` | `geometry(Point,4326)` | `geometry(Point,4326)` |
| `bit varying(8)` | `` `bit varying(8)` `` | `bit varying(8)` |
| `'draft' \| 'published'` (TypeScript union) | `` `"draft" \| "published"` `` | `"draft" \| "published"` |
| `Map<string, number>` | `` `Map#lt;string, number#gt;` `` | `Map<string, number>` |

Mermaid accepts a comma, a dot, and a backtick-wrapped type from 11.16 on. A tool that renders with an older Mermaid fails to draw a diagram that contains one. GitHub draws all of them.

## Custom types named like a type

Only the name of a type is compared. A custom type class whose name equals a recognized type name, ignoring case, therefore renders as that type's word instead of its own name:

| Custom type class | Rendered as |
|---|---|
| `Money` | `decimal` |
| `Time` | `time` |
| `Xml` | `string` |
| `MoneyType` | `MoneyType` |

To keep the class name in the output, give the class a name that is not a type name, such as `MoneyType`.
