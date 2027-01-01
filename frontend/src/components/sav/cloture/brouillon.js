// D11 / XS-S7 — ce qui est tapé à la clôture survit à un rechargement. Gardé
// sur le téléphone par société + compte + ticket, 7 jours au plus. Seuls les
// champs listés ici sont écrits : ni jeton, ni montant, ni pièce, ni photo.
import { useContext, useEffect, useMemo, useState } from 'react'
import { ReactReduxContext } from 'react-redux'
import useDraftAutosave from '../../../ui/useDraftAutosave'

const NOM = 'sav-cloture:'
// Le préfixe que `useDraftAutosave` pose devant chaque clé.
const PREFIXE = `taqinor:draft:${NOM}`
const DUREE_MS = 7 * 24 * 3600 * 1000

// Champ de la saisie → envoi qui le porte. Une fois parti, il n'est plus gardé
// (le reprendre écrirait la même note deux fois).
const CHAMPS = {
  cause: 'champs', remede: 'champs', sansCause: 'champs', sansRemede: 'champs', canal: 'champs',
  motifCause: 'motifs', motifRemede: 'motifs',
  compteRendu: 'compte-rendu', intervention: 'compte-rendu',
}

const cleDe = (auth, ticketId) => {
  const compte = auth?.user?.id
  const societe = auth?.user?.active_company_id ?? auth?.user?.company_id
  return compte && societe ? `${NOM}${societe}:${compte}:${ticketId}` : null
}

function perime(cle) {
  try {
    const { savedAt } = JSON.parse(window.localStorage.getItem(cle))
    return !(Date.now() - Date.parse(savedAt) < DUREE_MS)
  } catch {
    return true
  }
}

// Y compris les brouillons de tickets qu'on ne rouvrira jamais.
function purgerPerimes() {
  try {
    Object.keys(window.localStorage)
      .filter((cle) => cle.startsWith(PREFIXE) && perime(cle))
      .forEach((cle) => window.localStorage.removeItem(cle))
  } catch {
    /* stockage indisponible : rien à purger */
  }
}

export default function useBrouillonCloture(ticketId, saisie, partis) {
  // Le store est lu par son contexte, comme `useDroitMetier` : sans lui (rendu
  // isolé) il n'y a simplement pas de brouillon.
  const store = useContext(ReactReduxContext)?.store
  const [cle] = useState(() => cleDe(store?.getState().auth, ticketId))
  const [initiale] = useState(() => saisie)
  useState(purgerPerimes) // avant la lecture ci-dessous
  const json = JSON.stringify(Object.fromEntries(Object.entries(CHAMPS)
    .filter(([champ, envoi]) => !partis[envoi] && saisie[champ] !== initiale[champ])
    .map(([champ]) => [champ, saisie[champ]])))
  const texte = useMemo(() => JSON.parse(json), [json])
  const vide = json === '{}'
  const termine = !!partis.termine
  const { restored, restore, discard, clear } = useDraftAutosave(cle, texte, { enabled: !vide && !termine })

  // Tout effacé à la main (ou tout parti) : rien à proposer la prochaine fois.
  useEffect(() => { if (vide && !restored) clear() }, [vide, restored, clear])

  const reprendre = () => Object.fromEntries(
    Object.entries(restore() ?? {}).filter(([champ]) => champ in CHAMPS))

  return { retrouve: restored, reprendre, effacer: discard, oublier: clear }
}
