---
title: 컬럼 타입
description: 컬럼 타입을 정해진 일반 단어로 표시하는 방식을 설명합니다.
---

인식된 컬럼 타입은 ERD와 컬럼 표 모두에서 11개의 일반 단어 중 하나로 표시됩니다. 그래서 같은 엔티티는 PostgreSQL, MySQL, MariaDB, SQLite 어디에서나 똑같이 표시됩니다.

| 단어 | 선언한 타입 |
|---|---|
| `string` | `string`, `text`, `varchar`, `char`, `citext`, `inet`, `xml`, `enum` 등 |
| `uuid` | `uuid` |
| `integer` | `number`, `integer`, `int`, `smallint`, `bigint`, `serial` 등 |
| `float` | `float`, `double`, `double precision`, `real` |
| `decimal` | `decimal`, `numeric`, `money` |
| `boolean` | `boolean`, `bool`, `tinyint(1)` |
| `datetime` | `Date`, `datetime`, `timestamp`, `timestamptz` |
| `date` | `date` |
| `time` | `time`, `timetz` |
| `json` | `json`, `jsonb` |
| `binary` | `blob`, `bytea`, `binary`, `varbinary`, `Buffer`, `Uint8Array` |

## 매칭 방식

- 이름은 대소문자를 구분하지 않고 비교하며, 길이와 정밀도는 무시합니다. `VARCHAR(255)`는 `string`으로, `numeric(10,2)`는 `decimal`로 표시됩니다.
- 대소문자를 구분하는 경우는 `Date` 하나입니다. JavaScript의 `Date` 프로퍼티는 날짜와 시간을 함께 담으므로 `datetime`으로 표시되고, SQL 타입 `date`는 `date`로 표시됩니다.
- 단어는 DB 컬럼 타입(`columnType`)이 아니라 엔티티 타입(`type`)에서 정해집니다. `columnType: 'real'`로 float 컬럼을 지정한 `number` 프로퍼티도 `integer`로 표시됩니다. 컬럼 표에는 DB 컬럼 타입도 함께 표시됩니다. [DB 컬럼 타입](#db-컬럼-타입)을 참고하세요.
- 배열은 `[]`를 그대로 두고 요소 타입만 같은 방식으로 매칭합니다. `number[]`는 `integer[]`로, `varchar(20)[]`는 `string[]`로, `number[][]`는 `integer[][]`로 표시됩니다. PostgreSQL의 배열 크기는 표시하지 않습니다. 그래서 `int[3]`는 `integer[]`로 표시됩니다. SQL의 `ARRAY` 키워드는 지원하지 않습니다. `integer ARRAY`는 선언한 그대로 표시됩니다.
- MikroORM이 요소 타입을 기록하지 않는 배열은 `array`라는 한 단어로 표시됩니다. `type: 'array'`로 선언한 프로퍼티, `defineEntity()`에서 `.array()`로 만든 프로퍼티, 그리고 JavaScript로 컴파일된 엔티티처럼 `ts-morph` 없이 읽은 엔티티에서 `type` 옵션이 없는 배열 프로퍼티가 해당합니다. 그래서 한 문서에 `array`와 `integer[]`가 함께 나올 수 있습니다.
- 일반 단어가 없는 타입은 선언한 그대로 표시됩니다. `interval`, `geometry`, `tsvector`, 그리고 `PointType` 같은 커스텀 타입이 해당합니다. `Status[]`처럼 이런 타입의 배열도 마찬가지입니다.
- TypeScript의 `readonly`는 어떤 타입에서도 표시하지 않습니다. `readonly number[]`는 `integer[]`로, `readonly Status[]`는 `Status[]`로 표시됩니다.

## DB 컬럼 타입
단어만으로는 DB에 실제로 저장되는 타입을 알 수 없습니다. `@Property({ columnType: 'citext' })`와 `varchar(255)`는 모두 `string`으로 표시됩니다. 그래서 컬럼 표에는 설정된 드라이버의 DB 컬럼 타입이 괄호로 덧붙습니다. MikroORM이 discovery 중에 계산한 값이므로 DB 연결이 필요하지 않습니다.
| 컬럼 | Type (PostgreSQL) |
|---|---|
| name | `string (varchar(255))` |
| email | `string (citext)` |
| id | `integer (serial)` |
| price | `decimal (numeric(10,2))` |
| meta | `json (jsonb)` |
| created_at | `datetime (timestamptz)` |
| scores | `integer[] (text[])` |
- 단어는 모든 드라이버에서 같고, 괄호 안의 부분만 드라이버에 따라 달라집니다.
- DB 타입이 단어와 같으면(대소문자 무시) 괄호는 생략됩니다. MySQL의 `datetime`은 `datetime`으로 표시됩니다.
- 외래 키 컬럼에는 참조 대상 엔티티가 아니라 FK 프로퍼티 자체의 타입이 표시됩니다. `serial` 기본 키를 참조하는 컬럼은 `int`로 저장됩니다.
- `@Formula` 컬럼은 실제 컬럼이 없으므로 일반 단어만 표시됩니다.
- 배열 컬럼은 요소 타입과 상관없이 PostgreSQL에서는 `text[]`, MySQL, MariaDB, SQLite에서는 `text`로 표시됩니다. MikroORM이 배열을 문자열로 저장하기 때문입니다. 다른 타입으로 저장하려면 `columnType`을 지정하세요. PostgreSQL에서 `columnType: 'int[]'`를 지정하면 `integer[] (int[])`로 표시됩니다. PostgreSQL에서는 `columnType` 없이도 다른 타입으로 저장되는 선언이 두 가지 있습니다. 네이티브 enum 배열(`nativeEnumName: 'doc_status'`)은 `doc_status[]`로, `p.integer().array()`처럼 요소 타입을 정한 `defineEntity()` 프로퍼티는 `int[]`로 표시됩니다.
### ERD에 DB 타입 표시
ERD에는 기본적으로 일반 단어가 표시됩니다. 대신 DB 컬럼 타입을 그리려면 `erdColumnType: 'db'`(CLI: `--erd-column-type db`)를 설정하세요. ERD에는 두 타입이 함께 표시되지 않고 하나만 표시되며, 컬럼 표에는 영향이 없습니다.
```bash
mikro-orm-markdown --config ./mikro-orm.config.ts --erd-column-type db
```
옵션을 지정하지 않으면 출력은 바뀌지 않습니다. `db` 모드에서는 ERD가 드라이버를 따릅니다. 같은 문자열 컬럼이 PostgreSQL과 MySQL에서는 `varchar(255)`, SQLite에서는 `text`로 표시됩니다.
MySQL과 MariaDB의 enum은 따옴표 없이 표시됩니다. `enum('active','banned')`는 `enum(active,banned)`가 됩니다. DB 타입이 없는 컬럼은 일반 단어를 그대로 유지합니다.
`varchar(255)`, `timestamptz`, `text[]`는 확인한 모든 Mermaid 버전(10.9까지)에서 그려집니다. 쉼표(`numeric(10,2)`, `enum(a,b)`)나 공백(`double precision`)이 있는 타입은 [아래](#선언한-그대로-표시되는-타입과-erd) 설명처럼 Mermaid 11.16 이상이 필요합니다.
## 선언한 그대로 표시되는 타입과 ERD

ERD는 이런 타입을 컬럼 표와 같은 글자로 그립니다. Mermaid 원본에서만 두 가지가 다릅니다.

- 영문, 숫자, `_ - [ ] ( ) . ,` 이외의 글자가 있거나 영문 또는 `_`로 시작하지 않는 타입은 백틱으로 감쌉니다. Mermaid가 다른 뜻으로 읽는 타입도 감쌉니다. `pk`, `fk`, `uk`라는 단어로 시작하는 타입과, `_x_`처럼 밑줄이 강조 표시로 그려지는 타입이 해당합니다.
- 백틱 안에서 `<`, `>`, `#`, `*`처럼 Mermaid가 서식 기호로 읽는 글자는 `#lt;` 같은 Mermaid 엔티티 코드로 씁니다.

| 선언 | Mermaid 원본 | 그림 |
|---|---|---|
| `Status[]` | `Status[]` | `Status[]` |
| `geometry(Point,4326)` | `geometry(Point,4326)` | `geometry(Point,4326)` |
| `bit varying(8)` | `` `bit varying(8)` `` | `bit varying(8)` |
| `'draft' \| 'published'` (TypeScript 유니언) | `` `"draft" \| "published"` `` | `"draft" \| "published"` |
| `Map<string, number>` | `` `Map#lt;string, number#gt;` `` | `Map<string, number>` |

Mermaid는 11.16부터 컬럼 타입의 쉼표와 점, 그리고 백틱으로 감싼 타입을 받습니다. 그보다 오래된 Mermaid로 그리는 도구는 이런 타입이 들어간 다이어그램을 그리지 못합니다. GitHub에서는 모두 그려집니다.

## 타입과 이름이 같은 커스텀 타입

타입은 이름만으로 비교합니다. 그래서 커스텀 타입 클래스의 이름이 인식되는 타입 이름과 같으면(대소문자 무시), 클래스 이름 대신 그 타입의 단어로 표시됩니다:

| 커스텀 타입 클래스 | 표시 결과 |
|---|---|
| `Money` | `decimal` |
| `Time` | `time` |
| `Xml` | `string` |
| `MoneyType` | `MoneyType` |

클래스 이름을 그대로 표시하려면 `MoneyType`처럼 타입 이름과 겹치지 않는 이름을 사용하세요.
