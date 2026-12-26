import { genreArticle } from '../../dessin/genreArticle'
import { compte, equipeDite, lieu, majuscule, nomCourt, quantite } from '../../commun/mots'
import {
  jourDe, majQuand, manques, nombre, parUrgence, partiesManque, quand, quandArrive, resume, versCharger, versRendre,
} from './phrases'

const fiche = (a) => (a?.produit_id ? `/stock/produits/${a.produit_id}` : null)

const ouvertes = (d) => (d.comptages ?? []).filter((c) => nombre(c.comptes) < nombre(c.total))
const auDepot = (c) => lieu(c.lieu ?? '') === 'Dépôt'

/* « À faire, par urgence » : retard, pose du jour, livraisons, chargements prêts, retours, ce qui manque, déjà chargé.
   `or` = le bouton doré que ce compte peut faire depuis cette ligne (sinon absent). */
export function lignesDuJour(d, moi = null) {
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
  const chantiers = [...(d.a_charger ?? [])].filter((c) => !c.charge).sort(parUrgence(genere))
  const pose = (c) => quand(c.installation.date_pose, genere)
  const prets = []
  const bloques = []
  // La pose du jour passe devant les livraisons.
  const duJour = []
  for (const c of chantiers) {
    const titre = `Charger ${c.installation.nom}`
    const manque = manques(c)
    const date = c.installation.date_pose
    const jour = jourDe(c, genere)
    const proche = jour !== null
    const retard = jour === 'en_retard'
    const charger = droits.charger && (manque.length === 0 || proche) ? versCharger(c) : null
    const commun = { cle: `charger-${c.installation.id}`, to: charger, or: charger ? titre : null }
    const vers = jour === 'aujourdhui' ? duJour : null
    // Commencé par un autre que moi : la ligne le dit, où il en est, et qu'on peut reprendre.
    const autre = c.commence_par && c.commence_par !== moi ? c.commence_par : null
    if (manque.length) {
      const { fort, suite } = partiesManque(manque)
      const arrive = quandArrive(manque, date, genere)
      ;(vers ?? bloques).push({
        ...commun, to: charger ?? fiche(manque[0]), genre: genreArticle(manque[0]), titre: c.installation.nom,
        alerte: fort, complement: suite, sansIcone: true, suite: [retard && 'En retard.', arrive, autre && `Commencé par ${autre}.`].filter(Boolean).join(' ') || null,
      })
    } else {
      const total = quantite(nombre(c.articles_total))
      const avance = autre ? `commencé par ${autre}, ${quantite(nombre(c.articles_prets))} sur ${total}`
        : `${compte(nombre(c.articles_prets), 'prêt')} sur ${total}`
      const phrase = [pose(c) ? `Pose ${pose(c)}` : null, pose(c) ? avance : majuscule(avance),
        autre && charger ? 'Reprendre' : null].filter(Boolean).join(' · ')
      ;(vers ?? prets).push({
        ...commun, camion: true, titre,
        ...(retard ? { alerte: 'En retard', suite: phrase } : { phrase }),
      })
    }
  }
  // Déjà chargé : dit, sans geste ni bouton doré.
  const charges = (d.a_charger ?? []).filter((c) => c.charge).sort(parUrgence(genere)).map((c) => ({
    cle: `charge-${c.installation.id}`, camion: true, titre: c.installation.nom, to: null, or: null,
    phrase: ['Chargé', pose(c) ? `pose ${pose(c)}` : null].filter(Boolean).join(' · '),
  }))
  const retours = (d.a_rendre ?? []).map((r) => {
    const to = droits.charger ? versRendre(r) : null
    return {
      cle: `rendre-${r.installation_id}`, genre: genreArticle(r.articles?.[0]), to,
      titre: `Rendre, ${r.equipe ? equipeDite(r.equipe) : r.emplacement?.nom ?? r.nom}`, phrase: resume(r.articles, 'quantite'),
      or: to ? 'Rendre du matériel' : null,
    }
  })
  const debut = d.comptage_initial
  // La feuille du dépôt déjà ouverte dit le compte, pas le bilan du démarrage.
  const feuille = ouvertes(d).find(auDepot)
  const compte_ = feuille ?? debut
  const initial = debut && !debut.fini && droits.compter ? [{
    cle: 'comptage-initial', genre: null, titre: 'Comptage de départ',
    to: feuille ? `/stock/inventaire?comptage=${feuille.id}` : '/stock/inventaire',
    phrase: `${feuille ? 'Dépôt : ' : ''}${quantite(compte_.comptes)} articles comptés sur ${quantite(compte_.total)}`,
    or: 'Continuer le comptage',
  }] : []
  return [...initial, ...retards, ...duJour, ...livraisons, ...prets, ...retours, ...bloques, ...charges]
}

/** Ce que dit la tuile « Compter » : le comptage ouvert, sinon le comptage de départ pas fini. */
export function comptageEnCours(d) {
  const libres = ouvertes(d)
  const c = libres.find(auDepot) ?? libres[0] ?? d.comptages?.[0]
    ?? (d.comptage_initial && !d.comptage_initial.fini ? d.comptage_initial : null)
  return c && nombre(c.total) > 0 ? c : null
}
