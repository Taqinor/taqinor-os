// L5S-163/165/166 — les gestes d'une ligne du contrôle. Une ligne du contrôle ne porte que la fiche et l'étape :
// les gestes sont ceux de la file qui n'ont besoin de rien d'autre (`NoterConfier`, `ReporterRapide`), plus deux
// gestes propres aux fiches sans étape ouverte : « Poser une suite » et « Reprendre ». Un refus se lit sous le geste.
import { useEffect, useState } from 'react'
import crmApi from '../../../../api/crmApi'
import { toastSuccess } from '../../../../lib/toast'
import { Button } from '../../../../ui'
import { SUIVIS_A_POSER, peutClasser } from '../libellesSuivi'
import { dateRendue, jourCourt } from '../datesSuivi'
import { ChoixSobres, SansDore } from '../marqueSuivi'
import NoterConfier from '../NoterConfier'
import { erreursDuRefus } from '../refusGeste'
import { phraseSansRefus } from '../brouillonTouche'
import ReporterRapide from '../ReporterRapide'
import suiviApi from '../suiviApi'

const NOMS = {
  suite: 'Poser une suite', reprendre: 'Reprendre', reporter: 'Reporter', classer: 'Classer', confier: 'Confier', noter: 'Noter',
}

// Les gestes de chaque liste. Une étape close ne se reporte ni ne se classe : la fiche se confie et se note.
const CLOSE = ['confier', 'noter']
const OUVERTE = ['reporter', 'classer', 'confier']
const GESTES = {
  sans_prochaine_etape: ['suite', 'classer', 'confier'],
  mises_au_froid: ['reprendre', 'noter'],
  standby_echus: ['classer', 'confier', 'noter'],
  premier_contact_hors_delai: ['classer', 'confier', 'noter'],
  en_retard: OUVERTE, taches_en_attente: OUVERTE, reports: OUVERTE, ouvertes: OUVERTE,
  faites: CLOSE, tentees_sans_joindre: CLOSE, reportees: CLOSE, sautees: CLOSE, retirees: CLOSE,
}
// Ce qui fait quitter sa liste à une ligne : la classer, lui poser une suite, la reprendre ; la reporter, seulement
// dans « En retard » (contrat : un report ne sort une étape ni des tâches en attente ni des reportées).
const reportSort = (cle) => cle === 'en_retard'

// D1 — « Après devis » cite UN devis envoyé : aucun ou plusieurs, le serveur refuserait et le choix se fait sur la fiche.
function phraseDevis(n) {
  if (n === undefined) return 'Lecture des devis de la fiche…'
  if (n === null) return '« Après devis » n’est pas proposé : les devis de la fiche n’ont pas pu être lus.'
  if (n === 1) return ''
  return n ? `« Après devis » : ${n} devis envoyés, choisissez lequel sur la fiche.` : '« Après devis » : aucun devis envoyé à ce client.'
}

const SILENCE = { suppressErrorToast: true }

/** Ce que le serveur dit de son refus, sinon une phrase qui ne promet rien. */
function phraseRefus(err) {
  const premier = [Object.values(erreursDuRefus(err) ?? {})[0] ?? err?.response?.data?.detail].flat()[0]
  if (typeof premier === 'string' && premier) return premier
  return err?.response?.status === 403
    ? 'Vous n’avez pas le droit de faire ce geste sur cette fiche.'
    : phraseSansRefus(err)
}

export default function GestesControle({ cle, ligne, joursOuvres, onSortie, onEcrit }) {
  const [ouvert, setOuvert] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState('')
  const gestes = (GESTES[cle] ?? CLOSE)
    .filter((g) => (g === 'classer' ? peutClasser(ligne) : g !== 'reporter' || ligne.etape))
  // Ce qu'un panneau lit en s'ouvrant : les devis envoyés de la fiche, ou les jours travaillés de la file.
  const [devis, setDevis] = useState(undefined)
  const [jours, setJours] = useState(joursOuvres?.length ? joursOuvres : null)
  const { lead } = ligne
  useEffect(() => {
    let actif = true
    if (ouvert === 'suite') {
      crmApi.getLead(lead)
        .then(({ data }) => { if (actif) setDevis(Array.isArray(data?.devis) ? data.devis.filter((d) => d.statut === 'envoye' && d.is_active !== false).length : null) })
        .catch(() => { if (actif) setDevis(null) })
    }
    if (ouvert === 'reporter' && !jours) {
      crmApi.getRelanceEtapesDues({ lead, scope: 'all' }, SILENCE)
        .then(({ data }) => { if (actif) setJours(data?.file?.jours_ouvres ?? []) })
        .catch(() => { if (actif) setJours([]) })
    }
    return () => { actif = false }
  }, [ouvert, lead, jours])
  const fermer = () => { setOuvert(null); setRefus('') }

  const envoyer = async (appel, dire) => {
    setOccupe(true)
    setRefus('')
    try {
      const { data } = await appel()
      const manque = dire.verifier?.(data)
      if (manque) setRefus(manque)
      else {
        toastSuccess(typeof dire.fait === 'function' ? dire.fait(data) : dire.fait)
        if (dire.reste) { fermer(); onEcrit?.() } else onSortie()
      }
    } catch (err) { setRefus(phraseRefus(err)) }
    setOccupe(false)
  }
  const reprendre = () => envoyer(
    () => crmApi.recontacterLead(ligne.lead, { canal: 'reprise' }, SILENCE),
    { fait: `${ligne.lead_nom} est de nouveau suivie : une étape « Décider la suite » est posée.` },
  )
  const poser = ([cadence, nom]) => envoyer(
    () => crmApi.initialiserRelance(ligne.lead, { cadence }, SILENCE),
    {
      fait: `Suivi « ${nom} » posé pour ${ligne.lead_nom}.`,
      // Le serveur rend le suivi existant quand il a déjà été fait : rien d'ouvert, donc toujours sans suite.
      verifier: (etapes) => ((Array.isArray(etapes) ? etapes : []).some((e) => e.statut === 'a_faire')
        ? null : `Le suivi « ${nom} » a déjà été fait pour cette fiche : rien n’a été posé. Choisissez-en un autre.`),
    },
  )
  const reporter = ({ rappelLe, rappelHeure, note }) => envoyer(
    () => (note
      ? suiviApi.reporterAvecNote(ligne.etape, { rappel_le: rappelLe, rappel_heure: rappelHeure, note })
      : crmApi.reporterRelanceEtape(ligne.etape, { rappel_le: rappelLe, rappel_heure: rappelHeure })),
    {
      // D2 — la date RENDUE par le serveur, jamais celle qui a été choisie.
      fait: (data) => {
        const posee = dateRendue(data)
        if (!posee) return 'Étape reportée.'
        const deplacee = posee.rappel_le !== rappelLe || posee.rappel_heure !== rappelHeure
        return `Étape reportée : ${jourCourt(posee.rappel_le)}, ${posee.rappel_heure}${deplacee ? ' (replacée sur une heure ouverte)' : ''}.`
      },
      reste: !reportSort(cle),
    },
  )

  // Les panneaux de la file lisent une étape : la fiche y tient lieu d'étape quand la ligne n'en a pas.
  const etape = { ...ligne, id: ligne.etape ?? `fiche-${ligne.lead}` }
  return (
    <div className="cs-gestes-controle">
      <div className="cs-gestes-controle__rang" role="group" aria-label={`Gestes : ${ligne.lead_nom}`}>
        {gestes.map((g, i) => (
          <Button
            key={g} type="button" size="sm" variant={i ? 'ghost' : 'secondary'} disabled={occupe}
            aria-expanded={g === 'reprendre' ? undefined : ouvert === g}
            onClick={() => {
              setRefus('')
              if (g === 'reprendre') reprendre()
              else setOuvert((o) => (o === g ? null : g))
            }}
          >{NOMS[g]}</Button>
        ))}
      </div>
      <ChoixSobres.Provider value><SansDore.Provider value>
        {ouvert === 'suite' && (
          <div role="group" aria-label={`Poser une suite : ${ligne.lead_nom}`} className="cs-gestes-controle__panneau">
            <p className="text-xs font-medium">Quel suivi commencer ?</p>
            <div className="flex flex-wrap gap-2">
              {SUIVIS_A_POSER.filter(([cadence]) => cadence !== 'apres_devis' || devis === 1).map((s) => (
                <Button key={s[0]} type="button" size="sm" variant="outline" disabled={occupe} onClick={() => poser(s)}>{s[1]}</Button>
              ))}
              <Button type="button" size="sm" variant="ghost" disabled={occupe} onClick={fermer}>Annuler</Button>
            </div>
            {phraseDevis(devis) && <p className="text-xs text-muted-foreground" role="status">{phraseDevis(devis)}</p>}
            <p className="text-xs text-muted-foreground">Le serveur pose les étapes de ce suivi, la première à sa date.</p>
          </div>
        )}
        {ouvert === 'reporter' && !jours && <p role="status" className="text-xs text-muted-foreground">Lecture des jours travaillés…</p>}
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
      {refus && ouvert !== 'reporter' && <p role="alert" className="text-xs text-danger">{refus}</p>}
    </div>
  )
}
