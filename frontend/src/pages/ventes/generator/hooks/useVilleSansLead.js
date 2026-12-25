// R11-20 — devis SANS lead : ce que seul le générateur peut dire (la ville et les
// phases du compteur). Une saisie ne vaut que pour le client où elle a été faite ;
// à la réouverture, le devis rend ce qu'il a enregistré (`enregistrees`).
import { useEffect, useState } from 'react'
import ventesApi from '../../../../api/ventesApi'

export function useSaisiesSansLead(clientId, enregistrees) {
  const client = String(clientId || '')
  const [saisie, setSaisie] = useState({ client: '' })
  const propre = saisie.client === client ? saisie : {}
  const reprise = enregistrees?.client === client ? enregistrees : {}
  const poser = (cle) => (valeur) => setSaisie({ ...propre, client, [cle]: valeur })
  return {
    ville: propre.ville ?? reprise.ville ?? '',
    phase: propre.phase ?? reprise.phase ?? '',
    // Une valeur enregistrée puis vidée à l'écran : elle doit être RETIRÉE du devis.
    villeEffacee: propre.ville === '' && Boolean(reprise.ville),
    phaseEffacee: propre.phase === '' && Boolean(reprise.phase),
    setVille: poser('ville'),
    setPhase: poser('phase'),
  }
}

// Le client d'un devis sans lead, pré-rempli par ?client= (plein écran, sans lead :
// un lead résout le client côté serveur), et ses saisies propres.
export function useClientDuDevis(embedded, searchParams, enregistrees) {
  const [clientId, setClientId] = useState(
    () => (!embedded && searchParams.get('client') && !searchParams.get('lead'))
      ? String(searchParams.get('client'))
      : '',
  )
  return { clientId, setClientId, sansLead: useSaisiesSansLead(clientId, enregistrees) }
}

function useLieuSeul(actif, clientId, ville) {
  const [lieu, setLieu] = useState(null)
  const client = Number(clientId) || null
  useEffect(() => {
    if (!actif) return undefined
    let vivant = true
    const corps = {
      lead: null, calepinage: null, imposes: {}, lieu: true, ...(client ? { client } : {}),
      entrees: { type_installation: 'residentiel', ...(ville ? { ville } : {}) },
    }
    // Une panne laisse la ville enregistrée seule à l'écran.
    Promise.resolve().then(() => ventesApi.apercuConception(corps))
      .then((r) => { if (vivant) setLieu(r?.data?.lieu || null) })
      .catch(() => {})
    return () => { vivant = false }
  }, [actif, client, ville])
  return actif ? lieu : null
}

// Un devis parti ne change pas de ville : son calcul garde la ville FIGÉE du
// document (`villeFigee`), jamais celle de la fiche du client d'aujourd'hui.
const estParti = (editId, editDevis) => Boolean(editId && editDevis && editDevis.statut !== 'brouillon')

export function lieuDuCalcul({ editId, editDevis, clientId, ville }) {
  if (!estParti(editId, editDevis)) return { clientId, ville }
  return { clientId: null, ville: ville || editDevis.saisiesSansLead?.villeFigee || '' }
}

// Ce que le champ affiche. Résidentiel seul pour la liste servie et la
// réouverture. La ville du client n'est dite que tant que le serveur la suit :
// à la création et sur un brouillon (un devis parti ne change pas de ville).
export function useChampDeLaVille({
  sansLead, conception, refus, apercuDemande, modeInstallation, leadId, clientId, editId, editDevis,
}) {
  const residentiel = modeInstallation === 'residentiel'
  const reouverture = Boolean(residentiel && editId && editDevis && !leadId)
  // Devis rouvert SANS facture : l'écran ne demande aucun aperçu, le champ
  // demande son lieu seul (aucun chiffre n'en est lu).
  const seul = useLieuSeul(reouverture && !apercuDemande, clientId, sansLead.ville)
  const lieu = residentiel ? (conception?.lieu || seul) : null
  return {
    refus,
    villes: lieu?.villes,
    duClient: !editId || editDevis?.statut === 'brouillon' ? lieu?.ville_du_client : '',
    enregistree: editDevis?.saisiesSansLead?.ville,
    figee: estParti(editId, editDevis) ? editDevis.saisiesSansLead?.villeFigee : '',
    reouverture,
    value: sansLead.ville,
    onChange: sansLead.setVille,
    phase: sansLead.phase,
    onPhase: residentiel ? sansLead.setPhase : null,
  }
}
