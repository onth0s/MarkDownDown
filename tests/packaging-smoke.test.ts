import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

describe('npm package smoke test', () => {
  let tmpDir: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdpp-pack-'));
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('packed tarball runs --spec and compiles sample.mdd', () => {
    const packDir = path.join(tmpDir, 'pack');
    const extractDir = path.join(tmpDir, 'extract');
    fs.mkdirSync(packDir, { recursive: true });
    fs.mkdirSync(extractDir, { recursive: true });

    execFileSync('npm', ['pack', '--pack-destination', packDir], {
      cwd: process.cwd(),
      shell: process.platform === 'win32',
      stdio: 'pipe',
    });

    const tarballs = fs.readdirSync(packDir).filter((f) => f.endsWith('.tgz'));
    expect(tarballs.length).toBe(1);

    execFileSync('tar', ['-xzf', path.join(packDir, tarballs[0]), '-C', extractDir], {
      stdio: 'pipe',
    });

    const pkgRoot = path.join(extractDir, 'package');
    const cliPath = path.join(pkgRoot, 'dist', 'cli.cjs');
    expect(fs.existsSync(cliPath)).toBe(true);

    // Installed packages have dependencies (esbuild) resolved from node_modules
    const env = { ...process.env, NODE_PATH: path.resolve(process.cwd(), 'node_modules') };

    const specOut = execFileSync(process.execPath, [cliPath, '--spec'], {
      cwd: pkgRoot,
      env,
      encoding: 'utf8',
    });
    expect(specOut).toContain('Markdown++');
    expect(specOut).toContain('diagram');

    const samplePath = path.resolve(process.cwd(), 'tests', 'fixtures', 'sample.mdd');
    const outHtml = path.join(tmpDir, 'out.html');
    execFileSync(process.execPath, [cliPath, samplePath, '--single', '-o', outHtml], {
      cwd: pkgRoot,
      env,
      stdio: 'pipe',
    });

    const html = fs.readFileSync(outHtml, 'utf8');
    expect(html.toLowerCase()).toContain('<!doctype html>');
    expect(html.length).toBeGreaterThan(10000);
  }, 30000);
});
