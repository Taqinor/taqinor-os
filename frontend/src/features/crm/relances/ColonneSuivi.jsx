import { MarqueSuivi, PieceRepliee, lignesDuCadre, numeroLisible } from './marqueSuivi'
import { useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, MessageCircle, Phone } from 'lucide-react'
import RondPersonne from '../signes/RondPersonne'
import Piece from './coque/Piece'
import FileSuivi from './FileSuivi'
import SigneEtat from './SigneEtat'
import ProchaineAction from './ProchaineAction'
import GrilleIssues from './GrilleIssues'
import FicheACote from './FicheACote'
import useFicheACote from './useFicheACote'
import AideClavier from './AideClavier'
import { useChoixClavier, useClavierFile } from './clavierFile'
import { familleCanal } from './parcours'
import { motRetard } from './libellesSuivi'
import { useCarteDoree } from '../../onboarding/priseEnMain/commun'

/* L5S-134 — la disposition du suivi (maquette). Large, dès 1280 px : la file à gauche ; à droite
   « Prochaine action » (elle suit la ligne marquée), puis les pièces Contrôle et Équipe. Étroite : le
   contrôle et l'équipe passent AU-DESSUS de la file, repliés sur une ligne de résumé (L5S-286). La file garde sa clé
   d'une disposition à l'autre : la ligne marquée et la saisie en cours restent. */
const LARGE = '(min-width: 1280px)'

function abonner(rappel) {
  const requete = window.matchMedia?.(LARGE)
  requete?.addEventListener?.('change', rappel)
  return () => requete?.removeEventListener?.('change', rappel)
}
const estLarge = () => Boolean(window.matchMedia?.(LARGE).matches)

const VERBES = { tache: 'À faire pour', email: 'Envoyer un e-mail à', message: 'Écrire à', appel: 'Rappeler' }

/* Ce que « Prochaine action » dit d'une ligne : ses seuls champs servis. Aucun appel d'API de plus :
   le message s'ouvre comme depuis la ligne (`onOuvrirMessage`), et « Appeler » demande à la ligne
   d'ouvrir SON panneau d'appel (`onAppeler`, absent quand la ligne n'est pas dessinée). */
// L5S-292 — le même retard que la ligne (`Quand`, `LigneSuivi.jsx`) : les jours servis, sinon le mot seul.
function retardDeLigne(etape) {
  if (!etape.overdue) return null
  const jours = etape.jours_ouvres_retard
  return Number.isInteger(jours) && jours >= 1 ? { jours } : { signe: 'regler', texte: motRetard(etape) }
}

function actionDeLigne(etape, onOuvrirMessage, onAppeler, dore, gestesLigne = null) {
  if (!etape) return { titre: null }
  const genre = (etape.est_tache && 'tache') || (etape.canal === 'email' && 'email')
    || familleCanal(etape.canal)
  const numero = (genre === 'message' && etape.lead_whatsapp) || etape.lead_telephone
  const whatsapp = genre !== 'tache' && genre !== 'email' && (etape.lead_whatsapp || etape.lead_telephone)
    ? {
      code: 'whatsapp', libelle: 'WhatsApp', onClick: () => onOuvrirMessage(etape),
      icone: <MessageCircle size={18} strokeWidth={2} aria-hidden="true" focusable="false" />,
    }
    : null
  return {
    titre: <>{VERBES[genre]} <bdi>{etape.lead_nom}</bdi></>,
    raison: etape.libelle || null,
    numero: numero && !etape.lead_pii_masquee ? { affiche: numeroLisible(numero), tel: numero } : null,
    retard: retardDeLigne(etape),
    nePlusContacter: Boolean(etape.lead_ne_plus_contacter),
    gestePrincipal: (genre === 'message' && whatsapp && { ...whatsapp, dore })
      || (genre === 'appel' && onAppeler && etape.lead_telephone ? {
        code: 'appeler', libelle: 'Appeler', onClick: onAppeler, dore,
        icone: <Phone size={18} strokeWidth={2} aria-hidden="true" focusable="false" />,
      } : null),
    // L5S-286 — sous le bouton principal, les gestes de la ligne (maquette : « Pas joint », « Il a
    // répondu », « Reporter »). Ligne non dessinée : le seul raccourci qui ne dépend pas d'elle.
    gestesSecondaires: gestesLigne ?? (genre === 'appel' && whatsapp ? [whatsapp] : []),
  }
}

/** La pièce Équipe : les commerciaux que le contrôle du suivi sert déjà, chacun avec ses
 *  retards quand ils sont servis (absents : rien, jamais un zéro supposé). */
export function EquipeSuivi({ commerciaux, segment = null, perime = false }) {
  // Repliée, la barre porte déjà le titre : celui-ci reste lu, pas montré une seconde fois.
  const repliee = useContext(PieceRepliee)
  return (
    <div className="cs-equipe">
      <div className="cs-carte__tete">
        <h2 className={repliee ? 'sr-only' : 'cs-carte__titre'}>Équipe</h2>
        <Link to="/crm/cockpit-equipe" className="cs-carte__lien focus-ring">
          Ouvrir{' '}<span className="sr-only">le cockpit d’équipe</span>
        </Link>
      </div>
      {(segment || perime) && (
        <p className="cs-equipe__note">
          {[segment && `Segment : ${segment}`, perime && 'Pas à jour'].filter(Boolean).join(' · ')}
        </p>
      )}
      <ul>
        {commerciaux.map((c) => (
          <li key={c.id}>
            <RondPersonne nom={c.nom} taille={28} lettres={1} muet />
            <bdi>{c.nom}</bdi>
            {typeof c.retards === 'number' && (
              <span className={c.retards ? 'cs-equipe__retards' : 'cs-equipe__retards cs-equipe__retards--aucun'}>
                {c.retards ? `${c.retards} ${c.retards > 1 ? 'retards' : 'retard'}` : 'à l’heure'}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

/* Étroite : une pièce repliée sur UNE ligne (ce qu'elle sert déjà), au-dessus de la file. Son contenu reste
   monté, caché : c'est lui qui lit le serveur, donc qui donne le résumé (`{ etat, texte }` : le signe et la phrase). */
function Replie({ titre, resume, children }) {
  const [ouvert, setOuvert] = useState(false)
  const id = useId()
  const ligne = (
    <>
      <span className="cs-replie__titre">{titre}{resume && ' :'}</span>{' '}
      {resume && <span className="cs-replie__resume">{resume.texte}</span>}
    </>
  )
  return (
    <Piece as="div" className="cs-bloc">
      <button type="button" className="cs-replie" data-piece={titre} aria-expanded={ouvert} aria-controls={id} onClick={() => setOuvert((v) => !v)}>
        {resume?.etat ? <SigneEtat etat={resume.etat}>{ligne}</SigneEtat> : ligne}
        <ChevronDown className="size-4" aria-hidden="true" />
      </button>
      <div id={id} role="region" aria-label={titre} hidden={!ouvert}><PieceRepliee.Provider value>{children}</PieceRepliee.Provider></div>
    </Piece>
  )
}

const aFaire = (liste) => liste.filter((e) => !e.statut || e.statut === 'a_faire')

// La prochaine ligne à faire après `id`, dans l'ordre de la file ; à défaut, la première qui reste.
function suivante(ordre, lignes, id) {
  const restantes = aFaire(lignes).map((e) => e.id).filter((autre) => autre !== id)
  return ordre.slice(ordre.indexOf(id) + 1).find((autre) => restantes.includes(autre)) ?? restantes[0] ?? null
}

// Ce que « Passer » dit : l'étape reste à faire, et où l'on est.
function direPasse(passe, lignes) {
  const nom = (id) => lignes.find((e) => e.id === id)?.lead_nom
  if (!nom(passe.id)) return ''
  const reste = `${nom(passe.id)} : rien n’est noté, l’étape reste à faire.`
  return nom(passe.apres) ? `${reste} Ligne suivante : ${nom(passe.apres)}.` : `${reste} C’est la dernière ligne de la liste.`
}

export default function DispositionSuivi({
  file, lignes = [], entiere = lignes, illisible = false, chargement = false, onOuvrirMessage,
  avant = null, controle = null, equipe = null, resumeControle = null, resumeEquipe = null,
  bandeau = null, mouvement = null, onSuite = null, onFicheModifiee, tete = null, filtres = null, telephone = false,
}) {
  const large = useSyncExternalStore(abonner, estLarge, () => false)
  const fiche = useFicheACote()
  const [marque, setMarque] = useState(fiche.etape)
  const cadre = useRef(null)
  // L5S-145 — après un geste, la ligne SUIVANTE de la file d'avant est marquée, avant même que la ligne faite
  // ne parte ; L5S-146 — une ligne rendue par « Annuler » l'est dès que la relecture la remet à sa place.
  const [vu, setVu] = useState(mouvement)
  const [ordre, setOrdre] = useState(() => lignes.map((e) => e.id))
  // L5S-149 — la dernière ligne passée, tant qu'aucun geste n'a suivi ; `courantes` : les lignes à faire, dans l'ordre.
  const [passe, setPasse] = useState(null)
  // L5S-187 — aucune ligne ouverte depuis le dernier geste : le bandeau « Annuler » reste à l'écran.
  const [gesteNeuf, setGesteNeuf] = useState(false)
  const courantes = useRef([])
  useEffect(() => { courantes.current = aFaire(lignes).map((e) => e.id) })
  // L5S-227 — « Passer » sur la dernière ligne montrée demande la suite ; la ligne qui la suit prend alors la marque.
  const suite = useRef(onSuite)
  useEffect(() => { suite.current = onSuite })
  const attendue = useRef(null)
  if (mouvement !== vu) {
    setVu(mouvement)
    setPasse(null)
    setGesteNeuf(mouvement !== null)
    if (mouvement) setMarque(mouvement.genre === 'annule' ? mouvement.id : suivante(ordre, lignes, mouvement.id))
  }
  const ids = lignes.map((e) => e.id)
  if (ids.join() !== ordre.join()) setOrdre(ids)
  // La ligne marquée est une ligne dessinée ; sinon la première à faire de la file ENTIÈRE : un filtre
  // vide ne dit pas « Rien de prévu » quand d'autres relances restent.
  const suivie = aFaire(lignes).find((e) => e.id === marque) ?? aFaire(entiere)[0] ?? null
  const rang = suivie ? lignes.indexOf(suivie) : -1
  const poserCadre = useCallback((noeud) => { cadre.current = noeud }, [])

  // Un seul doré à l'écran : il s'éteint dès qu'une ligne est ouverte (son panneau a le sien, un
  // appel compris) ou que la carte de prise en main montre le sien.
  const [ouvertes, setOuvertes] = useState(0)
  // Plusieurs lignes ouvertes : le doré est à la dernière ouverte, ou à celle où l'on agit.
  const [pile] = useState(() => ({ ids: [], abonnes: new Set() }))
  const carteDoree = useCarteDoree()
  const dore = !carteDoree && ouvertes === 0
  // L5S-158 — la fiche à côté resserre la file : sa place est notée avant, et rendue au pixel à la fermeture.
  const place = useRef(null)
  const { ouvrir } = fiche
  const ouvrirRef = useRef(ouvrir)
  useEffect(() => { ouvrirRef.current = ouvrir })
  const ouvrirFiche = useCallback((etape) => {
    place.current ??= { haut: cadre.current?.scrollTop ?? 0 }
    place.current.etape = etape.id
    setMarque(etape.id)
    ouvrirRef.current(etape)
  }, [])
  useLayoutEffect(() => {
    if (!cadre.current) return
    if (fiche.lead !== null) cadre.current.querySelector(`[data-ligne="${fiche.etape}"]`)?.scrollIntoView?.({ block: 'nearest' })
    else if (place.current) {
      cadre.current.scrollTop = place.current.haut
      cadre.current.querySelector(`[data-ligne="${place.current.etape}"] :is(.cs-ligne__fiche, .cs-ligne__phrase)`)?.focus({ preventScroll: true })
      place.current = null
    }
  }, [fiche.lead, fiche.etape])

  const [appels] = useState(() => new Map())
  // Ce que chaque ligne offre, et sa signature : la colonne se redessine quand celle de la ligne suivie
  // change (les lignes s'inscrivent dans leurs effets, après le rendu de la colonne).
  const [offres] = useState(() => ({ gestes: new Map(), signes: new Map(), abonnes: new Set() }))
  const liaison = useMemo(() => ({
    // Les issues d'un appel vont dans « Prochaine action » quand elle se voit.
    large: large && fiche.lead === null,
    ouvrirFiche, enOuverture: fiche.enOuverture,
    inscrire: (id, appeler, gestesLigne = [], enAppel = false) => {
      appels.set(id, appeler)
      offres.gestes.set(id, gestesLigne)
      const signe = JSON.stringify({ enAppel, gestes: gestesLigne.map((g) => [g.code, g.libelle, g.suite, g.href]) })
      if (offres.signes.get(id) !== signe) {
        offres.signes.set(id, signe)
        offres.abonnes.forEach((rappel) => rappel())
      }
      return () => { appels.delete(id); offres.gestes.delete(id) }
    },
    ouverte: (id) => {
      const dire = () => { setOuvertes(pile.ids.length); pile.abonnes.forEach((rappel) => rappel()) }
      pile.ids.push(id)
      setGesteNeuf(false)
      dire()
      return () => { pile.ids.splice(pile.ids.indexOf(id), 1); dire() }
    },
    agir: (id) => {
      if (pile.ids.at(-1) === id || !pile.ids.includes(id)) return
      pile.ids.push(...pile.ids.splice(pile.ids.indexOf(id), 1))
      pile.abonnes.forEach((rappel) => rappel())
    },
    suivreDore: (rappel) => {
      pile.abonnes.add(rappel)
      return () => pile.abonnes.delete(rappel)
    },
    tientDore: (id) => pile.ids.at(-1) === id,
    // L5S-149 — « Passer » : la marque et le clavier vont à la ligne suivante, aucun appel d'API.
    passer: (id) => {
      const apres = courantes.current.slice(courantes.current.indexOf(id) + 1)[0] ?? null
      if (apres === null && suite.current) { attendue.current = id; setMarque(id); suite.current(); return }
      setPasse({ id, apres })
      if (apres === null) return
      setMarque(apres)
      cadre.current?.querySelector(`[data-ligne="${apres}"] .cs-ligne__phrase`)?.focus()
    },
  }), [appels, offres, pile, large, fiche.lead, fiche.enOuverture, ouvrirFiche])
  const appeler = rang >= 0 ? () => appels.get(suivie.id)?.() : null
  const idSuivie = rang >= 0 ? suivie.id : null
  const sAbonner = useCallback((rappel) => {
    offres.abonnes.add(rappel)
    return () => offres.abonnes.delete(rappel)
  }, [offres])
  const signeSuivie = useSyncExternalStore(sAbonner, () => offres.signes.get(idSuivie) ?? '', () => '')
  // Codes et libellés viennent de la signature ; le clic prend le gestionnaire du dernier rendu de la ligne.
  const offreSuivie = signeSuivie ? JSON.parse(signeSuivie) : null
  const gestesSuivie = offreSuivie ? offreSuivie.gestes.map(([code, libelle, suite, href]) => (
    { code, libelle, suite, href, onClick: () => offres.gestes.get(idSuivie)?.find((g) => g.code === code)?.onClick() }
  )) : null

  // La ligne suivie est marquée à sa place, dans les deux dispositions.
  useEffect(() => {
    if (!cadre.current) return
    const dessinees = lignesDuCadre(cadre.current)
    // L5S-142 — la première ligne qui a une suite à dire la dit pour toute la file (`LigneSuivi.jsx`).
    const diseuse = dessinees.find((ligne) => ligne.querySelector(':scope > .cs-ligne__effet'))
    dessinees.forEach((ligne, i) => {
      ligne.toggleAttribute('data-dit-suite', ligne === diseuse)
      if (i === rang) {
        ligne.setAttribute('data-marquee', 'oui')
        ligne.setAttribute('aria-current', 'true')
      } else {
        ligne.removeAttribute('data-marquee')
        ligne.removeAttribute('aria-current')
      }
    })
  })

  // L5S-145 — la ligne marquée reçoit le clavier, sauf si la personne écrit déjà ailleurs.
  useEffect(() => {
    if (mouvement?.genre !== 'traite' || marque === null) return
    const ou = document.activeElement
    if (ou && ou !== document.body && !ou.closest(`[data-ligne="${mouvement.id}"], .cs-action`)) return
    cadre.current?.querySelector(`[data-ligne="${marque}"] .cs-ligne__phrase`)?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule fois par geste, jamais quand la marque change ensuite
  }, [mouvement])

  // Étroite : la ligne faite, une fois repliée, laisse la page plus courte ; la suivante est ramenée à l'écran.
  const partie = mouvement?.genre === 'traite' && !lignes.some((e) => e.id === mouvement.id)
  useEffect(() => {
    if (large || mouvement?.genre !== 'traite' || marque === null) return
    const ligne = cadre.current?.querySelector(`[data-ligne="${marque}"]`)
    const ou = document.activeElement
    if (ou && ou !== document.body && !ligne?.contains(ou)) return
    ligne?.scrollIntoView?.({ block: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- au geste, puis au départ de la ligne ; jamais quand la marque change ensuite
  }, [mouvement, partie])

  const liaisonPasser = liaison.passer
  useEffect(() => {
    const id = attendue.current
    if (id === null) return
    const ids = aFaire(lignes).map((e) => e.id)
    const derniere = ids.at(-1) === id
    if (derniere && marque === id && onSuite) return
    attendue.current = null
    // La personne est partie ailleurs, ou la ligne n'est plus là : on ne lui reprend pas le clavier.
    if (marque === id && ids.includes(id)) liaisonPasser(id)
  }, [lignes, marque, onSuite, liaisonPasser])

  const racine = useRef(null)
  const [aide, setAide] = useState(false)
  const [clavier, choisirClavier] = useChoixClavier()
  useClavierFile({ racine, actif: clavier, onPasser: () => idSuivie !== null && liaison.passer(idSuivie), onPanneau: (code) => appels.get(idSuivie)?.(code), onAide: () => setAide(true) })

  const piece = (
    <MarqueSuivi.Provider key="file" value={liaison}>
      <FileSuivi lignes={lignes} onMarquer={setMarque} cadre={poserCadre} bandeau={bandeau} onAide={large ? () => setAide(true) : undefined} avis={passe && marque === (passe.apres ?? passe.id) ? direPasse(passe, lignes) : ''}>{file}</FileSuivi>
    </MarqueSuivi.Provider>
  )
  const aCote = fiche.lead !== null && <FicheACote key="fiche" lead={fiche.lead} large={large} onModifiee={onFicheModifiee} onFermer={fiche.fermer} onPrete={fiche.arrivee} />
  // L5S-286 — maquette : le compte et les pastilles au-dessus de la pièce blanche, pas dedans. Au téléphone, Contrôle
  // et Équipe se glissent entre les deux.
  const apresEtages = telephone && !large
  const enTete = (tete || filtres) && <div key="tete" className="cs-suivi-tete">{tete}{!apresEtages && filtres}</div>
  const bloc = (contenu) => contenu && <Piece as="div" className="cs-bloc">{contenu}</Piece>
  return (
    <div className="cs-suivi" ref={racine} data-disposition={large ? 'large' : 'etroite'} data-dore={dore ? 'oui' : undefined} data-geste-neuf={gesteNeuf ? 'oui' : undefined} data-fiche={large && aCote ? 'oui' : undefined}>
      {large ? [
        enTete,
        piece,
        // Cachée sous la fiche, jamais démontée : ses lectures restent faites.
        <div key="colonne" className="cs-colonne" hidden={Boolean(aCote)}>
          {avant}
          {/* File jamais lue : on ne sait pas s'il reste à faire, on ne l'affirme pas. */}
          {!illisible && <ProchaineAction
            {...actionDeLigne(suivie, onOuvrirMessage, appeler, dore, gestesSuivie)} chargement={chargement}
            {...(offreSuivie?.enAppel && { surtitre: 'L’appel', titre: <bdi>{suivie.lead_nom}</bdi>, children: <GrilleIssues actions={gestesSuivie} onAction={(code) => gestesSuivie.find((g) => g.code === code)?.onClick()} /> })}
          />}
          {bloc(controle)}
          {bloc(equipe)}
        </div>,
        aCote,
      ] : [
        avant && <div key="avant" className="cs-autour">{avant}</div>,
        enTete,
        // L5S-286 — maquette : Contrôle et Équipe sous le titre, AU-DESSUS de la file, sur une ligne chacun.
        (controle || equipe) && (
          <div key="etages" className="cs-autour cs-etages">
            {controle && <Replie titre="Contrôle" resume={resumeControle}>{controle}</Replie>}
            {equipe && <Replie titre="Équipe" resume={resumeEquipe}>{equipe}</Replie>}
          </div>
        ),
        apresEtages && filtres && <div key="filtres" className="cs-suivi-filtres">{filtres}</div>,
        piece,
        aCote,
      ]}
      <AideClavier ouverte={aide} onOuvrir={setAide} actif={clavier} onChoisir={choisirClavier} />
    </div>
  )
}
