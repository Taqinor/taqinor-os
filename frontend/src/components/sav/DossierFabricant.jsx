// XS-F10 / D4 — « Retour au fabricant » : étapes, pièces attendues, échéances
// et gestes du dossier. Tout est calculé par le serveur ; l'écran affiche.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, X } from 'lucide-react'
import savApi from '../../api/savApi'
import useDroitBureau from '../../features/sav/useDroitBureau'
import useOuvreReglages from '../../features/sav/useOuvreReglages'
import { Button, Card, Input, toast } from '../../ui'

const jourFR = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR') : '')
const aujourdhui = () => new Date().toLocaleDateString('en-CA')

const QUI = { nous: "À nous d'agir.", fabricant: "Au fabricant d'agir." }
const GESTES = {
  accord: "Noter l'accord reçu",
  piece: 'Noter la pièce reçue',
  renvoyee: "Noter l'ancienne pièce renvoyée",
}
const FOURNI = {
  facture: ['Fournie', 'Manquante'],
  photos: ['Fournies', 'Manquantes'],
  numero_serie: ['Fourni', 'Manquant'],
  code_erreur: ['Noté', 'Manquant'],
}

// Gestes possibles maintenant, dans l'ordre des étapes.
function gestesPossibles(dossier) {
  const fait = Object.fromEntries(dossier.etapes.map((e) => [e.cle, e.fait]))
  if (fait.clos || !fait.envoye) return []
  if (!fait.accord) return ['accord']
  return ['piece', 'renvoyee'].filter((c) => !fait[c])
}

function messageRefus(err) {
  const d = err?.response?.data
  const premier = d && typeof d === 'object' ? Object.values(d).flat()[0] : null
  return typeof premier === 'string' ? premier : 'Enregistrement impossible.'
}

function Etapes({ etapes }) {
  return (
    <ol aria-label="Étapes du retour" className="flex flex-col gap-1 text-sm">
      {etapes.map((e, i) => (
        <li key={e.cle} className="flex items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border text-xs">
            {e.fait ? <Check className="size-3.5" aria-label="fait" /> : i + 1}
          </span>
          <span className={e.fait ? 'font-medium' : 'text-muted-foreground'}>{e.libelle}</span>
          {e.fait && e.date && <span className="text-xs text-muted-foreground">le {jourFR(e.date)}</span>}
        </li>
      ))}
    </ol>
  )
}

function Pieces({ dossier, peutEcrire, envoyer }) {
  const [code, setCode] = useState('')
  return (
    <section aria-label="Pièces attendues" className="flex flex-col gap-1 text-sm">
      <h4 className="font-semibold">Pièces attendues</h4>
      {dossier.incomplet && <p className="text-warning">{dossier.incomplet}</p>}
      <ul className="flex flex-col">
        {dossier.pieces.map((p) => (
          <li key={p.cle} className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-border last:border-b-0">
            <span>{p.libelle}</span>
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">
                {(FOURNI[p.cle] ?? FOURNI.numero_serie)[p.fourni ? 0 : 1]}
                {p.valeur ? ` : ${p.valeur}` : ''}
              </span>
              {peutEcrire && (p.cle === 'facture' || p.cle === 'photos') && (
                <Button type="button" size="sm" variant="outline" className="max-sm:min-h-11"
                        aria-label={`${p.fourni ? 'Décocher' : 'Cocher'} : ${p.libelle}`}
                        onClick={() => envoyer(() => savApi.cocherPiecesDossier(dossier.id, { [p.cle]: !p.fourni }))}>
                  {p.fourni ? 'Décocher' : 'Cocher'}
                </Button>
              )}
              {peutEcrire && p.cle === 'code_erreur' && (
                <>
                  <Input aria-label="Code d'erreur à noter" className="h-11 w-28" maxLength={50}
                         value={code} onChange={(e) => setCode(e.target.value)} />
                  <Button type="button" size="sm" variant="outline" className="max-sm:min-h-11"
                          disabled={!code.trim()}
                          onClick={() => envoyer(() => savApi.cocherPiecesDossier(dossier.id, { code_erreur: code }))}>
                    Noter
                  </Button>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Echeances({ dossier }) {
  const ouvreReglages = useOuvreReglages()
  if (!dossier.echeances.length) return null
  return (
    <section aria-label="Échéances" className="flex flex-col gap-1 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold">Échéances</h4>
        {ouvreReglages && (
          <Link to="/sav/parametres" className="focus-ring inline-flex min-h-11 items-center underline">
            Régler les délais {dossier.marque}
          </Link>
        )}
      </div>
      {dossier.echeances.map((e) => (
        <p key={e.cle} className="flex flex-wrap justify-between gap-2">
          <span>{e.libelle}</span>
          <span className={e.en_retard ? 'font-medium text-destructive' : 'text-muted-foreground'}>
            {e.date ? `avant le ${jourFR(e.date)}${e.en_retard ? ', en retard' : ''}` : e.texte}
          </span>
        </p>
      ))}
    </section>
  )
}

function Gestes({ dossier, envoyer, enCours }) {
  const [jour, setJour] = useState(aujourdhui)
  const [relance, setRelance] = useState(dossier.relance_le ?? '')
  const gestes = gestesPossibles(dossier)
  if (dossier.etapes.at(-1)?.fait) return null
  return (
    <div className="flex flex-col gap-3">
      {!dossier.etapes[1]?.fait && (
        <p className="text-sm text-muted-foreground">
          Envoyez le dossier au fabricant, puis passez le statut à « Envoyé au fournisseur ».
        </p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          Relancer le fabricant
          <Input type="date" className="h-11" value={relance} onChange={(e) => setRelance(e.target.value)} />
        </label>
        <Button type="button" variant="outline" className="min-h-11" disabled={enCours}
                onClick={() => envoyer(() => savApi.relancerDossier(dossier.id, relance))}>
          Enregistrer la relance
        </Button>
      </div>
      {gestes.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm">
            Date du geste
            <Input type="date" className="h-11" max={aujourdhui()} value={jour}
                   onChange={(e) => setJour(e.target.value)} />
          </label>
          {gestes.map((etape, i) => (
            <Button key={etape} type="button" className="min-h-11" disabled={enCours}
                    variant={i === 0 ? 'default' : 'outline'}
                    onClick={() => envoyer(() => savApi.noterEtapeDossier(dossier.id, { etape, date: jour }))}>
              {GESTES[etape]}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}

function Dossier({ initial, onChange, onFermer }) {
  const [dossier, setDossier] = useState(initial)
  const [enCours, setEnCours] = useState(false)
  const peutEcrire = useDroitBureau()
  const envoyer = async (appel) => {
    setEnCours(true)
    try {
      setDossier((await appel()).data)
      onChange?.()
    } catch (err) {
      toast.error(messageRefus(err))
    } finally { setEnCours(false) }
  }
  const envoye = dossier.etapes[1]
  return (
    <Card className="flex flex-col gap-4 p-4">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">Retour au fabricant</h3>
          <p className="text-sm text-muted-foreground">
            {[dossier.ticket_reference && `Ticket ${dossier.ticket_reference}`,
              dossier.produit, envoye?.date && `dossier envoyé le ${jourFR(envoye.date)}`,
              dossier.relance_le && `à relancer le ${jourFR(dossier.relance_le)}`,
            ].filter(Boolean).join(' · ')}
          </p>
          {dossier.qui_agit && <p className="text-sm font-medium">{QUI[dossier.qui_agit]}</p>}
        </div>
        {onFermer && (
          <Button type="button" variant="ghost" className="min-h-11 min-w-11" aria-label="Fermer le dossier"
                  onClick={onFermer}>
            <X />
          </Button>
        )}
      </header>
      <Etapes etapes={dossier.etapes} />
      {dossier.rappel && <p className="text-sm font-medium">{dossier.rappel}</p>}
      <Pieces dossier={dossier} peutEcrire={peutEcrire} envoyer={envoyer} />
      <Echeances dossier={dossier} />
      {peutEcrire && <Gestes dossier={dossier} envoyer={envoyer} enCours={enCours} />}
    </Card>
  )
}

export default function DossierFabricant({ reclamationId, equipementId, onChange, onFermer }) {
  const [lu, setLu] = useState({ etat: 'chargement', liste: [] })
  useEffect(() => {
    let vivant = true
    const params = reclamationId ? { reclamation: reclamationId } : { equipement: equipementId }
    Promise.resolve()
      .then(() => savApi.getDossiersFabricant(params))
      .then((r) => { if (vivant) setLu({ etat: 'ok', liste: Array.isArray(r.data) ? r.data : [] }) })
      .catch(() => { if (vivant) setLu({ etat: 'panne', liste: [] }) })
    return () => { vivant = false }
  }, [reclamationId, equipementId])
  if (lu.etat === 'panne') {
    return <p className="text-sm text-muted-foreground">Le retour au fabricant n’a pas pu être lu.</p>
  }
  return lu.liste.map((d) => <Dossier key={d.id} initial={d} onChange={onChange} onFermer={onFermer} />)
}
