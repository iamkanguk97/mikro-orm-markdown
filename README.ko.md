# mikro-orm-markdown

<p align="center">
  <img src="https://raw.githubusercontent.com/iamkanguk97/mikro-orm-markdown/main/assets/logo.png" alt="mikro-orm-markdown MikroORM ERD generator logo" width="400" />
</p>

**mikro-orm-markdown**는 [MikroORM](https://mikro-orm.io) 엔티티에서 **Mermaid ERD 다이어그램**과 **Markdown 데이터베이스 스키마 문서**를 생성하는 MikroORM ERD generator입니다.

CLI 또는 TypeScript API로 실행 중인 데이터베이스 연결 없이 엔티티 컬럼, 관계, 인덱스, 제약 조건, JSDoc 설명을 문서화할 수 있습니다.

[![npm version](https://img.shields.io/npm/v/mikro-orm-markdown)](https://www.npmjs.com/package/mikro-orm-markdown)
[![npm downloads](https://img.shields.io/npm/dm/mikro-orm-markdown)](https://www.npmjs.com/package/mikro-orm-markdown)
[![CI](https://github.com/iamkanguk97/mikro-orm-markdown/actions/workflows/ci.yml/badge.svg)](https://github.com/iamkanguk97/mikro-orm-markdown/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**[문서 사이트](https://iamkanguk97.github.io/mikro-orm-markdown/ko/)** · [English](https://github.com/iamkanguk97/mikro-orm-markdown/blob/main/README.md)

[MikroORM ERD 예시 출력](https://github.com/iamkanguk97/mikro-orm-markdown/blob/main/examples/ERD.md)을 확인하실 수 있습니다.

Claude Code 등 Agent Skills 호환 도구를 쓴다면 `skills/mikro-orm-markdown/`의 선택적 Agent Skill로 이 도구를 설정하고 문제를 진단할 수 있습니다 — npm 패키지에는 포함되지 않습니다.

> [@samchon](https://github.com/samchon)의 [prisma-markdown](https://github.com/samchon/prisma-markdown)에서 큰 영감을 받았습니다. 좋은 아이디어에 감사드립니다.

## 주요 기능

- **Mermaid ERD 다이어그램** — MikroORM 엔티티 메타데이터에서 생성합니다
- **Markdown 스키마 문서** — 엔티티별 컬럼 테이블, 실제 DB 컬럼명, 키, nullable 여부, 설명, 인덱스, 제약 조건을 포함합니다
- **JSDoc 기반 그룹화 및 노출 제어** — `@namespace`, `@erd`, `@describe`, `@hidden`을 사용합니다
- **실행 중인 DB 연결 불필요** — MikroORM config의 메타데이터 discovery를 사용합니다
- **일반적인 SQL 드라이버 지원** — SQLite, PostgreSQL, MySQL, MariaDB smoke test로 검증합니다

### MikroORM 고유 개념

Prisma 기반 도구로는 표현할 수 없는 MikroORM 고유 개념도 함께 시각화합니다.

- **Embeddable** — 소유 엔티티의 테이블 안에 저장되는 값 객체입니다. `@Embedded` 옵션에 따라 펼쳐진 컬럼(예: `address_street`, `address_city`) 또는 JSON 컬럼으로 저장됩니다. 별도 테이블은 생성되지 않습니다.
- **Single Table Inheritance (STI)** — `Dog`, `Cat` 같은 자식 클래스가 `animals` 테이블 하나를 공유합니다. `type` 같은 discriminator 컬럼으로 어떤 자식 클래스인지 구분합니다.
- **@Formula** — 실제 DB 컬럼 없이 SELECT 시 SQL 식(예: `LENGTH(name)`)으로 값을 계산하는 가상 컬럼입니다.

## 요구사항

- **Node.js >= 22.17**
- **MikroORM 6 또는 7** — `@mikro-orm/core`는 peer dependency이며 범위는 `>=6.0.0 <8`입니다.
- **MikroORM config 파일** — CLI는 plain MikroORM options object를 default export로 내보내는 파일을 기대합니다.
- **사용할 DB에 맞는 MikroORM 드라이버 패키지** — 예를 들어 `@mikro-orm/postgresql`, `@mikro-orm/mysql`, `@mikro-orm/mariadb`, `@mikro-orm/sqlite`가 있습니다. 실행 중인 DB 연결은 필요 없지만, MikroORM이 메타데이터를 discovery하려면 드라이버는 필요합니다.
- **데코레이터 또는 스키마 정의 엔티티** — `@Entity()` 클래스는 클래스에서 JSDoc을 읽습니다. `EntitySchema`(또는 그 위에 만들어진 MikroORM 7의 `defineEntity()`)로 정의한 엔티티도 동일하게 렌더링되며, export된 스키마 선언에서 JSDoc을 읽습니다 — [스키마 정의 엔티티](#스키마-정의-엔티티)를 참고하세요.
- **MikroORM 7에서는 데코레이터를 `@mikro-orm/decorators`에서 임포트** — v7은 데코레이터를 `@mikro-orm/core`에서 분리해 `@mikro-orm/decorators/legacy`(TypeScript `experimentalDecorators`)와 `@mikro-orm/decorators/es`(ES 표준 데코레이터)로 옮겼습니다. 둘 다 이 도구와 함께 동작합니다. v6에서는 그대로 `@mikro-orm/core`에 있습니다.
- **해석 가능한 프로퍼티 타입** — 각 엔티티 프로퍼티의 타입은 MikroORM discovery 시점에 알려져야 합니다. `type:` / `entity:` 같은 명시적인 데코레이터 옵션을 사용하거나, `@mikro-orm/reflection`을 설치해 CLI가 TypeScript 소스에 대해 `TsMorphMetadataProvider`를 자동으로 사용하게 하세요.
- **TypeScript config 파일을 위한 `tsx`** — CLI에서 `.ts` MikroORM config를 로드할 때 필요합니다. `.js` config는 추가 패키지가 필요 없지만, CLI는 `.ts` config일 때만 `tsx`를 등록하므로 `.js` config가 import하는 `.ts` 엔티티 파일은 Node.js가 직접 로드합니다. 이는 Node.js 22.18 이상에서, 타입 표기만 지우면 되는(erasable) TypeScript 문법으로 작성한 schema 정의 엔티티일 때만 동작하며, 데코레이터 기반 엔티티는 로드에 실패합니다. 그 밖의 경우에는 컴파일된 `.js` 엔티티를 import하거나 `.ts` config를 사용하세요.

> `@mikro-orm/reflection`을 설치한다면 **`@mikro-orm/core`와 정확히 같은 버전**으로 맞추세요. MikroORM은 공식 `@mikro-orm/*` 패키지들이 하나의 버전을 공유한다고 기대하며, 버전이 다르면 discovery가 실패할 수 있습니다.

## 설치

```bash
npm install -D mikro-orm-markdown
# 또는
pnpm add -D mikro-orm-markdown
```

## 빠른 시작

`package.json`에 스크립트를 추가하고, `--config`에 MikroORM config 파일 경로를 지정하세요:

```json
{
  "scripts": {
    "erd": "mikro-orm-markdown --config ./mikro-orm.config.ts --out ./ERD.md --title \"My Database\""
  }
}
```

- **`.ts` config** — `tsx`를 devDependency로 설치하세요 (`npm install -D tsx`). CLI가 자동으로 로드하며, `preferTs`를 명시하지 않았다면 MikroORM discovery가 `entitiesTs`를 우선 사용하도록 설정합니다.
- **`.js` config** — 추가 패키지 불필요. 직접 작성한 파일이든, 빌드 결과물(예: `./dist/mikro-orm.config.js`)이든 상관없습니다. `.ts` 엔티티 파일을 import한다면 위 [요구사항](#요구사항)의 `tsx` 안내를 확인하세요.

이후에는 아래 명령어 하나로 실행합니다:

```bash
npm run erd
```

## CLI 옵션

| 옵션                   | 기본값            | 설명                                                                  |
| ---------------------- | ----------------- | --------------------------------------------------------------------- |
| `-c, --config <path>`  | _(필수)_          | MikroORM 설정 파일 경로                                               |
| `-o, --out <path>`     | `./ERD.md`        | 출력 Markdown 파일 경로                                               |
| `-t, --title <string>` | `Database Schema` | 문서 H1 제목                                                          |
| `-d, --description <string>` | —           | 제목 아래에 표시할 설명 문단 (선택)                                   |
| `--tsconfig <path>`    | —                 | `.ts` config 로드 시 사용할 `tsconfig.json`; 기본값은 config 파일 근처의 가장 가까운 파일 |
| `--src <paths...>`     | —                 | 원본 TypeScript 엔티티 소스 경로/glob; MikroORM이 컴파일된 JavaScript에서 엔티티를 discovery할 때만 필요 |
| `--exclude-columns <names...>` | —         | 모든 엔티티에서 생략할 DB 컬럼 이름. [컬럼 제외](#컬럼-제외) 참고. |
| `--erd-column-type <type>` | `generic`    | ERD에 표시할 타입: `generic` 단어 또는 설정된 드라이버의 `db` 컬럼 타입. [컬럼 타입](https://iamkanguk97.github.io/mikro-orm-markdown/ko/guides/column-types/#db-컬럼-타입) 참고. |
| `--mermaid-layout <layout>` | —           | Mermaid 레이아웃 엔진 (`dagre\|elk\|elk.stress`). 생략하면 뷰어 기본값 사용. |
| `--mermaid-theme <theme>`   | —           | Mermaid 테마 (`default\|neutral\|dark\|forest\|base`). 생략하면 뷰어 기본값 사용. |

> 설명이 길거나 여러 줄이라면 CLI 대신 [프로그래밍 API](#프로그래밍-api)를 사용하세요 — 쉘 인용 부호 제약 없이 문자열을 그대로 전달할 수 있습니다.

### 컬럼 제외

공통 base 엔티티에서 상속한 감사(audit) 컬럼(`created_at`, `updated_at` 등)은 모든 테이블에 반복됩니다. DB 컬럼 이름을 나열하면 모든 ERD 박스와 컬럼 표에서 제외됩니다:

```bash
mikro-orm-markdown --config ./mikro-orm.config.ts --exclude-columns created_at updated_at deleted_at
```

- 이름은 TypeScript 프로퍼티 이름이 아니라 출력에 표시되는 DB 컬럼 이름과 정확히 일치해야 합니다. `address_street` 같은 펼쳐진 embedded 컬럼도 지정할 수 있습니다.
- 외래 키 컬럼을 제외하면 ERD에서 해당 관계선도 함께 제거됩니다. 엔티티에 외래 키 컬럼이 있는 관계(`@ManyToOne`, 소유 쪽 `@OneToOne`)만 해당하며, `@ManyToMany` 관계선은 엔티티에 컬럼이 없으므로 그대로 남습니다. 복합 외래 키는 모든 컬럼을 나열해야 하며, 일부만 나열하면 해당 키는 그대로 두고 warning을 출력합니다.
- `@erd`로 다른 namespace의 다이어그램에 포함된 엔티티는 그곳에서 기본 키 컬럼만 표시됩니다. 기본 키 컬럼을 모두 제외하면(예: `--exclude-columns id`) 해당 엔티티와 관계선이 다른 namespace의 다이어그램에서 제거되며, 엔티티 자신의 섹션에서는 제외된 컬럼만 빠집니다.
- 인덱스, unique, check 제약 조건은 제외된 컬럼을 포함하더라도 항상 유지됩니다. 실제 스키마를 설명하는 정보이므로, `deleted_at`을 제외해도 `UNIQUE (email, deleted_at)`은 그대로 표시됩니다.

## JSDoc 태그

엔티티 클래스 — 또는 export된 스키마 선언, [아래 참고](#스키마-정의-엔티티) — 에 JSDoc 태그를 추가해 문서의 섹션과 노출 여부를 제어합니다. JSDoc 주석은 TypeScript 엔티티 소스 파일에서 읽습니다.

> **권장 설정:** `.ts` MikroORM config를 사용하고 `entitiesTs`가 소스 엔티티를 가리키게 하세요. 이 설정에서는 JSDoc을 원본 TypeScript 파일에서 읽으므로 `--src`가 필요하지 않습니다.

```typescript
/**
 * 등록된 사용자가 작성한 블로그 게시글입니다.
 * @namespace Blog
 */
@Entity()
export class Post {
  /** 게시글 제목 */
  @Property({ type: 'string' })
  title!: string;
}
```

태그가 없는 일반 JSDoc 텍스트는 설명이 됩니다. **클래스** 위 텍스트는 엔티티 설명, **프로퍼티** 위 텍스트는 해당 컬럼 설명이 됩니다. 프로퍼티에 JSDoc이 없으면 `@Property({ comment })` 값(DDL 컬럼 코멘트)을 컬럼 설명으로 대신 사용합니다. 마찬가지로 클래스에 JSDoc 설명이 없으면 `@Entity({ comment })` 값(DDL 테이블 코멘트, `EntitySchema`의 경우 `comment`)을 엔티티 설명으로 사용합니다.

| 태그                | 설명                                  |
| ------------------- | ------------------------------------- |
| `@namespace <Name>` | `Name` 섹션에 포함 (ERD + 본문 표)    |
| `@erd <Name>`       | `Name` 섹션의 ERD 다이어그램에만 포함 |
| `@describe <Name>`  | `Name` 섹션의 본문 표에만 포함        |
| `@hidden`           | 문서 전체에서 제외                    |

태그가 없는 엔티티는 `default` 섹션에 들어갑니다.
하나의 엔티티에 여러 태그를 지정할 수 있습니다.

### 스키마 정의 엔티티

[`EntitySchema`](https://mikro-orm.io/docs/entity-schema) — 또는 그 위에 만들어진 MikroORM 7의 `defineEntity()` — 로 정의한 엔티티는 export된 스키마 선언에서 JSDoc을 읽습니다. 설명과 위의 모든 태그가 동일하게 동작합니다:

```typescript
/**
 * 데코레이터 클래스 없이 선언한 블로그 게시글입니다.
 * @namespace Blog
 */
export const PostSchema = new EntitySchema({
  name: 'Post',
  properties: {
    id: { primary: true, type: 'integer' },
    /** 게시글 제목 */
    title: { type: 'string' },
  },
});
```

- **이름만 있는 스키마**(위 예시처럼 `class:` 연결이 없는 경우)는 `properties` 객체 리터럴 안의 프로퍼티 JSDoc도 읽습니다 — MikroORM 7의 `properties: (p) => ({...})` 빌더 콜백도 지원합니다. 컬럼 표에서는 이 JSDoc이 `comment` 옵션보다 우선하며, `comment`는 폴백으로 유지됩니다.
- **클래스 연결 스키마**(`class:`)는 프로퍼티 JSDoc을 클래스에서 읽습니다. 엔티티 레벨 JSDoc은 필드별로 병합되며 충돌 시 클래스가 우선하고, `@hidden`은 두 위치 중 한 곳에만 있어도 적용됩니다.
- 스키마 선언을 읽지 못한 엔티티(스캔한 소스에서 찾지 못함, 모호함, 주석이 제거된 컴파일된 JavaScript에서만 발견됨)는 경고로 이름이 알려지므로, 그곳에 적힌 `@hidden`이 조용히 사라지는 일은 없습니다.

### 컴파일된 JavaScript 빌드

MikroORM config가 `entities: ['./dist/**/*.js']`처럼 컴파일된 `.js` 파일에서 엔티티를 discovery한다면, 엔티티 구조는 여전히 찾을 수 있지만 JSDoc 주석은 빌드 과정에서 제거되었을 수 있습니다.

이 경우 설명과 `@namespace`, `@hidden` 같은 태그를 해당 `.js` 파일에서 읽을 수 없습니다.

이 경우에만 `--src`를 사용하세요:

```bash
mikro-orm-markdown \
  --config ./dist/mikro-orm.config.js \
  --src "src/**/*.entity.ts"
```

`--src`가 어떤 파일과도 매칭되지 않거나 발견된 엔티티 선언을 빠뜨리면, 불완전한 문서를 조용히 생성하는 대신 실패합니다.

### 관계 카디널리티: `@atLeastOne`

`@atLeastOne`은 TypeScript decorator가 아니라 JSDoc 태그입니다.

컬렉션 관계(`1:N` 또는 `M:N`)는 기본적으로 _0개 이상_으로 렌더링됩니다. 컬렉션 프로퍼티에 `@atLeastOne`를 붙이면 해당 컬렉션 쪽이 _1개 이상_으로 표시됩니다:

```typescript
@Entity()
export class Author {
  /** @atLeastOne */
  @OneToMany(() => Post, (post) => post.author)
  posts = new Collection<Post>(this);
}
```

이렇게 하면 ERD 관계선이 `Post }o--|| Author`에서 `Post }|--|| Author`로 바뀝니다. 이는 문서용 힌트일 뿐이며 — MikroORM에는 스키마 레벨의 최소 개수 개념이 없어 실제로 강제되지는 않습니다. (Mermaid는 0개 이상 / 1개 이상만 구분하므로 그보다 큰 최소값은 표현할 수 없습니다.)

하나의 관계선은 **양 끝이 따로 결정**됩니다:

- **단수(1) 쪽** (`@ManyToOne`, 또는 소유 측 `@OneToOne`) — 스키마에서 자동으로 읽으며 태그가 필요 없습니다: 기본 _정확히 1_ (`||`), `nullable: true`이면 _0 또는 1_ (`o|`). 소유 측 `@OneToOne`의 반대쪽은 항상 _0 또는 1_ 입니다 — unique FK는 참조를 최대 1개로 제한할 뿐, 반드시 1개를 요구하지는 않습니다.
- **컬렉션(N) 쪽** (`@OneToMany` / `@ManyToMany`) — 기본 _0개 이상_이며, `@atLeastOne`을 붙이면 해당 쪽이 _1개 이상_으로 바뀝니다. Mermaid에서는 컬렉션이 렌더링되는 방향에 따라 `}o` → `}|` 또는 `o{` → `|{`를 사용합니다.

네 가지 조합 (`Post` ↔ `Author`):

```text
Post }o--|| Author   →  작성자 글 0개+,  글은 작성자 정확히 1명   (기본)
Post }o--o| Author   →  작성자 글 0개+,  글은 작성자 0~1명        (nullable: true)
Post }|--|| Author   →  작성자 글 1개+,  글은 작성자 정확히 1명   (@atLeastOne)
Post }|--o| Author   →  작성자 글 1개+,  글은 작성자 0~1명        (둘 다)
```

> **NestJS Swagger**: 이 다섯 태그는 `mikro-orm-markdown` 전용 커스텀 태그입니다. Swagger는 이를 무시하므로, 엔티티 클래스를 DTO로 함께 쓰더라도 기능 충돌은 없습니다. (다만 Swagger comment introspection을 켰다면 태그 없는 일반 JSDoc 설명은 Swagger 문서에도 표시될 수 있습니다.)

## 출력 예시

다음과 같은 엔티티가 있다고 가정합니다:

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
 * 등록된 사용자가 작성한 블로그 게시글입니다.
 * @namespace Blog
 */
@Entity()
export class Post {
  @PrimaryKey({ type: 'integer' })
  id!: number;

  /** 게시글 제목 */
  @Property({ type: 'string' })
  title!: string;

  @Property({ type: 'text', nullable: true })
  body?: string;

  @ManyToOne({ entity: () => Author })
  author!: Author;
}
```

> import 문은 생략했습니다. `type:`을 명시해 `@mikro-orm/reflection` 없이도 동작하는 예시입니다.

두 엔티티 모두 `@namespace Blog` 태그를 가지므로 하나의 `## Blog` 섹션에 묶입니다. MikroORM의 기본 naming strategy를 기준으로 생성된 `ERD.md`에는 다음과 같은 ERD가 포함됩니다:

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

**코드가 출력으로 어떻게 매핑되는가:**

- `@namespace Blog` → 두 엔티티가 `## Blog` 섹션 아래로 묶임
- `@ManyToOne({ entity: () => Author })` → `Post`에서 `Author`로 향하는 관계선과 `author_id FK` 컬럼
- `Author.posts`의 `@atLeastOne` → 컬렉션 쪽이 1개 이상으로 렌더링됨: `Post }|--|| Author`
- `email`의 `unique: true` → `email`이 `UK`(unique key)로 표시됨
- `body`의 `@Property({ nullable: true })` → `Nullable` 칸이 `Y`로 표시됨
- `/** 게시글 제목 */` → `title`의 **Description** 칸을 채움

각 엔티티는 컬럼 표로도 표현됩니다. 예를 들어 생성된 `Post` 섹션은 다음과 같습니다:

```markdown
### Post

*Table: `post`*

> 등록된 사용자가 작성한 블로그 게시글입니다.

| Column    | Type                    | Key         | Nullable | Description |
| --------- | ----------------------- | ----------- | -------- | ----------- |
| id        | integer (serial)        | PK          |          |             |
| title     | string (varchar(255))   |             |          | 게시글 제목 |
| body      | string (text)           |             | Y        |             |
| author_id | integer (int)           | FK (author) |          |             |
```
Type 칸에는 DB에 독립적인 단어 뒤에 설정된 드라이버(여기서는 PostgreSQL)의 DB 컬럼 타입이 괄호로 붙습니다. DB 타입이 단어와 같으면(예: MySQL `datetime`) 괄호는 생략됩니다. ERD에는 단어만 표시되며, 대신 DB 컬럼 타입을 그리려면 `--erd-column-type db`(API에서는 `erdColumnType: 'db'`)를 사용하세요. `numeric(10,2)`, `double precision`처럼 쉼표나 공백이 있는 타입은 Mermaid 11.16 이상이 필요합니다.

**생성 결과의 MikroORM 전용 표기 의미:**

| 표기               | 의미                                         |
| ------------------ | -------------------------------------------- |
| `formula: <expr>`  | `@Formula` 계산 컬럼의 Mermaid 주석          |
| `[EmbeddableType]` | `@Embedded` 값 객체에서 flat으로 저장된 컬럼 |
| `discriminator`    | STI 구분자 컬럼                              |

## 참고 사항

### Single Table Inheritance (STI)

STI는 여러 엔티티 클래스가 하나의 DB 테이블을 공유하는 패턴으로, discriminator 컬럼으로 행을 구분합니다.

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

엔티티에 `discriminatorColumn`이 설정되어 있으면 `mikro-orm-markdown`이 자동으로 감지합니다. 서브클래스들은 물리적으로 하나의 테이블을 공유하지만, 다이어그램에서는 **각 클래스가 별도 박스**로 그려져 서브클래스마다 실제 컬럼 구성을 보여줍니다:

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

루트(`Animal`)는 공유 컬럼만 나열하고 discriminator(`type`)를 표시하며, 각 서브클래스(`Dog`)는 상속 컬럼을 반복한 뒤 자기 컬럼을 추가합니다.

생성된 Markdown 표에도 STI note가 함께 표시됩니다. 루트에는 `STI root — discriminator column: type`, 각 서브클래스에는 `Extends Animal (Single Table Inheritance, discriminator value: dog)` 같은 문구가 추가됩니다.

index, unique, check 제약조건도 컬럼과 같은 원칙을 따릅니다. 프로퍼티 이름을 가리키는 제약조건은 그 프로퍼티를 모두 가진 클래스에만 표시되므로, 서브클래스에만 있는 프로퍼티의 제약조건은 루트나 형제 서브클래스에 표시되지 않습니다. SQL `expression`으로만 작성한 제약조건은 루트와 모든 서브클래스에 표시됩니다. MikroORM이 어느 클래스에서 선언했는지 기록하지 않고, SQL 문자열을 분석하지도 않기 때문입니다.

## 문제 해결

**"엔티티가 발견되지 않았습니다" (No entities were discovered)**

MikroORM config가 엔티티를 0개 찾은 경우입니다. 보통 CLI가 config를 로드하는 방식과 엔티티 경로가 맞지 않아 발생합니다.

- `.ts` config를 사용 중이라면(CLI가 `tsx`를 자동으로 로드하고 기본적으로 `preferTs: true`를 적용합니다), `entitiesTs`가 TypeScript 소스 파일을 가리키는지 확인하세요.
- 빌드된 `.js` config를 사용 중이라면, `entities`가 **빌드 결과물**(예: `./dist/**/*.entity.js`)을 가리키고 빌드를 먼저 실행했는지 확인하세요.
- MikroORM은 TypeScript 모드에서는 `entitiesTs`를, 그 외에는 `entities`를 사용합니다. 폴더/파일 기반 discovery를 쓴다면 두 옵션을 모두 지정하세요.

**"Please provide either 'type' or 'entity' attribute"**

MikroORM이 metadata discovery 중 프로퍼티 타입을 해석하지 못한 경우입니다. CLI는 `.ts` config를 `tsx`로 로드하므로, 이 경로에서는 `emitDecoratorMetadata`를 켜는 것만으로는 해결되지 않습니다.

다음 중 하나로 해결하세요:

- `@Property({ type: 'string' })`, `@ManyToOne({ entity: () => User })`처럼 데코레이터 옵션을 명시합니다.
- `@mikro-orm/reflection`을 `@mikro-orm/core`와 정확히 같은 버전으로 설치해 CLI가 `TsMorphMetadataProvider`를 자동으로 사용하게 합니다.

**"Cannot find module '@/...'" (경로 alias)**

config나 엔티티에서 `tsconfig`의 경로 alias(예: `@/entities/user`)를 사용한다면, `tsx`가 올바른 `tsconfig.json`을 찾지 못했을 때 alias를 해석하지 못할 수 있습니다. config 파일을 `tsconfig.json`과 같은 프로젝트 루트에 두면 이 문제를 피할 수 있습니다. config가 다른 위치에 있다면 명시적으로 전달하세요:

```bash
mikro-orm-markdown --config ./packages/api/mikro-orm.config.ts --tsconfig ./packages/api/tsconfig.json
```

**JSDoc 태그가 누락되거나 `@hidden` 엔티티가 노출되는 경우**

엔티티가 컴파일된 JavaScript에서 discovery되고 있을 가능성이 큽니다. 빌드 도구는 `.js` 파일에서 주석을 제거할 수 있으므로, 설명과 `@namespace`, `@hidden`을 읽지 못할 수 있습니다.

가능하면 `.ts` config와 원본 소스 파일을 가리키는 `entitiesTs`를 사용하세요. 반드시 컴파일된 `.js`에서 실행해야 한다면 원본 TypeScript 소스를 함께 전달하세요:

```bash
mikro-orm-markdown --config ./dist/mikro-orm.config.js --src "src/**/*.entity.ts"
```

**STI 클래스에 선언하지 않은 제약조건이 표시되는 경우**

Single Table Inheritance에서는 모든 클래스가 테이블 하나를 공유합니다. MikroORM은 각 서브클래스의 클래스 단위 index, unique, check를 하나의 목록으로 합치며, 어느 클래스에서 선언했는지는 기록하지 않습니다.

- 프로퍼티 이름을 가리키는 제약조건(`@Index({ properties: ['breed'] })`)은 그 프로퍼티를 모두 가진 클래스에만 표시됩니다.
- SQL `expression`으로만 작성한 제약조건은 루트와 모든 서브클래스에 표시됩니다. SQL 문자열을 분석해 컬럼을 찾지 않기 때문입니다.

제약조건을 한 서브클래스의 섹션에만 표시하려면, 가능한 경우 `expression` 대신 `properties`로 선언하세요.

**서브클래스에만 있는 프로퍼티가 STI 루트와 다른 서브클래스에 표시되는 경우**

MikroORM v6와 7.1.5보다 낮은 v7에서는, 둘 이상의 서브클래스가 같은 이름으로 각각 선언한 프로퍼티가 루트의 프로퍼티로 전달됩니다. 그래서 그 프로퍼티가 루트와 모든 서브클래스에 표시됩니다. 컬럼, 관계선, 프로퍼티 단위 index·unique가 모두 해당합니다. MikroORM의 메타데이터에서 비롯된 문제이며, 루트가 실제로 선언한 프로퍼티와 구분할 수 없습니다. MikroORM v7.1.5 이상으로 올리면 해결됩니다.

**Config 파일 요구사항**

config 파일은 일반 설정 객체를 **default export** 해야 합니다.

```typescript
export default defineConfig({ ... }); // ✅
export const config = defineConfig({ ... }); // ❌ named export 미지원
export default async () => defineConfig({ ... }); // ❌ 함수/Promise 미지원
```

config를 비동기적으로 만들어야 한다면, 아래 프로그래밍 API를 사용하세요.

## 고급 사용법

### 프로그래밍 API

커스텀 빌드 스크립트에 통합하거나 출력 결과를 직접 가공해야 할 때 사용합니다:

```typescript
import { writeFile } from 'node:fs/promises';
import { generateMarkdown } from 'mikro-orm-markdown';
import ormConfig from './mikro-orm.config.js';

const markdown = await generateMarkdown({
  orm: ormConfig,
  title: 'My Database',
  description: 'MikroORM metadata에서 생성한 스키마 문서입니다.',
});

await writeFile('./ERD.md', markdown, 'utf-8');
```

프로그래밍 API 옵션:

| 옵션 | 설명 |
| ---- | ---- |
| `orm` | MikroORM options object입니다. 필수입니다. |
| `title` | H1 제목입니다. 기본값은 `Database Schema`입니다. |
| `description` | 제목 아래에 표시할 설명 문단입니다. CLI flag와 달리 쉘 quoting 제약 없이 문자열을 그대로 전달할 수 있습니다. |
| `src` | 원본 TypeScript 엔티티 소스 경로/glob입니다. `orm.entities`가 컴파일된 JavaScript를 discovery할 때만 필요합니다. |
| `onWarn` | 컴파일된 JavaScript에서 JSDoc을 읽지 못하는 상황 같은 non-fatal warning을 받을 callback입니다. 첫 번째 인자는 항상 일반 문자열 메시지입니다. 두 번째 파라미터를 선언한 callback은 긴 안내형 warning에서 `{ title, detail, impact, fix }` 구조의 객체를 추가로 받으며, `console.warn`처럼 가변 인자 로거를 그대로 전달한 경우에는 문자열만 받습니다. |
| `mermaid` | Mermaid 렌더링 옵션입니다. 아래 [Mermaid 렌더링 옵션](#mermaid-렌더링-옵션)을 참고하세요. |
| `erdColumnType` | `'generic'`(기본값) 또는 `'db'`입니다. ERD에 표시할 타입을 고릅니다: 일반 단어 또는 설정된 드라이버의 DB 컬럼 타입. 컬럼 표에는 영향이 없습니다. |
| `excludeColumns` | 모든 엔티티에서 생략할 DB 컬럼 이름 목록입니다 (예: `['created_at', 'updated_at']`). [컬럼 제외](#컬럼-제외)를 참고하세요. |

MikroORM config를 비동기적으로 만들어야 한다면 직접 resolve한 뒤 결과 options object를 전달하세요:

```typescript
const ormConfig = await createOrmConfig();
const markdown = await generateMarkdown({ orm: ormConfig });
```

### Mermaid 렌더링 옵션

기본적으로 mikro-orm-markdown은 Mermaid frontmatter config를 출력하지 않습니다. 이렇게 해야 각 Markdown 뷰어의 기본 Mermaid 렌더링 동작이 유지됩니다.

CLI에서 Mermaid 렌더링 옵션을 사용하려면:

```bash
mikro-orm-markdown --config ./mikro-orm.config.ts --mermaid-layout elk --mermaid-theme neutral
```

프로그래밍 API에서는:

```typescript
const markdown = await generateMarkdown({
  orm: ormConfig,
  mermaid: {
    layout: 'elk',
    theme: 'forest',
  },
});
```

layout 또는 theme을 지정하면 각 `erDiagram` 펜스 앞에 YAML frontmatter 블록이 삽입됩니다:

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

**사용 가능한 layout 값:**

| 값 | 설명 |
| -- | ---- |
| `dagre` | Mermaid 기본 레이아웃 엔진. |
| `elk` | 대체 레이아웃 엔진. 엔티티가 많거나 관계선이 복잡한 ERD에서 선 라우팅을 개선할 수 있습니다. |
| `elk.stress` | ELK stress 레이아웃 변형. Mermaid 버전과 뷰어에 따라 지원 여부가 다릅니다. |

**사용 가능한 theme 값:** `default`, `neutral`, `dark`, `forest`, `base`.

> `elk`와 theme 지원 여부는 뷰어마다 다릅니다. `--mermaid-layout`이나 `--mermaid-theme`을 지정하지 않으면 frontmatter는 출력되지 않습니다.

## 라이선스

MIT
