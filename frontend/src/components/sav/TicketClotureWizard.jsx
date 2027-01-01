// NTSRV30 — Assistant de clôture de ticket SAV (2 étapes).
//
// POURQUOI : la clôture en UN clic laisse partir des tickets sans cause ni
// remède codifiés (XSAV14) et sans enquête de satisfaction. Cet assistant
// rend ces deux gestes VISIBLES sans les rendre obligatoires à la création
// rapide d'un ticket :
//   (1) cause + remède — exigés SEULEMENT ici, jamais à la création ;
//   (2) canal de résolution + préparation du lien d'enquête (share_token
//       déjà existant, FG86/XSAV10) ; rien n'est envoyé au client.
// SOLMVP41 — l'étape « Créer un article KB » (branchée sur NTSRV19) est
// partie avec l'app kb (Groupe SOLMVP) : son endpoint `creerArticleDepuisTicket`
// n'existe plus côté serveur.
//
// L'ANCIEN RACCOURCI EST PRÉSERVÉ : « Clôture rapide » ferme le ticket en un
// clic comme aujourd'hui — un agent expert n'est jamais ralenti.
//
// Éléments de formulaire NATIFS (select / checkbox / button) : cet assistant
// doit rester montable partout (inbox NTSRV4, vue détail) sans dépendre d'un
// conteneur de dialogue particulier.
import { useEffect, useState } from 'react'
import savApi from '../../api/savApi'

const CANAUX_RESOLUTION = [
  { value: 'a_distance', label: 'À distance' },
  { value: 'sur_site', label: 'Sur site' },
]

/** Message d'erreur serveur lisible, sinon un repli français explicite. */
function messageErreur(erreur, repli) {
  const data = erreur?.response?.data
  if (typeof data === 'string' && data) return data
  if (data?.detail) return data.detail
  const premier = data && typeof data === 'object'
    ? Object.entries(data)[0]
    : null
  if (premier) {
    const [champ, valeur] = premier
    const texte = Array.isArray(valeur) ? valeur[0] : valeur
    return `${champ} : ${texte}`
  }
  return repli
}

export default function TicketClotureWizard({
  ticket, onTermine, onAnnuler, statutCible = 'cloture', onRefusNonFacture,
}) {
  // ASAV54 — monté sur le passage à « Résolu » OU « Clôturé » de la fiche.
  const enRevision = statutCible === 'resolu'
  const transition = (id) => (enRevision
    ? savApi.resoudreTicket(id) : savApi.cloturerTicket(id))
  const [etape, setEtape] = useState(1)
  const [causes, setCauses] = useState([])
  const [remedes, setRemedes] = useState([])
  const [cause, setCause] = useState(ticket?.cause ? String(ticket.cause) : '')
  const [remede, setRemede] = useState(
    ticket?.remede ? String(ticket.remede) : '')
  const [canal, setCanal] = useState(ticket?.canal_resolution || 'sur_site')
  const [enquete, setEnquete] = useState(true)
  const [erreurCause, setErreurCause] = useState('')
  const [erreurRemede, setErreurRemede] = useState('')
  const [erreur, setErreur] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [lienEnquete, setLienEnquete] = useState('')

  useEffect(() => {
    let vivant = true
    Promise.all([
      savApi.getCausesDefaillance(),
      savApi.getRemedesDefaillance(),
    ])
      .then(([repCauses, repRemedes]) => {
        if (!vivant) return
        const liste = (rep) => {
          const data = rep?.data
          return Array.isArray(data) ? data : (data?.results || [])
        }
        setCauses(liste(repCauses))
        setRemedes(liste(repRemedes))
      })
      .catch(() => {
        if (vivant) {
          setErreur('Référentiels cause/remède indisponibles pour le moment.')
        }
      })
    return () => { vivant = false }
  }, [])

  const validerEtape1 = () => {
    // Exigés SEULEMENT à cette étape : la création rapide d'un ticket n'est
    // jamais bloquée par ces deux champs.
    setErreurCause(cause ? '' : 'Choisissez la cause de la panne.')
    setErreurRemede(remede ? '' : 'Choisissez le remède appliqué.')
    if (!cause || !remede) return
    setEtape(2)
  }

  // ACSV105 — ticket facturable sans facture : la fiche propose le forçage
  // motivé (« Clôturer sans facture »), sans exiger de référentiel cause/remède.
  const renvoyerRefusNonFacture = (e) => {
    if (!onRefusNonFacture || e?.response?.data?.code !== 'ticket_non_facture') return false
    onRefusNonFacture(messageErreur(e, 'Ticket facturable sans facture.'))
    return true
  }

  const clotureRapide = async () => {
    setEnCours(true)
    setErreur('')
    try {
      await transition(ticket.id)
      onTermine?.({ rapide: true })
    } catch (e) {
      if (renvoyerRefusNonFacture(e)) return
      setErreur(messageErreur(e, 'La clôture a échoué. Réessayez.'))
    } finally {
      setEnCours(false)
    }
  }

  const terminer = async () => {
    setEnCours(true)
    setErreur('')
    try {
      // ASAV54/ASAV42 — la transition d'abord ; les champs seulement si elle
      // a réussi (un refus du serveur n'écrit rien).
      await transition(ticket.id)
      await savApi.updateTicket(ticket.id, {
        cause: Number(cause),
        remede: Number(remede),
        canal_resolution: canal,
      })
      let lien = ''
      if (enquete) {
        const rep = await savApi.lienClientTicket(ticket.id)
        lien = rep?.data?.url || ''
        setLienEnquete(lien)
      }
      onTermine?.({ rapide: false, lienEnquete: lien })
    } catch (e) {
      if (renvoyerRefusNonFacture(e)) return
      setErreur(messageErreur(e, 'La clôture a échoué. Réessayez.'))
    } finally {
      setEnCours(false)
    }
  }

  return (
    <section aria-label="Assistant de clôture" className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">
          {enRevision ? 'Résoudre' : 'Clôturer'} {ticket?.reference || 'le ticket'} — étape {etape} sur 2
        </h2>
        <button
          type="button"
          onClick={clotureRapide}
          disabled={enCours}
          className="text-sm underline"
        >
          Clôture rapide
        </button>
      </header>

      {erreur && (
        <p role="alert" className="text-sm text-destructive">{erreur}</p>
      )}

      {etape === 1 && (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Cause de la panne
            <select
              value={cause}
              onChange={(e) => { setCause(e.target.value); setErreurCause('') }}
            >
              <option value="">— Choisir —</option>
              {causes.map((c) => (
                <option key={c.id} value={String(c.id)}>{c.nom}</option>
              ))}
            </select>
          </label>
          {erreurCause && (
            <p role="alert" className="text-sm text-destructive">
              {erreurCause}
            </p>
          )}
          <label className="flex flex-col gap-1 text-sm">
            Remède appliqué
            <select
              value={remede}
              onChange={(e) => {
                setRemede(e.target.value); setErreurRemede('')
              }}
            >
              <option value="">— Choisir —</option>
              {remedes.map((r) => (
                <option key={r.id} value={String(r.id)}>{r.nom}</option>
              ))}
            </select>
          </label>
          {erreurRemede && (
            <p role="alert" className="text-sm text-destructive">
              {erreurRemede}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={validerEtape1}>Suivant</button>
            <button type="button" onClick={() => onAnnuler?.()}>Annuler</button>
          </div>
        </div>
      )}

      {etape === 2 && (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Canal de résolution
            <select value={canal} onChange={(e) => setCanal(e.target.value)}>
              {CANAUX_RESOLUTION.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={enquete}
              onChange={(e) => setEnquete(e.target.checked)}
            />
            Préparer le lien d'enquête à envoyer au client
          </label>
          {lienEnquete && (
            <code className="break-all text-xs text-muted-foreground">
              {lienEnquete}
            </code>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => setEtape(1)}>Précédent</button>
            <button type="button" onClick={terminer} disabled={enCours}>
              {enRevision ? 'Résoudre le ticket' : 'Clôturer le ticket'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
