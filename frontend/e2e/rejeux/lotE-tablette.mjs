// Lot E — la tablette : planche Tablette (étape Panneaux) et relevé de visite à deux colonnes, en 1180 × 820, tactile.
// À lancer avec NAVIGATEUR=webkit. Compte de revue de la société d'essai (celui des calepinages 2004, 2013, 2030 du plan).
//
// Dossier : CALEPINAGE_TABLETTE (défaut 2004 : un calepinage avec une simulation, 11 panneaux ; le plan nomme 2004 pour ACAL1817).
// Rejoue : ACAL1817 (deux colonnes au-delà de 900 px, barre du bas pleine largeur, rien ne change à 390 px) et la planche Tablette
//          de ACAL1841 (jugée par un relecteur sur la capture).
// Aucune écriture : lectures et captures seulement.
import { rejeu, dossier } from './_commun.mjs'
import { atelier, attendreEcran, boite, planche } from './lotE-outils.mjs'

const ID = dossier('CALEPINAGE_TABLETTE', 2004)
const TABLETTE = { width: 1180, height: 820 }

await rejeu('lotE-tablette', { taille: TABLETTE, tactile: true }, async (o) => {
  const { page, preuve } = o

  // Planche Tablette : l'atelier, étape Panneaux, 1180 × 820 tactile.
  await atelier(o, ID, 'panneaux')
  await planche(o, 'Tablette')

  // Relevé de visite à deux colonnes.
  await o.ouvrir(`/calepinage/${ID}/releve`)
  await attendreEcran(page, { repere: '[data-testid="releve-projet"]' })
  const lire = async () => ({
    carte: await boite(page, '[data-testid="releve-carte-toit"]'),
    mesures: await boite(page, '[data-testid="releve-mesures"]'),
    pied: await boite(page, '.cal-tel-pied'),
    photos: await boite(page, '[data-testid="releve-photos"]'),
  })
  const m = await lire()
  const resume = (b) => (b ? `${b.x},${b.y} ${b.l}×${b.h}` : 'introuvable')
  await preuve('ACAL1817', 'à 1180×820 la carte du toit est à gauche et les mesures à droite, côte à côte', async () => {
    if (!m.carte || !m.mesures) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte du toit ou mesures introuvables' }
    const cote = m.mesures.x >= m.carte.x + m.carte.l - 2
    const hauts = Math.abs(m.mesures.y - m.carte.y) <= 200
    return { verdict: cote && hauts ? 'PASS' : 'FAIL', texte_lu: `carte ${resume(m.carte)} ; mesures ${resume(m.mesures)} ; photos ${resume(m.photos)}` }
  })
  await preuve('ACAL1817', 'aucune moitié de l\'écran n\'est vide : les deux colonnes couvrent la largeur', async () => {
    if (!m.carte || !m.mesures) return { verdict: 'NON_PROUVE', texte_lu: null }
    const gauche = m.carte.x
    const droite = TABLETTE.width - (m.mesures.x + m.mesures.l)
    const utile = (m.mesures.x + m.mesures.l) - m.carte.x
    return { verdict: utile >= TABLETTE.width * 0.8 && gauche <= TABLETTE.width * 0.1 ? 'PASS' : 'FAIL', texte_lu: `marge gauche ${gauche} px, marge droite ${droite} px, largeur couverte ${utile} px sur ${TABLETTE.width}` }
  })
  await preuve('ACAL1817', 'la barre du bas (Voir en 3D / Terminer) couvre toute la largeur', async () => {
    if (!m.pied) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'barre du bas introuvable' }
    return { verdict: m.pied.x <= 2 && m.pied.l >= TABLETTE.width - 2 ? 'PASS' : 'FAIL', texte_lu: `barre du bas ${resume(m.pied)} pour une fenêtre de ${TABLETTE.width} px` }
  })
  await o.capture('releve-1180')
})
