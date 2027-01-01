// L5 lot 7 (D9) — les quatre chiffres d'une personne ; « CA signé » est le
// montant HT des devis signés, le taux lit les mêmes dossiers.
import KpiCard from '../../../pages/reporting/KpiCard'
import { formatNumber, formatPercent } from '../../../lib/format'
import { RienEncore } from './Etats'
import {
  intervalle, libelleVoir, mad, moisPrecedent, premierDuMois, variation, variationTaux,
} from './format'

const DEVIS = ['le devis', 'devis']

function cartes(parCle, quand) {
  const envoyes = parCle.devis_envoyes
  const signes = parCle.devis_signes
  const taux = parCle.taux_signature
  const ouvrir = (chiffre, titre, libelle) => (libelle ? [{ libelle, chiffre, titre }] : [])
  const compte = (c) => c.avant && variation({ actuel: c.nombre, avant: c.avant.nombre, dossiers: c.avant.nombre })
  return [
    envoyes && {
      titre: 'Devis envoyés', vide: envoyes.nombre === 0, value: formatNumber(envoyes.nombre),
      unite: `${mad(envoyes.montant)} ${envoyes.base}, ${quand}`, variation: compte(envoyes),
      definition: 'Devis envoyés au client sur la période.',
      liens: ouvrir('devis_envoyes', 'Devis envoyés', libelleVoir(envoyes.nombre, DEVIS)),
    },
    signes && {
      titre: 'Devis signés', vide: signes.nombre === 0, value: formatNumber(signes.nombre), unite: quand,
      variation: compte(signes), definition: 'Devis signés en vigueur, à leur date de signature.',
      liens: ouvrir('devis_signes', 'Devis signés', libelleVoir(signes.nombre, DEVIS)),
    },
    signes && {
      titre: 'CA signé', vide: signes.nombre === 0, value: mad(signes.montant), unite: `${signes.base}, ${quand}`,
      variation: signes.avant && variation({
        actuel: signes.montant, avant: signes.avant.montant, dossiers: signes.avant.nombre, montant: true,
      }),
      definition: 'Montant HT des devis signés sur la période.',
      liens: ouvrir('devis_signes', 'CA signé', libelleVoir(signes.nombre, DEVIS)),
    },
    taux && {
      titre: 'Taux de signature', vide: taux.envoyes === 0, value: taux.pct == null ? 'Aucun' : formatPercent(taux.pct),
      unite: taux.envoyes ? `${taux.signes} signés sur ${taux.envoyes} envoyés, ${quand}` : `aucun devis envoyé, ${quand}`,
      variation: taux.avant && variationTaux(taux),
      definition: 'Devis signés parmi les devis envoyés sur la période.',
      liens: [
        ...ouvrir('envoyes_signes', 'Envoyés et signés', taux.signes ? `Voir les signés (${taux.signes})` : null),
        ...ouvrir('devis_envoyes', 'Devis envoyés', taux.envoyes ? `Voir les envoyés (${taux.envoyes})` : null),
      ],
    },
  ].filter(Boolean)
}

export default function CartesPersonne({ chiffres, periode, onOuvrir, onMoisDernier }) {
  const quand = intervalle(periode)
  const parCle = Object.fromEntries(chiffres.map((c) => [c.cle, c]))
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {cartes(parCle, quand).map((c) => (c.vide && premierDuMois(periode)
        ? <RienEncore key={c.titre} titre={c.titre} mois={moisPrecedent(periode.du)} onVoir={onMoisDernier} />
        : (
          <KpiCard grand key={c.titre} label={c.titre} value={c.value} unite={c.unite}
            variation={c.variation} definition={c.definition}
            actions={c.liens.map((l) => ({
              libelle: l.libelle,
              onClick: () => onOuvrir({ chiffre: l.chiffre, titre: l.titre, precision: quand }),
            }))} />
        )))}
    </div>
  )
}
