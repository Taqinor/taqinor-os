// Onglet « Modèles de documents » de la page Paramètres (D2/N60/N67/N26/N59).
// Édite les portions de TEXTE du devis premium : validité de l'offre, conditions
// générales (titre + puces), garanties, bloc « Bon pour accord » et libellé du
// tampon d'acceptation. Couche purement ÉDITORIALE : laisser un champ VIDE = le
// moteur applique le littéral historique, donc le PDF reste identique tant que
// rien n'est saisi. Aucun statut de devis ni montant n'est touché.
//
// Section autonome (comme StatutsSection) : charge ses propres réglages, édite
// en local, enregistre via parametresApi.updateDocumentTemplates.
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import { useCallback, useEffect, useState } from 'react'
import { Save, CheckCircle2, Plus, Trash2 } from 'lucide-react'
import parametresApi from '../../api/parametresApi'
import { Card, CardContent, Input, Textarea, Button, IconButton, Spinner } from '../../ui'
import { SectionTitle, CarteSection } from './peComponents'
import { BoutonEnregistrer, ChargementSection, LectureEchouee } from './SectionEnregistrement'
import { useResultatEnregistrement } from './enregistrement'
import { useBrouillon } from './useBrouillonGarde'

// Ce que le devis imprime quand un champ reste vide, servi par le moteur
// (`textes_par_defaut`) : jamais recopié ici. Un texte vide est composé par le
// moteur depuis les fiches des produits.
const COMPOSE = 'composé depuis les fiches des produits du devis'

// Une durée écrite à la main contredit la date de fin réelle du devis.
const dureeFixe = (texte) => /validité.*\d+\s*jours/i.test(texte)

// M-9 — tous les textes ne sont pas sur tous les devis (mesuré sur les PDF
// réels) : chaque carte dit où le sien s'imprime.
function OuImprime({ children }) {
  return (
    <p className="text-[12px] text-muted-foreground">
      <strong className="font-medium text-foreground">Où c’est imprimé :</strong> {children}
    </p>
  )
}

// CIQ313 — CGV commerciales et industrielles (`cgv_par_mode`), à côté des CGV
// standard. Aucun texte suggéré : rédaction par un juriste, saisie manuelle.
const MODES_CGV_PRO = [
  ['commercial', 'CGV commerciales'],
  ['industriel', 'CGV industrielles'],
]
const variantePro = (d, mode) => {
  const v = d?.cgv_par_mode?.[mode]
  return {
    titre: typeof v?.titre === 'string' ? v.titre : '',
    bullets: Array.isArray(v?.bullets) ? v.bullets.map(String) : [],
  }
}

// Éditeur de puces d'une variante C&I (même présentation que les CGV standard).
function EditeurCgvPro({ mode, libelle, variante, onChange }) {
  const { titre, bullets } = variante
  const vide = !titre.trim() && !bullets.some(b => b.trim())
  const setBullet = (i, val) => onChange({
    ...variante, bullets: bullets.map((x, j) => (j === i ? val : x)) })
  return (
    <div data-testid={`cgv-pro-${mode}`} className="space-y-2">
      <span className="block text-[12.5px] font-medium text-foreground">{libelle}</span>
      <Input value={titre} aria-label={`Titre — ${libelle}`}
        placeholder="Titre (facultatif)"
        onChange={e => onChange({ ...variante, titre: e.target.value })} />
      <p className="text-[11px] text-muted-foreground">
        Marqueurs admis : <code>{'{echeancier}'}</code>, <code>{'{retenue}'}</code>{' '}
        et <code>{'{tva_note}'}</code>, remplis automatiquement sur le PDF.
      </p>
      <div className="flex flex-col gap-1.5">
        {bullets.map((b, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <Input className="flex-1" value={b} aria-label={`Puce ${i + 1} — ${libelle}`}
              onChange={e => setBullet(i, e.target.value)} />
            <IconButton size="sm" variant="ghost"
              label={`Supprimer la puce ${i + 1} — ${libelle}`}
              onClick={() => onChange({ ...variante, bullets: bullets.filter((_, j) => j !== i) })}>
              <Trash2 className="size-3.5" aria-hidden="true" />
            </IconButton>
          </div>
        ))}
      </div>
      <Button type="button" size="sm" variant="outline"
        aria-label={`Ajouter une puce — ${libelle}`}
        onClick={() => onChange({ ...variante, bullets: [...bullets, ''] })}>
        <Plus className="size-4" aria-hidden="true" /> Ajouter une puce
      </Button>
      {vide && (
        <p className="text-[11px] text-muted-foreground" data-testid={`cgv-pro-${mode}-vide`}>
          Variante vide : reprend les CGV standard.
        </p>
      )}
    </div>
  )
}

// Un champ texte mono-ligne avec libellé + indice du défaut.
function TextField({ label, value, hint, onChange, multiline }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12.5px] font-medium text-foreground">{label}</span>
      {multiline ? (
        <Textarea rows={3} value={value} placeholder={hint}
          onChange={e => onChange(e.target.value)} />
      ) : (
        <Input value={value} placeholder={hint}
          onChange={e => onChange(e.target.value)} />
      )}
      <span className="mt-1 block text-[11px] text-muted-foreground">
        Vide = texte par défaut : <em>{hint}</em>
      </span>
    </label>
  )
}

export default function DocumentsSection() {
  const [form, setForm] = useState(null) // null = chargement
  const [bullets, setBullets] = useState(null)
  const [defauts, setDefauts] = useState({})
  // CIQ313 — variantes C&I ; `null` = non servies (jamais renvoyées).
  const [cgvPro, setCgvPro] = useState(null)
  const [version, setVersion] = useState(1)
  const { resultat, reussir, echouer } = useResultatEnregistrement([form, bullets, cgvPro])
  const [saving, setSaving] = useState(false)
  const peutModifier = useCanModifierParametres() // TP-42
  // AERR56 — lecture rejetée : jamais de formulaire vide enregistrable.
  const [lectureEchouee, setLectureEchouee] = useState(false)
  const { recaler, modifie } = useBrouillon([form, bullets, cgvPro])

  const charger = useCallback(() => {
    parametresApi.getDocumentTemplates()
      .then(r => {
        setLectureEchouee(false)
        const d = r.data || {}
        setDefauts(d.textes_par_defaut || {})
        setForm({
          validite_badge_p1: d.validite_badge_p1 || '',
          validite_onepage: d.validite_onepage || '',
          cgv_titre: d.cgv_titre || '',
          garantie_titre: d.garantie_titre || '',
          garantie_detail: d.garantie_detail || '',
          bpa_titre: d.bpa_titre || '',
          bpa_mention: d.bpa_mention || '',
          acceptance_stamp: d.acceptance_stamp || '',
        })
        setBullets(Array.isArray(d.cgv_bullets) && d.cgv_bullets.length
          ? d.cgv_bullets : null)
        setCgvPro('cgv_par_mode' in d
          ? Object.fromEntries(MODES_CGV_PRO.map(([m]) => [m, variantePro(d, m)]))
          : null)
        setVersion(d.version || 1)
        recaler()
      })
      .catch(() => setLectureEchouee(true))
  }, [recaler])
  useEffect(() => { charger() }, [charger])

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }))

  const indice = (cle) => defauts[cle] || COMPOSE

  // Puces : null = défaut moteur. Première édition → copie du défaut pour éditer.
  const pucesDefaut = defauts.cgv_bullets ?? []
  const editedBullets = bullets ?? pucesDefaut
  const setBullet = (i, val) =>
    setBullets(b => (b ?? pucesDefaut).map((x, j) => (j === i ? val : x)))
  const addBullet = () => setBullets(b => [...(b ?? pucesDefaut), ''])
  const removeBullet = (i) =>
    setBullets(b => (b ?? pucesDefaut).filter((_, j) => j !== i))
  const resetBullets = () => setBullets(null)

  const save = async () => {
    if (!form || lectureEchouee) return
    setSaving(true)
    try {
      const payload = { ...form }
      // Puces : on envoie la liste seulement si elle a été personnalisée
      // (sinon null = repli sur les puces historiques côté moteur).
      payload.cgv_bullets = bullets && bullets.length ? bullets : null
      // CIQ313 — seules les variantes saisies partent ; une variante vide
      // reprend les CGV standard (le serveur écarte les lignes vides).
      if (cgvPro) {
        payload.cgv_par_mode = Object.fromEntries(MODES_CGV_PRO
          .map(([m]) => [m, {
            titre: cgvPro[m].titre.trim(),
            bullets: cgvPro[m].bullets.filter(b => b.trim()),
          }])
          .filter(([, v]) => v.titre || v.bullets.length))
      }
      const res = await parametresApi.updateDocumentTemplates(payload)
      setVersion(res.data?.version || version)
      if (cgvPro && res.data && 'cgv_par_mode' in res.data) {
        setCgvPro(Object.fromEntries(
          MODES_CGV_PRO.map(([m]) => [m, variantePro(res.data, m)])))
      }
      recaler()
      reussir()
    } catch (e) { echouer(e) } finally { setSaving(false) }
  }

  if (lectureEchouee) return <LectureEchouee onRetry={charger} />
  if (form === null) {
    return <ChargementSection />
  }

  return (
    <>
      <div className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
        Personnalisez les <strong>textes</strong> imprimés sur le devis (proposition).
        Laisser un champ <strong>vide</strong> conserve le texte par défaut : le PDF
        reste alors strictement identique. Les montants, les statuts et la mise en
        page ne changent pas. <span className="whitespace-nowrap">Révision actuelle : v{version}.</span>
      </div>

      {/* Validité de l'offre */}
      <CarteSection className="space-y-3 pt-4 sm:pt-5">
          <SectionTitle label="Validité de l’offre"
            icon={<><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></>} />
          <OuImprime>
            le badge, sur le devis résidentiel avec étude seulement ; le format une page, sur
            tous les devis d’une page.
          </OuImprime>
          <TextField label="Badge (page 1)" hint={indice('validite_badge_p1')}
            value={form.validite_badge_p1} onChange={v => set('validite_badge_p1', v)} />
          <TextField label="Format une page" hint={indice('validite_onepage')}
            value={form.validite_onepage} onChange={v => set('validite_onepage', v)} />
      </CarteSection>

      {/* Conditions générales */}
      <CarteSection className="space-y-3 pt-4 sm:pt-5">
          <SectionTitle label="Conditions générales du devis"
            icon={<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></>} />
          <OuImprime>tous les devis, sauf un marché qui a ses propres conditions plus bas.</OuImprime>
          <TextField label="Titre" hint={indice('cgv_titre')}
            value={form.cgv_titre} onChange={v => set('cgv_titre', v)} />
          <div>
            <span className="mb-1 block text-[12.5px] font-medium text-foreground">Puces</span>
            <p className="mb-2 text-[11px] text-muted-foreground">
              Les marqueurs <code>{'{acompte}'}</code>, <code>{'{materiel}'}</code>,
              {' '}<code>{'{solde}'}</code> et <code>{'{tva_note}'}</code> sont remplis
              automatiquement sur le PDF. <code>{'{validite_offre}'}</code> affiche la
              date de fin de validité du devis.
            </p>
            <div className="flex flex-col gap-1.5">
              {editedBullets.map((b, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <Input className="flex-1" value={b}
                    aria-label={`Puce ${i + 1}`}
                    onChange={e => setBullet(i, e.target.value)} />
                  <IconButton size="sm" variant="ghost" label="Supprimer cette puce"
                    onClick={() => removeBullet(i)}>
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </IconButton>
                </div>
              ))}
            </div>
            {editedBullets.some(dureeFixe) && (
              <p role="status" className="mt-2 text-[12px] text-warning">
                Une puce écrit une durée de validité fixe : elle peut contredire la date
                imprimée sur le devis. Mettez <code>{'{validite_offre}'}</code> à la place.
              </p>
            )}
            <div className="mt-2 flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={addBullet}>
                <Plus className="size-4" aria-hidden="true" /> Ajouter une puce
              </Button>
              {bullets && (
                <Button type="button" size="sm" variant="ghost" onClick={resetBullets}>
                  Rétablir les puces par défaut
                </Button>
              )}
            </div>
          </div>
      </CarteSection>

      {/* Garanties */}
      <CarteSection className="space-y-3 pt-4 sm:pt-5">
          <SectionTitle label="Garanties"
            icon={<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></>} />
          <OuImprime>
            le devis résidentiel avec étude seulement. Les autres devis reprennent les garanties
            des fiches produits.
          </OuImprime>
          <TextField label="Titre" hint={indice('garantie_titre')}
            value={form.garantie_titre} onChange={v => set('garantie_titre', v)} />
          <TextField label="Détail" hint={indice('garantie_detail')} multiline
            value={form.garantie_detail} onChange={v => set('garantie_detail', v)} />
      </CarteSection>

      {/* Bon pour accord + tampon d'acceptation */}
      <CarteSection className="space-y-3 pt-4 sm:pt-5">
          <SectionTitle label="Signature & acceptation"
            icon={<><path d="M12 19l7-7 3 3-7 7-3-3z" /><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" /><path d="M2 2l7.586 7.586" /></>} />
          <OuImprime>
            les devis commerciaux et industriels de plusieurs pages, et le devis résidentiel avec
            étude. Le tampon, sur le devis résidentiel avec étude seulement.
          </OuImprime>
          <TextField label="Titre « Bon pour accord »" hint={indice('bpa_titre')}
            value={form.bpa_titre} onChange={v => set('bpa_titre', v)} />
          <TextField label="Mention manuscrite" hint={indice('bpa_mention')} multiline
            value={form.bpa_mention} onChange={v => set('bpa_mention', v)} />
          <TextField label="Libellé du tampon d’acceptation"
            hint={indice('acceptance_stamp')}
            value={form.acceptance_stamp} onChange={v => set('acceptance_stamp', v)} />
          <p className="text-[11px] text-muted-foreground">
            Le tampon n’apparaît que lorsqu’un devis est accepté (nom + date saisis).
            Les marqueurs <code>{'{date}'}</code> et <code>{'{nom}'}</code> sont remplis automatiquement.
          </p>
      </CarteSection>

      {/* CIQ313 — CGV commerciales et industrielles (même écran) */}
      {cgvPro && (
        <CarteSection className="space-y-4 pt-4 sm:pt-5" data-testid="cgv-pro">
            <SectionTitle label="Conditions générales commerciales et industrielles"
              icon={<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></>} />
            {MODES_CGV_PRO.map(([mode, libelle]) => (
              <EditeurCgvPro key={mode} mode={mode} libelle={libelle}
                variante={cgvPro[mode]}
                onChange={v => setCgvPro(c => ({ ...c, [mode]: v }))} />
            ))}
        </CarteSection>
      )}

      {peutModifier && <BoutonEnregistrer save={save} saving={saving} resultat={resultat} modifie={modifie}
        desactive={lectureEchouee} portee="documents" />}
    </>
  )
}
