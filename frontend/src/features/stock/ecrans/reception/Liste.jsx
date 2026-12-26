import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import { EtatLecture } from '../../commun/Pieces'
import { todayLocalIso } from '../../../../lib/dateLocale'
import { echeance, livraisonsAttendues, resteDe } from './modele'
import { compte } from '../../commun/mots'

/** Sans `?commande` : les livraisons attendues, la plus pressée d'abord. */
export default function Liste({ reception }) {
  const { lecture, livraisons, droit } = reception
  const attendues = livraisonsAttendues(livraisons)
  const auj = todayLocalIso()
  return (
    <section className="st-carte rec-liste" aria-label="Livraisons attendues">
      <EtatLecture chargement={lecture.chargement} erreur={lecture.erreur} relire={lecture.relire}
        vide={livraisons && !attendues.length ? 'Aucune livraison attendue.' : null} />
      {!droit && <p className="st-etat">Vous n'avez pas le droit de réceptionner. Prévenez le magasinier.</p>}
      {reception.tronque && <p className="st-etat">Seules les 200 premières commandes envoyées sont regardées ici.</p>}
      {attendues.map((bc, i) => {
        const e = echeance(bc, auj)
        const restants = bc.lignes.filter((l) => resteDe(l) > 0)
        return (
          <article key={bc.id} className="rec-liste__rang">
            <div>
              <h2>{bc.fournisseur_nom}</h2>
              <p>{`Commande ${bc.reference} · ${restants.map((l) => `${resteDe(l)} ${l.produit_nom || l.designation}`).join(', ') || compte(0, 'article')}`}</p>
              <p className="rec-liste__quand" data-retard={e.retard || undefined}>
                {e.retard && <Icone nom="alerte" taille={14} />}{e.texte}
              </p>
            </div>
            {droit && (
              <Link className={`st-bouton ${i === 0 ? 'st-bouton--or' : 'st-bouton--contour'}`} to={`/stock/recevoir?commande=${bc.id}`}>
                Recevoir
              </Link>
            )}
          </article>
        )
      })}
    </section>
  )
}
