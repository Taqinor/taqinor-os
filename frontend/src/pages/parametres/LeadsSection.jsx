// Onglet « Leads » de la page Paramètres (responsable/installateur par défaut,
// parrainage, étiquettes & motifs CRM, canaux/sources). Restylé sur le système
// de design (@/ui) ; champs, libellés et comportement identiques.
import { useEffect, useState } from 'react'
import { Plus, Trash2, Archive, ArchiveRestore, Lock } from 'lucide-react'
import {
  Card, CardContent, Input, Switch, Label, Badge, IconButton, Button, Spinner,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { proposerRamadan, datesRamadanASaisir } from '../../lib/hijriDate'
import { SectionTitle, Field, ChampMontant, ErreurChamp } from './peComponents'
import EquipesCommercialesSection from './EquipesCommercialesSection'
import MessageTemplatesCrmSection from './MessageTemplatesCrmSection'
import parametresApi from '../../api/parametresApi'
import { majVerrouProfil } from '../../features/parametres/store/parametresSlice'
import EchecLecture from './EchecLecture'
import useDroitsReglages from './useDroitsReglages'
import { PhraseLectureSeule } from './SectionEnregistrement'

// Sentinel pour l'option « aucun » : Radix Select n'autorise pas la valeur ''.
const NONE = '__none__'

// L777 — petit indicateur de chargement / liste vide réutilisable.
function ListState({ loading, empty, children }) {
  if (loading) return (
    <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
      <Spinner className="size-3.5 text-primary" /> Chargement…
    </div>
  )
  if (empty) return (
    <p className="py-2 text-xs text-muted-foreground">Aucun élément.</p>
  )
  return children
}

// CIQ417 — message d'erreur d'un refus 400 `{champ: [msg]}` (ou `{detail}`).
function messageErreurChamp(err, champ) {
  const data = err?.response?.data
  const brut = data?.[champ] ?? data?.detail
  if (Array.isArray(brut)) return brut.join(' ')
  return typeof brut === 'string' && brut ? brut : 'Enregistrement impossible.'
}

export default function LeadsSection({
  form, set, setForm, assignables, profile, dispatch,
  tags, newTag, setNewTag, addTag, renameTag, delTag, archiveTag, setTagColor,
  motifs, newMotif, setNewMotif, addMotif, renameMotif, delMotif, archiveMotif,
  canaux, newCanal, setNewCanal, addCanal, renameCanal, delCanal, archiveCanal,
  refLoading = {}, echecs = {}, relire = {},
}) {
  // TP-42 — étiquettes, motifs et canaux s'écrivent par l'administrateur seul.
  // Sans `parametres_modifier`, la page dit déjà la lecture seule.
  const { admin, reglages } = useDroitsReglages()

  // ── CIQ417 ── responsable des leads commerciaux et industriels ───────────
  // Enregistré à part (PATCH de CE champ seul) : il ne voyage jamais avec le
  // reste du profil, donc ne peut ni être écrasé ni écraser un autre réglage.
  // Vide (« Comme les autres leads ») = null côté serveur.
  const [respPro, setRespPro] = useState(
    profile?.responsable_leads_pro ?? null)
  const [respProErreur, setRespProErreur] = useState('')
  useEffect(() => {
    let vivant = true
    Promise.resolve()
      .then(() => parametresApi.getProfile?.())
      .then(r => {
        if (vivant && r?.data && 'responsable_leads_pro' in r.data) {
          setRespPro(r.data.responsable_leads_pro ?? null)
        }
      })
      .catch(() => {})
    return () => { vivant = false }
  }, [])
  const choisirRespPro = async (val) => {
    const valeur = val === NONE ? null : Number(val)
    setRespProErreur('')
    try {
      const r = await parametresApi.updateProfile({
        responsable_leads_pro: valeur,
      })
      const serveur = r?.data?.responsable_leads_pro
      setRespPro(serveur === undefined ? valeur : serveur)
      // APAR73 — le verrou du profil avance (le « Enregistrer » suivant porte
      // ce nouvel horodatage) sans resynchroniser le formulaire.
      dispatch?.(majVerrouProfil(r?.data?.updated_at))
    } catch (err) {
      setRespProErreur(messageErreurChamp(err, 'responsable_leads_pro'))
    }
  }

  // Met à jour un champ FK du formulaire ('' = aucun) depuis le Select.
  const setFk = (name) => (val) =>
    setForm(f => ({ ...f, [name]: val === NONE ? '' : val }))

  // ── CAD37 ── Ramadan : rappel visible + PROPOSITION hégirienne ───────────
  // Le calendrier hégirien glisse : les deux dates doivent être retapées
  // chaque année, et tant qu'elles sont vides la branche Ramadan est morte —
  // les appels sonnent de 09 h à 20 h en plein jeûne. On RAPPELLE, on
  // PROPOSE, et on ne pose jamais une date tout seul : le bouton remplit les
  // deux champs, c'est l'enregistrement de la page qui les valide.
  const ramadanASaisir = datesRamadanASaisir(
    form.ramadan_debut, form.ramadan_fin)
  const ramadanPropose = ramadanASaisir ? proposerRamadan() : null
  const appliquerRamadanPropose = () => {
    if (!ramadanPropose) return
    setForm(f => ({
      ...f,
      ramadan_debut: ramadanPropose.debut,
      ramadan_fin: ramadanPropose.fin,
    }))
  }

  return (
    <>
      {/* Leads — responsable par défaut */}
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <SectionTitle label="Leads" icon={<><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></>}/>
          <p className="mb-3.5 text-[11.5px] text-muted-foreground">
            Responsable assigné automatiquement aux nouveaux leads (site web et
            création manuelle) quand aucun responsable n'est choisi.
          </p>
          <EchecLecture erreur={echecs.assignables} onRetry={relire.assignables} />
          <h4 className="mb-2 mt-5 border-t border-border pt-3 text-xs font-semibold text-foreground">Attribution</h4>
          <Field label="Responsable des nouveaux leads" htmlFor="pe-resp-leads">
            <Select value={form.responsable_defaut_leads ? String(form.responsable_defaut_leads) : NONE}
                    onValueChange={setFk('responsable_defaut_leads')}>
              <SelectTrigger id="pe-resp-leads"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>— Aucun (laisser non assigné) —</SelectItem>
                {assignables.map(u => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    {u.username}{u.poste ? ` — ${u.poste}` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <p className="mb-1 mt-3.5 text-[12.5px] text-muted-foreground">
            Responsable des leads de type commercial ou industriel. Laisser
            « Comme les autres leads » = le responsable par défaut ci-dessus.
          </p>
          <Field label="Responsable des leads commerciaux et industriels" htmlFor="pe-resp-leads-pro">
            <Select value={respPro ? String(respPro) : NONE}
                    onValueChange={choisirRespPro}>
              <SelectTrigger id="pe-resp-leads-pro"
                             aria-invalid={respProErreur ? true : undefined}
                             aria-describedby={respProErreur ? 'pe-resp-leads-pro-err' : undefined}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Comme les autres leads</SelectItem>
                {assignables.map(u => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    {u.username}{u.poste ? ` — ${u.poste}` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {respProErreur && (
            <p id="pe-resp-leads-pro-err" role="alert"
               className="mt-1 text-xs text-destructive">
              {respProErreur}
            </p>
          )}
          <p className="mb-1 mt-3.5 text-[12.5px] text-muted-foreground">
            Installateur (technicien) assigné automatiquement aux nouveaux
            chantiers quand aucun n'est choisi. Laisser vide = le créateur
            du chantier (comportement actuel).
          </p>
          <Field label="Installateur des nouveaux chantiers" htmlFor="pe-default-installer">
            <Select value={form.default_installer ? String(form.default_installer) : NONE}
                    onValueChange={setFk('default_installer')}>
              <SelectTrigger id="pe-default-installer"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>— Aucun (créateur du chantier) —</SelectItem>
                {assignables.map(u => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    {u.username}{u.poste ? ` — ${u.poste}` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <h4 className="mb-2 mt-5 border-t border-border pt-3 text-xs font-semibold text-foreground">Parrainage</h4>
          <p className="mb-2 mt-3.5 text-[12.5px] text-muted-foreground">
            Programme de parrainage : récompense par défaut pré-remplie sur
            chaque nouveau parrainage (écran CRM → Parrainage).
          </p>
          <label className="mb-2 flex items-center gap-2 text-sm text-foreground">
            <Switch name="referral_enabled"
                    checked={!!form.referral_enabled}
                    onCheckedChange={v => setForm(f => ({ ...f, referral_enabled: v }))} />
            Activer le programme de parrainage
          </label>
          <ChampMontant administrateur label="Récompense de parrainage (DH)" htmlFor="pe-referral-reward">
            <Input id="pe-referral-reward" type="number" step="any"
                   name="referral_reward" value={form.referral_reward}
                   onChange={set} />
          </ChampMontant>
          <h4 className="mb-2 mt-5 border-t border-border pt-3 text-xs font-semibold text-foreground">Premier contact</h4>
          {/* WR12/FG28 — délai SLA de première prise de contact (heures). */}
          <p className="mb-1 mt-3.5 text-[12.5px] text-muted-foreground">
            Délai maximum avant la première prise de contact sur un nouveau
            lead. Au-delà, le lead est signalé « non contacté » (badge kanban +
            filtre SLA). 0 = SLA désactivé.
          </p>
          <Field label="Délai SLA de premier contact (heures)" htmlFor="pe-lead-sla-hours">
            <Input id="pe-lead-sla-hours" type="number" min="0" step="1"
                   name="lead_sla_hours" value={form.lead_sla_hours}
                   onChange={set} />
          </Field>
          <h4 className="mb-2 mt-5 border-t border-border pt-3 text-xs font-semibold text-foreground">Heures de contact</h4>
          {/* MRY28/MRY8 — fenêtres d'appel : décident quand une touche du
              moteur de relances tombe (`crm.horaires.prochain_creneau_appel`)
              et servent de base au KPI « premier contact » en minutes
              ouvrées. Les jours ouvrés/fériés restent portés par
              Paramètres → Notifications (WorkingHoursConfig/Holiday). */}
          <p className="mb-1 mt-3.5 text-[12.5px] text-muted-foreground">
            Fenêtres de contact : heures pendant lesquelles le moteur de
            relances peut poser une touche. Les messages (WhatsApp / e-mail)
            partent à partir de « Début des messages », les appels seulement
            à partir de « Début des appels » — la journée téléphonique
            commence plus tard qu'un message écrit. Le vendredi, la pause de
            prière est respectée pour les appels ; pendant le Ramadan (dates
            laissées vides = hors Ramadan), une fenêtre plus courte
            s'applique aux deux.
          </p>
          {/* CAD37 — rappel + proposition hégirienne. Le bandeau ne s'affiche
              que tant qu'aucune date ne couvre l'année en cours ; il
              disparaît dès que les deux champs sont remplis. */}
          {ramadanASaisir && (
            <div role="status" data-testid="cad37-rappel-ramadan"
                 className="mb-2 mt-3.5 rounded-md border border-amber-300 bg-amber-50 p-2.5
                            text-[12.5px] text-amber-900 dark:border-amber-700/60
                            dark:bg-amber-950/40 dark:text-amber-100">
              <p>
                Les dates du Ramadan ne sont pas renseignées pour cette année :
                la fenêtre de contact du Ramadan ne s'appliquera pas, et les
                appels partiront aux heures normales.
              </p>
              {ramadanPropose ? (
                <p className="mt-1.5">
                  Proposition à vérifier (calendrier hégirien{' '}
                  {ramadanPropose.anneeHegirienne}) :{' '}
                  <strong>{ramadanPropose.debut}</strong> →{' '}
                  <strong>{ramadanPropose.fin}</strong>. Les dates officielles
                  sont annoncées chaque année : corrigez-les si besoin, puis
                  enregistrez.
                  <Button type="button" size="sm" variant="outline"
                          className="ml-2 align-middle"
                          onClick={appliquerRamadanPropose}>
                    Utiliser cette proposition
                  </Button>
                </p>
              ) : (
                <p className="mt-1.5">
                  Saisissez les deux dates ci-dessous.
                </p>
              )}
            </div>
          )}
          <div className="mb-1 grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4">
            <Field label="Début des messages" htmlFor="pe-message-heure-debut">
              <Input id="pe-message-heure-debut" type="time"
                     name="message_heure_debut" value={form.message_heure_debut}
                     onChange={set} />
            </Field>
            <Field label="Début des appels" htmlFor="pe-appel-heure-debut">
              <Input id="pe-appel-heure-debut" type="time"
                     name="appel_heure_debut" value={form.appel_heure_debut}
                     onChange={set} />
            </Field>
            <Field label="Fin des appels" htmlFor="pe-appel-heure-fin">
              <Input id="pe-appel-heure-fin" type="time"
                     name="appel_heure_fin" value={form.appel_heure_fin}
                     onChange={set} />
            </Field>
            <Field label="Vendredi — début de pause" htmlFor="pe-vendredi-pause-debut">
              <Input id="pe-vendredi-pause-debut" type="time"
                     name="vendredi_pause_debut" value={form.vendredi_pause_debut}
                     onChange={set} />
            </Field>
            <Field label="Vendredi — fin de pause" htmlFor="pe-vendredi-pause-fin">
              <Input id="pe-vendredi-pause-fin" type="time"
                     name="vendredi_pause_fin" value={form.vendredi_pause_fin}
                     onChange={set} />
            </Field>
            <Field label="Ramadan — début" htmlFor="pe-ramadan-debut">
              <Input id="pe-ramadan-debut" type="date"
                     name="ramadan_debut" value={form.ramadan_debut}
                     onChange={set} />
            </Field>
            <Field label="Ramadan — fin" htmlFor="pe-ramadan-fin">
              <Input id="pe-ramadan-fin" type="date"
                     name="ramadan_fin" value={form.ramadan_fin}
                     onChange={set} />
            </Field>
            <Field label="Ramadan — début des appels" htmlFor="pe-ramadan-appel-debut">
              <Input id="pe-ramadan-appel-debut" type="time"
                     name="ramadan_appel_debut" value={form.ramadan_appel_debut}
                     onChange={set} />
            </Field>
            <Field label="Ramadan — fin des appels" htmlFor="pe-ramadan-appel-fin">
              <Input id="pe-ramadan-appel-fin" type="time"
                     name="ramadan_appel_fin" value={form.ramadan_appel_fin}
                     onChange={set} />
            </Field>
          </div>
          <Field label="Objectif premier contact (minutes ouvrées)" htmlFor="pe-premier-contact-objectif">
            <Input id="pe-premier-contact-objectif" type="number" min="1" step="1"
                   name="premier_contact_objectif_min"
                   value={form.premier_contact_objectif_min}
                   onChange={set} />
          </Field>
          <h4 className="mb-2 mt-5 border-t border-border pt-3 text-xs font-semibold text-foreground">Répartition automatique</h4>
          {/* XSAL11 — round-robin équilibré, OFF par défaut (comportement
              actuel inchangé). ON : rotation entre commerciaux actifs en
              sautant qui dépasse le plafond de leads ouverts ci-dessous. */}
          <p className="mb-1 mt-3.5 text-[12.5px] text-muted-foreground">
            Répartit automatiquement les leads entrants (site + création
            manuelle sans responsable). Si une équipe est marquée « Reçoit les
            nouveaux leads » (Équipes commerciales ci-dessous), les nouveaux
            leads tournent entre ses membres actifs, le moins chargé d'abord ;
            sinon, la rotation se fait entre tous les utilisateurs au rôle
            Commercial. Ceux qui ont déjà atteint le plafond de leads ouverts
            sont sautés ; repli sur le responsable par défaut si tous sont au
            plafond.
          </p>
          <label className="mb-2 flex items-center gap-2 text-sm text-foreground">
            <Switch name="round_robin_leads_actif"
                    checked={!!form.round_robin_leads_actif}
                    onCheckedChange={v => setForm(f => ({ ...f, round_robin_leads_actif: v }))} />
            Activer l'affectation round-robin équilibrée
          </label>
          <Field label="Plafond de leads ouverts par commercial" htmlFor="pe-round-robin-plafond">
            <Input id="pe-round-robin-plafond" type="number" min="1" step="1"
                   name="round_robin_plafond_leads_ouverts"
                   value={form.round_robin_plafond_leads_ouverts}
                   onChange={set} />
          </Field>
        </CardContent>
      </Card>

      {/* CRM — Étiquettes & motifs */}
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <SectionTitle label="CRM — Étiquettes & motifs" icon={<><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></>}/>
          <p className="mb-3.5 text-[11.5px] text-muted-foreground">
            Étiquettes et motifs de perte proposés sur les leads. Le texte
            libre reste possible ; les leads existants ne changent pas.
          </p>
          {!admin && reglages && <PhraseLectureSeule />}
          <Label className="mb-1 block">Étiquettes</Label>
          <EchecLecture erreur={echecs.tags} onRetry={relire.tags} />
          <ListState loading={refLoading.tags} empty={!echecs.tags && tags.length === 0}>
            {tags.map(t => (
              <div key={t.id}
                   className={['mb-1.5 flex flex-wrap items-center gap-1.5',
                     t.archived ? 'opacity-50' : ''].join(' ')}>
                {/* L781 — couleur de l'étiquette (color-picker persistant). */}
                <input type="color" aria-label={`Couleur de l'étiquette ${t.nom}`}
                       disabled={!admin}
                       value={t.couleur || '#6b7280'}
                       onChange={e => setTagColor(t, e.target.value)}
                       className="size-8 shrink-0 cursor-pointer rounded-md border border-input bg-card p-[3px]" />
                {/* ERR102 — re-monte le champ si le serveur normalise le nom. */}
                <Input key={t.nom} className="min-w-[10rem] flex-1" defaultValue={t.nom}
                       disabled={!admin}
                       onBlur={e => renameTag(t, e.target.value)} />
                <ErreurChamp champ={`etiquette-${t.id}-nom`} />
                {/* L780 — compteur d'usage (suppression bloquée si > 0). */}
                {t.en_usage > 0 && <Badge tone="neutral">{t.en_usage} lead(s)</Badge>}
                {/* L778 — archiver/réactiver. */}
                {admin && (
                  <>
                    <IconButton size="md" variant="outline"
                                label={t.archived ? "Réactiver l'étiquette" : "Archiver l'étiquette"}
                                onClick={() => archiveTag(t)}>
                      {t.archived
                        ? <ArchiveRestore className="size-4" aria-hidden="true" />
                        : <Archive className="size-4" aria-hidden="true" />}
                    </IconButton>
                    <IconButton size="md" variant="outline" label="Supprimer l'étiquette"
                                className="text-destructive hover:text-destructive disabled:text-muted-foreground"
                                disabled={t.en_usage > 0}
                                title={t.en_usage > 0
                                  ? `${t.en_usage} lead(s) utilisent cette étiquette — archivez-la`
                                  : 'Supprimer'}
                                onClick={() => delTag(t)}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </IconButton>
                  </>
                )}
              </div>
            ))}
          </ListState>
          {admin && (
            <div className="mb-3.5 mt-1.5 flex gap-1.5">
              <Input className="flex-1" placeholder="Nouvelle étiquette" value={newTag}
                     onChange={e => setNewTag(e.target.value)}
                     onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag() } }} />
              <Button type="button" onClick={addTag}><Plus className="size-4" aria-hidden="true" /></Button>
            </div>
          )}
          <Label className="mb-1 block">Motifs de perte</Label>
          <EchecLecture erreur={echecs.motifs} onRetry={relire.motifs} />
          <ListState loading={refLoading.motifs} empty={!echecs.motifs && motifs.length === 0}>
            {motifs.map(m => (
              <div key={m.id}
                   className={['mb-1.5 flex flex-wrap items-center gap-1.5',
                     m.archived ? 'opacity-50' : ''].join(' ')}>
                {/* ERR102 — re-monte le champ si le serveur normalise le nom. */}
                <Input key={m.nom} className="min-w-[10rem] flex-1" defaultValue={m.nom}
                       disabled={!admin}
                       onBlur={e => renameMotif(m, e.target.value)} />
                <ErreurChamp champ={`motif-${m.id}-nom`} />
                {/* L779 — compteur d'usage (suppression bloquée si > 0). */}
                {m.en_usage > 0 && <Badge tone="neutral">{m.en_usage} lead(s)</Badge>}
                {/* L778 — archiver/réactiver. */}
                {admin && (
                  <>
                    <IconButton size="md" variant="outline"
                                label={m.archived ? 'Réactiver le motif' : 'Archiver le motif'}
                                onClick={() => archiveMotif(m)}>
                      {m.archived
                        ? <ArchiveRestore className="size-4" aria-hidden="true" />
                        : <Archive className="size-4" aria-hidden="true" />}
                    </IconButton>
                    <IconButton size="md" variant="outline" label="Supprimer le motif"
                                className="text-destructive hover:text-destructive disabled:text-muted-foreground"
                                disabled={m.en_usage > 0}
                                title={m.en_usage > 0
                                  ? `${m.en_usage} lead(s) utilisent ce motif — archivez-le`
                                  : 'Supprimer'}
                                onClick={() => delMotif(m)}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </IconButton>
                  </>
                )}
              </div>
            ))}
          </ListState>
          {admin && (
            <div className="mt-1.5 flex gap-1.5">
              <Input className="flex-1" placeholder="Nouveau motif" value={newMotif}
                     onChange={e => setNewMotif(e.target.value)}
                     onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addMotif() } }} />
              <Button type="button" onClick={addMotif}><Plus className="size-4" aria-hidden="true" /></Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* CRM — Canaux / sources */}
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <SectionTitle label="CRM — Canaux / sources" icon={<><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/></>}/>
          <p className="mb-3.5 text-[11.5px] text-muted-foreground">
            Sources d'où viennent les leads. « Site web » est protégé (utilisé
            par le formulaire du site) et ne peut être ni renommé ni supprimé.
            Un canal déjà utilisé par des leads ne peut pas être supprimé.
          </p>
          {!admin && reglages && <PhraseLectureSeule />}
          <EchecLecture erreur={echecs.canaux} onRetry={relire.canaux} />
          <ListState loading={refLoading.canaux} empty={!echecs.canaux && canaux.length === 0}>
            {canaux.map(c => (
              <div key={c.id}
                   className={['mb-1.5 flex flex-wrap items-center gap-1.5',
                     c.archived ? 'opacity-50' : ''].join(' ')}>
                {/* L783 — un canal protégé est en lecture seule avec indice. */}
                <div className="relative min-w-[10rem] flex-1">
                  {/* ERR102 — re-monte le champ si le serveur normalise le libellé. */}
                  <Input key={c.libelle} className="w-full" defaultValue={c.libelle}
                         readOnly={c.protege}
                         disabled={!admin}
                         title={c.protege ? 'protégé (webhook site)' : undefined}
                         onBlur={c.protege ? undefined : e => renameCanal(c, e.target.value)} />
                  <ErreurChamp champ={`canal-${c.id}-nom`} />
                </div>
                {/* L782 — compte de leads en_usage en badge. */}
                <Badge tone="neutral">{c.en_usage ?? 0} lead(s)</Badge>
                {c.protege
                  ? (
                    <Badge tone="info" title="protégé (webhook site)">
                      <Lock className="mr-0.5 size-3" aria-hidden="true" /> protégé
                    </Badge>
                  )
                  : admin && (
                    <>
                      {/* L778 — archiver/réactiver. */}
                      <IconButton size="md" variant="outline"
                                  label={c.archived ? 'Réactiver le canal' : 'Archiver le canal'}
                                  onClick={() => archiveCanal(c)}>
                        {c.archived
                          ? <ArchiveRestore className="size-4" aria-hidden="true" />
                          : <Archive className="size-4" aria-hidden="true" />}
                      </IconButton>
                      <IconButton size="md" variant="outline" label="Supprimer le canal"
                                  className="text-destructive hover:text-destructive disabled:text-muted-foreground"
                                  disabled={c.en_usage > 0}
                                  title={c.en_usage > 0 ? `${c.en_usage} lead(s) utilisent ce canal — archivez-le` : 'Supprimer'}
                                  onClick={() => delCanal(c)}>
                        <Trash2 className="size-4" aria-hidden="true" />
                      </IconButton>
                    </>
                  )}
              </div>
            ))}
          </ListState>
          {admin && (
            <div className="mt-1.5 flex gap-1.5">
              <Input className="flex-1" placeholder="Nouveau canal" value={newCanal}
                     onChange={e => setNewCanal(e.target.value)}
                     onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCanal() } }} />
              <Button type="button" onClick={addCanal}><Plus className="size-4" aria-hidden="true" /></Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ZSAL3 — Équipes commerciales (admin CRUD). */}
      <EquipesCommercialesSection assignables={assignables} />

      {/* FG36/XSAL17 — Modèles de messages CRM ({lien_rdv} entre autres). */}
      <MessageTemplatesCrmSection />
    </>
  )
}
