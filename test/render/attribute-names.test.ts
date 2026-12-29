import { describe, expect, it } from 'vitest';
import type { ColumnModel, DiagramModel } from '../../src/model/types.js';
import { renderErDiagram } from '../../src/render/mermaid.js';
import { parseMermaidErSnapshot } from './mermaid-parser.js';

function makeColumn(fieldName: string): ColumnModel {
  return {
    propName: fieldName,
    fieldName,
    type: 'string',
    isPrimary: false,
    isForeignKey: false,
    isUnique: false,
    isNullable: false,
  };
}

function renderNames(fieldNames: string[]): string {
  const model: DiagramModel = {
    entities: [
      {
        className: 'Sample',
        tableName: 'sample',
        columns: fieldNames.map(makeColumn),
        constraints: [],
      },
    ],
    relations: [],
  };
  return renderErDiagram(model);
}

/** Mermaid keeps entity codes such as `#35;` in the parsed model; drawing turns them back into characters. */
function decodeEntityCodes(text: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>' };
  return text.replace(/&(?:#(\d+)|([a-z]+));/g, (match, code: string | undefined, name: string | undefined) =>
    code !== undefined ? String.fromCodePoint(Number(code)) : ((name !== undefined ? named[name] : undefined) ?? match)
  );
}

async function parsedNames(fieldNames: string[]): Promise<string[]> {
  const snapshot = await parseMermaidErSnapshot(renderNames(fieldNames));
  return (snapshot.entities[0]?.attributes ?? []).map(decodeEntityCodes);
}

describe('erDiagram attribute names (#194)', () => {
  it('writes a column named pk, fk or uk so the diagram still parses', async () => {
    const names = ['pk', 'fk', 'UK', 'pk-1', 'Pk.x'];

    expect(renderNames(names).split('\n').slice(2, 7)).toEqual(names.map((name) => '    string `' + name + '`'));
    expect(await parsedNames(names)).toEqual(names);
  });

  it('keeps non-ASCII column names and names with symbols distinct and as declared', async () => {
    const names = ['이름', '나이', '주소', 'user-id', 'user_id', 'first name', 'profile$value', 'a.b', '1st', '-x'];

    expect(await parsedNames(names)).toEqual(names);
    expect(new Set(await parsedNames(names)).size).toBe(names.length);
  });

  it('writes characters that Mermaid would read specially inside backticks as entity codes', async () => {
    const names = ['a#b', 'a&b', '<b>', '100%', 'a`b', '*bold*', '_em_', 'a*b*c', '#35;'];

    expect(await parsedNames(names)).toEqual(names);
  });

  it('keeps plain ASCII column names bare', () => {
    expect(renderNames(['id', 'display_name', 'fk_id', 'pkx']).split('\n').slice(2, 6)).toEqual([
      '    string id',
      '    string display_name',
      '    string fk_id',
      '    string pkx',
    ]);
  });
});
