// VT8 — Revue bureau d'études : visites `terminee` à revoir, viewer photos
// par catégorie, mesures récapitulées, Valider (feu vert calepinage) /
// Renvoyer (sélection slots/mesures à refaire + motif OBLIGATOIRE). Après
// validation, « Ouvrir l'atelier 3D » ouvre le module Calepinage du lead
// (onglet « Reprise de la visite », ACAL209).
//
// `statut` fait partie de la forme LISTE du contrat (id, lead, lead_nom,
// ville, statut, date_prevue, complet, manquants_count) : le filtre
// `terminee` est donc appliqué sur des données déjà renvoyées par le
// serveur, jamais une invention de paramètre de requête hors contrat.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import visitesApi from '../../api/visitesApi'
import PreVisitePanel from './PreVisitePanel'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import calepinageApi from '../../api/calepinageApi'
import { apiErrorMessage } from '../../lib/apiError'
import PageHeader from '../../components/layout/PageHeader'
import {
  Button, Card, Spinner, EmptyState, Badge, Checkbox, Textarea, Label,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '../../ui'
import { toast } from '../../ui/confirm'
import { useHasPermission } from '../../hooks/useHasPermission'
import { PhotoAnnotee, PhotoAnnotationEditeur } from './PhotoAnnotation'
import {
  trierCategories, STATUT_VISITE_LABEL, ligneQualification, estVisitePointEau, estVisiteCi, titreVisite,
  CATEGORIES_POINT_EAU, schemaMesures, nonRelevesDeCategorie, libelleMotifNonReleve,
  LIGNES_RELEVE_CI, valeurReleve, libelleEcart,
} from './visiteHelpers'

// Valeur lisible d'une mesure (le serveur reste la source : rien n'est calculé).
function texteValeur(champ, valeur, categorie, gabarit) {
  if (valeur == null || valeur === '') return '—'
  if (champ.type === 'bool' || champ.type === 'tribool') return valeur ? 'Oui' : 'Non'
  if (champ.type === 'select' && (gabarit === 'ci' || CATEGORIES_POINT_EAU.includes(categorie))) {
    return champ.options.find((o) => o.value === valeur)?.label ?? valeur
  }
  return `${valeur}${champ.unite ? ` ${champ.unite}` : ''}`
}

// CIQ609 — une liste (zones de toiture, trajets…) : une ligne par élément.
function ListeRecap({ champ, lignes }) {
  if (!Array.isArray(lignes) || lignes.length === 0) {
    return <p className="text-xs text-muted-foreground">{champ.label} : —</p>
  }
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{champ.label}</p>
      {lignes.map((ligne, i) => (
        <p key={ligne.id ?? i} className="text-xs" data-testid={`recap-ligne-${champ.key}-${ligne.id ?? i}`}>
          {champ.forme
            .filter((sous) => sous.type !== 'objet' && ligne[sous.key] != null && ligne[sous.key] !== '')
            .map((sous) => `${sous.label} : ${texteValeur(sous, ligne[sous.key], '', 'ci')}`)
            .join(' · ') || '—'}
        </p>
      ))}
    </div>
  )
}

// CIQ609 / CIQ606 — le tableau déclaré / constaté / écart SERVI par le
// serveur (`visite.releve_ci`) : aucun calcul ici, aucun verdict.
function ReleveCiTable({ releve }) {
  if (!releve) return null
  return (
    <Card className="p-3" data-testid="visite-releve-ci">
      <p className="text-sm font-medium">Déclaré / constaté</p>
      <table className="mt-1 w-full text-xs">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="font-normal">Fait</th>
            <th className="font-normal">Déclaré</th>
            <th className="font-normal">Constaté</th>
            <th className="font-normal">Écart</th>
          </tr>
        </thead>
        <tbody>
          {LIGNES_RELEVE_CI.map((ligne) => {
            const bloc = releve[ligne.key] ?? {}
            return (
              <tr key={ligne.key} data-testid={`releve-ci-${ligne.key}`}>
                <td>{ligne.label}</td>
                <td>{valeurReleve(bloc.declare, ligne.unite)}</td>
                <td>
                  {bloc.non_releve
                    ? `Non vérifié (${libelleMotifNonReleve(bloc.non_releve).toLowerCase()})`
                    : valeurReleve(bloc.constate, ligne.unite)}
                </td>
                <td>{libelleEcart(bloc.ecart)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Card>
  )
}

function MesuresRecap({ mesures, checklist, gabarit, nonReleves }) {
  const categories = trierCategories(checklist)
  return (
    <div className="space-y-3">
      {categories.map((c) => {
        const schema = schemaMesures(c.categorie, gabarit)
        if (schema.length === 0) return null
        const valeurs = mesures?.[c.categorie] ?? {}
        const etats = nonRelevesDeCategorie(nonReleves, c.categorie)
        return (
          <div key={c.categorie}>
            <p className="text-sm font-medium">{c.libelle}</p>
            <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
              {schema.map((champ) => (champ.type === 'list' ? (
                <div key={champ.key} className="col-span-2">
                  <ListeRecap champ={champ} lignes={valeurs[champ.key]} />
                </div>
              ) : (
                <div key={champ.key} className="contents">
                  <dt className="text-muted-foreground">{champ.label}</dt>
                  <dd>
                    {etats[champ.key] && (valeurs[champ.key] == null || valeurs[champ.key] === '')
                      ? `Non vérifié (${libelleMotifNonReleve(etats[champ.key]).toLowerCase()})`
                      : texteValeur(champ, valeurs[champ.key], c.categorie, gabarit)}
                  </dd>
                </div>
              )))}
            </dl>
          </div>
        )
      })}
    </div>
  )
}

function PhotosParCategorie({ checklist, visiteId, modifiable, onChanged }) {
  const categories = trierCategories(checklist)
  // AVIS25 — clic sur une vignette = agrandissement (même geste au clavier).
  const [agrandie, setAgrandie] = useState(null)
  // AVIS44 — annotation : la couche se voit partout ; l'éditer demande le
  // droit d'écriture (`visites_modifier`, même code que le serveur) et une
  // visite non gelée (le serveur refuse 409 sinon).
  const [annotee, setAnnotee] = useState(null)
  const peutAnnoter = useHasPermission('visites_modifier') && modifiable
  return (
    <div className="space-y-3">
      {categories.map((c) => (
        <div key={c.categorie}>
          <p className="text-sm font-medium">{c.libelle}</p>
          {c.slots.map((slot) => (
            <div key={slot.code} className="mt-1">
              <p className="text-xs text-muted-foreground">{slot.libelle}</p>
              {slot.photos.length === 0 ? (
                <p className="text-xs text-muted-foreground">Aucune photo.</p>
              ) : (
                <div className="mt-1 flex flex-wrap gap-2">
                  {slot.photos.map((p) => (
                    <button
                      key={p.id} type="button"
                      aria-label={`Agrandir ${p.filename}`}
                      onClick={() => setAgrandie({ ...p, slotLibelle: slot.libelle })}
                    >
                      <PhotoAnnotee photo={p} className="h-20 w-auto max-w-40 rounded-md border border-border" />
                      {/* AVIS150 — photo de pré-visite envoyée par le client. */}
                      {p.provenance === 'client' && <span className="block text-[10px]">Photo du client</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
      <Dialog open={Boolean(agrandie)} onOpenChange={(o) => { if (!o) setAgrandie(null) }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>{agrandie?.filename ?? 'Photo'}</DialogTitle></DialogHeader>
          {agrandie && (
            <div className="flex justify-center">
              <PhotoAnnotee
                photo={agrandie} alt={`${agrandie.filename} (agrandie)`}
                className="max-h-[70vh] max-w-full"
              />
            </div>
          )}
          {agrandie && peutAnnoter && (
            <DialogFooter>
              <Button
                type="button" className="min-h-12"
                onClick={() => { setAnnotee(agrandie); setAgrandie(null) }}
              >
                {agrandie.annotation ? 'Modifier l’annotation' : 'Annoter la photo'}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
      {annotee && (
        <PhotoAnnotationEditeur
          visiteId={visiteId}
          photo={annotee}
          titre={annotee.slotLibelle ?? annotee.filename}
          onFermer={() => setAnnotee(null)}
          onEnregistre={() => { setAnnotee(null); onChanged?.() }}
        />
      )}
    </div>
  )
}

// AVIS26 — « Demander un complément » : cases pré-cochées depuis les manquants
// servis par le serveur (`completude.manquants`) — jamais une règle recalculée.
// Seuls les codes qui existent vraiment dans la checklist / le schéma sont
// retenus, pour ne jamais envoyer un code que le serveur refuserait.
function preCoches(visite) {
  const manquants = visite?.completude?.manquants ?? []
  const codesPhotos = new Set((visite?.checklist ?? []).flatMap((c) => c.slots.map((s) => s.code)))
  const cles = new Set(trierCategories(visite?.checklist ?? [])
    .flatMap((c) => schemaMesures(c.categorie, visite?.gabarit).map((m) => `${c.categorie}.${m.key}`)))
  return {
    photos: manquants
      .filter((m) => (m.type === 'photo' || m.type === 'photo_a_refaire') && codesPhotos.has(m.code))
      .map((m) => m.code),
    mesures: manquants
      .filter((m) => m.type === 'mesure' && cles.has(`${m.categorie}.${m.code}`))
      .map((m) => ({ categorie: m.categorie, champ: m.code })),
    motif: manquants.length
      ? `À compléter : ${manquants.map((m) => m.libelle).join(', ')}.`
      : '',
  }
}

// Sélection des slots/mesures à refaire + motif obligatoire (VT8).
function RenvoyerDialog({ open, onOpenChange, visite, onRenvoye }) {
  const [depart] = useState(() => preCoches(visite))
  const [photos, setPhotos] = useState(depart.photos)
  const [mesures, setMesures] = useState(depart.mesures)
  const [motif, setMotif] = useState(depart.motif)
  const [envoi, setEnvoi] = useState(false)

  const toutSlots = (visite?.checklist ?? []).flatMap((c) => c.slots.map((s) => ({ ...s, categorie: c.categorie, categorieLibelle: c.libelle })))
  const toutMesures = trierCategories(visite?.checklist ?? [])
    .flatMap((c) => schemaMesures(c.categorie, visite?.gabarit).map((champ) => ({ ...champ, categorie: c.categorie, categorieLibelle: c.libelle })))

  const togglePhoto = (code) => setPhotos((prev) => (
    prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
  ))
  const toggleMesure = (categorie, champ) => setMesures((prev) => {
    const exists = prev.some((m) => m.categorie === categorie && m.champ === champ)
    return exists
      ? prev.filter((m) => !(m.categorie === categorie && m.champ === champ))
      : [...prev, { categorie, champ }]
  })

  const envoyer = async () => {
    setEnvoi(true)
    try {
      // Contrat serveur (VisiteRenvoiSerializer / renvoyer_visite) : `photos`
      // = ids des médias de la visite, `mesures` = [{categorie, code}]. On
      // sélectionne par EMPLACEMENT à l'écran ; on envoie les ids de toutes
      // ses photos (un emplacement sans photo n'a rien à marquer).
      const idsPhotos = toutSlots
        .filter((s) => photos.includes(s.code))
        .flatMap((s) => (s.photos ?? []).map((p) => p.id))
      await visitesApi.renvoyerVisite(visite.id, {
        photos: idsPhotos,
        mesures: mesures.map(({ categorie, champ }) => ({ categorie, code: champ })),
        motif,
      })
      toast.success('Visite renvoyée au commercial.')
      onRenvoye?.()
      onOpenChange(false)
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Renvoi impossible.'))
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Renvoyer la visite — demander un complément</DialogTitle></DialogHeader>
        <div className="max-h-[50vh] space-y-3 overflow-y-auto">
          <div>
            <p className="text-sm font-medium">Photos à refaire</p>
            {toutSlots.map((s) => (
              <label key={s.code} className="flex min-h-9 items-center gap-2 text-sm">
                <Checkbox checked={photos.includes(s.code)} onCheckedChange={() => togglePhoto(s.code)} />
                {s.categorieLibelle} — {s.libelle}
              </label>
            ))}
          </div>
          <div>
            <p className="text-sm font-medium">Mesures à refaire</p>
            {toutMesures.map((m) => (
              <label key={`${m.categorie}-${m.key}`} className="flex min-h-9 items-center gap-2 text-sm">
                <Checkbox
                  checked={mesures.some((x) => x.categorie === m.categorie && x.champ === m.key)}
                  onCheckedChange={() => toggleMesure(m.categorie, m.key)}
                />
                {m.categorieLibelle} — {m.label}
              </label>
            ))}
          </div>
          <div>
            <Label htmlFor="visite-renvoi-motif">Motif (obligatoire)</Label>
            <Textarea
              id="visite-renvoi-motif"
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder="Ce qui doit être repris et pourquoi…"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            disabled={!motif.trim() || (photos.length === 0 && mesures.length === 0) || envoi}
            onClick={envoyer}
          >
            Renvoyer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// Rejeu CSV11 — les clés des mesures servies par le contrat, dites comme sur
// le relevé de visite (D-CMP-2) ; une clé inconnue reste affichée telle quelle.
const LIBELLES_MESURES = {
  longueur_dc_m: 'Distance champ → onduleur (un sens, m)',
  longueur_ac_m: 'Distance onduleur → TGBT (m)',
  couverture: 'Type de couverture',
  type_pose: 'Type de pose',
  surface_utile_m2: 'Surface utile (m²)',
  surface_type: 'Surface',
  pente_deg: 'Pente (°)',
  charge_admissible_kg_m2: 'Charge admissible (kg/m²)',
  niveau_tension: 'Niveau de tension',
  puissance_souscrite_kva: 'Puissance souscrite (kVA)',
}

// CSV14 — la quantité d'une ligne avant / après (ligne ajoutée ou retirée = null).
const quantiteLigne = (etat, absent) => (etat ? String(Number(etat.quantite)) : absent)

// CSV14 — ce que « Préparer le devis révisé » a changé, tel que servi par le
// contrat `devis_revise_visite` : lignes avant → après, mesures utilisées, lien.
function DevisReviseRecap({ resultat }) {
  return (
    <Card className="space-y-2 p-3" data-testid="devis-revise">
      <p className="text-sm font-medium">
        Devis révisé :{' '}
        <Link className="underline" to={`/ventes/devis?devis=${resultat.devis_id}`}>
          {resultat.reference} · V{resultat.version}
        </Link>
      </p>
      {resultat.lignes_changees.length === 0 ? (
        <p className="text-xs text-muted-foreground">La visite ne change rien au chiffrage.</p>
      ) : (
        <ul className="space-y-0.5 text-xs">
          {resultat.lignes_changees.map((l, i) => (
            <li key={`${l.designation}-${l.variante}-${i}`}>
              {l.designation}{l.variante ? ` (${l.variante})` : ''} :{' '}
              {quantiteLigne(l.avant, 'ajoutée')} → {quantiteLigne(l.apres, 'retirée')}
            </li>
          ))}
        </ul>
      )}
      {resultat.mesures_utilisees.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground">Mesures utilisées</p>
          <ul className="text-xs">
            {resultat.mesures_utilisees.map((m) => (
              <li key={m.cle}>{LIBELLES_MESURES[m.cle] || m.cle} : {String(m.valeur)}</li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}

function DetailVisite({ visite, onRetour, onChanged, precedente, suivante, onNaviguer }) {
  const navigate = useNavigate()
  const [renvoiOuvert, setRenvoiOuvert] = useState(false)
  const [validant, setValidant] = useState(false)
  const [manquantsRefus, setManquantsRefus] = useState([])
  const [revision, setRevision] = useState({ envoi: false, resultat: null, refus: null })

  // CSV14 — le devis est le plus récent du lead, tel que servi par la visite
  // (`devis[0]`, du plus récent au plus ancien) : après une révision, rouvrir
  // l'écran relit donc la V+1. Le serveur reste juge (409 si non C&I, etc.).
  const devisPreliminaire = visite.devis?.[0]
  const reviser = async () => {
    setRevision({ envoi: true, resultat: null, refus: null })
    try {
      const res = await visitesApi.reviserDevisApresVisite(devisPreliminaire.id)
      setRevision({ envoi: false, resultat: res.data, refus: null })
    } catch (err) {
      setRevision({
        envoi: false,
        resultat: null,
        refus: {
          message: apiErrorMessage(err, 'Le devis n’a pas pu être révisé.'),
          champ: err?.response?.data?.field ?? null,
        },
      })
    }
  }

  const valider = async () => {
    setValidant(true)
    setManquantsRefus([])
    try {
      await visitesApi.validerVisite(visite.id)
      toast.success('Visite validée — feu vert calepinage.')
      onChanged()
    } catch (err) {
      // ACVI93 — le refus du serveur tel quel : son message, sa liste.
      toast.error(apiErrorMessage(err, 'Validation impossible.'))
      setManquantsRefus(err?.response?.data?.manquants ?? [])
    } finally {
      setValidant(false)
    }
  }

  // ACAL209 — « Ouvrir l'atelier 3D » ouvre le MODULE Calepinage du lead :
  // la porte serveur `depuis-lead` est IDEMPOTENTE (un lead qui a déjà un
  // calepinage ouvert reçoit CELUI-LÀ), puis l'atelier s'ouvre sur l'onglet
  // « Reprise de la visite », qui lit le relevé du serveur. Plus aucune
  // mesure ne part en query params vers l'ancien atelier lead : elles n'y
  // avaient aucun effet persistant (C-ACAL-010).
  const ouvrirAtelier = async () => {
    try {
      const res = await calepinageApi.calepinages.depuisLead(visite.lead)
      const id = res?.data?.calepinage
      if (!id) {
        toast.error('Module Calepinage : le serveur n’a rendu aucun calepinage — rien n’a été ouvert.')
        return
      }
      navigate(`/calepinage/${id}?onglet=reprise-visite`)
    } catch (err) {
      // Le refus du serveur, lu par l'extracteur partagé (jamais un message générique).
      toast.error(`Module Calepinage : ${apiErrorMessage(err, 'le calepinage n’a pas pu être ouvert.')}`)
    }
  }

  // AVIS25 — raccourcis clavier (annoncés à l'écran) : V valider, R renvoyer,
  // ←/→ visite précédente / suivante. Jamais dans un champ de saisie ni dans
  // une boîte de dialogue ouverte ; les touches avec Ctrl/Alt/Méta restent au
  // navigateur. Le gestionnaire lit toujours les actions du dernier rendu.
  const actions = useRef({})
  useEffect(() => {
    actions.current = { valider, validant, renvoiOuvert, precedente, suivante, onNaviguer, statut: visite.statut }
  })
  useEffect(() => {
    const surTouche = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      const a = actions.current
      if (a.renvoiOuvert) return
      const touche = e.key
      if ((touche === 'v' || touche === 'V') && a.statut === 'terminee' && !a.validant) {
        e.preventDefault()
        a.valider()
      } else if ((touche === 'r' || touche === 'R') && (a.statut === 'terminee' || a.statut === 'validee')) {
        e.preventDefault()
        setRenvoiOuvert(true)
      } else if (touche === 'ArrowRight' && a.suivante) {
        e.preventDefault()
        a.onNaviguer(a.suivante)
      } else if (touche === 'ArrowLeft' && a.precedente) {
        e.preventDefault()
        a.onNaviguer(a.precedente)
      }
    }
    window.addEventListener('keydown', surTouche)
    return () => window.removeEventListener('keydown', surTouche)
  }, [])

  const completude = visite.completude
  const manquants = completude?.manquants ?? []

  return (
    <div className="space-y-4">
      <Button type="button" variant="ghost" onClick={onRetour}>← Retour à la liste</Button>
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold">{titreVisite(visite)}</h3>
          {(estVisitePointEau(visite) || estVisiteCi(visite)) && (
            <p className="text-xs text-muted-foreground">{visite.client_panel?.lead_nom ?? `Visite #${visite.id}`}</p>
          )}
        </div>
        <Badge tone="neutral">{STATUT_VISITE_LABEL[visite.statut] ?? visite.statut}</Badge>
      </div>

      {/* AVIS25 — complétude en tête : le chiffre vient du serveur, jamais recalculé. */}
      {completude && (
        <Card className="p-3" data-testid="visite-completude">
          <p className="text-sm font-medium">
            {completude.pourcent != null
              ? `Complétude : ${completude.pourcent} % (${completude.faits}/${completude.total})`
              : (completude.complet ? 'Visite complète' : `${manquants.length} manquant(s)`)}
          </p>
          {completude.pourcent != null && (
            <div
              role="progressbar" aria-label="Complétude de la visite"
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={completude.pourcent}
              className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted"
            >
              <div className="h-full bg-primary" style={{ width: `${completude.pourcent}%` }} />
            </div>
          )}
        </Card>
      )}

      {/* AVIS25 — deux volets : photos par emplacement à gauche, données et manquants à droite. */}
      <div className="grid gap-3 lg:grid-cols-2" data-testid="visite-deux-volets">
        <Card className="p-3">
          <PhotosParCategorie
            checklist={visite.checklist} visiteId={visite.id}
            modifiable={visite.modifiable} onChanged={onChanged}
          />
        </Card>
        <div className="space-y-3">
          {manquants.length > 0 && (
            <Card className="p-3" data-testid="visite-manquants">
              <p className="text-sm font-medium">Manquants</p>
              <ul className="mt-1 list-disc pl-5 text-xs">
                {manquants.map((m, i) => (
                  <li key={`${m.type}-${m.categorie}-${m.code ?? i}`}>{m.libelle}</li>
                ))}
              </ul>
            </Card>
          )}
          <Card className="p-3">
            <MesuresRecap
              mesures={visite.mesures} checklist={visite.checklist}
              gabarit={visite.gabarit} nonReleves={visite._non_releves}
            />
          </Card>
          {estVisiteCi(visite) && <ReleveCiTable releve={visite.releve_ci} />}
          {/* VISITE-QUALIF — ligne compacte lecture seule (une seule ligne des
              libellés choisis), utile 24-48h au commercial closer sans rouvrir le
              wizard terrain. */}
          <Card className="p-3" data-testid="visite-qualification-resume">
            <p className="text-sm font-medium">Qualification client</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {visite.qualification ? ligneQualification(visite.qualification) : 'Qualification non renseignée.'}
            </p>
          </Card>
          {/* AVIS150 — ce que le client a envoyé avant la visite (lecture seule). */}
          <PreVisitePanel visiteId={visite.id} statut={visite.statut} lectureSeule />
        </div>
      </div>

      {visite.statut === 'terminee' && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={valider} disabled={validant}>Valider (feu vert)</Button>
          <Button type="button" variant="outline" onClick={() => setRenvoiOuvert(true)}>Renvoyer — demander un complément</Button>
          {manquantsRefus.length > 0 && (
            <ul role="alert" data-testid="visite-refus-manquants" className="w-full list-disc pl-5 text-sm text-destructive">
              {manquantsRefus.map((m, i) => (
                <li key={`${m.type}-${m.categorie}-${m.code ?? i}`}>{m.libelle}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {/* ACVI67 — une validation faite par erreur se rouvre d'ici. */}
      {visite.statut === 'validee' && (
        <Button type="button" variant="outline" onClick={() => setRenvoiOuvert(true)}>Renvoyer — demander un complément</Button>
      )}
      {/* AGR422 — l'atelier 3D se construit depuis la TOITURE : pour un relevé
          du point d'eau il n'y a aucun toit à calepiner, le lien est masqué. */}
      {visite.statut === 'validee' && !estVisitePointEau(visite) && (
        <Button type="button" onClick={ouvrirAtelier}>Ouvrir l’atelier 3D</Button>
      )}
      {/* CSV14 — après le feu vert d'une visite C&I : recomposer le devis
          préliminaire avec les mesures. La page n'est ouverte qu'aux rôles
          responsable / admin (route `visites_valider`), comme l'endpoint. */}
      {visite.statut === 'validee' && estVisiteCi(visite) && devisPreliminaire && (
        <div className="space-y-2">
          <Button type="button" variant="outline" onClick={reviser} disabled={revision.envoi}>
            Préparer le devis révisé
          </Button>
          {revision.refus && (
            <p role="alert" className="text-xs text-destructive">
              {revision.refus.message}
              {revision.refus.champ ? ` (champ : ${revision.refus.champ})` : ''}
            </p>
          )}
          {revision.resultat && <DevisReviseRecap resultat={revision.resultat} />}
        </div>
      )}

      {(visite.statut === 'terminee' || visite.statut === 'validee') && (
        <p className="text-xs text-muted-foreground" data-testid="visite-raccourcis">
          Raccourcis : V valider · R renvoyer · ← visite précédente · → visite suivante
        </p>
      )}

      {renvoiOuvert && (
        <RenvoyerDialog
          open
          onOpenChange={setRenvoiOuvert}
          visite={visite}
          onRenvoye={onChanged}
        />
      )}
    </div>
  )
}

export default function VisiteBureauEtudesPage() {
  const [visites, setVisites] = useState([])
  const [loading, setLoading] = useState(true)
  const [detailId, setDetailId] = useState(null)
  const [detail, setDetail] = useState(null)
  const detailIdRef = useRef(null)

  const load = useCallback(() => {
    setLoading(true)
    // ADCG50 : liste paginée, triée ici par statut — toutes les pages, jamais la 1ʳᵉ seule.
    lireToutesLesPages((p) => visitesApi.getVisites(p))
      .then((rows) => {
        // ACVI67 — à revoir d'abord, puis les validées (renvoi possible).
        setVisites([
          ...rows.filter((v) => v.statut === 'terminee'),
          ...rows.filter((v) => v.statut === 'validee'),
        ])
      })
      .catch(() => toast.error('Chargement des visites impossible.'))
      .finally(() => setLoading(false))
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial au montage (D-ENF22)
  useEffect(() => { load() }, [load])

  const ouvrir = (id) => {
    setDetailId(id)
    detailIdRef.current = id
    // AERR112 — la dernière visite demandée l'emporte (réponse d'une ancienne ignorée) ;
    // « introuvable » seulement sur un 404.
    visitesApi.getVisite(id)
      .then((res) => { if (detailIdRef.current === id) setDetail(res.data) })
      .catch((err) => {
        if (detailIdRef.current !== id) return
        toast.error(err?.response?.status === 404
          ? 'Visite introuvable.' : 'Lecture impossible. Réessayez.')
      })
  }

  const surChangement = () => {
    visitesApi.getVisite(detailId).then((res) => setDetail(res.data))
    load()
  }

  if (detailId && detail) {
    const rang = visites.findIndex((v) => v.id === detailId)
    return (
      <div className="page max-w-[1100px]">
        <DetailVisite
          key={detail.id}
          visite={detail}
          precedente={rang > 0 ? visites[rang - 1].id : null}
          suivante={rang >= 0 && rang < visites.length - 1 ? visites[rang + 1].id : null}
          onNaviguer={ouvrir}
          onRetour={() => { detailIdRef.current = null; setDetailId(null); setDetail(null) }}
          onChanged={surChangement}
        />
      </div>
    )
  }

  return (
    <div className="page max-w-[760px]">
      <PageHeader title="Revue technique" subtitle="Visites terminées, en attente du feu vert bureau d'études" />
      {loading ? (
        <Spinner />
      ) : visites.length === 0 ? (
        <EmptyState title="Aucune visite à revoir" description="Toutes les visites terminées ont été traitées." />
      ) : (
        <ul className="space-y-2">
          {visites.map((v) => (
            <li key={v.id}>
              <Card
                role="button" tabIndex={0}
                className="flex min-h-11 cursor-pointer items-center justify-between gap-3 p-3"
                onClick={() => ouvrir(v.id)}
                onKeyDown={(e) => { if (e.key === 'Enter') ouvrir(v.id) }}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{v.lead_nom}</p>
                  <p className="text-xs text-muted-foreground">{v.ville}</p>
                </div>
                <Badge tone={v.complet ? 'success' : 'neutral'}>
                  {v.statut === 'validee' ? STATUT_VISITE_LABEL.validee : 'À revoir'}
                </Badge>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
