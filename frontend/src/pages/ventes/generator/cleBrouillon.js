// V-E-12 — LA CLÉ DU BROUILLON LOCAL D'UN DEVIS (module PUR, hors `window`).
// ---------------------------------------------------------------------------
// La clé suit la PORTE D'ENTRÉE de l'écran (`?edit=`, `?lead=`, `?client=`, ou
// rien), jamais le lead ou le client choisi ENSUITE : elle changeait alors en
// cours de saisie, et un rechargement de la même adresse cherchait le brouillon
// sous une autre clé que celle où il venait d'être écrit — saisie introuvable.
const PREFIXE = 'taqinor:draft:'

const lire = (magasin, cle) => {
  try { return JSON.parse(magasin?.getItem(PREFIXE + cle) ?? 'null') } catch { return null }
}

/** @param {{edit?, lead?, client?}} entree  la porte d'entrée de l'écran */
export function cleDeBase({ edit, lead, client } = {}) {
  if (edit) return `devis:edit:${edit}`
  if (lead) return `devis:lead:${lead}`
  return client ? `devis:client:${client}` : 'devis:new'
}

/**
 * La clé du compte connecté. Poste partagé : quand la clé de base porte la
 * saisie d'un AUTRE compte, celui-ci écrit à côté (`…:u<id>`) — elle n'est ni
 * montrée ni écrasée, et chacun retrouve la sienne.
 */
export function cleBrouillon(entree, utilisateur, magasin) {
  const base = cleDeBase(entree)
  if (utilisateur == null) return base
  const sienne = `${base}:u${utilisateur}`
  if (lire(magasin, sienne)) return sienne
  const auteur = lire(magasin, base)?.auteur
  return auteur != null && String(auteur) !== String(utilisateur) ? sienne : base
}

// ── UN SEUL DEVIS PAR SAISIE ─────────────────────────────────────────────────
// Le brouillon d'une CRÉATION porte `creation` dès que « Créer le devis » part :
//   { cle, corps }  la demande envoyée, issue encore inconnue ;
//   { devis: id }   le devis existe : la saisie, elle, est rangée sous SA clé d'édition.
const PREFIXE_DEVIS = `${PREFIXE}devis:`
const deCeCompte = (brouillon, utilisateur) => String(brouillon?.auteur ?? '') === String(utilisateur ?? '')

/** Le renvoi posé à la porte d'entrée vers le devis déjà créé (écrit AVEC chaque brouillon de ce devis). */
export const renvoiVersDevis = (porte, devis, auteur) => ({
  cle: porte, valeur: { ...(auteur == null ? {} : { auteur }), creation: { devis } },
})

/** L'id du devis que cette porte d'entrée a déjà créé, sans avoir fini de l'enregistrer ; sinon `null`. */
export function devisDejaCree(entree, utilisateur, magasin) {
  if (entree?.edit || entree?.auto) return null
  const brouillon = lire(magasin, cleBrouillon(entree, utilisateur, magasin))
  return deCeCompte(brouillon, utilisateur) ? brouillon?.creation?.devis ?? null : null
}

/** Le devis est enregistré (ou abandonné) : plus aucune porte n'y renvoie, sa saisie gardée est effacée. */
export function oublierDevis(devis, utilisateur, magasin) {
  if (devis == null || !magasin) return
  try {
    const edition = PREFIXE + cleDeBase({ edit: devis })
    Object.keys(magasin).filter((nom) => nom.startsWith(PREFIXE_DEVIS)).forEach((nom) => {
      const brouillon = lire(magasin, nom.slice(PREFIXE.length))
      const concerne = nom === edition || nom === `${edition}:u${utilisateur}`
        || String(brouillon?.creation?.devis ?? '') === String(devis)
      if (concerne && deCeCompte(brouillon, utilisateur)) magasin.removeItem(nom)
    })
  } catch (e) {
    console.warn('Saisie gardée non effacée : stockage de cet appareil indisponible.', e)
  }
}
