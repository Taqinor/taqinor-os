import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import calepinageApi from '../../../api/calepinageApi'
import useResource from '../../../hooks/useResource'
import { formatNumber, formatPercent } from '../../../lib/format'
import { Button, Card, EmptyState, Spinner } from '../../../ui'
import RetourAtelier from '../atelier/RetourAtelier'
import { messageLectureSimulation } from '../delaiReseau'
import { celluleLongueur, libelleChamp, libelleCote } from './CheminementCables.helpers'
import ParcoursDuPan from './ParcoursDuPan'
import Pourquoi from '../commun/Pourquoi'
import { lienManque } from '../production/lienManque'
import { motifFermeture } from '../conflitEcriture'
import ZoneEcriture from '../commun/ZoneEcriture'

/* ============================================================================
   CALX229 — L'ONGLET « CHEMINEMENT & CÂBLES » DE L'ATELIER.
   ----------------------------------------------------------------------------
   CONSTAT QUI JUSTIFIE CE FICHIER. `resultat['cables']` (CAL131) ne porte que
   DEUX lignes scalaires (`W1` DC, `W2` AC) : aucune chute par tronçon, aucun
   métré par section, aucun cumul le long du chemin. `PanneauProduction.jsx`,
   `DiagrammePertes.jsx` et `AffectationChaines.jsx` lisent `resultat`, aucun
   n'affiche un tronçon. Parité HelioScope : chaque conducteur porte sa chute
   totale.

   LA SOURCE EST `GET calepinages/<pk>/troncons/` (CALX203, contrat
   `calepinage_troncons.json`) — SEULE porte de ce panneau, ajoutée EN FIN de
   `calepinageApi.js` (`// CALX229`). La route est servie par
   `views/troncons.py` (CALX228, producteur `services/troncons.py`) : un 404
   ne signifie donc plus « route pas déployée » mais « calepinage introuvable »
   (identifiant inconnu ou d'une autre société) — l'écran le dit avec un état
   dédié plutôt que le message d'erreur générique.

   ZÉRO CHIFFRE INVENTÉ (D-CALX 7), DANS LES DEUX SENS. `null` n'est JAMAIS
   affiché comme `0` : `formatNumber`/`formatPercent` (lib/format.js) rendent
   déjà « — » pour `null`, ce panneau ne réimplémente donc rien de son cru
   pour cette règle. Une longueur publie TOUJOURS son origine
   (`services/cables.py`, discipline `Longueur`) : jamais un nombre nu.

   LES OMISSIONS DU SERVEUR SONT RECOPIÉES, JAMAIS REFORMULÉES. `omissions[]`
   nomme déjà le tronçon, le champ et le motif en français — l'écran les
   affiche tels quels, un champ à côté (jamais fondu dans) le motif.
   ========================================================================== */

const CODE_INTROUVABLE = 'CALX229_INTROUVABLE'

/** ACAL472 — « Proposer le tracé » : le plus court chemin le long des rangées et de la
    rive est calculé par la scène 3D (`builderApi.electrique.proposerCheminement`) ; ce
    panneau ne calcule rien. Un refus est affiché tel que la scène le nomme. */
function ProposerTrace({ builderApi, lectureSeule, fermeture }) {
  const [cote, setCote] = useState('dc')
  const [de, setDe] = useState('')
  const [vers, setVers] = useState('')
  const [resultat, setResultat] = useState(null)
  const equipements = builderApi?.electrique?.documentElectrique?.()?.equipements ?? []
  const proposer = () => {
    const proposerCheminement = builderApi?.electrique?.proposerCheminement
    if (typeof proposerCheminement !== 'function') {
      setResultat('Outil 3D non prêt — ouvrez la conception dans l’atelier 3D avant de proposer un tracé.')
      return
    }
    const r = proposerCheminement({ cote, de, vers })
    setResultat(r.ok
      ? `Tracé proposé : ${r.cheminement.points.length} points. Enregistrez l’atelier pour que le métré le mesure.`
      : r.message)
  }
  const champ = (id, valeur, set, libelle, options) => (
    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
      {libelle}
      <select
        data-testid={`acal472-${id}`}
        value={valeur}
        disabled={lectureSeule}
        onChange={(e) => set(e.target.value)}
        className="h-9 rounded border border-border bg-card px-2 text-sm text-foreground"
      >
        {options}
      </select>
    </label>
  )
  const organes = [<option key="" value="">—</option>, ...equipements.map((e) => (
    <option key={e.id} value={e.id}>{e.label || e.id}</option>
  ))]
  return (
    <ZoneEcriture>
    <section className="flex flex-wrap items-end gap-3" data-testid="acal472-bloc">
      {champ('cote', cote, setCote, 'Côté', ['dc', 'ac', 'terre'].map((c) => (
        <option key={c} value={c}>{libelleCote(c)}</option>
      )))}
      {champ('de', de, setDe, 'De', organes)}
      {champ('vers', vers, setVers, 'Vers', organes)}
      <Button type="button" onClick={proposer} disabled={lectureSeule} title={lectureSeule ? motifFermeture(fermeture) : undefined} className={lectureSeule ? 'disabled:pointer-events-auto' : undefined} data-testid="acal472-proposer">Proposer le tracé</Button>
      {resultat && <p className="w-full text-sm" data-testid="acal472-resultat">{resultat}</p>}
    </section>
    </ZoneEcriture>
  )
}

export default function CheminementCables({ calepinageId, builderApi, lectureSeule = false, fermeture = null } = {}) {
  const { id: idRoute } = useParams()
  const id = calepinageId ?? idRoute

  const { data, loading, error, refetch } = useResource(
    () => calepinageApi.calepinages.troncons(id), id,
    {
      select: (r) => r.data,
      // ACAL2075 — hors 404, la phrase partagée qui nomme la simulation et le geste (« Réessayer » relance la lecture).
      errorMessage: (err) => (err?.response?.status === 404
        ? CODE_INTROUVABLE
        : messageLectureSimulation(err)),
    },
  )

  if (loading) {
    return (
      <>
        <RetourAtelier calepinageId={id} cle="cheminement-cables" />
        <Spinner />
      </>
    )
  }

  if (error === CODE_INTROUVABLE) {
    return (
      <>
        <RetourAtelier calepinageId={id} cle="cheminement-cables" />
        <EmptyState
          data-testid="calx229-introuvable"
          tone="neutral"
          title="Calepinage introuvable"
          description="Ce calepinage n’existe pas (ou plus) pour votre société : aucun métré de tronçons n’est affiché."
        />
      </>
    )
  }
  if (error) {
    return (
      <>
        <RetourAtelier calepinageId={id} cle="cheminement-cables" />
        <p className="text-sm text-destructive" data-testid="calx229-erreur">{error}</p>
        <Button variant="outline" onClick={refetch} data-testid="cal-reessayer-lecture">Réessayer</Button>
      </>
    )
  }

  const troncons = Array.isArray(data?.troncons) ? data.troncons : []
  const totaux = data?.totaux || {}
  const metreParSection = Array.isArray(totaux.metre_par_section) ? totaux.metre_par_section : []
  // ACAL1540 — une même phrase (même champ dit en mots, même motif) servie
  // pour chaque tronçon ne s'affiche qu'UNE fois : le texte reste celui du
  // serveur, seule la répétition tombe.
  const omissions = (Array.isArray(data?.omissions) ? data.omissions : []).filter(
    (o, rang, toutes) => toutes.findIndex(
      (autre) => libelleChamp(autre?.champ) === libelleChamp(o?.champ) && autre?.motif === o?.motif,
    ) === rang,
  )

  return (
    <>
      <RetourAtelier calepinageId={id} cle="cheminement-cables" />
      <Card className="flex flex-col gap-4 p-4" data-testid="calx229-panneau">
        <header className="flex flex-col gap-1">
          <h2 className="text-base font-semibold">Cheminement &amp; câbles</h2>
          <p className="text-sm text-muted-foreground">
            La longueur des câbles et la tension perdue en route, pour chaque
            partie du trajet.
          </p>
        </header>

        <div className="flex flex-wrap gap-4 text-sm" data-testid="calx229-totaux">
          <span>
            Chute DC cumulée :
            {' '}
            <strong data-testid="calx229-total-dc">{formatPercent(totaux.dc_chute_pct, { decimals: 2 })}</strong>
            <Pourquoi cle="electrique.chute_dc_cumulee" valeurs={{ totaux }} />
          </span>
          <span>
            Chute AC cumulée :
            {' '}
            <strong data-testid="calx229-total-ac">{formatPercent(totaux.ac_chute_pct, { decimals: 2 })}</strong>
            <Pourquoi cle="electrique.chute_ac_cumulee" valeurs={{ totaux }} />
          </span>
        </div>

        <ProposerTrace builderApi={builderApi} lectureSeule={lectureSeule} fermeture={fermeture} />

        {/* ACAL641 — motif de parcours et point de collecte, par pan (niveau expert). */}
        <ParcoursDuPan calepinageId={id} troncons={troncons} lectureSeule={lectureSeule} onEnregistre={refetch} />

        {troncons.length === 0
          ? (
            <EmptyState
              data-testid="calx229-vide"
              title="Aucun tronçon mesurable"
              description="Aucun cheminement n’est tracé sur ce plan — tracez les liaisons dans l’atelier 3D, ou saisissez leurs longueurs."
              action={(
                // P102-03 — cet écran n'a aucun champ de longueur : le lien mène à la première des deux cases.
                <Link className="underline" to={lienManque(id, { onglet: 'saisies-electriques', champ: 'acal153-champ-dc_m' })}>
                  Saisir les longueurs
                </Link>
              )}
            />
          )
          : (
            <table className="w-full text-left text-sm" data-testid="calx229-troncons">
              <thead>
                <tr className="text-xs uppercase text-muted-foreground">
                  <th scope="col" className="py-1">Repère</th>
                  <th scope="col" className="py-1">Côté</th>
                  <th scope="col" className="py-1">De → vers</th>
                  <th scope="col" className="py-1">Longueur</th>
                  <th scope="col" className="py-1">Section</th>
                  <th scope="col" className="py-1">Critère dimensionnant</th>
                  <th scope="col" className="py-1">Chute</th>
                  <th scope="col" className="py-1">Chute cumulée</th>
                </tr>
              </thead>
              <tbody>
                {troncons.map((t) => (
                  <tr key={t.id} data-testid={`calx229-troncon-${t.id}`}>
                    <th scope="row" className="py-1 font-normal">{t.id}</th>
                    <td className="py-1">{libelleCote(t.cote)}</td>
                    <td className="py-1">{`${t.de ?? '—'} → ${t.vers ?? '—'}`}</td>
                    <td className="py-1" data-testid={`calx229-longueur-${t.id}`}>
                      {celluleLongueur(t)}
                      <Pourquoi cle="electrique.longueur_troncon" valeurs={t} />
                    </td>
                    <td className="py-1" data-testid={`calx229-section-${t.id}`}>
                      {t.section_mm2 === null || t.section_mm2 === undefined
                        ? '—'
                        : `${formatNumber(t.section_mm2, { decimals: 1 })} mm²`}
                      <Pourquoi cle="electrique.section_troncon" valeurs={t} />
                    </td>
                    <td className="py-1" title={t.regle_source || ''}>
                      {t.critere_dimensionnant || '—'}
                    </td>
                    <td className="py-1" data-testid={`calx229-chute-${t.id}`}>
                      {formatPercent(t.chute_pct, { decimals: 2 })}
                    </td>
                    <td className="py-1">{formatPercent(t.chute_cumulee_pct, { decimals: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

        <section className="flex flex-col gap-1" data-testid="calx229-metre-section">
          <p className="text-xs font-medium text-muted-foreground">Métré à commander, par section</p>
          {metreParSection.length === 0
            ? <p className="text-sm text-muted-foreground">Aucun métré publié.</p>
            : (
              <ul className="text-sm">
                {metreParSection.map((ligne, index) => (
                  // La section peut valoir `null` plusieurs fois (pas de clé
                  // stable côté serveur) : l'ordre servi fait foi.
                  <li key={index}>
                    {ligne.section_mm2 === null || ligne.section_mm2 === undefined
                      ? 'Section non déterminée'
                      : `${formatNumber(ligne.section_mm2, { decimals: 1 })} mm²`}
                    {' : '}
                    {formatNumber(ligne.longueur_m, { decimals: 1 })}
                    {' m'}
                  </li>
                ))}
              </ul>
            )}
        </section>

        {omissions.length > 0
          ? (
            <section className="flex flex-col gap-1" data-testid="calx229-omissions">
              <p className="text-xs font-medium text-muted-foreground">Ce qui n’a pas pu être calculé</p>
              <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                {omissions.map((o, index) => (
                  // Pas d'identifiant stable côté serveur pour une omission.
                  <li key={index} data-testid={`calx229-omission-${index}`}>
                    {libelleChamp(o.champ) ? <span className="font-medium">{`${libelleChamp(o.champ)} — `}</span> : null}
                    {o.motif}
                  </li>
                ))}
              </ul>
            </section>
          )
          : null}
      </Card>
    </>
  )
}
