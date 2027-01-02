// L5 lot 7 (D9) — « Mes chiffres » : devis, signatures, taux et objectif d'UNE
// personne. Jamais de commission ni de classement.
import { useState } from 'react'
import reportingApi from '../../api/reportingApi'
import { useChargementRapport } from './useChargementRapport'
import { bornesDe } from '../../features/reporting/socle/periodes'
import EnTete from '../../features/reporting/matin/EnTete'
import CartesPersonne from '../../features/reporting/matin/CartesPersonne'
import Objectif from '../../features/reporting/matin/Objectif'
import RelancesJour from '../../features/reporting/matin/RelancesJour'
import VoletDetail from '../../features/reporting/matin/VoletDetail'
import { Chargement, Erreur, Vide } from '../../features/reporting/matin/Etats'
import { useReglages } from '../../features/reporting/matin/useReglages'
import { useLiens } from '../../features/reporting/matin/useLiens'
import { intervalle, majuscule, mad } from '../../features/reporting/matin/format'

function Contenu({ donnees, liens, onOuvrir, onMoisDernier }) {
  const { periode, personne, relances, absents = [] } = donnees
  const interdits = new Set(absents.map((a) => a.cle))
  const chiffres = (donnees.chiffres || []).filter((c) => !interdits.has(c.cle))
  if (!chiffres.length) return <Vide absents={absents} />
  const signes = chiffres.find((c) => c.cle === 'devis_signes')
  return (
    <>
      {signes?.nombre > 0 && (
        <p className="mb-3 text-sm text-foreground">
          {`${majuscule(intervalle(periode))} : `}
          <strong className="num">{mad(signes.montant)}</strong>
          {` signé (${signes.base}), ${signes.nombre} devis`}
        </p>
      )}
      <CartesPersonne chiffres={chiffres} periode={periode} onOuvrir={onOuvrir} onMoisDernier={onMoisDernier} />
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-12">
        {!interdits.has('objectif') && (
          <Objectif className="lg:col-span-7" objectif={donnees.objectif} personne={personne} periode={periode} />
        )}
        {relances && (
          <RelancesJour className="lg:col-span-5" relances={relances} personne={personne} liens={liens}
            jour={donnees.calcule_le.slice(0, 10)} />
        )}
      </div>
    </>
  )
}

function ChoixPersonne({ donnees, onChange }) {
  if (!(donnees?.commerciaux?.length > 1)) return null
  return (
    <select aria-label="Commercial" value={donnees.personne.id} onChange={(e) => onChange(e.target.value)}
      className="min-h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground">
      {donnees.commerciaux.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
    </select>
  )
}

export default function MesChiffresPage() {
  const reglages = useReglages()
  // parametres-requete: du, au, comparer, commercial (bâtis par useReglages)
  const { data, loading, error, recharger } = useChargementRapport(reportingApi.mesChiffres, reglages.params)
  const liens = useLiens()
  const [volet, setVolet] = useState(null)
  const [detail, setDetail] = useState(null)
  const ouvrir = (demande) => {
    setDetail({
      du: data.periode.du, au: data.periode.au,
      ...(reglages.params.commercial && { commercial: reglages.params.commercial }),
    })
    setVolet(demande)
  }
  const moisDernier = () => reglages.changer(
    bornesDe('mois_dernier', new Date(`${data.calcule_le.slice(0, 10)}T12:00:00`)))
  const personne = data?.personne
  return (
    <div className="ui-root page">
      <EnTete titre="Mes chiffres" reglages={reglages} donnees={data}
        ancien={liens.ancien ? '/reporting/commercial' : null}
        complement={personne && `Les chiffres de ${personne.nom}${personne.moi ? ' (vous)' : ''}, et seulement les siens.`}>
        <ChoixPersonne donnees={data} onChange={reglages.changerCommercial} />
      </EnTete>
      {loading && <Chargement cartes={4} />}
      {error && <Erreur onReessayer={recharger} />}
      {data && <Contenu donnees={data} liens={liens} onOuvrir={ouvrir} onMoisDernier={moisDernier} />}
      <VoletDetail ouvert={volet} onFermer={() => setVolet(null)}
        charger={reportingApi.mesChiffresDetail} params={detail} />
    </div>
  )
}
