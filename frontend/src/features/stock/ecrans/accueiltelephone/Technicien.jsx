import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { genreArticle } from '../../dessin/genreArticle'
import { lectures } from '../../commun/api'
import { compte, quantite } from '../../commun/mots'
import useLecture from '../../commun/useLecture'
import { EtatLecture } from '../../commun/Pieces'
import ListeCharger from './ListeCharger'
import Recherche from './Recherche'
import Pannes from '../aujourdhui/Pannes'
import { AU_TECHNICIEN } from '../aujourdhui/textes'
import VotreDemande from './Demande'
import DemanderAuBureau, { DemandesGardees, ResultatDemande } from '../../commun/demanderAuBureau'
import {
  jourDe, libelleCharger, majQuand, manques, nombre, parUrgence, phraseManque, quand, versCharger, versRendre,
} from './phrases'

function Carte({ chantier: c, genere, nuit, to }) {
  const date = c.installation.date_pose
  const aujourdhui = jourDe(c, genere) === 'aujourdhui'
  const enRetard = jourDe(c, genere) === 'en_retard'
  const manque = manques(c)
  // La liste article par article n'est lue que pour la carte à charger.
  const id = c.installation.id
  const aLire = nuit && !c.charge
  const lire = useCallback(() => lectures.aCharger(id), [id])
  const liste = useLecture(aLire ? lire : null)
  const lignes = liste.donnees?.lignes ?? []
  const prets = `${compte(nombre(c.articles_prets), 'prêt')} sur ${quantite(nombre(c.articles_total))}.`
  const contenu = (
    <>
      <p className="st-at-carte__jour">
        {enRetard ? `En retard, pose ${quand(date, genere)}` : aujourdhui ? majQuand(date, genere)
          : `Demain, ${quand(date, genere, { relatif: false })}`}
      </p>
      <h2>{[c.installation.nom, c.installation.ville].filter(Boolean).join(', ')}</h2>
      {c.charge ? <p>Tout est chargé.</p> : (
        <p>
          {c.commence_par ? `Commencé par ${c.commence_par} : ${prets}` : prets}
          {Array.isArray(c.manque) && !manque.length ? <> <strong>Tout est là.</strong></> : null}
        </p>
      )}
      {lignes.length ? <ListeCharger lignes={lignes} /> : manque.length ? (
        <ul>
          {manque.map((m) => (
            <li key={m.produit_id ?? m.nom}><Vignette genre={genreArticle(m) ?? 'boite'} taille={28} />{phraseManque(m)}</li>
          ))}
        </ul>
      ) : null}
    </>
  )
  const classe = `st-at-carte${nuit ? ' st-at-carte--nuit' : ''}`
  // En panne : la carte n'est plus un lien, pour que « Réessayer » reste un vrai bouton.
  if (liste.erreur) {
    return (
      <section className={classe}>{contenu}<EtatLecture erreur={liste.erreur} relire={liste.relire} /></section>
    )
  }
  return to ? <Link className={classe} to={to}>{contenu}</Link> : <section className={classe}>{contenu}</section>
}

/* Le technicien : SES chantiers d'aujourd'hui et de demain. Aucun fournisseur, aucune livraison, aucun prix. */
export default function Technicien({ donnees, relire }) {
  const { droits, genere_le: genere } = donnees
  const [formulaire, setFormulaire] = useState(false)
  const [envoyee, setEnvoyee] = useState(null)
  const chargements = donnees.a_charger ?? []
  const proches = [...chargements]
    // Une pose passée pas encore chargée reste là, dite en retard.
    .filter((c) => jourDe(c, genere) && !(c.charge && jourDe(c, genere) === 'en_retard'))
    .sort(parUrgence(genere))
  const cible = droits.charger ? proches.find((c) => !c.charge) : null
  const retour = droits.charger ? donnees.a_rendre?.[0] : null
  const sansChargement = donnees.sans_chargement ?? []
  const chantiers = [
    ...sansChargement.map((s) => ({ id: s.installation_id, nom: s.nom })),
    ...chargements.map((c) => ({ id: c.installation.id, nom: c.installation.nom })),
    ...(donnees.a_rendre ?? []).map((r) => ({ id: r.installation_id, nom: r.nom })),
  ].filter((c, i, tous) => tous.findIndex((x) => x.id === c.id) === i)
  // Le serveur exige un des chantiers du technicien : sans chantier, pas de bouton.
  const peutDemander = droits.demander_au_bureau === true && chantiers.length > 0

  if (formulaire) {
    return (
      <DemanderAuBureau chantiers={chantiers} initial={(cible ?? proches[0])?.installation.id}
        onAnnuler={() => setFormulaire(false)}
        onEnvoyee={(etat) => { setFormulaire(false); setEnvoyee(etat); relire() }} />
    )
  }
  return (
    <>
      <Recherche invite="Est-ce qu'on l'a ?" />
      <Pannes donnees={donnees} parmi={AU_TECHNICIEN} relire={relire} />
      {sansChargement.map((s) => (
        <section key={s.installation_id} className="st-at-carte">
          <p className="st-at-carte__jour">Aujourd&apos;hui</p>
          <h2>{[s.nom, s.ville].filter(Boolean).join(', ')}</h2>
          <p>{s.genre ? `${s.genre} : rien à charger.` : 'Rien à charger.'}</p>
        </section>
      ))}
      {proches.map((c) => (
        <Carte key={c.installation.id} chantier={c} genere={genere} nuit={c === cible}
          to={droits.charger && !c.charge ? versCharger(c) : null} />
      ))}
      {!proches.length && !sansChargement.length && Array.isArray(donnees.a_charger)
        ? <p className="st-etat">Aucun chantier à charger aujourd’hui ni demain.</p> : null}
      {droits.charger || peutDemander ? (
        <div className="st-at-gestes">
          {droits.charger ? (
            <Link to={versRendre(donnees.a_rendre?.[0])}><Icone nom="depot" taille={23} trait={1.9} />Rendre</Link>
          ) : null}
          {peutDemander ? (
            <button type="button" onClick={() => { setEnvoyee(null); setFormulaire(true) }}>
              <Icone nom="message" taille={23} trait={1.9} /><span>Demander <br />au bureau</span>
            </button>
          ) : null}
        </div>
      ) : null}
      <DemandesGardees chantiers={chantiers} />
      {envoyee === 'envoye' ? <ResultatDemande etat={envoyee} /> : null}
      {(donnees.demandes ?? []).map((d) => <VotreDemande key={d.id} demande={d} />)}
      {cible ? <Link className="st-bouton st-bouton--or st-at-or" to={versCharger(cible)}>{libelleCharger(cible)}</Link>
        : retour ? <Link className="st-bouton st-bouton--or st-at-or" to={versRendre(retour)}>Rendre du matériel</Link> : null}
    </>
  )
}
