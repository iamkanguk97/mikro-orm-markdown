// ─── Internal model types (not exported via index.ts) ────────────────────────

/** A single column (scalar or FK) in an entity box. */
export interface ColumnModel {
  /** TypeScript property name (e.g. "author"). */
  propName: string;
  /** Actual DB column name from NamingStrategy (e.g. "author_id"). */
  fieldName: string;
  /** Raw MikroORM type string (e.g. "integer", "varchar(255)"). */
  type: string;
  /**
   * DB column type for the configured driver, from MikroORM's `prop.columnTypes`
   * (e.g. "varchar(255)", "timestamptz"). For FK columns it is the FK property's
   * own type, not the referenced entity's. Absent for @Formula columns, which
   * have no physical column, and when MikroORM reports none.
   */
  dbType?: string;
  isPrimary: boolean;
  isForeignKey: boolean;
  isUnique: boolean;
  isNullable: boolean;
  /** DB column comment from @Property({ comment }); used as the description fallback when no JSDoc exists. */
  comment?: string;
  /**
   * SQL expression for @Formula columns (e.g. "LENGTH(name)").
   * When set, the column has no physical DB column — it is computed at SELECT time.
   */
  formula?: string;
  /**
   * For embedded flat columns: the TypeScript class name of the @Embeddable
   * (e.g. "Address"). Enables grouping in the rendered output.
   */
  embeddedIn?: string;
  /**
   * For embedded flat columns: the original property name on the @Embeddable
   * class (e.g. "street"). Used to look up that class's own JSDoc.
   */
  embeddedPropName?: string;
  /** True when this column is the STI discriminator column on the root entity. */
  isDiscriminator?: boolean;
  /** Allowed values for an @Enum column (e.g. ["active", "banned"]). */
  enumItems?: string[];
  /** For FK columns: the className of the referenced entity (e.g. "Author"). */
  referencedEntity?: string;
  /** True when this FK column references the same entity it belongs to (self-reference). */
  isSelfReference?: boolean;
}

/** An index, unique, or check constraint extracted from EntityMetadata. */
export interface ConstraintModel {
  type: 'index' | 'unique' | 'check';
  name?: string;
  /** DB field names covered by the constraint. */
  properties: string[];
  /** Raw SQL for a check constraint or an expression index. */
  expression?: string;
  /** True when an expression index callback could not be represented safely. */
  isExpressionUnresolved?: true;
  /** Partial-index condition without the leading WHERE keyword. */
  predicate?: string;
}

/** A directed relation edge from the owning side to the referenced side. */
export interface RelationEdge {
  /** className of the entity that owns the FK / pivot. */
  fromEntity: string;
  /** className of the referenced entity. */
  toEntity: string;
  /**
   * Mermaid cardinality symbol on the fromEntity side.
   * e.g. "}o" = zero-or-many, "||" = exactly-one
   */
  fromCardinality: string;
  /**
   * Mermaid cardinality symbol on the toEntity side.
   * e.g. "||" = exactly-one, "o|" = zero-or-one
   */
  toCardinality: string;
  /** Label shown on the relation arrow (= property name). */
  label: string;
}

/** An entity box in the ERD (pivot tables and embeddables excluded). */
export interface EntityModel {
  className: string;
  tableName: string;
  columns: ColumnModel[];
  /**
   * STI root: the column name used to distinguish subclass rows (e.g. "type").
   * Undefined for non-STI entities and STI children.
   */
  discriminatorColumn?: string;
  /**
   * STI child: the className of the root/parent entity (e.g. "Animal").
   * Populated from meta.extends for every non-root member of an STI family.
   */
  extendsEntity?: string;
  /**
   * STI child: the discriminator value identifying this subclass's rows
   * (e.g. "dog"). Stringified so a numeric value like 0 is preserved.
   * Undefined for an abstract class in the middle of the family, which has no rows of its own.
   */
  discriminatorValue?: string;
  /**
   * Table comment from @Entity({ comment }) / EntitySchema `comment`; used as the
   * entity description fallback when no class-level JSDoc description exists.
   */
  comment?: string;
  /** Indexes, unique constraints, and check constraints rendered in the markdown tables. */
  constraints: ConstraintModel[];
}

/** Complete model for one ERD section — input to the Mermaid renderer. */
export interface DiagramModel {
  entities: EntityModel[];
  relations: RelationEdge[];
}
