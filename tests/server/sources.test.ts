// The path guard for the dev-only /__sources endpoint.
import { resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveSourcePath } from '../../server/sources';

const root = resolve('/tmp/sources-root');

describe('resolveSourcePath', () => {
  it('serves files inside the folder', () => {
    expect(resolveSourcePath(root, '/nancy-rothwell/page4.png')).toBe(`${root}${sep}nancy-rothwell${sep}page4.png`);
    expect(resolveSourcePath(root, '/a%20b/c.png')).toBe(`${root}${sep}a b${sep}c.png`);
    expect(resolveSourcePath(root, '/x/../y.png')).toBe(`${root}${sep}y.png`); // stays inside
  });

  it('refuses ../ traversal, plain or %-encoded', () => {
    expect(resolveSourcePath(root, '/../secret.txt')).toBeNull();
    expect(resolveSourcePath(root, '/nancy-rothwell/../../secret.txt')).toBeNull();
    expect(resolveSourcePath(root, '/%2e%2e/secret.txt')).toBeNull();
    expect(resolveSourcePath(root, '/..%2fsecret.txt')).toBeNull();
    expect(resolveSourcePath(root, '/..')).toBeNull();
  });

  it('treats extra leading slashes as relative to the folder, never the disk root', () => {
    expect(resolveSourcePath(root, '//etc/passwd')).toBe(`${root}${sep}etc${sep}passwd`);
    expect(resolveSourcePath(root, '/%2Fetc%2Fpasswd')).toBe(`${root}${sep}etc${sep}passwd`);
  });

  it('refuses backslashes, NUL bytes and bad encoding', () => {
    expect(resolveSourcePath(root, '/..\\secret.txt')).toBeNull();
    expect(resolveSourcePath(root, '/a.png%00.txt')).toBeNull();
    expect(resolveSourcePath(root, '/%E0%A4%A')).toBeNull();
  });

  it('refuses the folder itself and a sibling folder with a similar name', () => {
    expect(resolveSourcePath(root, '/')).toBeNull();
    expect(resolveSourcePath(root, '/../sources-root-evil/x.png')).toBeNull();
  });
});
