// D3 / XS-F9 « Qui paie ? » : matériel, main-d'œuvre, déplacement. Les trois
// réponses viennent du serveur ; l'écran n'en déduit aucune. Posé HORS des
// formulaires de la fiche (la décision a le sien).
import { useId, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import savApi from '../../api/savApi'
import {
  Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
  Input, RadioGroup, RadioGroupItem, StatusPill, Textarea,
} from '../../ui'
import { formatDateFR, frError } from '../../pages/sav/ticketsLogique'
import { useLecture } from './useLecture'

const LIGNES = {
  materiel: { nom: 'Matériel', de: 'le matériel', couvert: 'Par la garantie de l’équipement' },
  main_oeuvre: { nom: 'Main-d’œuvre', de: 'la main-d’œuvre', couvert: 'Par la garantie de pose' },
  deplacement: { nom: 'Déplacement', de: 'le déplacement', couvert: 'Rien à facturer au client' },
}
const VERDICTS = {
  couvert: { mot: 'Couvert', ton: 'success' },
  payant: { mot: 'Payant', ton: 'warning' },
  a_confirmer: { mot: 'À confirmer', ton: 'neutral' },
}

const jourCourt = (iso) => new Date(`${iso}T00:00:00`)
  .toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

function jugement(donnees, ticket) {
  const { date_reference: jour, ticket: retenu } = donnees
  if (ticket) return `jugé au ${jourCourt(jour)}`
  return retenu
    ? `Jugé au ${formatDateFR(jour)}, jour d’ouverture du ticket ${retenu.reference}.`
    : `Jugé au ${formatDateFR(jour)}.`
}

function DetailLigne({ ligne, ticket }) {
  const { fin, source, verdict } = ligne
  if (ticket) {
    const borne = verdict === 'payant' ? 'terminée le' : 'jusqu’au'
    return <span>{source}{fin ? `, ${borne} ${formatDateFR(fin)}` : ''}</span>
  }
  return (
    <>
      <span className="block">{fin ? `Fin ${formatDateFR(fin)}` : 'Fin pas encore fixée'}</span>
      <span className="block">{verdict === 'a_confirmer' ? source : `D’après : ${source}`}</span>
    </>
  )
}

function Ligne({ ligne, ticket }) {
  const verdict = VERDICTS[ligne.verdict] ?? VERDICTS.a_confirmer
  return (
    <li className="border-b border-border py-2 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{LIGNES[ligne.ligne]?.nom ?? ligne.ligne}</span>
        <StatusPill tone={verdict.ton} label={verdict.mot} />
      </div>
      <div className="break-words text-xs text-muted-foreground">
        <DetailLigne ligne={ligne} ticket={ticket} />
      </div>
      {ligne.decide_le && (
        <p className="break-words text-xs text-muted-foreground">
          Décidé par {ligne.decide_par} le {formatDateFR(ligne.decide_le)}. Motif : {ligne.motif}
        </p>
      )}
    </li>
  )
}

function Choix({ valeur, mot, aide }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
      <RadioGroupItem value={valeur} aria-label={mot} className="mt-0.5" />
      <span className="text-sm">
        <span className="block font-medium">{mot}</span>
        {aide && <span className="block text-xs text-muted-foreground">{aide}</span>}
      </span>
    </label>
  )
}

// La décision va sur le ticket retenu par le serveur, sinon sur l'équipement.
function DialogueDecision({ donnees, id, onDecide, onFermer }) {
  const { ticket, lignes } = donnees
  const champMotif = useId()
  const [nom, setNom] = useState(
    () => (lignes.find((l) => l.verdict === 'a_confirmer') ?? lignes[0]).ligne)
  const [verdict, setVerdict] = useState('')
  const [fin, setFin] = useState('')
  const [motif, setMotif] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  const actuel = lignes.find((l) => l.ligne === nom)
  const texte = LIGNES[nom]
  const enregistrer = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    setEnvoi(true)
    setErreur(null)
    const saisie = { ligne: nom, verdict, motif: motif.trim(),
      ...(verdict === 'couvert' && fin ? { fin } : {}) }
    try {
      const reponse = ticket
        ? await savApi.deciderTicketCouverture(ticket.id, saisie)
        : await savApi.deciderEquipementCouverture(id, saisie)
      onDecide(reponse.data)
    } catch (err) {
      setErreur(frError(err, 'Décision non enregistrée.'))
      setEnvoi(false)
    }
  }
  return (
    <Dialog open onOpenChange={(ouvert) => { if (!ouvert) onFermer() }}>
      <DialogContent showClose={false}>
        <DialogHeader>
          <DialogTitle>Décider la couverture</DialogTitle>
          <DialogDescription>
            {`${texte.nom}${ticket ? `, ticket ${ticket.reference}` : ''}. Aujourd’hui : `}
            {`${VERDICTS[actuel.verdict].mot.toLowerCase()}.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={enregistrer} className="flex flex-col gap-3">
          <RadioGroup value={nom} onValueChange={setNom} aria-label="Quelle ligne ?"
                      className="flex flex-wrap gap-x-4 gap-y-0">
            {lignes.map((l) => <Choix key={l.ligne} valeur={l.ligne} mot={LIGNES[l.ligne].nom} />)}
          </RadioGroup>
          <p className="text-sm font-semibold">{`Qui paie ${texte.de} ?`}</p>
          <RadioGroup value={verdict} onValueChange={setVerdict} aria-label={`Qui paie ${texte.de} ?`}
                      className="gap-0">
            <Choix valeur="couvert" mot="Couvert" aide={texte.couvert} />
            <Choix valeur="payant" mot="Payant" aide="À annoncer au client avant la prochaine visite" />
          </RadioGroup>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Fin de couverture, si couvert
            <Input type="date" className="min-h-11" value={fin} disabled={verdict === 'payant'}
                   onChange={(e) => setFin(e.target.value)} />
          </label>
          <div className="flex flex-col gap-1">
            <label htmlFor={champMotif} className="text-sm font-medium">Motif (obligatoire)</label>
            <Textarea id={champMotif} rows={3} maxLength={500} value={motif}
                      onChange={(e) => setMotif(e.target.value)} />
          </div>
          <p className="text-xs text-muted-foreground">
            Le motif reste visible à côté de la réponse.{' '}
            {nom === 'main_oeuvre' ? 'Le déplacement se décide à part.' : 'Chaque ligne se décide à part.'}
          </p>
          {erreur && <p className="form-error" role="alert">{erreur}</p>}
          <DialogFooter>
            <Button type="button" variant="ghost" className="max-sm:min-h-11" onClick={onFermer}>Annuler</Button>
            <Button type="submit" className="max-sm:min-h-11" loading={envoi}
                    disabled={!verdict || !motif.trim()}>
              Enregistrer la décision
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** `cible` : « ticket » ou « equipement » ; `id` : le sien. */
export default function QuiPaie({ cible, id }) {
  const ticket = cible === 'ticket'
  const titre = ticket ? 'Garantie : qui paie ?' : 'Qui paie ?'
  const [decidee, setDecidee] = useState(null)
  const [ouvert, setOuvert] = useState(false)
  const lecture = useLecture(() => (ticket
    ? savApi.getTicketCouverture(id) : savApi.getEquipementCouverture(id)).then((r) => r.data))
  if (lecture.etat === 'panne') {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>La couverture n’a pas pu être lue.</span>
        <Button type="button" size="sm" variant="outline" className="max-sm:min-h-11" onClick={lecture.relancer}>
          Relire la couverture
        </Button>
      </div>
    )
  }
  const donnees = decidee ?? lecture.donnees
  // Rien de servi, rien d'affirmé.
  if (!donnees?.lignes?.length) return null
  const enAttente = donnees.lignes.some((l) => l.verdict === 'a_confirmer')
  return (
    <section className="rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-sm font-semibold">{titre}</h3>
        <span className="text-xs text-muted-foreground">{jugement(donnees, ticket)}</span>
      </div>
      <ul aria-label={titre}>
        {donnees.lignes.map((l) => <Ligne key={l.ligne} ligne={l} ticket={ticket} />)}
      </ul>
      {donnees.avertissement && (
        <p role="alert" className="mt-2 flex items-start gap-2 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <span>{donnees.avertissement}</span>
        </p>
      )}
      {enAttente && (
        <p className="mt-2 text-sm">Tant que ce n’est pas décidé, n’annoncez rien de payant au client.</p>
      )}
      {donnees.peut_decider ? (
        <Button type="button" variant="outline" size="sm" className="mt-2 max-sm:min-h-11"
                onClick={() => setOuvert(true)}>
          Décider la couverture
        </Button>
      ) : enAttente && (
        <p className="mt-1 text-sm text-muted-foreground">Demander à un responsable de confirmer</p>
      )}
      {ouvert && (
        <DialogueDecision donnees={donnees} id={id} onFermer={() => setOuvert(false)}
                          onDecide={(d) => { setDecidee(d); setOuvert(false) }} />
      )}
    </section>
  )
}
