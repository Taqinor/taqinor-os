import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { lectures } from '../../commun/api'
import { EtatEnvoi, EtatLecture, TeteTelephone } from '../../commun/Pieces'
import useLecture from '../../commun/useLecture'
import { chiffresDe, compte, jour, lieu, majuscule } from '../../commun/mots'

/* Sans `?chantier` : la liste des chantiers à charger ou à rendre, puis la réserve d'une équipe. */
const ligneCharger = (x) => ({
  id: x.installation.id, nom: x.installation.nom,
  quand: [x.equipe && `Équipe ${x.equipe}`, x.installation.date_pose && `pose ${jour(x.installation.date_pose, { relatif: false })}`].filter(Boolean).join(' · '),
  reste: [x.articles_total != null && `${x.articles_prets ?? 0} sur ${x.articles_total} prêts`, x.commence_par && `commencé par ${x.commence_par}`].filter(Boolean).join(' · '),
})
const ligneRendre = (b) => ({
  id: b.installation.id, nom: b.installation.nom,
  quand: b.installation.date_pose ? `${b.pose_dite === false ? 'pose' : 'posé'} ${jour(b.installation.date_pose, { relatif: false })}` : '',
  reste: compte(b.lignes.filter((l) => Number(l.a_rendre) > 0).length, 'article à rendre', 'articles à rendre'),
})

export default function Choisir({ sens }) {
  const charger = sens === 'charger'
  const lire = useCallback(async () => {
    const [auj, lieux, bilans] = await Promise.all([lectures.aujourdhui(), lectures.lieux(), charger ? null : lectures.aRendre()])
    return { auj, lieux, bilans }
  }, [charger])
  const { donnees, erreur, chargement, relire } = useLecture(lire)
  const auj = donnees?.auj
  const interdit = auj && auj.droits?.charger !== true
  const chantiers = !donnees || interdit ? null : charger
    ? auj.a_charger && auj.a_charger.filter((x) => !x.charge).map(ligneCharger)
    : donnees.bilans.map(ligneRendre)
  const camions = !interdit && auj?.droits?.gerer_le_magasin ? donnees.lieux.filter((l) => l.est_camionnette) : []
  return (
    <div className="st-geste st-choix">
      <TeteTelephone titre={charger ? 'Charger la camionnette' : 'Rendre du matériel'} retour="/stock/aujourdhui" />
      <EtatEnvoi apres={chiffresDe(auj?.genere_le)} />
      <div className="st-geste__defile">
        <EtatLecture chargement={chargement} erreur={erreur} relire={relire}
          vide={chantiers && !chantiers.length ? (charger ? 'Rien à charger pour le moment.' : 'Rien à rendre : tout ce qui a été chargé est posé.') : null} />
        {interdit && <p className="st-etat">Votre compte ne permet pas de {charger ? 'charger une camionnette' : 'rendre du matériel'}. Demandez au magasinier.</p>}
        {!interdit && auj && charger && auj.a_charger === null && <p className="st-etat">La liste des chantiers n’a pas pu se lire.</p>}
        {chantiers?.length ? (
          <ul className="st-choix__liste">
            {chantiers.map((c) => (
              <li key={c.id}><Link to={`/stock/${sens}?chantier=${c.id}`}><strong>{c.nom}</strong><span>{majuscule(c.quand)}</span><span>{c.reste}</span></Link></li>
            ))}
          </ul>
        ) : null}
        {camions.length ? (
          <section>
            <h2>Réserve d’une équipe</h2>
            <ul className="st-choix__liste">
              {camions.map((l) => (
                <li key={l.id}><Link to={`/stock/${sens}?reserve=${l.id}`}><strong>{lieu(l.nom)}</strong>{l.equipe && <span>Équipe {l.equipe.nom}</span>}</Link></li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  )
}
