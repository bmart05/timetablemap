// A dev-only Vite plugin that serves floor-plan source images (the PDFs and
// page renders we trace from) at /__sources/..., so the floor-plan viewer can
// lay them over the map.
//
// The images are not ours to publish (see public/floorplans/README.md), so
// they live outside the repo, in FLOORPLAN_SOURCES_DIR (default
// ../TimetableMap-sources), and are never copied into public/. Only `vite`
// (the dev server) uses this; `vite build` ignores configureServer, so the
// production build cannot serve them.
//
// The path guard matters: without it, a request for
// /__sources/../../.ssh/id_rsa would read files anywhere on the machine.
import { createReadStream, statSync } from 'node:fs';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

const TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
};

/**
 * The file a request path points to, or null if it would leave `root` (or is
 * not a valid path at all). `requestPath` is the part after /__sources, still
 * URL-encoded, e.g. "/nancy-rothwell/page4.png".
 */
export function resolveSourcePath(root: string, requestPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(requestPath.split('?')[0] ?? '');
  } catch {
    return null; // malformed %-encoding
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return null;
  const relativePart = decoded.replace(/^\/+/, '');
  if (relativePart === '' || isAbsolute(relativePart)) return null;
  const base = resolve(root);
  const target = resolve(base, relativePart);
  const rel = relative(base, target);
  // Inside the root means: not the root itself, no ".." step out, not on another drive.
  if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return null;
  return target;
}

export function floorplanSources(dir: string | undefined): Plugin {
  const root = resolve(dir && dir.trim() !== '' ? dir : '../TimetableMap-sources');
  return {
    name: 'floorplan-sources',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__sources', (request, response) => {
        const file = resolveSourcePath(root, request.url ?? '');
        const type = file ? TYPES[extname(file).toLowerCase()] : undefined;
        let isFile = false;
        try {
          isFile = file !== null && statSync(file).isFile();
        } catch {
          isFile = false;
        }
        if (!file || !type || !isFile) {
          response.statusCode = 404;
          response.end('Not found');
          return;
        }
        response.setHeader('Content-Type', type);
        response.setHeader('Cache-Control', 'no-store');
        createReadStream(file).pipe(response);
      });
    },
  };
}
