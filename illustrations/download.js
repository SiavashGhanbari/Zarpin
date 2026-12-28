// Builds a standalone copy of an illustration in the browser: the shared engine and the shape in one file,
// so the downloaded .js needs nothing but `three`. Made from the live files, so it never goes out of date.
// `settings` replace the engine's DEFAULTS, so the file moves exactly as it was set up in the gallery.
const source = async file => {
  const response = await fetch(new URL(file, import.meta.url), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  return (await response.text()).replace(/^import .*\n+/gm, '');
};

function withSettings(engine, settings) {
  for (const [key, value] of Object.entries(settings)) {
    const line = new RegExp(`^(  ${key}: )[\\d.]+(,)`, 'm');
    if (!Number.isFinite(value) || !line.test(engine)) throw new Error(`Cannot write setting: ${key}`);
    engine = engine.replace(line, `$1${value}$2`);
  }
  return engine;
}

export async function standalone(id, name, settings = {}) {
  const [base, shape] = await Promise.all([source('engine.js'), source(`${id}.js`)]);
  const engine = withSettings(base, settings);
  return `/**
 * Zarpin illustration: ${id} (Three.js 0.170)
 *
 * import { ${name} } from './zarpin-${id}.js';
 * const art = ${name}(document.querySelector('#stage')); // the element needs a width and height
 * art.dispose();                                         // when the screen closes
 */
import * as THREE from 'three';

${engine.replace(/^export /gm, '')}
${shape}`;
}

export async function download(id, name, settings) {
  const url = URL.createObjectURL(new Blob([await standalone(id, name, settings)], { type: 'text/javascript' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: `zarpin-${id}.js` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
