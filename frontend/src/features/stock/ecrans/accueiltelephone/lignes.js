import { genreArticle } from '../../dessin/genreArticle'
import { compte, nomCourt, quantite } from '../../commun/mots'
import {
  majQuand, manques, nombre, partiesManque, quand, quandArrive, resume, versCharger, versRendre,
} from './phrases'

const fiche = (a) => (a?.produit_id ? `/stock/produits/${a.produit_id}` : null)

/* « À faire, par urgence » : retard, livraisons, chargements prêts, retours, puis ce qui manque.
   `or` = le bouton doré que ce compte peut faire depuis cette ligne (sinon absent). */
export function lignesDuJour(d) {
  const { droits, genere_le: genere } = d
  const retards = (d.en_retard ?? []).map((c) => ({
    cle: `retard-${c.bon_commande_id}`,
    genre: genreArticle(c.articles?.[0]),
    titre: c.articles?.length === 1 ? nomCourt(c.articles[0]) : `Commande ${c.fournisseur}`,
    alerte: `En retard de ${compte(c.jours_de_retard, 'jour')}`,
    suite: droits.commander ? null : 'au bureau de relancer',
    to: fiche(c.articles?.[0]),
  }))
  const auj = genere?.slice(0, 10)
  const livraisons = (d.livraisons ?? []).filter((c) => !c.date_prevue || c.date_prevue <= auj).map((c) => {
    const titre = `Recevoir ${c.fournisseur}`
    const commencee = c.reception_commencee
      ? `Réception commencée${c.reception_commencee.par ? ` par ${c.reception_commencee.par}` : ''}` : null
    const to = droits.recevoir ? `/stock/recevoir?commande=${c.bon_commande_id}` : null
    return {
      cle: `livraison-${c.bon_commande_id}`, genre: genreArticle(c.articles?.[0]), titre, to,
      phrase: [commencee ?? majQuand(c.date_prevue, genere), resume(c.articles, 'reste')].filter(Boolean).join(' · '),
      or: to ? titre : null,
    }
  })
  const chantiers = [...(d.a_charger ?? [])].filter((c) => !c.charge)
    .sort((a, b) => String(a.installation.date_pose).localeCompare(String(b.installation.date_pose)))
  const pose = (c) => quand(c.installation.date_pose, genere)
  const prets = []
  const bloques = []
  for (const c of chantiers) {
    const titre = `Charger ${c.installation.nom}`
    const manque = manques(c)
    const date = c.installation.date_pose
    const proche = date <= auj || ["aujourd'hui", 'demain'].includes(pose(c))
    const charger = droits.charger && (manque.length === 0 || proche) ? versCharger(c) : null
    const commun = { cle: `charger-${c.installation.id}`, to: charger, or: charger ? titre : null }
    if (manque.length) {
      const { fort, suite } = partiesManque(manque)
      bloques.push({
        ...commun, to: charger ?? fiche(manque[0]), genre: genreArticle(manque[0]), titre: c.installation.nom,
        alerte: fort, complement: suite, sansIcone: true, suite: quandArrive(manque, date, genere),
      })
    } else {
      prets.push({
        ...commun, camion: true, titre,
        phrase: [pose(c) ? `Pose ${pose(c)}` : null,
          `${quantite(nombre(c.articles_prets))} prêts sur ${quantite(nombre(c.articles_total))}`].filter(Boolean).join(' · '),
      })
    }
  }
  const retours = (d.a_rendre ?? []).map((r) => {
    const to = droits.charger ? versRendre(r) : null
    return {
      cle: `rendre-${r.installation_id}`, genre: genreArticle(r.articles?.[0]), to,
      titre: `Rendre, ${r.equipe ? `Équipe ${r.equipe}` : r.emplacement?.nom ?? r.nom}`, phrase: resume(r.articles, 'quantite'),
      or: to ? 'Rendre du matériel' : null,
    }
  })
  const debut = d.comptage_initial
  const initial = debut && !debut.fini && droits.compter ? [{
    cle: 'comptage-initial', genre: null, titre: 'Comptage de départ', to: '/stock/inventaire',
    phrase: `${quantite(debut.comptes)} articles comptés sur ${quantite(debut.total)}`,
    or: 'Continuer le comptage',
  }] : []
  return [...initial, ...retards, ...livraisons, ...prets, ...retours, ...bloques]
}

/** Ce que dit la tuile « Compter » : le comptage ouvert, sinon le comptage de départ pas fini. */
export function comptageEnCours(d) {
  const c = d.comptages?.[0] ?? (d.comptage_initial && !d.comptage_initial.fini ? d.comptage_initial : null)
  return c && nombre(c.total) > 0 ? c : null
}
