// Lot M — ACAL2029, cas « lead sans tracé de toit » : la fiche ne montre aucune taille de pose inventée.
// Lecture seule. Textes : CarteConception.jsx (carte-conception-sans-conception, carte-conception-taille-pose).
import { rejeu } from './_commun.mjs'
import { optionnel, dossierAbsent, nu } from './lotM-outils.mjs'

await rejeu('lotM-sans-trace', { taille: 'bureau' }, async ({ preuve, lire, ouvrir }) => {
  await preuve('ACAL2029-sans-trace', 'Fiche d’un lead sans tracé de toit : pas de « Taille reprise de la pose » inventée', async () => {
    const lead = optionnel('LEAD_SANS_TRACE')
    if (!lead) return dossierAbsent('LEAD_SANS_TRACE', 'lead sans calepinage ni tracé de toit')
    await ouvrir(`/crm/leads/${lead}`)
    const carte = await lire('[data-testid="carte-conception"]')
    if (carte === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte-conception non lue' }
    const lu = nu(carte)
    return /Taille reprise de la pose du calepinage/.test(lu)
      ? { verdict: 'FAIL', texte_lu: lu.slice(0, 400) }
      : { verdict: 'PASS', texte_lu: lu.slice(0, 400) }
  })
})
