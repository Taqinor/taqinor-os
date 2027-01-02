// L5 lot 7 — un chiffre du matin écrit dans LA carte de Reporting (`KpiCard`).
import KpiCard from '../../../pages/reporting/KpiCard'
import { formatNumber } from '../../../lib/format'
import { RienEncore } from './Etats'
import { intervalle, jourMois, libelleVoir, mad, moisPrecedent, premierDuMois, variation } from './format'

const CHIFFRES = {
  devis_signes: {
    titre: 'Devis signés', parNombre: true, quoi: ['le devis', 'devis'],
    definition: 'Devis signés en vigueur, en HT, à leur date de signature.',
  },
  ca_facture: {
    titre: 'CA facturé, net des avoirs', quoi: ['le document', 'documents'],
    definition: 'Factures moins avoirs, en HT, chacun à sa date d’émission : un avoir baisse son propre mois.',
  },
  devis_envoyes: {
    titre: 'Devis envoyés', parNombre: true, quoi: ['le devis', 'devis'],
    definition: 'Devis envoyés au client sur la période, montant en HT.',
  },
  pipeline: {
    titre: 'Valeur du pipeline', quoi: ['le devis', 'devis'],
    definition: 'Devis en attente de réponse, lus aujourd’hui.',
  },
  encaisse: {
    titre: 'Encaissé', quoi: ['le paiement', 'paiements'],
    definition: 'Argent reçu, à la date du paiement, en TTC, sans l’escompte accordé.',
  },
  a_encaisser: {
    titre: 'À encaisser', sens: -1, quoi: ['la facture', 'factures'],
    definition: 'Reste dû des factures, comme la balance âgée ; en retard dès le premier jour.',
  },
  chantiers_en_cours: {
    titre: 'Chantiers en cours', parNombre: true, sens: 0, quoi: ['le chantier', 'chantiers'],
    definition: 'Chantiers ouverts et non terminés, lus aujourd’hui.',
  },
}

const ecrire = (regle, c) => (regle.parNombre ? formatNumber(c.nombre) : mad(c.montant))

function unite(regle, c, quand, ouvrir) {
  const money = regle.parNombre && c.montant != null ? `${mad(c.montant)} ` : ''
  const debut = [`${money}${c.base || ''}`.trim(), quand].filter(Boolean).join(', ')
  if (!c.en_retard?.nombre) return debut
  return (
    <>
      {`${debut}, `}
      <button type="button" className="min-h-6 text-foreground underline underline-offset-4"
        onClick={() => ouvrir('en_retard', 'En retard')}>
        {`dont ${mad(c.en_retard.montant)} en retard (${c.en_retard.nombre})`}
      </button>
    </>
  )
}

export default function CarteChiffre({ chiffre: c, periode, aujourdhui, onOuvrir, onMoisDernier, className }) {
  const regle = CHIFFRES[c.cle]
  if (!regle) return null
  if (!c.solde && c.nombre === 0 && premierDuMois(periode)) {
    return <RienEncore titre={regle.titre} mois={moisPrecedent(periode.du)} onVoir={onMoisDernier} />
  }
  const quand = c.solde ? `au ${jourMois(aujourdhui)}` : intervalle(periode)
  const ouvrir = (chiffre, titre) => onOuvrir({ chiffre, titre, precision: quand })
  const ecart = c.solde || !c.avant ? null : variation({
    actuel: regle.parNombre ? c.nombre : c.montant,
    avant: regle.parNombre ? c.avant.nombre : c.avant.montant,
    dossiers: c.avant.nombre,
    sens: regle.sens ?? 1,
    montant: !regle.parNombre,
  })
  const voir = libelleVoir(c.nombre, regle.quoi)
  return (
    <KpiCard grand className={className} label={regle.titre} value={ecrire(regle, c)}
      unite={unite(regle, c, quand, ouvrir)} variation={ecart}
      definition={c.avant && !c.solde ? `${regle.definition} Avant : ${ecrire(regle, c.avant)}.` : regle.definition}
      actions={voir ? [{ libelle: voir, onClick: () => ouvrir(c.cle, regle.titre) }] : []} />
  )
}
