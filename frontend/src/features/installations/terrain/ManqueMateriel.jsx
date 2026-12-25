import { useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import installationsApi from '../../../api/installationsApi'
import { useEnLigne } from '../../taches/lib/enLigne'
import { VoletSurPlace } from '../InterventionFieldExecution'
import { direDemande } from './direDemande'
import { phraseDuRefus } from './raisonEchec'

/* fin-tel (TelJournee A, comportement gelé n° 12/13 : le technicien ne voit
   aucun prix) — « Il me manque du matériel » s'ouvre en feuille basse SUR
   « Ma journée » au lieu de la page bureau « Nouvelle demande d'achat ».
   Même route de création qu'aujourd'hui (demande → ligne → soumettre) ; le
   chantier et l'intervention sont déjà renseignés ; la ligne part SANS montant
   (le serveur garde son défaut) ; « Annuler » referme la feuille. La demande a
   besoin du réseau : hors ligne, c'est dit et rien ne part. */
const HORS_LIGNE = 'Pas de réseau : la demande de matériel demande du réseau. Rien n’est envoyé ; réessayez dès qu’il revient.'

// T4-J5 — une prestation ne manque pas : le serveur ne sert pas la nature de la ligne, on
// écarte les intitulés de service (« Installation et mise en service », « Transport »).
const PRESTATION = /^(installation|mise en service|pose|transport|livraison|main[- ]d.(œ|oe)uvre|déplacement|étude)(?![\p{L}])/iu
const estArticle = (m) => !!m?.designation && !PRESTATION.test(m.designation.trim())

function refusEnClair(err) {
  const statut = err?.response?.status
  if (!err?.response) return HORS_LIGNE
  if (statut === 403) return 'Vous n’avez pas le droit de demander du matériel depuis le téléphone : prévenez votre responsable.'
  return `Demande non envoyée : ${phraseDuRefus(err, 'réessayez')}.`
}

export default function ManqueMateriel({ stop, libelleIntervention, ouvert, onFermer, onEnvoyee }) {
  const enLigne = useEnLigne()
  const [materiel, setMateriel] = useState([])
  const [nonLu, setNonLu] = useState(false)
  const [designation, setDesignation] = useState('')
  const [quantite, setQuantite] = useState('1')
  const [note, setNote] = useState('')
  const [refus, setRefus] = useState(null)
  const [busy, setBusy] = useState(false)
  // Reprise : une demande créée dont la ligne ou la soumission a échoué n'est
  // jamais recréée au nouvel essai.
  const reprise = useRef({ id: null, ligne: false })

  useEffect(() => {
    if (!ouvert || !stop?.id) return undefined
    let vivant = true
    installationsApi.getPreparation(stop.id)
      .then((r) => { if (vivant) { setNonLu(false); setMateriel((r?.data?.materiel ?? []).filter(estArticle)) } })
      .catch(() => { if (vivant) { setNonLu(true); setMateriel([]) } })
    return () => { vivant = false }
  }, [ouvert, stop?.id])

  const choisir = (id) => {
    const m = materiel.find((x) => String(x.id) === id)
    if (!m) return
    setDesignation(m.designation)
    const q = Number(m.quantite_manquante) > 0 ? m.quantite_manquante : m.quantite_requise
    if (Number(q) > 0) setQuantite(String(q))
  }

  const fermer = () => { setRefus(null); onFermer() }

  const envoyer = async (e) => {
    e.preventDefault()
    if (busy) return
    const texte = designation.trim()
    const q = Number(String(quantite).replace(',', '.'))
    if (!texte) { setRefus('Désignation : dites quel matériel manque.'); return }
    if (!(q > 0)) { setRefus('Quantité : indiquez un nombre supérieur à zéro.'); return }
    if (!enLigne) { setRefus(HORS_LIGNE); return }
    setBusy(true); setRefus(null)
    try {
      let id = reprise.current.id
      if (id == null) {
        const res = await installationsApi.createDemandeAchat({
          objet: `Besoin non prévu — intervention #${stop.id}`,
          chantier: stop.installation,
          priorite: 'normale',
          note: [note.trim(), 'Demandé depuis « Ma journée ».'].filter(Boolean).join('\n'),
        })
        id = res.data.id
        reprise.current = { id, ligne: false }
      }
      if (!reprise.current.ligne) {
        await installationsApi.createDemandeAchatLigne({ demande: id, designation: texte, quantite: q })
        reprise.current.ligne = true
      }
      await installationsApi.soumettreDemandeAchat(id)
      reprise.current = { id: null, ligne: false }
      setDesignation(''); setQuantite('1'); setNote('')
      onEnvoyee?.(direDemande({ designation: texte, quantite: q }))
      onFermer()
    } catch (err) {
      setRefus(refusEnClair(err))
    } finally { setBusy(false) }
  }

  return (
    <VoletSurPlace titre="Il me manque du matériel" ouvert={ouvert} onFermer={fermer}
      description="Votre responsable reçoit la demande. Le chantier et l’intervention sont déjà renseignés.">
      {stop && (
        <form className="ch-manque" noValidate onSubmit={envoyer}>
          <dl className="ch-manque__contexte">
            <div><dt>Chantier</dt><dd>{[stop.client_nom, stop.installation_reference].filter(Boolean).join(' · ') || '—'}</dd></div>
            <div><dt>Intervention</dt><dd>{libelleIntervention || '—'}</dd></div>
          </dl>
          {!enLigne && <p role="status" className="ch-manque__refus">{HORS_LIGNE}</p>}
          {enLigne && nonLu && <p role="status">Liste du chantier non chargée : écrivez la désignation.</p>}
          {materiel.length > 0 && (
            <label className="ch-manque__champ">
              <span>Choisir dans le matériel du chantier</span>
              <select value="" onChange={(e) => choisir(e.target.value)}>
                <option value="">— Choisir —</option>
                {materiel.map((m) => <option key={m.id} value={String(m.id)}>{m.designation}</option>)}
              </select>
            </label>)}
          <label className="ch-manque__champ">
            <span>Désignation</span>
            <input type="text" value={designation} autoComplete="off"
              placeholder="Ex. : rail de fixation 4,2 m" onChange={(e) => setDesignation(e.target.value)} />
          </label>
          <label className="ch-manque__champ">
            <span>Quantité</span>
            <input type="number" inputMode="decimal" step="any" min="0" value={quantite}
              onChange={(e) => setQuantite(e.target.value)} />
          </label>
          <label className="ch-manque__champ">
            <span>Note</span>
            <textarea rows={2} value={note} placeholder="Pour quand, où le déposer…"
              onChange={(e) => setNote(e.target.value)} />
          </label>
          {refus && <p role="alert" className="ch-manque__refus">{refus}</p>}
          <div className="ch-manque__actions">
            <button type="button" className="ch-manque__annuler" onClick={fermer}>Annuler</button>
            <button type="submit" className="ch-manque__envoyer" disabled={busy || !enLigne}>
              <Send className="size-5" aria-hidden="true" /> {busy ? 'Envoi…' : 'Envoyer la demande'}
            </button>
          </div>
        </form>)}
    </VoletSurPlace>
  )
}
