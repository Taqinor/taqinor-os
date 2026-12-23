/* ACAL2178 (D-ACAL-321) — le devis en brouillon et le calepinage ne portent pas les mêmes éléments : le vendeur choisit
   lequel garder. Tout est SERVI (`GET ecarts-devis/`, contrat `calepinage_ecarts_devis.json`) : les éléments des deux
   côtés, la phrase et ce que chaque geste fera ; rien n'est comparé ici.
     « Garder le devis »        → `POST arbitrer-devis/` : le calepinage reprend les éléments du devis ;
     « Mettre à jour le devis » → le même POST (l'onduleur jugé devient désigné), puis l'aperçu de la resynchronisation,
                                  seul chemin qui écrit le devis, après confirmation. */
import { useEffect, useId, useState } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { ecouterMateriel } from '../../../api/calepinageMateriel'
import { refusServeur } from './refusServeur'

const MESSAGE_CHOIX_ECHOUE = 'Votre choix n’a pas été enregistré. Réessayez.'

const elementLisible = (element, cle) => {
  if (!element) return cle === 'batterie' ? 'Aucune' : 'Aucun'
  const nom = element.designation || 'modèle non précisé'
  return element.quantite == null ? nom : `${element.quantite} × ${nom}`
}

export default function EcartsDevis({ calepinageId, signature = '', desactive = false, onGarderCalepinage, onDevisGarde, onDifferences }) {
  const [lu, setLu] = useState({ cle: null, donnees: null })
  const [tour, setTour] = useState(0)
  const [enCours, setEnCours] = useState(false)
  const [refus, setRefus] = useState(null)
  const titre = useId()
  const cle = `${calepinageId}|${signature}`
  useEffect(() => {
    if (calepinageId == null) return undefined
    let vivant = true
    Promise.resolve().then(() => calepinageApi.calepinages.ecartsDevis(calepinageId, { suppressErrorToast: true })).then(
      (res) => { if (vivant) setLu({ cle, donnees: res?.data ?? null }) },
      () => { if (vivant) setLu({ cle, donnees: null }) }, // rien n'est affirmé sans lecture
    )
    return () => { vivant = false }
  }, [calepinageId, cle, tour])
  // Un onduleur ou une batterie enregistrés ne changent pas l'empreinte du dessin (`signature`) : on relit aussi là.
  useEffect(() => ecouterMateriel(calepinageId, () => setTour((n) => n + 1)), [calepinageId])

  const donnees = lu.cle === cle ? lu.donnees : null
  const ecarts = donnees?.ecarts ?? []
  // P98-03 — l'écran hôte apprend qu'un choix est attendu, et sur quel devis : il ne dit plus « à jour ».
  const devisEnEcart = ecarts.length ? donnees.devis?.id ?? null : null
  useEffect(() => { onDifferences?.(devisEnEcart) }, [devisEnEcart, onDifferences])
  if (!ecarts.length) return null

  const choisir = async (garde) => {
    if (enCours) return
    setEnCours(true)
    setRefus(null)
    try {
      const res = await calepinageApi.calepinages.arbitrerDevis(calepinageId, { garde, jeton: donnees.jeton },
        { suppressErrorToast: true })
      setLu({ cle, donnees: res?.data ?? null })
      if (garde === 'devis') await onDevisGarde?.()
      else await onGarderCalepinage?.()
    } catch (erreur) {
      const { message, champs } = refusServeur(erreur)
      setRefus(message || Object.values(champs)[0] || MESSAGE_CHOIX_ECHOUE)
      setTour((n) => n + 1) // les différences ont pu changer : elles sont relues avant un nouveau choix
    } finally {
      setEnCours(false)
    }
  }
  const bloque = desactive || enCours
  const bouton = 'min-h-[44px] rounded-md border border-border px-3 text-sm font-semibold text-foreground disabled:opacity-60'

  return (
    <section className="space-y-2 rounded-md border border-border p-3 text-sm text-foreground" aria-labelledby={titre}
      data-testid="cal-ecarts-devis">
      <h3 id={titre} className="font-semibold">Quel matériel garder ?</h3>
      {donnees.phrase && <p role="status">{donnees.phrase}</p>}
      <ul className="space-y-2">
        {ecarts.map((e) => (
          <li key={e.element} data-testid={`cal-ecart-${e.element}`}>
            <p className="font-semibold">{e.libelle}</p>
            <p>{`Devis${donnees.devis?.reference ? ` ${donnees.devis.reference}` : ''} : ${elementLisible(e.devis, e.element)}`}</p>
            <p>{`Calepinage : ${elementLisible(e.calepinage, e.element)}`}</p>
            {e.geste && <p className="text-xs text-muted-foreground">{e.geste}</p>}
          </li>
        ))}
      </ul>
      {refus && <p role="alert" className="text-destructive">{refus}</p>}
      <div className="flex flex-wrap gap-2">
        {ecarts.some((e) => e.reprise_possible) && (
          <button type="button" className={bouton} disabled={bloque} onClick={() => choisir('devis')}>Garder le devis</button>
        )}
        <button type="button" className={bouton} disabled={bloque} onClick={() => choisir('calepinage')}>
          Mettre à jour le devis
        </button>
      </div>
    </section>
  )
}
