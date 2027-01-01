// L5 lot 7 (D7, D8) — « Le regard du matin » : les chiffres par famille, puis
// qui relancer et quoi traiter. Même page pour tous, bornée par le serveur.
import { useState } from 'react'
import reportingApi from '../../api/reportingApi'
import { useChargementRapport } from './useChargementRapport'
import { bornesDe } from '../../features/reporting/socle/periodes'
import EnTete from '../../features/reporting/matin/EnTete'
import CarteChiffre from '../../features/reporting/matin/CarteChiffre'
import VoletDetail from '../../features/reporting/matin/VoletDetail'
import QuiRelancer from '../../features/reporting/matin/QuiRelancer'
import ATraiter from '../../features/reporting/matin/ATraiter'
import CourbeEncaisse from '../../features/reporting/matin/CourbeEncaisse'
import Tranches from '../../features/reporting/matin/Tranches'
import { Chargement, Erreur, Vide } from '../../features/reporting/matin/Etats'
import { useReglages } from '../../features/reporting/matin/useReglages'
import { useLiens } from '../../features/reporting/matin/useLiens'
import { intervalle, majuscule, mad } from '../../features/reporting/matin/format'

// Familles, ordre et largeurs (sur 12 colonnes) de la maquette.
const FAMILLES = [
  { cle: 'ventes', titre: 'Ventes', cles: ['devis_signes', 'ca_facture', 'devis_envoyes', 'pipeline'], large: 'lg:col-span-12', grille: 'lg:grid-cols-4' },
  { cle: 'argent', titre: 'Argent', cles: ['encaisse', 'a_encaisser'], large: 'lg:col-span-8', grille: 'lg:grid-cols-2' },
  { cle: 'chantiers', titre: 'Chantiers', cles: ['chantiers_en_cours'], large: 'lg:col-span-4', grille: 'lg:grid-cols-1' },
]

// « 87 088 MAD encaissé (TTC) · 89 000 MAD signé (HT) », sur la période.
function Resume({ chiffres, periode }) {
  const morceaux = [['encaisse', 'encaissé'], ['devis_signes', 'signé']]
    .map(([cle, mot]) => [chiffres.find((c) => c.cle === cle), mot])
    .filter(([c]) => c?.montant != null && c.nombre > 0)
  if (!morceaux.length) return null
  return (
    <p className="mb-3 text-sm text-foreground">
      {`${majuscule(intervalle(periode))} : `}
      {morceaux.map(([c, mot], i) => (
        <span key={c.cle}>
          {i > 0 && ' · '}<strong className="num">{mad(c.montant)}</strong>{` ${mot} (${c.base})`}
        </span>
      ))}
    </p>
  )
}

function Contenu({ donnees, comparer, liens, onOuvrir, onMoisDernier }) {
  const { periode, aujourdhui, absents = [] } = donnees
  const interdits = new Set(absents.map((a) => a.cle))
  const chiffres = (donnees.chiffres || []).filter((c) => !interdits.has(c.cle))
  if (!chiffres.length) return <Vide absents={absents} />
  const familles = FAMILLES
    .map((f) => ({ ...f, cartes: f.cles.map((cle) => chiffres.find((c) => c.cle === cle)).filter(Boolean) }))
    .filter((f) => f.cartes.length)
  const aEncaisser = chiffres.find((c) => c.cle === 'a_encaisser')
  const courbe = donnees.encaisse_cumule && chiffres.some((c) => c.cle === 'encaisse')
  return (
    <>
      <Resume chiffres={chiffres} periode={periode} />
      <div className="grid gap-3 lg:grid-cols-12">
        {familles.map((f) => (
          <section key={f.cle} aria-label={f.titre}
            className={`min-w-0 ${f.cle === 'argent' && !familles.some((x) => x.cle === 'chantiers') ? 'lg:col-span-12' : f.large}`}>
            <h2 className="mb-2 text-sm font-semibold text-foreground">{f.titre}</h2>
            <div className={`grid gap-3 ${f.grille}`}>
              {f.cartes.map((c) => (
                <CarteChiffre key={c.cle} chiffre={c} periode={periode} aujourdhui={aujourdhui}
                  onOuvrir={onOuvrir} onMoisDernier={onMoisDernier} />
              ))}
            </div>
          </section>
        ))}
      </div>
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-12">
        <div className="min-w-0 space-y-3 lg:col-span-7">
          {donnees.qui_relancer && (
            <QuiRelancer donnees={donnees.qui_relancer} aujourdhui={aujourdhui} liens={liens} />
          )}
          {donnees.a_traiter && <ATraiter donnees={donnees.a_traiter} aujourdhui={aujourdhui} liens={liens} />}
        </div>
        <div className="min-w-0 space-y-3 lg:col-span-5">
          {courbe && <CourbeEncaisse donnees={donnees} comparer={comparer} />}
          {donnees.tranches && aEncaisser && (
            <Tranches tranches={donnees.tranches} total={aEncaisser.montant} aujourdhui={aujourdhui} liens={liens}
              onOuvrir={onOuvrir} />
          )}
        </div>
      </div>
    </>
  )
}

export default function RegardMatinPage() {
  const reglages = useReglages()
  // parametres-requete: du, au, comparer (bâtis par useReglages)
  const { data, loading, error, recharger } = useChargementRapport(reportingApi.regardMatin, reglages.params)
  const liens = useLiens()
  const [volet, setVolet] = useState(null)
  const [detail, setDetail] = useState(null)
  // Le volet lit la période que la page montre, pas celle du poste.
  const ouvrir = (demande) => {
    setDetail({ du: data.periode.du, au: data.periode.au })
    setVolet(demande)
  }
  const moisDernier = () => reglages.changer(bornesDe('mois_dernier', new Date(`${data.aujourdhui}T12:00:00`)))
  return (
    <div className="ui-root page">
      <EnTete titre="Le regard du matin" reglages={reglages} donnees={data}
        ancien={liens.ancien ? '/reporting' : null} />
      {loading && <Chargement />}
      {error && <Erreur onReessayer={recharger} />}
      {data && (
        <Contenu donnees={data} comparer={reglages.comparer} liens={liens}
          onOuvrir={ouvrir} onMoisDernier={moisDernier} />
      )}
      <VoletDetail ouvert={volet} onFermer={() => setVolet(null)}
        charger={reportingApi.regardMatinDetail} params={detail} />
    </div>
  )
}
