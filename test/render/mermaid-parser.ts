import mermaid, { type ParseResult } from 'mermaid';

const MERMAID_FENCE_PATTERN = /^```mermaid[\t ]*\r?\n([\s\S]*?)\r?\n```[\t ]*$/gm;

export function extractMermaidDiagramSources(markdown: string): string[] {
  return Array.from(markdown.matchAll(MERMAID_FENCE_PATTERN), (match) => match[1]).filter(
    (source): source is string => source !== undefined
  );
}

export async function parseMermaidDiagram(source: string): Promise<ParseResult> {
  return mermaid.parse(source);
}

export async function parseMermaidFences(markdown: string): Promise<ParseResult[]> {
  const sources = extractMermaidDiagramSources(markdown);
  if (sources.length === 0) {
    throw new Error('Expected at least one Mermaid code fence');
  }

  const results: ParseResult[] = [];
  for (const source of sources) {
    results.push(await parseMermaidDiagram(source));
  }
  return results;
}

/** The part of Mermaid's ER model that the snapshot reads (`ErModel` in `@mermaid-js/diagram-er`). */
interface MermaidErModel {
  entities: Array<{
    id: string;
    name: string;
    alias: string;
    attributes: Array<{ name: string; type: string }>;
  }>;
  relationships: Array<{
    from: { name: string };
    to: { name: string };
    label: string;
  }>;
}

export interface MermaidErSnapshot {
  entities: Array<{
    id: string;
    internalName: string;
    displayName: string;
    attributes: string[];
    attributeTypes: string[];
  }>;
  relationships: Array<{
    fromEntityId: string;
    toEntityId: string;
    label: string;
  }>;
}

const MERMAID_NAMED_ENTITIES: Record<string, string> = { amp: '&', gt: '>', lt: '<', quot: '"' };

/**
 * Mermaid keeps an entity code such as `#lt;` or `#35;` in its parsed model as
 * `&lt;` or `&#35;` and turns it into the character only when drawing. This
 * does the same for the codes the renderer under test writes, in one pass:
 * `&amp;lt;` is the text `&lt;`, not `<`.
 */
function decodeMermaidEntityCodes(text: string): string {
  return text.replace(/&(?:#(\d+)|([a-z]+));/g, (match, code: string | undefined, name: string | undefined) => {
    if (code !== undefined) {
      return String.fromCodePoint(Number(code));
    }
    return (name !== undefined ? MERMAID_NAMED_ENTITIES[name] : undefined) ?? match;
  });
}

/** Parses an ER diagram and exposes the official Mermaid parser's normalized model. */
export async function parseMermaidErSnapshot(source: string): Promise<MermaidErSnapshot> {
  const prepared = await mermaid.prepare(source);
  if (prepared.diagramType !== 'er') {
    throw new Error(`Expected an ER diagram, received ${prepared.diagramType}`);
  }

  const model = prepared.parse.model as MermaidErModel;
  // A relationship names its two entities; the snapshot points at them by id.
  const entityIdByName = new Map(model.entities.map((entity) => [entity.name, entity.id]));
  const entityIdOf = (name: string): string => {
    const id = entityIdByName.get(name);
    if (id === undefined) {
      throw new Error(`Relationship end "${name}" is not an entity of the diagram`);
    }
    return id;
  };

  return {
    entities: model.entities.map((entity) => ({
      id: entity.id,
      internalName: entity.name,
      displayName: entity.alias || entity.name,
      attributes: entity.attributes.map((attribute) => attribute.name),
      attributeTypes: entity.attributes.map((attribute) => decodeMermaidEntityCodes(attribute.type)),
    })),
    relationships: model.relationships.map((relationship) => ({
      fromEntityId: entityIdOf(relationship.from.name),
      toEntityId: entityIdOf(relationship.to.name),
      label: relationship.label,
    })),
  };
}
