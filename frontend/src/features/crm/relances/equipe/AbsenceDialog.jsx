// L5S-172 — déclarer une absence : qui, du, au, puis ce qui tombe pendant ces dates, et un seul geste. Contrat :
// `apps/crm/contract_samples/absences.json`. Les rappels promis au client ne bougent jamais : ils sont listés à part,
// à faire à la main. Un refus se lit sous son champ.
import { useEffect, useState } from 'react'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../ui'
import { toastSuccess } from '../../../../lib/toast'
import { phraseSansRefus } from '../brouillonTouche'
import { jourCourt } from '../datesSuivi'
import { erreursDuRefus, nommerRefus } from '../refusGeste'
import suiviApi from '../suiviApi'

const MOTIFS = [['conge', 'Congé'], ['arret', 'Arrêt'], ['formation', 'Formation'], ['autre', 'Autre']]
const NOMS = {
  utilisateur: 'Personne absente', date_debut: 'Premier jour', date_fin: 'Dernier jour', remplacant: 'Remplacé par', motif: 'Motif',
}
const CHAMP = 'h-11 rounded-md border border-input bg-background px-2 text-base sm:h-9 sm:text-sm'
const TOUCHER = 'min-h-11 sm:min-h-0'
const compte = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`

/** Les refus du serveur par champ montré ; tout le reste sous `general`. */
function lireRefus(err) {
  const entrees = Object.entries(erreursDuRefus(err) ?? {})
  const places = {}
  const reste = []
  for (const [cle, message] of entrees) {
    if (NOMS[cle]) places[cle] = nommerRefus(NOMS[cle], message)
    else reste.push([message].flat()[0])
  }
  const detail = err?.response?.data?.detail
  if (!entrees.length) reste.push(typeof detail === 'string' && detail ? detail : phraseSansRefus(err))
  return { ...places, general: reste.filter(Boolean).join(' ') }
}

function phraseApercu({ rappels_promis: promis, autres_etapes: autres }) {
  if (!promis && !autres) return 'Rien ne tombe pendant ces dates.'
  const morceaux = [
    promis > 0 && compte(promis, 'rappel promis', 'rappels promis'), autres > 0 && compte(autres, 'étape', 'étapes'),
  ].filter(Boolean)
  return `${morceaux.join(' et ')} ${promis + autres > 1 ? 'tombent' : 'tombe'} pendant ces dates.`
}

const RAISONS = { rappel_promis: 'rappel promis au client', visite: 'visite' }

/** Les étapes que le report ne déplace pas : chacune avec son jour et sa raison. */
function ATraiter({ lignes, remplacant }) {
  if (!lignes.length) return null
  return (
    <div className="text-sm" data-testid="absence-a-traiter">
      <p className="font-medium">À faire à la main{remplacant ? <>, avec <bdi>{remplacant}</bdi></> : ''} :</p>
      <ul className="max-h-40 overflow-y-auto">
        {lignes.map((l) => (
          <li key={l.etape}><bdi>{l.nom}</bdi>, {jourCourt(l.due_date)} : {l.libelle} ({RAISONS[l.raison] ?? l.raison})</li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">Ces fiches restent à la personne absente : confiez-les pour qu’elles passent dans une autre file.</p>
    </div>
  )
}

export default function AbsenceDialog({ membres, personne = '', onFerme, onDeclaree }) {
  const [valeurs, setValeurs] = useState({ utilisateur: String(personne), date_debut: '', date_fin: '', motif: 'conge', remplacant: '' })
  const [lu, setLu] = useState(null)
  const [refus, setRefus] = useState({})
  const [occupe, setOccupe] = useState(false)
  const { utilisateur, date_debut: debut, date_fin: fin } = valeurs
  const complet = Boolean(utilisateur && debut && fin)
  const cle = `${utilisateur}|${debut}|${fin}`
  const apercu = lu?.cle === cle ? lu.apercu : null

  useEffect(() => {
    if (!complet) return undefined
    let actif = true
    suiviApi.apercuAbsence({ utilisateur, date_debut: debut, date_fin: fin })
      .then(({ data }) => { if (actif) { setLu({ cle, apercu: data }); setRefus({}) } })
      .catch((err) => { if (actif) { setLu({ cle, apercu: null }); setRefus(lireRefus(err)) } })
    return () => { actif = false }
  }, [complet, cle, utilisateur, debut, fin])

  const changer = (nom) => (e) => { setRefus({}); setValeurs((v) => ({ ...v, [nom]: e.target.value })) }
  const declarer = async (reporter) => {
    setOccupe(true)
    setRefus({})
    try {
      const { data } = await suiviApi.declarerAbsence({
        utilisateur: Number(utilisateur), date_debut: debut, date_fin: fin, motif: valeurs.motif,
        ...(valeurs.remplacant && { remplacant: Number(valeurs.remplacant) }), reporter_au_retour: reporter,
      })
      const reportees = data.etapes_reportees
      toastSuccess(`Absence enregistrée${reportees ? ` : ${compte(reportees, 'étape reportée', 'étapes reportées')} au retour` : ''}.`)
      onDeclaree()
      onFerme()
    } catch (err) {
      setRefus(lireRefus(err))
      setOccupe(false)
    }
  }

  const champ = (nom, enfant) => {
    const id = `absence-${nom}`
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <label htmlFor={id} className="text-sm font-medium">{NOMS[nom]}</label>
        {enfant({
          id, value: valeurs[nom], onChange: changer(nom), className: CHAMP,
          'aria-invalid': Boolean(refus[nom]), 'aria-describedby': refus[nom] ? `${id}-refus` : undefined,
        })}
        {refus[nom] && <p id={`${id}-refus`} role="alert" className="text-sm text-destructive">{refus[nom]}</p>}
      </div>
    )
  }
  const gens = (sauf) => membres.filter((m) => String(m.id) !== sauf).map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)
  const remplacant = membres.find((m) => String(m.id) === valeurs.remplacant)?.nom
  const deplacables = apercu?.etapes_deplacables ?? 0
  return (
    <Dialog open onOpenChange={(v) => { if (!v) onFerme() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Déclarer une absence</DialogTitle>
          <DialogDescription>Les jours d’absence ne comptent pas comme un retard. Rien ne part au client.</DialogDescription>
        </DialogHeader>
        {champ('utilisateur', (p) => <select {...p}><option value="">Choisir…</option>{gens()}</select>)}
        <div className="flex flex-wrap gap-3">
          {champ('date_debut', (p) => <input type="date" {...p} />)}
          {champ('date_fin', (p) => <input type="date" min={debut || undefined} {...p} />)}
        </div>
        <div className="flex flex-wrap gap-3">
          {champ('motif', (p) => <select {...p}>{MOTIFS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>)}
          {champ('remplacant', (p) => <select {...p}><option value="">Personne</option>{gens(utilisateur)}</select>)}
        </div>
        {complet && lu?.cle !== cle && <p role="status" className="text-sm text-muted-foreground">Lecture de ce qui tombe pendant ces dates…</p>}
        {apercu && (
          <>
            <p role="status" className="text-sm font-medium" data-testid="absence-apercu">{phraseApercu(apercu)}</p>
            <ATraiter lignes={apercu.a_traiter} remplacant={remplacant} />
          </>
        )}
        {refus.general && <p role="alert" className="text-sm text-destructive">{refus.general}</p>}
        <DialogFooter className="sm:flex-wrap">
          <Button type="button" className={TOUCHER} variant="ghost" disabled={occupe} onClick={onFerme}>Fermer</Button>
          <Button type="button" className={TOUCHER} variant={deplacables ? 'outline' : 'default'} disabled={occupe || !apercu} onClick={() => declarer(false)}>
            {deplacables ? 'Enregistrer sans reporter' : 'Enregistrer l’absence'}
          </Button>
          {deplacables > 0 && (
            <Button type="button" className={TOUCHER} disabled={occupe} onClick={() => declarer(true)}>
              Reporter {compte(deplacables, 'étape', 'étapes')} au {jourCourt(apercu.retour_le)}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
