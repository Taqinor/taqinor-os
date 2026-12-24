import { useCallback, useEffect, useState } from 'react'
import { messageRefus } from '../commun/refusServeur'
import { useParams } from 'react-router-dom'
import calepinageApi from '../../../api/calepinageApi'
import { StateBlock } from '../../../components/StateBlock'
import { Badge, Button, Card, EmptyState, Spinner } from '../../../ui'
import { History } from 'lucide-react'
import { dateHeureMaroc } from '../../../lib/format'

/* ACAL44 — le motif d'un bouton d'écriture en lecture seule (devis lié figé). */
const MOTIF_LECTURE_SEULE = 'Conception figée : révisez le devis (nouvelle version) pour la modifier.'

/* ACAL106 — la confirmation dit ce que la restauration remplace et ce qu'elle
   conserve, mot pour mot la règle serveur (`services/versions.py::
   restaurer_version`, ACAL45) : seul le DESSIN revient, le rendu 3D est vidé,
   les saisies restent, et l'état actuel est déposé « Avant restauration ».
   N2 — la simulation rangée reste : « à jour » si elle a été calculée sur le
   dessin restauré, sinon l'enregistrement la relance (pose complète). */
const TEXTE_CONFIRMATION_RESTAURATION = 'Remplace le dessin et vide le rendu 3D ; '
  + 'saisies électriques et pertes conservées ; la simulation n’est « à jour » que si elle a été calculée sur ce dessin '
  + '(sinon, pose complète, elle repart d’elle-même) ; '
  + 'l’état actuel est gardé comme version « Avant restauration ».'

/* ============================================================================
   CALX36 — L'HISTORIQUE DES VERSIONS ET LA RESTAURATION.
   ----------------------------------------------------------------------------
   Constat : `calepinageApi.js` expose déjà `versions`/`restaurerVersion`
   (actions `versions` et `restaurer-version` du `CalepinageViewSet`), et
   `FicheCalepinage.jsx` n'affichait que le NOMBRE de versions : ce panneau
   est l'écran qui les appelle.

   LA VERSION COURANTE est la PREMIÈRE de la liste : le sélecteur
   (`selectors.versions`) trie `-created_at` — la plus récente EST l'état
   actuel du calepinage. Elle est marquée et n'a pas de bouton « Restaurer »
   (restaurer la version déjà courante ne voudrait rien dire).

   RESTAURER CRÉE UNE VERSION NEUVE (`services/versions.py::restaurer_version`,
   appelé en tête d'écriture commune) : AUCUNE version n'est jamais réécrite
   ni supprimée — le rappel est affiché en permanence, pas seulement au clic.
   Confirmation en DEUX TEMPS (« Restaurer » → « Confirmer » / « Annuler »)
   avant l'appel réseau : une restauration est irréversible-conceptuellement
   (elle change l'état COURANT), jamais un simple clic.
   ========================================================================== */

/* ACAL23 — le motif d'un refus est celui du SERVEUR : 409 du verrou
   `{roof_layout: [msg]}` (devis lié accepté, refusé, expiré ou remplacé ; un
   devis envoyé : sa mise à jour crée une version 2), 409/400 `{detail}` ou un champ nommé. Jamais
   reformulé ; repli générique seulement quand le serveur n'a rien dit. */
// ACAL279 — LE décodeur commun (`commun/refusServeur.js`).
const messageRefusServeur = messageRefus

/* CYC-VERSIONS — le libellé que le serveur donne à la version née d'une restauration
   (`services/versions.py::restaurer_version`). La page se recharge après le geste : où l'on est se lit dans la liste. */
const LIBELLE_RESTAUREE = /^Restauration de la version #(\d+)$/

function LigneVersionRestauree({ versions }) {
  const origine = LIBELLE_RESTAUREE.exec(versions?.[0]?.libelle ?? '')
  if (!origine) return null
  const source = versions.find((v) => String(v.id) === origine[1])
  return (
    <p role="status" className="mt-2 text-sm text-foreground" data-zone="version-restauree">
      {source
        ? `Vous êtes sur la version restaurée : « ${source.libelle || `Version ${source.id}`} » du ${dateHeureMaroc(source.cree_le)}. `
        : 'Vous êtes sur une version restaurée. '}
      L’état d’avant est gardé comme version « Avant restauration ».
    </p>
  )
}

/* ACAL23 — APRÈS une restauration réussie, la scène 3D est relue : sans
   `onRecharger`, « Enregistrer le calepinage » republiait la copie d'avant et
   annulait la restauration en silence (porte CYC-05). `onRecharger` est
   relayé par le Rail depuis l'écran de conception (l'unique rechargement). */
export default function PanneauVersions({ calepinageId: idPropose, onRecharger = null, lectureSeule = false } = {}) {
  const { id: idUrl } = useParams()
  const calepinageId = idPropose ?? idUrl

  const [versions, setVersions] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [echecLecture, setEchecLecture] = useState(false)
  const [confirmationId, setConfirmationId] = useState(null)
  const [restaurationEnCours, setRestaurationEnCours] = useState(null)

  const charger = useCallback(() => {
    if (!calepinageId) return Promise.resolve()
    return Promise.resolve(calepinageApi.calepinages.versions(calepinageId))
      .then((res) => { setEchecLecture(false); setVersions(Array.isArray(res?.data) ? res.data : []) })
      .catch(() => setEchecLecture(true))
  }, [calepinageId])

  useEffect(() => { charger() }, [charger])

  const demanderRestauration = (id) => { setConfirmationId(id); setErreur(null) }
  const annulerRestauration = () => setConfirmationId(null)

  const confirmerRestauration = (id) => {
    setRestaurationEnCours(id)
    Promise.resolve(calepinageApi.calepinages.restaurerVersion(calepinageId, id))
      .then(async () => {
        setConfirmationId(null)
        await charger()
        // ACAL23 — la scène relit le document restauré (jamais la copie d'avant).
        if (typeof onRecharger === 'function') await onRecharger()
      })
      .catch((err) => setErreur(
        messageRefusServeur(err, 'La restauration n’a pas pu être effectuée.')))
      .finally(() => setRestaurationEnCours(null))
  }

  return (
    <div className="mt-6" data-testid="cal-versions">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">Versions</p>
      <p className="mt-2 text-xs text-muted-foreground" data-testid="cal-versions-rappel">
        Restaurer une version crée une version neuve : aucune version n’est
        jamais réécrite ni supprimée.
      </p>
      <LigneVersionRestauree versions={versions} />

      {erreur && (
        <p role="alert" className="mt-3 text-sm text-destructive" data-testid="cal-versions-erreur">
          {erreur}
        </p>
      )}

      {/* Lot 69 — historique non relu : la liste déjà lue reste, et la lecture se relance. */}
      {echecLecture && (
        <StateBlock
          error={versions === null
            ? 'L’historique des versions n’a pas pu être chargé.'
            : 'Historique pas à jour : la relecture a échoué.'}
          onRetry={charger}
          className="mt-3"
        />
      )}

      <div className="mt-3">
        {versions === null ? (!echecLecture && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner />
            Chargement des versions…
          </div>
        )) : versions.length === 0 ? (
          <EmptyState
            icon={History}
            title="Aucune version pour l’instant"
            description="Un instantané apparaît ici à chaque écriture sur la conception."
          />
        ) : (
          <ul className="space-y-2">
            {versions.map((version, index) => {
              const courante = index === 0
              const enConfirmation = confirmationId === version.id
              return (
                <Card key={version.id} className="p-3" data-testid={`cal-versions-ligne-${version.id}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-sm text-foreground">
                        <span>{version.libelle || `Version ${version.id}`}</span>
                        {courante && (
                          <Badge variant="outline" data-testid={`cal-versions-courante-${version.id}`}>
                            Version courante
                          </Badge>
                        )}
                        {version.a_un_resultat && (
                          <Badge variant="outline">Avec résultat</Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {dateHeureMaroc(version.cree_le)}
                        {version.cree_par?.nom_complet ? ` · ${version.cree_par.nom_complet}` : ''}
                      </div>
                    </div>

                    {!courante && (
                      enConfirmation ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {/* ACAL106 — ce que la restauration REMPLACE et ce
                              qu'elle CONSERVE (sémantique serveur ACAL45). */}
                          <p
                            className="w-full text-xs text-muted-foreground"
                            data-testid={`cal-versions-confirmation-${version.id}`}
                          >
                            {TEXTE_CONFIRMATION_RESTAURATION}
                          </p>
                          <span className="text-xs text-muted-foreground">Confirmer la restauration ?</span>
                          <Button
                            size="sm"
                            onClick={() => confirmerRestauration(version.id)}
                            disabled={restaurationEnCours === version.id}
                            data-testid={`cal-versions-confirmer-${version.id}`}
                          >
                            {restaurationEnCours === version.id ? 'Restauration…' : 'Confirmer'}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={annulerRestauration}
                            disabled={restaurationEnCours === version.id}
                            data-testid={`cal-versions-annuler-${version.id}`}
                          >
                            Annuler
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => demanderRestauration(version.id)}
                          disabled={lectureSeule}
                          title={lectureSeule ? MOTIF_LECTURE_SEULE : undefined}
                          data-testid={`cal-versions-restaurer-${version.id}`}
                        >
                          Restaurer
                        </Button>
                      )
                    )}
                  </div>
                </Card>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
