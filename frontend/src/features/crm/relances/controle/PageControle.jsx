// L5S-161/162 — le contrôle du suivi en page entière (maquette, écran « Contrôle ») : le bloc bleu nuit des
// retards, une barre par personne, les nombres de tête, les six sorts qui font le total, puis les listes.
// Aucun appel ici pour les nombres : tout vient de la réponse que le bloc a lue. Le compte du script n'est pas servi :
// absent, jamais un zéro.
import { useState } from 'react'
import { dontRappelsManuels, joursOuvres, nombre, phrasePeriode, pl } from '../../../../pages/crm/controleSuiviTexte'
import Piece from '../coque/Piece'
import CompteurScripts from '../equipe/CompteurScripts'
import SigneEtat from '../SigneEtat'
import { Comparaison } from './BandeauControle'
import DecisionsAttendues from './DecisionsAttendues'
import { CommentLire, DetailParEtape, PremierContactEtResultats, aideDeListe, titreDeListe } from './DetailControle'
import ListeControle from './ListeControle'
import { Frise } from './ListesControle'
import { pointsDuControle } from './pointsControle'

// Les six sorts de `verdict.comptes`, dans l'ordre de la maquette ; leur somme est `total` (contrat).
const SORTS = [
  ['faites', 'Faites'],
  ['tentees_sans_joindre', 'Tentées sans joindre'],
  ['reportees', 'Reportées'],
  ['sautees', 'Sautées'],
  ['retirees', 'Retirées du plan'],
  ['ouvertes', 'Encore ouvertes'],
]

const AUTRES_LISTES = ['taches_en_attente', 'reports', 'standby_echus', 'premier_contact_hors_delai']

const total = (donnees, cle) => Number(donnees.exceptions?.[cle]?.total) || 0

function Titre({ children, compte }) {
  return (
    <header className="cs-carte__tete">
      <h2 className="cs-carte__titre">{children}</h2>
      {compte && <span className="cs-controle__nom">{compte}</span>}
    </header>
  )
}

/** Le bloc bleu nuit : les retards de maintenant, une barre par personne, dans l'ordre servi des commerciaux
 *  (aucun classement). Longueur = le nombre divisé par le plus grand ; zéro = piste vide, sans bouton. */
function BlocRetards({ donnees, commerciaux, ownerId, ouvert, onOuvrir }) {
  const R = total(donnees, 'en_retard')
  const ancien = donnees.exceptions?.en_retard?.lignes?.[0]?.jours_de_retard
  const barres = commerciaux
    .filter((c) => ownerId === null || c.id === ownerId)
    .map((c) => ({ ...c, n: donnees.par_commercial?.find((p) => p.id === c.id)?.en_retard_actuel }))
    .filter((c) => typeof c.n === 'number')
  const grand = Math.max(1, ...barres.map((c) => c.n))
  return (
    <section className="cs-nuit" aria-label="Étapes en retard" data-testid="controle-nuit">
      <p className="cs-nuit__nom">Étapes en retard</p>
      <p>
        <span className="cs-nuit__nombre">{nombre(R)}</span>{' '}
        {R > 0 && ancien != null && <span className="cs-nuit__nom">la plus ancienne a {joursOuvres(ancien)}</span>}
      </p>
      {/* R3 — ce que compte ce nombre, tel que servi ; absent, rien. */}
      {donnees.exceptions?.en_retard?.regle && <p className="cs-nuit__nom">{donnees.exceptions.en_retard.regle}</p>}
      {/* D-SUIVI-24 — pourquoi ce nombre dépasse celui de la file : ces retards-là n'ont pas d'étape. */}
      {dontRappelsManuels(donnees.exceptions?.en_retard?.rappels_manuels) && (
        <p className="cs-nuit__nom" data-testid="controle-nuit-manuels">
          {dontRappelsManuels(donnees.exceptions.en_retard.rappels_manuels)}, sans ligne d’étape dans la file
        </p>
      )}
      {barres.length > 0 && (
        <ul className="cs-nuit__barres">
          {barres.map((c) => {
            const contenu = (
              <>
                <i aria-hidden="true" style={{ '--part': c.n / grand }} />
                <span><b>{nombre(c.n)}</b> <bdi>{c.nom}</bdi></span>
              </>
            )
            return (
              <li key={c.id} data-testid={`controle-barre-${c.id}`}>
                {c.n > 0 ? (
                  <button
                    type="button" aria-expanded={ouvert === c.id} onClick={() => onOuvrir(c.id)}
                    aria-label={`${nombre(c.n)} ${pl(c.n, 'retard', 'retards')} de ${c.nom}, ouvrir la liste`}
                  >{contenu}</button>
                ) : <div>{contenu}</div>}
              </li>
            )
          })}
        </ul>
      )}
      {R > 0 && (
        <button type="button" className="cs-nuit__tout" aria-expanded={ouvert === 'tous'} onClick={() => onOuvrir('tous')}>
          Voir toutes les étapes en retard
        </button>
      )}
    </section>
  )
}

function Chiffre({ nom, n, un, plusieurs, phrase, testId }) {
  return (
    <Piece as="div" className="cs-bloc cs-chiffre" data-testid={testId}>
      <p className="cs-controle__nom">{nom}</p>
      <p><span className="cs-controle__nombre">{nombre(n)}</span> {pl(n, un, plusieurs)}</p>
      <p className="cs-controle__nom">{phrase}</p>
    </Piece>
  )
}

/** Les six nombres et leur total : chacun ouvre sa liste, à sa place. */
function SortsDeLaPeriode({ donnees, ...commun }) {
  const [ouvert, setOuvert] = useState(null)
  const comptes = donnees.verdict?.comptes
  // L5S-164 — le repère de chaque nombre : le même compte sur la période de même longueur juste avant.
  const avant = donnees.periode_precedente?.comptes
  if (!comptes) return null
  return (
    <Piece className="cs-bloc cs-bloc--equipe" data-testid="controle-sorts">
      <Titre compte={`${nombre(comptes.total)} ${pl(comptes.total, 'étape', 'étapes')}`}>
        Ce qui était prévu sur {nombre(donnees.periode_jours)} jours
      </Titre>
      <p className="cs-controle__nom">Les six lignes font le total.{avant && ` Période d’avant : ${nombre(avant.total)} ${pl(avant.total, 'étape', 'étapes')}.`}</p>
      <div className="cs-sorts__bande" aria-hidden="true">
        {SORTS.filter(([cle]) => comptes[cle] > 0).map(([cle]) => <i key={cle} data-sort={cle} style={{ flexGrow: comptes[cle] }} />)}
      </div>
      <ul className="cs-sorts">
        {SORTS.map(([cle, nom]) => (
          <li key={cle} data-testid={`controle-sort-${cle}`}>
            <div className="cs-sorts__rang">
              <span className="cs-sorts__nom">
                <i aria-hidden="true" data-sort={cle} />{nom}
                {avant && <small>période d’avant : {nombre(avant[cle])}</small>}
              </span>
              {comptes[cle] > 0 ? (
                <button
                  type="button" className="cs-sorts__nombre" aria-expanded={ouvert === cle}
                  aria-label={`${nombre(comptes[cle])}, ${nom}, ouvrir la liste`}
                  onClick={() => setOuvert((o) => (o === cle ? null : cle))}
                >{nombre(comptes[cle])}</button>
              ) : <span className="cs-sorts__nombre">{nombre(comptes[cle])}</span>}
            </div>
            {ouvert === cle && (
              <ListeControle cle={cle} nom={nom} {...commun} />
            )}
          </li>
        ))}
      </ul>
    </Piece>
  )
}

export default function PageControle({
  donnees, commerciaux, ownerId, filtres, version, navigate, onEcrit, selecteurs, etat = null, rafraichir,
}) {
  const [retards, setRetards] = useState(null)
  if (!donnees || donnees.raison === 'hors_role') {
    return (
      <div className="cs-pile">
        {etat}
        {donnees && <Piece as="div" className="cs-bloc cs-bloc--equipe"><p>Vous n’avez aucune fiche à suivre : rien à contrôler ici.</p></Piece>}
      </div>
    )
  }
  const points = pointsDuControle(donnees)
  const froidAvant = donnees.periode_precedente?.mises_au_froid
  const commun = { filtres, version, navigate, onEcrit, joursOuvres: donnees.jours_ouvres }
  const bloc = (cle) => donnees.exceptions?.[cle]
  const delai = donnees.seuils?.tache_attente_jours
  const compteFiches = (n) => `${nombre(n)} ${pl(n, 'fiche', 'fiches')}`
  const personne = commerciaux.find((c) => c.id === retards)?.nom
  return (
    <div className="cs-pile" data-testid="controle-page">
      {etat}
      <div className="cs-controle__haut">
        <h2 className="cs-controle__points">
          <span role="status">
            {points > 0 ? `${nombre(points)} ${pl(points, 'point à voir', 'points à voir')}` : 'Rien à signaler'}
          </span>
        </h2>
        {selecteurs}
      </div>
      <div className="cs-controle__tete">
        <BlocRetards
          donnees={donnees} commerciaux={commerciaux} ownerId={ownerId}
          ouvert={retards} onOuvrir={(qui) => setRetards((q) => (q === qui ? null : qui))}
        />
        <Chiffre
          nom="Sans suite" n={total(donnees, 'sans_prochaine_etape')} un="fiche" plusieurs="fiches"
          phrase="Rien n’est prévu. Le bon nombre est 0." testId="controle-carte-sans-suite"
        />
        {/* Un « dont » des tâches en attente : ni dans les retards, ni dans « points à voir ». */}
        {Number.isInteger(bloc('taches_en_attente')?.decisions_attendues) && (
          <Chiffre
            nom="Décisions attendues" n={bloc('taches_en_attente').decisions_attendues} un="demande" plusieurs="demandes"
            phrase={`${delai == null ? 'Parmi les tâches en attente' : `Depuis ${joursOuvres(delai)} ou plus`}. Le bon nombre est 0.`}
            testId="controle-carte-decisions"
          />
        )}
        <Chiffre
          nom="Passées au Froid" n={total(donnees, 'mises_au_froid')} un="fiche" plusieurs="fiches"
          phrase={`Sur les 7 derniers jours.${froidAvant === undefined ? '' : ` Les 7 jours d’avant : ${nombre(froidAvant)}.`}`} testId="controle-carte-froid"
        />
      </div>
      {retards !== null && (
        <Piece className="cs-bloc cs-bloc--equipe" data-testid="controle-retards-ouverts">
          <Titre>{personne ? <>Retards de <bdi>{personne}</bdi></> : 'Étapes en retard'}</Titre>
          <ListeControle
            key={retards} cle="en_retard" nom="Étapes en retard" {...commun}
            filtres={retards === 'tous' ? filtres : { ...filtres, owner: retards }}
          />
        </Piece>
      )}
      <div className="cs-controle__grille">
        <div className="cs-pile">
          <Piece className="cs-bloc cs-bloc--equipe" data-testid="controle-sans-suite">
            <Titre compte={compteFiches(total(donnees, 'sans_prochaine_etape'))}>Sans suite</Titre>
            <p className="cs-controle__nom">Un retard n’est jamais compté ici.</p>
            {total(donnees, 'sans_prochaine_etape') > 0
              ? <ListeControle cle="sans_prochaine_etape" nom="Sans suite" bloc={bloc('sans_prochaine_etape')} {...commun} />
              : <SigneEtat etat="ok">Chaque fiche ouverte a sa suite.</SigneEtat>}
          </Piece>
          <SortsDeLaPeriode donnees={donnees} {...commun} />
          <Piece className="cs-bloc cs-bloc--equipe">
            <p className="text-sm">{phrasePeriode(donnees.verdict, donnees.periode_jours)}</p>
            <Comparaison verdict={donnees.verdict} />
            <Frise
              key={`${filtres.jours}|${ownerId ?? ''}`} donnees={donnees} ownerId={ownerId}
              navigate={navigate} rafraichir={rafraichir}
            />
            <DetailParEtape parType={donnees.par_type} />
          </Piece>
        </div>
        <div className="cs-pile">
          <DecisionsAttendues />
          <Piece className="cs-bloc cs-bloc--equipe" data-testid="controle-froid">
            <Titre compte={compteFiches(total(donnees, 'mises_au_froid'))}>Passées au Froid</Titre>
            <p className="cs-controle__nom">7 derniers jours. Chaque sortie porte sa raison.</p>
            {total(donnees, 'mises_au_froid') > 0
              ? <ListeControle cle="mises_au_froid" nom="Passées au Froid" bloc={bloc('mises_au_froid')} {...commun} />
              : <p className="text-sm">Aucune sortie.</p>}
          </Piece>
          <CompteurScripts jours={donnees.periode_jours} />
          {total(donnees, 'froid_avant_regle') > 0 && (
            <Piece className="cs-bloc cs-bloc--equipe" data-testid="controle-avant-regle">
              <Titre compte={compteFiches(total(donnees, 'froid_avant_regle'))}>{titreDeListe('froid_avant_regle')}</Titre>
              <p className="cs-controle__nom">{aideDeListe('froid_avant_regle')}</p>
              <ListeControle cle="froid_avant_regle" nom={titreDeListe('froid_avant_regle')} bloc={bloc('froid_avant_regle')} {...commun} />
            </Piece>
          )}
          {AUTRES_LISTES.filter((cle) => total(donnees, cle) > 0).map((cle) => (
            <Piece key={cle} className="cs-bloc cs-bloc--equipe" data-testid={`controle-bloc-${cle}`}>
              <ListeControle cle={cle} titre seuils={donnees.seuils} bloc={bloc(cle)} {...commun} />
            </Piece>
          ))}
          <Piece className="cs-bloc cs-bloc--equipe">
            {donnees.definition_joint && <p className="cs-controle__nom" data-testid="controle-definition-joint">{donnees.definition_joint}</p>}
            <PremierContactEtResultats donnees={donnees} />
            <CommentLire seuils={donnees.seuils} />
          </Piece>
        </div>
      </div>
    </div>
  )
}
