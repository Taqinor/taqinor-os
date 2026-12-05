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
// serait plus : le premier clic sans qualification NE termine donc PAS (il
// propose d'abord de l'enregistrer), et « Terminer sans qualification »
// reste possible d'un second clic assumé.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import visitesApi from '../../api/visitesApi'
import {
  envoyerPhotoVisite, enregistrerRetourTerrain, installerVidageAuPremierPlan,
  terminerVisite as terminerVisiteFile, EtatSynchro,
} from '../../features/visites/visitesOffline'
import PageHeader from '../../components/layout/PageHeader'
import CameraCapture from '../../features/pwa/CameraCapture'
import {
  Button, Card, Spinner, Badge, ChecklistProgress, Label, Textarea,
  Tabs, TabsList, TabsTrigger, TabsContent,
} from '../../ui'
import { toast, useConfirmDialog } from '../../ui/confirm'
import {
  trierCategories, progressionPhotos, titreVisite, estVisitePointEau, estVisiteCi,
  ETAT_SLOT_LABEL, ETAT_SLOT_TONE, STATUT_VISITE_LABEL,
} from './visiteHelpers'
import VisiteMesuresForm from './VisiteMesuresForm'
import VisiteClientDevisPanel from './VisiteClientDevisPanel'
import VisiteHistoriquePanel from './VisiteHistoriquePanel'
import VisiteQualificationForm from './VisiteQualificationForm'

// Une tuile photo — état/motif/guide TOUJOURS tels que renvoyés par le
// serveur, jamais reformulés ici (RÈGLE fondateur : erreurs/motifs = texte
// serveur exact).
function SlotTile({ visiteId, slot, onChanged }) {
  const [ouvert, setOuvert] = useState(false)
  // AVIS21 — un état PAR PHOTO prise dans cette tuile (texte + icône) :
  // `{cle, etat, clientOpId, file, geo}` ; jamais un chargeur bloquant — on
  // peut reprendre une photo pendant que la précédente part.
  const [envois, setEnvois] = useState([])
  const compteur = useRef(0)
  const { confirmDelete } = useConfirmDialog()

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
        onChanged()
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

  const supprimer = async (mediaId, filename) => {
    // AERR106 — suppression DÉFINITIVE côté serveur : confirmation nommée
    // (pas d'« Annuler » différé : suppression dure).
    const ok = await confirmDelete({
      title: `Supprimer la photo « ${filename} » (${slot.libelle}) ?`,
      description: 'Elle ne pourra pas être récupérée.',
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

  return (
    <Card className="p-3" data-testid={`visite-slot-${slot.code}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {slot.libelle}{!slot.requis && <span className="text-muted-foreground"> (optionnel)</span>}
          </p>
          {slot.guide && <p className="text-xs text-muted-foreground">{slot.guide}</p>}
        </div>
        <Badge tone={ETAT_SLOT_TONE[slot.etat] ?? 'neutral'} className="shrink-0">
          {ETAT_SLOT_LABEL[slot.etat] ?? slot.etat}
        </Badge>
      </div>

      {slot.etat === 'a_refaire' && slot.photos.some((p) => p.a_refaire) && (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {slot.photos.find((p) => p.a_refaire)?.motif_refaire}
        </p>
      )}

      {slot.photos.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2" aria-label={`Photos — ${slot.libelle}`}>
          {slot.photos.map((p) => (
            <div key={p.id} className="relative">
              <img
                src={p.url} alt={p.filename}
                className="size-16 rounded-md border border-border object-cover"
              />
              <button
                type="button"
                aria-label={`Supprimer la photo ${p.filename}`}
                className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-destructive text-[10px] text-destructive-foreground"
                onClick={() => supprimer(p.id, p.filename)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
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

      {ouvert ? (
        <div className="mt-2">
          <CameraCapture
            multiple
            filename={`${slot.code}.jpg`}
            onCapture={capturer}
            onClose={() => setOuvert(false)}
          />
        </div>
      ) : (
        <Button
          type="button" variant="outline" className="mt-2 min-h-12"
          onClick={() => setOuvert(true)}
        >
          Ajouter une photo
        </Button>
      )}
    </Card>
  )
}

export default function VisiteWizardPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [visite, setVisite] = useState(null)
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState(null)
  const [terminant, setTerminant] = useState(false)
  // VISITE-QUALIF — armé par un premier clic « Terminer » sans qualification
  // enregistrée : le clic suivant termine SANS elle, en toute connaissance.
  const [sansQualifAssume, setSansQualifAssume] = useState(false)
  const [categorieActive, setCategorieActive] = useState(null)
  // ACVI55 — saisie locale : un rechargement (photo, mesures) ne l'écrase pas.
  const [retour, setRetour] = useState(null)
  // AERR107 — une RELECTURE ratée (visite déjà là) n'est qu'un avis : l'écran
  // et la saisie locale restent ; « introuvable » = premier chargement raté.
  const [pasAJour, setPasAJour] = useState(false)
  const visiteRef = useRef(null)
  // AVIS20 — « Terminer » mis en file hors réseau : clé de l'op (la visite est
  // terminée SUR L'APPAREIL ; le serveur l'appliquera au rejeu).
  const [termineeEnFile, setTermineeEnFile] = useState(null)
  const [qualifEnFile, setQualifEnFile] = useState(null)
  // AVIS21 — état de synchro du retour terrain et de la qualification.
  const [retourSynchro, setRetourSynchro] = useState(null)
  const [qualifSynchro, setQualifSynchro] = useState(null)

  const recharger = useCallback(() => {
    visitesApi.getVisite(id)
      .then((res) => {
        visiteRef.current = res.data
        setPasAJour(false)
        setErreur(null)
        setVisite(res.data)
        setRetour((prev) => prev ?? res.data.retour_terrain ?? '')
        setCategorieActive((prev) => prev ?? trierCategories(res.data.checklist)[0]?.categorie)
      })
      .catch(() => {
        if (visiteRef.current) setPasAJour(true)
        else setErreur('Visite introuvable ou inaccessible.')
      })
      .finally(() => setLoading(false))
  }, [id])

  useEffect(() => { recharger() }, [recharger])

  // AVIS20 — la file se vide au retour au premier plan / du réseau.
  useEffect(() => installerVidageAuPremierPlan(), [])

  // AVIS20 — hors réseau, le retour terrain part en file (même ordre que les
  // autres gestes) ; l'écran garde le texte tapé.
  const enregistrerRetour = async () => {
    if ((retour ?? '') === (visite.retour_terrain ?? '')) return
    setRetourSynchro({ etat: 'envoi' })
    try {
      const res = await enregistrerRetourTerrain(id, retour)
      if (res.queued) {
        setRetourSynchro({ clientOpId: res.clientOpId })
        setVisite((v) => ({ ...v, retour_terrain: retour }))
      } else {
        setRetourSynchro({ etat: 'envoye' })
        setVisite((v) => ({ ...v, retour_terrain: res.data.retour_terrain }))
      }
    } catch (err) {
      setRetourSynchro({ etat: 'echec' })
      throw err
    }
  }

  const terminer = async () => {
    // VISITE-QUALIF — la qualification est son PROPRE POST (jamais fusionné
    // dans terminer/), mais le retour vers l'historique du lead part ICI :
    // premier clic sans elle → on arrête et on propose de l'enregistrer ;
    // le bouton devient « Terminer sans qualification » pour le clic assumé.
    if (!visite.qualification && !qualifEnFile && !sansQualifAssume) {
      setSansQualifAssume(true)
      toast.message('Qualification non enregistrée — enregistrez-la '
        + 'ci-dessus, ou confirmez « Terminer sans qualification ».')
      return
    }
    setTerminant(true)
    try {
      await enregistrerRetour()
      const res = await terminerVisiteFile(id)
      if (res.queued) {
        setTermineeEnFile(res.clientOpId)
        toast.success('Visite terminée sur l’appareil — elle partira au bureau d’études au retour du réseau.')
      } else {
        setVisite(res.data)
        toast.success('Visite terminée — envoyée au bureau d’études.')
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

  if (loading) return <div className="page"><Spinner /></div>
  if (!visite) return <div className="page"><p role="alert" className="text-sm text-destructive">{erreur}</p></div>

  const categories = trierCategories(visite.checklist)
  const { done, total } = progressionPhotos(visite.checklist)
  const lectureSeule = !visite.modifiable

  return (
    <div className="page max-w-[820px] pb-24">
      <PageHeader
        title={titreVisite(visite)}
        subtitle={(estVisitePointEau(visite) || estVisiteCi(visite))
          ? `${visite.client_panel?.lead_nom ?? `Visite #${visite.id}`} — ${STATUT_VISITE_LABEL[visite.statut] ?? visite.statut}`
          : (STATUT_VISITE_LABEL[visite.statut] ?? visite.statut)}
        actions={<Button type="button" variant="ghost" onClick={() => navigate('/visites')}>Retour</Button>}
      />

      {pasAJour && (
        <div role="status" data-testid="visite-pas-a-jour" className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Visite pas à jour — la relecture a échoué.</span>
          <Button type="button" size="sm" variant="outline" onClick={recharger}>Réessayer</Button>
        </div>
      )}

      {lectureSeule && visite.raison_lecture_seule && (
        <p role="status" className="mb-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          {visite.raison_lecture_seule}
        </p>
      )}

      <div className="mb-3">
        <ChecklistProgress done={done} total={total} noun="photo" />
      </div>

      <VisiteClientDevisPanel clientPanel={visite.client_panel} devis={visite.devis} />
      {/* VTA11 — ce que ce client a DÉJÀ eu comme visites, en lecture seule. */}
      <VisiteHistoriquePanel leadId={visite.lead} visiteCouranteId={visite.id} />

      <Tabs value={categorieActive} onValueChange={setCategorieActive} className="mt-3">
        <TabsList className="flex-wrap">
          {categories.map((c) => (
            <TabsTrigger key={c.categorie} value={c.categorie}>{c.libelle}</TabsTrigger>
          ))}
        </TabsList>
        {categories.map((c) => (
          // ACVI57 — monté même inactif (patron VX105) : la saisie non enregistrée
          // survit au changement d'onglet.
          <TabsContent key={c.categorie} value={c.categorie} forceMount hidden={categorieActive !== c.categorie} className="space-y-3 pt-3">
            {c.slots.map((slot) => (
              <SlotTile key={slot.code} visiteId={id} slot={slot} onChanged={recharger} />
            ))}
            <VisiteMesuresForm
              visiteId={id}
              categorie={c.categorie}
              libelle={c.libelle}
              valeurs={visite.mesures?.[c.categorie]}
              gabarit={visite.gabarit}
              nonReleves={visite._non_releves}
              declare={visite.declare?.[c.categorie]}
              baseUpdatedAt={visite.updated_at}
              lectureSeule={lectureSeule}
              onSaved={recharger}
            />
            {/* VT11 — calage du toit réaliste : n'a de sens que sur la
                catégorie toiture, une fois au moins une photo prise. */}
            {c.categorie === 'toiture' && c.slots.some((s) => s.photos.length > 0) && (
              <Button type="button" variant="outline" onClick={() => navigate(`/visites/${id}/calage`)}>
                Calage du toit
              </Button>
            )}
          </TabsContent>
        ))}
      </Tabs>

      {(visite.completude?.manquants?.length ?? 0) > 0 && (
        <div role="alert" className="mt-4 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm" data-testid="visite-manquants">
          <p className="font-medium">Il manque encore :</p>
          <ul className="mt-1 list-disc pl-5">
            {visite.completude.manquants.map((m, i) => (
              <li key={`${m.type}-${m.categorie}-${m.code ?? i}`}>{m.libelle}</li>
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
          onChange={(e) => setRetour(e.target.value)}
          onBlur={() => enregistrerRetour().catch(() => toast.error('Retour terrain non enregistré.'))}
        />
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
      </Card>

      {/* VISITE-QUALIF — qualification rapide du client, juste avant de
          terminer. Rendue dans les DEUX modes : formulaire à chips en édition,
          résumé lecture seule si la visite n'est plus modifiable (validée). */}
      <VisiteQualificationForm
        visiteId={id}
        qualification={visite.qualification}
        lectureSeule={lectureSeule}
        onSaved={(_data, meta) => {
          setSansQualifAssume(false)
          // AVIS20 — qualification en file : comptée comme faite sur l'appareil.
          if (meta?.queued) setQualifEnFile(meta.clientOpId)
          // AVIS21 — et son état de synchro est dit sous le bloc.
          setQualifSynchro(meta?.queued ? { clientOpId: meta.clientOpId } : { etat: 'envoye' })
          recharger()
        }}
      />
      {qualifSynchro && (
        <EtatSynchro className="mb-3" libelle="Qualification" {...qualifSynchro} />
      )}

      {!lectureSeule && termineeEnFile && (
        <div
          className="fixed inset-x-0 bottom-0 z-[var(--z-sticky-raised)] space-y-1 border-t border-border bg-background p-3 text-sm"
          data-testid="visite-terminee-en-file"
        >
          <p>Visite terminée sur l’appareil — elle partira au bureau d’études au retour du réseau.</p>
          <EtatSynchro libelle="Terminer" clientOpId={termineeEnFile} />
        </div>
      )}
      {!lectureSeule && !termineeEnFile && (
        // Rejeu CSV11 (390 px) : la barre d'onglets de l'app (`--z-sticky`) peinte
        // par-dessus avalait « Terminer la visite » — l'action prime (même cran
        // que `.gen-actions-sticky`, MB6).
        <div
          className="fixed inset-x-0 bottom-0 z-[var(--z-sticky-raised)] border-t border-border bg-background p-3"
          data-testid="visite-barre-terminer"
        >
          <Button
            type="button" className="w-full"
            disabled={!visite.completude?.complet || terminant}
            onClick={terminer}
          >
            {(() => {
              if (!visite.completude?.complet) return 'Il manque des éléments'
              if (!visite.qualification && !qualifEnFile && sansQualifAssume) {
                return 'Terminer sans qualification'
              }
              return 'Terminer la visite'
            })()}
          </Button>
        </div>
      )}
    </div>
  )
}
