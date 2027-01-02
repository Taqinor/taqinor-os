// L5S-163/165/166 — les gestes d'une ligne du contrôle. Une ligne du contrôle ne porte que la fiche et l'étape :
// les gestes sont ceux de la file qui n'ont besoin de rien d'autre (`NoterConfier`, `ReporterRapide`), plus deux
// gestes propres aux fiches sans étape ouverte : « Poser une suite » et « Reprendre ». Un refus se lit sous le geste.
import { useEffect, useState } from 'react'
import crmApi from '../../../../api/crmApi'
import { toastSuccess } from '../../../../lib/toast'
import { STAGE_LABELS } from '../../stages'
import { Button } from '../../../../ui'
import { SUITES_A_POSER, estAuFroid, peutClasser } from '../libellesSuivi'
import { dateRendue, jourCourt } from '../datesSuivi'
import { ChoixSobres, SansDore } from '../marqueSuivi'
import NoterConfier from '../NoterConfier'
import { erreursDuRefus } from '../refusGeste'
import { phraseSansRefus } from '../brouillonTouche'
import BoutonChoix from '../BoutonChoix'
import ReporterRapide from '../ReporterRapide'
import suiviApi from '../suiviApi'

const NOMS = {
  suite: 'Poser une suite', reprendre: 'Reprendre', reporter: 'Reporter', classer: 'Classer', confier: 'Confier', noter: 'Noter',
  annuler_froid: 'Annuler le passage au Froid',
}

// Les gestes de chaque liste. Une étape close ne se reporte ni ne se classe : la fiche se confie et se note.
const CLOSE = ['confier', 'noter']
const OUVERTE = ['reporter', 'classer', 'confier']
const GESTES = {
  sans_prochaine_etape: ['suite', 'classer', 'confier'],
  mises_au_froid: ['reprendre', 'annuler_froid', 'noter'],
  // D-SUIVI-29 — à lire seulement : aucun geste.
  froid_avant_regle: [],
  standby_echus: ['classer', 'confier', 'noter'],
  premier_contact_hors_delai: ['classer', 'confier', 'noter'],
  en_retard: OUVERTE, taches_en_attente: OUVERTE, reports: OUVERTE, ouvertes: OUVERTE,
  faites: CLOSE, tentees_sans_joindre: CLOSE, reportees: CLOSE, sautees: CLOSE, retirees: CLOSE,
}
// Ce qui fait quitter sa liste à une ligne : la classer, lui poser une suite, la reprendre ; la reporter, seulement
// dans « En retard » (contrat : un report ne sort une étape ni des tâches en attente ni des reportées).
const reportSort = (cle) => cle === 'en_retard'

const SILENCE = { suppressErrorToast: true }

// Les gestes sans panneau : un clic envoie, et la ligne quitte sa liste.
const DIRECTS = {
  reprendre: ({ lead, lead_nom: nom }) => [
    () => crmApi.recontacterLead(lead, { canal: 'reprise' }, SILENCE),
    { fait: `${nom} est de nouveau suivie : une étape « Décider la suite » est posée.` },
  ],
  annuler_froid: ({ lead, lead_nom: nom }) => [
    () => suiviApi.annulerPassageAuFroid(lead),
    {
      fait: (data) => {
        const etat = STAGE_LABELS[data?.stage]
        return `Passage au Froid annulé pour ${nom}${etat ? ` : la fiche revient à « ${etat} »` : ''}.`
      },
    },
  ],
}

/** Ce que le serveur dit de son refus, sinon une phrase qui ne promet rien. */
function phraseRefus(err) {
  const premier = [Object.values(erreursDuRefus(err) ?? err?.response?.data?.erreurs ?? {})[0] ?? err?.response?.data?.detail].flat()[0]
  if (typeof premier === 'string' && premier) return premier
  return err?.response?.status === 403
    ? 'Vous n’avez pas le droit de faire ce geste sur cette fiche.'
    : phraseSansRefus(err)
}

export default function GestesControle({ cle, ligne, joursOuvres, onSortie, onEcrit }) {
  const [ouvert, setOuvert] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState('')
  // Au Froid (servi, ou appris du refus) : la fiche se reprend, « Poser une suite » serait refusé.
  const [froide, setFroide] = useState(() => estAuFroid(ligne))
  const gestes = (GESTES[cle] ?? CLOSE)
    .map((g) => (g === 'suite' && froide ? 'reprendre' : g))
    .filter((g) => (g === 'classer' ? peutClasser(ligne) : g !== 'reporter' || ligne.etape))
  // Le type de la suite à poser, et les jours travaillés qu'un panneau à date lit en s'ouvrant.
  const [type, setType] = useState('appel')
  const [jours, setJours] = useState(joursOuvres?.length ? joursOuvres : null)
  const { lead } = ligne
  const avecDate = ouvert === 'reporter' || ouvert === 'suite'
  useEffect(() => {
    let actif = true
    if (avecDate && !jours) {
      crmApi.getRelanceEtapesDues({ lead, scope: 'all' }, SILENCE)
        .then(({ data }) => { if (actif) setJours(data?.file?.jours_ouvres ?? []) })
        .catch(() => { if (actif) setJours([]) })
    }
    return () => { actif = false }
  }, [avecDate, lead, jours])
  const fermer = () => { setOuvert(null); setRefus('') }

  const envoyer = async (appel, dire) => {
    setOccupe(true)
    setRefus('')
    try {
      const { data } = await appel()
      toastSuccess(typeof dire.fait === 'function' ? dire.fait(data) : dire.fait)
      if (dire.reste) { fermer(); onEcrit?.() } else onSortie()
    } catch (err) {
      const phrase = phraseRefus(err)
      // La fiche est passée au Froid entre-temps : le refus se lit sur la ligne, à côté de son geste de sortie.
      if (ouvert === 'suite' && err?.response?.status === 409 && phrase.includes(`« ${NOMS.reprendre} »`)) {
        setFroide(true)
        setOuvert(null)
      }
      setRefus(phrase)
    }
    setOccupe(false)
  }
  const poser = ({ rappelLe, rappelHeure, note }) => envoyer(
    () => suiviApi.poserSuite(ligne.lead, { type, rappel_le: rappelLe, ...(rappelHeure && { rappel_heure: rappelHeure }), ...(note && { note }) }),
    {
      fait: (data) => {
        const posee = dateRendue(data)
        return `« ${data?.libelle ?? 'Suite'} » posée pour ${ligne.lead_nom}${posee ? ` : ${jourCourt(posee.rappel_le)}, ${posee.rappel_heure}` : ''}.`
      },
    },
  )
  const reporter = ({ rappelLe, rappelHeure, note }) => envoyer(
    () => (note
      ? suiviApi.reporterAvecNote(ligne.etape, { rappel_le: rappelLe, ...(rappelHeure && { rappel_heure: rappelHeure }), note })
      : crmApi.reporterRelanceEtape(ligne.etape, { rappel_le: rappelLe, ...(rappelHeure && { rappel_heure: rappelHeure }) })),
    {
      // D2 — la date RENDUE par le serveur, jamais celle qui a été choisie.
      fait: (data) => {
        const posee = dateRendue(data)
        if (!posee) return 'Étape reportée.'
        const deplacee = posee.rappel_le !== rappelLe || (rappelHeure && posee.rappel_heure !== rappelHeure)
        return `Étape reportée : ${jourCourt(posee.rappel_le)}, ${posee.rappel_heure}${deplacee ? ' (replacée sur une heure ouverte)' : ''}.`
      },
      reste: !reportSort(cle),
    },
  )

  // Les panneaux de la file lisent une étape : la fiche y tient lieu d'étape quand la ligne n'en a pas.
  const etape = { ...ligne, id: ligne.etape ?? `fiche-${ligne.lead}` }
  if (gestes.length === 0) return null
  return (
    <div className="cs-gestes-controle">
      <div className="cs-gestes-controle__rang" role="group" aria-label={`Gestes : ${ligne.lead_nom}`}>
        {gestes.map((g, i) => (
          <Button
            key={g} type="button" size="sm" variant={i ? 'ghost' : 'secondary'} disabled={occupe}
            aria-expanded={DIRECTS[g] ? undefined : ouvert === g}
            onClick={() => {
              setRefus('')
              if (DIRECTS[g]) envoyer(...DIRECTS[g](ligne))
              else setOuvert((o) => (o === g ? null : g))
            }}
          >{NOMS[g]}</Button>
        ))}
      </div>
      <ChoixSobres.Provider value><SansDore.Provider value>
        {ouvert === 'suite' && (
          <div role="group" aria-label={`Poser une suite : ${ligne.lead_nom}`} className="cs-gestes-controle__panneau">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Type de suite">
              {SUITES_A_POSER.map(([code, nom]) => (
                <BoutonChoix key={code} type="button" size="sm" choisi={type === code} aria-pressed={type === code} disabled={occupe} onClick={() => setType(code)}>{nom}</BoutonChoix>
              ))}
            </div>
            {jours && (
              <ReporterRapide
                etape={{ ...etape, canal: 'appel' }} joursOuvres={jours} occupe={occupe} refus={refus} onChoisir={poser} onFerme={fermer}
                bouton="Poser à cette date" libelleDate="Poser une suite le"
              />
            )}
          </div>
        )}
        {avecDate && !jours && <p role="status" className="text-xs text-muted-foreground">Lecture des jours travaillés…</p>}
        {ouvert === 'reporter' && jours && (
          <ReporterRapide etape={etape} joursOuvres={jours} occupe={occupe} refus={refus} onChoisir={reporter} onFerme={fermer} />
        )}
        {['classer', 'confier', 'noter'].includes(ouvert) && (
          <NoterConfier
            key={ouvert} mode={ouvert} etape={etape} libelle={NOMS[ouvert]} onFerme={fermer}
            onFicheChangee={ouvert === 'classer' ? onSortie : onEcrit}
          />
        )}
      </SansDore.Provider></ChoixSobres.Provider>
      {refus && !avecDate && <p role="alert" className="text-xs cs-refus">{refus}</p>}
    </div>
  )
}
