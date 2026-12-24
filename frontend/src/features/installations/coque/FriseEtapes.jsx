import { INSTALLATION_STATUSES, canonicalRank, statusLabel } from '../statuses'
import { dateCourte } from '../fiche/dates'

/* ACHT1103 — frise des sept étapes du chantier. Les étapes, leur ordre et
   leurs libellés viennent de statuses.js (source unique) ; la position vient
   du statut ; sous chaque étape, seulement la date et la mention SERVIES
   (`frise` du contrat chantier_pret_a_poser), vide si absentes. Affichage
   seul : rien ici ne fait avancer un chantier. Pas de coche (maquette) :
   l'état se lit sans couleur — date servie sous une étape faite, « Vous êtes
   ici » sous l'étape en cours, graisse normale pour une étape à venir, et le
   texte lu « étape faite / en cours / à venir » pour les lecteurs d'écran. */

const ETATS = { fait: 'étape faite', ici: 'étape en cours', a_venir: 'étape à venir' }

export default function FriseEtapes({ statut, frise = [], annule = false, complement = null, niveauTitre = 1 }) {
  const servi = Object.fromEntries((frise || []).map((e) => [e.cle, e]))
  let rang = canonicalRank(statut)
  if (rang < 0) rang = (frise || []).findIndex((e) => e.etat === 'ici')
  const Titre = `h${niveauTitre}`
  const total = INSTALLATION_STATUSES.length

  return (
    <section className="ch-frise" aria-label="Où en est ce chantier" data-annule={annule ? 'oui' : undefined}>
      <div className="ch-frise__tete">
        <Titre className="ch-frise__titre">{rang >= 0 ? statusLabel(INSTALLATION_STATUSES[rang]) : 'Étape : à renseigner'}</Titre>
        {annule && <span className="ch-frise__pastille">Annulé</span>}
        {rang >= 0 && (
          <span className="ch-frise__sous">
            étape {rang + 1} sur {total}{complement ? <> · {complement}</> : null}
          </span>
        )}
      </div>
      <ol className="ch-frise__etapes">
        {INSTALLATION_STATUSES.map((cle, i) => {
          const etat = rang < 0 || i > rang ? 'a_venir' : i < rang ? 'fait' : 'ici'
          const e = servi[cle] || {}
          const date = etat === 'fait' ? dateCourte(e.date) : null
          const ligne = etat === 'ici' ? 'Vous êtes ici' : [date, e.mention].filter(Boolean).join(' · ')
            // Étape passée que le serveur sert sans date ni mention : c'est dit, pas laissé vide. « Signé » a
            // toujours eu lieu, sa date manque (ACHT1510) ; une autre étape a pu être sautée.
            || (etat === 'fait' && servi[cle] ? (cle === 'signe' ? 'à renseigner' : 'date non notée') : '')
            // « Planifié » encore à venir : la case dit où en est la date de pose, au lieu de rester nue.
            || (cle === 'planifie' && etat === 'a_venir' && !annule && servi[cle] ? (servi.en_cours?.date ? 'à venir' : 'date à fixer') : '')
          return (
            <li key={cle} className="ch-frise__etape" data-etat={etat} aria-current={etat === 'ici' ? 'step' : undefined}>
              <span className="ch-frise__barre" aria-hidden="true" />
              <span className="ch-frise__libelle">
                {statusLabel(cle)}
                <span className="sr-only"> — {ETATS[etat]}</span>
              </span>
              <span className="ch-frise__date">{ligne}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
