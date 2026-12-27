// CADV134 — « Visite faite » en un geste (décision de Reda du 12/12/2026 : les
// visites se font sans être notées). Bouton seulement pour une visite
// brouillon / en cours datée d'aujourd'hui ou avant ; la boîte de confirmation
// DIT la suite AVANT le geste ; puis `terminer {constat: true}` (CADV133,
// contrat `ajout_cadv133_constat`) et l'encadré « Devis final » (CADV124).
// Un refus du serveur (409) s'affiche tel quel sous le bouton.
import { useState } from 'react'
import visitesApi from '../../api/visitesApi'
import { Button } from '../../ui'
import { useConfirm } from '../../providers/confirm-context'
import DevisFinalPropose, { PHRASE_RESTE_A_COCHER } from './DevisFinalPropose'

/** Même seuil que le serveur (`JOURS_CONSTAT_AVEC_DEBRIEF`). */
export const JOURS_AVEC_DEBRIEF = 3

function jourLocal(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Jours écoulés depuis `date_prevue` (« AAAA-MM-JJ »), ou null. */
function joursDepuis(datePrevue, aujourdhui = jourLocal()) {
  if (!datePrevue) return null
  return Math.round((Date.parse(aujourdhui) - Date.parse(String(datePrevue).slice(0, 10))) / 86400000)
}

function peutConstater(visite, aujourdhui = jourLocal()) {
  const jours = joursDepuis(visite?.date_prevue, aujourdhui)
  return ['brouillon', 'en_cours'].includes(visite?.statut) && jours != null && jours >= 0
}

function phraseSuite(visite, aujourdhui = jourLocal()) {
  // Z34 — sur la fiche d'exemple, ni appel ni note ne sont posés : ne pas l'annoncer.
  if (visite.exemple) return 'Répétition : la visite d’exemple sera notée faite. Rien n’est réellement posé.'
  return joursDepuis(visite?.date_prevue, aujourdhui) < JOURS_AVEC_DEBRIEF
    ? 'La visite sera notée faite, sans relevé. Un appel « Débrief visite » sera posé pour demain '
      + '(ou la préparation du devis si aucun devis n’est encore parti).'
    : 'La visite sera notée faite, sans relevé. Aucune relance : visite ancienne, seule une note '
      + 'est ajoutée au dossier.'
}

// `onFait(agregat)` : l'écran met sa carte à jour (R2-09) ; `resultat` (option) :
// l'agrégat gardé par l'écran, quand la carte change de section au rendu
// suivant (Ma journée : « Faites ») et que ce bouton est remonté.
export default function VisiteFaiteBouton({ visite, onFait, resultat }) {
  const confirm = useConfirm()
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState(null)
  // T2-01 — l'agrégat local est rangé AVEC l'id de sa visite : un bouton réutilisé
  // pour une autre visite (même place à l'écran) ne porte jamais l'état d'une autre.
  const [faiteLocale, setFaite] = useState(null)
  const faite = resultat ?? (faiteLocale?.id === visite?.id ? faiteLocale.data : null)

  if (faite) {
    const propose = faite.devis_final_propose
    // R2-03 — qui ne peut pas cocher sait que quelqu'un d'autre le fera.
    const resteACocher = propose?.peut_cocher === false && !propose.deja_final
    return (
      <div className="space-y-2" data-testid={`visite-faite-${visite.id}`}>
        <p role="status" className="text-sm font-medium">
          {resteACocher ? `Visite notée faite. ${PHRASE_RESTE_A_COCHER}` : 'Visite notée faite.'}
        </p>
        {!resteACocher && <DevisFinalPropose key={propose?.devis_id ?? 'aucun'} propose={propose} />}
      </div>
    )
  }
  if (!peutConstater(visite)) return null

  const constater = async () => {
    const ok = await confirm({
      title: 'Noter cette visite comme faite ?',
      description: phraseSuite(visite),
      confirmLabel: 'Visite faite',
      cancelLabel: 'Annuler',
      destructive: false,
    })
    if (!ok) return
    setEnCours(true)
    setErreur(null)
    try {
      const { data } = await visitesApi.constaterVisite(visite.id)
      setFaite({ id: visite.id, data })
      onFait?.(data)
    } catch (err) {
      setErreur(err?.response?.data?.detail
        || 'La visite n’a pas pu être notée faite : vérifiez votre connexion puis réessayez.')
    } finally {
      setEnCours(false)
    }
  }

  const nom = visite.lead_nom ?? visite.client_panel?.lead_nom
  return (
    <div className="space-y-1">
      <Button
        type="button" variant="outline" className="min-h-12 w-full" disabled={enCours}
        aria-label={nom ? `Visite faite — ${nom}` : 'Visite faite'}
        onClick={(e) => { e.stopPropagation(); constater() }}
      >
        {enCours ? 'Enregistrement…' : 'Visite faite'}
      </Button>
      {erreur && <p role="alert" className="text-xs text-destructive" data-testid="visite-faite-erreur">{erreur}</p>}
    </div>
  )
}
