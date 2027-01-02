import { ShieldAlert } from 'lucide-react'
import { EmptyState } from './EmptyState'
import { Button } from './Button'
import { NOMS_DES_DROITS } from './nomsDesDroits'

/* TP-30 — pourquoi la page est refusée, à qui le demander. `adresseRefus`
   (router/moduleGating.js) pose la raison dans l'adresse ; sans raison connue,
   la phrase générale. */
function phraseDuRefus() {
  const q = new URLSearchParams(window.location.search)
  const droit = q.get('droit')
  const nom = Object.hasOwn(NOMS_DES_DROITS, droit ?? '') ? NOMS_DES_DROITS[droit] : null
  if (nom) return `Il vous manque le droit « ${nom} ». Demandez-le au Directeur : il l'ajoute à votre rôle.`
  const reserve = q.get('reserve')
  if (reserve === 'admin') return 'Cette page est réservée à la direction. Demandez au Directeur si vous en avez besoin.'
  if (reserve === 'responsable') return 'Cette page est réservée aux responsables et à la direction. Demandez au Directeur si vous en avez besoin.'
  return "Votre rôle ne permet pas d'accéder à cette page. Demandez au Directeur si vous en avez besoin."
}

/* VX131(c) — Écran 403 réutilisable, jumeau de `NotFound.jsx` : un refus de
   rôle/permission retombait sur un toast technique ou une redirection
   silencieuse vers /dashboard — jamais un écran dédié expliquant POURQUOI.
   `onHome` optionnel (sinon lien « / »), même contrat que `NotFound`. */
export function Forbidden({ onHome }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <EmptyState
        icon={ShieldAlert}
        tone="warning"
        title="Accès refusé"
        description={phraseDuRefus()}
        action={(
          <div className="flex flex-wrap justify-center gap-2">
            {window.history.length > 1 && (
              <Button variant="outline" onClick={() => window.history.back()}>Page précédente</Button>
            )}
            {onHome ? (
              <Button onClick={onHome}>Retour à l'accueil</Button>
            ) : (
              <Button asChild>
                <a href="/">Retour à l'accueil</a>
              </Button>
            )}
          </div>
        )}
        className="max-w-md border-solid"
      />
    </div>
  )
}

/* T4-X8-015/016 — un DROIT MANQUANT n'est pas une panne réseau. Vrai pour une
   réponse 403, qu'on tienne l'erreur axios (`response.status`) ou le corps
   rangé par un slice (`rejectWithValue(err.response.data)` : l'enveloppe du
   serveur porte `error.code = 'permission_denied'`, core/exceptions.py). */
export function estRefusDeDroit(erreur) {
  return erreur?.response?.status === 403
    || erreur?.error?.code === 'permission_denied'
    || erreur?.response?.data?.error?.code === 'permission_denied'
}

/* L'état d'un écran dont la lecture est refusée (403) : la phrase du droit,
   jamais « vérifiez votre connexion », sans « Réessayer » (réessayer ne
   donnera pas le droit) ni bouton de création. `objet` : « ce lead », « les
   factures »… */
export function RefusDeDroit({ objet, className = '' }) {
  return (
    <EmptyState
      icon={ShieldAlert}
      tone="warning"
      title="Accès refusé"
      description={`Vous n'avez pas le droit d'ouvrir ${objet}. Contactez un administrateur si vous pensez que c'est une erreur.`}
      className={className}
    />
  )
}

export default Forbidden
