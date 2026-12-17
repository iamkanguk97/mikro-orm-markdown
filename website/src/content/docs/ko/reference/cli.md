---
title: CLI 옵션
description: mikro-orm-markdown의 모든 커맨드라인 옵션입니다.
---

```bash
mikro-orm-markdown --config ./mikro-orm.config.ts [options]
```

| 옵션 | 기본값 | 설명 |
| --- | --- | --- |
| `-c, --config <path>` | _(필수)_ | MikroORM 설정 파일 경로 |
| `-o, --out <path>` | `./ERD.md` | 출력 Markdown 파일 경로 |
| `-t, --title <string>` | `Database Schema` | 문서 H1 제목 |
| `-d, --description <string>` | — | 제목 아래에 표시할 설명 문단 (선택) |
| `--tsconfig <path>` | — | `.ts` config 로드 시 사용할 `tsconfig.json`; 기본값은 config 파일 근처의 가장 가까운 파일 |
| `--src <paths...>` | — | 원본 TypeScript 엔티티 소스 경로/glob; MikroORM이 컴파일된 JavaScript에서 엔티티를 discovery할 때만 필요. [컴파일된 JavaScript 빌드](/mikro-orm-markdown/ko/guides/compiled-js/) 참고. |
| `--exclude-columns <names...>` | — | 모든 엔티티에서 생략할 DB 컬럼 이름. [컬럼 제외](/mikro-orm-markdown/ko/guides/exclude-columns/) 참고. |
| `--erd-column-type <type>` | `generic` | ERD에 표시할 타입: `generic`(일반 단어) 또는 `db`(설정된 드라이버의 DB 컬럼 타입). [컬럼 타입](/mikro-orm-markdown/ko/guides/column-types/#db-컬럼-타입)을 참고하세요. |
| `--mermaid-layout <layout>` | — | Mermaid 레이아웃 엔진 (`dagre` \| `elk` \| `elk.stress`). 생략하면 뷰어 기본값 사용. |
| `--mermaid-theme <theme>` | — | Mermaid 테마 (`default` \| `neutral` \| `dark` \| `forest` \| `base`). 생략하면 뷰어 기본값 사용. |

:::tip
설명이 길거나 여러 줄이라면 CLI 대신 [프로그래밍 API](/mikro-orm-markdown/ko/reference/api/)를 사용하세요 — 쉘 인용 부호 제약 없이 문자열을 그대로 전달할 수 있습니다.
:::

## Config 파일 요구사항

config 파일은 일반 설정 객체를 **default export** 해야 합니다:

```ts
export default defineConfig({ ... }); // ✅
export const config = defineConfig({ ... }); // ❌ named export not supported
export default async () => defineConfig({ ... }); // ❌ functions/Promises not supported
```

config를 비동기적으로 만들어야 한다면 [프로그래밍 API](/mikro-orm-markdown/ko/reference/api/)를 사용하세요.

## CI에서 ERD.md가 최신인지 검사하기

검사 전용 플래그는 없습니다. CI에서 문서를 다시 생성한 뒤 `git`으로 커밋된 파일과 비교하세요:

```bash
mikro-orm-markdown --config ./mikro-orm.config.ts && git diff --exit-code HEAD -- ERD.md
```

`&&`는 생성이 성공했을 때만 비교를 실행합니다. 그래서 생성이 실패하면 예전 파일을 비교하지 않고 job이 실패합니다.

다시 생성한 파일이 커밋된 파일과 다르면 `git diff --exit-code`가 차이를 출력하고 `1`로 종료하므로 job이 실패합니다. `HEAD`를 붙이면 마지막 커밋과 비교하므로, 앞 단계에서 이 파일을 `git add` 했더라도 검사가 그대로 동작합니다.

:::note
`ERD.md`가 이미 커밋되어 있어야 합니다. `git diff`는 추적되지 않는 파일을 무시하므로, 한 번도 커밋되지 않은 파일은 이 검사를 통과합니다.
:::
