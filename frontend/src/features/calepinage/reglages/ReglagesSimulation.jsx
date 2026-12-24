import { useCallback, useEffect, useState } from 'react'
import ChoixSurfaceAlbedo from './ChoixSurfaceAlbedo'
import ChampTableLisible from './ChampTableLisible'
import { lireTable, erreurTable, SOURCES } from './tablesReglages'
import calepinageApi from '../../../api/calepinageApi'
import { useHasPermission } from '../../../hooks/useHasPermission'
import { Badge, Button, Card, Spinner } from '../../../ui'
import { useFormSafety } from '../../../ui/useFormSafety'
import ReglagesSite from './ReglagesSite'
import ReglagesFacteurCO2 from './ReglagesFacteurCO2' // D-ACAL-374
import ReglagesGabaritsObstacle from './ReglagesGabaritsObstacle'
import AvisLectureEnEchec from '../commun/AvisLectureEnEchec'
import DemarrageRapide from './DemarrageRapide'
import { referenceLisible } from './profilDepart'
import ReglagesNorme from './ReglagesNorme'
import ReglagesLestage from './ReglagesLestage'
import ReglagesRetraitsAretes from './ReglagesRetraitsAretes'
import { useOuvrirChamp } from '../atelier/ouvrirChamp'
import { refusServeur } from '../commun/refusServeur'
import LectureSeuleSociete from '../commun/LectureSeuleSociete'
import { PHRASE_RECALCUL_RESERVE, usePeutReglerSociete } from '../commun/useReglagesSociete'

/* ============================================================================
   CALX69 / ACAL133 — LES RÉGLAGES DE SIMULATION ET D'ÉLECTRIQUE, AVEC
   PROVENANCE OBLIGATOIRE, TYPÉS PAR LE REGISTRE SERVI.
   ----------------------------------------------------------------------------
   `GET /api/django/calepinage/parametres/` publie la clé DÉRIVÉE `registre`
   — `{simulation: [{cle, libelle, unite, reference, type, valeurs?, minimum?,
   maximum?}, …], electrique_societe: [...]}`, lue de
   `services/parametres_cles.py` (contrat `parametres_calepinage.json`).
   ACAL133 : ce registre est la SEULE source des lignes. L'ancienne copie
   locale (`REGISTRE_SIMULATION`/`REGISTRE_ELECTRIQUE_SOCIETE`) et son repli
   sont SUPPRIMÉS : sans registre servi, l'écran dit qu'il est indisponible
   plutôt que d'afficher des lignes qui ne sont plus celles du serveur. Le
   type de chaque clé commande son champ (liste fermée pour un enum, oui/non
   pour un booléen, saisie libre sinon — jamais de bornes HTML qui feraient
   « sauter » ce que l'on tape : le serveur normalise « 2,5 » et refuse en
   nommant la clé).

   LA DISCIPLINE DE SAISIE, IDENTIQUE À CELLE DU SERVEUR
   (`services/parametres.py::_normaliser_section_a_registre`) :
     * une clé JAMAIS entamée (valeur, source ET référence toutes vides) est
       OMISE de l'envoi — rien n'est inventé ;
     * une clé STOCKÉE puis vidée part à `null` (le PUT fusionne par clé) ;
     * une clé ENTAMÉE sans valeur, ou sans provenance choisie, est REFUSÉE
       avant tout envoi réseau — l'erreur se pose SOUS la clé fautive et le
       bandeau la NOMME ;
     * le refus 400 du serveur (nommé DANS sa section) atterrit au même endroit ;
     * UN SEUL PUT `{simulation, electrique_societe}` : jamais d'écriture
       partielle entre les deux sections ;
     * une ligne NON TOUCHÉE est renvoyée avec sa valeur d'origine telle que
       servie (aller-retour sans geste = sections identiques côté serveur).
   Les valeurs CITÉES des logiciels concurrents (la référence doctrinale du
   registre) restent un simple REPÈRE sous chaque ligne — jamais copiées dans
   « valeur ».
   ========================================================================== */

const TITRES = { simulation: 'Simulation', electrique_societe: 'Électrique — société' }

const LIGNE_VIDE = { valeurTexte: '', source: '', reference: '' }

/** ACAL1736 — une valeur tapée sur une ligne SANS source la préremplit « Saisie » (modifiable : choisir une source la
 *  garde) ; vider la valeur retire cette source préremplie, jamais une source choisie. Une ligne jamais entamée reste
 *  vide et omise de l'envoi. */
function avecSourceParDefaut(ligne, champ, valeur) {
  // `sourceAuto` n'existe que le temps d'une source préremplie : une ligne revenue à l'état servi est IDENTIQUE à
  // celle d'origine (le garde « saisie non enregistrée » compare les lignes).
  const { sourceAuto, ...suivante } = { ...ligne, [champ]: valeur }
  if (champ !== 'valeurTexte') return champ === 'source' || !sourceAuto ? suivante : { ...suivante, sourceAuto }
  const tapee = String(valeur ?? '').trim() !== ''
  if (tapee && !ligne.source) return { ...suivante, source: 'saisie', sourceAuto: true }
  if (!tapee && sourceAuto) return { ...suivante, source: '' }
  return sourceAuto ? { ...suivante, sourceAuto } : suivante
}

/** Le libellé français d'une clé, cherché dans le registre SERVI. */
function libelleDe(cle, registres) {
  for (const registre of Object.values(registres)) {
    const trouve = registre.find((r) => r.cle === cle)
    if (trouve) return trouve.libelle
  }
  return cle
}

/** `registre.<section>` servi par le GET — une LISTE d'objets — normalisée.
 *  Rend `null` si la clé est absente ou mal formée : l'écran dit alors que le
 *  registre est indisponible, jamais un registre à moitié reconstruit. */
function registreDepuisServeur(liste) {
  if (!Array.isArray(liste) || liste.length === 0) return null
  const lignes = []
  for (const ligne of liste) {
    if (!ligne || typeof ligne !== 'object' || typeof ligne.cle !== 'string') return null
    lignes.push({
      cle: ligne.cle,
      libelle: typeof ligne.libelle === 'string' ? ligne.libelle : ligne.cle,
      unite: typeof ligne.unite === 'string' ? ligne.unite : '',
      reference: typeof ligne.reference === 'string' ? ligne.reference : '',
      type: typeof ligne.type === 'string' ? ligne.type : '',
      valeurs: Array.isArray(ligne.valeurs) ? ligne.valeurs.map(String) : null,
      // ACAL964 — {valeur technique: mot français}, `enum` seulement.
      libelles: ligne.libelles && typeof ligne.libelles === 'object' ? ligne.libelles : null,
      // ACAL770 — {valeur: motif} : acceptées à l'écriture, jamais honorées.
      nonServies: ligne.valeurs_non_servies && typeof ligne.valeurs_non_servies === 'object'
        ? ligne.valeurs_non_servies : null,
      minimum: typeof ligne.minimum === 'number' ? ligne.minimum : null,
      maximum: typeof ligne.maximum === 'number' ? ligne.maximum : null,
    })
  }
  return lignes
}

/** Le texte affiché dans le champ « valeur », depuis ce que le serveur sert. */
function texteDeValeur(valeur) {
  if (valeur === undefined || valeur === null) return ''
  if (typeof valeur === 'string') return valeur
  return JSON.stringify(valeur)
}

/** La valeur ENVOYÉE, depuis le texte tapé — nombre, table (JSON) ou texte
 *  brut selon ce que l'utilisateur a tapé ; « 2,5 » part tel quel (texte) et
 *  c'est le serveur qui normalise. */
function valeurDepuisTexte(texte) {
  try {
    return JSON.parse(texte)
  } catch {
    return texte
  }
}

/** Les brouillons `{clé: {valeurTexte, source, reference}}` d'une section,
 *  une entrée par clé du REGISTRE — une clé non saisie reste VIDE, jamais
 *  complétée d'une valeur par défaut. */
function lignesDepuis(registre, section) {
  const servi = section && typeof section === 'object' ? section : {}
  const lignes = {}
  for (const { cle } of registre) {
    const existant = servi[cle]
    if (existant && typeof existant === 'object') {
      const texte = texteDeValeur(existant.valeur)
      lignes[cle] = {
        valeurTexte: texte,
        source: typeof existant.source === 'string' ? existant.source : '',
        reference: typeof existant.reference === 'string' ? existant.reference : '',
        stockee: true,
        valeurOrigine: existant.valeur,
        texteOrigine: texte,
      }
    } else {
      lignes[cle] = { ...LIGNE_VIDE }
    }
  }
  return lignes
}

/** La section ENVOYABLE au serveur + les erreurs de saisie, AVANT tout envoi
 *  réseau. Une clé jamais entamée est OMISE ; une clé entamée sans valeur ou
 *  sans source est REFUSÉE, jamais envoyée à moitié remplie. */
function validerSection(registre, lignes) {
  const section = {}
  const erreurs = {}
  for (const { cle, libelle } of registre) {
    const ligne = lignes[cle] || LIGNE_VIDE
    const valeurTexte = (ligne.valeurTexte || '').trim()
    const source = (ligne.source || '').trim()
    // La frappe vit dans `referenceSaisie` ; absente ou égale au texte lisible
    // montré, l'origine part telle quelle (le serveur la compare exactement).
    const saisie = ligne.referenceSaisie
    const reference = (saisie === undefined || saisie === referenceLisible(ligne.reference))
      ? (ligne.reference || '').trim()
      : String(saisie).trim()
    // ACAL132 — le PUT FUSIONNE clé par clé : une clé STOCKÉE puis vidée à
    // l'écran est envoyée à `null` pour être RETIRÉE (l'omettre la garderait
    // stockée) ; une clé jamais saisie reste omise.
    if (!valeurTexte && !source && !reference) {
      if (ligne.stockee) section[cle] = null
      continue
    }
    if (!valeurTexte) {
      erreurs[cle] = `« ${libelle} » doit porter une valeur : une ligne `
        + 'entamée sans valeur ne règle rien. Videz aussi sa source pour '
        + 'revenir au comportement d’aujourd’hui.'
      continue
    }
    if (!source) {
      erreurs[cle] = `« ${libelle} » : choisissez la Source de la valeur (`
        + `${SOURCES.map(([, nom]) => nom).join(', ')}) : aucune valeur n’est admise sans elle.`
      continue
    }
    const aMoitie = erreurTable(cle, valeurDepuisTexte(valeurTexte))
    if (aMoitie) {
      erreurs[cle] = `« ${libelle} » : ${aMoitie}`
      continue
    }
    // Ligne NON TOUCHÉE : la valeur d'origine telle que servie (un texte
    // « 60 » ne devient pas le nombre 60 par un aller-retour sans geste).
    const intacte = ligne.stockee && valeurTexte === (ligne.texteOrigine || '').trim()
    section[cle] = {
      valeur: intacte ? ligne.valeurOrigine : valeurDepuisTexte(valeurTexte),
      source,
      reference,
    }
  }
  return { section, erreurs }
}

const CLASSE_CHAMP = 'mt-0.5 block w-full border border-border bg-transparent px-2 py-1 text-sm text-foreground'

/** L'aide de TYPE d'une clé, depuis le registre servi (type, bornes). */
function aideDeType(r, texte) {
  const bornes = r.minimum !== null && r.maximum !== null
    ? ` entre ${r.minimum} et ${r.maximum}`
    : (r.minimum !== null ? ` au moins ${r.minimum}` : (r.maximum !== null ? ` au plus ${r.maximum}` : ''))
  switch (r.type) {
    case 'pourcentage': return `Pourcentage${bornes}`
    case 'nombre': return `Nombre${bornes}`
    case 'entier': return `Nombre entier${bornes}`
    case 'enum': return 'Une valeur de la liste'
    case 'booleen': return 'Oui ou non'
    case 'table_mensuelle': return `Douze valeurs mensuelles (liste), ou une seule pour les douze${bornes}`
    case 'intervalle_annees': return 'Intervalle d’années [début, fin]'
    case 'table': return lireTable(r.cle, texte) !== null ? 'Une ligne par entrée, un champ par grandeur' : 'Table structurée (JSON)'
    default: return ''
  }
}

function ChampValeur({ r, ligne, disabled, erreur, onChange }) {
  const commun = {
    id: `calx69-${r.cle}`,
    value: ligne.valeurTexte,
    disabled,
    'aria-invalid': erreur ? 'true' : undefined,
    'aria-describedby': erreur ? `calx69-erreur-${r.cle}` : undefined,
    onChange: (e) => onChange('valeurTexte', e.target.value),
    className: CLASSE_CHAMP,
  }
  if (r.type === 'enum' && r.valeurs) {
    const options = r.valeurs.includes(ligne.valeurTexte) || !ligne.valeurTexte
      ? r.valeurs : [ligne.valeurTexte, ...r.valeurs]
    return (
      <select {...commun}>
        <option value="">— aucune —</option>
        {options.map((v) => {
          const mot = r.libelles?.[v] || v
          return r.nonServies?.[v]
            ? <option key={v} value={v} disabled>{`${mot} — indisponible`}</option>
            : <option key={v} value={v}>{mot}</option>
        })}
      </select>
    )
  }
  if (r.type === 'booleen') {
    return (
      <select {...commun}>
        <option value="">— aucune —</option>
        <option value="true">Oui</option>
        <option value="false">Non</option>
      </select>
    )
  }
  return <input type="text" inputMode="text" {...commun} />
}

function LigneReglage({ r, ligne, erreur, disabled, onChange }) {
  const majer = (champ, valeur) => onChange(r.cle, champ, valeur)
  const aide = aideDeType(r, ligne.valeurTexte)
  const tableLisible = r.type === 'table' && lireTable(r.cle, ligne.valeurTexte) !== null
  return (
    <fieldset className="mt-4 border-t border-border/60 pt-4" data-testid={`calx69-ligne-${r.cle}`}>
      <legend className="text-sm font-semibold text-foreground">
        {r.libelle}{r.unite ? ` (${r.unite})` : ''}
      </legend>
      {r.reference && (
        <p className="text-xs text-muted-foreground" data-testid={`calx69-aide-${r.cle}`}>
          {referenceLisible(r.reference)}
        </p>
      )}
      {aide && (
        <p className="text-xs text-muted-foreground" data-testid={`acal133-type-${r.cle}`}>
          {aide}
        </p>
      )}
      {r.cle === 'albedo_mensuel' && <ChoixSurfaceAlbedo cle={r.cle} disabled={disabled} onChoisir={majer} />}
      <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {tableLisible ? (
          <div className="block sm:col-span-3" data-testid={`calx69-valeur-${r.cle}`}>
            <span className="text-xs text-muted-foreground">Valeur</span>
            <ChampTableLisible cle={r.cle} texte={ligne.valeurTexte} disabled={disabled}
              onTexte={(t) => majer('valeurTexte', t)} />
          </div>
        ) : (
          <label className="block" data-testid={`calx69-valeur-${r.cle}`}>
            <span className="text-xs text-muted-foreground">Valeur</span>
            <ChampValeur r={r} ligne={ligne} disabled={disabled} erreur={erreur} onChange={majer} />
          </label>
        )}
        <label className="block" data-testid={`calx69-source-${r.cle}`}>
          <span className="text-xs text-muted-foreground">Source</span>
          <select
            value={ligne.source}
            disabled={disabled}
            onChange={(e) => majer('source', e.target.value)}
            className={CLASSE_CHAMP}
          >
            <option value="">— aucune —</option>
            {SOURCES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
        </label>
        <label className="block" data-testid={`calx69-reference-${r.cle}`}>
          <span className="text-xs text-muted-foreground">Référence (facultatif)</span>
          <input
            type="text"
            value={ligne.referenceSaisie !== undefined ? ligne.referenceSaisie : referenceLisible(ligne.reference)}
            disabled={disabled}
            onChange={(e) => majer('referenceSaisie', e.target.value)}
            className={CLASSE_CHAMP}
          />
        </label>
      </div>
      {/* Le motif ne s'affiche que si cette valeur est RÉELLEMENT choisie. */}
      {Object.entries(r.nonServies || {}).filter(([valeur]) => ligne.valeurTexte === valeur).map(([valeur, motif]) => (
        <p
          key={valeur}
          role="status"
          data-testid={`acal770-motif-${r.cle}-${valeur}`}
          className="mt-2 text-sm text-muted-foreground"
        >
          {`Valeur enregistrée — attention. ${motif}`}
        </p>
      ))}
      {erreur && (
        <p
          id={`calx69-erreur-${r.cle}`}
          data-testid={`calx69-erreur-${r.cle}`}
          role="alert"
          className="mt-2 text-xs text-destructive"
        >
          {erreur}
        </p>
      )}
    </fieldset>
  )
}

/** « N calepinages mis en file » — la somme des `soumis` servis, jamais un chiffre inventé ici.
 *  Lot 40 : la réponse 202 ne connaît pas l'issue des calculs (aucun suivi groupé servi) ; la
 *  phrase dit ce qui se passe — chaque pose re-simulée avec son matériel, son résultat mis à jour
 *  quand SON calcul finit — et ne promet rien pour un calcul qui échoue. */
function phraseRecalcul(rendu) {
  const n = Number.isFinite(rendu?.soumis) ? rendu.soumis : 0
  const base = (n === 1 ? '1 calepinage mis en file' : `${n} calepinages mis en file`)
    + ' : chaque pose est re-simulée avec son propre matériel, et le résultat de chaque calepinage'
    + ' se met à jour quand son calcul finit (entrées inchangées : même simulation, même date).'
    + ' Un calcul en échec laisse le résultat d’avant : relancez-le depuis le calepinage'
  // Lot 40 (rejeu 8) : un calepinage dont le calcul attend déjà n'est jamais remis en file — dit ici.
  const deja = Number.isFinite(rendu?.deja_en_file) ? rendu.deja_en_file : 0
  const dejaTexte = deja > 0
    ? ` — ${deja === 1 ? '1 l’était déjà' : `${deja} l’étaient déjà`} (calcul en attente ou en cours, non remis en file)`
    : ''
  const reste = Number.isFinite(rendu?.reste) ? rendu.reste : 0
  return reste > 0
    ? `${base}${dejaTexte} — ${reste} n’ont pas pu être mis en file : relancez « Tout recalculer » pour la suite.`
    : `${base}${dejaTexte}.`
}

/** Lot 40 — le serveur met au plus 200 calepinages en file par appel : la suite est demandée ICI,
 *  au curseur `suivant` (jamais un second clic, qui reprenait au début). Rend la somme. */
async function recalculerParPages(appeler, total = { soumis: 0, reste: 0 }) {
  let apres = null
  for (let page = 0; page < 100; page += 1) { // chaque page dépend du curseur de la précédente
    const rendu = (await appeler(apres === null ? undefined : { apres }))?.data || {}
    total.soumis += Number.isFinite(rendu.soumis) ? rendu.soumis : 0
    total.deja_en_file = (total.deja_en_file || 0) + (Number.isFinite(rendu.deja_en_file) ? rendu.deja_en_file : 0)
    total.reste = Number.isFinite(rendu.reste) ? rendu.reste : 0
    if (!(total.reste > 0) || !Number.isFinite(rendu.suivant) || rendu.suivant === apres) break
    apres = rendu.suivant
  }
  return total
}

/* ============================================================================
   ACAL289 (D-ACAL-8) — DEUX CARTES EN FIN DE PAGE : « Historique »
   (`presets.versions_conservees`) et « Rapport d'étude »
   (`documents.rapport_etude.sections`, catalogue DÉRIVÉ `catalogue_rapport`
   servi en lecture seule). Chaque carte envoie un PUT qui ne porte QUE sa
   section (le serveur FUSIONNE par clé) ; rien n'est envoyé tant que rien n'a
   changé ; un 400 est affiché mot pour mot, champ nommé (décodeur commun).
   ========================================================================== */

/** Le refus d'un PUT de carte : le motif serveur, sinon le repli. */
function motifDuRefus(e) {
  const { message } = refusServeur(e)
  return message || 'Le serveur n’a rendu aucun motif : rien n’a été enregistré.'
}

/** Une borne lisible : entier > 0, ou `null` (vide = tout conserver). */
function borneDepuisTexte(texte) {
  const brut = String(texte ?? '').trim()
  if (!brut) return { valeur: null }
  const n = Number(brut)
  if (!Number.isInteger(n) || n < 1) {
    return { erreur: 'Saisissez un nombre entier de versions (au moins 1), ou laissez vide pour tout conserver.' }
  }
  return { valeur: n }
}

function CarteHistorique({ servi, peutGerer }) {
  const initial = servi == null ? '' : String(servi)
  const [base, setBase] = useState(initial)
  const [texte, setTexte] = useState(initial)
  const [erreur, setErreur] = useState(null)
  const [message, setMessage] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  const modifie = texte.trim() !== base.trim()

  const enregistrer = async () => {
    const borne = borneDepuisTexte(texte)
    setMessage(null)
    if (borne.erreur) { setErreur(borne.erreur); return }
    setErreur(null)
    setEnvoi(true)
    try {
      const res = await calepinageApi.parametres.update({ presets: { versions_conservees: borne.valeur } })
      const relu = res?.data?.presets?.versions_conservees
      const suivant = relu == null ? '' : String(relu)
      setBase(suivant)
      setTexte(suivant)
      setMessage(relu == null ? 'Toutes les versions sont conservées.' : `${relu} versions conservées au plus.`)
    } catch (e) {
      setErreur(motifDuRefus(e))
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Card className="mt-5 p-4" data-testid="acal289-historique">
      <h2 className="text-base font-semibold text-foreground">Historique</h2>
      <label className="mt-2 block" htmlFor="acal289-versions-conservees">
        <span className="text-xs text-muted-foreground">Versions conservées</span>
        <input
          id="acal289-versions-conservees"
          type="text"
          inputMode="numeric"
          value={texte}
          disabled={!peutGerer || envoi}
          onChange={(e) => setTexte(e.target.value)}
          className={CLASSE_CHAMP}
        />
      </label>
      <p className="mt-1 text-xs text-muted-foreground">
        Une borne retire les versions les plus anciennes à chaque enregistrement ;
        vide = toutes les versions sont conservées.
      </p>
      {erreur && (
        <p role="alert" className="mt-2 text-xs text-destructive" data-testid="acal289-erreur-historique">{erreur}</p>
      )}
      {message && <p role="status" className="mt-2 text-xs text-muted-foreground">{message}</p>}
      {peutGerer && (
        <Button type="button" size="sm" variant="outline" className="mt-3"
          disabled={!modifie || envoi} data-testid="acal289-enregistrer-historique" onClick={enregistrer}>
          Enregistrer l’historique
        </Button>
      )}
    </Card>
  )
}

/** Les sections cochées : celles stockées (sinon toutes), obligatoires toujours. */
function sectionsInitiales(catalogue, rapport) {
  const stockees = Array.isArray(rapport?.sections) ? rapport.sections : catalogue.map((s) => s.code)
  return catalogue.filter((s) => s.obligatoire || stockees.includes(s.code)).map((s) => s.code)
}

function CarteRapport({ documents, peutGerer }) {
  const catalogue = Array.isArray(documents?.catalogue_rapport) ? documents.catalogue_rapport : []
  const rapport = documents?.rapport_etude ?? null
  const [base, setBase] = useState(() => sectionsInitiales(catalogue, rapport))
  const [cochees, setCochees] = useState(base)
  const [erreur, setErreur] = useState(null)
  const [message, setMessage] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  if (catalogue.length === 0) return null
  const modifie = cochees.length !== base.length || cochees.some((c) => !base.includes(c))

  const basculer = (section) => {
    if (section.obligatoire) return
    setCochees((courant) => (courant.includes(section.code)
      ? courant.filter((c) => c !== section.code) : [...courant, section.code]))
  }

  const enregistrer = async () => {
    setErreur(null)
    setMessage(null)
    setEnvoi(true)
    // Ordre du catalogue ; `langue` renvoyée telle que servie ; jamais le catalogue.
    const sections = catalogue.map((s) => s.code).filter((c) => cochees.includes(c))
    try {
      const res = await calepinageApi.parametres.update({
        documents: { rapport_etude: { sections, langue: rapport?.langue ?? null } },
      })
      const relu = res?.data?.documents?.rapport_etude
      const suivant = Array.isArray(relu?.sections) ? sectionsInitiales(catalogue, relu) : sections
      setBase(suivant)
      setCochees(suivant)
      setMessage('Sections du rapport d’étude enregistrées.')
    } catch (e) {
      setErreur(motifDuRefus(e))
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Card className="mt-5 p-4" data-testid="acal289-rapport">
      <h2 className="text-base font-semibold text-foreground">Rapport d’étude</h2>
      <ul className="mt-2 space-y-1">
        {catalogue.map((s) => (
          <li key={s.code}>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={cochees.includes(s.code)}
                disabled={!peutGerer || envoi || s.obligatoire}
                onChange={() => basculer(s)}
                data-testid={`acal289-section-${s.code}`}
              />
              {s.titre}
              {s.obligatoire && <span className="text-xs text-muted-foreground">(obligatoire)</span>}
            </label>
          </li>
        ))}
      </ul>
      {erreur && (
        <p role="alert" className="mt-2 text-xs text-destructive" data-testid="acal289-erreur-rapport">{erreur}</p>
      )}
      {message && <p role="status" className="mt-2 text-xs text-muted-foreground">{message}</p>}
      {peutGerer && (
        <Button type="button" size="sm" variant="outline" className="mt-3"
          disabled={!modifie || envoi} data-testid="acal289-enregistrer-rapport" onClick={enregistrer}>
          Enregistrer le rapport d’étude
        </Button>
      )}
    </Card>
  )
}

export default function ReglagesSimulation() {
  const peutGerer = usePeutReglerSociete()
  const peutApprouver = useHasPermission('calepinage_approuver')
  // ACAL405 — les sections TELLES QUE SERVIES (état « à appliquer » / « déjà
  // saisie ») et le compteur qui relit les réglages après un geste.
  const [servis, setServis] = useState(null)
  const [relecture, setRelecture] = useState(0)

  const [lignesParSection, setLignesParSection] = useState({
    simulation: {}, electrique_societe: {},
  })
  // T4-X3-018 — les lignes TELLES QUE SERVIES (ou telles qu'enregistrées) : tout écart est une saisie non enregistrée,
  // gardée à la sortie de l'onglet comme à celle de la page (la garde de la maison, `useFormSafety`).
  const [lignesServies, setLignesServies] = useState(() => JSON.stringify(lignesParSection))
  const poserLignes = useCallback((lignes) => { setLignesParSection(lignes); setLignesServies(JSON.stringify(lignes)) }, [])
  useFormSafety({ lignes: lignesServies }, { lignes: JSON.stringify(lignesParSection) }, null, { routeLevel: true })
  // Le registre ACTIF : UNIQUEMENT celui servi par le GET (ACAL133).
  const [registres, setRegistres] = useState(null)
  // ACAL130 — la section « imagerie » servie, pour « Site & imagerie ».
  const [imagerie, setImagerie] = useState(null)
  const [zonesTypes, setZonesTypes] = useState(null) // ACAL494
  // ACAL289 — `presets` et `documents` servis, pour les deux cartes de fin.
  const [presetsServis, setPresetsServis] = useState(null)
  const [documentsServis, setDocumentsServis] = useState(null)
  // ACAL397 — `norme_electrique` servie ; `#<champ>` (lien de « ce qui manque ») focalisé après chargement.
  const [normeServie, setNormeServie] = useState(null)
  const [lestage, setLestage] = useState({ registre: null, servi: null }) // ACAL572
  const [degagements, setDegagements] = useState(null) // ACAL561 — la section servie, renvoyée entière
  const [chargement, setChargement] = useState(true)
  const [erreurChargement, setErreurChargement] = useState(null)
  const [erreurs, setErreurs] = useState({})
  const [message, setMessage] = useState(null)
  const [enregistrement, setEnregistrement] = useState(false)
  const [recalcul, setRecalcul] = useState(false)

  useEffect(() => {
    let annule = false
    Promise.resolve(calepinageApi.parametres.get())
      .then((res) => {
        if (annule) return
        const data = res?.data ?? {}
        const servi = data.registre && typeof data.registre === 'object' ? data.registre : {}
        const simulation = registreDepuisServeur(servi.simulation)
        const electrique = registreDepuisServeur(servi.electrique_societe)
        if (!simulation || !electrique) {
          setErreurChargement(
            'Registre des réglages indisponible : le serveur n’a pas servi la liste '
            + 'des réglages, la page ne peut pas afficher de lignes.',
          )
          return
        }
        setErreurChargement(null)
        setRegistres({ simulation, electrique_societe: electrique })
        setImagerie(data.imagerie && typeof data.imagerie === 'object' ? data.imagerie : null)
        setZonesTypes(data.zones_types && typeof data.zones_types === 'object' ? data.zones_types : {})
        setPresetsServis(data.presets && typeof data.presets === 'object' ? data.presets : {})
        setDocumentsServis(data.documents && typeof data.documents === 'object' ? data.documents : {})
        setNormeServie(data.norme_electrique && typeof data.norme_electrique === 'object' ? data.norme_electrique : {})
        setLestage({ registre: servi.lestage ?? null, servi: data.lestage ?? {} })
        setDegagements(data.degagements && typeof data.degagements === 'object' ? data.degagements : {})
        setServis({ simulation: data.simulation, electrique_societe: data.electrique_societe })
        poserLignes({
          simulation: lignesDepuis(simulation, data.simulation),
          electrique_societe: lignesDepuis(electrique, data.electrique_societe),
        })
      })
      .catch(() => {
        if (!annule) {
          setErreurChargement('Réglages indisponibles : la page n’a pas pu être chargée.')
        }
      })
      .finally(() => { if (!annule) setChargement(false) })
    return () => { annule = true }
  }, [relecture, poserLignes])

  // ACAL1737 — Démarrage rapide (au-dessus des ancres) charge son profil de façon asynchrone et grandit : on défile après.
  const [demarrageLu, setDemarrageLu] = useState(false)
  const demarrageFini = useCallback(() => setDemarrageLu(true), [])
  useOuvrirChamp(chargement || !demarrageLu ? '' : decodeURIComponent((window.location.hash || '').slice(1)), chargement)

  const changer = (section) => (cle, champ, valeur) => setLignesParSection((courant) => ({
    ...courant,
    [section]: {
      ...courant[section],
      [cle]: avecSourceParDefaut(courant[section][cle] || LIGNE_VIDE, champ, valeur),
    },
  }))

  const enregistrer = async () => {
    const simulation = validerSection(registres.simulation, lignesParSection.simulation)
    const electrique = validerSection(
      registres.electrique_societe, lignesParSection.electrique_societe,
    )
    const toutesErreurs = { ...simulation.erreurs, ...electrique.erreurs }
    setMessage(null)
    if (Object.keys(toutesErreurs).length > 0) {
      setErreurs(toutesErreurs)
      return
    }
    setErreurs({})
    setEnregistrement(true)
    try {
      // UN SEUL PUT pour les deux sections (ACAL133) : le serveur l'écrit
      // dans une seule transaction, jamais une moitié.
      const res = await calepinageApi.parametres.update({
        simulation: simulation.section,
        electrique_societe: electrique.section,
      })
      const data = res?.data ?? {}
      poserLignes({
        simulation: lignesDepuis(registres.simulation, data.simulation),
        electrique_societe: lignesDepuis(registres.electrique_societe, data.electrique_societe),
      })
      setMessage('Réglages enregistrés.')
    } catch (e) {
      const corps = e?.response?.data
      const mappees = {}
      if (corps && typeof corps === 'object') {
        for (const [champ, valeur] of Object.entries(corps)) {
          // `error` = l'enveloppe technique (code, request_id…) : jamais une ligne « à corriger ».
          if (champ === 'error') continue
          // ACAL132 — une clé d'une section à registre est nommée DANS sa
          // section : `{simulation: {sigma_modele_pct: motif}}`.
          if (valeur && typeof valeur === 'object' && !Array.isArray(valeur)) {
            for (const [cle, motif] of Object.entries(valeur)) {
              mappees[cle] = Array.isArray(motif) ? motif.join(' ') : String(motif)
            }
            continue
          }
          mappees[champ === 'detail' ? '_general' : champ] = Array.isArray(valeur) ? valeur.join(' ') : String(valeur)
        }
      }
      setErreurs(Object.keys(mappees).length
        ? mappees : { _general: 'Le serveur n’a rendu aucun motif : rien n’a été enregistré.' })
    } finally {
      setEnregistrement(false)
    }
  }

  const toutRecalculer = async () => {
    setMessage(null)
    setRecalcul(true)
    const total = { soumis: 0, reste: 0 }
    try {
      setMessage(phraseRecalcul(await recalculerParPages(calepinageApi.parametres.recalculerSimulations, total)))
    } catch (e) {
      const detail = e?.response?.data?.detail
      // Une page en échec après d'autres : celles déjà mises en file le sont, la phrase le dit.
      if (total.soumis > 0) setMessage(phraseRecalcul(total))
      setErreurs({
        _general: typeof detail === 'string' && detail
          ? detail : (total.soumis > 0 ? 'La suite du recalcul n’a pas pu être lancée.'
            : 'Le recalcul n’a pas pu être lancé : aucune simulation relancée.'),
      })
    } finally {
      setRecalcul(false)
    }
  }

  if (chargement) {
    return <div className="page" data-testid="calx69-ecran"><Spinner /></div>
  }
  const relire = () => setRelecture((n) => n + 1)
  // Lot 69 — la page déjà lue ne disparaît jamais : sans registre seulement, l'erreur la remplace.
  if (erreurChargement && !registres) {
    return (
      <div className="page" data-testid="calx69-ecran">
        <AvisLectureEnEchec testId="calx69-erreur-chargement" message={erreurChargement} onReessayer={relire} />
      </div>
    )
  }

  const champsFautifs = Object.keys(erreurs).filter((cle) => cle !== '_general')

  return (
    <div className="page" data-testid="calx69-ecran">
      {erreurChargement && <AvisLectureEnEchec message={erreurChargement} perimee onReessayer={relire} />}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-lg font-semibold text-foreground">
          Réglages de simulation et d’électrique
        </h1>
        {!peutGerer && (
          <Badge variant="outline" data-testid="calx69-lecture-seule">Lecture seule</Badge>
        )}
      </div>
      {!peutGerer && <div className="mt-1"><LectureSeuleSociete /></div>}
      <p className="mt-1 text-sm text-muted-foreground">
        Chaque valeur saisie porte sa provenance : sans elle, elle n’est pas
        enregistrée. Une clé non saisie reste omise — chaque étape de
        simulation ou contrôle électrique qui en dépend l’affiche comme telle,
        jamais un forfait. Les repères sous chaque ligne sont ceux publiés par
        les logiciels du marché, cités à titre d’aide : ils ne sont jamais
        recopiés dans la valeur.
      </p>
      <p className="mt-1 text-sm text-muted-foreground" data-testid="acal133-priorite">
        Un poste saisi sur un calepinage prime sur ce réglage société.
      </p>
      {/* ACAL242 — le dépôt des gabarits de dossiers réglementaires. */}
      <p className="mt-1 text-sm">
        <a href="/calepinage/reglages/gabarits" className="underline" data-testid="acal242-lien-gabarits">
          Gabarits des dossiers réglementaires
        </a>
      </p>
      {/* ACAL1311 — la page autonome du démarrage rapide (tableau « Remplir · Réglage · Valeur proposée · Source · État »). */}
      <p className="mt-1 text-sm">
        <a href="/calepinage/reglages/demarrage-rapide" className="underline" data-testid="acal1311-lien-demarrage-rapide">
          Démarrage rapide
        </a>
      </p>

      <DemarrageRapide
        reglages={servis}
        peutApprouver={peutApprouver}
        onChange={() => setRelecture((n) => n + 1)}
        onLecture={demarrageFini}
      />

      <ReglagesSite imagerie={imagerie} />
      <ReglagesFacteurCO2 />
      <ReglagesGabaritsObstacle zonesTypes={zonesTypes} />
      <ReglagesNorme normeElectrique={normeServie} />

      {Object.keys(registres).map((section) => (
        <Card key={section} id={`calx69-section-${section}`} className="mt-5 p-4" data-testid={`calx69-section-${section}`}>
          <h2 className="text-base font-semibold text-foreground">{TITRES[section] || section}</h2>
          {registres[section].map((r) => (
            <LigneReglage
              key={r.cle}
              r={r}
              ligne={lignesParSection[section][r.cle] || LIGNE_VIDE}
              erreur={erreurs[r.cle]}
              disabled={!peutGerer || enregistrement}
              onChange={changer(section)}
            />
          ))}
        </Card>
      ))}

      {/* D-ACAL-61 (= b) — « Enregistrer » ET « Tout recalculer » sont des gestes de la SOCIÉTÉ : tous deux
          exigent `calepinage_approuver` (serveur : `exiger_droit_reglages_societe`, 403 nommé). Sans lui, aucun
          bouton n'est proposé et la phrase dit pourquoi (D-ACAL-228). */}
      {peutGerer ? (
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <button
            type="button"
            disabled={enregistrement}
            data-testid="calx69-enregistrer"
            className="text-sm font-semibold underline"
            onClick={enregistrer}
          >
            {enregistrement ? 'Enregistrement…' : 'Enregistrer les réglages'}
          </button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={recalcul || enregistrement}
            data-testid="acal133-tout-recalculer"
            onClick={toutRecalculer}
          >
            {recalcul ? 'Recalcul en cours…' : 'Tout recalculer'}
          </Button>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground" role="note" data-testid="dacal61-recalcul-reserve">
          {PHRASE_RECALCUL_RESERVE}
        </p>
      )}

      {/* ACAL947 — TOUTES les erreurs d'un coup, sous le bouton : chaque ligne
          nomme le réglage, dit ce que le serveur attend et mène au champ. */}
      {champsFautifs.length > 0 && (
        <div
          role="alert"
          data-testid="acal947-erreurs-bouton"
          className="mt-3 rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <p className="font-semibold">Réglages incomplets — à corriger :</p>
          <ul className="mt-1 list-disc pl-5">
            {champsFautifs.map((cle) => (
              <li key={cle} data-testid={`acal947-erreur-${cle}`}>
                <a href={`#calx69-${cle}`} className="underline">{libelleDe(cle, registres)}</a>
                {' — '}{erreurs[cle]}
              </li>
            ))}
          </ul>
        </div>
      )}

      {erreurs._general && (
        <p role="alert" className="mt-2 text-xs text-destructive" data-testid="calx69-erreur-generale">
          {erreurs._general}
        </p>
      )}
      {message && (
        <p role="status" className="mt-3 text-sm text-muted-foreground" data-testid="calx69-message">
          {message}
        </p>
      )}

      <ReglagesLestage registre={lestage.registre} servi={lestage.servi} peutGerer={peutGerer} />
      {degagements && <ReglagesRetraitsAretes servi={degagements} peutGerer={peutGerer} />}
      <CarteHistorique servi={presetsServis?.versions_conservees ?? null} peutGerer={peutGerer} />
      <CarteRapport documents={documentsServis} peutGerer={peutGerer} />
    </div>
  )
}
