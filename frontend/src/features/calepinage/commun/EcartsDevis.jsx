/* ACAL2178 (D-ACAL-321) — le devis en brouillon et le calepinage ne portent pas les mêmes éléments : le vendeur choisit
   lequel garder. Tout est SERVI (`GET ecarts-devis/`, contrat `calepinage_ecarts_devis.json`) : les éléments des deux
   côtés, la phrase et ce que chaque geste fera ; rien n'est comparé ici.
   P98-03 — deux cartes par article (devis / calepinage), puis « Garder ce choix et mettre à jour » : `POST
   arbitrer-devis/`, puis l'hôte relance la mise à jour (`onChoisi`) — l'aperçu reste le seul chemin qui écrit le devis.
   Un choix par article : l'onduleur du devis et la batterie du calepinage, par exemple ; le serveur n'en fait qu'un devis.
   `demande` `{n, detail, avis}` : `avis` = la phrase de l'hôte quand on demande la mise à jour avant le choix ; `detail` = le 409 `choix_article` (ou son annonce par l'aperçu) — relu et amené à l'écran, jamais
   montré comme une erreur.
   D-ACAL-322 — un pompage compare la pompe et le variateur (jamais un onduleur) ; `choisi` : le choix déjà noté.
   R104 — `onduleur_du_devis` : l'onduleur vendu est trop petit pour la pose, même sans aucun écart ; dit sans choix à
   faire. `dejaDit` : la phrase que l'hôte montre déjà au-dessus, pour ne pas la répéter. */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { ecouterMateriel, publierMateriel } from '../../../api/calepinageMateriel'
import { formatNumber } from '../../../lib/format'
import { ID_QUESTION_MATERIEL, choixAMettreAJour, choixAttendu, ecartsSansChoix, publierDevisEnEcart, suitLaMiseAJour } from './ecartsDevis'
import { refusServeur } from './refusServeur'

const MESSAGE_CHOIX_ECHOUE = 'Votre choix n’a pas été enregistré. Réessayez.'

const elementLisible = (element, cle) => {
  if (!element) return cle === 'batterie' || cle === 'pompe' ? 'Aucune' : 'Aucun'
  const nom = element.designation || 'modèle non précisé'
  return element.quantite == null ? nom : `${element.quantite} × ${nom}`
}

// Ce que la fiche du produit publie, par unité ; une valeur absente n'est pas dite.
const caracteristiques = (element, cle) => {
  if (!element) return []
  const { marque, puissance_kw: kw, capacite_kwh: kwh, quantite } = element
  const unite = quantite > 1 ? ' par unité' : ''
  const puissance = cle === 'panneau' ? `${formatNumber(kw * 1000, { maxDecimals: 0 })} Wc`
    : `${formatNumber(kw, { maxDecimals: 2 })} kW`
  return [
    marque ? `Marque : ${marque}` : null,
    kw != null ? `Puissance : ${puissance}${unite}` : null,
    kwh != null ? `Capacité nominale : ${formatNumber(kwh, { maxDecimals: 2 })} kWh${unite}` : null,
  ].filter(Boolean)
}

export default function EcartsDevis({ calepinageId, signature = '', desactive = false, demande = null, dejaDit = '',
  onChoisi, onDifferences }) {
  const [lu, setLu] = useState({ cle: null, donnees: null })
  const [tour, setTour] = useState(0)
  const [enCours, setEnCours] = useState(false)
  const [refus, setRefus] = useState(null)
  const [choisis, setChoisis] = useState({ jeton: null, cotes: {} }) // lié aux écarts VUS (jeton)
  // Un geste de l'hôte vient de finir : la mise à jour a pu régler les écarts sans changer le dessin (`signature`), et une
  // lecture partie pendant l'écriture rend l'état d'avant. On relit.
  const [hoteOccupe, setHoteOccupe] = useState(desactive)
  if (hoteOccupe !== desactive) {
    setHoteOccupe(desactive)
    if (!desactive) setTour((n) => n + 1)
  }
  const titre = useId()
  const cadre = useRef(null)
  const numeroDemande = demande?.n ?? 0
  const cle = `${calepinageId}|${signature}`
  useEffect(() => {
    if (calepinageId == null) return undefined
    let vivant = true
    Promise.resolve().then(() => calepinageApi.calepinages.ecartsDevis(calepinageId, { suppressErrorToast: true })).then(
      (res) => { if (vivant) setLu({ cle, donnees: res?.data ?? null }) },
      () => { if (vivant) setLu({ cle, donnees: null }) }, // rien n'est affirmé sans lecture
    )
    return () => { vivant = false }
  }, [calepinageId, cle, tour, numeroDemande])
  // Un onduleur ou une batterie enregistrés ne changent pas l'empreinte du dessin (`signature`) : on relit aussi là.
  useEffect(() => ecouterMateriel(calepinageId, () => setTour((n) => n + 1)), [calepinageId])

  const donnees = lu.cle === cle ? lu.donnees : null
  const ecarts = donnees?.ecarts ?? []
  // P98-03 — l'écran hôte apprend qu'un choix est attendu, et sur quel devis : il ne dit plus « à jour ».
  // `attendu` : un matériel (pas les seuls panneaux) attend ce choix, la mise à jour du devis ne passe pas avant lui.
  const devisEnEcart = ecartsSansChoix(ecarts).length ? donnees.devis?.id ?? null : null
  const attendu = choixAttendu(ecarts)
  // Avant l'affichage (`useLayoutEffect`) : un clic sur « Resynchroniser » dès que la carte paraît lançait encore l'aperçu.
  useLayoutEffect(() => { onDifferences?.(devisEnEcart, attendu) }, [devisEnEcart, attendu, onDifferences])
  // L96F-6 — une fois `ecarts-devis/` LU (jamais pendant la lecture), le haut de l'atelier apprend le devis en attente.
  useLayoutEffect(() => { if (lu.cle === cle) publierDevisEnEcart(calepinageId, devisEnEcart) }, [lu.cle, cle, calepinageId, devisEnEcart])
  const juge = donnees?.onduleur_du_devis
  const onduleurJuge = juge && !dejaDit?.includes(juge) ? juge : null
  const question = donnees?.phrase || demande?.detail
  const visible = ecarts.length > 0 || Boolean(onduleurJuge) || (Boolean(demande?.detail) && lu.cle === cle)
  useEffect(() => {
    if (numeroDemande && visible) cadre.current?.scrollIntoView?.({ block: 'nearest' })
  }, [numeroDemande, visible])
  if (!visible) return null

  const dejaChoisis = Object.fromEntries(ecarts.filter((e) => e.choisi).map((e) => [e.element, e.choisi]))
  const cotes = { ...dejaChoisis, ...(choisis.jeton === donnees?.jeton ? choisis.cotes : {}) }
  const rienDeNeuf = ecarts.every((e) => e.choisi && cotes[e.element] === e.choisi)
  const garde = ecarts.every((e) => cotes[e.element])
    ? Object.fromEntries(ecarts.map((e) => [e.element, cotes[e.element]])) : null
  const bloque = desactive || enCours
  const manquants = ecarts.filter((e) => !cotes[e.element]).map((e) => e.libelle)

  const choisir = async () => {
    if (enCours || !garde) return
    setEnCours(true)
    setRefus(null)
    try {
      const res = await calepinageApi.calepinages.arbitrerDevis(calepinageId, { garde, jeton: donnees.jeton },
        { suppressErrorToast: true })
      setLu({ cle, donnees: res?.data ?? null })
      publierMateriel(calepinageId) // l'onduleur ou la batterie désignés ont pu changer
      await onChoisi?.(garde, { mettreAJour: choixAMettreAJour(garde) })
    } catch (erreur) {
      const { message, champs } = refusServeur(erreur)
      setRefus(message || Object.values(champs)[0] || MESSAGE_CHOIX_ECHOUE)
      setTour((n) => n + 1) // les différences ont pu changer : elles sont relues avant un nouveau choix
    } finally {
      setEnCours(false)
    }
  }

  // Lot 90 (B61) — un côté que le serveur refuserait toujours (`reprise_possible` faux, `calepinage_refuse` servi) est grisé, et
  // relié à la phrase servie (`geste`) qui dit pourquoi.
  const carte = (e, cote, nom) => {
    const element = e[cote]
    const refuse = cote === 'devis' ? !e.reprise_possible : Boolean(e.calepinage_refuse)
    return (
      <label className={`flex min-h-[44px] items-start gap-2 rounded-md border p-2 ${refuse ? 'opacity-60' : 'cursor-pointer'} ${
        cotes[e.element] === cote ? 'border-brass-400 bg-warning/10' : 'border-border'}`}>
        <input type="radio" name={`${titre}-${e.element}`} className="mt-1" checked={cotes[e.element] === cote}
          disabled={bloque || refuse} aria-describedby={refuse && e.geste ? `${titre}-${e.element}-geste` : undefined}
          onChange={() => setChoisis({ jeton: donnees.jeton, cotes: { ...cotes, [e.element]: cote } })} />
        <span>
          <span className="block text-xs text-muted-foreground">{nom}</span>
          <span className="block">{elementLisible(element, e.element)}</span>
          {caracteristiques(element, e.element).map((ligne) => <span key={ligne} className="block text-xs">{ligne}</span>)}
        </span>
      </label>
    )
  }

  return (
    <section ref={cadre} id={ID_QUESTION_MATERIEL} className="space-y-2 rounded-md border border-border p-3 text-sm text-foreground"
      aria-labelledby={titre} data-testid="cal-ecarts-devis">
      <h3 id={titre} className="font-semibold">Quel matériel garder ?</h3>
      {question && <p role="status">{question}</p>}
      {demande?.avis && attendu && <p role="status" className="font-semibold">{demande.avis}</p>}
      {onduleurJuge && <p role="status">{onduleurJuge}</p>}
      <ul className="space-y-2">
        {ecarts.map((e) => (
          <li key={e.element} data-testid={`cal-ecart-${e.element}`}>
            <fieldset className="space-y-1">
              <legend className="font-semibold">{e.libelle}</legend>
              <div className="grid grid-cols-2 gap-2">
                {carte(e, 'devis', `Devis${donnees.devis?.reference ? ` ${donnees.devis.reference}` : ''} — garder le devis`)}
                {carte(e, 'calepinage', `Calepinage — ${suitLaMiseAJour(e.element) ? 'mettre à jour le devis' : 'garder le calepinage'}`)}
              </div>
              {e.geste && <p id={`${titre}-${e.element}-geste`} className="text-xs text-muted-foreground">{e.geste}</p>}
            </fieldset>
          </li>
        ))}
      </ul>
      {ecarts.length > 0 && !rienDeNeuf && (
        <button type="button" disabled={bloque || !garde} onClick={choisir}
          aria-describedby={manquants.length ? `${titre}-manque` : undefined}
          className="min-h-[44px] rounded-md border border-border px-3 text-sm font-semibold text-foreground disabled:opacity-60">
          {ecarts.some((e) => suitLaMiseAJour(e.element)) ? 'Garder ce choix et mettre à jour' : 'Garder ce choix'}
        </button>
      )}
      {manquants.length > 0 && (
        <p id={`${titre}-manque`} className="text-xs text-muted-foreground">
          {`Pour continuer, choisissez le devis ou le calepinage pour : ${manquants.join(', ')}.`}
        </p>
      )}
      {refus && <p role="alert" className="text-destructive">{refus}</p>}
    </section>
  )
}
