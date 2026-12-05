// Resolve extensionless relative imports and load .jsx files that hold no JSX syntax as plain modules.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
const EXT = ['.mjs', '.js', '.jsx', '.ts'];
export async function resolve(specifier, context, next) {
  if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
    const base = fileURLToPath(new URL(specifier, context.parentURL));
    if (!existsSync(base) || !/\.[a-z]+$/.test(base)) {
      for (const ext of EXT) if (existsSync(base + ext)) return { url: pathToFileURL(base + ext).href, shortCircuit: true };
    }
  }
  return next(specifier, context);
}
export async function load(url, context, next) {
  if (url.endsWith('.jsx')) return { format: 'module', source: readFileSync(fileURLToPath(url), 'utf8'), shortCircuit: true };
  return next(url, context);
}
