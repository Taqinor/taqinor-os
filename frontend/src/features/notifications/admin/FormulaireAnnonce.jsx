import { useState } from 'react'
import { Plus } from 'lucide-react'
import notificationsApi from '../../../api/notificationsApi'
import { Button, Input, Label, Switch, Textarea, toast } from '../../../ui'
import { toastErreurNonAffichee } from '../../../lib/toast'
import useBrouillonGarde from '../../../pages/parametres/useBrouillonGarde'
import { ErreursChamps } from '../../../pages/parametres/valeursAvant'
import { ErreurChamp } from '../../../pages/parametres/peComponents'
import { useResultatEnregistrement } from '../../../pages/parametres/enregistrement'
import CiblesAnnonce from './CiblesAnnonce'
import ChampJour from './ChampJour'
import { AUCUNE_CIBLE, cibleDe, cibleEnvoyee, cibleIncomplete } from './cibles'

const saisieDe = (a) => ({
  titre: a?.titre ?? '',
  corps: a?.corps ?? '',
  lecture_obligatoire: a?.lecture_obligatoire ?? false,
  jour_publication: a?.jour_publication ?? '',
  jour_fin: a?.jour_fin ?? '',
})

/* Nouvelle annonce, ou correction du brouillon `annonce`. */
export default function FormulaireAnnonce({ annonce, idTitre, estAdmin, onEnregistree, onAnnuler }) {
  const prefixe = annonce ? `annonce-${annonce.id}` : 'annonce'
  const champTitre = idTitre ?? `${prefixe}-titre`
  const [form, setForm] = useState(() => saisieDe(annonce))
  const [cibleLue] = useState(() => (annonce ? cibleDe(annonce) : AUCUNE_CIBLE))
  const [cible, setCible] = useState(cibleLue)
  const recaler = useBrouillonGarde([form, cible], { depuisLeDepart: true })
  const { erreurs, echouer } = useResultatEnregistrement(form)
  const changer = (champ, valeur) => setForm((f) => ({ ...f, [champ]: valeur }))

  const enregistrer = async () => {
    if (!form.titre.trim()) {
      toast.error('Titre requis.')
      echouer({ response: { status: 400, data: { titre: ['Titre requis.'] } } })
      document.getElementById(champTitre)?.focus()
      return
    }
    // Une cible non touchée n'est pas renvoyée (anciens ciblages conservés).
    const cibleInchangee = annonce && cible === cibleLue
    if (!cibleInchangee && cibleIncomplete(cible)) {
      toast.error('Choisissez au moins un destinataire.'); return
    }
    const corps = {
      ...form, titre: form.titre.trim(),
      jour_publication: form.jour_publication || null,
      jour_fin: form.jour_fin || null,
      ...(cibleInchangee ? {} : cibleEnvoyee(cible)),
    }
    try {
      if (annonce) await notificationsApi.updateAnnonce(annonce.id, corps)
      else await notificationsApi.createAnnonce(corps)
      toast.success(annonce ? 'Brouillon enregistré.' : 'Annonce créée, en brouillon.')
      if (!annonce) { setForm(saisieDe()); setCible(AUCUNE_CIBLE); recaler() }
      onEnregistree()
    } catch (e) {
      echouer(e)
      toastErreurNonAffichee(e, annonce ? 'Enregistrement impossible.' : 'Création impossible.')
    }
  }

  return (
    <ErreursChamps.Provider value={erreurs}>
      <div className="grid w-full justify-items-start gap-3">
        <div className="w-full">
          <Label htmlFor={champTitre}>Titre</Label>
          <Input id={champTitre} value={form.titre} aria-invalid={Boolean(erreurs.titre)}
                 onChange={(e) => changer('titre', e.target.value)} />
          <ErreurChamp champ="titre" />
        </div>
        <div className="w-full">
          <Label htmlFor={`${prefixe}-message`}>Message</Label>
          <Textarea id={`${prefixe}-message`} autoResize rows={2} value={form.corps}
                    onChange={(e) => changer('corps', e.target.value)} />
          <ErreurChamp champ="corps" />
        </div>
        {estAdmin && <CiblesAnnonce id={`${prefixe}-cible`} valeur={cible} onChange={setCible} />}
        <label className="flex items-center gap-1.5 min-h-11 text-sm">
          <Switch checked={form.lecture_obligatoire}
                  onCheckedChange={(v) => changer('lecture_obligatoire', !!v)} />
          Lecture obligatoire
        </label>
        <ChampJour id={`${prefixe}-jour`} champ="jour_publication"
                   libelle="Jour de publication (facultatif)" retirer="Retirer le jour"
                   aide="L’annonce partira à 8 h ce jour-là."
                   valeur={form.jour_publication} onChange={(v) => changer('jour_publication', v)} />
        <ChampJour id={`${prefixe}-fin`} champ="jour_fin"
                   libelle="Dernier jour (facultatif)" retirer="Retirer la fin"
                   aide="Après ce jour, les destinataires ne la voient plus."
                   valeur={form.jour_fin} onChange={(v) => changer('jour_fin', v)} />
        {estAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={enregistrer}>
              {annonce ? 'Enregistrer' : <><Plus className="size-4" /> Créer</>}
            </Button>
            {annonce && <Button type="button" variant="outline" onClick={onAnnuler}>Annuler</Button>}
          </div>
        )}
      </div>
    </ErreursChamps.Provider>
  )
}
