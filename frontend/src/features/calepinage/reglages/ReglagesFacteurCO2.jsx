import { useEffect, useState } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { Card } from '../../../ui'
import { refusServeur } from '../commun/refusServeur'
import { usePeutReglerSociete } from '../commun/useReglagesSociete'

/* ============================================================================
   D-ACAL-374 — LE FACTEUR D'ÉMISSION DU RÉSEAU, SAISISSABLE.
   ----------------------------------------------------------------------------
   Contrat `calepinage_facteur_co2.json`. Valeur (kg CO₂ par kWh), date de la
   valeur, source. AUCUN défaut : les champs restent vides tant que personne
   n'a saisi, et la ligne CO₂ évité des documents reste omise. Les bornes et la
   règle « les trois ensemble » sont jugées par le serveur, dont le refus se
   pose sous son champ. Sans lecture réussie, rien n'est proposé à
   l'enregistrement (un envoi vide effacerait la saisie).
   ========================================================================== */

const CHAMPS = [
  { cle: 'valeur_kg_kwh', libelle: 'Facteur (kg CO₂ par kWh)', type: 'text', aide: 'La valeur publiée par votre source, en kilogrammes.' },
  { cle: 'date', libelle: 'Date de la valeur', type: 'date', aide: 'La date à laquelle cette valeur a été publiée.' },
  { cle: 'source', libelle: 'Source', type: 'text', aide: 'L’organisme ou le document d’où vient la valeur.' },
]

const brouillonDe = (servi) => ({
  valeur_kg_kwh: String(servi?.valeur_kg_kwh ?? '').replace('.', ','),
  date: servi?.date ?? '',
  source: servi?.source ?? '',
})

export default function ReglagesFacteurCO2() {
  const peutGerer = usePeutReglerSociete()
  const [servi, setServi] = useState(null)
  const [brouillon, setBrouillon] = useState(() => brouillonDe(null))
  const [erreurs, setErreurs] = useState({})
  const [message, setMessage] = useState(null)
  const [enCours, setEnCours] = useState(false)

  useEffect(() => {
    let annule = false
    const lire = async () => {
      try {
        const res = await calepinageApi.parametres.facteurCo2()
        if (annule || !res?.data) return
        setServi(res.data)
        setBrouillon(brouillonDe(res.data))
      } catch (e) {
        if (!annule) setErreurs({ _general: refusServeur(e).message || 'Le facteur d’émission n’a pas pu être lu.' })
      }
    }
    lire()
    return () => { annule = true }
  }, [])

  const enregistrer = async () => {
    setMessage(null)
    setErreurs({})
    setEnCours(true)
    try {
      const res = await calepinageApi.parametres.enregistrerFacteurCo2({
        valeur_kg_kwh: brouillon.valeur_kg_kwh.trim().replace(',', '.') || null,
        date: brouillon.date || null,
        source: brouillon.source.trim(),
      }, { suppressErrorToast: true })
      setServi(res.data)
      setBrouillon(brouillonDe(res.data))
      setMessage(res.data?.complet
        ? 'Facteur d’émission enregistré.'
        : 'Facteur d’émission retiré : la ligne CO₂ évité n’est plus imprimée.')
    } catch (e) {
      const { message: motif, champs } = refusServeur(e)
      const sous = {}
      for (const { cle } of CHAMPS) if (champs[cle]) sous[cle] = champs[cle]
      if (!Object.keys(sous).length) sous._general = motif || 'Le serveur n’a rendu aucun motif : rien n’a été enregistré.'
      setErreurs(sous)
    } finally {
      setEnCours(false)
    }
  }

  return (
    <Card id="facteur-co2" className="mt-5 p-4" data-testid="facteur-co2">
      <h2 className="text-base font-semibold text-foreground">Facteur d’émission du réseau (CO₂ évité)</h2>
      {servi && (
        <p className="mt-1 text-sm text-muted-foreground" data-testid="facteur-co2-etat">
          {servi.complet
            ? 'La ligne CO₂ évité s’imprime sur les documents avec cette source et cette date.'
            : 'La ligne CO₂ évité n’est pas imprimée sur les documents : renseignez la valeur, sa date et sa source.'}
        </p>
      )}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {CHAMPS.map(({ cle, libelle, type, aide }) => (
          <label key={cle} className="block" data-testid={`facteur-co2-champ-${cle}`}>
            <span className="text-xs font-medium text-foreground">{libelle}</span>
            <input
              type={type}
              inputMode={cle === 'valeur_kg_kwh' ? 'decimal' : undefined}
              value={brouillon[cle]}
              disabled={!peutGerer || !servi || enCours}
              aria-invalid={erreurs[cle] ? 'true' : undefined}
              onChange={(e) => setBrouillon((courant) => ({ ...courant, [cle]: e.target.value }))}
              className="mt-0.5 block w-full border border-border bg-transparent px-2 py-1 text-sm text-foreground"
            />
            <span className="block text-xs text-muted-foreground">{aide}</span>
            {erreurs[cle] && (
              <span role="alert" className="block text-xs text-destructive" data-testid={`facteur-co2-erreur-${cle}`}>
                {erreurs[cle]}
              </span>
            )}
          </label>
        ))}
      </div>
      {peutGerer && (
        <button
          type="button"
          disabled={!servi || enCours}
          data-testid="facteur-co2-enregistrer"
          className="mt-4 text-sm font-semibold underline"
          onClick={enregistrer}
        >
          {enCours ? 'Enregistrement…' : 'Enregistrer le facteur d’émission'}
        </button>
      )}
      {erreurs._general && (
        <p role="alert" className="mt-2 text-xs text-destructive" data-testid="facteur-co2-erreur-generale">
          {erreurs._general}
        </p>
      )}
      {message && (
        <p role="status" className="mt-3 text-sm text-muted-foreground" data-testid="facteur-co2-message">
          {message}
        </p>
      )}
    </Card>
  )
}
