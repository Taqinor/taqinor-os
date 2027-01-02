// Arrivée de chaque rôle : page d'accueil, menu des applications, menu du compte.
import { session, fermer, ecouter, nouveauJournal, photo, mesurer, texte, ecrire, calme, aller, ECRAN } from './lib.mjs'
const profil = process.argv[2], vue = process.argv[3] || 'bur', code = process.argv[4]
const J = nouveauJournal()
const t = Date.now()
const s = await session(profil, vue); const { page } = s
J.mesures.connexionEtArriveeMs = Date.now() - t
ecouter(page, J)
await calme(page, 1500)
J.mesures.arrivee = await mesurer(page)
J.mesures.arriveeTexte = await texte(page)
await photo(page, `${vue}-${code}-arrivee-1`)
J.mesures.boutons = await page.$$eval('button,a[href]', (els) => els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => `${(e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').slice(0, 40)}|${e.getAttribute('href') || ''}`))
await fermer(s)
ecrire(`02-arrivee-${code}-${vue}`, J)
console.log(J.mesures.connexionEtArriveeMs, J.mesures.arrivee.url, '\n', J.mesures.arriveeTexte, '\n', J.mesures.boutons.join('\n'), '\n', J.reseau.join('\n'))
