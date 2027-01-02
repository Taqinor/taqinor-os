import { useContext, useState } from 'react'
import { Button, Input, Label, Textarea } from '../../../ui'
import { SansDore } from './marqueSuivi'
import { LONGUEUR_NOTE } from './suiviApi'
import BoutonChoix from './BoutonChoix'
import BoutonDore from './BoutonDore'
import {
  aujourdhuiCasa, heureCasa, heureDuJour, heureOuverte, heuresDe, jourCourt, joursProposes,
} from './datesSuivi'

/* L5S-150 — choisir un jour et une heure (maquette, panneau « Reporter ») : le jour, l'heure, la note, la suite,
   puis une seule phrase d'aide. Toucher un jour envoie aussitôt `onChoisir({ rappelLe, rappelHeure, note? })`, avec
   l'heure écrite sur son bouton. Jours et heures viennent de `file.jours_ouvres` (réglages et congés de la
   société) ; au-delà des jours servis, une date précise part telle quelle : c'est le serveur qui juge. */

const HEURE_PAR_DEFAUT = '11:00'
// Sans heure : rien n'est envoyé, le serveur pose l'étape à la première heure ouverte du jour.
const SANS_HEURE = ''

export default function ReporterRapide({ etape, joursOuvres, occupe = false, refus = '', bouton = 'Reporter à cette date', libelleDate = 'Reporter au', avant = null, suite = null, onChoisir, onDate, onFerme }) {
  const sansDore = useContext(SansDore)
  const genre = ['whatsapp', 'email'].includes(etape.canal) ? 'message' : 'appel'
  const plageDu = (date) => joursOuvres.find((j) => j.date === date)?.[genre]
  const jours = joursProposes(joursOuvres)
  const heures = [...new Set(jours.flatMap((j) => heuresDe(plageDu(j.date))))].sort()
  const [heure, setHeure] = useState(() => {
    const prevue = heureCasa(etape.due_at)
    return [prevue, HEURE_PAR_DEFAUT].find((h) => heures.includes(h)) ?? heures[0] ?? HEURE_PAR_DEFAUT
  })
  const [precise, setPrecise] = useState(jours.length ? null : { date: '', heure: HEURE_PAR_DEFAUT })
  const [erreur, setErreur] = useState('')
  const [note, setNote] = useState('')
  const champ = `report-${etape.id}`
  const choisir = (date) => onChoisir({ ...date, ...(note.trim() ? { note: note.trim() } : {}) })

  const changer = (valeurs) => {
    setErreur('')
    setPrecise((p) => ({ ...p, ...valeurs }))
    if (valeurs.date !== undefined) onDate?.(valeurs.date)
  }
  const envoyerPrecise = () => {
    const aujourdhui = aujourdhuiCasa()
    const servis = joursOuvres.map((j) => j.date)
    const dernier = [...servis].sort().at(-1)
    if (precise.date < aujourdhui) setErreur('Cette date est déjà passée : choisissez aujourd’hui ou une date à venir.')
    else if (precise.date <= dernier && !servis.includes(precise.date)) {
      setErreur(`${jourCourt(precise.date)} n’est pas un jour travaillé : choisissez-en un autre.`)
    } else if (precise.heure && !heureOuverte(plageDu(precise.date), precise.heure)) {
      const plage = plageDu(precise.date)
      setErreur(`${precise.heure} est hors des heures ouvertes ce jour-là : de ${plage.debut} à ${plage.fin}${
        plage.pause ? `, sauf de ${plage.pause.debut} à ${plage.pause.fin}` : ''}.`)
    } else choisir({ rappelLe: precise.date, ...(precise.heure && { rappelHeure: precise.heure }) })
  }
  const dit = erreur || refus
  return (
    <div className="cs-report" data-testid="reporter-rapide">
      {avant}
      {/* L5S-152 — dit, jamais bloqué : c'est au commercial de prévenir. */}
      {etape.rappel_convenu_le && (
        <p className="text-xs font-medium text-warning-text" data-testid="rappel-promis">
          Rappel promis au client{heureCasa(etape.due_at) && <> à <bdi dir="ltr">{heureCasa(etape.due_at)}</bdi></>} : prévenez-le avant de changer.
        </p>
      )}
      <div className="cs-report__jours" role="group" aria-label="Jour">
        {jours.map(({ nom, date }, i) => {
          const h = heure === SANS_HEURE ? SANS_HEURE : heureDuJour(plageDu(date), heure)
          return (
            <Button
              key={date} type="button" variant={i || sansDore || precise ? 'outline' : 'default'} className="cs-report__jour" disabled={occupe}
              onClick={() => choisir({ rappelLe: date, ...(h && { rappelHeure: h }) })}
            >
              <span>{nom}</span>
              <small>{jourCourt(date)}, {h ? <bdi dir="ltr">{h}</bdi> : 'sans heure'}</small>
            </Button>
          )
        })}
        {jours.length > 0 && (
          <Button
            type="button" variant="outline" className="cs-report__jour" aria-expanded={precise !== null} disabled={occupe}
            onClick={() => { setErreur(''); onDate?.(''); setPrecise((p) => (p ? null : { date: '', heure })) }}
          >
            <span>Date précise…</span>
            <small>vous choisissez</small>
          </Button>
        )}
      </div>
      {precise && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <Label className="text-xs" htmlFor={`${champ}-date`}>{libelleDate}</Label>
            <Input
              id={`${champ}-date`} type="date" className="w-40" min={aujourdhuiCasa()} value={precise.date}
              aria-invalid={Boolean(dit)} aria-describedby={dit ? `${champ}-refus` : undefined} onChange={(e) => changer({ date: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs" htmlFor={`${champ}-heure`}>Heure</Label>
            <Input
              id={`${champ}-heure`} type="time" className="w-28" value={precise.heure}
              aria-describedby={dit ? `${champ}-refus` : undefined} onChange={(e) => changer({ heure: e.target.value })}
            />
          </div>
          <BoutonDore type="button" disabled={occupe || !precise.date} onClick={envoyerPrecise}>{bouton}</BoutonDore>
        </div>
      )}
      {precise && !precise.heure && <p className="text-xs text-muted-foreground">Sans heure : l’étape se pose à la première heure ouverte de ce jour.</p>}
      {dit && <p id={`${champ}-refus`} role="alert" className="text-xs text-danger" data-testid="refus-report">{dit}</p>}
      {!precise && (
        <div className="cs-report__heures" role="group" aria-label="Heure">
          {heures.map((h) => (
            <BoutonChoix key={h} type="button" size="sm" choisi={h === heure} aria-pressed={h === heure} onClick={() => setHeure(h)}>
              <bdi dir="ltr">{h}</bdi>
            </BoutonChoix>
          ))}
          <BoutonChoix type="button" size="sm" choisi={heure === SANS_HEURE} aria-pressed={heure === SANS_HEURE} onClick={() => setHeure(SANS_HEURE)}>
            Sans heure
          </BoutonChoix>
        </div>
      )}
      <div className="cs-report__note">
        <Label className="text-xs" htmlFor={`${champ}-note`}>Note</Label>
        <Textarea
          id={`${champ}-note`} rows={1} maxLength={LONGUEUR_NOTE} value={note} dir="auto"
          placeholder="Facultatif : revient sur la ligne ce jour-là" onChange={(e) => setNote(e.target.value)}
        />
      </div>
      {suite}
      <div className="cs-report__pied">
        <Button type="button" size="sm" variant="ghost" disabled={occupe} onClick={onFerme}>Fermer</Button>
        <p className="text-xs text-muted-foreground">
          {jours.length
            ? 'Toucher un jour enregistre tout de suite, à l’heure écrite dessus. Jours travaillés et heures ouvertes seulement.'
            : 'Choisissez un jour travaillé et une heure ouverte ; la date retenue s’affiche après.'}
        </p>
      </div>
    </div>
  )
}
