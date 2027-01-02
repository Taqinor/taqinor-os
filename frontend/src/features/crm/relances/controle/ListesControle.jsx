// Contrôle du suivi, les listes jour par jour : la frise et la liste d'un jour.
import { useEffect, useId, useRef, useState } from 'react'
import crmApi from '../../../../api/crmApi'
import { Badge, Button, Skeleton } from '../../../../ui'
import { cn } from '../../../../lib/cn'
import {
  heureCasa, jourCourt, jourLong, libelleJour, momentTraitement, numeroJour, phraseAnnulees,
} from '../../../../pages/crm/controleSuiviTexte'
import { Forme } from './BandeauControle'
import { LienLead } from './DetailControle'

// L'ÉTAT d'un jour de la frise : la forme + le mot de la légende.
const ETATS_JOUR = {
  vert: { glyphe: '●', texte: 'text-success-text', mot: 'tout traité le jour même' },
  orange: { glyphe: '◆', texte: 'text-warning-text', mot: 'traité en retard ou sauté' },
  // Le retard se compte en JOURS OUVRÉS (contrat `notes.retard`) : « rouge » = il reste
  // une étape ouverte ET en retard ; « en cours » = il en reste, mais aucune n'est
  // encore en retard (aujourd'hui, ou un jour passé sans jour ouvré depuis).
  rouge: { glyphe: '▲', texte: 'text-destructive', mot: 'il en reste en retard' },
  en_cours: { glyphe: '◔', texte: 'text-info', mot: 'encore dans les temps' },
  vide: { glyphe: '–', texte: 'text-muted-foreground', mot: 'rien de dû' },
}
const ORDRE_LEGENDE = ['vert', 'orange', 'rouge', 'en_cours', 'vide']

// ── Frise ──────────────────────────────────────────────────────────────────
function StatutBadgeJour({ etape }) {
  // Une étape encore à faire est « À faire » — jamais « En retard » : `etape.overdue` est
  // CALENDAIRE, alors que le retard de ce bloc se compte en jours OUVRÉS ; c'est la CASE
  // de la frise (▲ ou ◔) qui dit si le jour est en retard, pas un badge par ligne.
  if (etape.statut === 'a_faire') return <Badge tone="outline">À faire</Badge>
  if (etape.statut === 'fait') return <Badge tone="success">{etape.statut_libelle || 'Fait'}</Badge>
  if (etape.statut === 'sautee') return <Badge tone="neutral">{etape.statut_libelle || 'Sautée'}</Badge>
  return <Badge tone="outline">{etape.statut_libelle || etape.statut}</Badge>
}

/** Les étapes dues CE jour-là (`GET relance-etapes/suivi/` sur [jour, jour]),
 *  en lecture : un dossier par ligne, jamais un geste de traitement ici. */
function ListeDuJour({
  date, ownerId, navigate, onFermer, id,
}) {
  const [tentative, setTentative] = useState(0)
  const [resultat, setResultat] = useState({ tentative: null, lignes: [], panne: false })

  useEffect(() => {
    let active = true
    const params = { date_debut: date, date_fin: date }
    if (ownerId !== null) params.owner = ownerId
    Promise.resolve()
      .then(() => crmApi.getRelanceEtapesSuivi(params))
      .then((r) => {
        if (active) setResultat({ tentative, lignes: r?.data?.results ?? [], panne: false })
      })
      .catch(() => { if (active) setResultat({ tentative, lignes: [], panne: true }) })
    return () => { active = false }
  }, [date, ownerId, tentative])

  const chargement = resultat.tentative !== tentative
  // Une touche `annulee` a été retirée du plan par le MOTEUR (le client a répondu) :
  // ni due ni manquée. Elle n'a pas de ligne ici — la liste compte alors autant de
  // lignes que le `du` de la case — mais une phrase discrète dit combien ont été
  // mises de côté (les lignes écartées, comme « total − lignes » ailleurs).
  // La fiche d'exemple du demandeur (`exemple`) n'entre ni dans les lignes ni
  // dans ce compte : la case du jour ne la compte pas.
  const reelles = resultat.lignes.filter((etape) => !etape.exemple)
  const lignes = reelles.filter((etape) => etape.statut !== 'annulee')
  const annulees = reelles.length - lignes.length
  return (
    <div
      id={id} role="region" aria-label={`Étapes du ${jourLong(date)}`}
      className="mt-3 rounded-lg border border-border p-3" data-testid="controle-jour-liste"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold first-letter:uppercase">{jourLong(date)}</h3>
        <Button type="button" size="sm" variant="ghost" onClick={onFermer}>Fermer</Button>
      </div>
      {chargement ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : resultat.panne ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-muted-foreground">Indisponible pour le moment.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => setTentative((t) => t + 1)}>
            Réessayer
          </Button>
        </div>
      ) : (
        <>
          {lignes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune étape n&apos;était due ce jour-là.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {lignes.map((etape) => {
                const traitee = etape.statut === 'fait' || etape.statut === 'sautee'
                // Traitée : l'heure si c'était CE jour-là, sinon le jour ET l'heure (une
                // étape due le 24 et traitée le 29 ne se lit pas « traitée à 13:33 »).
                const moment = traitee
                  ? momentTraitement(etape.traite_le, date)
                  : (heureCasa(etape.due_at) && `prévue à ${heureCasa(etape.due_at)}`)
                return (
                  <li
                    key={etape.id} data-testid="controle-jour-ligne"
                    className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-border/60 px-2 py-1.5 text-sm"
                  >
                    <LienLead leadId={etape.lead} nom={etape.lead_nom} navigate={navigate} />
                    <span className="text-muted-foreground">{etape.libelle}</span>
                    <StatutBadgeJour etape={etape} />
                    {moment && (
                      <span className="text-xs text-muted-foreground">{moment}</span>
                    )}
                    {traitee && etape.traite_par_nom && (
                      <span className="text-xs text-muted-foreground">par {etape.traite_par_nom}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {annulees > 0 && (
            <p className="mt-2 text-xs text-muted-foreground" data-testid="controle-jour-annulees">
              {phraseAnnulees(annulees)}
            </p>
          )}
        </>
      )}
    </div>
  )
}

export function Frise({
  donnees, ownerId, navigate, rafraichir,
}) {
  const jours = donnees.jours ?? []
  const [ouvert, setOuvert] = useState(null)
  const [tabIdx, setTabIdx] = useState(null)
  const cases = useRef([])
  const idListe = useId()

  if (jours.length === 0) return null

  // Roving tabindex : la frise n'est QU'UN arrêt de tabulation (jusqu'à 30
  // cases), les flèches / Début / Fin y circulent — même patron que `Segmented`.
  const tabulable = tabIdx ?? jours.length - 1
  const onKeyDown = (e) => {
    const courant = Number(e.target?.dataset?.index)
    if (!Number.isInteger(courant)) return
    let cible
    if (e.key === 'ArrowRight') cible = Math.min(jours.length - 1, courant + 1)
    else if (e.key === 'ArrowLeft') cible = Math.max(0, courant - 1)
    else if (e.key === 'Home') cible = 0
    else if (e.key === 'End') cible = jours.length - 1
    else return
    e.preventDefault()
    setTabIdx(cible)
    cases.current[cible]?.focus()
  }

  return (
    <section aria-labelledby={`${idListe}-titre`} data-testid="controle-frise">
      <h3 id={`${idListe}-titre`} className="mb-1.5 text-sm font-semibold">
        Jour par jour
      </h3>
      <ol
        className="grid grid-cols-7 gap-1 sm:grid-cols-[repeat(auto-fit,minmax(2.5rem,1fr))]"
        onKeyDown={onKeyDown}
      >
        {jours.map((j, i) => {
          const etat = ETATS_JOUR[j.etat] ?? ETATS_JOUR.vide
          const estOuvert = ouvert === j.date
          return (
            <li key={j.date} className="min-w-0">
              <button
                type="button"
                ref={(el) => { cases.current[i] = el }}
                data-index={i}
                data-testid={`controle-jour-${j.date}`}
                data-etat={j.etat}
                aria-label={libelleJour(j)}
                aria-expanded={estOuvert}
                aria-controls={idListe}
                tabIndex={i === tabulable ? 0 : -1}
                onFocus={() => setTabIdx(i)}
                onClick={() => setOuvert(estOuvert ? null : j.date)}
                className={cn(
                  'focus-ring flex w-full flex-col items-center gap-0.5 rounded-md border px-1 py-1.5 text-center transition-colors',
                  estOuvert ? 'border-primary bg-muted' : 'border-border bg-card hover:bg-muted',
                  j.aujourdhui && 'ring-2 ring-primary/60',
                  j.ouvre === false && 'border-dashed',
                )}
              >
                <span aria-hidden="true" className="text-[10px] font-medium uppercase leading-none text-muted-foreground">
                  {jourCourt(j.date)}
                </span>
                <span aria-hidden="true" className="text-sm font-semibold leading-none tabular-nums">
                  {numeroJour(j.date)}
                </span>
                <Forme glyphe={etat.glyphe} className={cn('text-base', etat.texte)} />
              </button>
            </li>
          )
        })}
      </ol>
      {/* Légende : la forme ET le mot — la teinte ne porte jamais seule le sens. */}
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground" data-testid="controle-legende">
        {ORDRE_LEGENDE.map((cle) => (
          <li key={cle} className="inline-flex items-center gap-1">
            <Forme glyphe={ETATS_JOUR[cle].glyphe} className={ETATS_JOUR[cle].texte} />
            {ETATS_JOUR[cle].mot}
          </li>
        ))}
      </ul>
      {ouvert && (
        <ListeDuJour
          // La liste ouverte d'un jour se relit avec le bloc (`rafraichir`).
          key={`${ouvert}|${ownerId ?? ''}|${rafraichir ?? 0}`}
          id={idListe} date={ouvert} ownerId={ownerId} navigate={navigate}
          onFermer={() => setOuvert(null)}
        />
      )}
    </section>
  )
}
