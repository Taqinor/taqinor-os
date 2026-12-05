// AVIS70 — Tableau de bord du RESPONSABLE des visites (lecture seule,
// `visites_valider`). Tout chiffre vient du serveur (contrat
// `apps/visites/contract_samples/tableau_de_bord.json`) — rien n'est recalculé
// ici. Chaque chiffre non nul est un bouton qui ouvre, dans un panneau, la
// liste EXACTE des visites qu'il compte (`tableau_de_bord_liste.json`, même
// répartition côté serveur). Un statut s'écrit toujours en TEXTE (jamais la
// couleur seule, critère K7 de la campagne L5).
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import visitesApi from '../../api/visitesApi'
import PageHeader from '../../components/layout/PageHeader'
import {
  Badge, Card, EmptyState, Segmented, Spinner,
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from '../../ui'
import { apiErrorMessage } from '../../lib/apiError'
import { formatNumber } from '../../lib/format'

const PERIODES = [
  { value: '30', label: '30 jours' },
  { value: '90', label: '90 jours' },
]

// Les tuiles de résultats, dans l'ordre de lecture du responsable.
const TUILES = [
  { cle: 'planifiees', aide: 'Créées sur la période' },
  { cle: 'faites', aide: 'Terminées sur le terrain' },
  { cle: 'validees', aide: 'Feu vert du bureau d’études' },
  { cle: 'annulees', aide: 'Annulées sur la période' },
  { cle: 'non_tenues', aide: 'Date passée, jamais démarrée' },
]

const COLONNES_SEMAINE = [
  { cle: 'planifiees', label: 'Planifiées' },
  { cle: 'faites', label: 'Faites' },
  { cle: 'validees', label: 'Validées' },
]

const COLONNES_TECHNICIEN = [
  { cle: 'planifiees', label: 'Planifiées' },
  { cle: 'faites', label: 'Faites' },
  { cle: 'validees', label: 'Validées' },
  { cle: 'en_attente_revue', label: 'En attente de revue' },
  { cle: 'annulees', label: 'Annulées' },
  { cle: 'non_tenues', label: 'Non tenues' },
]

const nombreFr = (n) => formatNumber(n, { maxDecimals: 1 })
const joursFr = (n) => (n == null ? '—' : `${nombreFr(n)} j`)
const dateFr = (iso) => {
  if (!iso) return '—'
  const [a, m, j] = String(iso).slice(0, 10).split('-')
  return `${j}/${m}/${a}`
}

// Un chiffre cliquable : un vrai bouton, nommé en entier pour le lecteur d'écran.
function Chiffre({ valeur, libelle, onOuvrir, className = '' }) {
  if (!valeur) return <span className={`tabular-nums text-muted-foreground ${className}`}>0</span>
  return (
    <button
      type="button"
      onClick={onOuvrir}
      aria-label={`Voir la liste : ${libelle} (${valeur})`}
      className={`min-h-[44px] min-w-[44px] rounded-md px-2 tabular-nums font-semibold text-foreground underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${className}`}
    >
      {nombreFr(valeur)}
    </button>
  )
}

function CarteDelai({ delai, onOuvrir }) {
  const mesure = delai.echantillon > 0
  return (
    <Card className="p-4">
      <h3 className="text-sm font-semibold">{delai.libelle}</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        De « {delai.depart} » à « {delai.arrivee} »
      </p>
      {mesure ? (
        <>
        <dl className="mt-3 grid grid-cols-2 gap-2">
          <div>
            <dt className="text-xs text-muted-foreground">Médiane</dt>
            <dd className="text-2xl font-semibold tabular-nums">{joursFr(delai.mediane_jours)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">8 visites sur 10 en moins de</dt>
            <dd className="text-2xl font-semibold tabular-nums">{joursFr(delai.p80_jours)}</dd>
          </div>
        </dl>
          <p className="mt-2 text-sm">
            Mesuré sur{' '}
            <Chiffre
              valeur={delai.echantillon}
              libelle={delai.libelle}
              onOuvrir={() => onOuvrir({ indicateur: delai.indicateur })}
            />{' '}
            visite{delai.echantillon > 1 ? 's' : ''}
          </p>
        </>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Pas encore de mesure sur la période.</p>
      )}
    </Card>
  )
}

function PanneauListe({ filtre, periode, onFermer }) {
  // Réponse rangée sous la clé de SA demande : « chargement » se déduit d'une
  // clé qui ne correspond pas encore (aucun setState synchrone dans l'effet).
  const cle = filtre ? JSON.stringify([filtre.indicateur, filtre.semaine, filtre.technicien, periode]) : ''
  const [reponse, setReponse] = useState({ cle: '', donnees: null, erreur: '' })

  useEffect(() => {
    if (!filtre) return undefined
    const controle = new AbortController()
    const params = { indicateur: filtre.indicateur, periode }
    if (filtre.semaine) params.semaine = filtre.semaine
    if (filtre.technicien !== undefined) params.technicien = filtre.technicien ?? 'aucun'
    visitesApi.getTableauDeBordListe(params, { signal: controle.signal })
      .then(({ data }) => setReponse({ cle, donnees: data, erreur: '' }))
      .catch((err) => {
        if (controle.signal.aborted) return
        setReponse({ cle, donnees: null, erreur: apiErrorMessage(err) })
      })
    return () => controle.abort()
  }, [filtre, periode, cle])

  const aJour = reponse.cle === cle
  const chargement = Boolean(filtre) && !aJour
  const donnees = aJour ? reponse.donnees : null
  const erreur = aJour ? reponse.erreur : ''
  return (
    <Sheet open={Boolean(filtre)} onOpenChange={(ouvert) => { if (!ouvert) onFermer() }}>
      <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{donnees?.titre || filtre?.titre || 'Visites'}</SheetTitle>
          <SheetDescription>
            {filtre?.precision ? `${filtre.precision} · ` : ''}
            {periode} derniers jours
            {donnees ? ` · ${donnees.count} visite${donnees.count > 1 ? 's' : ''}` : ''}
          </SheetDescription>
        </SheetHeader>
        {chargement && <Spinner className="mt-6" />}
        {erreur && <p role="alert" className="mt-4 text-sm text-destructive">{erreur}</p>}
        {donnees && donnees.results.length === 0 && (
          <EmptyState className="mt-6" title="Aucune visite" description="Rien à montrer pour ce chiffre." />
        )}
        {donnees && donnees.results.length > 0 && (
          <ul className="mt-4 divide-y divide-border">
            {donnees.results.map((ligne) => (
              <li key={ligne.id}>
                <Link
                  to={ligne.url}
                  className="flex min-h-[56px] items-center justify-between gap-3 rounded-md px-2 py-2 hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{ligne.lead_nom || `Visite n° ${ligne.id}`}</span>
                    <span className="block text-xs text-muted-foreground">
                      {dateFr(ligne.jour)}
                      {' · '}
                      {ligne.technicien ? ligne.technicien.nom : 'Sans technicien'}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <Badge tone="outline">{ligne.statut_libelle}</Badge>
                    {ligne.jours != null && (
                      <span className="text-xs tabular-nums">{joursFr(ligne.jours)}</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SheetContent>
    </Sheet>
  )
}

export default function TableauDeBordVisitesPage() {
  const [periode, setPeriode] = useState('30')
  const [reponse, setReponse] = useState({ periode: '', donnees: null, erreur: '' })
  const [filtre, setFiltre] = useState(null)

  useEffect(() => {
    const controle = new AbortController()
    visitesApi.getTableauDeBord({ periode }, { signal: controle.signal })
      .then(({ data }) => setReponse({ periode, donnees: data, erreur: '' }))
      .catch((err) => {
        if (controle.signal.aborted) return
        setReponse({ periode, donnees: null, erreur: apiErrorMessage(err) })
      })
    return () => controle.abort()
  }, [periode])

  // Pendant le changement de période, l'ancien tableau reste affiché.
  const chargement = reponse.periode !== periode
  const { donnees, erreur } = reponse
  const titreDe = useCallback((cle) => donnees?.indicateurs?.[cle] || cle, [donnees])
  const ouvrir = useCallback((f) => setFiltre({ ...f, titre: titreDe(f.indicateur) }), [titreDe])

  const totaux = donnees?.totaux
  return (
    <div className="mx-auto max-w-6xl p-4">
      <PageHeader
        title="Tableau de bord des visites"
        subtitle="Délais du parcours, charge par semaine et par technicien, qualité du premier passage"
        actions={(
          <Segmented
            aria-label="Période"
            value={periode}
            onChange={setPeriode}
            options={PERIODES}
          />
        )}
      />

      {chargement && !donnees && <Spinner className="mt-8" />}
      {erreur && <p role="alert" className="mt-4 text-sm text-destructive">{erreur}</p>}

      {donnees && (
        <div className="space-y-6">
          <p className="text-sm text-muted-foreground">
            Du {dateFr(donnees.du)} au {dateFr(donnees.au)}.
          </p>

          <section aria-labelledby="tdb-attention">
            <h2 id="tdb-attention" className="mb-2 text-base font-semibold">À traiter</h2>
            <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
              <div>
                <p className="text-sm font-medium">Visites terminées en attente de revue</p>
                <p className="text-xs text-muted-foreground">
                  {totaux.en_attente_revue
                    ? `La plus ancienne attend depuis ${joursFr(donnees.en_attente_plus_ancienne_jours)}`
                    : 'Aucune visite n’attend le feu vert.'}
                </p>
              </div>
              <Chiffre
                className="text-3xl"
                valeur={totaux.en_attente_revue}
                libelle={titreDe('en_attente_revue')}
                onOuvrir={() => ouvrir({ indicateur: 'en_attente_revue' })}
              />
            </Card>
          </section>

          <section aria-labelledby="tdb-delais">
            <h2 id="tdb-delais" className="mb-2 text-base font-semibold">Délais du parcours</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {donnees.delais.map((delai) => (
                <CarteDelai key={delai.id} delai={delai} onOuvrir={ouvrir} />
              ))}
            </div>
          </section>

          <section aria-labelledby="tdb-resultats">
            <h2 id="tdb-resultats" className="mb-2 text-base font-semibold">Visites sur la période</h2>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {TUILES.map(({ cle, aide }) => (
                <Card key={cle} className="p-4">
                  <p className="text-sm font-medium">{titreDe(cle)}</p>
                  <Chiffre
                    className="text-2xl"
                    valeur={totaux[cle]}
                    libelle={titreDe(cle)}
                    onOuvrir={() => ouvrir({ indicateur: cle })}
                  />
                  <p className="text-xs text-muted-foreground">{aide}</p>
                </Card>
              ))}
              <Card className="p-4">
                <p className="text-sm font-medium">Validées du premier coup</p>
                <p className="text-2xl font-semibold tabular-nums">
                  {donnees.premier_coup_pourcent == null ? '—' : `${donnees.premier_coup_pourcent} %`}
                </p>
                <p className="text-xs text-muted-foreground">
                  <Chiffre
                    valeur={totaux.premier_coup}
                    libelle={titreDe('premier_coup')}
                    onOuvrir={() => ouvrir({ indicateur: 'premier_coup' })}
                  />{' '}
                  sans renvoi ·{' '}
                  <Chiffre
                    valeur={totaux.avec_renvoi}
                    libelle={titreDe('avec_renvoi')}
                    onOuvrir={() => ouvrir({ indicateur: 'avec_renvoi' })}
                  />{' '}
                  après « à refaire »
                </p>
              </Card>
            </div>
          </section>

          <section aria-labelledby="tdb-semaines">
            <h2 id="tdb-semaines" className="mb-2 text-base font-semibold">Par semaine</h2>
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th scope="col" className="p-2 font-medium">Semaine</th>
                    {COLONNES_SEMAINE.map((c) => (
                      <th key={c.cle} scope="col" className="p-2 text-right font-medium">{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {donnees.par_semaine.map((semaine) => (
                    <tr key={semaine.debut} className="border-b border-border last:border-0">
                      <th scope="row" className="p-2 text-left font-normal">{semaine.libelle}</th>
                      {COLONNES_SEMAINE.map((c) => (
                        <td key={c.cle} className="p-1 text-right">
                          <Chiffre
                            valeur={semaine[c.cle]}
                            libelle={`${titreDe(c.cle)}, ${semaine.libelle.toLowerCase()}`}
                            onOuvrir={() => ouvrir({
                              indicateur: c.cle, semaine: semaine.debut, precision: semaine.libelle,
                            })}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </section>

          <section aria-labelledby="tdb-techniciens">
            <h2 id="tdb-techniciens" className="mb-2 text-base font-semibold">Par technicien</h2>
            {donnees.par_technicien.length === 0 ? (
              <EmptyState title="Aucune visite sur la période" description="Changez de période pour voir l’équipe." />
            ) : (
              <Card className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-muted-foreground">
                      <th scope="col" className="p-2 font-medium">Technicien</th>
                      {COLONNES_TECHNICIEN.map((c) => (
                        <th key={c.cle} scope="col" className="p-2 text-right font-medium">{c.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {donnees.par_technicien.map((t) => (
                      <tr key={t.technicien_id ?? 'aucun'} className="border-b border-border last:border-0">
                        <th scope="row" className="p-2 text-left font-normal">{t.nom}</th>
                        {COLONNES_TECHNICIEN.map((c) => (
                          <td key={c.cle} className="p-1 text-right">
                            <Chiffre
                              valeur={t[c.cle]}
                              libelle={`${titreDe(c.cle)}, ${t.nom}`}
                              onOuvrir={() => ouvrir({
                                indicateur: c.cle, technicien: t.technicien_id, precision: t.nom,
                              })}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </section>
        </div>
      )}

      <PanneauListe filtre={filtre} periode={periode} onFermer={() => setFiltre(null)} />
    </div>
  )
}
