// VT5 — Écran visite terrain (mobile-first) : wizard par catégorie (toiture →
// tableau → local onduleur → cheminement [optionnel] → général), tuiles photo
// par slot avec état serveur (manquant/ok/à refaire + motif), capture via
// CameraCapture (PWA), texte-guide par slot, barre de progression PHOTOS
// dérivée des champs serveur (`progressionPhotos`, jamais la décision
// « complet » elle-même — toujours `completude.complet`, serveur).
//
// VT6 ajoute le formulaire de mesures par catégorie (VisiteMesuresForm).
// VT7 ajoute le panneau client+devis (VisiteClientDevisPanel).
// VISITE-QUALIF ajoute la qualification client à un tap juste avant
// « Terminer la visite » (VisiteQualificationForm) : son propre POST, jamais
// fusionné dans terminer/. Le compte-rendu vers l'historique du lead part AU
// MOMENT de « Terminer » — une qualification enregistrée après coup n'y
// serait plus. AVIS22 : « Terminer » ne vit plus que sur la page « Vérifier
// avant de terminer » (GOV.UK), qui DIT l'absence de qualification et
// propose « Terminer sans qualification » d'un clic assumé.
//
// AVIS22 — barre basse pilotée par le statut (En route → Arrivé → Vérifier et
// terminer, ServiceTitan Field), en-tête compact (client, créneau, statut,
// complétude %) et boutons rapides Appeler / Itinéraire / WhatsApp.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle, Camera, CheckCircle2, Clock, MessageCircle, Navigation, Phone,
} from 'lucide-react'
import visitesApi from '../../api/visitesApi'
import useRepere from '../../features/onboarding/priseEnMain/useRepere'
import {
  envoyerPhotoVisite, enregistrerRetourTerrain, installerVidageAuPremierPlan,
  terminerVisite as terminerVisiteFile, EtatSynchro, pointerJalon, positionAppareil,
  lireBrouillon, ecrireBrouillon, effacerBrouillon, lireVisiteAvecCopie,
} from '../../features/visites/visitesOffline'
import PageHeader from '../../components/layout/PageHeader'
import EtatFileVisites from '../../features/visites/EtatFileVisites'
import CameraCapture from '../../features/pwa/CameraCapture'
import { cadragePourEmplacement, emplacementSuivantManquant } from '../../features/visites/cadragePhoto'
import {
  Button, Card, Spinner, Badge, ChecklistProgress, Label, Textarea,
  Tabs, TabsList, TabsTrigger, TabsContent,
} from '../../ui'
import { toast, useConfirmDialog } from '../../ui/confirm'
import {
  trierCategories, progressionPhotos, titreVisite, estVisitePointEau, estVisiteCi,
  ETAT_SLOT_LABEL, ETAT_SLOT_TONE, STATUT_VISITE_LABEL,
  libelleCreneau, libelleRetard, etapeTerrain, ligneQualification, geoUrl, mapsUrl,
  finCreneau, heureServeur, schemaMesures, valeurReleve, trierParHeure,
  libellesServis, estMasque, formDepuisValeurs,
} from './visiteHelpers'
import VisiteMesuresForm from './VisiteMesuresForm'
import VisiteClientDevisPanel from './VisiteClientDevisPanel'
import VisiteHistoriquePanel from './VisiteHistoriquePanel'
import VisiteQualificationForm from './VisiteQualificationForm'
import SignatureClientBloc from './SignatureClientBloc'
import MessageVisiteDialog from '../../features/crm/relances/MessageVisiteDialog'
import PreVisitePanel from './PreVisitePanel'
import DevisFinalPropose from '../../features/visites/DevisFinalPropose'
import { PhotoAnnotee, PhotoAnnotationEditeur } from './PhotoAnnotation'
import { openPdfBlob, openPdfInGesture } from '../../utils/pdfBlob'
import { frenchError } from '../../lib/frenchError'

// AVIS55 — sur mobile (≤ 768 px) la barre d'onglets de l'appli (`.bottom-tabbar`,
// ~53 px + zone de sécurité iOS) occupe le bas de l'écran : les barres d'actions
// de la visite se posent AU-DESSUS (z-index seul n'y suffit pas : le toucher
// partait vers « Ma journée »). Le jeton `--tabbar-h` prime s'il est posé.
const STATUTS_CLOS_VISITE = ['terminee', 'validee']
const DECALAGE_TABBAR = 'max-[768px]:bottom-[calc(var(--tabbar-h,53px)+env(safe-area-inset-bottom,0px))]'

// P-1 — une saisie que le serveur dit avoir ignorée (`champs_ignores`) n'est
// jamais annoncée « Envoyé ».
const estIgnore = (data, prefixe) => (data?.champs_ignores ?? [])
  .some((c) => String(c?.champ ?? '').startsWith(prefixe))
const lignesHors = (saisi, servi) => {
  const connues = new Set((servi ?? '').split('\n').map((l) => l.trim()))
  return (saisi ?? '').split('\n').map((l) => l.trim()).filter((l) => l && !connues.has(l))
}

// Une tuile photo — état/motif/guide TOUJOURS tels que renvoyés par le
// serveur, jamais reformulés ici (RÈGLE fondateur : erreurs/motifs = texte
// serveur exact).
// AVPH1 — `ouvert`/`setOuvert` tenus par la page (passage automatique à
// l'emplacement suivant manquant) ; `suivant` = son libellé ou `null`.
function SlotTile({
  visiteId, slot, onChanged, ouvert, setOuvert, suivant, onSuivante, lectureSeule = false,
}) {
  // AVIS44 — photo ouverte dans l'éditeur d'annotation (couche à part).
  const [annotee, setAnnotee] = useState(null)
  // AVIS21 — un état PAR PHOTO prise dans cette tuile (texte + icône) :
  // `{cle, etat, clientOpId, file, geo}` ; jamais un chargeur bloquant — on
  // peut reprendre une photo pendant que la précédente part.
  const [envois, setEnvois] = useState([])
  const compteur = useRef(0)
  const { confirmDelete } = useConfirmDialog()
  // AVIS24 / AVIS61 — calque « avant » : la photo du MÊME emplacement à la visite
  // précédente du lead (servie par l'agrégat), et seulement quand la caméra
  // en direct existe sur l'appareil. Aucune visite précédente ⇒ aucun calque.
  const [calqueVisible, setCalqueVisible] = useState(true)
  const precedente = slot.photo_precedente ?? null
  const cameraDirecte = typeof navigator !== 'undefined'
    && typeof navigator.mediaDevices?.getUserMedia === 'function'
  const calque = precedente?.url && cameraDirecte ? precedente : null

  const majEnvoi = (cle, patch) => setEnvois((liste) => liste.map(
    (e) => (e.cle === cle ? { ...e, ...patch } : e)))

  // VTA10 — passe par le BRANCHEMENT offline de la plateforme : compression
  // (VX77) puis envoi en ligne ; sur panne RÉSEAU la photo rejoint l'UNIQUE
  // file binaire et l'utilisateur le voit (état sous la tuile).
  const envoyer = async (cle, file, geo) => {
    majEnvoi(cle, { etat: 'envoi', clientOpId: null })
    try {
      const res = await envoyerPhotoVisite(visiteId, {
        slotCode: slot.code,
        fichier: file,
        gpsLat: geo?.latitude,
        gpsLng: geo?.longitude,
      })
      if (res.queued) {
        majEnvoi(cle, { etat: 'appareil', clientOpId: res.clientOpId })
      } else {
        majEnvoi(cle, { etat: 'envoye' })
        // AVIS57 — l'agrégat rendu par `POST …/photos/` est appliqué tel quel
        // (état et compteur à jour sans relecture, qui échoue en réseau lent).
        onChanged(res.data?.data)
      }
    } catch (err) {
      majEnvoi(cle, { etat: 'echec' })
      // File pleine / stockage saturé : message explicite, jamais un échec
      // muet (OutboxQuotaError porte déjà son texte français).
      toast.error(err?.quota
        ? err.message
        : `Envoi de la photo « ${slot.libelle} » impossible.`)
    }
  }

  const capturer = (file, geo) => {
    compteur.current += 1
    const cle = compteur.current
    setEnvois((liste) => [...liste, { cle, etat: 'envoi', clientOpId: null, file, geo }])
    return envoyer(cle, file, geo)
  }

  const supprimer = async (mediaId, filename, p) => {
    // AERR106 — suppression DÉFINITIVE côté serveur : confirmation nommée
    // (pas d'« Annuler » différé : suppression dure).
    const ok = await confirmDelete({
      title: `Supprimer la photo « ${filename} » (${slot.libelle}) ?`,
      description: (
        <span className="flex items-center gap-3">
          {p && (
            <PhotoAnnotee
              photo={p}
              alt={`Photo — ${slot.libelle}`}
              className="h-16 w-auto max-w-32 rounded-md border border-border"
            />
          )}
          <span>{slot.libelle} — elle ne pourra pas être récupérée.</span>
        </span>
      ),
      confirmLabel: 'Supprimer',
      cancelLabel: 'Garder',
    })
    if (!ok) return
    try {
      await visitesApi.deleteVisitePhoto(visiteId, mediaId)
      onChanged()
    } catch {
      toast.error('Suppression de la photo impossible.')
    }
  }

  // T14 — cases en pointillés : ce qu'il reste à prendre (jamais en lecture seule ni caméra ouverte).
  const casesVides = lectureSeule || ouvert
    ? 0
    : Math.max(0, Math.max(slot.min_photos || 1, 1) - photosTerrain(slot))

  return (
    <Card className="p-3" data-testid={`visite-slot-${slot.code}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {slot.libelle}
          </p>
          {slot.guide && <p className="text-xs text-muted-foreground">{slot.guide}</p>}
          {slot.min_photos > 1 && (
            <p className="text-xs font-medium" data-testid={`slot-demande-${slot.code}`}>
              {slot.min_photos} photos demandées — {photosTerrain(slot) > slot.min_photos ? `${photosTerrain(slot)} prises` : `${photosTerrain(slot)}/${slot.min_photos}`}
            </p>
          )}
        </div>
        <Badge tone={ETAT_SLOT_TONE[slot.etat] ?? 'neutral'} className="shrink-0">
          {/* AVIS325 — un emplacement non requis encore vide est « Facultatif », jamais « Manquant ». */}
          {!slot.requis && slot.etat === 'manquant' ? 'Facultatif' : (ETAT_SLOT_LABEL[slot.etat] ?? slot.etat)}
        </Badge>
      </div>

      {slot.etat === 'a_refaire' && slot.photos.some((p) => p.a_refaire) && (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {slot.photos.find((p) => p.a_refaire)?.motif_refaire}
        </p>
      )}

      {/* T14 (K8) — la grille montre aussi ce qui MANQUE : une case en pointillés par photo encore
          demandée (au moins une sur un emplacement vide). La première est le bouton « Ajouter une
          photo » ; « Supprimer » a quitté la liste, il vit dans la photo ouverte. */}
      {(slot.photos.length > 0 || casesVides > 0) && (
        <div className="mt-2 grid grid-cols-2 gap-2" aria-label={`Photos — ${slot.libelle}`}>
          {slot.photos.map((p, rangPhoto) => (
            <div key={p.id} className="flex flex-col items-center gap-1">
              {/* AVIS44 — toucher la vignette ouvre l'annotation ; la vignette
                  garde le cadrage de la photo pour que la couche tombe juste. */}
              <button
                type="button"
                aria-label={lectureSeule ? `Voir la photo ${p.filename}` : `Annoter la photo ${p.filename}`}
                className="relative block min-h-16 w-full rounded-md"
                onClick={() => setAnnotee(p)}
              >
                {/* T18 (K8) — plusieurs photos d'un même emplacement : un numéro pour en parler
                    (« supprime la 3 ») ; l'ordre est celui de la prise. */}
                {slot.photos.length > 1 && (
                  <span
                    aria-hidden="true" data-testid={`photo-numero-${p.id}`}
                    className="absolute left-1 top-1 z-10 flex size-7 items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background"
                  >
                    {rangPhoto + 1}
                  </span>
                )}
                <PhotoAnnotee
                  photo={p} bloc
                  className="h-auto w-full rounded-md border border-border"
                />
              </button>
              {/* AVIS150 — envoyée par le client (pré-visite) : ne remplit pas l'emplacement. */}
              {p.provenance === 'client' && (
                <span className="rounded bg-foreground/75 px-1 text-center text-[10px] text-background">Client</span>
              )}
            </div>
          ))}
          {Array.from({ length: casesVides }, (_, i) => (i === 0 ? (
            <button
              key="vide-0" type="button" data-testid={`slot-case-vide-${slot.code}`}
              className="flex aspect-[4/3] min-h-16 w-full flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-border bg-muted/40 text-xs font-medium text-muted-foreground"
              onClick={() => setOuvert(true)}
            >
              <Camera size={22} aria-hidden="true" />
              Ajouter une photo
            </button>
          ) : (
            <div
              key={`vide-${i}`} aria-hidden="true"
              className="flex aspect-[4/3] w-full items-center justify-center rounded-md border-2 border-dashed border-border bg-muted/20 text-muted-foreground/60"
            >
              <Camera size={22} />
            </div>
          )))}
        </div>
      )}

      {slot.photos.length > 0 && !lectureSeule && (
        <p className="mt-1 text-xs text-muted-foreground">
          Touchez une photo pour l’annoter ou la supprimer.
        </p>
      )}

      {annotee && (
        <PhotoAnnotationEditeur
          visiteId={visiteId}
          photo={annotee}
          titre={slot.libelle}
          lectureSeule={lectureSeule}
          onFermer={() => setAnnotee(null)}
          onEnregistre={() => { setAnnotee(null); onChanged() }}
          onSupprimer={lectureSeule ? undefined : () => {
            const p = annotee
            setAnnotee(null)
            supprimer(p.id, p.filename, p)
          }}
        />
      )}

      {envois.length > 0 && (
        <ul className="mt-2 space-y-1" aria-label={`Envois — ${slot.libelle}`}>
          {envois.map((e, i) => (
            <li key={e.cle}>
              <EtatSynchro
                libelle={`Photo ${i + 1}`}
                etat={e.etat}
                clientOpId={e.etat === 'appareil' ? e.clientOpId : null}
                onReessayer={e.clientOpId ? undefined : () => envoyer(e.cle, e.file, e.geo)}
              />
            </li>
          ))}
        </ul>
      )}

      {/* AVIS326 (T2) — visite terminée : aucun moyen d'ajouter une photo, même caméra restée ouverte. */}
      {ouvert && !lectureSeule ? (
        <div className="mt-2">
          {/* AVIS24 / AVIS61 — photo avant / après : la photo du même emplacement à la
              visite PRÉCÉDENTE du lead (`slot.photo_precedente`) en calque
              transparent au-dessus du flux caméra (même cadrage) ; jamais une
              photo de la visite en cours. Calque seulement avec la caméra en
              direct (le repli fichier n'a pas de flux à recouvrir), jamais
              cliquable, masquable. */}
          <div className="relative">
            <CameraCapture
              multiple
              filename={`${slot.code}.jpg`}
              onCapture={capturer}
              onClose={() => setOuvert(false)}
              cadrage={[slot.libelle, slot.guide || cadragePourEmplacement(slot.code)].filter(Boolean).join(' — ')}
              suivant={suivant}
              onSuivante={onSuivante}
              gardeDirecte
              pleinEcran={!calque}
              pellicule={false}
            />
            {calque && calqueVisible && (
              <img
                src={calque.url}
                alt=""
                aria-hidden="true"
                data-testid="calque-photo-precedente"
                className="pointer-events-none absolute inset-x-0 top-0 aspect-video w-full rounded-xl object-cover opacity-40"
              />
            )}
          </div>
          {calque && (
            <Button
              type="button" variant="outline" className="mt-2 min-h-12"
              aria-pressed={calqueVisible}
              onClick={() => setCalqueVisible((v) => !v)}
            >
              {calqueVisible ? 'Masquer la photo précédente' : 'Afficher la photo précédente'}
            </Button>
          )}
        </div>
      ) : !lectureSeule && casesVides === 0 && (
        <Button
          type="button" variant="outline" className="mt-2 min-h-12 w-full"
          onClick={() => setOuvert(true)}
        >
          Ajouter une photo
        </Button>
      )}
    </Card>
  )
}

// AVIS326 — une valeur saisie, lisible (« 10 m », « 20° », « Sud », « Oui ») ;
// vide → « — ». Les champs de type pièce/liste ne sont pas relus ligne à ligne.
function lignesValeurs(c, visite) {
  const valeurs = visite.mesures?.[c.categorie] ?? {}
  const schema = schemaMesures(c.categorie, visite.gabarit)
  const form = formDepuisValeurs(schema, valeurs)
  // AVIS53 — le libellé SERVI (checklist[].champs[]) prime : Vérifier dit le même nom que
  // le formulaire et la liste « Il manque encore ».
  const servis = libellesServis(c)
  // AVIS328 (T2) — un champ masqué (« pas de pompe ») n'est pas relu ; la question Oui/Non l'est.
  return schema
    .filter((ch) => ['number', 'text', 'bool', 'select', 'tribool'].includes(ch.type) && !estMasque(ch, form))
    .map((ch) => {
      const v = valeurs[ch.key]
      let texte
      if (v === null || v === undefined || v === '') texte = '—'
      else if (ch.type === 'bool' || ch.type === 'tribool') texte = (v === true || v === 'oui') ? 'Oui' : 'Non'
      else if (ch.type === 'select') texte = ch.options?.find((o) => o.value === v)?.label ?? String(v)
      else {
        // T5/V4 (AVIS53) — un libellé SERVI qui porte déjà l'unité « (…) » ne la répète pas collée à la valeur.
        const libelle0 = servis[ch.key]
        // T9 — seulement si la parenthèse finale EST l'unité du champ : « Niveau statique
        // (pompe arrêtée) » n'en porte pas, sa valeur garde donc « m ».
        const uniteDansLibelle = Boolean(libelle0) && Boolean(ch.unite)
          && libelle0.trim().endsWith(`(${ch.unite})`)
        texte = uniteDansLibelle
          ? valeurReleve(v, '')
          : valeurReleve(v, ch.unite === '°' ? '' : ch.unite) + (ch.unite === '°' ? '°' : '')
      }
      const libelle = servis[ch.key] ?? ch.label
      return { cle: ch.key, texte: `${libelle} : ${texte}` }
    })
}

const PHRASE_CORRECTION = 'Pour corriger, le bureau d’études doit vous renvoyer la visite.'

// T5/V1 (AVIS57/AVIS150) — les compteurs d'avancement ne comptent que les photos du
// TERRAIN : celle du client (pré-visite) est montrée mais ne remplit pas l'emplacement.
function photosTerrain(slot) {
  return (slot.photos ?? []).filter((p) => p.provenance !== 'client').length
}

// AVIS325 — avancement d'une section, DÉRIVÉ des valeurs servies : points =
// emplacements requis + mesures renseignées + mesures manquantes ; faits =
// T15 — manquants SERVEUR rangés par section, dans l'ordre des sections de la visite ;
// un manquant d'une section inconnue garde sa place sous « Autres ».
function groupesManquants(manquants, categories) {
  const groupes = categories
    .map((c) => ({ cle: c.categorie, libelle: c.libelle, items: manquants.filter((m) => m.categorie === c.categorie) }))
  const connus = new Set(categories.map((c) => c.categorie))
  groupes.push({ cle: 'autres', libelle: 'Autres', items: manquants.filter((m) => !connus.has(m.categorie)) })
  return groupes.filter((g) => g.items.length > 0)
}

// points − manquants SERVEUR de la catégorie. « ✓ » quand le serveur n'en liste aucun.
function avancementSection(c, visite) {
  const manquants = (visite.completude?.manquants ?? []).filter((m) => m.categorie === c.categorie)
  // T5/V1 — un emplacement requis que seule une photo du client « remplit » n'est pas fait.
  const clientSeul = c.slots.filter((sl) => sl.requis && (sl.photos ?? []).some((p) => p.provenance === 'client')
    && photosTerrain(sl) < Math.max(sl.min_photos ?? 1, 1)).length
  if (manquants.length === 0 && clientSeul === 0) return '✓'
  const vides = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0)
  const renseignees = Object.values(visite.mesures?.[c.categorie] ?? {}).filter((v) => !vides(v)).length
  const total = c.slots.filter((sl) => sl.requis).length
    + renseignees + manquants.filter((m) => m.type === 'mesure').length
  const absents = manquants.length + clientSeul
  return `${Math.max(total - absents, 0)}/${Math.max(total, absents)}`
}

// AVIS324 — les liens servis par `liens` (lead, fiche client, devis) ; un lien
// absent n'est pas affiché (le serveur ne sert pas `devis` sans droit).
function LiensVisite({ liens, lead }) {
  const idLead = liens?.lead?.id ?? lead
  const devis = Array.isArray(liens?.devis) ? liens.devis : []
  if (!liens || (!idLead && !liens.client && devis.length === 0)) return null
  const lien = 'inline-flex min-h-12 items-center rounded-full border border-border bg-card px-4 text-sm font-medium text-foreground'
  return (
    <p className="mb-3 flex flex-wrap gap-2" data-testid="visite-liens">
      {idLead && <Link className={lien} to={`/crm/leads/${idLead}`}>Lead</Link>}
      {liens.client?.id && <Link className={lien} to={`/crm?id=${liens.client.id}`}>Fiche client</Link>}
      {devis.map((d) => (
        <Link key={d.id} className={lien} to={`/ventes/devis?devis=${d.id}`}>
          {devis.length > 1 ? `Devis ${d.reference}` : 'Devis'}
        </Link>
      ))}
    </p>
  )
}

// AVIS326 — « Visite suivante » change seulement l'id de l'URL : la clé remonte
// tout l'état (retour terrain, onglet, fin de visite) au lieu de le garder d'une visite à l'autre.
export default function VisiteWizardPage() {
  const { id } = useParams()
  return <VisiteWizard key={id} />
}

function VisiteWizard() {
  const { id } = useParams()
  const navigate = useNavigate()
  const poser = useRepere()
  const [visite, setVisite] = useState(null)
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState(null)
  const [terminant, setTerminant] = useState(false)
  // AVIS22 — page « Vérifier avant de terminer » ouverte ; jalons pointés
  // hors réseau (`{route, arrivee}` = clé de l'op en file) ; jalon en vol.
  const [verifier, setVerifier] = useState(false)
  // T11 (K8) — Vérifier s'ouvre EN HAUT : la page héritait du défilement de la visite et
  // montrait le bas de la liste, sans l'encadré « Il manque encore ».
  useEffect(() => {
    if (verifier) document.getElementById('visite-verifier-titre')?.scrollIntoView?.({ block: 'start' })
  }, [verifier])
  const [jalonsLocaux, setJalonsLocaux] = useState({})
  const [jalonEnVol, setJalonEnVol] = useState(false)
  const [categorieActive, setCategorieActive] = useState(null)
  // AVPH1 — emplacement photo dont la caméra est ouverte (un seul à la fois).
  const [slotOuvert, setSlotOuvert] = useState(null)
  // ACVI55 — saisie locale : un rechargement (photo, mesures) ne l'écrase pas.
  const [retour, setRetour] = useState(null)
  // AERR107 — une RELECTURE ratée (visite déjà là) n'est qu'un avis : l'écran
  // et la saisie locale restent ; « introuvable » = premier chargement raté.
  // AVIS342 — `'reseau'` (aucune réponse : la visite gardée sur l'appareil est affichée, ce n'est pas
  // une panne) ou `'echec'` (le serveur a refusé la relecture).
  const [pasAJour, setPasAJour] = useState(false)
  const visiteRef = useRef(null)
  // AVIS20 — « Terminer » mis en file hors réseau : clé de l'op (la visite est
  // terminée SUR L'APPAREIL ; le serveur l'appliquera au rejeu).
  const [termineeEnFile, setTermineeEnFile] = useState(null)
  const [qualifEnFile, setQualifEnFile] = useState(null)
  // AVIS21 — état de synchro du retour terrain et de la qualification.
  const [retourSynchro, setRetourSynchro] = useState(null)
  const [qualifSynchro, setQualifSynchro] = useState(null)
  // AVIS56 (D-VIS-3) — type du message client ouvert (null = dialogue fermé).
  const [messageType, setMessageType] = useState(null)
  // AVIS326 — écran de fin après « Terminer » réussi en ligne : `{suivante}`
  // (visite suivante de la journée ou null).
  const [fin, setFin] = useState(null)

  const recharger = useCallback(() => {
    lireVisiteAvecCopie(id)
      .then((res) => {
        visiteRef.current = res.data
        // Finale L5 (C2) — sans réseau, la copie gardée sur l'appareil s'ouvre et le dit.
        setPasAJour(res.depuisCopie === true && 'reseau')
        setErreur(null)
        setVisite(res.data)
        // AVIS71 — un texte tapé puis l'appli fermée avant l'envoi revient.
        const brouillon = lireBrouillon(`retour:${id}`)
        const serveur = res.data.retour_terrain ?? ''
        setRetour((prev) => prev ?? brouillon ?? serveur)
        if (brouillon != null && brouillon !== serveur) {
          setRetourSynchro((prev) => prev ?? { etat: 'appareil' })
        }
        setCategorieActive((prev) => prev ?? trierCategories(res.data.checklist)[0]?.categorie)
      })
      .catch((err) => {
        if (visiteRef.current) setPasAJour(err?.response ? 'echec' : 'reseau')
        else setErreur('Visite introuvable ou inaccessible.')
      })
      .finally(() => setLoading(false))
  }, [id])

  useEffect(() => { recharger() }, [recharger])

  // AVIS57 — un agrégat complet rendu par le serveur remplace l'état ; sinon
  // (suppression, réponse sans forme d'agrégat) on relit.
  const appliquerAgregat = useCallback((data) => {
    if (data && Array.isArray(data.checklist)) {
      visiteRef.current = data
      setPasAJour(false)
      setVisite(data)
    } else {
      recharger()
    }
  }, [recharger])

  // AVIS20 — la file se vide au retour au premier plan / du réseau.
  useEffect(() => installerVidageAuPremierPlan(), [])

  // AVIS20 — hors réseau, le retour terrain part en file (même ordre que les
  // autres gestes) ; l'écran garde le texte tapé.
  const enregistrerRetour = async () => {
    if ((retour ?? '') === (visite.retour_terrain ?? '')) return
    setRetourSynchro({ etat: 'envoi' })
    try {
      const res = await enregistrerRetourTerrain(id, retour)
      effacerBrouillon(`retour:${id}`) // envoyé ou en file (IndexedDB) ; remis si ignoré
      if (res.queued) {
        setRetourSynchro({ clientOpId: res.clientOpId })
        setVisite((v) => ({ ...v, retour_terrain: retour }))
      } else {
        const servi = res.data.retour_terrain ?? ''
        // Le champ montre ce qui est enregistré : le texte du bureau, puis le sien.
        const montrerServi = () => {
          setRetour((prev) => (prev === retour ? servi : prev))
          setVisite((v) => ({ ...v, retour_terrain: servi }))
        }
        if (!estIgnore(res.data, 'retour_terrain')) {
          setRetourSynchro({ etat: 'envoye' })
          montrerServi()
        } else if (lignesHors(retour, servi).length === 0) {
          // Il effaçait la part réservée au bureau : elle reste, rien de tapé n'est perdu.
          setRetourSynchro(null)
          montrerServi()
          toast.info('Le texte du bureau porte un montant : il reste. Ajoutez votre retour à la suite.')
        } else {
          ecrireBrouillon(`retour:${id}`, retour)
          throw new Error('retour terrain ignoré')
        }
      }
    } catch (err) {
      setRetourSynchro({ etat: 'echec' })
      throw err
    }
  }

  // AVIS22 — jalons pointés depuis la barre basse (GPS si l'appareil le
  // donne ; hors réseau : en file, l'écran avance sans inventer d'heure).
  const progresser = async (etape) => {
    setJalonEnVol(true)
    try {
      const gps = await positionAppareil()
      const res = await pointerJalon(id, etape === 'route' ? 'demarrer_route' : 'arriver', gps)
      if (res.queued) {
        setJalonsLocaux((j) => ({ ...j, [etape]: res.clientOpId }))
      } else if (res.data) {
        setVisite(res.data)
      }
    } catch {
      toast.error(etape === 'route'
        ? 'Impossible d’enregistrer le départ.'
        : 'Impossible d’enregistrer l’arrivée.')
    } finally {
      setJalonEnVol(false)
    }
  }

  // AVPH1 — « Suivante » de la caméra : ouvre l'emplacement suivant manquant
  // (onglet compris) et l'amène à l'écran ; aucun ⇒ la caméra se ferme.
  const ouvrirEmplacement = (prochain) => {
    if (!prochain) { setSlotOuvert(null); return }
    setCategorieActive(prochain.categorie)
    setSlotOuvert(prochain.code)
    window.requestAnimationFrame?.(() => {
      document.querySelector(`[data-testid="visite-slot-${prochain.code}"]`)
        ?.scrollIntoView?.({ block: 'start' })
    })
  }

  // AVIS325 — un manquant touché ouvre sa section et fait défiler jusqu'à l'élément.
  const aller = (m) => {
    if (m.categorie) setCategorieActive(m.categorie)
    window.requestAnimationFrame?.(() => {
      const cible = (m.type === 'mesure' && document.getElementById(`visite-mesure-${m.categorie}-${m.code}`))
        || document.querySelector(`[data-testid="visite-slot-${m.code}"]`)
        || document.getElementById('visite-sections')
      cible?.scrollIntoView?.({ block: 'center' })
    })
  }

  // AVIS22 — « Modifier » de la page Vérifier : retour sur la section visée.
  const modifier = (cible) => {
    setVerifier(false)
    if (cible && cible.startsWith('categorie:')) {
      setCategorieActive(cible.slice('categorie:'.length))
    }
    const idCible = cible?.startsWith('categorie:') ? 'visite-sections' : cible
    window.requestAnimationFrame?.(() => {
      document.getElementById(idCible)?.scrollIntoView?.({ block: 'start' })
    })
  }

  // AVIS22 — « Terminer » n'existe que sur la page Vérifier : la
  // qualification manquante y est DITE (le bouton devient « Terminer sans
  // qualification »), plus de premier clic qui ne fait rien.
  const terminer = async () => {
    setTerminant(true)
    try {
      await enregistrerRetour()
      // A3-08 — l'exemple ne passe jamais par la file hors ligne : rien n'en partirait.
      const res = visite.exemple ? await visitesApi.terminerVisite(id) : await terminerVisiteFile(id)
      if (res.queued) {
        setTermineeEnFile(res.clientOpId)
        toast.success('Visite terminée sur l’appareil — elle partira au bureau d’études au retour du réseau.')
      } else {
        // AVIS326 — l'agrégat est RELU : `modifiable: false` vient du serveur,
        // plus aucun « Enregistrer » qui répondrait 400.
        let relue = null
        try { relue = (await visitesApi.getVisite(id)).data } catch { relue = null }
        const finale = relue ?? { ...res.data, modifiable: false }
        visiteRef.current = finale
        setVisite(finale)
        setVerifier(false)
        setSlotOuvert(null)
        setFin({ suivante: visite.exemple ? null : await visiteSuivante() })
      }
    } catch (err) {
      const data = err?.response?.data
      if (data?.manquants) {
        toast.error(data.message || 'Il manque encore des éléments.')
      } else {
        toast.error('Impossible de terminer la visite.')
      }
      recharger()
    } finally {
      setTerminant(false)
    }
  }

  // AVIS326 — la visite suivante de la journée (première non terminée, par heure).
  const visiteSuivante = async () => {
    try {
      const res = await visitesApi.getMaJournee()
      const prochaine = trierParHeure(res?.data?.visites ?? []).find(
        (v) => String(v.id) !== String(id) && !['terminee', 'validee', 'annulee'].includes(v.statut))
      return prochaine ?? null
    } catch {
      return null
    }
  }

  // AVIS31 — compte rendu PDF (sans prix) : onglet ouvert DANS le geste
  // (Safari iOS bloque un window.open après un await), puis le blob y est livré.
  const ouvrirCompteRendu = async () => {
    const nomFichier = `compte-rendu-visite-${id}.pdf`
    const enAttente = openPdfInGesture()
    try {
      const res = await visitesApi.getCompteRenduPdf(id)
      if (!enAttente.deliver(res.data, nomFichier)) openPdfBlob(res.data, nomFichier)
    } catch (err) {
      try { enAttente.win?.close() } catch { console.warn('VisiteWizardPage (ouvrirCompteRendu) : fenêtre déjà fermée') }
      toast.error(frenchError(err, 'Compte rendu indisponible — réessayez.'))
    }
  }

  if (loading) return <div className="page"><Spinner /></div>
  if (!visite) return <div className="page"><p role="alert" className="text-sm text-destructive">{erreur}</p></div>

  const categories = trierCategories(visite.checklist)
  const { done, total } = progressionPhotos(visite.checklist)
  // AVIS326 — une visite terminée est en lecture seule même si le serveur dit encore modifiable.
  const lectureSeule = !visite.modifiable || visite.statut === 'terminee'
  const etape = termineeEnFile ? null : etapeTerrain(visite, jalonsLocaux)
  const complet = !!visite.completude?.complet
  const manquants = visite.completude?.manquants ?? []
  const qualifiee = !!(visite.qualification || qualifEnFile)
  const pourcent = visite.completude?.pourcent
  const titre = titreVisite(visite)
  const nomClient = visite.client_panel?.lead_nom || visite.liens?.lead?.nom || ''
  const cp = visite.client_panel ?? {}
  const tel = cp.telephone || ''
  // AVIS56 — un toucher ouvre les messages RÉDIGÉS par le serveur (FR/darija,
  // journalisés), jamais un wa.me nu ; sans numéro, aucun bouton.
  // A3-08 — sur la fiche d'exemple, ni message, ni photo, ni signature (refusés par le serveur).
  const { exemple } = visite
  const joignable = !exemple && !!(cp.whatsapp || cp.telephone)
  const terminee = !!termineeEnFile || STATUTS_CLOS_VISITE.includes(visite.statut)
  const typeWhatsapp = terminee ? 'compte_rendu' : 'confirmation'
  const itineraire = geoUrl(cp.gps_lat, cp.gps_lng, nomClient) || mapsUrl(cp.gps_lat, cp.gps_lng)
  // AVIS324 — où j'en suis : « Prévue · 09:00–10:00 », « En route depuis 13:26 »
  // (heure SERVEUR), jamais « Brouillon » ; les autres statuts : libellé commun.
  // Finale L5 (D3) — une visite prévue dont la date est passée le DIT, avec son nombre de jours.
  const maintenant = new Date()
  const aujourdhuiLocal = `${maintenant.getFullYear()}-${String(maintenant.getMonth() + 1).padStart(2, '0')}-${String(maintenant.getDate()).padStart(2, '0')}`
  const enRetardVisite = visite.statut === 'brouillon' && !visite.arrivee_le
    && Boolean(visite.date_prevue) && visite.date_prevue < aujourdhuiLocal
  let libelleStatut = STATUT_VISITE_LABEL[visite.statut] ?? visite.statut
  if (visite.statut === 'brouillon') {
    const heureRoute = heureServeur(visite.en_route_le)
    const debut = visite.heure_debut ? String(visite.heure_debut).slice(0, 5) : ''
    const fin = debut ? finCreneau(debut, visite.duree_minutes) : ''
    if (visite.en_route_le) libelleStatut = heureRoute ? `En route depuis ${heureRoute}` : 'En route'
    else if (jalonsLocaux.route) libelleStatut = 'En route'
    else libelleStatut = debut ? `Prévue · ${debut}${fin ? `–${fin}` : ''}` : 'Prévue'
  }
  const sousTitre = estVisitePointEau(visite) || estVisiteCi(visite) ? titre : 'Visite de toiture'
  const lienRapide = 'inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-foreground'

  return (
    <div className="page visite-terrain max-w-[820px] pb-28 max-[768px]:pb-[calc(var(--tabbar-h,53px)+8rem)]">
      <PageHeader
        title={nomClient || titre}
        subtitle={sousTitre}
        actions={<Button type="button" variant="ghost" onClick={() => navigate('/visites')}>Retour</Button>}
      />
      <EtatFileVisites className="mb-3" />
      {exemple && (
        <p role="status" data-testid="visite-exemple" className="mb-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
          Visite d’exemple : remplissez ce que vous voulez, rien ne part. Les photos ne sont pas demandées ici.
        </p>
      )}

      {/* AVIS22 — en-tête compact à la ServiceTitan : client, créneau, statut
          (texte), complétude chiffrée SERVEUR ; boutons rapides au pouce. */}
      <Card className="mb-3 space-y-2 p-3" data-testid="visite-entete">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-sm text-muted-foreground" data-testid="visite-creneau">
              <Clock size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
              <span>
                {libelleCreneau(visite)}
                {visite.heure_debut && visite.duree_minutes ? <span className="whitespace-nowrap"> ({visite.duree_minutes} min)</span> : ''}
                {enRetardVisite && (
                  <strong className="ml-1 font-semibold text-foreground" data-testid="visite-retard">
                    · {libelleRetard(visite.date_prevue, aujourdhuiLocal)}
                  </strong>
                )}
              </span>
            </p>
          </div>
          <Badge tone="neutral" className="shrink-0">{libelleStatut}</Badge>
        </div>
        {/* T15 (K8 paire 2) — pourcentage et avancement des photos sur UNE ligne : l'en-tête perd une ligne. */}
        <div className="flex items-center gap-3">
          {typeof pourcent === 'number' && (
            <span className="shrink-0 text-xs font-medium" data-testid="visite-pourcent">Visite complète à {pourcent} %</span>
          )}
          {!terminee && <ChecklistProgress className="min-w-0 flex-1" done={done} total={total} noun="photo" show="count" />}
        </div>
        {/* T15 — sur « Vérifier », les raccourcis client s'effacent : la liste commence plus haut. */}
        {!verifier && (tel || itineraire || joignable) && (
          <div className="flex flex-wrap gap-2">
            {tel && (
              <a href={`tel:${tel}`} className={lienRapide}>
                <Phone size={16} strokeWidth={1.75} aria-hidden="true" />Appeler
              </a>
            )}
            {itineraire && (
              <a href={itineraire} className={lienRapide}>
                <Navigation size={16} strokeWidth={1.75} aria-hidden="true" />Itinéraire
              </a>
            )}
            {joignable && (
              <button type="button" className={lienRapide} onClick={() => setMessageType(typeWhatsapp)}>
                <MessageCircle size={16} strokeWidth={1.75} aria-hidden="true" />WhatsApp
              </button>
            )}
          </div>
        )}
        {/* AVIS31 — le compte rendu de visite (PDF sans aucun prix) ; AVIS324 :
            seulement une fois la visite terminée. */}
        {terminee && !exemple && (
          <Button type="button" variant="outline" className="min-h-12 w-full" onClick={ouvrirCompteRendu}>
            Compte rendu PDF
          </Button>
        )}
      </Card>

      {pasAJour && (
        <div role="status" data-testid="visite-pas-a-jour" className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">
            {pasAJour === 'reseau'
              ? 'Sans réseau : visite affichée telle que gardée sur ce téléphone.'
              : 'Visite pas à jour — la relecture a échoué.'}
          </span>
          <Button type="button" size="sm" variant="outline" onClick={recharger}>Réessayer</Button>
        </div>
      )}

      {fin && (
        <section
          className="mb-3 space-y-3 rounded-lg border border-border bg-card p-4" data-testid="visite-fin"
          aria-labelledby="visite-fin-titre"
        >
          <h2 id="visite-fin-titre" className="text-lg font-semibold">
            {exemple ? 'Visite d’exemple terminée : rien n’est parti' : 'Visite envoyée au bureau d’études'}
          </h2>
          {fin.suivante ? (
            <>
              <p className="text-sm">
                Visite suivante : {fin.suivante.lead_nom}
                {fin.suivante.heure_debut ? ` · ${String(fin.suivante.heure_debut).slice(0, 5)}` : ''}
              </p>
              <Button type="button" className="min-h-14 w-full" onClick={() => { setFin(null); navigate(`/visites/${fin.suivante.id}`) }}>
                Visite suivante
              </Button>
            </>
          ) : null}
          <Button
            type="button" variant={fin.suivante ? 'outline' : 'default'} className="min-h-12 w-full"
            onClick={() => navigate('/visites')}
          >
            Retour à ma journée
          </Button>
        </section>
      )}

      {lectureSeule && !exemple && (visite.raison_lecture_seule || terminee) && (
        <p role="status" className="mb-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          {visite.raison_lecture_seule || PHRASE_CORRECTION}
        </p>
      )}
      {/* CADV124 — « Devis final » proposé à la clôture, un clic, jamais tout seul. */}
      {!exemple && <DevisFinalPropose key={visite.devis_final_propose?.devis_id} propose={visite.devis_final_propose} />}

      {/* AVIS22 — page « Vérifier avant de terminer » (GOV.UK) : chaque section,
          ses manquants SERVEUR et un lien « Modifier ». Le corps de la visite
          reste MONTÉ (caché) : aucune saisie non enregistrée n'est perdue. */}
      {verifier && (
        <section aria-labelledby="visite-verifier-titre" data-testid="visite-verifier" className="space-y-3">
          <h2 id="visite-verifier-titre" className="scroll-mt-24 text-lg font-semibold">Vérifier avant de terminer</h2>
          {/* T11 (K8) — dit EN TÊTE : sous la liste, la phrase restait cachée par la barre d'action. */}
          {!qualifiee && (
            <p role="status" className="text-sm">
              La qualification client n’est pas enregistrée : le bureau ne saura pas ce que vous avez compris du client.
            </p>
          )}
          {/* T11 (K8, GOV.UK) — UNE seule liste des manquants SERVEUR, en tête,
              chaque ligne avec son « Modifier » qui mène à l'élément. */}
          {manquants.length > 0 && (
            <div className="rounded-lg border-2 border-warning p-3" data-testid="verifier-manquants">
              <p className="flex items-center gap-1 text-sm font-semibold">
                <AlertTriangle size={14} strokeWidth={1.75} aria-hidden="true" />
                Il manque encore {manquants.length} élément{manquants.length > 1 ? 's' : ''}
              </p>
              {/* T15 (K8 paire 6) — rangés PAR SECTION, dans l'ordre de la visite : chaque
                  groupe dit son nom et son nombre, la liste ne se lit plus d'une traite. */}
              {groupesManquants(manquants, categories).map((g) => (
                <section key={g.cle} className="mt-3" data-testid={`verifier-groupe-${g.cle}`} aria-label={`${g.libelle} — ${g.items.length} manquant${g.items.length > 1 ? 's' : ''}`}>
                  <h3 className="flex items-baseline justify-between gap-2 rounded-md bg-muted px-2 py-1 text-sm font-semibold">
                    <span>{g.libelle}</span>
                    <span className="tabular-nums">{g.items.length}</span>
                  </h3>
                  <ul className="divide-y divide-border">
                    {g.items.map((m, i) => (
                      <li key={`${m.type}-${m.code ?? i}`} className="flex items-center justify-between gap-3 pl-2">
                        <span className="min-w-0 text-sm">{m.libelle}</span>
                        <Button
                          type="button" variant="link" className="min-h-12 shrink-0 text-foreground underline"
                          aria-label={`Modifier — ${m.libelle}`}
                          onClick={() => { setVerifier(false); aller(m) }}
                        >
                          Modifier
                        </Button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
          <dl className="divide-y divide-border rounded-lg border border-border">
            {categories.map((c) => {
              const siens = manquants.filter((m) => m.categorie === c.categorie)
              // Une mesure déjà listée en tête n'est pas relue « — » une seconde fois.
              const valeurs = lignesValeurs(c, visite).filter(
                (l) => !siens.some((m) => m.type === 'mesure' && m.code === l.cle))
              return (
                <div key={c.categorie} className="flex items-start justify-between gap-3 p-3" data-testid={`verifier-${c.categorie}`}>
                  <div className="min-w-0">
                    <dt className="text-sm font-medium">{c.libelle}</dt>
                    <dd className="mt-0.5 text-sm">
                      {siens.length === 0 ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 size={14} strokeWidth={1.75} aria-hidden="true" />Complet
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium">
                          <AlertTriangle size={14} strokeWidth={1.75} aria-hidden="true" />
                          {siens.length} manquant(s)
                        </span>
                      )}
                      {/* T11 — valeurs repliées : la page se lit d'un coup d'œil. */}
                      {valeurs.length > 0 && (
                        <details className="mt-1">
                          <summary className="flex min-h-12 cursor-pointer items-center underline underline-offset-2">
                            Voir {valeurs.length > 1 ? `les ${valeurs.length} valeurs` : 'la valeur'}
                          </summary>
                          <ul className="space-y-0.5 text-muted-foreground">
                            {valeurs.map((l) => <li key={l.cle}>{l.texte}</li>)}
                          </ul>
                        </details>
                      )}
                    </dd>
                  </div>
                  <Button
                    type="button" variant="link" className="min-h-12 shrink-0 text-foreground underline"
                    aria-label={`Modifier — ${c.libelle}`}
                    onClick={() => modifier(`categorie:${c.categorie}`)}
                  >
                    Modifier
                  </Button>
                </div>
              )
            })}
            <div className="flex items-start justify-between gap-3 p-3" data-testid="verifier-qualification">
              <div className="min-w-0">
                <dt className="text-sm font-medium">Qualification client</dt>
                <dd className="mt-0.5 text-sm">
                  {visite.qualification
                    ? ligneQualification(visite.qualification)
                    : (qualifEnFile ? 'Enregistrée sur l’appareil' : 'Non enregistrée')}
                </dd>
              </div>
              <Button
                type="button" variant="link" className="min-h-12 shrink-0 text-foreground underline"
                aria-label="Modifier — Qualification client"
                onClick={() => modifier('visite-qualification-ancre')}
              >
                Modifier
              </Button>
            </div>
            <div className="flex items-start justify-between gap-3 p-3" data-testid="verifier-retour">
              <div className="min-w-0">
                <dt className="text-sm font-medium">Retour terrain</dt>
                {/* AVIS58 — le texte SERVI (ou en file), jamais le seul texte tapé :
                    un envoi en échec ne se présente pas comme enregistré. */}
                <dd className="mt-0.5 whitespace-pre-line text-sm">{(visite.retour_terrain ?? '').trim() || 'Vide'}</dd>
                {retourSynchro && (
                  <EtatSynchro
                    className="mt-1"
                    libelle="Retour terrain"
                    {...retourSynchro}
                    onReessayer={retourSynchro.clientOpId
                      ? undefined
                      : () => enregistrerRetour().catch(() => undefined)}
                  />
                )}
              </div>
              <Button
                type="button" variant="link" className="min-h-12 shrink-0 text-foreground underline"
                aria-label="Modifier — Retour terrain"
                onClick={() => modifier('visite-retour-terrain')}
              >
                Modifier
              </Button>
            </div>
          </dl>
          {/* AVIS31 (D-VIS-4) — signature facultative : l'agrégat renvoyé
              remplace l'état (jamais une signature seulement locale). */}
          {!exemple && (
            <SignatureClientBloc
              visite={visite}
              onEnregistree={(data) => { visiteRef.current = data; setVisite(data) }}
            />
          )}
        </section>
      )}

      <div hidden={verifier} id="visite-corps">
        <VisiteClientDevisPanel
          clientPanel={visite.client_panel} devis={visite.devis}
          onWhatsapp={() => setMessageType(typeWhatsapp)}
          sansContact
        />
        {/* VTA11 — ce que ce client a DÉJÀ eu comme visites, en lecture seule. */}
        <VisiteHistoriquePanel leadId={visite.lead} visiteCouranteId={visite.id} />

        <Tabs value={categorieActive} onValueChange={setCategorieActive} className="mt-3" id="visite-sections">
          {/* T11 (K8, ServiceTitan) — où j'en suis, en texte : « Étape 2 sur 5 · Toiture ». */}
          {categories.some((c) => c.categorie === categorieActive) && (
            <p className="mb-2 text-sm font-semibold" data-testid="visite-etape">
              {`Étape ${categories.findIndex((c) => c.categorie === categorieActive) + 1} sur ${categories.length}`}
              {` · ${categories.find((c) => c.categorie === categorieActive).libelle}`}
            </p>
          )}
          {/* AVIS325 — chaque section dit son avancement en texte. T12 (K8 paire 2) — les
              sections passent à la ligne : aucune n'est coupée au bord de l'écran.
              T15 — trois colonnes : cinq sections tiennent sur deux rangées au lieu de trois. */}
          <TabsList className="grid h-auto w-full grid-cols-3 gap-1">
            {categories.map((c) => (
              <TabsTrigger
                key={c.categorie} value={c.categorie} aria-label={c.libelle}
                className="min-h-12 justify-start whitespace-normal px-2 text-left text-xs leading-tight"
              >
                {c.libelle} {avancementSection(c, visite)}
              </TabsTrigger>
            ))}
          </TabsList>
          {categories.map((c, ic) => (
            // ACVI57 — monté même inactif (patron VX105) : la saisie non enregistrée
            // survit au changement d'onglet.
            <TabsContent key={c.categorie} value={c.categorie} forceMount hidden={categorieActive !== c.categorie} className="space-y-3 pt-3">
              {c.slots.map((slot) => {
                const prochain = emplacementSuivantManquant(categories, slot.code)
                return (
                  <SlotTile
                    key={slot.code} visiteId={id} slot={slot} onChanged={appliquerAgregat}
                    ouvert={slotOuvert === slot.code}
                    setOuvert={(v) => setSlotOuvert(v ? slot.code : null)}
                    suivant={prochain?.libelle ?? null}
                    onSuivante={() => ouvrirEmplacement(prochain)}
                    lectureSeule={lectureSeule || exemple}
                  />
                )
              })}
              <VisiteMesuresForm
                visiteId={id}
                categorie={c.categorie}
                libelle={c.libelle}
                valeurs={visite.mesures?.[c.categorie]}
                gabarit={visite.gabarit}
                nonReleves={visite._non_releves}
                declare={visite.declare?.[c.categorie]}
                libelles={libellesServis(c)}
                baseUpdatedAt={visite.updated_at}
                lectureSeule={lectureSeule}
                onSaved={recharger}
              />
              {/* VT11 — calage du toit réaliste : n'a de sens que sur la
                  catégorie toiture, une fois au moins une photo prise. */}
              {c.categorie === 'toiture' && c.slots.some((s) => s.photos.length > 0) && (
                <div>
                  <Button type="button" variant="outline" className="min-h-12" onClick={() => navigate(`/visites/${id}/calage`)}>
                    Calage du toit
                  </Button>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Facultatif — aide le bureau d’études à placer les panneaux
                  </p>
                </div>
              )}
              {categories[ic + 1] && (
                <Button
                  type="button" variant="outline" className="min-h-12 w-full"
                  onClick={() => { setCategorieActive(categories[ic + 1].categorie) }}
                >
                  Section suivante : {categories[ic + 1].libelle}
                </Button>
              )}
            </TabsContent>
          ))}
        </Tabs>
        {/* AVIS150 — pré-visite à distance : lien client + ses photos et réponses.
            T11 (K8 paire 2) — sous le relevé : le travail du jour vient en premier. */}
        {!exemple && <PreVisitePanel visiteId={visite.id} statut={visite.statut} />}
        {/* T12 (K8 paire 2) — les fiches liées (lead, client, devis) après le travail du jour. */}
        <div className="mt-3"><LiensVisite liens={visite.liens} lead={visite.lead} /></div>

        {manquants.length > 0 && (
          <div role="alert" className="mt-4 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm" data-testid="visite-manquants">
            <p className="font-medium">Il manque encore :</p>
            <ul className="mt-1 list-disc pl-5">
              {manquants.map((m, i) => (
                <li key={`${m.type}-${m.categorie}-${m.code ?? i}`}>
                  <button type="button" className="min-h-12 text-left underline" onClick={() => aller(m)}>
                    {m.libelle}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* ACVI55 — le SEUL texte qui part en « Retour terrain » sur le lead. */}
        <Card className="mt-4 p-3">
          <Label htmlFor="visite-retour-terrain">Retour terrain</Label>
          <Textarea
            id="visite-retour-terrain"
            className="mt-1"
            value={retour ?? ''}
            disabled={!['brouillon', 'en_cours', 'a_refaire'].includes(visite.statut)}
            onChange={(e) => { setRetour(e.target.value); ecrireBrouillon(`retour:${id}`, e.target.value) }}
            onBlur={() => enregistrerRetour().catch(() => toast.error('Retour terrain non enregistré.'))}
          />
          {/* AVIS342 — sur la page Vérifier, l'état est dit une seule fois : dans le résumé. */}
          {retourSynchro && !verifier && (
            <EtatSynchro
              className="mt-1"
              libelle="Retour terrain"
              {...retourSynchro}
              onReessayer={retourSynchro.clientOpId
                ? undefined
                : () => enregistrerRetour().catch(() => undefined)}
            />
          )}
        </Card>

        {/* VISITE-QUALIF — qualification rapide du client, juste avant de
            terminer. Rendue dans les DEUX modes : formulaire à chips en édition,
            résumé lecture seule si la visite n'est plus modifiable (validée). */}
        <div id="visite-qualification-ancre">
          <VisiteQualificationForm
            visiteId={id}
            qualification={visite.qualification}
            lectureSeule={lectureSeule}
            onSaved={(_data, meta) => {
              // AVIS20 — qualification en file : comptée comme faite sur l'appareil.
              if (meta?.queued) setQualifEnFile(meta.clientOpId)
              // AVIS21 — et son état de synchro est dit sous le bloc.
              setQualifSynchro(meta?.queued ? { clientOpId: meta.clientOpId }
                : { etat: estIgnore(_data, 'qualification.') ? 'echec' : 'envoye' })
              recharger()
            }}
          />
        </div>
        {qualifSynchro && (
          <EtatSynchro className="mb-3" libelle="Qualification" {...qualifSynchro} />
        )}
      </div>

      {joignable && visite.lead && (
        <MessageVisiteDialog
          leadId={visite.lead} visiteId={visite.id} type={messageType ?? typeWhatsapp}
          open={messageType !== null} onOpenChange={(o) => { if (!o) setMessageType(null) }}
        />
      )}

      {!lectureSeule && termineeEnFile && (
        <div
          className={`fixed inset-x-0 bottom-0 ${DECALAGE_TABBAR} z-[var(--z-sticky-raised)] space-y-1 border-t border-border bg-background p-3 text-sm`}
          data-testid="visite-terminee-en-file"
        >
          <p>Visite terminée sur l’appareil — elle partira au bureau d’études au retour du réseau.</p>
          <EtatSynchro libelle="Terminer" clientOpId={termineeEnFile} />
        </div>
      )}
      {!lectureSeule && etape && (
        // AVIS22 — barre basse PILOTÉE PAR LE STATUT (ServiceTitan Field) :
        // En route → Arrivé → Vérifier et terminer, action principale ≥ 56 px.
        // Rejeu CSV11 (390 px) : la barre d'onglets de l'app (`--z-sticky`)
        // peinte par-dessus avalait l'action — elle prime (cran `.gen-actions-sticky`, MB6).
        <div
          className={`fixed inset-x-0 bottom-0 ${DECALAGE_TABBAR} z-[var(--z-sticky-raised)] space-y-2 border-t border-border bg-background p-3`}
          data-testid="visite-barre-terminer"
          data-etape={verifier ? 'verifier' : etape}
        >
          {(jalonsLocaux.route || jalonsLocaux.arrivee) && (
            <div className="flex flex-col gap-1">
              {jalonsLocaux.route && <EtatSynchro libelle="Départ" clientOpId={jalonsLocaux.route} />}
              {jalonsLocaux.arrivee && <EtatSynchro libelle="Arrivée" clientOpId={jalonsLocaux.arrivee} />}
            </div>
          )}
          {verifier && !complet && !exemple && (
            <p className="mb-2 text-sm font-medium" data-testid="verifier-motif-bouton">
              Terminer se débloque quand la liste du haut est vide.
            </p>
          )}
          {verifier ? (
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="min-h-14" onClick={() => setVerifier(false)}>
                Revenir à la visite
              </Button>
              <Button
                type="button" className="min-h-14 flex-1"
                disabled={(!complet && !exemple) || terminant}
                onClick={terminer} data-aide={poser('geste-terminer-visite', visite.exemple)}
              >
                {exemple ? 'Terminer l’exemple — rien ne part'
                  : qualifiee ? 'Terminer la visite' : 'Terminer sans qualification'}
              </Button>
            </div>
          ) : etape === 'route' ? (
            <div className="flex gap-2">
              <Button type="button" className="min-h-14 flex-1" disabled={jalonEnVol} onClick={() => progresser('route')} data-aide={poser('geste-terminer-visite', visite.exemple)}>
                En route
              </Button>
              <Button type="button" variant="outline" className="min-h-14" disabled={jalonEnVol} onClick={() => progresser('arrivee')}>
                Déjà sur place
              </Button>
            </div>
          ) : etape === 'arrivee' ? (
            <div className="flex gap-2">
              <Button type="button" className="min-h-14 flex-1" disabled={jalonEnVol} onClick={() => progresser('arrivee')} data-aide={poser('geste-terminer-visite', visite.exemple)}>
                Arrivé
              </Button>
              {joignable && (
                <Button type="button" variant="outline" className="min-h-14" onClick={() => setMessageType('en_route')}>
                  Prévenir le client
                </Button>
              )}
            </div>
          ) : complet ? (
            <Button type="button" className="min-h-14 w-full" data-aide={poser('geste-terminer-visite', visite.exemple)} onClick={() => setVerifier(true)}>
              Vérifier et terminer
            </Button>
          ) : (
            // T12 (K8 paire 2) — un seul bouton : tant que la visite est incomplète,
            // « Vérifier et terminer » n'existe pas, il reste « Voir ce qui manque ».
            <Button type="button" className="min-h-14 w-full" data-aide={poser('geste-terminer-visite', visite.exemple)} onClick={() => setVerifier(true)}>
              Voir ce qui manque
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
