import { build } from 'vite';
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const path = (relative) => fileURLToPath(new URL('../' + relative, import.meta.url));
const site = path('apps/site/public/vehicle-lab.html');
const outputs = [site, path('Embedded32-Lab.html')];
if (process.argv.includes('--copy')) {
  mkdirSync(path('embedded32-tools/dist'), { recursive: true });
  copyFileSync(site, path('embedded32-tools/dist/vehicle-lab.html'));
} else {
  const input = (name) => path('apps/vehicle-lab/' + name);
  const result = await build({
    configFile: false,
    logLevel: 'error',
    resolve: { alias: { '@embedded32/j1939': path('embedded32-j1939/src/signals.ts') } },
    build: {
      target: 'es2020',
      write: false,
      lib: { entry: input('main.ts'), formats: ['iife'], name: 'VehicleLab' },
      minify: false,
    },
  });
  const code = result[0].output.find((f) => f.type === 'chunk').code;
  const read = (name) => readFileSync(input(name), 'utf8').replaceAll('\r\n', '\n');
  const html = read('index.html')
    .replace('/* CSS */', () => read('style.css'))
    .replace('/* SCRIPT */', () => code.replaceAll('</script', '<\\/script'));
  if (process.argv.includes('--check')) {
    if (outputs.some((output) => readFileSync(output, 'utf8').replaceAll('\r\n', '\n') !== html))
      throw new Error('Run npm run build:lab and commit the refreshed lab HTML files');
  } else outputs.forEach((output) => writeFileSync(output, html));
}
