import { execFileSync, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../helpers/paths.js';
import { makeTempDir } from '../helpers/temp-dir.js';

// Exercises the built CLI exactly as a user runs it (`node dist/cli.js ...`),
// from the repository root, against a .ts config. This is the only test that
// would have caught the cwd/tsconfig regression (H1): the helper/programmatic
// tests bypass the real bin and the working-directory-sensitive config load.

const cliPath = path.join(REPO_ROOT, 'dist', 'cli.js');
const exampleDir = path.join(REPO_ROOT, 'examples');
const committedExampleOutput = path.join(exampleDir, 'ERD.md');
const exampleConfig = path.join('examples', 'mikro-orm.config.ts');
const dualDiscoveryConfig = path.join('test', 'fixtures', 'mikro-orm.dual.config.ts');
const dualDiscoveryTsconfig = path.join('test', 'fixtures', 'tsconfig.dual.json');
const exampleDescription =
  'Generated from the entities in examples/entities - a tour of every feature mikro-orm-markdown can render.';

function normalizeLineEndings(value: string): string {
  return value.replace(/\r\n?/g, '\n');
}

describe('CLI smoke (built bin)', () => {
  beforeAll(() => {
    // Build so we run the real shipped artifact, not the TypeScript source.
    execFileSync('npm', ['run', 'build'], { cwd: REPO_ROOT, stdio: 'ignore' });
  });

  it('generates markdown from a .ts config when run from the repo root', () => {
    const outFile = path.join(makeTempDir('cli-smoke-'), 'ERD.md');
    // cwd is the repo root, not examples/ — the failure mode H1 fixed.
    execFileSync('node', [cliPath, '-c', exampleConfig, '-o', outFile, '-t', 'Smoke'], {
      cwd: REPO_ROOT,
      stdio: 'ignore',
    });

    const output = fs.readFileSync(outFile, 'utf-8');
    expect(output.startsWith('# Smoke')).toBe(true);
    expect(output).toContain('```mermaid');
  });

  it('keeps the committed example ERD synchronized with generated output', () => {
    const outFile = path.join(makeTempDir('cli-smoke-'), 'ERD.md');
    execFileSync(
      process.execPath,
      [cliPath, '-c', 'mikro-orm.config.ts', '-o', outFile, '-t', 'Example Schema', '-d', exampleDescription],
      {
        cwd: exampleDir,
        stdio: 'ignore',
      }
    );

    const generatedOutput = normalizeLineEndings(fs.readFileSync(outFile, 'utf-8'));
    const committedOutput = normalizeLineEndings(fs.readFileSync(committedExampleOutput, 'utf-8'));
    expect(
      generatedOutput,
      'examples/ERD.md is stale; run `npm run example:erd` and commit the generated result.'
    ).toBe(committedOutput);
  });

  it('uses entitiesTs by default for a .ts config with dual discovery paths', () => {
    const outFile = path.join(makeTempDir('cli-smoke-'), 'ERD.md');
    execFileSync(
      'node',
      [cliPath, '-c', dualDiscoveryConfig, '--tsconfig', dualDiscoveryTsconfig, '-o', outFile, '-t', 'Dual Discovery'],
      {
        cwd: REPO_ROOT,
        stdio: 'ignore',
      }
    );

    const output = fs.readFileSync(outFile, 'utf-8');
    expect(output.startsWith('# Dual Discovery')).toBe(true);
    expect(output).toContain('### DualUser');
  });

  it('omits columns passed to --exclude-columns from the generated document', () => {
    const outFile = path.join(makeTempDir('cli-smoke-'), 'ERD.md');
    execFileSync(
      'node',
      [cliPath, '-c', exampleConfig, '-o', outFile, '--exclude-columns', 'created_at', 'bio', '-t', 'Excluded'],
      { cwd: REPO_ROOT, stdio: 'ignore' }
    );

    const output = fs.readFileSync(outFile, 'utf-8');
    // `-t` after the variadic list proves the list stops at the next flag.
    expect(output.startsWith('# Excluded')).toBe(true);
    expect(output).not.toMatch(/^\s+\S+ created_at\b/m);
    expect(output).not.toContain('| created_at |');
    expect(output).not.toMatch(/^\s+\S+ bio\b/m);
    expect(output).not.toContain('| bio |');
    expect(output).toContain('| email |');
  });

  it('rejects invalid Mermaid option choices through Commander validation', () => {
    const result = spawnSync('node', [cliPath, '-c', exampleConfig, '--mermaid-layout', 'grid'], {
      cwd: REPO_ROOT,
      encoding: 'utf-8',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("error: option '--mermaid-layout <layout>' argument 'grid' is invalid");
    expect(result.stderr).toContain('Allowed choices are dagre, elk, elk.stress');
  });

  it('shows DB column types in the ERD with --erd-column-type db and keeps the generic words by default', () => {
    const dir = makeTempDir('cli-smoke-');
    const defaultOut = path.join(dir, 'default.md');
    const genericOut = path.join(dir, 'generic.md');
    const dbOut = path.join(dir, 'db.md');
    for (const [out, flags] of [
      [defaultOut, []],
      [genericOut, ['--erd-column-type', 'generic']],
      [dbOut, ['--erd-column-type', 'db']],
    ] as const) {
      execFileSync('node', [cliPath, '-c', exampleConfig, '-o', out, ...flags], { cwd: REPO_ROOT, stdio: 'ignore' });
    }
    const erdFence = (file: string): string => fs.readFileSync(file, 'utf-8').match(/```mermaid[\s\S]*?```/)?.[0] ?? '';

    expect(erdFence(genericOut)).toBe(erdFence(defaultOut));
    expect(erdFence(dbOut)).not.toBe(erdFence(defaultOut));
    expect(erdFence(defaultOut)).toMatch(/^\s+string \w+/m);
    // The example config uses SQLite, where a string column is `text`.
    expect(erdFence(dbOut)).toMatch(/^\s+text \w+/m);
  });
  it('rejects an unknown --erd-column-type through Commander validation', () => {
    const result = spawnSync('node', [cliPath, '-c', exampleConfig, '--erd-column-type', 'both'], {
      cwd: REPO_ROOT,
      encoding: 'utf-8',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("error: option '--erd-column-type <type>' argument 'both' is invalid");
    expect(result.stderr).toContain('Allowed choices are generic, db');
  });
  it('explains how to fix a .js config that imports a TypeScript entity file', () => {
    const dir = makeTempDir('cli-smoke-');
    fs.writeFileSync(path.join(dir, 'package.json'), '{ "type": "module" }\n');
    fs.writeFileSync(
      path.join(dir, 'post.entity.ts'),
      'function Entity(target: unknown): void {\n  void target;\n}\n\n@Entity\nexport class Post {}\n'
    );
    const configPath = path.join(dir, 'mikro-orm.config.js');
    fs.writeFileSync(
      configPath,
      "import { Post } from './post.entity.ts';\n\nexport default { dbName: ':memory:', entities: [Post] };\n"
    );

    const result = spawnSync('node', [cliPath, '-c', configPath, '-o', path.join(dir, 'ERD.md')], {
      cwd: REPO_ROOT,
      encoding: 'utf-8',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Error: Cannot load config: ');
    // Node's own message is kept: 22.17 rejects the extension, 22.18+ fails on the decorator.
    expect(result.stderr).toMatch(/Unknown file extension "\.ts"|Invalid or unexpected token/);
    expect(result.stderr).toContain('did not register tsx');
    expect(result.stderr).toContain('--src');
    expect(fs.existsSync(path.join(dir, 'ERD.md'))).toBe(false);
  });
});
