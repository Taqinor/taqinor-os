import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import crmApi from '../../../api/crmApi'
import { Button } from '../../../ui'
import Piece from './coque/Piece'

/* L5S-158/159 — la vraie fiche, à droite de la file (large) ou par-dessus (étroite, téléphone). Elle garde ses propres
   gestes et sa propre croix ; `onModifiee(lead)` prévient la file, qui ne relit que cette fiche. */
// Chargée à l'ouverture : la fiche importe des pièces de la file, et elle est lourde.
const LeadWorkspace = lazy(() => import('../workspace/LeadWorkspace'))
const SigneDialog = lazy(() => import('../../../pages/crm/leads/SigneDialog'))

const PHRASES = { 403: 'Votre compte n’a pas le droit de voir cette fiche.', 404: 'Cette fiche n’existe plus.' }

// Montée avec la fiche (ou avec sa panne) : l'attente est finie.
function Arrivee({ signaler }) {
  useEffect(() => { signaler?.() }, [signaler])
  return null
}

export default function FicheACote({ lead, large, onModifiee, onFermer, onPrete }) {
  const [fiche, setFiche] = useState(null)
  const [panne, setPanne] = useState('')
  const [essai, setEssai] = useState(0)
  // « Signé » refusé par le serveur : sa fenêtre se rouvre avec la saisie et l'erreur, comme sur la page de la fiche.
  const [signe, setSigne] = useState(null)
  const affichee = useRef(lead)
  useEffect(() => {
    let active = true
    affichee.current = lead
    crmApi.getLead(lead)
      .then((r) => { if (active) { setFiche(r.data); setPanne('') } })
      .catch((err) => {
        if (active) { setFiche(null); setPanne(PHRASES[err?.response?.status] ?? 'La fiche n’a pas pu être lue.') }
      })
    return () => { active = false }
  }, [lead, essai])

  const relire = () => {
    onModifiee?.(lead)
    return crmApi.getLead(lead).then((r) => { if (affichee.current === lead) setFiche(r.data) })
      .catch(() => console.warn('FicheACote : relecture impossible, la fiche affichée est gardée.'))
  }
  const rouvrirSigne = (laFiche, echec) => {
    if (echec) setSigne({ fiche: laFiche, saisie: { ...echec.saisie, erreurs: echec.erreurs } })
  }

  const prete = fiche?.id === lead
  const attente = (
    <div className="cs-fiche__attente">
      {panne && <Arrivee signaler={onPrete} />}
      <p role={panne ? 'alert' : 'status'}>{panne || 'La fiche s’ouvre…'}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {panne && <Button type="button" variant="outline" onClick={() => { setPanne(''); setEssai((n) => n + 1) }}>Réessayer</Button>}
        <Button type="button" variant="ghost" onClick={onFermer}>Fermer la fiche</Button>
      </div>
    </div>
  )
  const contenu = prete ? (
    <Suspense fallback={attente}>
      <LeadWorkspace
        key={lead} variant={large ? 'page' : 'dialog'} lead={fiche}
        onClose={onFermer} onSaved={relire} onSigneRefuse={rouvrirSigne}
      />
      <Arrivee signaler={onPrete} />
      {signe && (
        <SigneDialog
          lead={signe.fiche} saisieInitiale={signe.saisie}
          onClose={() => { setSigne(null); relire() }} onConfirmed={() => setSigne(null)}
          onAccepted={relire} onFailed={(echec) => { relire(); rouvrirSigne(signe.fiche, echec) }}
        />
      )}
    </Suspense>
  ) : attente
  return large || !prete
    ? <Piece className="cs-fiche" aria-label="Fiche ouverte à côté" data-testid="fiche-a-cote">{contenu}</Piece>
    : contenu
}
