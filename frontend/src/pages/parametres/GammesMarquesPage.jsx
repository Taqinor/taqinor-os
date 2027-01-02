import { useEffect, useState } from 'react'
import useFormulaireReglages from './useFormulaireReglages'
import { Layers, Tags } from 'lucide-react'
import ventesApi from '../../api/ventesApi'
import { PRODUCT_CATEGORIES } from '../../features/ventes/solar'
import { Button, Input, Label, Switch, CarteContenu } from '../../ui'
import { toast } from '../../ui/confirm'
import { PageChargement, PageReglages } from './EtatsSection'
import { useFormulaireReglage } from './useFormulaireReglage'
import { ChampsReglage, BarreReglage } from './FormulaireReglage'
import { Field, ErreurChamp } from './peComponents'
import { frErrDetail } from '../../lib/frErr'
import { TableauLignes } from '../../ui/TableauDefilant'
import useCanModifierParametres from '../../features/parametres/useCanModifierParametres'

/* ============================================================================
   PVMRQ (fondateur 18/08/2026) — Paramètres → Gammes & marques
   (`ventes.ParametresGammes`, singleton par société, endpoint SANS id dans
   l'URL — `ventesApi.getParametresGammes`/`updateParametresGammes`, même
   patron get-or-create que `ParametresTresorerieView`/AchatsParametresPage).

   Deux réglages, un seul écran :
   (a) « offre à deux gammes » : bascule + libellés RENOMMABLES (le fondateur
       peut appeler « Premium » → « Luxe » sans toucher au code — les clés
       internes de `marques` restent les SLOTS FIXES 'Essentielle'/'Premium',
       jamais le libellé affiché, exactement comme documenté sur le modèle
       backend `ParametresGammes`) ;
   (b) marque préférée PAR GAMME ET PAR RÔLE de composition automatique — les
       rôles sont rendus depuis `PRODUCT_CATEGORIES` (solar.js), le MIROIR
       frontend exact de `ROLES_AUTO_COMPOSITION` (backend). Un champ vide =
       « aucune préférence, choisir comme aujourd'hui » (comportement
       historique inchangé) ; une marque texte GAGNE TOUJOURS côté générateur
       (`autoFillLines`) — zéro correspondance en stock ⇒ zéro produit sur
       cette ligne, JAMAIS un repli silencieux sur une autre marque.

   Quand « deux gammes » est désactivé, seule la colonne Essentielle est
   éditable : la carte Premium reste en base (jamais supprimée) mais inactive
   — même règle que documentée sur le modèle (`marques` garde ses deux clés,
   le sélecteur de lecture ignore juste celle qui n'est pas utilisée).
   ========================================================================== */

const SLOT_ESSENTIELLE = 'Essentielle'
const SLOT_PREMIUM = 'Premium'

const emptyForm = {
  deux_gammes: false,
  nom_essentielle: SLOT_ESSENTIELLE,
  nom_premium: SLOT_PREMIUM,
  marques: { [SLOT_ESSENTIELLE]: {}, [SLOT_PREMIUM]: {} },
}

// Forme unique (rôles triés, sans vide) : effacer ce qu'on vient de taper
// revient bien au point de départ.
function normalizeMarques(marques) {
  const src = marques && typeof marques === 'object' ? marques : {}
  const gamme = (slot) => Object.fromEntries(Object.entries(src[slot] || {})
    .filter(([, marque]) => marque).sort(([x], [y]) => x.localeCompare(y)))
  return { [SLOT_ESSENTIELLE]: gamme(SLOT_ESSENTIELLE), [SLOT_PREMIUM]: gamme(SLOT_PREMIUM) }
}

const depuisServeur = (data = {}) => ({
  deux_gammes: !!data.deux_gammes,
  nom_essentielle: data.nom_essentielle || SLOT_ESSENTIELLE,
  nom_premium: data.nom_premium || SLOT_PREMIUM,
  marques: normalizeMarques(data.marques),
})

const NOMS = {
  deux_gammes: 'Offre à deux gammes',
  nom_essentielle: 'Libellé Essentielle',
  nom_premium: 'Libellé Premium',
  marques: 'Marques préférées par rôle',
}

const lire = () => ventesApi.getParametresGammes().then((r) => depuisServeur(r.data ?? {}))

export default function GammesMarquesPage() {
  const { setId, form, setForm, loading, setLoading, setField } = useFormulaireReglages(emptyForm)
  // AERR124 — lecture ratée : formulaire verrouillé (jamais d'écrasement par les valeurs vides).
  const [echecLecture, setEchecLecture] = useState(false)
  const [essai, setEssai] = useState(0)
  const formulaire = useFormulaireReglage(form, { lire, poser: setForm, noms: NOMS })
  const { recaler } = formulaire
  const reessayer = () => { setLoading(true); setEssai((n) => n + 1) }
  const peutModifier = useCanModifierParametres()

  useEffect(() => {
    let active = true
    ventesApi.getParametresGammes()
      .then((r) => {
        if (!active) return
        setEchecLecture(false)
        const data = r.data ?? {}
        setId(data.id ?? null)
        setForm(depuisServeur(data))
        recaler()
      })
      .catch(() => { if (active) setEchecLecture(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [setId, setForm, setLoading, essai, recaler])

  const setMarque = (slot, role, value) => setForm((f) => ({
    ...f,
    marques: normalizeMarques({
      ...f.marques,
      [slot]: { ...(f.marques[slot] || {}), [role]: value },
    }),
  }))

  const enregistrer = () => {
    if (echecLecture || !peutModifier || !formulaire.modifie) return
    formulaire.enregistrer((changes) => ventesApi.updateParametresGammes(changes)
      .then((r) => {
        const data = r.data ?? {}
        setId(data.id ?? null)
        setForm((f) => depuisServeur({ ...f, ...data }))
        toast.success('Réglages « Gammes & marques » enregistrés.')
      })
      .catch((e) => {
        toast.error(frErrDetail(e, "L'enregistrement a échoué."))
        throw e
      }))
  }

  if (loading) return <PageChargement />

  return (
    <PageReglages titre="Gammes &amp; marques"
      sousTitre={
        <>
          Offre à une ou deux gammes, libellés affichés, et marque préférée par
          gamme et par rôle de composition automatique du devis.
        </>
      }>

      {echecLecture && (
        <p role="alert" className="mb-3 flex flex-wrap items-center gap-2 text-sm text-destructive">
          Réglages illisibles — la lecture a échoué, l’enregistrement est bloqué.
          <Button type="button" size="sm" variant="outline" onClick={reessayer}>Réessayer</Button>
        </p>)}
      <form noValidate className="flex flex-col gap-4"
        onSubmit={(e) => { e.preventDefault(); enregistrer() }}>
        <fieldset disabled={!peutModifier} className="contents">
        <ChampsReglage formulaire={formulaire}>
        <CarteContenu contenu="flex flex-col gap-3 pt-4 sm:pt-5">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Layers className="size-4 text-muted-foreground" aria-hidden="true" />
            Offre à deux gammes
          </h2>
          <Field champ="deux_gammes">
          <label className="flex items-center gap-2 text-sm text-foreground">
            <Switch
              id="gm-deux-gammes"
              aria-label="Activer l'offre à deux gammes"
              checked={form.deux_gammes}
              onCheckedChange={(v) => setField('deux_gammes', v)}
            />
            Proposer systématiquement DEUX gammes de devis (une paire de
            devis frères) plutôt qu'une seule
          </label>
          </Field>
          <p className="text-xs text-muted-foreground">
            Désactivé par défaut — comportement historique (une seule
            gamme, aucun choix affiché au client).
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Libellé de la gamme Essentielle" htmlFor="gm-nom-essentielle" champ="nom_essentielle">
              <Input id="gm-nom-essentielle" value={form.nom_essentielle}
                     onChange={(e) => setField('nom_essentielle', e.target.value)} />
            </Field>
            <Field label="Libellé de la gamme Premium" htmlFor="gm-nom-premium" champ="nom_premium">
              <Input id="gm-nom-premium" value={form.nom_premium}
                     onChange={(e) => setField('nom_premium', e.target.value)} />
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">
            Renommer un libellé (ex. « Premium » → « Luxe ») ne touche à
            aucune marque déjà réglée ci-dessous — les préférences restent
            attachées à la gamme, pas à son nom affiché.
          </p>
        </CarteContenu>

        <CarteContenu contenu="flex flex-col gap-3 pt-4 sm:pt-5">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Tags className="size-4 text-muted-foreground" aria-hidden="true" />
            Marques préférées par rôle
          </h2>
          <p className="text-xs text-muted-foreground">
            Un champ vide = aucune préférence (le générateur choisit comme
            aujourd'hui). Une marque saisie GAGNE TOUJOURS : si aucun produit
            de cette marque n'est en stock pour ce rôle, la ligne reste SANS
            produit — jamais une autre marque à la place.
          </p>
          {!form.deux_gammes && (
            <p className="text-xs text-muted-foreground">
              Offre à une seule gamme : seule la colonne « {form.nom_essentielle} »
              est active. La colonne « {form.nom_premium} » reste enregistrée
              mais inactive tant que « Offre à deux gammes » est désactivé.
            </p>
          )}
          <TableauLignes enveloppe="overflow-x-auto" className="w-full text-sm"
            tete={(
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 pr-3 font-medium">Rôle</th>
                  <th className="py-1 pr-3 font-medium">{form.nom_essentielle}</th>
                  {form.deux_gammes && (
                    <th className="py-1 pr-3 font-medium">{form.nom_premium}</th>
                  )}
                </tr>
              </thead>
            )}>
            {PRODUCT_CATEGORIES.map(([role, label]) => (
              <tr key={role} className="border-t border-border/60">
                <td className="py-1.5 pr-3 text-foreground">{label}</td>
                <td className="py-1.5 pr-3">
                  <Input
                    aria-label={`Marque ${form.nom_essentielle} — ${label}`}
                    placeholder="Pas de préférence"
                    value={form.marques[SLOT_ESSENTIELLE]?.[role] ?? ''}
                    onChange={(e) => setMarque(SLOT_ESSENTIELLE, role, e.target.value)}
                  />
                </td>
                {form.deux_gammes && (
                  <td className="py-1.5 pr-3">
                    <Input
                      aria-label={`Marque ${form.nom_premium} — ${label}`}
                      placeholder="Pas de préférence"
                      value={form.marques[SLOT_PREMIUM]?.[role] ?? ''}
                      onChange={(e) => setMarque(SLOT_PREMIUM, role, e.target.value)}
                    />
                  </td>
                )}
              </tr>
            ))}
          </TableauLignes>
          <ErreurChamp champ="marques" />
        </CarteContenu>
        </ChampsReglage>
        </fieldset>
        {/* ADRG13 — sans `parametres_modifier` : aucun bouton « Enregistrer ». */}
        {peutModifier && (
          <BarreReglage formulaire={formulaire} save={enregistrer} desactive={echecLecture} />
        )}
      </form>
    </PageReglages>
  )
}
