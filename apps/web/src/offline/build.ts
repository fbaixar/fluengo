import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

export function offlineBuild(): Plugin {
  return {
    name: 'fluengo-offline',
    apply: 'build',
    writeBundle(options, bundle) {
      const dir = options.dir!;
      const files = [
        'index.html',
        'icone.png',
        'manifest.webmanifest',
        '192.png',
        '512.png',
        'maskable.png',
        ...Object.keys(bundle).filter((name) => name.startsWith('assets/')),
      ];
      const source = readFileSync('src/offline/worker.js', 'utf8');
      const hash = createHash('sha256').update(source);
      files.forEach((file) => hash.update(readFileSync(resolve(dir, file))));
      // Publicar com PWA_DISABLED=1 também retira o worker de instalações antigas.
      const disabled = process.env.PWA_DISABLED === '1';
      writeFileSync(
        resolve(dir, 'sw.js'),
        `const DISABLED=${disabled}, VERSION="${hash.digest('hex')}", FILES=${JSON.stringify(files.map((file) => '/' + file))};\n${source}`,
      );
    },
  };
}
