// C2 — ce que pèse, sur le téléphone du client, une page de document ouverte par un lien :
// la page et tout ce qu'elle importe, construites pour de vrai. Le socle (React, le routeur)
// est commun à toutes les pages et n'est pas compté.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import react from '@vitejs/plugin-react'
import { build } from 'vite'

const PLAFOND_KO = 80
const SOCLE = /^(react|react-dom|react-router-dom|react-router|scheduler)(\/|$)/
// Aucun écran d'un autre module, aucune table, aucun graphique.
const INTERNE = /\/src\/(pages|features)\/(?!ged\/).*\.jsx$|\/src\/ui\/(index|module|datatable)|\/node_modules\/recharts\//

for (const page of ['PublicSignaturePage', 'PublicPartagePage', 'PublicDepotPage']) {
  test(`${page} reste légère et n'emporte rien de l'application interne`, async () => {
    const { output } = await build({
      configFile: false, logLevel: 'silent', plugins: [react()],
      root: fileURLToPath(new URL('../../..', import.meta.url)),
      build: {
        write: false, minify: true,
        rollupOptions: {
          input: fileURLToPath(new URL(`./${page}.jsx`, import.meta.url)), external: SOCLE,
          preserveEntrySignatures: 'strict',
        },
      },
    })
    const morceaux = output.filter((m) => m.type === 'chunk')
    const nes = new Set(morceaux.filter((m) => m.isEntry).map((m) => m.fileName))
    for (const nom of nes) morceaux.find((m) => m.fileName === nom)?.imports.forEach((i) => nes.add(i))
    const charges = morceaux.filter((m) => nes.has(m.fileName))
    const internes = charges.flatMap((m) => Object.entries(m.modules).filter(([, v]) => v.renderedLength).map(([id]) => id))
      .map((id) => id.replaceAll('\\', '/')).filter((id) => INTERNE.test(id))
    assert.deepEqual(internes, [])
    const ko = charges.reduce((somme, m) => somme + gzipSync(m.code).length / 1024, 0)
    assert.ok(ko > 5 && ko < PLAFOND_KO, `${page} : ${ko.toFixed(1)} Ko, plafond ${PLAFOND_KO} Ko`)
  })
}
