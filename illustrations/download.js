// Builds a standalone copy of an illustration in the browser: the shared engine and the shape in one file,
// so the downloaded .js needs nothing but `three`. Made from the live files, so it never goes out of date.
const source = async file => {
  const response = await fetch(new URL(file, import.meta.url));
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  return (await response.text()).replace(/^import .*\n+/gm, '');
};

export async function standalone(id, name) {
  const [engine, shape] = await Promise.all([source('engine.js'), source(`${id}.js`)]);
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

export async function download(id, name) {
  const url = URL.createObjectURL(new Blob([await standalone(id, name)], { type: 'text/javascript' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: `zarpin-${id}.js` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
