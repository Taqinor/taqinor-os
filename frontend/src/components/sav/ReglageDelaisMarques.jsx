// XS-F10 / D4 — délais fabricant par marque, remplis par la société d'après les
// papiers de son distributeur. Rien n'est prérempli.
import { useEffect, useState } from 'react'
import savApi from '../../api/savApi'
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import { Button, Card, Input, toast } from '../../ui'

const CHAMPS = [
  ['declarer_jours', 'Déclarer la panne au fabricant', "jours après l'ouverture du ticket"],
  ['renvoyer_jours', "Renvoyer l'ancienne pièce", "jours après l'accord reçu"],
]

const VIDE = { declarer_jours: '', renvoyer_jours: '' }

// Même comparaison que le serveur (`cle_marque`) : sans casse ni accents.
const cleMarque = (nom) => String(nom).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim()

const enSaisie = (delais) => Object.fromEntries(
  CHAMPS.map(([cle]) => [cle, delais?.[cle] ?? '']))

function Formulaire({ peutModifier }) {
  const [marques, setMarques] = useState([])
  const [reglages, setReglages] = useState(null)
  const [marque, setMarque] = useState('')
  const [saisie, setSaisie] = useState(VIDE)
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    let vivant = true
    Promise.resolve()
      .then(() => Promise.all([savApi.getMarquesParc(), savApi.getSlaSettings()]))
      .then(([m, r]) => {
        if (!vivant) return
        setMarques(Array.isArray(m.data) ? m.data : [])
        setReglages(r.data?.delais_garantie_marques ?? {})
      })
      .catch(() => {})
    return () => { vivant = false }
  }, [])

  const choisir = (nom) => {
    setMarque(nom)
    setSaisie(enSaisie(reglages?.[Object.keys(reglages ?? {}).find((k) => cleMarque(k) === cleMarque(nom))]))
  }

  const enregistrer = async () => {
    setEnvoi(true)
    try {
      const delais = Object.fromEntries(CHAMPS.map(
        ([cle]) => [cle, saisie[cle] === '' ? null : Number(saisie[cle])]))
      // Une seule clé par marque : le serveur refuse « huawei » avec « HUAWEI ».
      const autres = Object.entries(reglages).filter(([k]) => cleMarque(k) !== cleMarque(marque))
      const suite = { ...Object.fromEntries(autres), [marque]: delais }
      await savApi.saveSlaSettings({ delais_garantie_marques: suite })
      setReglages(suite)
      toast.success('Délais enregistrés')
    } catch {
      toast.error('Délais non enregistrés : un nombre de jours entre 1 et 3650, ou vide.')
    } finally { setEnvoi(false) }
  }

  if (reglages === null) return null

  return (
    <Card className="mt-4 flex flex-col gap-3 p-4">
      <h3 className="font-semibold">Délais du fabricant par marque</h3>
      {marques.length === 0 && (
        <p className="text-sm text-muted-foreground">Aucune marque au parc pour le moment.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {marques.map((nom) => (
          <Button key={nom} type="button" variant="outline" className="min-h-11"
                  aria-pressed={marque === nom} onClick={() => choisir(nom)}>
            {nom}
          </Button>
        ))}
      </div>
      {marque && (
        <fieldset disabled={!peutModifier} className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
          <p className="text-sm font-medium">Marque {marque}</p>
          {CHAMPS.map(([cle, libelle, aide]) => (
            <label key={cle} className="flex flex-col gap-1 text-sm">
              {libelle} ({aide})
              <Input type="number" min="1" max="3650" step="1" className="h-11" placeholder="À remplir"
                     value={saisie[cle]}
                     onChange={(e) => setSaisie((s) => ({ ...s, [cle]: e.target.value }))} />
            </label>
          ))}
          <p className="text-xs text-muted-foreground">Source : papiers de votre distributeur</p>
          {peutModifier && (
            <Button type="button" variant="outline" className="min-h-11 self-start" loading={envoi}
                    onClick={enregistrer}>
              Enregistrer
            </Button>
          )}
        </fieldset>
      )}
    </Card>
  )
}

function SelonLeDroit() {
  return <Formulaire peutModifier={useCanModifierParametres()} />
}

// `peutModifier` explicite : rendu isolé ; sinon le droit de la page Paramètres.
export default function ReglageDelaisMarques({ peutModifier }) {
  return peutModifier === undefined
    ? <SelonLeDroit />
    : <Formulaire peutModifier={peutModifier} />
}
