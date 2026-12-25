// Planning de la semaine — ce qui se DESSINE : cartes, bandes d'équipe, vue Mois, vue Carte, signes.
// Sorti de PlanificationPage.jsx (moins de 2 000 lignes) ; aucune écriture ici : les gestes
// remontent à la page, qui porte le dialogue.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import installationsApi from '../../api/installationsApi'
import RechercheAilleurs from './PlanningRecherche'
import { createPortal } from 'react-dom'
import { CalendarOff, ChevronDown } from 'lucide-react'
import { Spinner } from '../../ui'
import {
  abrege, quantieme, moisFr, majuscule, decaler, dateLongue, kwc, pluriel, correspond, lundisDuMois, ATTENTE, attenteClient, remedesDe, rangerBande, nomsDuCadre, place, conflitsDe, sansMotifs, cleLigne, alerteConflit, causesDe, direCiel, direDegres, raisonRemede, materielRemede, nomJalon,
} from './PlanningSemaine.helpers'

// La carte (Leaflet) est un gros module : chargée à la demande, comme « Ma tournée ».
const MapView = lazy(() => import('../../components/MapView'))

export const Coche = ({ taille = 14 }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
)
export const Alerte = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17v.5" /></svg>
)

// Le pied de « À placer » : le mode d'emploi, puis le nombre de cartes que le cadre ne montre pas en
// entier. La dernière carte sous le signe compte aussi : on ne la lit pas. Le mode d'emploi reste
// collé au bas du cadre tant que quatre cartes entières (ou toutes) tiennent au-dessus de lui.
const HAUTEUR_DU_SIGNE = 36
const SIGNE_SUR_AIDE = 14
export function PiedAPlacer({ glisser, retirable, nb }) {
  const signe = useRef(null)
  const [reste, setReste] = useState(0)
  const [colle, setColle] = useState(false)
  useEffect(() => {
    const cadre = signe.current.parentElement
    const compter = () => {
      const { top, bottom } = cadre.getBoundingClientRect()
      const fins = [...cadre.querySelectorAll('.pl-placer__item')].map((x) => x.getBoundingClientRect().bottom)
      const aide = cadre.querySelector('.pl-placer__aide')?.getBoundingClientRect().height ?? 0
      const quatrieme = fins[Math.min(4, fins.length) - 1] + cadre.scrollTop - top
      const tient = aide > 0 && quatrieme <= bottom - top - aide - SIGNE_SUR_AIDE + 1
      const bas = tient ? bottom - aide : bottom
      setColle(tient)
      setReste(fins.some((y) => y > bas + 1) ? fins.filter((y) => y > bas - (tient ? SIGNE_SUR_AIDE - 1 : HAUTEUR_DU_SIGNE)).length : 0)
    }
    compter()
    cadre.addEventListener('scroll', compter, { passive: true })
    const taille = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(compter)
    for (const x of [cadre, ...cadre.querySelectorAll('.pl-placer__item')]) taille?.observe(x)
    return () => { cadre.removeEventListener('scroll', compter); taille?.disconnect() }
  }, [nb, glisser, retirable])
  const suite = () => { const cadre = signe.current.parentElement; cadre.scrollTop += Math.max(cadre.clientHeight - 80, 60) }
  const voir = reste > 0 && <button type="button" onClick={suite}>{`+ ${reste} ${pluriel(reste, 'autre')} à voir plus bas`}</button>
  return (
    <>
      <span ref={signe} className="pl-placer__reste">{!colle && voir}</span>
      {(glisser || retirable) && (
        <p className="pl-placer__aide" data-colle={colle ? 'oui' : undefined}>
          {colle && voir && <span className="pl-placer__reste">{voir}</span>}
          {glisser && <span>Glissez une carte sur un jour libre de la grille.</span>}
          {retirable && <span>Glissez ici une pose de la grille pour lui retirer sa date.</span>}
        </p>
      )}
    </>
  )
}

// Un seul accès discret dans l'en-tête : les autres vues, puis la saisie d'une indisponibilité, qui
// s'y range (`placeDuGeste`) quand la semaine est ouverte et que le compte peut l'écrire.
export function AutresVues({ vue, choisir, vues, placeDuGeste }) {
  const [ouvert, setOuvert] = useState(false)
  const courante = vues.find((t) => t.value === vue)
  return (
    <details className="pl-autres" open={ouvert} onToggle={(e) => setOuvert(e.currentTarget.open)}>
      <summary className="pl-autres__bouton">
        {vue === 'planning' ? 'Autres vues' : `Vue : ${courante?.label}`}
        <ChevronDown className="size-4" aria-hidden="true" />
      </summary>
      <div className="pl-autres__menu">
        <ul aria-label="Vues de la planification">
          {vues.map((tab) => {
            const Icon = tab.icon
            return (
              <li key={tab.value}>
                <button type="button" className="pl-autres__choix" aria-current={tab.value === vue ? 'true' : undefined}
                  onClick={() => { choisir(tab.value); setOuvert(false) }}>
                  <Icon className="size-4" aria-hidden="true" />
                  {tab.label}
                </button>
              </li>
            )
          })}
        </ul>
        <div className="pl-autres__geste" ref={placeDuGeste} />
      </div>
    </details>
  )
}

// Le menu se referme avant la fenêtre ; le clavier revient sur son bouton quand elle se ferme.
export function GesteIndisponibilite({ place: ou, ouvert, onSaisir }) {
  const retour = useRef(null)
  useEffect(() => { if (!ouvert) { retour.current?.focus(); retour.current = null } }, [ouvert])
  const saisir = (e) => {
    const menu = e.currentTarget.closest('details')
    menu.open = false
    retour.current = menu.querySelector('summary')
    onSaisir()
  }
  return ou && createPortal(
    <button type="button" className="pl-autres__choix" aria-label="Équipe indisponible : saisir une indisponibilité" onClick={saisir}>
      <CalendarOff className="size-4" aria-hidden="true" />Saisir une indisponibilité
    </button>, ou)
}

export const Agenda = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="2.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></svg>
)
export const Nuage = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 16a4 4 0 0 1 .6-7.95A5.5 5.5 0 0 1 18 9.5a3.25 3.25 0 0 1-.5 6.5z" /><path d="M9 19.5v1M13 19.5v1M17 19.5v1" />
  </svg>
)
// Le signe du ciel : soleil, nuage de pluie, ou nuage ; ciel inconnu, aucun signe.
const Ciel = ({ ciel }) => (ciel === 'soleil'
  ? <svg className="pl-meteo__ciel" data-ciel="soleil" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
  </svg>
  : ['pluie', 'orage', 'neige'].includes(ciel) ? <Nuage /> : ciel
    ? <svg className="pl-meteo__ciel" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M7 18a4 4 0 010-8 5.5 5.5 0 0110.6 1.6A3.3 3.3 0 0117.5 18z" /></svg>
    : null)

// Bande météo (voir `bandeMeteo`) : une case par jour, ou par suite de jours de même état. Une seule
// ligne de 36 px, comme la maquette : la case dit court, la phrase entière est à l'infobulle et aux
// lecteurs d'écran. L'astérisque renvoie à « * météo de la ville », écrit sous le titre de la bande.
const direCourt = (court, entier, ville = false) => (court === entier ? entier :
  <><span className="pl-meteo__court" aria-hidden="true" title={entier}><span>{court}</span>{ville && '*'}</span><span className="sr-only">{entier}</span></>
)
// ACHT1940 — un jour, un ciel : « Soleil · 19° ». Des lieux qui diffèrent ne se fondent jamais : le
// premier se lit avec sa ville, les autres se comptent, et la phrase entière les dit tous.
function CielDuJour({ g }) {
  const [un] = g.ciels
  const dits = [...new Set(g.ciels.map(direCiel))]
  const court = dits.length === 1 ? dits[0] : [direCiel(un), un.ville].filter(Boolean).join(' · ') + `, +${g.ciels.length - 1}`
  const lieux = g.ciels.map((c) => [c.ville, direCiel(c)].filter(Boolean).join(' : ')).join(' ; ')
  return <><Ciel ciel={un.ciel} />{direCourt(court, `${lieux}.${/°/.test(lieux) ? ' Température la plus haute du jour.' : ''} Aucun risque annoncé${g.parVille ? ' (météo de la ville)' : ''}`, g.parVille)}</>
}

export function BandeMeteo({ bande, jours, onPosition }) {
  const parVille = (g) => (g.etat === 'risque' ? g.risques.some((r) => r.source === 'ville') : g.etat === 'calme' && g.parVille)
  const dire = (g) => {
    const largeur = g.fin - g.debut + 1
    if (g.etat === 'risque') {
      const villes = [...new Set(g.risques.map((r) => r.ville).filter(Boolean))]
      const degres = [...new Set(g.risques.map((r) => direDegres(r.temperature_c)))]
      return (<>
        <span className="pl-meteo__risque" title={g.risques.map((r) => r.texte).filter(Boolean).join(' ')}>
          <Nuage /><span>{[causesDe(g.risques).join(' et '), villes.length === 1 ? [villes[0], degres.length === 1 && degres[0]].filter(Boolean).join(' ') : `${g.risques.length} ${pluriel(g.risques.length, 'site')}`].filter(Boolean).join('\u00a0· ')}{parVille(g) && <i aria-hidden="true">*</i>}</span>
        </span>
        {parVille(g) && <span className="sr-only">météo de la ville</span>}
      </>)
    }
    if (g.etat === 'attente') return direCourt(largeur > 1 ? 'Prévision pas encore disponible' : 'À venir', 'Prévision pas encore disponible')
    if (g.etat === 'calme' && g.ciels.length) return <CielDuJour g={g} />
    if (g.etat === 'calme') return direCourt(largeur > 1 ? 'Aucun risque annoncé' : 'Sans risque', g.parVille ? 'Aucun risque annoncé (météo de la ville)' : 'Aucun risque annoncé', g.parVille)
    if (g.etat === 'vide') return bande.length === 1 ? 'Aucune pose à venir ces jours-là : pas de prévision à lire' : null
    // PLA6-M1b — la position se saisit d'ici (`onPosition`) ; qui ne peut pas l'écrire lit
    // qui s'en charge.
    const combien = `${g.sans.length} ${pluriel(g.sans.length, 'chantier')}`
    const aEcrire = onPosition ? g.sans.filter((c) => c.peut_modifier !== false) : []
    if (aEcrire.length > 0) {
      return (
        <button type="button" className="pl-meteo__saisir" onClick={() => onPosition(aEcrire)}
          aria-label={`Météo inconnue pour ${combien}. Renseigner la position : ${aEcrire.map((c) => c.client).join(', ')}`}>
          {largeur > 3 ? `Météo inconnue pour ${combien} : renseigner la position` : largeur === 1 ? 'Position à saisir' : g.sans.length > 1 ? `${g.sans.length} positions à renseigner` : 'Position à renseigner'}
        </button>
      )
    }
    return direCourt(largeur > 3 ? `Météo inconnue pour ${combien} : position à renseigner par un responsable des chantiers` : largeur > 1 ? `Météo inconnue pour ${combien}` : `Inconnue (${g.sans.length})`, `Météo inconnue pour ${combien} : position à renseigner par un responsable des chantiers (${g.sans.map((c) => c.client).join(', ')})`)
  }
  return (<>
    <span className="pl-meteo__titre">Météo sur les sites{bande.some(parVille) && <small aria-hidden="true">* météo de la ville</small>}</span>
    {bande.map((g) => (
      <span key={g.debut} className="pl-meteo__jour" data-etat={g.etat} data-du={jours[g.debut].date} data-au={jours[g.fin].date} style={{ gridColumn: `${g.debut + 2} / ${g.fin + 3}` }}
        title={g.etat !== 'vide' && g.sans.length ? `Position à renseigner : ${g.sans.map((c) => c.client).join(', ')}` : undefined}>
        <span className="pl-meteo__dit">{dire(g)}</span>
      </span>
    ))}
  </>)
}

// Vue « Mois » : les semaines qui couvrent le mois, lues par la MÊME route que la semaine
// (six jours, sept quand on pose un dimanche). Un jour dit ses chantiers, toutes équipes
// confondues, en pointillé tant que le client n'a pas confirmé ; son numéro ouvre la semaine.
export function PlanningMois({ mois, q, saisie, juger, onSemaine, onMois }) {
  const [semaines, setSemaines] = useState(null)
  const [erreur, setErreur] = useState(false)
  useEffect(() => {
    let vivant = true
    Promise.all(lundisDuMois(mois).map((l) => installationsApi.getPlanningSemaine(l)))
      .then((rs) => { if (vivant) setSemaines(rs.map((r) => sansMotifs(r.data))) })
      .catch(() => { if (vivant) setErreur(true) })
    return () => { vivant = false }
  }, [mois])
  if (erreur) return <p role="alert" className="pl-refus">Le planning du mois n’a pas pu être lu.</p>
  if (!semaines) return <Spinner />
  const proposes = remedesDe(semaines).filter((x) => !x.pris).map((x) => juger(x, semaines)).filter((x) => !x.empeche)
  const trouve = semaines.some((s) => (s.equipes ?? []).some((eq) => (eq.jours ?? []).some((j) => (j.cartes ?? []).some((c) => correspond(q, c.client, c.ville, c.reference, eq.nom))))
    || (s.indisponibilites ?? []).some((x) => correspond(q, x.libelle, x.equipe_nom, ...(x.personnes ?? []))))
  const colonnes = Array.from({ length: Math.max(6, ...semaines.map((s) => (s.jours ?? []).length)) }, (_, i) => i)
  return (<>
    <RechercheAilleurs saisie={saisie} trouve={trouve} periode="ce mois" annee={Number(mois.slice(0, 4))} dansLaPeriode={(d) => d.slice(0, 7) === mois} onAller={(d) => onMois(d.slice(0, 7))} />
    <div className="pl-mois" style={{ '--pl-jours': colonnes.length }} data-testid="planning-mois">
      {colonnes.map((i) => <span key={i} className="pl-mois__tete">{majuscule(abrege(decaler(semaines[0].debut, i)))}</span>)}
      {semaines.flatMap((sem) => colonnes.map((i) => {
        const date = decaler(sem.debut, i)
        const cartes = (sem.equipes ?? []).flatMap((eq) => (eq.jours ?? []).filter((x) => x.date === date)
          .flatMap((x) => (x.cartes ?? []).map((c) => ({ ...c, equipe: eq.nom }))))
        const conflits = conflitsDe(sem).filter((k) => k.date === date)
        const absences = (sem.indisponibilites ?? []).filter((x) => (x.jours ?? []).includes(date))
        return (
          <div key={date} className="pl-mois__jour" data-jour={date} data-hors-mois={date.slice(0, 7) === mois ? undefined : 'oui'} data-conflit={conflits.length ? 'oui' : undefined}>
            <button type="button" className="pl-mois__numero" aria-label={`${majuscule(dateLongue(date))} : ouvrir la semaine`} onClick={() => onSemaine(sem.debut)}>{quantieme(date)}</button>
            {cartes.map((c) => {
              const attente = attenteClient(c)
              return (
                <Link key={c.intervention_id ?? `inst-${c.installation_id}`} to={`/chantiers?id=${c.installation_id}`} className="pl-mois__carte" data-retard={c.retard_jours > 0 ? 'oui' : undefined}
                  data-attente={attente ? 'oui' : undefined}
                  data-hors-recherche={correspond(q, c.client, c.ville, c.reference, c.equipe) ? undefined : 'oui'}
                  title={[c.client, c.ville, c.type_libelle, c.equipe, c.retard_jours > 0 && `en retard de ${c.retard_jours} ${pluriel(c.retard_jours, 'jour')}`, attente].filter(Boolean).join(' · ')}>{c.client}{attente && <span className="sr-only">{` : ${attente}`}</span>}</Link>
              )
            })}
            {proposes.filter((x) => x.date === date).map((x) => <span key={`p${x.installation_id}`} className="pl-mois__carte" data-propose="oui">{`Proposé ici : ${x.client}${x.jalon ? `, déplace aussi ${nomJalon(x.jalon)} du ${abrege(x.jalon.date)} ${quantieme(x.jalon.date)}` : ''}`}</span>)}
            {absences.map((x) => {
              const qui = x.toute_l_equipe ? x.equipe_nom : (x.personnes ?? []).join(', ')
              return <span key={`a${(x.ids ?? []).join('-')}`} className="pl-mois__absence" data-hors-recherche={correspond(q, x.libelle, x.equipe_nom, ...(x.personnes ?? [])) ? undefined : 'oui'}><span>{[majuscule(x.libelle ?? x.type_libelle ?? 'Indisponible'), qui].filter(Boolean).join(' · ')}</span></span>
            })}
            {conflits.map((k) => <span key={`${k.genre}${k.ligne ?? ''}${(k.cartes ?? []).join('-')}`} className="pl-case__alerte"><Alerte />{k.genre === 'absence' ? `${k.equipe_nom} indisponible` : alerteConflit(k, cartes)}</span>)}
          </div>
        )
      }))}
    </div>
  </>)
}

// Vue « Carte » (ACHT1511) : un repère par chantier de la semaine qui a une position
// servie ; l'étiquette dit ses jours et son équipe. Les chantiers sans position sont
// comptés en clair, jamais placés au hasard.
export function PlanningCarte({ equipes, q, onPosition }) {
  const naviguer = useNavigate()
  const { reperes, sans } = useMemo(() => {
    const parChantier = new Map()
    for (const eq of equipes) for (const j of eq.jours ?? []) for (const c of j.cartes ?? []) {
      if (!correspond(q, c.client, c.ville, c.reference, eq.nom)) continue
      const k = parChantier.get(c.installation_id) ?? { c, jours: new Set(), equipes: new Set(), attente: null }
      k.attente ??= attenteClient(c)
      k.jours.add(j.date); k.equipes.add(eq.nom)
      parChantier.set(c.installation_id, k)
    }
    const tous = [...parChantier.values()]
    const places = tous.filter(({ c }) => c.latitude != null && c.longitude != null)
    return {
      sans: tous.filter((x) => !places.includes(x)).map(({ c }) => c),
      reperes: places.map(({ c, jours, equipes: noms, attente }) => ({
        id: c.installation_id, lat: Number(c.latitude), lng: Number(c.longitude),
        label: `${[c.client, c.ville].filter(Boolean).join(' — ')} · ${[...jours].sort().map((d) => `${abrege(d)} ${quantieme(d)}`).join(', ')} · ${[...noms].join(', ')}${attente ? ` · ${attente}` : ''}`,
      })),
    }
  }, [equipes, q])
  const sansPosition = sans.length
  const aEcrire = onPosition ? sans.filter((c) => c.peut_modifier !== false) : []
  return (
    <div className="pl-carte-vue" data-testid="planning-carte">
      {reperes.length === 0
        ? <p className="pl-placer__detail">{q ? 'Aucun chantier de la semaine ne correspond avec une position.' : 'Aucun chantier de cette semaine n’a de position : rien à placer sur la carte.'}</p>
        : (
          <Suspense fallback={<Spinner />}>
            <MapView markers={reperes} height="100%" onMarkerClick={(m) => naviguer(`/chantiers?id=${m.id}`)} />
          </Suspense>
        )}
      {sansPosition > 0 && (
        <p className="pl-carte-vue__note">{`${sansPosition} ${pluriel(sansPosition, 'chantier')} sans position : ${sansPosition > 1 ? 'ils ne sont' : 'il n’est'} pas sur la carte.${aEcrire.length ? '' : ' Position à renseigner par un responsable des chantiers.'}`}</p>
      )}
      {aEcrire.length > 0 && <button type="button" className="pl-bouton" onClick={() => onPosition(aEcrire)}>{aEcrire.length > 1 ? `Renseigner la position de ces ${aEcrire.length} chantiers` : `Renseigner la position : ${aEcrire[0].client}`}</button>}
    </div>
  )
}

export function CartePlanning({ segment, jours, onPlanifier, onRedater, glisser, estompe = false, risques = [], conflit = false, dansCadre = false }) {
  const { cartes, attente, debut, fin } = segment
  const c = cartes[0]
  const derniere = cartes[cartes.length - 1]
  const etiree = cartes.length > 1
  // Chantier daté SANS intervention (lot 2, cohérence 3) : ni déplacement ni
  // réaffectation, ni « jour N sur M » ; son seul geste est « Planifier ».
  const sansIntervention = c.intervention_id == null
  const rangs = sansIntervention || !(c.jour_total > 1) ? null
    : etiree ? c.jour_rang === 1 && derniere.jour_rang === c.jour_total ? `jours 1 à ${c.jour_total}` : `jours ${c.jour_rang} à ${derniere.jour_rang} sur ${c.jour_total}` : `Jour ${c.jour_rang} sur ${c.jour_total}`
  // Maquette : une carte d'un jour dit « Fès · Pose » ; les panneaux et la puissance s'écrivent
  // sur une carte étirée, et restent dans l'infobulle des autres.
  const taille = [c.nb_panneaux > 0 && `${c.nb_panneaux} ${c.nb_panneaux > 1 ? 'panneaux' : 'panneau'}`, kwc(c.puissance_kwc)]
  // La suite d'une pose déjà commencée ne dit que son rang (« Jour 4 sur 4 ») : le reste est dans l'infobulle.
  const morceaux = (!etiree && rangs && c.jour_rang > 1 ? [] : [!etiree && c.ville, c.type_libelle, ...(etiree ? [...taille, rangs] : [])]).filter(Boolean)
  // ACHT1404 écart 2 — UNE phrase qui passe à la ligne comme un texte : l'espace
  // AVANT chaque « · » est insécable (et celle de « 6,96 kWc »), donc une ligne ne
  // commence jamais par le point ; le nom du client s'écrit en entier.
  const detailLie = morceaux.map((m) => m.replace(/ /g, '\u00a0')).join('\u00a0· ')
  const court = (i) => `${abrege(jours[i].date)} ${quantieme(jours[i].date)}`
  const quand = etiree ? `${court(debut)} au ${court(fin)}` : court(debut)
  // G6 — une pose se redate d'ici : glisser, ou le bouton. De plusieurs jours, elle bouge en
  // entier : la fenêtre dit chaque jour d'arrivée avant d'écrire (PLA4-M5).
  const redatable = Boolean(onRedater) && c.type === 'pose' && !sansIntervention
  // T8-2 — rien ne manque, mais tout n'est pas arrivé : le Matériel dit ce jour « manque »,
  // la carte dit la livraison attendue (servie).
  const arrivee = c.materiel_en_route?.livraison_prevue
  const livraison = c.materiel_en_route ? (arrivee ? `Livraison ${abrege(arrivee)} ${quantieme(arrivee)}` : 'Matériel en route') : null
  const lien = (
    <Link to={`/chantiers?id=${c.installation_id}`} draggable={redatable ? false : undefined} className="pl-carte" data-retard={c.retard_jours > 0 ? 'oui' : undefined} data-conflit={conflit ? 'oui' : undefined} data-attente={attente ? 'oui' : undefined} data-hors-recherche={estompe ? 'oui' : undefined}
      title={[c.client, [c.ville, c.type_libelle, ...taille].filter(Boolean).join(' · '), quand, c.materiel_manques > 0 && `${c.materiel_manques} ${pluriel(c.materiel_manques, 'article')} à commander`, livraison].filter(Boolean).join(' — ')}>
      <span className="pl-carte__client">{etiree && c.ville ? `${c.client} — ${c.ville}` : c.client}</span>
      {detailLie && <span className="pl-carte__detail">{detailLie}</span>}
      {!etiree && rangs && <span className="pl-carte__detail">{rangs}</span>}
      {risques.map((r) => <span key={r.date} className="pl-carte__alerte" title={r.texte}>{`${causesDe([r]).join(' et ') || 'Météo à risque'} ${(r.causes ?? []).length > 1 ? 'annoncés' : (r.causes ?? [])[0] === 'vent' ? 'annoncé' : 'annoncée'}${etiree ? ` ${abrege(r.date)} ${quantieme(r.date)}` : ''}`}</span>)}
      {c.materiel_manques > 0 && <span className="pl-carte__alerte">{`${c.materiel_manques} ${c.materiel_manques > 1 ? 'manquent' : 'manque'}`}</span>}
      {livraison && <span className="pl-carte__alerte">{livraison}</span>}
      {c.retard_jours > 0 && <span className="pl-case__alerte"><Alerte />{`En retard de ${c.retard_jours} ${pluriel(c.retard_jours, 'jour')}`}</span>}
      {attente && <span className="pl-carte__alerte">{etiree && <span className="pl-carte__rond" aria-hidden="true" />}{dansCadre && attente === ATTENTE ? <><span className="sr-only">{attente}</span><span aria-hidden="true" title={attente}>À{'\u00a0'}confirmer</span></> : attente}</span>}
    </Link>
  )
  return (
    <div className={sansIntervention ? 'pl-rang pl-carte-bloc' : 'pl-rang'} data-du={jours[debut].date} data-au={jours[fin].date}
      data-etiree={etiree && redatable ? 'oui' : undefined} data-geste={!etiree && redatable ? 'oui' : undefined} data-sans-intervention={sansIntervention ? 'oui' : undefined} style={place(segment)} {...(redatable ? glisser(`pose:${c.intervention_id}`) : {})}>
      {lien}
      {redatable && !etiree && <button type="button" className="pl-lien pl-carte__geste" title="Changer la date" aria-label={`Changer la date : ${c.client}`} onClick={() => onRedater(c, jours[debut].date)}><Agenda /><span>Changer la date</span></button>}
      {/* Sur une carte étirée, le geste tient DANS la carte : la bande ne grandit pas. */}
      {redatable && etiree && <button type="button" className="pl-carte__date" title="Changer la date" aria-label={`Changer la date : ${c.client}`} onClick={() => onRedater(c, jours[debut].date)}><Agenda /></button>}
      {sansIntervention && onPlanifier && (
        <button type="button" className="pl-bouton pl-bouton--doux" aria-label={`Planifier ${c.client}`} onClick={() => onPlanifier(c, jours[debut].date)}>Planifier</button>
      )}
    </div>
  )
}

// Une ligne de la grille. Les cases du jour (cible de dépôt, « Libre », cadre du conflit)
// tiennent toute la hauteur de la bande ; les cartes sont posées par-dessus, sur leurs rangs.
export function BandeEquipe({ eq, jours, absences, conflits, proposes, raisons, cartesServies, risques, q, survol, depot, glisser, onPlanifier, onRedater, onValider, onVoir, onRetirer, equipeAuTravail }) {
  const { segments, etires, piles } = rangerBande(eq, jours, absences, proposes)
  const cle = (date) => `${eq.equipe_id}t${eq.technicien_id ?? ''}${date}`
  const enConflit = jours.map((j, i) => {
    const ids = segments.filter((g) => g.cartes && g.debut <= i && i <= g.fin).map((g) => g.cartes[i - g.debut].intervention_id)
    return conflits.filter((k) => k.date === j.date && (k.ligne ? k.ligne === cleLigne(eq) : (k.cartes ?? []).some((id) => ids.includes(id))))
  })
  const rangs = Math.max(1, ...piles.map((p) => p.sous))
  const ailleurs = proposes.filter((x) => !jours.some((j) => j.date === x.date)).sort((a, b) => a.date.localeCompare(b.date))
  // PLA6-F3 — une ligne dont ce compte ne voit rien le dit une fois, pas à chaque jour.
  const muette = eq.lecture_partielle && segments.length === 0
  const vide = (date) => { if (muette) return null
     const avec = equipeAuTravail(eq, date); return avec ? `Avec ${avec}` : eq.ajoutee ? null : eq.lecture_partielle ? 'Non visible' : 'Libre' }
  const segment = (g) => {
    if (g.absence) {
      const x = g.absence
      // Sur la ligne de la personne, son nom est déjà en tête : on dit d'où vient l'absence.
      const qui = eq.technicien_id != null ? (x.toute_l_equipe ? x.equipe_nom : null) : x.toute_l_equipe ? 'Toute l’équipe' : (x.personnes ?? []).join(', ')
      return (
        <div key={`a${x.ids.join('-')}-${g.debut}`} className="pl-rang pl-indispo" data-toute={x.toute_l_equipe ? 'oui' : 'non'}
          data-du={jours[g.debut].date} data-au={jours[g.fin].date} style={place(g)}>
          <span className="pl-indispo__libelle">{majuscule(x.libelle ?? x.type_libelle ?? 'Indisponible')}</span>
          {qui && <span className="pl-indispo__qui">{qui}</span>}
          {onRetirer && eq.technicien_id == null && (
            <button type="button" className="pl-indispo__retirer" aria-label={`Retirer l’indisponibilité : ${x.libelle ?? x.type_libelle}, ${x.equipe_nom}`} onClick={() => onRetirer(x)}>Retirer</button>
          )}
        </div>
      )
    }
    if (g.propose) {
      return (
        <div key={`p${g.propose.installation_id}`} title={raisonRemede(g.propose)} className="pl-rang pl-propose" data-du={jours[g.debut].date} data-au={jours[g.fin].date} style={place(g)}>
          <span className="pl-propose__titre">{`Proposé ici : ${g.propose.client}`}</span>
          {g.propose.jalon && <span className="pl-propose__qui">{`déplace aussi ${nomJalon(g.propose.jalon)} du ${abrege(g.propose.jalon.date)} ${quantieme(g.propose.jalon.date)}`}</span>}
          {g.propose.nom_personne && eq.technicien_id == null && <span className="pl-propose__qui">{`avec ${g.propose.nom_personne}`}</span>}
          {materielRemede(g.propose) && <span className="pl-propose__qui">{g.propose.materiel_manques > 0 ? `${g.propose.materiel_manques} ${g.propose.materiel_manques > 1 ? 'manquent' : 'manque'}` : majuscule(materielRemede(g.propose))}</span>}
          {onValider && g.propose.modifiable && <button type="button" className="pl-lien" aria-label={`Valider la proposition : ${g.propose.client}`} onClick={() => onValider(g.propose)}>Valider</button>}
        </div>
      )
    }
    const c = g.cartes[0]
    const ids = g.cartes.map((x) => x.intervention_id)
    return (
      <CartePlanning key={c.intervention_id ?? `inst-${c.installation_id}`} segment={g} jours={jours}
        risques={risques.filter((r) => r.intervention_id != null && ids.includes(r.intervention_id))}
        dansCadre={g.fin === g.debut && enConflit[g.debut].length > 0}
        conflit={g.cartes.some((x, i) => x.conflit || conflits.some((k) => k.ligne === cleLigne(eq) && k.date === jours[g.debut + i].date && k.poses.includes(x)))}
        estompe={!correspond(q, c.client, c.ville, c.reference, eq.nom)}
        glisser={glisser} onRedater={onRedater && c.peut_modifier !== false ? (x, date) => onRedater(x, date, eq) : null}
        onPlanifier={onPlanifier && c.peut_modifier !== false ? onPlanifier : null} />
    )
  }
  return (
    <div className="pl-bande" style={{ '--pl-rangs': rangs }}>
      <div className="pl-equipe">
        <span className="pl-equipe__tete">
          <span className="pl-equipe__initiale" aria-hidden="true">{eq.initiale}</span>
        </span>
        <span className="pl-equipe__qui">
          <span className="pl-equipe__nom">{eq.nom}</span>
          {Number.isInteger(eq.nb_membres) && <span className="pl-equipe__membres">{`${eq.nb_membres} ${pluriel(eq.nb_membres, 'poseur')}`}</span>}
          {raisons.map((t) => <span key={t} className="pl-equipe__membres">{t}</span>)}
          {/* Créneau proposé hors de la semaine affichée : il se lit sous le nom, et y mène. */}
          {ailleurs.length > 0 && <span className="pl-equipe__ailleurs">Proposé{ailleurs.map((x) => {
            const quoi = `${x.client} proposé ici le ${abrege(x.date)} ${quantieme(x.date)} ${moisFr(x.date)}`
            return <button key={x.installation_id} type="button" className="pl-renvoi" title={`${quoi} : voir cette semaine`} aria-label={quoi} onClick={() => onVoir(x.date)}>{`${abrege(x.date)} ${quantieme(x.date)}`}</button>
          })}</span>}
        </span>
      </div>
      {jours.map((j, i) => (
        <div key={j.date} className="pl-case" data-jour={j.date} data-conflit={enConflit[i].length ? 'oui' : undefined}
          data-survol={survol === cle(j.date) ? 'oui' : undefined} style={{ gridColumn: i + 2 }} {...depot(cle(j.date), j.date, eq)}>
          {vide(j.date) && piles[i].sous === 0 && piles[i].segments.length === 0 && <span className="pl-case__vide">{vide(j.date)}</span>}
        </div>
      ))}
      {muette && <span className="pl-case__vide pl-bande__muette">Non visible avec votre compte</span>}
      {etires.map(segment)}
      {piles.map((p, i) => (p.segments.length > 0 || enConflit[i].length > 0) && (
        <PileDuJour key={`p${jours[i].date}`} pile={p} rang={i} date={jours[i].date} conflits={enConflit[i]} cartesServies={cartesServies} ligne={eq.nom}>{p.segments.map(segment)}</PileDuJour>
      ))}
    </div>
  )
}

// La pile d'un jour, sous les cartes étirées. En conflit, elle est le cadre rouge, entier et seul sur
// sa place : aucune carte ne le couvre, et il nomme chaque chantier du conflit.
function PileDuJour({ pile, rang, date, conflits, cartesServies, ligne, children }) {
  const alertes = conflits.map((k) => alerteConflit(k, cartesServies, ligne))
  return (
    <div className="pl-pile" data-sous={pile.sous > 0 ? 'oui' : undefined} data-conflit={alertes.length ? 'oui' : undefined}
      style={{ gridColumn: rang + 2, gridRow: `${pile.sous + 1} / -1` }}>
      {nomsDuCadre(pile, conflits, cartesServies).map((c) => <span key={c.installation_id} className="pl-cadre__nom" title={[c.client, c.ville].filter(Boolean).join(' — ')}>{c.client}</span>)}
      {children}
      {alertes.length > 0 && (
        <div className="pl-rang pl-rang--alerte" data-du={date} data-au={date}>
          {/* Une case fait 93 px : « En double » tient sur une ligne, la phrase entière reste à l'infobulle et aux lecteurs d'écran. */}
          {alertes.map((t) => <span key={t} className="pl-case__alerte" title={t}><Alerte />{t.endsWith(' le même jour') ? <><span aria-hidden="true">En double</span><span className="sr-only">{t}</span></> : <span>{t}</span>}</span>)}
        </div>
      )}
    </div>
  )
}
