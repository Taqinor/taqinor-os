import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import calepinageApi from '../../../api/calepinageApi'
import { ecrireOuRetrouver, estDelaiDepasse, MESSAGE_ENREGISTREMENT_EXPIRE } from '../delaiReseau'
import { useConfirmDialog } from '../../../ui/confirm'
// Lot 22 (reprise 74ec38028) — un `type="number"` laissait un Chrome en anglais avaler la virgule (« 1,5 » lu 15).
import ChampDecimal from '../../../pages/ventes/generator/ChampDecimal'

/* ============================================================================
   CALX367 — LA POSE RÉELLE (AS-BUILT), EN ONGLET DE L'ATELIER.
   ----------------------------------------------------------------------------
   CONSTAT. Aucun composant de `features/calepinage/` ne parlait de pose
   réelle ni d'écart de chantier : le chantier savait LIRE le calepinage
   (`apps/installations/tests_cal245_bloc_calepinage.py`), jamais lui
   répondre. Parité SolarGrade — suivi des réserves et rapports de terrain
   (https://solargrade.io/).

   LE CONTRAT EST CELUI DU SERVEUR : `contract_samples/
   calepinage_asbuilt_ecarts.json` (CALX337), servi par
   `GET/POST calepinages/<pk>/pose-reelle/` (CALX366). GET et POST rendent la
   MÊME forme : chaque réponse remplace la grille, aucun second appel.

   AUCUN CALCUL ICI. L'écart affiché est celui du SERVEUR (posé − prévu, deux
   saisies réelles). Un pan SANS saisie affiche un écart VIDE et la mention du
   serveur — jamais `0`, qui dirait « conforme » alors que personne n'a
   compté. Un refus s'affiche SOUS le champ du pan fautif, et le bandeau NOMME
   le pan et le champ (règle du 08/09/2026) — jamais un « non enregistré »
   générique.
   ========================================================================== */

/** Ce que le bandeau dit des clés de refus que l'écran rend sous leur champ (le motif est sous le champ). */
const NOMS_CHAMPS = { pan: 'pan', modules_poses: 'modules posés', releve_le: 'date du relevé', creer_version: 'version' }

/** L'écart publié, signé — `''` quand le serveur n'en publie aucun. */
function ecartLisible(ecart) {
  if (ecart === null || ecart === undefined) return ''
  return ecart > 0 ? `+${ecart}` : String(ecart)
}

/** Les champs de saisie d'une réponse du serveur, pan par pan. */
function saisieDe(ligne) {
  return {
    modules: ligne.modules_poses === null || ligne.modules_poses === undefined
      ? ''
      : String(ligne.modules_poses),
    position: ligne.ecarts_position || '',
    // ACAL246 - la date de releve est PAR LIGNE, prefillee depuis le serveur ;
    // `dateModifiee` : l'utilisateur l'a changee (seule alors elle est envoyee).
    date: ligne.releve_le || '',
    dateModifiee: false,
    brouillon: false,
  }
}

const VIDE = { modules: '', position: '', date: '', dateModifiee: false, brouillon: false }

const MESSAGE_RETRAIT_EXPIRE = 'Le serveur n’a pas répondu à temps : le retrait n’est pas confirmé. '
  + 'Cliquez de nouveau sur « Retirer » pour réessayer.'
const MESSAGE_VERSION_EXPIREE = 'Le serveur n’a pas répondu à temps : la version n’est pas confirmée. '
  + 'Cliquez de nouveau sur « Créer une version depuis les écarts » : des écarts inchangés ne créent pas de doublon.'

/* ACAL268 — une ligne est indexée par l'identifiant STABLE de son pan
   (`zone_id`, contrat `calepinage_asbuilt_ecarts.json`) : deux pans de même
   libellé sont deux lignes indépendantes, et un pan renommé garde sa saisie.
   Le libellé n'est qu'un affichage. */
const cleDe = (ligne) => String(ligne?.zone_id ?? ligne?.pan ?? '')
const libelleDe = (ligne) => ligne?.libelle || ligne?.pan || cleDe(ligne)

/* Écriture restée sans réponse : la ligne relue du pan porte-t-elle la saisie envoyée ? */
function saisieEcrite(data, corps) {
  const ligne = (data.lignes || []).find((l) => cleDe(l) === corps.pan)
  if (!ligne) return false
  const lue = saisieDe(ligne)
  const [envoye, ecrit] = [String(corps.modules_poses ?? '').trim(), lue.modules.trim()]
  return (envoye === '' ? ecrit === '' : ecrit !== '' && Number(ecrit) === Number(envoye))
    && lue.position.trim() === String(corps.ecarts_position ?? '').trim()
    && (corps.releve_le === undefined || lue.date === corps.releve_le)
}

function saisiesDe(lignes) {
  const saisies = {}
  for (const ligne of lignes || []) saisies[cleDe(ligne)] = saisieDe(ligne)
  return saisies
}

export default function PoseReelle({ calepinageId: idPropose } = {}) {
  const { id: idUrl } = useParams()
  const calepinageId = idPropose ?? idUrl
  const { confirmDelete } = useConfirmDialog()

  const [etat, setEtat] = useState(null)
  const [saisies, setSaisies] = useState({})
  const [erreurLecture, setErreurLecture] = useState(null)
  // `{ pan, champs: {champ: message} }` — le pan dont la saisie a été refusée.
  const [refus, setRefus] = useState(null)
  const [enCours, setEnCours] = useState(null)
  const [message, setMessage] = useState(null)

  // `pan` : seule CETTE ligne est rehydratee (les brouillons des autres pans
  // survivent a un enregistrement) ; `null` : aucune ; absent : toute la grille.
  const appliquer = useCallback((res, pan) => {
    const donnees = res?.data && typeof res.data === 'object' ? res.data : {}
    setEtat(donnees)
    if (pan === undefined) {
      // Lot 69 — une lecture qui arrive APRÈS le début d'une saisie (réseau
      // lent, second chargement) ne réécrit pas les pans déjà touchés : seuls
      // les pans sans brouillon prennent la valeur du serveur.
      setSaisies((avant) => {
        const neuves = saisiesDe(donnees.lignes)
        for (const cle of Object.keys(neuves)) {
          if (avant[cle]?.brouillon) neuves[cle] = avant[cle]
        }
        return neuves
      })
    } else if (pan !== null) {
      const ligne = (donnees.lignes || []).find((l) => cleDe(l) === pan)
      if (ligne) setSaisies((s) => ({ ...s, [pan]: saisieDe(ligne) }))
    }
    return donnees
  }, [])

  const charger = useCallback(() => {
    if (!calepinageId) return Promise.resolve()
    return Promise.resolve(calepinageApi.calepinages.poseReelle(calepinageId))
      .then(appliquer)
      .catch(() => setErreurLecture('La pose réelle de ce calepinage n’a pas pu être lue.'))
  }, [calepinageId, appliquer])

  useEffect(() => { charger() }, [charger])

  const majSaisie = (pan, champ, valeur) => setSaisies((s) => ({
    ...s,
    [pan]: {
      ...(s[pan] || VIDE),
      [champ]: valeur,
      brouillon: true,
      ...(champ === 'date' ? { dateModifiee: true } : {}),
    },
  }))

  // Le refus SANS l'enveloppe technique `error` : un texte par clé, jamais un objet ; `repli` si rien n'est dit.
  const corpsRefus = (err, repli) => {
    const corps = err?.response?.data
    const champs = {}
    if (corps && typeof corps === 'object' && !Array.isArray(corps)) {
      for (const [cle, v] of Object.entries(corps)) {
        const t = Array.isArray(v) ? v.filter((x) => typeof x === 'string').join(' ') : v
        if (cle !== 'error' && typeof t === 'string' && t.trim()) champs[cle] = t
      }
    }
    return Object.keys(champs).length ? champs : { detail: repli }
  }

  const enregistrer = (ligne) => {
    const pan = cleDe(ligne)
    const libelle = libelleDe(ligne)
    const saisie = saisies[pan] || VIDE
    setEnCours(pan)
    setRefus(null)
    setMessage(null)
    const corps = {
      // ACAL268 — le pan est désigné par son identifiant STABLE.
      pan,
      modules_poses: saisie.modules,
      ecarts_position: saisie.position,
    }
    // La date n'est envoyee que si modifiee : une correction du texte conserve
    // la date et l'auteur du releve (ACAL245).
    if (saisie.dateModifiee) corps.releve_le = saisie.date
    ecrireOuRetrouver(
      async () => calepinageApi.calepinages.enregistrerPoseReelle(calepinageId, corps),
      async () => calepinageApi.calepinages.poseReelle(calepinageId),
      (data) => saisieEcrite(data, corps),
    )
      .then((res) => {
        appliquer(res, pan)
        setMessage(`Pose du pan ${libelle} enregistrée.`)
      })
      .catch((err) => setRefus({
        pan, libelle,
        expire: estDelaiDepasse(err),
        champs: estDelaiDepasse(err) ? { detail: MESSAGE_ENREGISTREMENT_EXPIRE }
          : corpsRefus(err, 'La saisie a été refusée par le serveur.'),
      }))
      .finally(() => setEnCours(null))
  }

  /* ACAL268 — retirer le relevé d'un pan ORPHELIN (supprimé du document) :
     DELETE pose-reelle/<zone_id>/, puis relecture. Le refus (404) est rendu
     sur la ligne. */
  const retirer = async (ligne) => {
    const pan = cleDe(ligne)
    // AERR114 — la boîte nomme le pan avant tout appel.
    if (!(await confirmDelete({
      title: `Retirer le relevé du pan ${libelleDe(ligne)} ?`,
      description: 'Ce pan n’existe plus dans le calepinage : son relevé de pose réelle sera supprimé.',
      confirmLabel: 'Retirer',
    }))) return
    setEnCours(pan)
    setRefus(null)
    setMessage(null)
    // Délai dépassé : la grille est relue ; la ligne absente, le retrait est fait.
    ecrireOuRetrouver(
      async () => calepinageApi.calepinages.supprimerPoseReelle(calepinageId, pan),
      async () => calepinageApi.calepinages.poseReelle(calepinageId),
      (data) => Array.isArray(data.lignes) && !data.lignes.some((l) => cleDe(l) === pan),
    )
      .then(() => {
        setMessage(`Relevé du pan ${libelleDe(ligne)} retiré.`)
        return charger()
      })
      .catch((err) => setRefus(estDelaiDepasse(err)
        ? { pan, libelle: libelleDe(ligne), titre: `Retrait non confirmé — pan ${libelleDe(ligne)}`, champs: { detail: MESSAGE_RETRAIT_EXPIRE } }
        : { pan, libelle: libelleDe(ligne), champs: corpsRefus(err, 'Le retrait a été refusé par le serveur.') }))
      .finally(() => setEnCours(null))
  }

  const creerVersion = () => {
    setEnCours('version')
    setRefus(null)
    setMessage(null)
    // Délai dépassé : seule une version PLUS RÉCENTE que celle affichée avant le clic prouve que le gel est fait.
    const versionAvant = etat?.version_creee ?? null
    let relue = false
    ecrireOuRetrouver(
      async () => calepinageApi.calepinages.creerVersionPoseReelle(calepinageId),
      async () => { relue = true; return calepinageApi.calepinages.poseReelle(calepinageId) },
      (data) => data.version_creee != null && data.version_creee !== versionAvant,
    )
      .then((res) => {
        // Les brouillons sont conservés : la version ne rehydrate aucune ligne.
        const donnees = appliquer(res, null)
        let texte = 'Aucune version n’a été gelée.'
        if (donnees.version_creee) {
          texte = !relue && res?.status === 200
            ? `Version n° ${donnees.version_creee} déjà gelée (écarts inchangés).`
            : `Version n° ${donnees.version_creee} gelée depuis les écarts.`
        }
        setMessage(texte)
      })
      .catch((err) => setRefus(estDelaiDepasse(err)
        ? { pan: null, titre: 'Version non confirmée', champs: { detail: MESSAGE_VERSION_EXPIREE } }
        : { pan: null, champs: corpsRefus(err, 'La version a été refusée par le serveur.') }))
      .finally(() => setEnCours(null))
  }

  const lignes = Array.isArray(etat?.lignes) ? etat.lignes : []
  const champsRefus = refus ? Object.keys(refus.champs) : []
  // Les champs que le bandeau NOMME en français ; toute autre clé du serveur est dite en clair (texte seul).
  const nomsRefus = champsRefus.filter((cle) => Object.hasOwn(NOMS_CHAMPS, cle)).map((cle) => NOMS_CHAMPS[cle])
  const autresRefus = champsRefus.filter((cle) => !Object.hasOwn(NOMS_CHAMPS, cle) && cle !== 'detail').map((cle) => refus.champs[cle])
  const erreurDe = (pan, champ) => (refus && refus.pan === pan ? refus.champs[champ] : undefined)

  return (
    <div className="rounded-xl border border-border bg-card mt-6 p-6" data-testid="cal-pose-reelle">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">Pose réelle (as-built)</p>

      {refus && champsRefus.length > 0 && (
        <p
          role="alert"
          data-testid="cal-pose-bandeau"
          className="mt-3 rounded border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200"
        >
          {refus.titre ?? (refus.pan
            ? `${refus.expire ? 'Enregistrement non confirmé' : 'Saisie refusée'} — pan ${refus.libelle || refus.pan}${nomsRefus.length ? ` : ${nomsRefus.join(', ')}` : ''}`
            : 'Version refusée')}
        </p>
      )}
      {autresRefus.map((motif) => (
        <p key={motif} role="alert" data-testid="cal-pose-erreur-autre" className="mt-2 text-xs text-[color:var(--cal-refus)]">{motif}</p>
      ))}

      {erreurLecture && (
        <p role="alert" data-testid="cal-pose-erreur-lecture" className="mt-3 text-sm text-[color:var(--cal-refus)]">
          {erreurLecture}
        </p>
      )}

      {etat === null && !erreurLecture && (
        <p className="mt-3 text-sm text-muted-foreground" data-testid="cal-pose-chargement">
          Lecture de la pose réelle…
        </p>
      )}

      {etat !== null && lignes.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground" data-testid="cal-pose-vide">
          Aucun pan prévu dans ce calepinage : dessinez la conception (ou retenez
          une variante) avant de saisir la pose réelle.
        </p>
      )}

      {lignes.length > 0 && (
        <>
          <p className="mt-3 text-sm text-muted-foreground" data-testid="cal-pose-source">
            {`Prévu lu dans : ${etat.source || '—'} · total prévu ${etat.total_prevu ?? '—'} · `}
            {etat.total_pose === null || etat.total_pose === undefined
              ? 'aucun pan relevé'
              : `total posé ${etat.total_pose}`}
          </p>

          <p className="mt-2 text-xs text-muted-foreground" data-testid="cal-pose-brouillon-note">
            Les saisies non enregistrées ne sont pas conservées si vous quittez la page.
          </p>

          <table className="mt-4 w-full text-sm" role="grid" data-testid="cal-pose-grille">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th scope="col">Pan</th>
                <th scope="col">Prévu</th>
                <th scope="col">Posé</th>
                <th scope="col">Écart</th>
                <th scope="col">Relevé le</th>
                <th scope="col">Écarts de position</th>
                <th scope="col"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((ligne) => {
                const cle = cleDe(ligne)
                const libelle = libelleDe(ligne)
                const saisie = saisies[cle] || VIDE
                const erreurDate = erreurDe(cle, 'releve_le')
                const erreurPan = erreurDe(cle, 'pan')
                const erreurModules = erreurDe(cle, 'modules_poses')
                return (
                  <tr key={cle} data-testid={`cal-pose-ligne-${cle}`} className="align-top">
                    <td className="py-2 text-foreground">
                      {libelle}
                      {ligne.orphelin && (
                        <p className="mt-1 text-xs text-primary-text" data-testid={`cal-pose-orphelin-${cle}`}>
                          Pan supprimé du document — hors totaux
                        </p>
                      )}
                      {erreurPan && (
                        <p role="alert" data-testid={`cal-pose-erreur-pan-${cle}`} className="mt-1 text-xs text-[color:var(--cal-refus)]">
                          {erreurPan}
                        </p>
                      )}
                    </td>
                    <td className="py-2" data-testid={`cal-pose-prevu-${cle}`}>
                      {ligne.modules_prevus ?? ''}
                    </td>
                    <td className="py-2">
                      <ChampDecimal
                        natif
                        aria-label={`Modules posés — ${libelle}`}
                        data-testid={`cal-pose-modules-${cle}`}
                        value={saisie.modules}
                        onValeur={(v) => majSaisie(cle, 'modules', v)}
                        className="w-20 rounded border border-border bg-[var(--cal-surface)] px-2 py-1 text-foreground"
                      />
                      {erreurModules && (
                        <p role="alert" data-testid={`cal-pose-erreur-modules-${cle}`} className="mt-1 text-xs text-[color:var(--cal-refus)]">
                          {erreurModules}
                        </p>
                      )}
                    </td>
                    <td className="py-2">
                      <span data-testid={`cal-pose-ecart-${cle}`}>{ecartLisible(ligne.ecart)}</span>
                      {ligne.mention && (
                        <p className="mt-1 text-xs text-muted-foreground" data-testid={`cal-pose-mention-${cle}`}>
                          {ligne.mention}
                        </p>
                      )}
                    </td>
                    <td className="py-2">
                      <input
                        type="date"
                        aria-label={`Relevé le — ${libelle}`}
                        data-testid={`cal-pose-date-${cle}`}
                        value={saisie.date}
                        onChange={(e) => majSaisie(cle, 'date', e.target.value)}
                        className="rounded border border-border bg-[var(--cal-surface)] px-2 py-1 text-foreground"
                      />
                      {ligne.releve_par?.nom_complet && (
                        <p className="mt-1 text-xs text-muted-foreground" data-testid={`cal-pose-auteur-${cle}`}>
                          {`par ${ligne.releve_par.nom_complet}`}
                        </p>
                      )}
                      {erreurDate && (
                        <p role="alert" data-testid={`cal-pose-erreur-releve_le-${cle}`} className="mt-1 text-xs text-[color:var(--cal-refus)]">
                          {erreurDate}
                        </p>
                      )}
                      {saisie.brouillon && (
                        <p className="mt-1 text-xs text-primary-text" data-testid={`cal-pose-brouillon-${cle}`}>
                          Brouillon non enregistré
                        </p>
                      )}
                    </td>
                    <td className="py-2">
                      <textarea
                        aria-label={`Écarts de position — ${libelle}`}
                        data-testid={`cal-pose-position-${cle}`}
                        value={saisie.position}
                        onChange={(e) => majSaisie(cle, 'position', e.target.value)}
                        className="w-full rounded border border-border bg-[var(--cal-surface)] px-2 py-1 text-foreground"
                      />
                    </td>
                    <td className="py-2">
                      {ligne.orphelin
                        ? (
                          <button
                            type="button"
                            onClick={() => retirer(ligne)}
                            disabled={enCours !== null}
                            data-testid={`cal-pose-retirer-${cle}`}
                            className="rounded bg-red-500/20 px-3 py-1 text-xs font-semibold text-red-200 disabled:opacity-50"
                          >
                            {enCours === cle ? 'Retrait…' : 'Retirer'}
                          </button>
                        )
                        : (
                          <button
                            type="button"
                            onClick={() => enregistrer(ligne)}
                            disabled={enCours !== null}
                            data-testid={`cal-pose-enregistrer-${cle}`}
                            className="rounded bg-brass-500/20 px-3 py-1 text-xs font-semibold text-primary-text disabled:opacity-50"
                          >
                            {enCours === cle ? 'Envoi…' : 'Enregistrer'}
                          </button>
                        )}
                      {erreurDe(cle, 'detail') && (
                        <p role="alert" data-testid={`cal-pose-erreur-detail-${cle}`} className="mt-1 text-xs text-[color:var(--cal-refus)]">
                          {String(erreurDe(cle, 'detail'))}
                        </p>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          <button
            type="button"
            onClick={creerVersion}
            disabled={enCours !== null}
            data-testid="cal-pose-creer-version"
            className="mt-5 block rounded bg-brass-500/20 px-4 py-2 text-sm font-semibold text-primary-text disabled:opacity-50"
          >
            {enCours === 'version' ? 'Gel en cours…' : 'Créer une version depuis les écarts'}
          </button>
          {refus && refus.pan === null && refus.champs.creer_version && (
            <p role="alert" data-testid="cal-pose-erreur-creer_version" className="mt-2 text-xs text-[color:var(--cal-refus)]">
              {refus.champs.creer_version}
            </p>
          )}
          {etat.version_creee !== null && etat.version_creee !== undefined && (
            <p className="mt-2 text-xs text-muted-foreground" data-testid="cal-pose-version">
              {`Dernière version née des écarts : n° ${etat.version_creee}.`}
            </p>
          )}
        </>
      )}

      {refus?.champs?.detail && (
        <p role="alert" data-testid="cal-pose-erreur-detail" className="mt-2 text-xs text-[color:var(--cal-refus)]">
          {String(refus.champs.detail)}
        </p>
      )}

      {message && (
        <p role="status" data-testid="cal-pose-message" className="mt-3 text-sm text-muted-foreground">
          {message}
        </p>
      )}
    </div>
  )
}
