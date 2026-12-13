import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));

// Vite emits map-relative paths, or absolute paths when the output is on another drive.
export function rewriteSentrySource(source: string, _map: unknown, context?: { mapDir: string }) {
    const file = source.startsWith('file:')
        ? fileURLToPath(source)
        : path.resolve(context?.mapDir ?? repoRoot, source);
    const relative = path.relative(repoRoot, file);
    if (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
        return relative.replace(/\\/g, '/');

    const normalized = file.replace(/\\/g, '/');
    const modules = normalized.lastIndexOf('/node_modules/');
    return modules >= 0 ? normalized.slice(modules + 1) : `external/${path.basename(file)}`;
}
