import { access, copyFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const apiDist = path.join(root, 'dist', 'api')
const envSrc = path.join(root, 'apps', 'api', '.env')

await writeFile(
  path.join(apiDist, 'package.json'),
  `${JSON.stringify(
    {
      name: '@luiza/api',
      private: true,
      type: 'commonjs',
      scripts: {
        start: 'node --disable-wasm-trap-handler index.js',
      },
    },
    null,
    2,
  )}\n`,
)

try {
  await access(envSrc)
  await copyFile(envSrc, path.join(apiDist, '.env'))
  console.log('stage-dist: copied apps/api/.env → dist/api/.env')
} catch {
  console.warn('stage-dist: no apps/api/.env — set env vars on the host')
}
