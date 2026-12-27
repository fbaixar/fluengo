import { stripTypeScriptTypes } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { learningConfig } from '../packages/learning/src/config.ts';
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const json = (path) => JSON.parse(read(path + '.json'));
const atlas = ['en', 'es-CO'].map((lang) =>
  Array.from({ length: 10 }, (_, i) => {
    const path =
      'content/' +
      lang +
      '/' +
      (i < 4 ? 'pre-a1' : 'a1') +
      '/unit-0' +
      (i < 4 ? i + 1 : i - 3) +
      '/';
    const { title, id } = json(path + 'unit');
    return {
      title,
      id,
      lessons: [1, 2, 3, 4].map((n) => {
        const {
          title,
          vocabulary: [{ example, examplePt }],
        } = json(path + 'lesson-0' + n);
        return [title, example, examplePt];
      }),
    };
  }),
);
const naming = stripTypeScriptTypes(
  read('packages/learning/src/text.ts') + '\n' + read('packages/learning/src/name.ts'),
)
  .replace(/^import .*$/gm, '')
  .replace(/[ \t]+$/gm, '')
  .replaceAll('export ', '')
  .replace('fluiNameSchema.parse(name)', 'name');
writeFileSync(
  new URL('prototipo/dados.js', import.meta.url),
  '// Gerado por node design/dados.mjs\nconst atlas=' +
    JSON.stringify(atlas) +
    ', rules=' +
    JSON.stringify(learningConfig) +
    ';\nconst learningConfig=rules;\n' +
    naming +
    ';const catalog=' +
    JSON.stringify(json('packages/learning/src/shop-catalog').items) +
    ';',
);
