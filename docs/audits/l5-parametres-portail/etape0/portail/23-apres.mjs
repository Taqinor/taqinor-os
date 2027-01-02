import { journal, calme, cap, ecrire, mesure, texte, BASE } from './outils.mjs'
import { navigateurClient, ETAT } from './client.mjs'
const j = journal()
for (const tel of [true, false]) {
  const n = await navigateurClient(j, tel)
  for (const nom of ['', 'devis', 'factures', 'chantiers', 'livraisons', 'documents', 'consommation', 'contrats']) {
    await n.page.goto(BASE + '/portail/client' + (nom ? '/' + nom : '')); await calme(n.page, 900)
    const cle = nom || 'accueil'
    await cap(n.page, `${tel ? 'tel' : 'bureau'}-client-${cle}-20`, !tel)
    if (!tel) { j.etapes[cle] = { texte: await texte(n.page, 2500, 'main'), boutons: await n.page.locator('main button, main a').allInnerTexts() }; console.log('=== ' + cle + '\n' + j.etapes[cle].texte.replace(/\n+/g, ' | ')) }
  }
  await n.context.storageState({ path: ETAT }); await n.browser.close()
}
ecrire('23-apres.json', j); console.log(JSON.stringify(j.reseau))
