import { useEffect, useRef, useState } from 'react'
import { messageRefus, refusServeur } from '../commun/refusServeur'
import { useParams } from 'react-router-dom'
import calepinageApi from '../../../api/calepinageApi'
import { StateBlock } from '../../../components/StateBlock'
import AvisLectureEnEchec from '../commun/AvisLectureEnEchec'
import { cleDuCorps, oublierCle } from '../cleIdempotence'
import { useConfirmDialog } from '../../../ui/confirm'
import { creerRepere, lngLatVersMetres, ORDRE_LNGLAT } from '../repere'
import { RAISON_LECTURE_SEULE, lireConflit } from '../conflitEcriture'
import {
  COTE_VIDE, CHAINE_VIDE, TYPES_OBSTACLE, champsDuReleve, corpsDuReleve, validerAvantEnvoi,
} from '../releve/corpsReleve'

/* ============================================================================
   CALX25 — LE RELEVÉ TERRAIN (CHAÎNES DE COTES) SUR UN PANNEAU.
   ----------------------------------------------------------------------------
   CONSTAT. `GET/POST calepinages/<pk>/releve/` (CAL64, `views/releve.py` →
   `services/releve.py` → le solveur pur `core.calepinage.solveur_cotes`,
   modèle `ReleveTerrain` avec azimut boussole et précision) sont servis et
   testés, mais AUCUN écran ne les consomme. Parité Aurora COMPASS — le relevé
   de site est une étape NUMÉROTÉE du parcours de conception :
   https://help.aurorasolar.com/hc/en-us/articles/21240604594963.

   AUCUN CALCUL ICI. Ce panneau saisit les chaînes de cotes et l'azimut, les
   envoie par la porte existante, et affiche EXACTEMENT ce que le solveur
   rend : la géométrie résolue (positions, cote DÉDUITE marquée à confirmer)
   OU, chaîne par chaîne, le POINT DE RUPTURE que le solveur nomme
   (`motif` — jamais un second calcul de fermeture côté écran).

   AUCUNE COTE INVENTÉE EN SILENCE (CAL64). Une chaîne à qui il manque PLUS
   D'UNE cote est refusée AVANT tout envoi réseau (le noyau ne peut déduire
   qu'une seule inconnue) — l'erreur se pose SOUS la chaîne fautive, jamais un
   « non enregistré » générique (règle fondateur du 08/09/2026). Un azimut
   boussole saisi SANS sa précision est refusé de la même façon : la valeur
   nue se lirait comme une mesure exacte.
   ========================================================================== */

function ChampTexte({ id, testId, label, valeur, onChange, type = 'text' }) {
  return (
    <label className="block" data-testid={testId}>
      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
      <input
        type={type}
        step={type === 'number' ? 'any' : undefined}
        id={id}
        value={valeur ?? ''}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded border border-border bg-[var(--cal-surface)] px-2 py-1 text-sm text-foreground"
      />
    </label>
  )
}

function BlocCote({ chaineIndex, coteIndex, cote, onChange, onRetirer }) {
  return (
    <div
      className="mt-2 flex flex-wrap items-end gap-2"
      data-testid={`cal-releve-chaine-${chaineIndex}-cote-${coteIndex}`}
    >
      <ChampTexte
        id={`cal-releve-chaine-${chaineIndex}-cote-${coteIndex}-nom`}
        testId={`cal-releve-chaine-${chaineIndex}-cote-${coteIndex}-nom`}
        label="Nom de la cote"
        valeur={cote.nom}
        onChange={(v) => onChange({ ...cote, nom: v })}
      />
      <ChampTexte
        id={`cal-releve-chaine-${chaineIndex}-cote-${coteIndex}-valeur`}
        testId={`cal-releve-chaine-${chaineIndex}-cote-${coteIndex}-valeur`}
        label="Valeur (m) — vide = à déduire"
        type="number"
        valeur={cote.valeur}
        onChange={(v) => onChange({ ...cote, valeur: v })}
      />
      <button
        type="button"
        onClick={onRetirer}
        data-testid={`cal-releve-chaine-${chaineIndex}-cote-${coteIndex}-retirer`}
        className="text-xs text-muted-foreground underline"
      >
        Retirer la cote
      </button>
    </div>
  )
}

function BlocChaine({ index, chaine, erreur, onChange, onRetirer }) {
  const majCote = (coteIndex, cote) => {
    const cotes = [...chaine.cotes]
    cotes[coteIndex] = cote
    onChange({ ...chaine, cotes })
  }
  const ajouterCote = () => onChange({ ...chaine, cotes: [...chaine.cotes, COTE_VIDE()] })
  const retirerCote = (coteIndex) => onChange({
    ...chaine, cotes: chaine.cotes.filter((_, i) => i !== coteIndex),
  })

  return (
    <fieldset
      className="mt-4 border-t border-border pt-4"
      data-testid={`cal-releve-chaine-${index}`}
    >
      <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{`Chaîne ${index + 1}`}</legend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <ChampTexte
          id={`cal-releve-chaine-${index}-nom`}
          testId={`cal-releve-chaine-${index}-nom`}
          label="Nom de la chaîne"
          valeur={chaine.nom}
          onChange={(v) => onChange({ ...chaine, nom: v })}
        />
        <ChampTexte
          id={`cal-releve-chaine-${index}-total_mesure`}
          testId={`cal-releve-chaine-${index}-total_mesure`}
          label="Total mesuré (m)"
          type="number"
          valeur={chaine.totalMesure}
          onChange={(v) => onChange({ ...chaine, totalMesure: v })}
        />
        <ChampTexte
          id={`cal-releve-chaine-${index}-tolerance_m`}
          testId={`cal-releve-chaine-${index}-tolerance_m`}
          label="Tolérance de fermeture (m)"
          type="number"
          valeur={chaine.toleranceM}
          onChange={(v) => onChange({ ...chaine, toleranceM: v })}
        />
      </div>

      <p className="text-xs font-semibold uppercase tracking-wide mt-3 text-muted-foreground">Cotes</p>
      {chaine.cotes.map((cote, coteIndex) => (
        <BlocCote
          // Une cote n'a pas d'identifiant stable avant enregistrement ;
          // l'ordre EST la clé.
          key={coteIndex}
          chaineIndex={index}
          coteIndex={coteIndex}
          cote={cote}
          onChange={(c) => majCote(coteIndex, c)}
          onRetirer={() => retirerCote(coteIndex)}
        />
      ))}
      <button
        type="button"
        onClick={ajouterCote}
        data-testid={`cal-releve-chaine-${index}-ajouter-cote`}
        className="mt-2 text-xs text-primary-text underline"
      >
        + Ajouter une cote
      </button>

      {/* L'ERREUR SOUS LA CHAÎNE FAUTIVE — jamais un refus générique
          (règle fondateur du 08/09/2026). Le message NOMME les cotes. */}
      {erreur && (
        <p
          role="alert"
          data-testid={`cal-releve-erreur-chaine-${index}`}
          className="mt-2 text-xs text-[color:var(--cal-refus)]"
        >
          {erreur}
        </p>
      )}

      <button
        type="button"
        onClick={onRetirer}
        data-testid={`cal-releve-chaine-${index}-retirer`}
        className="mt-2 block text-xs text-muted-foreground underline"
      >
        Retirer la chaîne
      </button>
    </fieldset>
  )
}

/** UNE chaîne résolue : la géométrie du solveur, OU son point de rupture nommé. */
function ChaineResolue({ index, resolue }) {
  const cotesManquantes = (resolue.cotes || [])
    .filter((c) => c.valeur === null || c.valeur === undefined)
    .map((c) => c.nom)

  return (
    <div className="mt-3 border-t border-border pt-3" data-testid={`cal-releve-resultat-chaine-${index}`}>
      <p className="text-sm font-semibold text-foreground">{resolue.nom}</p>
      {resolue.ok
        ? (
          <p className="text-sm text-muted-foreground" data-testid={`cal-releve-resultat-chaine-${index}-fermee`}>
            {`Chaîne fermée — positions : ${(resolue.positions || []).map((p) => p.toFixed(3)).join(' · ')} m`}
          </p>
        )
        : (
          <p
            role="alert"
            data-testid={`cal-releve-resultat-chaine-${index}-rupture`}
            className="text-sm text-[color:var(--cal-refus)]"
          >
            {`Point de rupture (solveur) : ${resolue.motif || 'fermeture non tenue'}`}
          </p>
        )}
      {cotesManquantes.length > 0 && (
        <p className="text-xs text-amber-200" data-testid={`cal-releve-resultat-chaine-${index}-manquante`}>
          {`Cote manquante : ${cotesManquantes.join(', ')}`}
        </p>
      )}
      {(resolue.cotes || []).filter((c) => c.a_confirmer).map((c) => (
        <p
          key={c.nom}
          className="text-xs text-amber-200"
          data-testid={`cal-releve-resultat-chaine-${index}-a-confirmer-${c.nom}`}
        >
          {`Cote « ${c.nom} » déduite par fermeture (${c.valeur} m) — à confirmer à l’exécution.`}
        </p>
      ))}
    </div>
  )
}

/* ACAL207 (D-ACAL-28) — « Appliquer la cote au pan ». Le dessinateur choisit le pan, le
   CÔTÉ i → i+1 (longueur actuelle affichée, mesurée par LA projection `repere.js`) et une
   cote MESURÉE du relevé ; le SERVEUR recale ce côté par homothétie et dépose une version.
   Aucune homothétie ici, aucune application automatique ; une cote « à confirmer » n'est
   pas proposée. */
function cotesDuPan(zone) {
  const sommets = Array.isArray(zone?.vertices) ? zone.vertices : []
  if (sommets.length < 3) return []
  let repere
  try {
    repere = creerRepere({ origine_lnglat: sommets[0], ordre: ORDRE_LNGLAT })
  } catch {
    return []
  }
  const m = sommets.map((s) => lngLatVersMetres(repere, s, ORDRE_LNGLAT))
  return m.map((a, i) => {
    const b = m[(i + 1) % m.length]
    return { index: i, longueur: Math.hypot(b.x - a.x, b.y - a.y) }
  })
}

function mesuresDuReleve(releve) {
  const saisies = Array.isArray(releve?.chaines) ? releve.chaines : []
  const mesures = []
  ;(releve?.geometrie?.chaines ?? []).forEach((chaine, rang) => {
    const tolerance = Number(saisies[rang]?.tolerance_m)
    const precision = Number.isFinite(tolerance) ? tolerance : null
    if (Number(chaine.total_mesure) > 0) {
      mesures.push({ cle: `${rang}-total`, libelle: `${chaine.nom} — total`,
        longueur: Number(chaine.total_mesure), aConfirmer: false, precision })
    }
    for (const cote of chaine.cotes ?? []) {
      if (!(Number(cote.valeur) > 0)) continue
      mesures.push({ cle: `${rang}-${cote.nom}`, libelle: `${chaine.nom} / ${cote.nom}`,
        longueur: Number(cote.valeur), aConfirmer: Boolean(cote.a_confirmer), precision })
    }
  })
  return mesures
}

// ACAL279 — LE décodeur commun (`commun/refusServeur.js`).
const premierMessage = (err) => messageRefus(err, 'La cote n’a pas pu être appliquée — réessayez.')

/** Un refus du serveur, champ par champ (sinon son motif sous `detail`). */
function erreursDuRefus(err, repli) {
  const { message, champs } = refusServeur(err)
  return Object.keys(champs).length ? champs : { detail: message || repli }
}

/* ACAL279 — le bandeau nomme les champs EN FRANÇAIS, jamais par leur clé brute. */
const LIBELLES_CHAMPS = {
  releve_le: 'Relevé le', azimut_boussole_deg: 'Azimut boussole',
  precision_azimut_deg: 'Précision de l’azimut', notes: 'Notes de terrain',
  chaines: 'Chaînes de cotes', photo_ids: 'Photos', obstacles: 'Obstacles',
}
const libelleChamp = (cle) => {
  const chaine = /^chaines\[(\d+)\]$/.exec(cle)
  if (chaine) return `Chaîne ${Number(chaine[1]) + 1}`
  const obstacle = /^obstacles\[(\d+)\]/.exec(cle)
  if (obstacle) return `Obstacle ${Number(obstacle[1]) + 1}`
  return LIBELLES_CHAMPS[cle] || cle
}

/* Lot 69 — un obstacle relevé, dit avec ses cotes (virgule française) ; une cote non relevée n'est pas écrite. */
const metres = (v) => `${String(v).replace('.', ',')} m`
function phraseObstacle(o) {
  const nom = TYPES_OBSTACLE.find(([cle]) => cle === o.type)?.[1] ?? 'Obstacle'
  return [
    `${nom} ${String(o.largeur_m).replace('.', ',')} × ${metres(o.longueur_m)}`,
    o.hauteur_m != null && `hauteur ${metres(o.hauteur_m)}`,
    o.distance_gauche_m != null && `à ${metres(o.distance_gauche_m)} du bord gauche`,
    o.distance_bas_m != null && `à ${metres(o.distance_bas_m)} du bord bas`,
  ].filter(Boolean).join(', ') + (o.note ? ` — ${o.note}` : '')
}

function ObstaclesReleves({ obstacles }) {
  if (obstacles.length === 0) return null
  return (
    <div className="mt-4 border-t border-border pt-3" data-testid="cal-releve-obstacles">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Obstacles relevés — à dessiner sur le toit
      </p>
      <ul className="mt-1 text-sm text-foreground">
        {obstacles.map((o, i) => <li key={i}>{phraseObstacle(o)}</li>)}
      </ul>
    </div>
  )
}

function ErreurChamp({ champ, erreurs }) {
  if (!erreurs[champ]) return null
  return (
    <p role="alert" data-testid={`cal-releve-erreur-${champ}`} className="mt-1 text-xs text-[color:var(--cal-refus)]">
      {erreurs[champ]}
    </p>
  )
}

function AppliquerCoteAuPan({ calepinageId, releve, documentVivant = null, lectureSeule = false }) {
  const [conception, setConception] = useState(null)
  const [empreinte, setEmpreinte] = useState(null) // ACON2 — même patron qu'AppliquerAzimutAuPan
  const [zoneId, setZoneId] = useState('')
  const [coteIndex, setCoteIndex] = useState('')
  const [mesureCle, setMesureCle] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [retour, setRetour] = useState(null)
  const [echecConception, setEchecConception] = useState(false) // Lot 69 — non lue : dite, avec « Réessayer »
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    if (!calepinageId) return undefined
    let vivant = true
    Promise.resolve(calepinageApi.calepinages.layout?.(calepinageId))
      .then((res) => {
        if (!vivant) return
        setConception(res?.data?.roof_layout ?? null)
        setEmpreinte(res?.data?.empreinte_document ?? null)
        setEchecConception(false)
      })
      .catch(() => { if (vivant) setEchecConception(true) })
    return () => { vivant = false }
  }, [calepinageId, essai])

  const zones = (Array.isArray(conception?.zones) ? conception.zones : [])
    .filter((z) => z && Array.isArray(z.vertices) && z.vertices.length >= 3)
  const zone = zones.find((z) => String(z.id) === zoneId) ?? null
  const cotes = cotesDuPan(zone)
  const mesures = mesuresDuReleve(releve)
  const mesure = mesures.find((m) => m.cle === mesureCle && !m.aConfirmer) ?? null
  if (releve?.id && mesures.length > 0 && echecConception) {
    return (
      <AvisLectureEnEchec testId="cal-releve-cote-illisible" onReessayer={() => setEssai((n) => n + 1)}
        message="La conception n’a pas pu être lue : la cote ne peut pas être appliquée au pan." />
    )
  }
  if (!releve?.id || zones.length === 0 || mesures.length === 0) return null

  const appliquer = () => {
    if (!zone || coteIndex === '' || !mesure || lectureSeule) return
    setEnCours(true)
    setRetour(null)
    Promise.resolve(calepinageApi.calepinages.appliquerCoteReleve(calepinageId, releve.id, {
      zone_id: zone.id,
      cote_index: Number(coteIndex),
      longueur_m: mesure.longueur,
      base_empreinte: documentVivant?.empreinte || empreinte,
    }))
      .then((res) => {
        const apres = res?.data?.empreinte_document ?? null
        if (res?.data?.roof_layout) {
          setConception(res.data.roof_layout)
          // ACON2 — l'atelier vivant reprend la section ET le jeton rendus.
          if (Array.isArray(res.data.roof_layout.zones)) {
            documentVivant?.appliquerSection?.('zones', res.data.roof_layout.zones, apres)
          }
        }
        setEmpreinte(apres ?? empreinte)
        setRetour({ ok: true, texte: `Cote appliquée au côté ${coteIndex} — nouvelle version${
          mesure.precision != null ? ` (précision ± ${mesure.precision} m)` : ''}.` })
      })
      .catch((err) => {
        // Lot 2 critique #32 — jeton périmé ≠ verrou (motif serveur).
        const conflit = lireConflit(err)
        setRetour({ ok: false, texte: conflit?.documentModifie
          ? 'Le calepinage a changé ailleurs : rechargez avant d’appliquer la cote.'
          : (conflit?.motif ?? premierMessage(err)) })
      })
      .finally(() => setEnCours(false))
  }

  return (
    <div className="mt-5 border-t border-border pt-4" data-testid="cal-releve-appliquer-cote">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Appliquer la cote au pan</p>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className="text-sm text-muted-foreground">
          Pan
          <select value={zoneId} data-testid="cal-releve-cote-pan"
            onChange={(e) => { setZoneId(e.target.value); setCoteIndex('') }}
            className="mt-1 w-full rounded border border-border bg-[var(--cal-surface)] px-2 py-1 text-sm text-foreground">
            <option value="">— choisir —</option>
            {zones.map((z) => <option key={z.id} value={String(z.id)}>{z.label || z.id}</option>)}
          </select>
        </label>
        <label className="text-sm text-muted-foreground">
          Côté
          <select value={coteIndex} data-testid="cal-releve-cote-cote" disabled={!zone}
            onChange={(e) => setCoteIndex(e.target.value)}
            className="mt-1 w-full rounded border border-border bg-[var(--cal-surface)] px-2 py-1 text-sm text-foreground">
            <option value="">— choisir —</option>
            {cotes.map((c) => (
              <option key={c.index} value={String(c.index)}>
                {`Côté ${c.index} → ${(c.index + 1) % cotes.length} (${c.longueur.toFixed(2)} m)`}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-muted-foreground">
          Cote mesurée
          <select value={mesureCle} data-testid="cal-releve-cote-mesure"
            onChange={(e) => setMesureCle(e.target.value)}
            className="mt-1 w-full rounded border border-border bg-[var(--cal-surface)] px-2 py-1 text-sm text-foreground">
            <option value="">— choisir —</option>
            {mesures.map((m) => (
              <option key={m.cle} value={m.cle} disabled={m.aConfirmer}>
                {`${m.libelle} : ${m.longueur.toFixed(2)} m${
                  m.precision != null ? ` ± ${m.precision} m` : ''}${m.aConfirmer ? ' (à confirmer)' : ''}`}
              </option>
            ))}
          </select>
        </label>
      </div>
      {lectureSeule && (
        <p className="mt-2 text-xs text-muted-foreground" data-testid="cal-releve-cote-lecture-seule">
          {RAISON_LECTURE_SEULE}
        </p>
      )}
      <button type="button" onClick={appliquer}
        disabled={enCours || !zone || coteIndex === '' || !mesure || lectureSeule}
        data-testid="cal-releve-cote-appliquer"
        className="mt-3 block rounded border border-brass-400/60 px-4 py-2 text-sm text-primary-text disabled:opacity-50">
        Appliquer la cote au pan
      </button>
      {retour && (
        <p role={retour.ok ? 'status' : 'alert'} data-testid="cal-releve-cote-retour"
          className={`mt-2 text-sm ${retour.ok ? 'text-muted-foreground' : 'text-[color:var(--cal-refus)]'}`}>
          {retour.texte}
        </p>
      )}
    </div>
  )
}

/* ACAL206 (D-ACAL-28) — « Appliquer l'azimut au pan ». L'azimut boussole du relevé n'est
   JAMAIS appliqué d'office : le dessinateur choisit le pan, puis clique. L'écriture passe par
   la primitive d'écriture par section (`layout/section/`, jeton `base_empreinte`) : seuls
   `facingAzimuthDeg`, `facingAzimuthSource = 'releve'` et `facingAzimuthPrecisionDeg` de CE
   pan sont posés — les autres pans et les autres clés ne sont pas touchés. Sans précision
   déclarée, le geste n'existe pas (une valeur nue se lirait comme une mesure exacte). */
function AppliquerAzimutAuPan({
  calepinageId, releve, documentVivant = null, lectureSeule = false,
}) {
  const [conception, setConception] = useState(null)
  const [empreinte, setEmpreinte] = useState(null)
  const [zoneId, setZoneId] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [retour, setRetour] = useState(null)
  const [echecConception, setEchecConception] = useState(false) // Lot 69 — non lue : dite, avec « Réessayer »
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    if (!calepinageId) return undefined
    let vivant = true
    Promise.resolve(calepinageApi.calepinages.layout?.(calepinageId))
      .then((res) => {
        if (!vivant) return
        setConception(res?.data?.roof_layout ?? null)
        setEmpreinte(res?.data?.empreinte_document ?? null)
        setEchecConception(false)
      })
      .catch(() => { if (vivant) setEchecConception(true) })
    return () => { vivant = false }
  }, [calepinageId, essai])

  const azimut = releve?.azimut
  const precision = azimut?.precision_deg
  const zones = (Array.isArray(conception?.zones) ? conception.zones : [])
    .filter((z) => z && z.id !== undefined && z.id !== null)
  if (!azimut || azimut.deg == null || precision == null) return null
  if (echecConception) {
    return (
      <AvisLectureEnEchec testId="cal-releve-azimut-illisible" onReessayer={() => setEssai((n) => n + 1)}
        message="La conception n’a pas pu être lue : l’azimut ne peut pas être appliqué au pan." />
    )
  }
  if (zones.length === 0) return null
  const zone = zones.find((z) => String(z.id) === zoneId) ?? null

  const appliquer = () => {
    if (!zone || lectureSeule) return
    setEnCours(true)
    setRetour(null)
    Promise.resolve(calepinageApi.calepinages.enregistrerSectionLayout(calepinageId, {
      cle: 'zones',
      zone_id: zone.id,
      champs: {
        facingAzimuthDeg: Number(azimut.deg),
        facingAzimuthSource: 'releve',
        facingAzimuthPrecisionDeg: Number(precision),
      },
      // Lot 2 critique #24 / #31 — le jeton de l'atelier VIVANT d'abord (comme
      // SaisiePente) : la base lue au montage, périmée dès la première
      // retouche, ferait un 409 « changé ailleurs » sur son propre document.
      base_empreinte: documentVivant?.empreinte || empreinte,
    }))
      .then((res) => {
        const apres = res?.data?.empreinte_document ?? null
        if (res?.data?.roof_layout) {
          setConception(res.data.roof_layout)
          // L'atelier vivant reprend la section ET le jeton rendus.
          if (Array.isArray(res.data.roof_layout.zones)) {
            documentVivant?.appliquerSection?.('zones', res.data.roof_layout.zones, apres)
          }
        }
        setEmpreinte(apres ?? empreinte)
        setRetour({ ok: true, texte: `Azimut ${azimut.deg}° (± ${precision}°) appliqué au pan « ${
          zone.label || zone.id} ».` })
      })
      .catch((err) => {
        // Lot 2 critique #32 — « changé ailleurs » SEULEMENT pour le jeton
        // périmé ; le verrou dit SON motif serveur.
        const conflit = lireConflit(err)
        setRetour({
          ok: false,
          texte: conflit?.documentModifie
            ? 'Le calepinage a changé ailleurs : rechargez avant d’appliquer l’azimut.'
            : (conflit?.motif ?? premierMessage(err)),
        })
      })
      .finally(() => setEnCours(false))
  }

  return (
    <div className="mt-5 border-t border-border pt-4" data-testid="cal-releve-appliquer-azimut">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Appliquer l’azimut au pan</p>
      <p className="mt-1 text-sm text-muted-foreground" data-testid="cal-releve-azimut-mesure">
        {`Azimut relevé : ${azimut.deg}° ± ${precision}°`}
      </p>
      <label className="mt-2 block text-sm text-muted-foreground">
        Pan
        <select value={zoneId} data-testid="cal-releve-azimut-pan"
          onChange={(e) => setZoneId(e.target.value)}
          className="mt-1 w-full rounded border border-border bg-[var(--cal-surface)] px-2 py-1 text-sm text-foreground">
          <option value="">— choisir —</option>
          {zones.map((z) => <option key={z.id} value={String(z.id)}>{z.label || z.id}</option>)}
        </select>
      </label>
      {lectureSeule && (
        <p className="mt-2 text-xs text-muted-foreground" data-testid="cal-releve-azimut-lecture-seule">
          {RAISON_LECTURE_SEULE}
        </p>
      )}
      <button type="button" onClick={appliquer} disabled={enCours || !zone || lectureSeule}
        data-testid="cal-releve-azimut-appliquer"
        className="mt-3 block rounded border border-brass-400/60 px-4 py-2 text-sm text-primary-text disabled:opacity-50">
        Appliquer l’azimut au pan
      </button>
      {retour && (
        <p role={retour.ok ? 'status' : 'alert'} data-testid="cal-releve-azimut-retour"
          className={`mt-2 text-sm ${retour.ok ? 'text-muted-foreground' : 'text-[color:var(--cal-refus)]'}`}>
          {retour.texte}
        </p>
      )}
    </div>
  )
}

export default function PanneauReleve({
  calepinageId: idPropose, lectureSeule = false, documentVivant = null,
  saisieReleveOuverte = false, // P89-3 — droit de RELEVER sans celui de modifier : le relevé se saisit, la conception non
}) {
  const saisieFermee = lectureSeule && !saisieReleveOuverte
  const { id: idUrl } = useParams()
  const calepinageId = idPropose ?? idUrl
  const { confirmDelete } = useConfirmDialog()

  const [releveLe, setReleveLe] = useState('')
  const [notes, setNotes] = useState('')
  const [azimutDeg, setAzimutDeg] = useState('')
  const [precisionDeg, setPrecisionDeg] = useState('')
  const [chaines, setChaines] = useState([CHAINE_VIDE()])
  const [erreurs, setErreurs] = useState({})
  const [resultat, setResultat] = useState(null)
  const [enCours, setEnCours] = useState(false)
  const [message, setMessage] = useState(null)
  // ACAL205 — le relevé COURANT (relu au montage), l'historique, les photos
  // du calepinage (cochables) et celles rattachées au relevé.
  const [releveCourantId, setReleveCourantId] = useState(null)
  // ACON1 — le relevé AFFICHÉ au formulaire (créé ou corrigé en dernier) : c'est
  // lui que visent « Enregistrer (corriger) » et « Supprimer », jamais le courant serveur.
  const [releveAfficheId, setReleveAfficheId] = useState(null)
  const cleReleve = useRef(null) // { cle, empreinte } : la clé d'idempotence du relevé à créer, voir `enregistrer`
  const [historique, setHistorique] = useState([])
  const [photosSite, setPhotosSite] = useState([])
  const [echecLecture, setEchecLecture] = useState(false)
  const [essai, setEssai] = useState(0)
  const [echecPhotos, setEchecPhotos] = useState(false) // Lot 69 — relues seules : la saisie en cours reste
  const [essaiPhotos, setEssaiPhotos] = useState(0)
  const [photoIds, setPhotoIds] = useState([])
  const [obstacles, setObstacles] = useState([]) // lot 69 — ceux du relevé affiché, tels que servis (lecture seule ici)

  useEffect(() => {
    if (!calepinageId) return undefined
    let vivant = true
    Promise.resolve(calepinageApi.calepinages.releve?.(calepinageId))
      .then((res) => {
        const donnees = res?.data
        if (!vivant || !donnees) return
        const releves = donnees.releves ?? []
        setHistorique(releves)
        setReleveCourantId(donnees.releve_courant_id ?? null)
        setReleveAfficheId(donnees.releve_courant_id ?? null)
        const courant = releves.find((r) => r.id === donnees.releve_courant_id)
        if (courant) {
          const champs = champsDuReleve(courant)
          setReleveLe(champs.releveLe)
          setNotes(champs.notes)
          setAzimutDeg(champs.azimutDeg)
          setPrecisionDeg(champs.precisionDeg)
          setChaines(champs.chaines)
          setPhotoIds(champs.photoIds)
          setObstacles(courant.obstacles ?? [])
          setResultat({ releve: courant })
        }
      })
      .catch(() => { if (vivant) setEchecLecture(true) })
    return () => { vivant = false }
  }, [calepinageId, essai])

  useEffect(() => {
    if (!calepinageId) return undefined
    let vivant = true
    Promise.resolve(calepinageApi.calepinages.photos?.(calepinageId))
      .then((res) => { if (vivant) { setPhotosSite(res?.data?.photos ?? []); setEchecPhotos(false) } })
      .catch(() => { if (vivant) setEchecPhotos(true) })
    return () => { vivant = false }
  }, [calepinageId, essaiPhotos])

  const relire = () => { setEchecLecture(false); setEssai((n) => n + 1) }

  const basculerPhoto = (photoId) => setPhotoIds((ids) => (
    ids.includes(photoId) ? ids.filter((i) => i !== photoId) : [...ids, photoId]
  ))

  const majChaine = (index, chaine) => setChaines((cs) => cs.map((c, i) => (i === index ? chaine : c)))
  const ajouterChaine = () => setChaines((cs) => [...cs, CHAINE_VIDE()])
  const retirerChaine = (index) => setChaines((cs) => cs.filter((_, i) => i !== index))

  /**
   * `mode` 'corriger' : PATCH du relevé courant (le MÊME relevé) ;
   * 'creer' : POST d'une NOUVELLE ligne. L'historique garde sa longueur après
   * une correction.
   */
  const enregistrer = (mode) => {
    const erreursSaisie = validerAvantEnvoi(chaines, azimutDeg, precisionDeg)
    setErreurs(erreursSaisie)
    setMessage(null)
    if (Object.keys(erreursSaisie).length > 0) return
    if (!calepinageId) return

    const corps = corpsDuReleve({ releveLe, chaines, azimutDeg, precisionDeg, notes, photoIds })
    const corriger = mode === 'corriger' && releveAfficheId
    // Lot 69 — corriger : la clé est absente, le serveur garde sa liste ; une NOUVELLE ligne reprend les obstacles affichés.
    if (!corriger && obstacles.length > 0) corps.obstacles = obstacles
    // Création : la clé est tirée avant le premier envoi et gardée tant que le corps ne change pas (réponse perdue ⇒ même clé).
    const cle = corriger ? null : cleDuCorps(cleReleve, corps)
    setEnCours(true)
    Promise.resolve(corriger
      ? calepinageApi.calepinages.corrigerReleve(calepinageId, releveAfficheId, corps)
      : calepinageApi.calepinages.enregistrerReleve(calepinageId, corps, { idempotencyKey: cle }))
      .then((res) => {
        if (!corriger) oublierCle(cleReleve) // relevé pris : le suivant aura sa propre clé
        const donnees = res?.data ?? null
        setResultat(donnees)
        if (donnees?.releve) setObstacles(donnees.releve.obstacles ?? [])
        if (donnees?.releves) setHistorique(donnees.releves)
        else if (corriger && donnees?.releve) {
          setHistorique((h) => h.map((r) => (r.id === donnees.releve.id ? donnees.releve : r)))
        }
        if (donnees?.releve_courant_id !== undefined) setReleveCourantId(donnees.releve_courant_id)
        if (donnees?.releve?.id != null) setReleveAfficheId(donnees.releve.id)
        setMessage(corriger ? 'Relevé corrigé.' : 'Relevé enregistré.')
      })
      .catch((err) => {
        setErreurs(erreursDuRefus(err, 'Le relevé a été refusé par le serveur.'))
        setResultat(null)
      })
      .finally(() => setEnCours(false))
  }

  const supprimer = async () => {
    if (!releveAfficheId || !calepinageId) return
    // AERR114 — boîte maison qui NOMME le relevé (plus de window.confirm natif).
    if (!(await confirmDelete({
      title: `Supprimer le relevé${releveLe ? ` du ${releveLe}` : ''} ?`,
      description: 'Ses photos restent au calepinage.',
    }))) return
    setEnCours(true)
    Promise.resolve(calepinageApi.calepinages.supprimerReleve(calepinageId, releveAfficheId))
      .then(() => Promise.resolve(calepinageApi.calepinages.releve?.(calepinageId)))
      .then((res) => {
        const donnees = res?.data
        setHistorique(donnees?.releves ?? [])
        setReleveCourantId(donnees?.releve_courant_id ?? null)
        setReleveAfficheId(donnees?.releve_courant_id ?? null)
        setResultat(null)
        setObstacles((donnees?.releves ?? []).find((r) => r.id === donnees.releve_courant_id)?.obstacles ?? [])
        setMessage('Relevé supprimé.')
      })
      .catch((err) => {
        setErreurs(erreursDuRefus(err, 'La suppression a été refusée par le serveur.'))
      })
      .finally(() => setEnCours(false))
  }

  const champsFautifs = Object.keys(erreurs).filter((cle) => cle !== 'detail')
  const geometrieChaines = resultat?.releve?.geometrie?.chaines ?? null

  // Lot 69 — relevé non lu : jamais une saisie vierge qui ferait croire qu'aucun relevé n'existe.
  if (echecLecture) {
    return <StateBlock error="Le relevé enregistré n’a pas pu être lu." onRetry={relire} className="mt-6" />
  }

  return (
    <div className="rounded-xl border border-border bg-card mt-6 p-6" data-testid="cal-releve-panel">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">Relevé terrain</p>

      {(champsFautifs.length > 0 || erreurs.detail) && (
        <p
          role="alert"
          data-testid="cal-releve-bandeau"
          className="mt-3 rounded border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200"
        >
          {champsFautifs.length > 0
            ? `Relevé incomplet — à corriger : ${champsFautifs.map(libelleChamp).join(', ')}`
            : erreurs.detail}
        </p>
      )}

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ChampTexte
          id="cal-releve-releve_le"
          testId="cal-releve-champ-releve_le"
          label="Relevé le"
          type="date"
          valeur={releveLe}
          onChange={setReleveLe}
        />
        <ErreurChamp champ="releve_le" erreurs={erreurs} />
        <ChampTexte
          id="cal-releve-azimut_boussole_deg"
          testId="cal-releve-champ-azimut_boussole_deg"
          label="Azimut boussole (°)"
          type="number"
          valeur={azimutDeg}
          onChange={setAzimutDeg}
        />
        <ErreurChamp champ="azimut_boussole_deg" erreurs={erreurs} />
        <div>
          <ChampTexte
            id="cal-releve-precision_azimut_deg"
            testId="cal-releve-champ-precision_azimut_deg"
            label="Précision de l’azimut (± °)"
            type="number"
            valeur={precisionDeg}
            onChange={setPrecisionDeg}
          />
          <ErreurChamp champ="precision_azimut_deg" erreurs={erreurs} />
        </div>
      </div>

      <label className="mt-3 block" data-testid="cal-releve-champ-notes">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notes de terrain</span>
        <textarea
          id="cal-releve-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="mt-1 w-full rounded border border-border bg-[var(--cal-surface)] px-2 py-1 text-sm text-foreground"
        />
      </label>
      <ErreurChamp champ="notes" erreurs={erreurs} />
      <ObstaclesReleves obstacles={obstacles} />

      {chaines.map((chaine, index) => (
        <BlocChaine
          // Même raison que pour les cotes : aucun identifiant stable avant envoi.
          key={index}
          index={index}
          chaine={chaine}
          erreur={erreurs[`chaines[${index}]`]}
          onChange={(c) => majChaine(index, c)}
          onRetirer={() => retirerChaine(index)}
        />
      ))}
      <button
        type="button"
        onClick={ajouterChaine}
        data-testid="cal-releve-ajouter-chaine"
        className="mt-3 text-sm text-primary-text underline"
      >
        + Ajouter une chaîne
      </button>

      {echecPhotos && (
        <AvisLectureEnEchec testId="cal-releve-photos-illisibles" perimee={photosSite.length > 0}
          message="Les photos du site n’ont pas pu être lues." onReessayer={() => setEssaiPhotos((n) => n + 1)} />
      )}

      {photosSite.length > 0 && (
        <fieldset className="mt-4 border-t border-border pt-3" data-testid="cal-releve-photos">
          <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Photos du site rattachées à ce relevé</legend>
          {photosSite.map((photo) => (
            <label key={photo.id} className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                data-testid={`cal-releve-photo-${photo.id}`}
                checked={photoIds.includes(photo.id)}
                onChange={() => basculerPhoto(photo.id)}
              />
              {`${photo.legende || photo.genre || 'Photo'} — ${photo.prise_le || 'date inconnue'}`}
            </label>
          ))}
        </fieldset>
      )}

      {saisieFermee && ( /* ACON10 — aucun bouton d'écriture actif, la raison dite */
        <p className="mt-4 text-xs text-muted-foreground" data-testid="cal-releve-lecture-seule">
          {RAISON_LECTURE_SEULE}
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => enregistrer(releveAfficheId ? 'corriger' : 'creer')}
          disabled={enCours || saisieFermee}
          data-testid="cal-releve-envoyer"
          className="block rounded bg-brass-500/20 px-4 py-2 text-sm font-semibold text-primary-text"
        >
          {enCours
            ? 'Envoi au solveur…'
            : (releveAfficheId ? 'Enregistrer (corriger ce relevé)' : 'Envoyer au solveur')}
        </button>
        {releveAfficheId && (
          <>
            <button
              type="button"
              onClick={() => enregistrer('creer')}
              disabled={enCours || saisieFermee}
              data-testid="cal-releve-nouveau"
              className="block rounded border border-border px-4 py-2 text-sm text-muted-foreground"
            >
              Nouveau relevé
            </button>
            <button
              type="button"
              onClick={supprimer}
              disabled={enCours || lectureSeule}
              data-testid="cal-releve-supprimer"
              className="block px-2 py-2 text-sm text-[color:var(--cal-refus)] underline"
            >
              Supprimer ce relevé
            </button>
          </>
        )}
      </div>

      {historique.length > 0 && (
        <div className="mt-4 border-t border-border pt-3" data-testid="cal-releve-historique">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{`Historique (${historique.length})`}</p>
          <ul className="mt-1 text-sm text-muted-foreground">
            {historique.map((r) => (
              <li key={r.id} data-testid={`cal-releve-historique-${r.id}`}>
                {`${r.releve_le || 'date inconnue'}${r.id === releveCourantId ? ' — courant' : ''}`}
              </li>
            ))}
          </ul>
        </div>
      )}

      {message && (
        <p role="status" data-testid="cal-releve-message" className="mt-3 text-sm text-muted-foreground">
          {message}
        </p>
      )}

      {geometrieChaines && (
        <div className="mt-5 border-t border-border pt-4" data-testid="cal-releve-resultat">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Géométrie résolue</p>
          {geometrieChaines.map((resolue, index) => (
            <ChaineResolue key={resolue.nom || index} index={index} resolue={resolue} />
          ))}
        </div>
      )}

      {/* ACAL207 — geste EXPLICITE : recaler un côté d'un pan sur une cote mesurée. */}
      <AppliquerCoteAuPan calepinageId={calepinageId} releve={resultat?.releve ?? null}
        documentVivant={documentVivant}
        lectureSeule={lectureSeule} />
      {/* ACAL206 — geste EXPLICITE : poser l'azimut relevé (avec sa précision) sur un pan. */}
      <AppliquerAzimutAuPan calepinageId={calepinageId} releve={resultat?.releve ?? null}
        documentVivant={documentVivant} lectureSeule={lectureSeule} />

    </div>
  )
}
