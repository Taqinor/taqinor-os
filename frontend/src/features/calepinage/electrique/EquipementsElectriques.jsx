import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Zap } from 'lucide-react'
import calepinageApi from '../../../api/calepinageApi'
import useResource from '../../../hooks/useResource'
import { Button, Card, EmptyState, Spinner } from '../../../ui'
import RetourAtelier from '../atelier/RetourAtelier'
import { AlerteEcriture, AvisConflit } from './AvisSaisies'
import { refusParChamp } from './entreeElectrique'
import { useEcritureElectrique } from './useEcritureElectrique'
import { TYPES_EQUIPEMENT, libelleProduit, libelleType } from './EquipementsElectriques.helpers'
import { motifFermeture } from '../conflitEcriture'

/* ============================================================================
   CALX222 — L'ONGLET « ÉQUIPEMENTS ÉLECTRIQUES » DE L'ATELIER.
   ----------------------------------------------------------------------------
   CONSTAT QUI JUSTIFIE CE FICHIER. Aucun composant du module ne pilotait un
   équipement électrique : `AffectationChaines.jsx` affecte des chaînes de
   modules et `SchemaUnifilairePanel.jsx` insère un SVG serveur, mais rien
   n'affichait les organes posés dans la scène 3D (`electrical.equipements[]`,
   CALX201 — onduleur, coffret DC/AC, compteurs, TGBT, batterie, parafoudre).
   Parité Aurora : les équipements se placent dans le modèle système AVANT le
   stringage.

   LA SOURCE EST LE DOCUMENT, PAS UNE SECONDE COPIE. `electrical.equipements[]`
   est une clé racine OPTIONNELLE du document `roof_layout` v2 (CALX201) : ce
   panneau LIT ce document par la porte EXISTANTE `calepinages.layout(id)`
   (CAL18, la même que `PlanImporteCalage.jsx`/`ModeTerrain.jsx`) — aucune
   route neuve n'est ajoutée pour la lecture. Un document sans clé `electrical`
   (aucune tâche CALX2xx encore posée côté serveur, ou une conception jamais
   électrifiée) est traité EXACTEMENT comme une liste vide : c'est ce que
   `exemple_document_sans_electrical` du contrat exerce.

   LA POSE N'EST PAS UN GESTE DE CE PANNEAU. « Poser, déplacer, retirer » un
   équipement est le geste de CALX220 (`electrique3d.ts`, scène 3D) : ce
   panneau ARME le mode de pose et laisse la scène faire le clic. `builderApi`
   est un prop OPTIONNEL (même patron que `PanneauCalques.jsx`, CALX54) — sans
   lui, ou avant que le builder soit prêt, le bouton reste actionnable mais
   RÉPOND avec un motif nommé plutôt que d'échouer en silence. Le geste
   lui-même est `builderApi.electrique.armerPose(type)`
   (`apps/web/src/scripts/roofPro11/electrique3d.ts`, CALX220 — namespace
   `electrique` déclaré par son `onApiReady`).
   CALX222 (phase 2) — LE FIL EST BRANCHÉ : l'écran de conception passe son
   `builderApi` à `AtelierPanneaux.jsx`, qui le passe à `atelier/Rail.jsx`,
   qui le relaie à chaque panneau d'onglet. Ouvert hors de la scène 3D, le
   panneau reçoit `null` et c'est le motif nommé qui s'affiche.

   ZÉRO FAIT INVENTÉ (D-CALX 7). Un `type` hors des huit connus est NOMMÉ tel
   quel (`libelleType`), jamais masqué ni requalifié. `produitId` n'est JAMAIS
   résolu en désignation ici : ce document ne porte que l'identifiant, et
   aucune autre porte de ce lot ne fait le lien organe-par-organe vers une
   fiche `stock.Produit` (`calepinages.equipements()`, CAL243, sert une AUTRE
   agrégation — panneau/onduleur/batterie/optimiseur retenus par le DEVIS,
   pas les organes posés dans la scène) — afficher un nom ici serait un fait
   inventé. L'écran affiche donc la RÉFÉRENCE brute (« Fiche produit #12 »)
   quand `produitId` est renseigné, et le dit explicitement sinon.
   ========================================================================== */

const LIBELLES_SOURCE = { saisie: 'saisie', import: 'import' }

export default function EquipementsElectriques({ calepinageId, builderApi, documentVivant = null, lectureSeule = false, fermeture = null } = {}) {
  const { id: idRoute } = useParams()
  const id = calepinageId ?? idRoute

  // T4-X5-008 — le document est RELU à chaque nouvelle empreinte (`documentVivant.empreinte`, le jeton du dernier
  // enregistrement) : un organe posé puis « Enregistrer le calepinage » s'affiche sans quitter l'onglet.
  const { data, loading, error } = useResource(
    () => calepinageApi.calepinages.layout(id), [id, documentVivant?.empreinte ?? null],
    { select: (r) => r.data, errorMessage: 'Équipements électriques indisponibles.' },
  )

  const [type, setType] = useState(TYPES_EQUIPEMENT[0])
  const [motifArmement, setMotifArmement] = useState(null)
  const [arme, setArme] = useState(false)

  // ACAL634 — « n onduleurs sont nécessaires » : la suggestion SERVIE (`onduleurs_suggeres`), tant que l'entrée
  // ne porte pas encore `nombre_onduleurs` ; « Prendre n onduleurs » l'enregistre puis relit le verdict.
  const [suggestion, setSuggestion] = useState(null)
  const [lecture, setLecture] = useState(null)
  const [refusOnduleurs, setRefusOnduleurs] = useState(null)
  const lireSuggestion = useCallback(() => Promise.resolve().then(() => Promise.all([
    calepinageApi.calepinages.evaluerElectrique(id, {}),
    calepinageApi.calepinages.entreeElectrique(id),
  ])).then(([evaluation, entree]) => {
    const propose = evaluation?.data?.onduleurs_suggeres
    const accepte = entree?.data?.entree?.nombre_onduleurs
    setLecture(entree?.data ?? null)
    setSuggestion(propose?.nombre > 1 && (accepte === null || accepte === undefined) ? propose : null)
  }).catch(() => setSuggestion(null)), [id])
  useEffect(() => { lireSuggestion() }, [lireSuggestion])
  const { ecrire, enCours, conflits, garder, recharger } = useEcritureElectrique(id, { relire: lireSuggestion })
  const prendreOnduleurs = () => {
    setRefusOnduleurs(null)
    ecrire({
      corps: { nombre_onduleurs: suggestion.nombre },
      lecture,
      apres: () => lireSuggestion(),
      refus: (err, phrase) => setRefusOnduleurs(phrase || Object.values(refusParChamp(err?.response?.data))[0]
        || 'Nombre d’onduleurs non enregistré : le serveur a refusé ce choix.'),
    })
  }

  const equipements = data?.roof_layout?.electrical?.equipements
  const liste = Array.isArray(equipements) ? equipements : []

  const armerLaPose = () => {
    const armer = builderApi?.electrique?.armerPose
    if (typeof armer !== 'function') {
      setMotifArmement(
        'Outil 3D non prêt — ouvrez la conception dans l’atelier 3D avant d’armer une pose.',
      )
      setArme(false)
      return
    }
    setMotifArmement(null)
    armer(type)
    setArme(true)
  }

  if (loading) {
    return (
      <>
        <RetourAtelier calepinageId={id} cle="equipements-electriques" />
        <Spinner />
      </>
    )
  }
  if (error) {
    return (
      <>
        <RetourAtelier calepinageId={id} cle="equipements-electriques" />
        <p className="text-sm text-destructive" data-testid="calx222-erreur">{error}</p>
      </>
    )
  }

  return (
    <>
      <RetourAtelier calepinageId={id} cle="equipements-electriques" />
      <Card className="flex flex-col gap-4 p-4" data-testid="calx222-panneau">
        <header className="flex flex-col gap-1">
          <h2 className="text-base font-semibold">Équipements électriques</h2>
          <p className="text-sm text-muted-foreground">
            Les organes posés dans l’atelier 3D (onduleur, coffrets, compteurs,
            TGBT, batterie, parafoudre) — cet écran ne pose rien, il arme la
            scène pour que le clic pose l’organe choisi.
          </p>
        </header>

        {suggestion && (
          <div role="status" className="flex flex-col gap-2 rounded border border-warning/50 bg-warning/10 p-3" data-testid="acal634-carte">
            <p className="text-sm text-foreground" data-testid="acal634-motif">{suggestion.motif}</p>
            <div>
              <Button type="button" onClick={prendreOnduleurs} disabled={lectureSeule || enCours} title={lectureSeule ? motifFermeture(fermeture) : undefined} className={lectureSeule ? 'min-h-11 disabled:pointer-events-auto' : 'min-h-11'} data-testid="acal634-prendre">
                Prendre {suggestion.nombre} onduleurs
              </Button>
            </div>
            <AvisConflit conflits={conflits} onGarder={garder} onRecharger={recharger} lectureSeule={lectureSeule || enCours} />
            {refusOnduleurs && <AlerteEcriture className="text-sm text-destructive" data-testid="acal634-refus">{refusOnduleurs}</AlerteEcriture>}
          </div>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-muted-foreground" htmlFor="calx222-type">
              Type à poser
            </label>
            <select
              id="calx222-type"
              data-testid="calx222-type"
              value={type}
              disabled={lectureSeule}
              onChange={(e) => setType(e.target.value)}
              className="h-9 rounded border border-border bg-card px-2 text-sm"
            >
              {TYPES_EQUIPEMENT.map((t) => (
                <option key={t} value={t}>{libelleType(t)}</option>
              ))}
            </select>
          </div>
          <Button type="button" onClick={armerLaPose} disabled={lectureSeule} title={lectureSeule ? motifFermeture(fermeture) : undefined} className={lectureSeule ? 'disabled:pointer-events-auto' : undefined} data-testid="calx222-armer">
            Armer la pose
          </Button>
        </div>
        {motifArmement
          ? <p className="text-sm text-destructive" data-testid="calx222-armement-motif">{motifArmement}</p>
          : null}
        {arme && !motifArmement ? (
          <p role="status" className="text-sm text-foreground" data-testid="calx222-armement-consigne">
            {`Pose de « ${libelleType(type)} » armée. Cliquez dans l’atelier 3D à l’endroit de l’organe, puis « Enregistrer le calepinage » : il s’ajoutera à cette liste.`}
          </p>
        ) : null}

        {liste.length === 0
          ? (
            <EmptyState
              data-testid="calx222-vide"
              icon={Zap}
              title="Aucun équipement électrique posé"
              description="Choisissez un type ci-dessus puis « Armer la pose » pour poser le premier organe dans l’atelier 3D."
            />
          )
          : (
            <ul className="flex flex-col gap-2" data-testid="calx222-liste">
              {liste.map((eq) => (
                <li
                  key={eq?.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-3 py-2 text-sm"
                  data-testid={`calx222-equipement-${eq?.id}`}
                >
                  <span className="flex flex-col">
                    <span className="font-medium">{eq?.label || libelleType(eq?.type)}</span>
                    <span className="text-xs text-muted-foreground">
                      {libelleType(eq?.type)}
                      {' — '}
                      {libelleProduit(eq?.produitId)}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground" data-testid={`calx222-source-${eq?.id}`}>
                    {LIBELLES_SOURCE[eq?.source] ?? (eq?.source || 'source inconnue')}
                  </span>
                </li>
              ))}
            </ul>
          )}
      </Card>
    </>
  )
}
