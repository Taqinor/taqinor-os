// F9–F19 + F23 — panneaux de capture/réconciliation terrain montés dans le
// volet détail d'une intervention (et dans « Ma journée », F22) :
//   * F9  — saisie de n° de série par composant (photo de plaque + OCR no-op) ;
//   * F11/F12 — réconciliation du matériel consommé (prévu vs utilisé) + revue
//     des dépassements ;
//   * F13/F14 — mémos vocaux (enregistrement navigateur) + transcription ;
//   * F16 — réserves (punch-list) ;
//   * F17 — retour d'outillage ;
//   * F18 — consignes de sécurité (sign-off) ;
//   * F19 — compte-rendu PDF (client-facing) ;
//   * F23 — code/QR de l'intervention.
// Tout le texte est en français ; thumb-reachable. Aucun service externe.
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Tag, Mic, Square, Trash2, ListChecks, ShieldCheck, FileText, QrCode,
  Wrench, AlertTriangle, ScanLine, Camera, X, ScanBarcode, Smartphone,
} from 'lucide-react'
import BarcodeScanner from '../pwa/BarcodeScanner'
import { barcodeScanSupported } from '../pwa/useBarcodeScanner'
import installationsApi from '../../api/installationsApi'
import {
  Button, Badge, Spinner, Checkbox, Input, Textarea, toast, ErrorBoundary,
} from '../../ui'
import { dateHeureMaroc, formatNumber, toNumber } from '../../lib/format'
import { libelleRetrait } from './statuses'
import InterventionLecteurSon from './InterventionLecteurSon'
import { ecritureOuverte } from './ecritures'
import { withOfflineFallback, FIELD_OPS, queuePhoto } from './offline/fieldOutbox'
import { suivreEnvoi } from './offline/envoisEnCours'
import { useEnLigne } from '../taches/lib/enLigne'
import { compressPhotoForUpload } from '../../pages/preferences/prefs'
import { renderTrustedSvg } from '../../lib/trustedSvg'
import { estEcritureExpiree } from '../../lib/apiError'
import { toastErreurNonAffichee } from '../../lib/toast'
import { useConfirm } from '../../providers/confirm-context'
import { phraseDuRefus, raisonEchec } from './terrain/raisonEchec'
import { lireSecurite, lireSeries, lireSeriesAttendues } from './terrain/copieTerrain'
import { usePhotoSecurite } from './terrain/photoSecurite'
import AvisPhotoSecurite from './terrain/AvisPhotoSecurite'
import { useGesteGarde, useSaisiesEnAttente } from './terrain/saisiesEnAttente'
import { useSaisiesConsommees } from './terrain/useSaisiesConsommees'
import { useQuantitesUtilisees } from './terrain/useQuantitesUtilisees'
import useFonctionAllumee from '../onboarding/priseEnMain/useFonctionAllumee'
import usePriseEnMain from '../onboarding/priseEnMain/usePriseEnMain'
import { BOUTON, JETONS, aFaire } from '../onboarding/priseEnMain/commun'
import { remettrePlusTard } from '../onboarding/priseEnMain/priseEnMainApi'

// N91/F21 — message commun quand une action a été MISE EN FILE (hors-ligne).
// Le serveur remplace un montant par cette mention pour un profil qui ne voit pas les prix (`texte_libre.py`).
const MENTION_MONTANT = '[montant réservé au bureau]'
const PHRASE_MONTANT = 'Ce texte contient un montant réservé au bureau : demandez au bureau de le modifier.'

/** Tour 6 — texte libre enregistré en quittant le champ, SEULEMENT s'il a changé depuis la valeur chargée. Un texte
    dont un montant est masqué ne se réécrit pas d'ici : le renvoyer écraserait l'original. `onEnregistrer` rend
    `false` si l'écriture a échoué : quitter le champ de nouveau réessaie. `ouvert` faux : le texte, sans champ. */
function TexteLibre({ valeur, onEnregistrer, ouvert = true, ...reste }) {
  const servie = valeur ?? ''
  const envoyee = useRef(null)
  if (!ouvert) return servie && <p className="mt-1.5 whitespace-pre-wrap break-words">{servie}</p>
  if (servie.includes(MENTION_MONTANT)) {
    return (
      <>
        <Textarea {...reste} readOnly value={servie} />
        <p className="text-[13px] text-muted-foreground">{PHRASE_MONTANT}</p>
      </>
    )
  }
  const quitter = async (e) => {
    const texte = e.target.value
    // La valeur envoyée ne vaut que tant que l'écran n'en a pas relu une autre.
    const connue = envoyee.current?.servie === servie ? envoyee.current.texte : servie
    if (texte === connue) return
    envoyee.current = { servie, texte }
    if (await onEnregistrer(texte) === false && envoyee.current?.texte === texte) envoyee.current = { servie, texte: connue }
  }
  return <Textarea {...reste} defaultValue={servie} onBlur={quitter} />
}

const QUEUED_MSG = 'Hors ligne — enregistré, synchro au retour du réseau.'

// Geste SANS file hors ligne : ne jamais promettre que la saisie repartira. Une écriture expirée a peut-être
// abouti : on n'affirme pas l'échec. Un refus serveur est déjà dit par le toast global.
const sansReponse = (err) => !err?.response && !estEcritureExpiree(err)
// Un refus du serveur n'est jamais remplacé par une copie ni par une saisie à l'aveugle.
const estRefus = (err) => [401, 403, 404].includes(err?.response?.status)
// Ce que la validation a VRAIMENT sorti du stock (`references_sorties`, compté par le serveur).
const effetSurLeStock = (cons) => {
  const n = cons?.references_sorties
  if (n == null) return ''
  return n > 0 ? ' — stock mis à jour' : ' — aucune sortie de stock'
}
const numeroNormalise = (v) => String(v ?? '').trim().toUpperCase()

/** Saisies d'un type, gardées sur le téléphone pour cette intervention (un envoi refusé n'en est plus une). */
const enFile = (ops, type, id) => ops.filter((o) => o.op_type === type && !o.serverError
  && String(o.payload?.intervention) === String(id)).map((o) => o.payload)
function toastEchecSansFile(err, echec, repli) {
  if (sansReponse(err)) toast.error(`${echec} : ${raisonEchec(err)}.`)
  else toastErreurNonAffichee(err, repli)
}

// Cible tactile d'une corbeille (44 px), icône inchangée.
const CORBEILLE = 'inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center text-destructive disabled:opacity-50'

// VX205 — chaque panneau (monté comme un `TabsContent` indépendant du volet
// détail intervention) enveloppe SA PROPRE `ErrorBoundary` (déjà construite,
// `ui/ErrorBoundary.jsx`) : un throw dans UN panneau (ex. Mémos vocaux) ne
// fait plus disparaître tout le volet — les autres onglets (Réserves,
// Sécurité…) restent utilisables, quel que soit l'appelant.

// ── F9 — N° de série par composant ───────────────────────────────────────────
// VX227 — le garde-doublon des n° de série voit désormais l'UNION des deux
// sources du même chantier : les relevés déjà capturés côté intervention (F9)
// ET les séries connues du chantier (`knownSeries` — parc + saisies de la
// checklist N9). Une série saisie côté F9 est détectée en doublon côté N9 et
// réciproquement. Les deux magasins ne sont jamais fusionnés — seul le
// contrôle de doublon est unifié.
//
// Revue chantier 26/10/2026 — le relevé part d'un PRODUIT de la nomenclature
// (`serials-attendus`, liste fermée) : une désignation libre sans produit
// n'atteignait jamais le parc SAV. Jauge « N° de série : 3/11 relevés » par
// produit, scanner code-barres/QR (BarcodeScanner existant), caractéristiques
// de plaque repliées, photo de plaque prise à la caméra arrière.
const AUTRE_COMPOSANT = '__autre__'
const SCAN_INDISPONIBLE = 'Scanner non disponible sur ce navigateur — saisissez le numéro'
// `fabricant: null` = « pas touché » → la marque du produit s'affiche.
const CARAC_VIDES = { modele: '', puissance_wc: '', fabricant: null }

function toneProgression(p) {
  if (p.manquant === 0) return 'success'
  return p.releve > 0 ? 'warning' : 'danger'
}

function caracteristiquesPropres(carac, fabricant) {
  const out = {}
  if (carac.modele.trim()) out.modele = carac.modele.trim()
  if (String(fabricant || '').trim()) out.fabricant = String(fabricant).trim()
  const puissance = String(carac.puissance_wc).trim().replace(',', '.')
  if (puissance) {
    const n = Number(puissance)
    out.puissance_wc = Number.isFinite(n) ? n : puissance
  }
  return out
}

// ACHT117 — suppression d'une preuve : sur une intervention terminée le serveur
// répond 409 « indiquez le motif » ; on affiche son message, on demande le
// motif dans l'écran (jamais window.prompt) puis on renvoie avec `motif`.
// eslint-disable-next-line react-refresh/only-export-components -- hook co-localisé avec les panneaux qui le partagent (ACHT117)
export function useSuppressionAvecMotif(supprimer, apres) {
  const [busy, setBusy] = useState(false)
  const [attente, setAttente] = useState(null)
  const [motif, setMotif] = useState('')
  const envoyer = async (cible, texte) => {
    setBusy(true)
    try {
      await suivreEnvoi(() => supprimer(cible, texte))
      setAttente(null); setMotif('')
      await apres()
    } catch (err) {
      const message = phraseDuRefus(err, 'Suppression impossible.')
      if (!texte && err?.response?.status === 409 && /motif/i.test(message)) {
        setAttente({ cible, message })
      } else if (err?.response?.status !== 401) {
        toast.error(sansReponse(err) ? `Suppression non effectuée : ${raisonEchec(err)}.` : message)
      }
    } finally { setBusy(false) }
  }
  const champ = attente && (
    <div className="flex flex-col gap-1.5 rounded border border-border p-2" role="group">
      <span className="text-[12px] text-destructive">{attente.message}</span>
      {/* Au téléphone, la corbeille touchée est loin de ce champ : il prend la main, donc l'écran y va. */}
      <Input autoFocus aria-label="Motif de la suppression" placeholder="Motif de la suppression"
             value={motif} onChange={(e) => setMotif(e.target.value)} />
      <div className="flex gap-2">
        <Button size="sm" disabled={busy || !motif.trim()}
                onClick={() => envoyer(attente.cible, motif.trim())}>
          Confirmer la suppression
        </Button>
        <Button size="sm" variant="outline" disabled={busy}
                onClick={() => { setAttente(null); setMotif('') }}>Annuler</Button>
      </div>
    </div>)
  return { busy, champ, remove: (cible) => envoyer(cible, '') }
}

/* PEM37 — l'aide du scan, dans le flux en tête de la liste (au-dessus de « Scanner ») : elle ne
   recouvre ni le viseur ni les envois en attente ; le premier numéro enregistré la replie. */
function AideScan({ replie, enAttente }) {
  const moi = usePriseEnMain(useFonctionAllumee() ? undefined : null)
  const [ferme, setFerme] = useState(false)
  const [rouvert, setRouvert] = useState(false)
  const geste = moi?.paliers.flatMap((p) => p.gestes).find((g) => g.cle === 'scanner_series')
  if (ferme || !geste || !aFaire(geste) || moi.plus_tard_le) return null
  const plusTard = () => { Promise.resolve(remettrePlusTard()).catch(() => {}); setFerme(true) }
  if (replie && !rouvert) {
    return <button type="button" onClick={() => setRouvert(true)} className={`${JETONS} ${BOUTON} !min-h-12 self-start bg-[var(--p)]`}>Aide pour scanner</button>
  }
  return (
    <aside aria-label="Aide pour scanner"
      className={`${JETONS} rounded-2xl border border-solid border-[rgba(12,19,53,0.14)] border-l-4 !border-l-[var(--a)] bg-[var(--s)] py-2.5 pl-3.5 pr-2 shadow-[0_8px_24px_rgba(12,19,53,0.07)]`}>
      <div className="flex items-start gap-2">
        <p className="m-0 flex-1 text-base leading-[23px]">
          Touchez « Scanner » et visez l’étiquette au dos du panneau, puis ajoutez le relevé : c’est noté. Sans réseau, c’est gardé sur le téléphone.
          {enAttente > 0 && <strong> {enAttente} à envoyer.</strong>}
        </p>
        <button type="button" aria-label="Fermer cette aide" onClick={() => setFerme(true)} className={`${BOUTON} size-12 flex-none bg-[var(--p)] !px-0`}><X className="size-5" aria-hidden="true" /></button>
      </div>
      <button type="button" onClick={plusTard} className={`${BOUTON} !min-h-12 bg-transparent !px-0 !text-[color:var(--info)]`}>Plus tard</button>
    </aside>
  )
}

// lot 2 (fid-tel) — un bouton en français, jamais le « Choose File » natif du navigateur ; le champ de fichier reste
// celui lu par add(). La plaque se photographie sur place : elle attend la sécurité signée, le numéro non.
function PhotoPlaque({ fileRef, nom, onNom, securite, terrain }) {
  return (
    <div className="flex flex-col gap-1 text-[13px]">
      <span id="serie-plaque-libelle" className={terrain ? 'sr-only' : undefined}>Photo de la plaque</span>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" disabled={securite.ferme}
        className="sr-only" tabIndex={-1} aria-labelledby="serie-plaque-libelle"
        onChange={(e) => onNom(e.target.files?.[0]?.name ?? '')} />
      <Button type="button" variant={terrain ? 'ghost' : 'secondary'} disabled={securite.ferme} onClick={() => fileRef.current?.click()}
        className={terrain ? 'self-center !text-[15px] !font-bold' : undefined}>
        <Camera className="size-4" aria-hidden="true" /> {terrain ? 'Photo de la plaque' : 'Choisir une photo'}
      </Button>
      <AvisPhotoSecurite photo={securite} />
      <span className={`text-muted-foreground${terrain ? ' text-center' : ''}`} data-testid="serie-plaque-nom">
        {nom || (terrain ? '' : 'Aucune photo choisie')}
      </span>
    </div>
  )
}

// Maquette TelGeste : le compte en grand et sa barre.
function CompteSeries({ releves, total }) {
  return (
    <div data-testid="serials-progression" className="ch-series-compte">
      <p><strong>{releves}</strong> <span>sur {total} {total > 1 ? 'numéros relevés' : 'numéro relevé'}</span></p>
      <progress aria-label="Numéros relevés" max={total} value={Math.min(releves, total)} />
    </div>
  )
}

// Le compte est celui du chantier, la liste celle de ce passage : le vide ne dit pas « aucun » quand le compte en a.
function AucunNumero({ ailleurs }) {
  return (
    <div className="ch-series-vide">
      <ScanBarcode aria-hidden="true" />
      <strong>{ailleurs ? 'Aucun numéro sur cette intervention' : 'Aucun numéro pour l’instant'}</strong>
      <span>Chaque panneau scanné s’ajoutera ici, avec son heure.</span>
    </div>
  )
}

// `terrain` : l'écran de l'équipe sur place, où la photo de la plaque attend la signature de la sécurité.
export function SerialsPanel({ intervention, onChanged, knownSeries = [], terrain = false }) {
  const id = intervention.id
  const [rows, setRows] = useState([])
  const [attendus, setAttendus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [choix, setChoix] = useState('')
  const [designation, setDesignation] = useState('')
  const [numero, setNumero] = useState('')
  const [source, setSource] = useState('saisie')
  const [carac, setCarac] = useState(CARAC_VIDES)
  const [scanOuvert, setScanOuvert] = useState(false)
  const [scanAbsent, setScanAbsent] = useState(false)
  const [erreurNumero, setErreurNumero] = useState('')
  const [aNote, setANote] = useState(false) // PEM37
  const [erreurComposant, setErreurComposant] = useState('')
  const [echec, setEchec] = useState(null) // AERR78 — illisible ≠ aucun
  const [copieDu, setCopieDu] = useState(null)
  const fileRef = useRef(null)
  // lot 2 (fid-tel) — nom de la photo de plaque choisie, dit en français.
  const [plaqueNom, setPlaqueNom] = useState('')
  const securite = usePhotoSecurite(terrain && ecritureOuverte(intervention, 'ajouter_serial') ? id : null)
  // VX94 — refocus sur le premier champ après un ajout réussi (recette
  // `newCatRef` prouvée dans ProduitForm) : la saisie sérialisée au pouce
  // enchaîne sans viser « Ajouter » puis re-viser le champ.
  const firstFieldRef = useRef(null)

  const load = useCallback(() => Promise.all([
    lireSeries(id)
      .then((r) => { setRows(r.data || []); setCopieDu(r.copieDu); setEchec(null) })
      .catch((err) => setEchec(err)),
    lireSeriesAttendues(id)
      .then((r) => setAttendus(r.data || null))
      .catch(() => setAttendus(null)),
  ]).finally(() => setLoading(false)), [id])
  useEffect(() => { load() }, [load])
  // La file qui se vide relit la liste : « à envoyer » devient un relevé normal sans quitter l'écran.
  const { ops } = useSaisiesEnAttente(load)
  const lus = echec ? [] : rows
  const dejaLus = new Set(lus.map((r) => numeroNormalise(r.numero_serie)).filter(Boolean))
  const aEnvoyer = enFile(ops, FIELD_OPS.SERIAL, id)
    .filter((p) => !dejaLus.has(numeroNormalise(p.numero_serie)))

  // Les compteurs comprennent les numéros gardés sur le téléphone, comme le total de l'écran.
  const gardes = [...new Map(aEnvoyer.map((p) => [numeroNormalise(p.numero_serie), p])).entries()]
    .filter(([numeroGarde]) => numeroGarde).map(([, p]) => p)
  const produits = (attendus?.produits || []).map((p) => {
    const n = gardes.filter((g) => String(g.produit) === String(p.produit_id)).length
    return n ? { ...p, releve: p.releve + n, manquant: Math.max(0, p.manquant - n) } : p
  })
  const avecListe = produits.length > 0
  // Aucun composant présélectionné à l'aveugle (un onduleur scanné sans toucher
  // la liste partirait sous « panneaux ») : défaut UNIQUEMENT s'il ne reste
  // qu'un produit incomplet ; sinon l'utilisateur choisit.
  const incomplets = produits.filter((p) => p.manquant > 0)
  const produitDefaut = incomplets.length === 1 ? incomplets[0] : null
  const choixEffectif = choix || (produitDefaut ? String(produitDefaut.produit_id) : '')
  const produitChoisi = produits.find((p) => String(p.produit_id) === choixEffectif) || null
  const autreComposant = !avecListe || choixEffectif === AUTRE_COMPOSANT
  // Fabricant pré-rempli depuis la marque du produit choisi (modifiable).
  const fabricant = carac.fabricant ?? (produitChoisi?.marque || '')
  const choisir = (valeur) => {
    setChoix(valeur)
    setErreurComposant('')
    setCarac((c) => ({ ...c, fabricant: null }))
  }

  const onScan = (valeur) => {
    setNumero(String(valeur || '').trim())
    setSource('scan')
    setErreurNumero('')
    setScanOuvert(false)
  }
  const ouvrirScanner = () => {
    if (!barcodeScanSupported()) { setScanAbsent(true); return }
    setScanAbsent(false)
    setScanOuvert(true)
  }

  // Union des séries connues : relevés F9 déjà enregistrés + séries du chantier
  // (parc/checklist). La comparaison est insensible à la casse et aux espaces.
  const knownSerieSet = new Set([
    ...lus.map((s) => s.numero_serie),
    ...aEnvoyer.map((p) => p.numero_serie),
    ...knownSeries,
  ].map((s) => String(s || '').trim().toLowerCase()).filter(Boolean))
  const isDoublon = (v) => {
    const t = (v || '').trim().toLowerCase()
    return !!t && knownSerieSet.has(t)
  }

  const add = async () => {
    if (avecListe && !choixEffectif) {
      setErreurComposant('Choisissez le composant')
      return
    }
    setErreurComposant('')
    const produit = autreComposant ? null : produitChoisi?.produit_id ?? null
    const nomComposant = autreComposant
      ? designation.trim() : (produitChoisi?.designation || '')
    if (!produit && !nomComposant) {
      toast.error('Choisissez le composant ou saisissez sa désignation.')
      return
    }
    const caracteristiques = caracteristiquesPropres(carac, fabricant)
    setErreurNumero('')
    setBusy(true)
    try {
      // VX77 — compresse la photo de plaque AVANT envoi (bord long ≤1600px,
      // JPEG q0.75) : évite les minutes/timeout sur la 3G rurale. NTMOB12 —
      // respecte la préférence « Qualité photo » (Mes préférences).
      const rawFile = fileRef.current?.files?.[0]
      const file = rawFile ? await compressPhotoForUpload(rawFile) : rawFile
      // WIR210 — le n° de série était PERDU sans réseau : le handler
      // `intervention.serial` existait côté serveur (N91) sans aucun appelant
      // hors-ligne. La file JSON ne transporte PAS de binaire — la photo de
      // plaque part donc dans la file BINAIRE existante (EZ8), sur les photos
      // de l'intervention ; si même ça échoue, on le DIT en français plutôt
      // que de laisser croire qu'elle est partie.
      // Revue chantier 26/10/2026 — produit, caractéristiques et source de
      // capture voyagent EN LIGNE comme dans la file hors-ligne.
      const champs = {
        ...(produit ? { produit } : {}),
        designation: nomComposant,
        numero_serie: numero,
        ...(Object.keys(caracteristiques).length ? { caracteristiques } : {}),
        capture_source: source,
      }
      const r = await withOfflineFallback(
        // ADEP45 — la clé d'idempotence de l'appel en ligne est celle de l'op filée.
        (clientOpId) => installationsApi.ajouterSerial(id, {
          ...champs, file, client_op_id: clientOpId }),
        FIELD_OPS.SERIAL, { intervention: id, ...champs },
        { refus: { cible: `serie:${id}:${numero}`, libelle: `Numéro de série ${numero}`, saisie: true } })
      let photoFilee = true
      if (r.queued && file) {
        try {
          await queuePhoto(file, { intervention: id, slot: 'plaque' })
        } catch { photoFilee = false }
      }
      setANote(true)
      setDesignation(''); setNumero(''); setSource('saisie'); setCarac(CARAC_VIDES)
      if (fileRef.current) fileRef.current.value = ''
      setPlaqueNom('')
      if (r.queued) {
        toast.success(QUEUED_MSG)
        if (!photoFilee) {
          toast.error(
            'Photo de plaque NON mise en file — reprenez-la au retour du réseau.',
            { duration: Infinity })
        }
      } else {
        toast.success('N° de série enregistré.')
      }
      firstFieldRef.current?.focus()
      if (!r.queued) { await load(); onChanged?.() }
    } catch (err) {
      const data = err?.response?.data || {}
      // Doublon / numéro refusé : dit UNE fois, sous le champ ; le reste passe en message.
      const surNumero = Array.isArray(data.numero_serie)
        ? data.numero_serie[0] : data.numero_serie
      if (surNumero && !data.detail) { setErreurNumero(String(surNumero)); return }
      toast.error(phraseDuRefus(err, 'Enregistrement impossible.'))
    } finally { setBusy(false) }
  }
  const suppression = useSuppressionAvecMotif(
    // Le compte de l'écran d'où l'on vient se relit aussi.
    (sid, motif) => installationsApi.supprimerSerial(id, sid, motif), async () => { await load(); onChanged?.() })
  // Une corbeille touchée par erreur dans une longue liste ne supprime rien : la ligne demande d'abord.
  const [aSupprimer, setASupprimer] = useState(null)
  const peutAjouter = ecritureOuverte(intervention, 'ajouter_serial')
  // Au terrain, le bouton doré du pied scanne ; dès qu'un numéro ou une plaque est là, il enregistre.
  const pret = !!numero.trim() || !!plaqueNom
  // Un refus dit par le bouton du pied ne doit pas rester hors de l'écran.
  const montrer = terrain ? (el) => el?.scrollIntoView?.({ block: 'center' }) : undefined

  if (loading) return <PanelLoading label="des numéros de série" />
  if (estRefus(echec)) return <PanelUnavailable label="Numéros de série non chargés." onRetry={load} />
  // Le viseur s'ouvre là où l'on regarde : sous le bouton (bureau), en tête de la liste (terrain).
  const lecteur = peutAjouter && (scanAbsent || scanOuvert) ? (
    <div ref={montrer} className="flex flex-col gap-2">
      {scanAbsent && <span role="status" className="text-[12px] text-muted-foreground">{SCAN_INDISPONIBLE}</span>}
      {scanOuvert && <BarcodeScanner onDetected={onScan} onClose={() => setScanOuvert(false)} />}
    </div>) : null
  const saisie = (
    peutAjouter && (<>
      {!terrain && <p className="text-[12px] text-muted-foreground">
        Choisissez le composant, scannez ou saisissez son numéro de série et
        photographiez la plaque. Le numéro peut rester vide — il ne bloque
        jamais la suite.
      </p>}
      <div className={terrain ? 'flex flex-col gap-2' : 'flex flex-col gap-2 rounded border border-border p-2'}>
        {avecListe && (
          <select aria-label="Composant" value={choixEffectif}
            onChange={(e) => choisir(e.target.value)}
            className={`h-10 rounded-md border border-border bg-background px-2 text-sm${terrain ? ' order-1' : ''}`}>
            <option value="">Choisir le composant…</option>
            {produits.map((p) => (
              <option key={p.produit_id} value={String(p.produit_id)}>
                {p.designation} ({Math.min(p.releve, p.attendu)}/{p.attendu})
              </option>
            ))}
            <option value={AUTRE_COMPOSANT}>Autre composant</option>
          </select>
        )}
        {erreurComposant && (
          <span ref={montrer} role="alert" className={`text-[12px] text-destructive${terrain ? ' order-1' : ''}`}>
            {erreurComposant}
          </span>
        )}
        {autreComposant && (
          <Input ref={firstFieldRef} placeholder="Composant (onduleur, panneau…)" className={terrain ? 'order-1' : undefined}
            value={designation} onChange={(e) => setDesignation(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!busy) add() } }} />
        )}
        {!terrain && (<>
          <Button type="button" size="lg" variant="secondary" data-aide="geste-scanner-series" onClick={ouvrirScanner}>
            <ScanLine className="size-5" aria-hidden="true" /> Scanner
          </Button>
          {lecteur}
        </>)}
        {terrain && <label htmlFor={`serie-numero-${id}`} className="font-semibold">Étiquette illisible ? Tapez le numéro</label>}
        <Input ref={autreComposant ? undefined : firstFieldRef}
          id={`serie-numero-${id}`} placeholder={terrain ? 'N° de série' : 'N° de série (optionnel)'} aria-label="N° de série"
          value={numero}
          onChange={(e) => { setNumero(e.target.value); setSource('saisie'); setErreurNumero('') }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!busy) add() } }} />
        {erreurNumero && (
          <span ref={montrer} role="alert" className="text-[12px] text-destructive">{erreurNumero}</span>
        )}
        {!erreurNumero && isDoublon(numero) && (
          <span className="text-[12px] text-destructive">
            Ce numéro de série existe déjà sur ce chantier (parc ou checklist).
          </span>
        )}
        <details className={`rounded border border-border px-2 py-1${terrain ? ' order-2' : ''}`}>
          <summary className="cursor-pointer text-[12px]">Caractéristiques</summary>
          <div className="mt-2 flex flex-col gap-2">
            <Input placeholder="Modèle" aria-label="Modèle" value={carac.modele}
              onChange={(e) => setCarac((c) => ({ ...c, modele: e.target.value }))} />
            <Input placeholder="Puissance (Wc)" aria-label="Puissance (Wc)"
              inputMode="decimal" value={carac.puissance_wc}
              onChange={(e) => setCarac((c) => ({ ...c, puissance_wc: e.target.value }))} />
            <Input placeholder="Fabricant" aria-label="Fabricant" value={fabricant}
              onChange={(e) => setCarac((c) => ({ ...c, fabricant: e.target.value }))} />
          </div>
        </details>
        <PhotoPlaque fileRef={fileRef} nom={plaqueNom} onNom={setPlaqueNom} securite={securite} terrain={terrain} />
        {/* Au terrain : un relevé sans numéro ni photo reste possible, sans second bouton doré. */}
        {!(terrain && pret) && (
          <Button size="sm" variant={terrain ? 'outline' : 'default'} disabled={busy} onClick={add} className={terrain ? 'order-2' : undefined}>
            <Tag className="size-4" aria-hidden="true" /> Ajouter le relevé
          </Button>)}
      </div>
    </>))
  const liste = (<>
      {aEnvoyer.map((p, rang) => (
        <div key={`file-${rang}`} data-testid="serie-a-envoyer"
          className="flex items-center justify-between gap-2 rounded border border-dashed border-border p-2">
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{p.designation || '—'}</div>
            <div className="break-all text-[13px] text-muted-foreground">
              {p.numero_serie || <em>Sans numéro</em>}
            </div>
          </div>
          <Badge tone="warning">à envoyer</Badge>
        </div>
      ))}
      {!echec && lus.length === 0 && aEnvoyer.length === 0
        ? (terrain && peutAjouter ? <AucunNumero ailleurs={attendus?.nb_releves > 0} /> : <span className="text-[12px] text-muted-foreground">Aucun relevé.</span>)
        : lus.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-2">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{s.designation || s.produit_nom || '—'}</div>
              <div className="break-all text-[13px] text-muted-foreground">
                {s.numero_serie || <em>Sans numéro</em>}
                {s.serie_ocr && <Badge tone="info" className="ml-1">OCR</Badge>}
                {terrain && s.date_creation && <span> · {dateHeureMaroc(s.date_creation)}</span>}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {s.plaque_url && (
                <a href={s.plaque_url} target="_blank" rel="noreferrer"
                   className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[13px] underline">plaque</a>)}
              {/* Le droit servi : une corbeille que le serveur refuserait n'est pas proposée. Clé absente = proposée. */}
              {s.peut_supprimer !== false && (
                <button type="button" disabled={busy || suppression.busy} onClick={() => setASupprimer(s.id)}
                  title="Supprimer" className={CORBEILLE} aria-expanded={aSupprimer === s.id}
                  aria-label={s.numero_serie
                    ? `Supprimer le numéro ${s.numero_serie}`
                    : `Supprimer le relevé ${s.designation || s.produit_nom || ''}`.trim()}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>)}
            </div>
            {aSupprimer === s.id && s.peut_supprimer !== false && (
              <div role="group" aria-label="Confirmer la suppression" className="flex w-full items-center justify-end gap-2">
                <span className="flex-1">Supprimer ce relevé ?</span>
                <Button type="button" variant="outline" className="min-h-[44px]" onClick={() => setASupprimer(null)}>Garder</Button>
                <Button type="button" variant="destructive" className="min-h-[44px]"
                  onClick={() => { setASupprimer(null); suppression.remove(s.id) }}>Supprimer</Button>
              </div>)}
          </div>
        ))}
  </>)

  return (
    <ErrorBoundary>
    <div className={`flex flex-col gap-3 py-2 text-sm${terrain ? ' flex-1' : ''}`}>
      {/* B14 — l'aide du scan en HAUT de la liste, jamais entre deux champs du relevé. */}
      {peutAjouter && <AideScan replie={aNote} enAttente={aEnvoyer.length} />}
      {echec && (
        <div role="status" className="flex flex-col gap-1 rounded border border-border p-2 text-[13px]">
          <span className="font-medium">Numéros de série non chargés.</span>
          <span className="text-muted-foreground">
            {`Les relevés déjà enregistrés ne sont pas affichés (${raisonEchec(echec, 'erreur du serveur')}). `}
            {peutAjouter && 'Vous pouvez saisir : sans réseau, le numéro est gardé sur le téléphone et part au retour du réseau.'}
          </span>
          <Button type="button" variant="outline" className="min-h-[44px] self-start" onClick={() => load()}>
            Réessayer
          </Button>
        </div>
      )}
      {!echec && copieDu && (
        <p role="status" className="text-[13px] text-muted-foreground">
          Sans réponse du serveur : liste gardée sur le téléphone le {dateHeureMaroc(copieDu)}.
        </p>
      )}
      {attendus && attendus.nb_attendus > 0 && (terrain
        ? <CompteSeries releves={attendus.nb_releves + gardes.length} total={attendus.nb_attendus} />
        : (
        <div data-testid="serials-progression"
          className="flex flex-col gap-1 rounded border border-border p-2">
          <span className="font-medium">
            N° de série : {attendus.nb_releves + gardes.length}/{attendus.nb_attendus} relevés
          </span>
          <div className="flex flex-wrap gap-1">
            {produits.map((p) => (
              <Badge key={p.produit_id} tone={toneProgression(p)}>
                {p.designation} {Math.min(p.releve, p.attendu)}/{p.attendu}
              </Badge>
            ))}
          </div>
        </div>
      ))}
      {/* Au terrain, la liste précède la saisie et le bouton doré reste au pied (maquette TelGeste). */}
      {terrain && lecteur}
      {terrain ? <>{suppression.champ}{liste}{saisie}</> : <>{saisie}{suppression.champ}{liste}</>}
      {terrain && peutAjouter && (
        <footer className="ch-toit__pied ch-series-pied" data-epingle>
          <button type="button" className="ch-toit__or" data-aide="geste-scanner-series" disabled={busy}
            onClick={pret ? add : ouvrirScanner}>
            {pret ? <><Tag aria-hidden="true" /> Ajouter le relevé</> : <><ScanBarcode aria-hidden="true" /> Scanner</>}
          </button>
          <p><Smartphone aria-hidden="true" /><span>Tout est gardé sur le téléphone.</span></p>
        </footer>)}
    </div>
    </ErrorBoundary>
  )
}

// ── F11/F12 — Réconciliation du matériel consommé ───────────────────────────
// Ce qui n'a pas pu être enregistré reste tapé dans le champ, et la ligne le dit.
function EchecsDeLaLigne({ echecs, ligne, onReessayer }) {
  return ['quantite', 'justification'].map((champ) => echecs[`${ligne.id}:${champ}`]).filter(Boolean).map((e) => (
    <div key={e.champ} role="alert" className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-destructive">
      <span>{`${e.champ === 'quantite' ? `Quantité ${e.payload.quantite_utilisee || 'vide'} non enregistrée` : 'Justification non enregistrée'} : ${e.phrase}`}</span>
      <Button type="button" variant="outline" className="min-h-[44px]" onClick={() => onReessayer(ligne, e.payload)}>Réessayer</Button>
    </div>
  ))
}

// Panneaux et onduleurs : le serveur les compte sur les numéros de série relevés, le nombre ne se tape pas.
const parSeries = (li) => li.origine_quantite === 'series'

export function ConsommationPanel({ intervention, onChanged }) {
  const id = intervention.id
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false) // ajout ou validation : jamais l'enregistrement d'une ligne
  const [validation, setValidation] = useState(false)
  const [extra, setExtra] = useState({ designation: '', quantite_utilisee: '' })
  // VX94 — refocus sur le premier champ « hors devis » après un ajout réussi.
  const extraFirstRef = useRef(null)
  const confirm = useConfirm()
  const [attendus, setAttendus] = useState(null)
  const [reprises, setReprises] = useState({}) // quantité reprise des numéros relevés
  const { ops } = useSaisiesEnAttente()
  useEffect(() => {
    lireSeriesAttendues(id).then((r) => setAttendus(r.data || null)).catch(() => setAttendus(null))
  }, [id])

  // La liste telle que servie en dernier, lisible après une attente.
  const dernier = useRef(null)
  const poser = useCallback((d) => { dernier.current = d; setData(d) }, [])
  const load = useCallback(() => installationsApi.getConsommation(id)
    .then((r) => poser(r.data))
    .catch(() => poser(null))
    .finally(() => setLoading(false)), [id, poser])
  useEffect(() => { load() }, [load])

  // WIR210 — la quantité utilisée était PERDUE sans réseau : le handler
  // `intervention.consommation_ligne` existait côté serveur depuis N91, mais
  // cet appel partait en direct. Un 4xx APPLICATIF reste visible (il n'est
  // jamais enfilé) — seule une panne réseau met l'op en file.
  const { echecs, enregistrer, enchainer, terminer } = useSaisiesConsommees(id, dernier, poser, QUEUED_MSG)
  const { affichees, saisir, champ } = useQuantitesUtilisees(dernier, enregistrer)
  const addExtra = async () => {
    if (!extra.designation.trim()) return
    setBusy(true)
    try {
      await enchainer(() => suivreEnvoi(() => installationsApi.ajouterLigneConsommation(id, extra)))
      setExtra((e) => (e === extra ? { designation: '', quantite_utilisee: '' } : e))
      extraFirstRef.current?.focus()
    } catch (err) { toastErreurNonAffichee(err, 'Ajout impossible.') } finally { setBusy(false) }
  }
  const valider = async () => {
    // Définitif : toute quantité tapée est d'abord enregistrée, ou la validation s'arrête et dit laquelle.
    const perdues = await terminer()
    if (perdues.length) return toast.error(`Pas encore enregistré : ${[...new Set(perdues.map((e) => e.ligne.designation))].join(', ')}. Réessayez avant de valider.`)
    if (enFile(ops, FIELD_OPS.CONSOMMATION_LIGNE, id).length) return toast.error('Des quantités attendent encore le réseau : validez après leur envoi.')
    const data = dernier.current
    // AERR77 — sortie de stock définitive (aucune dé-validation) : boîte nommée.
    const nom = intervention.reference ?? intervention.installation_reference ?? `#${id}`
    // Le serveur dit ce qui sort vraiment : ni prestation, ni article déjà sorti par la vente.
    const sorties = data?.sorties_prevues
      ? new Map(data.sorties_prevues.map((s) => [s.ligne, s.quantite])) : null
    const articles = (data?.lignes || []).filter((li) => !sorties || sorties.has(li.id))
      .map((li) => `${formatNumber((sorties ? sorties.get(li.id) : li.quantite_utilisee) ?? 0)} × ${li.designation}`).join(', ')
    // Une quantité restée au prévu alors que moins d'appareils sont relevés se redit avant la sortie de stock.
    const ecarts = (data?.lignes || []).filter((li) => !parSeries(li) && releves(li) > 0 && releves(li) < toNumber(li.quantite_utilisee))
      .map((li) => `${li.designation}, ${formatNumber(releves(li))} sur ${formatNumber(li.quantite_utilisee)}`).join(' ; ')
    if (!(await confirm({
      title: `Valider la consommation de ${nom} ?`,
      description: `${ecarts ? `Moins de numéros relevés que d'appareils utilisés : ${ecarts}. ` : ''}Sortiront du stock : ${articles || 'aucun article'}. Validation définitive : la consommation ne sera plus modifiable.`,
      confirmLabel: 'Valider', cancelLabel: 'Annuler', destructive: false,
    }))) return
    setBusy(true); setValidation(true)
    try {
      const r = await suivreEnvoi(() => installationsApi.validerConsommation(id))
      toast.success(`Consommation validée${effetSurLeStock(r?.data)}.`)
      await load(); onChanged?.()
    } catch (err) {
      toast.error(err?.response?.data?.detail ?? 'Validation impossible.')
    } finally { setBusy(false); setValidation(false) }
  }

  // Numéros relevés sur CETTE intervention (le « releve » servi couvre tout le chantier), file comprise.
  // Ligne hors devis, ou produit porté par deux lignes : aucun rapprochement.
  const releves = (li) => {
    if (li.hors_nomenclature || !li.produit) return 0
    if ((data?.lignes || []).filter((l) => l.produit === li.produit && !l.hors_nomenclature).length > 1) return 0
    const produit = attendus?.produits?.find((p) => p.produit_id === li.produit)
    if (!produit) return 0
    return new Set([
      ...(produit.series || []).filter((s) => s.intervention === id),
      ...enFile(ops, FIELD_OPS.SERIAL, id).filter((p) => p.produit === li.produit),
    ].map((s) => numeroNormalise(s.numero_serie)).filter(Boolean)).size
  }
  const reprendre = (li, n) => {
    setReprises((r) => ({ ...r, [li.id]: { n, fois: (r[li.id]?.fois ?? 0) + 1 } }))
    saisir(li, String(n))
  }

  if (loading) return <PanelLoading label="du matériel consommé" />
  if (!data) return <PanelUnavailable label="Réconciliation indisponible." />
  const peutCorriger = ecritureOuverte(intervention, 'modifier_ligne_consommation')
  const peutValider = intervention.peut_valider !== false && ecritureOuverte(intervention, 'valider_consommation')

  return (
    <ErrorBoundary>
    <div className="flex flex-col gap-3 py-2 text-sm" data-aide="geste-noter-consommation">
      {data.valide && <Badge tone="success">{`Validée${effetSurLeStock(data)}`}</Badge>}
      {!data.valide && peutCorriger && (data.lignes || []).some((li) => !li.hors_nomenclature) && (
        <p role="note" className="rounded border border-border p-2 text-[13px]">
          Comptez les panneaux et les onduleurs réellement posés en relevant leurs numéros de série ; sans
          aucun numéro, saisissez-les dans « Utilisé ». Les autres articles sont pré-remplis avec le prévu :
          corrigez-les avant de valider.
        </p>
      )}
      {(data.lignes || []).map((li) => (
        <div key={li.id} className="rounded border border-border p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-medium">{li.designation}
              {li.hors_nomenclature && <Badge className="ml-1">hors devis</Badge>}</span>
            <span className="text-[12px] text-muted-foreground">Prévu : {toNumber(li.quantite_prevue) === null ? 'à renseigner' : formatNumber(li.quantite_prevue)}</span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            {peutCorriger && !parSeries(li) ? (<>
              <label className="text-[12px] text-muted-foreground">Utilisé</label>
              <Input key={reprises[li.id]?.fois ?? 'servie'} className="w-24" type="number" step="any"
                aria-label={`Utilisé : ${li.designation}`}
                defaultValue={reprises[li.id]?.n ?? toNumber(li.quantite_utilisee) ?? ''}
                disabled={data.valide || validation}
                {...champ(li)} />
            </>) : (
              <span className="text-[13px]">Utilisé : {toNumber(li.quantite_utilisee) === null ? 'à renseigner' : formatNumber(li.quantite_utilisee)}
                {parSeries(li) && ', compté sur les numéros de série relevés'}</span>
            )}
            {li.justification_requise && (
              <Badge tone="danger" className="flex items-center gap-1">
                <AlertTriangle className="size-3" aria-hidden="true" /> Justifier l'écart
              </Badge>)}
          </div>
          {!data.valide && !parSeries(li) && releves(li) > 0
            && releves(li) < toNumber(affichees[li.id] ?? li.quantite_utilisee) && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px]">
              <span>{formatNumber(releves(li))} {releves(li) > 1 ? 'numéros relevés' : 'numéro relevé'}</span>
              {peutCorriger && (
                <Button type="button" variant="outline" className="min-h-[44px]" disabled={busy}
                  aria-label={`Reprendre ${releves(li)} pour ${li.designation}`}
                  onClick={() => reprendre(li, releves(li))}>
                  Reprendre {formatNumber(releves(li))}
                </Button>
              )}
            </div>
          )}
          {li.variance !== 0 && (
            <TexteLibre className="mt-1.5" rows={2} placeholder="Justification de l'écart"
              valeur={li.justification} disabled={data.valide || validation} ouvert={peutCorriger}
              onEnregistrer={async (texte) => !!(await enregistrer(li, { ligne: li.id, justification: texte }))} />
          )}
          <EchecsDeLaLigne echecs={echecs} ligne={li} onReessayer={enregistrer} />
        </div>
      ))}

      {!data.valide && ecritureOuverte(intervention, 'ajouter_ligne_consommation') && (
        <div className="flex flex-col gap-2 rounded border border-dashed border-border p-2">
          <span className="text-[12px] font-medium text-muted-foreground">Ligne hors devis (câble, vis, MC4…)</span>
          <Input ref={extraFirstRef} placeholder="Désignation" value={extra.designation}
            onChange={(e) => setExtra({ ...extra, designation: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!busy) addExtra() } }} />
          <Input type="number" step="any" placeholder="Quantité utilisée"
            value={extra.quantite_utilisee}
            onChange={(e) => setExtra({ ...extra, quantite_utilisee: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!busy) addExtra() } }} />
          <Button size="sm" variant="outline" disabled={busy} onClick={addExtra}>Ajouter la ligne</Button>
        </div>
      )}

      {/* ACHT1529 — sans le droit servi, le geste est retiré ; clé absente : comme avant. */}
      {!data.valide && (!peutValider
        ? <p className="text-[13px] text-muted-foreground">
            La validation, qui sort le matériel du stock, se fait au bureau.
          </p>
        : <Button size="sm" disabled={busy} onClick={valider}>
            <ListChecks className="size-4" aria-hidden="true" /> Valider la consommation
          </Button>
      )}
    </div>
    </ErrorBoundary>
  )
}

// ── F13/F14 — Mémos vocaux ───────────────────────────────────────────────────
export function MemosPanel({ intervention, onChanged }) {
  const id = intervention.id
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [recording, setRecording] = useState(false)
  const [echec, setEchec] = useState(false)
  const recorder = useRef(null)
  const chunks = useRef([])

  const load = useCallback(() => installationsApi.getMemos(id)
    .then((r) => { setRows(r.data || []); setEchec(false) })
    .catch(() => setEchec(true)) // AERR78 — illisible ≠ aucun
    .finally(() => setLoading(false)), [id])
  useEffect(() => { load() }, [load])

  // F13 — libère le micro si le volet est fermé en cours d'enregistrement :
  // `onstop` ne se déclenche pas au démontage, donc on coupe ici toutes les
  // pistes du flux pour ne pas laisser le micro actif.
  useEffect(() => () => {
    const rec = recorder.current
    if (rec) {
      try { if (rec.state !== 'inactive') rec.stop() } catch { console.warn('InterventionCapturePanels (MemosPanel) : déjà arrêté') }
      rec.stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const rec = new MediaRecorder(stream)
      chunks.current = []
      rec.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunks.current, { type: 'audio/webm' })
        const file = new File([blob], 'memo.webm', { type: 'audio/webm' })
        setBusy(true)
        try { await suivreEnvoi(() => installationsApi.ajouterMemo(id, file)); await load(); onChanged?.() }
        catch (err) {
          // VX105 — le mémo n'est PAS filé (pas d'outbox binaire — FG386) : un
          // échec réseau = mémo perdu. Message DISTINCT et persistant, jamais
          // l'illusion d'un envoi.
          const offline = navigator.onLine === false || !err?.response
          if (offline) {
            toast.error(
              'Mémo NON envoyé — réseau indisponible. Ré-enregistrez-le au retour du réseau.',
              { duration: Infinity })
          } else {
            toast.error(err?.response?.data?.detail ?? 'Mémo impossible.')
          }
        }
        finally { setBusy(false) }
      }
      recorder.current = rec
      rec.start(); setRecording(true)
    } catch { toast.error('Micro indisponible.') }
  }
  const stop = () => { recorder.current?.stop(); setRecording(false) }
  const suppression = useSuppressionAvecMotif(
    (mid, motif) => installationsApi.supprimerMemo(id, mid, motif),
    async () => { toast.success('Mémo mis à la corbeille.'); await load() })
  // P48-01 — rien ne part d'un seul clic : la question cite le mémo (auteur, date, texte tel que lu).
  const confirm = useConfirm()
  const remove = async (m) => {
    const origine = [m.created_by_nom && `de ${m.created_by_nom}`, m.date_creation && `du ${dateHeureMaroc(m.date_creation)}`]
      .filter(Boolean).join(' ')
    const texte = (m.transcript || '').trim()
    if (await confirm({
      title: 'Mettre ce mémo à la corbeille ?',
      description: `Mémo ${origine ? `${origine} ` : ''}: ${texte ? `« ${texte} »` : 'enregistrement sans transcription'}. Il part à la corbeille avec son enregistrement et sa transcription : il peut être restauré pendant 30 jours. L'historique garde la trace.`,
      confirmLabel: 'Mettre à la corbeille', cancelLabel: 'Annuler', destructive: true,
    })) suppression.remove(m.id)
  }
  const saveTranscript = async (mid, transcript) => {
    try { await suivreEnvoi(() => installationsApi.modifierMemo(id, mid, transcript)); await load(); return true }
    catch (err) { toastErreurNonAffichee(err, 'Édition impossible.'); return false }
  }

  if (loading) return <PanelLoading label="des mémos vocaux" />
  if (echec) return <PanelUnavailable label="Mémos non chargés." onRetry={load} />
  return (
    <ErrorBoundary>
    <div className="flex flex-col gap-3 py-2 text-sm">
      {recording
        ? <Button size="sm" variant="destructive" onClick={stop}>
            <Square className="size-4" aria-hidden="true" /> Arrêter l'enregistrement
          </Button>
        : ecritureOuverte(intervention, 'ajouter_memo') && <Button size="sm" disabled={busy} onClick={start}>
            <Mic className="size-4" aria-hidden="true" /> Enregistrer un mémo
          </Button>}
      {suppression.champ}
      {rows.length === 0
        ? <span className="text-[12px] text-muted-foreground">Aucun mémo.</span>
        : rows.map((m, rang) => (
          <div key={m.id} className="rounded border border-border p-2">
            <div className="flex items-center justify-between gap-2">
              {m.audio_url && <InterventionLecteurSon src={m.audio_url} className="h-8 w-full min-w-0 max-w-[220px]" classeRepli="text-[12px] text-muted-foreground" />}
              {m.audio_reserve && <span className="text-[12px] text-muted-foreground">Enregistrement réservé au bureau</span>}
              {/* P48-01 — le droit servi : la corbeille n'est offerte qu'à qui la route laisse supprimer ce mémo. */}
              {m.peut_supprimer !== false && ecritureOuverte(intervention, 'supprimer_memo') && (
                <button type="button" disabled={busy || suppression.busy} onClick={() => remove(m)}
                  title="Mettre à la corbeille" className={CORBEILLE} aria-label={`Mettre le mémo ${rang + 1} à la corbeille`}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
            {!m.transcrit && <Badge className="mt-1">Non transcrit</Badge>}
            <TexteLibre className="mt-1.5" rows={2} valeur={m.transcript}
              placeholder="Transcription (éditable)" ouvert={ecritureOuverte(intervention, 'modifier_memo')}
              onEnregistrer={(texte) => saveTranscript(m.id, texte)} />
          </div>
        ))}
    </div>
    </ErrorBoundary>
  )
}

// ── F16 — Réserves (punch-list) ──────────────────────────────────────────────
export function ReservesPanel({ intervention, onChanged }) {
  const id = intervention.id
  const enLigne = useEnLigne()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [desc, setDesc] = useState('')
  const [creerTicket, setCreerTicket] = useState(false)
  const [creerSuivi, setCreerSuivi] = useState(false)
  const [echec, setEchec] = useState(null) // AERR78 — illisible ≠ aucun

  const load = useCallback(() => installationsApi.getReserves(id)
    .then((r) => { setRows(r.data || []); setEchec(null) })
    .catch((err) => setEchec(err))
    .finally(() => setLoading(false)), [id])
  useEffect(() => { load() }, [load])
  // La file qui se vide relit la liste : « À envoyer » devient une réserve sans quitter l'écran.
  const { ops } = useSaisiesEnAttente(load)
  const aEnvoyer = enFile(ops, FIELD_OPS.RESERVE, id)

  const add = async () => {
    if (!desc.trim()) return
    setBusy(true)
    try {
      const r = await withOfflineFallback(
        (clientOpId) => installationsApi.ajouterReserve(id, {
          description: desc, creer_ticket: enLigne && creerTicket, creer_suivi: enLigne && creerSuivi,
          client_op_id: clientOpId }),
        FIELD_OPS.RESERVE, { intervention: id, description: desc })
      // La file ne porte que la description : un suivi ou un ticket coché ne partirait pas.
      if (r.queued && (creerTicket || creerSuivi)) toast.error('Le suivi et le ticket n’ont pas été créés : ils demandent du réseau.')
      setDesc(''); setCreerTicket(false); setCreerSuivi(false)
      if (r.queued) toast.success(QUEUED_MSG)
      await load(); onChanged?.()
    } catch (err) { toastErreurNonAffichee(err, 'Ajout impossible.') } finally { setBusy(false) }
  }
  const resolve = async (rid) => {
    setBusy(true)
    try { await suivreEnvoi(() => installationsApi.resoudreReserve(id, { reserve: rid, resolution: '' })); await load(); onChanged?.() }
    catch (err) { toastErreurNonAffichee(err, 'Résolution impossible.') } finally { setBusy(false) }
  }

  // ACHT1528 — une réserve retirée ne compte plus ; elle reste lisible, sans geste.
  const enVigueur = rows.filter((r) => !r.retrait)
  if (loading) return <PanelLoading label="des réserves" />
  if (estRefus(echec)) return <PanelUnavailable label="Réserves non chargées." onRetry={load} />
  return (
    <ErrorBoundary>
    <div className="flex flex-col gap-3 py-2 text-sm">
      {ecritureOuverte(intervention, 'ajouter_reserve') && (
        <div className="flex flex-col gap-2 rounded border border-border p-2">
          <Textarea rows={2} placeholder="Réserve à reprendre (câble manquant, réglage onduleur…)"
            value={desc} onChange={(e) => setDesc(e.target.value)} />
          <label className="flex items-center gap-2 text-[12px]">
            <Checkbox checked={enLigne && creerSuivi} disabled={!enLigne} onCheckedChange={(v) => setCreerSuivi(!!v)} />
            Créer une intervention de suivi
          </label>
          <label className="flex items-center gap-2 text-[12px]">
            <Checkbox checked={enLigne && creerTicket} disabled={!enLigne} onCheckedChange={(v) => setCreerTicket(!!v)} />
            Créer un ticket SAV
          </label>
          {!enLigne && <p className="text-[13px] text-muted-foreground">Le suivi et le ticket demandent du réseau.</p>}
          <Button size="sm" data-aide="geste-signaler-reserve" disabled={busy} onClick={add}>Ajouter la réserve</Button>
        </div>
      )}
      {echec && (
        <div role="status" className="flex flex-col gap-1 rounded border border-border p-2 text-[13px]">
          <span>Réserves déjà enregistrées non affichées ({raisonEchec(echec, 'erreur du serveur')}).</span>
          <Button type="button" variant="outline" className="min-h-[44px] self-start" onClick={() => load()}>Réessayer</Button>
        </div>
      )}
      {aEnvoyer.map((p, rang) => (
        <div key={`a-envoyer-${rang}`} className="flex items-start justify-between gap-2 rounded border border-border p-2">
          <div className="min-w-0 truncate">{p.description}</div>
          <Badge tone="warning">À envoyer</Badge>
        </div>
      ))}
      {!echec && aEnvoyer.length === 0 && enVigueur.length === 0 && <span className="text-[12px] text-muted-foreground">Aucune réserve.</span>}
      {!enLigne && ecritureOuverte(intervention, 'resoudre_reserve') && enVigueur.some((r) => r.statut !== 'resolue') && (
        <DemandeReseau>Résoudre une réserve demande du réseau.</DemandeReseau>)}
      {!echec && [...enVigueur, ...rows.filter((r) => r.retrait)].map((r) => (
          <div key={r.id} className="flex items-start justify-between gap-2 rounded border border-border p-2">
            <div className="min-w-0">
              <div className="truncate">{r.description}</div>
              <div className="text-[12px] text-muted-foreground">
                {r.retrait ? libelleRetrait(r.retrait)
                  : <Badge tone={r.statut === 'resolue' ? 'success' : 'warning'}>{r.statut_display}</Badge>}
                {r.ticket && <span className="ml-1">· Ticket #{r.ticket}</span>}
              </div>
            </div>
            {!r.retrait && r.statut !== 'resolue' && ecritureOuverte(intervention, 'resoudre_reserve') && (
              <Button size="sm" variant="outline" disabled={busy || !enLigne} onClick={() => resolve(r.id)}>Résoudre</Button>)}
          </div>
      ))}
    </div>
    </ErrorBoundary>
  )
}

// ── F17 — Retour d'outillage ─────────────────────────────────────────────────
export function ToolReturnPanel({ intervention, onChanged }) {
  const id = intervention.id
  const enLigne = useEnLigne()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [echec, setEchec] = useState(false)

  const load = useCallback(() => installationsApi.getToolReturn(id)
    .then((r) => { setRows(r.data || []); setEchec(false) })
    .catch(() => setEchec(true)) // AERR78 — illisible ≠ aucun
    .finally(() => setLoading(false)), [id])
  useEffect(() => { load() }, [load])

  const toggle = async (line, rendu) => {
    setBusy(true)
    try { await suivreEnvoi(() => installationsApi.cocherToolReturn(id, { ligne: line, rendu })); await load() }
    catch (err) { toastErreurNonAffichee(err, 'Mise à jour impossible.') } finally { setBusy(false) }
  }
  const confirm = async () => {
    setBusy(true)
    try {
      const r = await suivreEnvoi(() => installationsApi.confirmerToolReturn(id))
      const nr = r.data?.non_rendus ?? []
      if (nr.length) toast.error(`Outils non rendus : ${nr.join(', ')}`)
      else toast.success("Retour d'outillage confirmé.")
      await load(); onChanged?.()
    } catch (err) { toastErreurNonAffichee(err, 'Confirmation impossible.') } finally { setBusy(false) }
  }

  if (loading) return <PanelLoading label="du retour d'outillage" />
  if (echec) return <PanelUnavailable label="Retours d'outils non chargés." onRetry={load} />
  if (rows.length === 0) return <PanelUnavailable label="Aucun outil dans le kit de préparation." />
  const peutCocher = ecritureOuverte(intervention, 'cocher_tool_return')
  return (
    <ErrorBoundary>
    <div className="flex flex-col gap-2 py-2 text-sm">
      {!enLigne && (peutCocher || ecritureOuverte(intervention, 'confirmer_tool_return')) && (
        <DemandeReseau>Noter le retour des outils demande du réseau.</DemandeReseau>)}
      {rows.map((tr) => (
        <label key={tr.id} className="flex items-center gap-2 rounded border border-border p-2">
          {peutCocher && <Checkbox checked={tr.rendu} disabled={busy || !enLigne}
            onCheckedChange={(v) => toggle(tr.id, !!v)} />}
          <Wrench className="size-4 text-muted-foreground" aria-hidden="true" />
          <span className="flex-1">{tr.outil_nom}</span>
          {!tr.rendu && <Badge tone="warning">Non rendu</Badge>}
          {tr.rendu && !peutCocher && <Badge tone="success">Rendu</Badge>}
        </label>
      ))}
      {ecritureOuverte(intervention, 'confirmer_tool_return') && (
        <Button size="sm" disabled={busy || !enLigne} onClick={confirm}>Confirmer le retour</Button>
      )}
    </div>
    </ErrorBoundary>
  )
}

// ── F18 — Consignes de sécurité (sign-off) ───────────────────────────────────
// `onLu` : l'écran hôte lit les mêmes consignes de son côté ; ce que ce panneau a pu lire vaut aussi pour lui.
export function SafetyPanel({ intervention, onChanged, onLu }) {
  const id = intervention.id
  const [data, setData] = useState(null)
  const [copieDu, setCopieDu] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => lireSecurite(id)
    .then((r) => { setData(r.data); setCopieDu(r.copieDu); onLu?.(r.data) })
    // Lecture ratée sans copie : on garde ce qui est à l'écran ; un refus, lui, le retire.
    .catch((err) => { if (estRefus(err)) setData(null) })
    .finally(() => setLoading(false)), [id, onLu])
  useEffect(() => { load() }, [load])
  const { ops } = useSaisiesEnAttente(load)
  const coches = new Map(enFile(ops, FIELD_OPS.COCHER_SAFETY, id).map((p) => [p.cle, !!p.coche]))
  // La case répond au doigt ; seule celle qui part attend, un refus la remet comme avant.
  const [gestes, setGestes] = useState(() => new Map())
  const signature = busy ? 'Envoi…' : 'Signer les consignes'
  const poserGeste = (cle, coche) => setGestes((g) => {
    const suite = new Map(g)
    if (coche === undefined) suite.delete(cle); else suite.set(cle, coche)
    return suite
  })
  // B11 — signature gardée sur le téléphone : faite à l'écran, sans second bouton.
  const signee = useGesteGarde(data, ops, FIELD_OPS.SIGNER_SAFETY, id)
  const items = (data?.items || []).map((it) => {
    if (data.signe) return it
    return { ...it, coche: gestes.get(it.cle) ?? coches.get(it.cle) ?? it.coche }
  })

  const toggle = async (cle, coche) => {
    if (gestes.has(cle)) return
    poserGeste(cle, coche)
    try {
      const r = await withOfflineFallback(
        () => installationsApi.cocherSafety(id, cle, coche),
        FIELD_OPS.COCHER_SAFETY, { intervention: id, cle, coche },
        { refus: { cible: `consigne:${id}:${cle}`, libelle: data?.items?.find((it) => it.cle === cle)?.libelle } })
      if (r.queued) toast.success(QUEUED_MSG)
      await load()
    } catch (err) { toastErreurNonAffichee(err, 'Mise à jour impossible.') } finally { poserGeste(cle) }
  }
  const sign = async () => {
    setBusy(true)
    try {
      // Des cases attendent encore leur envoi : la signature prend la même file et part après elles.
      const r = await withOfflineFallback(
        () => (coches.size ? Promise.reject(new Error('à la suite des cases')) : installationsApi.signerSafety(id)),
        FIELD_OPS.SIGNER_SAFETY, { intervention: id })
      toast.success(r.queued ? QUEUED_MSG : 'Consignes signées.'); await load(); onChanged?.()
    }
    catch (err) { toastEchecSansFile(err, 'Consignes non signées', 'Signature impossible.') } finally { setBusy(false) }
  }

  if (loading) return <PanelLoading label="des consignes de sécurité" />
  if (!data) return <PanelUnavailable label="Consignes indisponibles."
    onRetry={async () => { await load(); onChanged?.() }} />
  const peutCocher = ecritureOuverte(intervention, 'cocher_safety')
  const peutSigner = ecritureOuverte(intervention, 'signer_safety')
  return (
    <ErrorBoundary>
    <div className="flex flex-col gap-2 py-2 text-sm">
      {items.map((it) => (
        <label key={it.cle} className="flex items-center gap-2 rounded border border-border p-2">
          {peutCocher && <Checkbox checked={it.coche} disabled={busy || data.signe || signee.fait} aria-busy={gestes.has(it.cle) || undefined}
            onCheckedChange={(v) => toggle(it.cle, !!v)} />}
          {/* lot 3 (ACHT1407 écart 1) — l'icône garde 16 × 16 quel que soit le texte. */}
          <ShieldCheck className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0">{it.libelle}</span>
          {!peutCocher && <Badge className="ml-auto shrink-0" tone={it.coche ? 'success' : 'warning'}>{it.coche ? 'Coché' : 'Non coché'}</Badge>}
        </label>
      ))}
      {data.signe
        ? <Badge tone="success">Signé par {data.signe_par_nom} le {dateHeureMaroc(data.signe_le)}</Badge>
        : signee.fait
          ? <Badge tone="warning">{signee.aEnvoyer ? 'Signé — à envoyer' : 'Signé'}</Badge>
          : peutSigner
            ? <Button size="sm" disabled={busy || gestes.size > 0 || items.some((it) => !it.coche)} data-aide="geste-signer-securite" onClick={sign}>{signature}</Button>
            : <Badge tone="warning">Consignes non signées</Badge>}
      {/* Sous les cases : son arrivée ne les déplace pas sous le doigt. */}
      {!data.signe && peutCocher && (copieDu || coches.size > 0 || signee.aEnvoyer) && (
        <p role="status" className="rounded border border-border p-2 text-[13px]">
          Sans réseau, les cases cochées{peutSigner && ' et la signature'} sont gardées sur le téléphone et partent au retour du réseau.
        </p>
      )}
    </div>
    </ErrorBoundary>
  )
}

// ── ACSV91 — Fiche d'intervention (relevé du gabarit, saisie par champ typé) ──
export function FichePanel({ intervention, onChanged }) {
  const id = intervention.id
  const enLigne = useEnLigne()
  const [releve, setReleve] = useState(null)
  const [echec, setEchec] = useState(false)
  const [loading, setLoading] = useState(true)
  const [erreurs, setErreurs] = useState({})
  const [brouillons, setBrouillons] = useState({})

  const load = useCallback(() => installationsApi.getFiche(id)
    .then((r) => { setReleve(r.data); setEchec(false) })
    .catch(() => setEchec(true)) // illisible ≠ aucune fiche
    .finally(() => setLoading(false)), [id])
  useEffect(() => { load() }, [load])

  const envoyer = async (v, valeur) => {
    try {
      await suivreEnvoi(() => installationsApi.renseignerFiche(id, v.id, valeur))
      setErreurs((e) => ({ ...e, [v.id]: null }))
      await load()
      setBrouillons((b) => { const { [v.id]: _, ...reste } = b; return reste })
      onChanged?.()
    } catch (err) {
      const message = sansReponse(err)
        ? `Valeur non enregistrée : ${raisonEchec(err)}.`
        : phraseDuRefus(err, 'Enregistrement impossible.')
      setErreurs((e) => ({ ...e, [v.id]: message }))
    }
  }

  if (loading) return <PanelLoading label="de la fiche" />
  if (!releve && echec) return <PanelUnavailable label="Fiche non chargée." onRetry={load} />
  if (!releve?.valeurs?.length) {
    return <PanelUnavailable label="Aucune fiche à remplir pour ce type d'intervention." />
  }
  const peutRemplir = ecritureOuverte(intervention, 'renseigner_fiche')
  const lue = (v) => (v.champ_type === 'case' ? ({ true: 'Oui', false: 'Non' }[v.valeur] ?? '—') : v.valeur || '—')
  return (
    <ErrorBoundary>
    <div className="flex flex-col gap-2 py-2 text-sm" data-aide="geste-remplir-fiche">
      {!enLigne && peutRemplir && <DemandeReseau>Enregistrer la fiche demande du réseau.</DemandeReseau>}
      {releve.valeurs.map((v) => (
        <div key={v.id} className="flex flex-col gap-1 rounded border border-border p-2">
          {!peutRemplir ? (<>
            <span className="text-muted-foreground">{v.champ_libelle}{v.champ_unite ? ` (${v.champ_unite})` : ''}{v.champ_obligatoire ? ' *' : ''}</span>
            <span className="whitespace-pre-wrap break-words">{lue(v)}</span>
          </>) : v.champ_type === 'case' ? (
            <label className="flex items-center gap-2">
              <Checkbox checked={v.valeur === 'true'} onCheckedChange={(c) => envoyer(v, c ? 'true' : 'false')} />
              <span>{v.champ_libelle}{v.champ_obligatoire ? ' *' : ''}</span>
            </label>
          ) : (
            <label className="flex flex-col gap-1">
              <span>{v.champ_libelle}{v.champ_unite ? ` (${v.champ_unite})` : ''}{v.champ_obligatoire ? ' *' : ''}</span>
              <Input value={brouillons[v.id] ?? v.valeur ?? ''} readOnly={!!v.valeur?.includes?.(MENTION_MONTANT)}
                     inputMode={v.champ_type === 'texte' ? undefined : 'decimal'}
                     onChange={(e) => setBrouillons((b) => ({ ...b, [v.id]: e.target.value }))}
                     onBlur={() => brouillons[v.id] !== undefined && brouillons[v.id] !== (v.valeur ?? '') && envoyer(v, brouillons[v.id])} />
              {v.valeur?.includes?.(MENTION_MONTANT) && <span className="text-[13px] text-muted-foreground">{PHRASE_MONTANT}</span>}
            </label>
          )}
          {erreurs[v.id] && <p role="alert" className="text-[12px] text-destructive">{erreurs[v.id]}</p>}
        </div>
      ))}
    </div>
    </ErrorBoundary>
  )
}

// ── F19 — Compte-rendu PDF (client-facing) ───────────────────────────────────
export function CompteRenduButton({ intervention }) {
  const url = installationsApi.compteRenduUrl(intervention.id)
  return (
    <Button size="sm" variant="outline" asChild>
      <a href={url} target="_blank" rel="noreferrer">
        <FileText className="size-4" aria-hidden="true" /> Compte-rendu PDF
      </a>
    </Button>
  )
}

// ── F23 — Code/QR de l'intervention ──────────────────────────────────────────
export function CodePanel({ intervention }) {
  const id = intervention.id
  const [data, setData] = useState(null)
  useEffect(() => {
    installationsApi.getCode(id).then((r) => setData(r.data)).catch(() => setData(null))
  }, [id])
  if (!data) return null
  // VX201 — le SVG est sûr aujourd'hui (généré côté serveur), mais sans garde
  // contre une régression future de la source : renderTrustedSvg refuse tout
  // balisage suspect (<script>, on*=, javascript:) et rend `null` (aucun HTML
  // injecté) plutôt que d'afficher un SVG non fiable.
  const svgProps = renderTrustedSvg(data.qr_svg)
  return (
    <div className="flex flex-col items-center gap-1 py-2 text-sm">
      <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
        <QrCode className="size-4" aria-hidden="true" /> Code de l'intervention
      </span>
      {svgProps && <div className="w-32" dangerouslySetInnerHTML={svgProps} />}
      <code className="text-[11px] text-muted-foreground">{data.token}</code>
    </div>
  )
}

// K5c — un geste sans file d'attente le dit AVANT qu'on le tente.
function DemandeReseau({ children }) {
  return <p role="status" className="text-[13px] text-muted-foreground">{children}</p>
}

function PanelLoading({ label }) {
  return (
    <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
      <Spinner className="size-4" /> Chargement {label}…
    </p>
  )
}

function PanelUnavailable({ label, onRetry }) {
  if (!onRetry) return <p className="py-4 text-sm text-muted-foreground">{label}</p>
  return (
    <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
      {label} <Button size="sm" variant="outline" onClick={() => onRetry()}>Réessayer</Button>
    </p>
  )
}
