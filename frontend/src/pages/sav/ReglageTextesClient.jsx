// D1 / D18 — les cinq textes des messages WhatsApp. Le serveur sert les textes
// approuvés tant que la société n'a rien écrit ; un texte vidé éteint le message.
import { useEffect, useState } from 'react'
import api from '../../api/axios'
import { Button, Card, Skeleton, Textarea, toast } from '../../ui'
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'

const CAS = [
  ['recue', 'Demande reçue'],
  ['rouverte', 'Demande rouverte'],
  ['rdv_pose', 'Rendez-vous posé'],
  ['rdv_deplace', 'Rendez-vous déplacé'],
  ['rdv_annule', 'Rendez-vous annulé'],
]
const VARIABLES = [
  ['{reference}', 'numéro de la demande'],
  ['{date}', 'date du rendez-vous'],
  ['{ancienne_date}', 'ancienne date, quand le rendez-vous est déplacé ou annulé'],
  ['{societe}', 'nom de votre société'],
  ['{lien}', 'lien de suivi du client'],
]
const EXEMPLE = {
  '{reference}': 'SAV-EXEMPLE',
  '{date}': 'mardi 5 janvier 2027',
  '{ancienne_date}': 'lundi 4 janvier 2027',
  '{societe}': '(votre société)',
  '{lien}': '(lien de suivi)',
}

const apercu = (texte) => texte.replace(/\{[a-z_]+\}/g, (v) => EXEMPLE[v] ?? v)
const cinqTextes = (lus) => Object.fromEntries(CAS.map(([cle]) => [cle, lus?.[cle] ?? '']))
const messageRefus = (err) => {
  const recu = err?.response?.data?.textes_client
  return recu ? [].concat(recu).join(' ') : 'L’enregistrement des textes a échoué.'
}

function useTextes() {
  const [textes, setTextes] = useState(null)
  const [panne, setPanne] = useState(false)
  useEffect(() => {
    api.get('/sav/sla-settings/')
      .then((r) => setTextes(cinqTextes(r.data?.textes_client)))
      .catch(() => setPanne(true))
  }, [])
  return { textes, setTextes, panne }
}

function ChampTexte({ cle, libelle, valeur, onChange }) {
  return (
    <div className="grid gap-1">
      <label htmlFor={`texte-${cle}`} className="text-sm font-medium">{libelle}</label>
      <Textarea id={`texte-${cle}`} rows={3} maxLength={1000} value={valeur}
                onChange={(e) => onChange(e.target.value)} />
      {valeur.trim() && (
        <div className="text-xs text-muted-foreground">
          <span>Aperçu sur un exemple</span>
          <p className="whitespace-pre-wrap break-words rounded-md bg-muted px-2 py-1 text-foreground">
            {apercu(valeur)}
          </p>
        </div>
      )}
    </div>
  )
}

export default function ReglageTextesClient() {
  const peutModifier = useCanModifierParametres()
  const { textes, setTextes, panne } = useTextes()
  const [saving, setSaving] = useState(false)
  const [refus, setRefus] = useState(null)

  const save = async () => {
    setSaving(true)
    setRefus(null)
    try {
      const r = await api.post('/sav/sla-settings/', { textes_client: textes }, { suppressErrorToast: true })
      if (r.data?.textes_client) setTextes(cinqTextes(r.data.textes_client))
      toast.success('Textes enregistrés')
    } catch (err) {
      setRefus(messageRefus(err))
    } finally { setSaving(false) }
  }

  if (panne) {
    return <p role="alert" className="text-sm text-destructive">Lecture des textes impossible. Rechargez la page.</p>
  }
  if (!textes) return <Skeleton className="h-32 w-full" />

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Tant qu’un texte est vide, aucun message n’est proposé. Rien n’est envoyé tout seul.
      </p>
      <Card className="flex flex-col gap-4 p-4">
        <div className="text-xs text-muted-foreground">
          <p>Variables permises (si l’une n’a pas de valeur, aucun message n’est proposé) :</p>
          <ul>
            {VARIABLES.map(([nom, sens]) => <li key={nom}><code>{nom}</code> : {sens}</li>)}
          </ul>
        </div>
        <fieldset disabled={!peutModifier} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
          {CAS.map(([cle, libelle]) => (
            <ChampTexte key={cle} cle={cle} libelle={libelle} valeur={textes[cle]}
                        onChange={(v) => setTextes((t) => ({ ...t, [cle]: v }))} />
          ))}
        </fieldset>
        {refus && <p role="alert" className="text-sm text-destructive">{refus}</p>}
        {peutModifier
          ? <Button type="button" className="self-start max-sm:min-h-11" loading={saving} onClick={save}>Enregistrer</Button>
          : <p className="text-xs text-muted-foreground">Lecture seule : le droit « Modifier » des paramètres est requis.</p>}
      </Card>
    </div>
  )
}
