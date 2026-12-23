import { describe, expect, it } from 'vitest';
import type { DocumentModel, NamespaceGroup } from '../../src/model/build.js';
import type { ColumnModel } from '../../src/model/types.js';
import { renderMarkdown } from '../../src/render/markdown.js';
import { getFixtureMarkdown } from '../helpers/pipeline.js';

describe('renderMarkdown — structure', () => {
  it('starts with H1 title', async () => {
    const md = await getFixtureMarkdown();
    expect(md.startsWith('# Test DB')).toBe(true);
  });

  it('contains H2 sections for each namespace group', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('## Blog');
    expect(md).toContain('## Animals');
    expect(md).toContain('## Shop');
  });

  it('each section has a mermaid code fence', async () => {
    const md = await getFixtureMarkdown();
    const fenceCount = (md.match(/```mermaid/g) ?? []).length;
    // Blog + Animals + Shop = 3 sections, each with a Mermaid block
    expect(fenceCount).toBeGreaterThanOrEqual(3);
  });

  it('each section has H3 entity headings', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('### Author');
    expect(md).toContain('### Post');
    expect(md).toContain('### Tag');
  });
});

describe('renderMarkdown — table of contents', () => {
  it('renders a Contents section linking each namespace', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('## Contents');
    expect(md).toContain('- [Animals](#animals)');
    expect(md).toContain('- [Blog](#blog)');
    expect(md).toContain('- [Shop](#shop)');
  });

  it('places the Contents section before the first namespace section', async () => {
    const md = await getFixtureMarkdown();
    expect(md.indexOf('## Contents')).toBeLessThan(md.indexOf('## Blog'));
  });

  it('omits the Contents section when there is only one group', () => {
    const docModel: DocumentModel = {
      title: 'Single',
      groups: [{ name: 'default', erdEntities: [], erdRelations: [], textEntities: [] }],
    };
    expect(renderMarkdown(docModel)).not.toContain('## Contents');
  });

  it('builds a Unicode-aware anchor matching the heading for a non-ASCII namespace', () => {
    const docModel: DocumentModel = {
      title: 'Multi',
      groups: [
        { name: '동물', erdEntities: [], erdRelations: [], textEntities: [] },
        { name: 'Animals', erdEntities: [], erdRelations: [], textEntities: [] },
      ],
    };
    const md = renderMarkdown(docModel);
    // The TOC anchor must equal GitHub's anchor for the rendered "## 동물" heading;
    // an ASCII-only slug would have stripped the Korean letters into an empty "#".
    expect(md).toContain('## 동물');
    expect(md).toContain('- [동물](#동물)');
  });

  it('escapes brackets in TOC link labels so an unbalanced bracket cannot break the link', () => {
    const docModel: DocumentModel = {
      title: 'Multi',
      groups: [
        { name: 'Archived]', erdEntities: [], erdRelations: [], textEntities: [] },
        { name: 'Animals', erdEntities: [], erdRelations: [], textEntities: [] },
      ],
    };
    const md = renderMarkdown(docModel);
    // The ] is backslash-escaped so it does not close the label early.
    expect(md).toContain('- [Archived\\]](#archived)');
  });

  it('uses GitHub duplicate suffixes when heading anchors collide', () => {
    const docModel: DocumentModel = {
      title: 'API',
      groups: [
        { name: 'API', erdEntities: [], erdRelations: [], textEntities: [] },
        { name: 'api', erdEntities: [], erdRelations: [], textEntities: [] },
      ],
    };

    const md = renderMarkdown(docModel);

    expect(md).toContain('- [API](#api-1)');
    expect(md).toContain('- [api](#api-2)');
  });

  describe('when a namespace name equals an earlier suffixed anchor', () => {
    function groupWithEntity(name: string, className: string): NamespaceGroup {
      return {
        name,
        erdEntities: [],
        erdRelations: [],
        textEntities: [
          {
            model: { className, tableName: className.toLowerCase(), columns: [], constraints: [] },
            jsDoc: undefined,
            propDocs: new Map(),
          },
        ],
      };
    }

    it('skips the anchor already taken by the suffixed entity heading', () => {
      // Headings: ## Foo (foo), ### Foo (foo-1), ## Foo-1 → GitHub gives foo-1-1.
      const docModel: DocumentModel = {
        title: 'Collisions',
        groups: [groupWithEntity('Foo', 'Foo'), groupWithEntity('Foo-1', 'Bar')],
      };

      expect(renderMarkdown(docModel)).toContain('- [Foo-1](#foo-1-1)');
    });

    it('increments the suffix on the original name instead of chaining suffixes', () => {
      const docModel: DocumentModel = {
        title: 'Collisions',
        groups: [groupWithEntity('Foo', 'Foo'), groupWithEntity('Foo-1', 'Bar'), groupWithEntity('foo-1', 'Baz')],
      };

      const md = renderMarkdown(docModel);

      expect(md).toContain('- [Foo-1](#foo-1-1)');
      expect(md).toContain('- [foo-1](#foo-1-2)');
    });
  });
});

describe('renderMarkdown — entity descriptions', () => {
  it('Author description appears as blockquote', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('> 글 작성자');
  });

  it('Post description appears as blockquote', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('> 블로그 게시글');
  });

  it('shows the actual DB table name for each entity (M3)', async () => {
    const md = await getFixtureMarkdown();
    // Author maps to the `author` table via the default naming strategy.
    expect(md).toContain('*Table: `author`*');
  });

  it('shows the STI child discriminator value on the Extends note (L1)', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('Extends `Animal` (Single Table Inheritance, discriminator value: `dog`)');
  });

  it('shows the Extends note without a discriminator value for an abstract class inside an STI family', () => {
    const md = renderMarkdown({
      title: 'STI',
      groups: [
        {
          name: 'default',
          erdEntities: [],
          erdRelations: [],
          textEntities: [
            {
              model: {
                className: 'OwnedVehicle',
                tableName: 'vehicle',
                columns: [],
                constraints: [],
                extendsEntity: 'Vehicle',
              },
              jsDoc: undefined,
              propDocs: new Map(),
            },
          ],
        },
      ],
    });

    expect(md).toContain('*Table: `vehicle`*\n\n*Extends `Vehicle` (Single Table Inheritance)*');
  });

  describe('table comment fallback', () => {
    /** A one-entity document; `description` is the class-level JSDoc description, if any. */
    function renderAccount(options: { comment?: string; jsDoc?: { description?: string } }): string {
      const docModel: DocumentModel = {
        title: 'Comments',
        groups: [
          {
            name: 'default',
            erdEntities: [],
            erdRelations: [],
            textEntities: [
              {
                model: {
                  className: 'Account',
                  tableName: 'account',
                  columns: [],
                  constraints: [],
                  ...(options.comment !== undefined && { comment: options.comment }),
                },
                jsDoc:
                  options.jsDoc === undefined
                    ? undefined
                    : { ...options.jsDoc, namespaces: [], erdNamespaces: [], describeNamespaces: [], hidden: false },
                propDocs: new Map(),
              },
            ],
          },
        ],
      };
      return renderMarkdown(docModel);
    }

    it('uses the @Entity({ comment }) table comment when the entity has no JSDoc', () => {
      const md = renderAccount({ comment: 'Each row represents a customer account' });
      expect(md).toContain('*Table: `account`*\n\n> Each row represents a customer account');
    });

    it('uses the table comment when JSDoc exists but carries only tags, no description', () => {
      const md = renderAccount({ comment: 'Each row represents a customer account', jsDoc: {} });
      expect(md).toContain('> Each row represents a customer account');
    });

    it('prefers the class-level JSDoc description over the table comment', () => {
      const md = renderAccount({ comment: 'DDL table comment', jsDoc: { description: 'JSDoc description' } });
      expect(md).toContain('> JSDoc description');
      expect(md).not.toContain('DDL table comment');
    });

    it('renders no description blockquote when there is neither JSDoc nor a table comment', () => {
      const md = renderAccount({});
      expect(md).not.toMatch(/^> /m);
    });

    it('ignores an empty table comment', () => {
      const md = renderAccount({ comment: '' });
      expect(md).not.toMatch(/^>/m);
    });

    it('escapes a multiline table comment as a blockquote like a JSDoc description', () => {
      const md = renderAccount({ comment: 'First | line\n# not heading' });
      expect(md).toContain('> First \\| line\n> \\# not heading');
    });
  });

  it('preserves line breaks in a multiline document description (L6)', () => {
    const docModel: DocumentModel = {
      title: 'Multiline',
      description: 'First line.\nSecond line.',
      groups: [],
    };
    const md = renderMarkdown(docModel);
    // The newline is kept as a markdown hard break (two trailing spaces), not
    // collapsed to a single space.
    expect(md).toContain('First line.  \nSecond line.');
  });
});

describe('renderMarkdown — column table', () => {
  it('column table header is present under Author', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('| Column | Type | Key | Nullable | Description |');
  });

  it('Author id column appears with PK key', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('| id | integer | PK |');
  });

  it('Author email column appears with UK key', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('| email | string (text) | UK |');
  });

  it('Post author_id column appears with FK key showing TS property name', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('| author_id | integer | FK (author) |');
  });

  it('normalizes parameterized SQL types to generic types in the table (H4)', async () => {
    const md = await getFixtureMarkdown();
    // The Author.nickname column is declared as varchar(255); normalizeType maps it to 'string'.
    expect(md).toContain('| nickname | string (text) |');
    const tableRow = md.split('\n').find((line) => line.startsWith('| nickname |'));
    expect(tableRow).not.toContain('varchar_255_');
  });

  it('shows the same generic type words in the table as in the ERD', () => {
    const column = (fieldName: string, type: string, isPrimary = false): ColumnModel => ({
      propName: fieldName,
      fieldName,
      type,
      isPrimary,
      isForeignKey: false,
      isUnique: false,
      isNullable: false,
    });
    const model = {
      className: 'Product',
      tableName: 'product',
      columns: [
        column('id', 'number', true),
        column('sku', 'uuid'),
        column('meta', 'JsonType'),
        column('price', 'DecimalType'),
        column('created_at', 'Date'),
        column('released_on', 'DateType'),
        column('tags', 'string[]'),
        column('location', 'geometry'),
      ],
      constraints: [],
    };
    const entity = { model, jsDoc: undefined, propDocs: new Map() };
    const docModel: DocumentModel = {
      title: 'Generic types',
      groups: [
        {
          name: 'default',
          erdEntities: [entity],
          erdRelations: [],
          textEntities: [entity],
        },
      ],
    };

    const md = renderMarkdown(docModel);

    expect(md).toContain('    integer id PK\n');
    expect(md).toContain('| id | integer | PK |');
    expect(md).toContain('    uuid sku\n');
    expect(md).toContain('| sku | uuid |');
    expect(md).toContain('    json meta\n');
    expect(md).toContain('| meta | json |');
    expect(md).toContain('    decimal price\n');
    expect(md).toContain('| price | decimal |');
    expect(md).toContain('    datetime created_at\n');
    expect(md).toContain('| created_at | datetime |');
    expect(md).toContain('    date released_on\n');
    expect(md).toContain('| released_on | date |');
    expect(md).toContain('    geometry location\n');
    expect(md).toContain('| location | geometry |');
  });

  it('keeps the original spelling of a pass-through type in the table', () => {
    const docModel: DocumentModel = {
      title: 'Pass-through',
      groups: [
        {
          name: 'default',
          erdEntities: [],
          erdRelations: [],
          textEntities: [
            {
              model: {
                className: 'Article',
                tableName: 'article',
                columns: [
                  {
                    propName: 'tags',
                    fieldName: 'tags',
                    type: 'string[]',
                    isPrimary: false,
                    isForeignKey: false,
                    isUnique: false,
                    isNullable: false,
                  },
                ],
                constraints: [],
              },
              jsDoc: undefined,
              propDocs: new Map(),
            },
          ],
        },
      ],
    };

    // The brackets are backslash-escaped for Markdown, so the cell reads "string[]"
    // when rendered, the same spelling the Mermaid type slot shows.
    const row = renderMarkdown(docModel)
      .split('\n')
      .find((line) => line.startsWith('| tags |'));
    expect(row).toBe('| tags | string\\[\\] |  |  |  |');
  });

  it('property JSDoc description appears in column table', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('| name | string (text) |  |  | 작성자 이름 |');
  });

  it('shows an STI parent property description in every child table', async () => {
    const md = await getFixtureMarkdown();
    const animals = extractSection(md, 'Animals');

    expect(extractEntitySection(animals, 'Dog')).toContain('| name | string (text) |  |  | Display name. |');
    expect(extractEntitySection(animals, 'Cat')).toContain('| name | string (text) |  |  | Display name. |');
  });

  it('falls back to @Property({ comment }) when a column has no JSDoc', async () => {
    const md = await getFixtureMarkdown();
    // Customer.name has no JSDoc, only a comment
    expect(md).toContain('| name | string (text) |  |  | 고객 이름 |');
  });

  it('JSDoc description wins over @Property({ comment }) when both exist', async () => {
    const md = await getFixtureMarkdown();
    // Post.body has both a JSDoc comment and a DDL comment — JSDoc must win
    expect(md).toContain('게시글 본문');
    expect(md).not.toContain('DB 본문 코멘트');
  });

  it('nullable column shows Y in Nullable cell', async () => {
    const md = await getFixtureMarkdown();
    // Post.body is nullable
    expect(md).toContain('| body | string (text) |  | Y |');
  });

  it('non-nullable column has empty Nullable cell', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('| id | integer | PK |  |');
  });
});

describe('renderMarkdown — MikroORM specific columns', () => {
  it('formula column is listed in the Computed columns section', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('**Computed columns:**');
    expect(md).toContain('`LENGTH(name)`');
  });

  it('renders an empty/unresolved formula as just the column name (no broken code span)', () => {
    const docModel: DocumentModel = {
      title: 'Computed',
      groups: [
        {
          name: 'default',
          erdEntities: [],
          erdRelations: [],
          textEntities: [
            {
              model: {
                className: 'Widget',
                tableName: 'widget',
                columns: [
                  {
                    propName: 'computed',
                    fieldName: 'computed',
                    type: 'integer',
                    isPrimary: false,
                    isForeignKey: false,
                    isUnique: false,
                    isNullable: false,
                    formula: '',
                  },
                ],
                constraints: [],
              },
              jsDoc: undefined,
              propDocs: new Map(),
            },
          ],
        },
      ],
    };

    const md = renderMarkdown(docModel);
    expect(md).toContain('**Computed columns:**');
    expect(md).toContain('- `computed`');
    // The empty expression must not produce a "`computed`: ``" broken inline-code span.
    expect(md).not.toContain('`computed`:');
  });

  it('lists @Enum allowed values in the description (M5)', () => {
    const docModel: DocumentModel = {
      title: 'Enum',
      groups: [
        {
          name: 'default',
          erdEntities: [],
          erdRelations: [],
          textEntities: [
            {
              model: {
                className: 'Account',
                tableName: 'account',
                columns: [
                  {
                    propName: 'status',
                    fieldName: 'status',
                    type: 'string',
                    isPrimary: false,
                    isForeignKey: false,
                    isUnique: false,
                    isNullable: false,
                    enumItems: ['active', 'banned'],
                  },
                ],
                constraints: [],
              },
              jsDoc: undefined,
              propDocs: new Map(),
            },
          ],
        },
      ],
    };

    const md = renderMarkdown(docModel);
    expect(md).toContain('One of: active, banned');
  });

  it('embedded columns show [Address] in Key column', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('[Address]');
  });

  it('embedded column falls back to the @Embeddable class JSDoc for its Description', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('| address_street | string (text) | \\[Address\\] |  | 도로명 주소. |');
  });

  it('discriminator column shows "discriminator" in Key column', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('| type | string (text) | discriminator |');
  });

  it('STI root has discriminator column note', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('STI root — discriminator column: `type`');
  });

  it('STI child has extends note', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('Extends `Animal` (Single Table Inheritance');
  });
});

describe('renderMarkdown — constraints', () => {
  it('Animal index constraint is rendered', async () => {
    const md = await getFixtureMarkdown();
    expect(md).toContain('**Constraints:**');
    expect(md).toContain('Index `animal_name_idx`: (name)');
  });

  it('renders resolved and unresolved expression indexes without empty column lists', () => {
    const docModel: DocumentModel = {
      title: 'Indexes',
      groups: [
        {
          name: 'default',
          erdEntities: [],
          erdRelations: [],
          textEntities: [
            {
              model: {
                className: 'Account',
                tableName: 'account',
                columns: [],
                constraints: [
                  {
                    type: 'index',
                    name: 'lower_email_idx',
                    properties: [],
                    expression: 'lower(email_address)',
                  },
                  {
                    type: 'index',
                    name: 'broken_email_idx',
                    properties: [],
                    isExpressionUnresolved: true,
                  },
                  { type: 'index', name: 'ordinary_email_idx', properties: ['email_address'] },
                ],
              },
              jsDoc: undefined,
              propDocs: new Map(),
            },
          ],
        },
      ],
    };

    const md = renderMarkdown(docModel);

    expect(md).toContain('- Index `lower_email_idx`: expression `lower(email_address)`');
    expect(md).toContain('- Index `broken_email_idx`: expression `<unresolved expression>`');
    expect(md).toContain('- Index `ordinary_email_idx`: (email_address)');
    expect(md).not.toContain('Index `lower_email_idx`: ()');
    expect(md).not.toContain('Index `broken_email_idx`: ()');
  });

  it('renders partial-index predicates separately and escapes them as inline code', () => {
    const docModel: DocumentModel = {
      title: 'Partial indexes',
      groups: [
        {
          name: 'default',
          erdEntities: [],
          erdRelations: [],
          textEntities: [
            {
              model: {
                className: 'Account',
                tableName: 'account',
                columns: [],
                constraints: [
                  { type: 'index', name: 'email_idx', properties: ['email_address'] },
                  {
                    type: 'index',
                    name: 'partial_email_idx',
                    properties: ['email_address'],
                    predicate: 'status = `active` AND deleted_at IS NULL',
                  },
                  {
                    type: 'index',
                    name: 'lower_email_idx',
                    properties: [],
                    expression: 'lower(email_address)',
                    predicate: 'deleted_at IS NULL',
                  },
                ],
              },
              jsDoc: undefined,
              propDocs: new Map(),
            },
          ],
        },
      ],
    };

    const md = renderMarkdown(docModel);

    expect(md).toContain('- Index `email_idx`: (email_address)');
    expect(md).toContain(
      '- Index `partial_email_idx`: (email_address) where ``status = `active` AND deleted_at IS NULL``'
    );
    expect(md).toContain('- Index `lower_email_idx`: expression `lower(email_address)` where `deleted_at IS NULL`');
  });
});

describe('renderMarkdown — namespace isolation', () => {
  it('Blog Mermaid block contains Author entity', async () => {
    const md = await getFixtureMarkdown();
    // Blog section's mermaid block should have Author
    const blogSection = extractSection(md, 'Blog');
    expect(blogSection).toContain('Author {');
  });

  it('Blog Mermaid block does NOT contain Animal entity', async () => {
    const md = await getFixtureMarkdown();
    const blogSection = extractSection(md, 'Blog');
    // Animal belongs to Animals namespace, not Blog
    expect(blogSection).not.toContain('Animal {');
  });
});

describe('renderMarkdown — escaping', () => {
  it('escapes markdown syntax that would break headings, tables, and blockquotes', () => {
    const docModel: DocumentModel = {
      title: 'Unsafe | <Title>\nNext',
      description: 'Summary | <script> _raw_ [ref](https://example.com)\nsecond line',
      groups: [
        {
          name: 'Group | <A>\nNext',
          erdEntities: [],
          erdRelations: [],
          textEntities: [
            {
              model: {
                className: 'Entity | <One>\nNext',
                tableName: 'entity',
                columns: [
                  {
                    propName: 'name',
                    fieldName: 'name|raw',
                    type: 'string',
                    isPrimary: false,
                    isForeignKey: false,
                    isUnique: false,
                    isNullable: false,
                    comment: 'visible | internal\n<script>',
                  },
                  {
                    propName: 'score',
                    fieldName: 'score',
                    type: 'integer',
                    isPrimary: false,
                    isForeignKey: false,
                    isUnique: false,
                    isNullable: false,
                    formula: 'sum(`score` | 1)',
                  },
                ],
                discriminatorColumn: 'kind`type',
                constraints: [
                  {
                    type: 'check',
                    name: 'check`name',
                    properties: [],
                    expression: 'score > `min`',
                  },
                ],
              },
              jsDoc: {
                description: 'First | line\n# not heading',
                namespaces: [],
                erdNamespaces: [],
                describeNamespaces: [],
                hidden: false,
              },
              propDocs: new Map([
                [
                  'name',
                  { description: 'doc | desc _literal_ [ref](https://example.com)\n<b>raw</b>', atLeastOne: false },
                ],
              ]),
            },
          ],
        },
      ],
    };

    const md = renderMarkdown(docModel);

    expect(md).toContain('# Unsafe \\| &lt;Title&gt; Next');
    // Special chars stay escaped; the newline is preserved as a hard break (L6).
    expect(md).toContain('Summary \\| &lt;script&gt; \\_raw\\_ \\[ref\\](https://example.com)  \nsecond line');
    expect(md).toContain('## Group \\| &lt;A&gt; Next');
    expect(md).toContain('### Entity \\| &lt;One&gt; Next');
    expect(md).toContain('> First \\| line\n> \\# not heading');
    expect(md).toContain(
      '| name\\|raw | string |  |  | doc \\| desc \\_literal\\_ \\[ref\\](https://example.com)<br>&lt;b&gt;raw&lt;/b&gt; |'
    );
    expect(md).toContain('| score | integer |  |  |  |');
    expect(md).toContain('- `score`: ``sum(`score` | 1)``');
    expect(md).toContain('*STI root — discriminator column: ``kind`type``*');
    expect(md).toContain('- Check ``check`name``: `` score > `min` ``');
  });

  it('escapes block-level list markers, thematic breaks, and strikethrough in descriptions', () => {
    const docModel: DocumentModel = {
      title: 'Schema',
      description: '- not a bullet\n1. not a step\n---\n~~not struck~~\nversion 1.2 - stable',
      groups: [
        {
          name: 'default',
          erdEntities: [],
          erdRelations: [],
          textEntities: [
            {
              model: {
                className: 'Note',
                tableName: 'note',
                columns: [
                  {
                    propName: 'body',
                    fieldName: 'body',
                    type: 'string',
                    isPrimary: false,
                    isForeignKey: false,
                    isUnique: false,
                    isNullable: false,
                  },
                ],
                constraints: [],
              },
              jsDoc: {
                description: '- hidden bullet\n2) not a step',
                namespaces: [],
                erdNamespaces: [],
                describeNamespaces: [],
                hidden: false,
              },
              propDocs: new Map([['body', { description: '- stays inline ~~gone~~', atLeastOne: false }]]),
            },
          ],
        },
      ],
    };

    const md = renderMarkdown(docModel);

    // Paragraph lines cannot start a list, horizontal rule, or strikethrough…
    expect(md).toContain('\\- not a bullet  \n1\\. not a step  \n\\---  \n\\~\\~not struck\\~\\~');
    // …while mid-line punctuation stays untouched.
    expect(md).toContain('version 1.2 - stable');
    expect(md).toContain('> \\- hidden bullet\n> 2\\) not a step');
    // Table cells are inline-only: block markers stay raw, strikethrough is escaped.
    expect(md).toContain('| body | string |  |  | - stays inline \\~\\~gone\\~\\~ |');
  });

  it('escapes equals-only setext underlines so descriptions cannot create headings', () => {
    // An unescaped `===` turns the line above it into an H1 that takes a heading
    // anchor, so a later "Foo" group's Contents link would jump to the description.
    const docModel: DocumentModel = {
      title: 'Schema',
      description: 'Foo\n===',
      groups: [
        {
          name: 'Foo',
          erdEntities: [],
          erdRelations: [],
          textEntities: [
            {
              model: { className: 'Note', tableName: 'note', columns: [], constraints: [] },
              jsDoc: {
                description: 'Bar\n  ===  ',
                namespaces: [],
                erdNamespaces: [],
                describeNamespaces: [],
                hidden: false,
              },
              propDocs: new Map(),
            },
          ],
        },
      ],
    };

    const md = renderMarkdown(docModel);

    expect(md).toContain('Foo  \n\\===');
    expect(md).toContain('> Bar\n> \\===');
  });
});

describe('renderMarkdown — composite keys', () => {
  it('shows a relation column that is both PK and FK', () => {
    const docModel: DocumentModel = {
      title: 'Composite Keys',
      groups: [
        {
          name: 'default',
          erdEntities: [],
          erdRelations: [],
          textEntities: [
            {
              model: {
                className: 'AuditLog',
                tableName: 'audit_log',
                columns: [
                  {
                    propName: 'tenant',
                    fieldName: 'tenant_region_code',
                    type: 'string',
                    isPrimary: true,
                    isForeignKey: true,
                    isUnique: false,
                    isNullable: false,
                  },
                ],
                constraints: [],
              },
              jsDoc: undefined,
              propDocs: new Map(),
            },
          ],
        },
      ],
    };

    expect(renderMarkdown(docModel)).toContain('| tenant_region_code | string | PK, FK (tenant) |  |  |');
  });

  it('shows both FK and UK markers for a unique FK column (owning 1:1)', () => {
    const docModel: DocumentModel = {
      title: 'Unique FK',
      groups: [
        {
          name: 'default',
          erdEntities: [],
          erdRelations: [],
          textEntities: [
            {
              model: {
                className: 'UserProfile',
                tableName: 'user_profile',
                columns: [
                  {
                    propName: 'user',
                    fieldName: 'user_id',
                    type: 'integer',
                    isPrimary: false,
                    isForeignKey: true,
                    isUnique: true,
                    isNullable: false,
                  },
                  {
                    propName: 'organization',
                    fieldName: 'organization_id',
                    type: 'integer',
                    isPrimary: false,
                    isForeignKey: true,
                    isUnique: false,
                    isNullable: false,
                  },
                ],
                constraints: [],
              },
              jsDoc: undefined,
              propDocs: new Map(),
            },
          ],
        },
      ],
    };

    const md = renderMarkdown(docModel);

    expect(md).toContain('| user_id | integer | FK (user), UK |  |  |');
    // A non-unique FK is unchanged.
    expect(md).toContain('| organization_id | integer | FK (organization) |  |  |');
  });
});

/** Extracts the content of a level-2 section (from ## heading to next ## or end). */
function extractSection(md: string, sectionName: string): string {
  const start = md.indexOf(`## ${sectionName}`);
  if (start === -1) {
    return '';
  }
  const nextSection = md.indexOf('\n## ', start + 1);
  return nextSection === -1 ? md.slice(start) : md.slice(start, nextSection);
}

/** Extracts one entity subsection (from ### heading to the next ### or end). */
function extractEntitySection(md: string, entityName: string): string {
  const start = md.indexOf(`### ${entityName}`);
  if (start === -1) {
    return '';
  }
  const nextEntity = md.indexOf('\n### ', start + 1);
  return nextEntity === -1 ? md.slice(start) : md.slice(start, nextEntity);
}

describe('renderMarkdown — DB column type', () => {
  function makeTypedColumn(fieldName: string, type: string, dbType?: string, isForeignKey = false): ColumnModel {
    return {
      propName: fieldName,
      fieldName,
      type,
      ...(dbType !== undefined && { dbType }),
      isPrimary: false,
      isForeignKey,
      isUnique: false,
      isNullable: false,
    };
  }
  const entity = {
    model: {
      className: 'Product',
      tableName: 'product',
      columns: [
        makeTypedColumn('name', 'varchar(255)', 'varchar(255)'),
        makeTypedColumn('email', 'string', 'citext'),
        makeTypedColumn('price', 'numeric(10,2)', 'numeric(10,2)'),
        makeTypedColumn('meta', 'JsonType', 'jsonb'),
        makeTypedColumn('created_at', 'Date', 'datetime'),
        makeTypedColumn('tags', 'string[]', 'text[]'),
        makeTypedColumn('scores', 'number[]', 'text[]'),
        makeTypedColumn('author_id', 'integer', 'int', true),
        makeTypedColumn('plain', 'string'),
      ],
      constraints: [],
    },
    jsDoc: undefined,
    propDocs: new Map(),
  };
  const docModel: DocumentModel = {
    title: 'DB types',
    groups: [{ name: 'default', erdEntities: [entity], erdRelations: [], textEntities: [entity] }],
  };

  it('appends the DB type in parentheses after the generic word', () => {
    const md = renderMarkdown(docModel);

    expect(md).toContain('| name | string (varchar(255)) |');
    expect(md).toContain('| email | string (citext) |');
    expect(md).toContain('| price | decimal (numeric(10,2)) |');
    expect(md).toContain('| meta | json (jsonb) |');
  });

  it('omits the parentheses when the DB type equals the generic word', () => {
    const md = renderMarkdown(docModel);

    expect(md).toContain('| created_at | datetime |');
    expect(md).toContain('| plain | string |');
  });

  it('escapes Markdown characters in the DB type of a pass-through type', () => {
    expect(renderMarkdown(docModel)).toContain('| tags | string\\[\\] (text\\[\\]) |');
  });

  it('shows the generic word of an array element before the DB type the array is stored in', () => {
    expect(renderMarkdown(docModel)).toContain('| scores | integer\\[\\] (text\\[\\]) |');
  });

  it('shows the FK column type from the FK column itself', () => {
    expect(renderMarkdown(docModel)).toContain('| author_id | integer (int) |');
  });

  it('is not changed by the ERD column type option', () => {
    const generic = renderMarkdown(docModel, undefined, 'generic');
    const db = renderMarkdown(docModel, undefined, 'db');
    const table = (md: string): string => md.slice(md.indexOf('### Product'));

    expect(table(db)).toBe(table(generic));
    expect(generic).toContain('    string name\n');
    expect(db).toContain('    varchar(255) name\n');
    expect(db).toContain('    citext email\n');
    expect(db).toContain('    jsonb meta\n');
  });
});
