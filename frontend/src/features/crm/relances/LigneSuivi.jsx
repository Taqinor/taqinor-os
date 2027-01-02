import { libelleDe, placerALecran, usePlacerFormulaires } from './placerALecran'
import { Fragment, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { MessageCircle, Phone, Mail } from 'lucide-react'
import PastilleRetard from '../signes/PastilleRetard'
import SigneEtat from './SigneEtat'
import { initiale } from '../signes/initiale'
import { heureDue, heureTraite, messageRefus, lireBrouillon, ecrireBrouillon, effacerBrouillon } from './brouillonTouche'
import RelanceEtapeRow from './RelanceEtapeRow'
import MenuPlus from './MenuPlus'
import { gestesDeLigne } from './gestesLigne'
import { envoyerDirect, reponseDirecte, reponseSansSaisie } from './envoiFait'
import RetourAppel from './RetourAppel'
import GrilleIssues from './GrilleIssues'
import { enregistrerAppel, useRetourAppel } from './appelPasse'
import { dansUnChamp } from '../../taches/lib/clavierListe'
import { dialogueParDessus } from '../../../providers/focusedRecordShortcuts'
import { telHref } from '../../../lib/contactLinks'
import useEstTelephone from '../../../hooks/useEstTelephone'
import { erreursDuRefus, estRefusNomme, nommerErreurs } from './refusGeste'
import { suiteAnnoncee } from './suite'
import { DUREE_REPLI, numeroLisible, MarqueSuivi, ChoixSobres, SansDore } from './marqueSuivi'
import LigneDepliee from './LigneDepliee'
import LienFiche from './LienFiche'
import { PanneauFiche } from './RemarqueLigne'
import { ReporterLigne } from './PanneauReporter'
import { heureLisible } from './datesSuivi'
import PanneauReponse from './PanneauReponse'
import { numeroACorriger, useNumeroACorriger } from './numeroACorriger'
import PanneauPasOuvert from './PanneauPasOuvert'
import { CANAL_LABELS, motRetard } from './libellesSuivi'
import { SIGNED_STAGE } from '../stages'
import { useCarteDoree } from '../../onboarding/priseEnMain/commun'
import {
  PARCOURS, estTache, gestes, organiserReponses, reponsesDeLEtape, typeEtape,
} from './parcours'

/* L5S-138 — la ligne de la file : le nom, l'heure promise ou le retard, la phrase du serveur.
   Sous elle s'ouvrent les panneaux de `RelanceEtapeRow`, avec les mêmes gestionnaires. */

// Un seul signal de retard par ligne. Rien n'est calculé ici : `jours_ouvres_retard` est servi ou absent.
function Quand({ etape }) {
  if (etape.statut && etape.statut !== 'a_faire') {
    const a = heureLisible(heureTraite(etape.traite_le))
    return (
      <span className="cs-ligne__quand">
        {etape.statut_libelle}
        {a && <> à <bdi dir="ltr">{a}</bdi></>}
        {etape.traite_par_nom && <> <bdi>{etape.traite_par_nom}</bdi></>}
      </span>
    )
  }
  if (etape.overdue) {
    return (
      <span className="cs-ligne__quand">
        {Number.isInteger(etape.jours_ouvres_retard) && etape.jours_ouvres_retard >= 1
          ? <PastilleRetard jours={etape.jours_ouvres_retard} />
          : <SigneEtat etat="regler">{motRetard(etape)}</SigneEtat>}
      </span>
    )
  }
  if (etape.rappel_convenu_le) {
    const h = heureLisible(heureTraite(etape.due_at))
    if (!h) return <span className="cs-ligne__quand">promis au client</span>
    // L5S-286 — le signe de la maquette : à régler une fois l'heure promise passée, à surveiller avant.
    return (
      <span className="cs-ligne__quand">
        <SigneEtat etat={heureDue(etape) === 'maintenant' ? 'regler' : 'surveiller'}>
          <span>promis au client, <bdi dir="ltr">{h}</bdi></span>
        </SigneEtat>
      </span>
    )
  }
  const h = heureLisible(heureDue(etape))
  return h ? <span className="cs-ligne__quand"><bdi dir="ltr">{h}</bdi></span> : null
}

/* L5S-148 — ce qu'est devenu un geste sans réponse claire, sur SA ligne. Aucun renvoi pendant la vérification. */
function EchecLigne({ echec, nom, onReessayer }) {
  const [phrase, bouton] = {
    perdu: [`Non enregistré : « ${echec.texte} ». Votre saisie est gardée.`, 'Réessayer'],
    verif: ['Peut-être enregistré : on vérifie avant de renvoyer.', 'On vérifie…'],
    doute: ['Peut-être enregistré : la fiche n’a pas pu être relue, rien n’est renvoyé.', 'Vérifier'],
  }[echec.etat]
  return (
    <div className="cs-ligne__echec" data-testid="echec-ligne" data-etat={echec.etat}>
      <p role="alert">{phrase}</p>
      <button type="button" className="cs-geste" disabled={echec.etat === 'verif'} aria-label={`${bouton} : ${nom}`} onClick={onReessayer}>{bouton}</button>
    </div>
  )
}

// L5S-155 — les issues d'un appel (maquette), par leur code ; libellés et suites viennent de la table du parcours.
const ISSUES = ['pas_de_reponse', 'joint', 'rappel', 'visite', 'refus', 'numero_invalide']

// Les panneaux qui arrêtent le suivi de la fiche.
const SORTIES = ['classer', 'perdu']

const ICONES = { appeler: Phone, whatsapp: MessageCircle, email: Mail }
const ANCRES = { appeler: 'geste-noter-appel', whatsapp: 'geste-envoyer-whatsapp', reporter: 'geste-fixer-rappel' }

// N2 — « Pas sur WhatsApp » choisi, au menu ou sous « Autre réponse » : sa case et « Confirmer » se placent à
// l'écran (deux passes, comme N1 : le panneau finit de se monter entre les deux).
function placerPasSurWhatsApp(bouton, zone) {
  if (bouton?.textContent.trim() !== PARCOURS.modeles.pas_sur_whatsapp.label) return
  const placer = () => placerALecran(zone.querySelector('[data-testid="confirmer-sans-ouverture"], textarea'), zone)
  setTimeout(placer, 0)
  setTimeout(placer, 300)
}

// La suite de boutons de `RelanceEtapeRow` qui mène à une réponse : son groupe, puis elle.
function cheminVers(reponses, cible) {
  if (!cible) return []
  const item = organiserReponses(reponses)
    .find((it) => it.membres?.some((m) => m.reponse.id === cible.id))
  if (!item) return [cible.label]
  return item.genre === 'groupe' && item.membres[0].reponse.id === cible.id
    ? [item.label] : [item.label, cible.label]
}

const libellesGestes = (etape) => Object.fromEntries(gestes(etape.lead_segment).map((g) => [g.id, g.label]))

// Ce que la table offre sur cette étape : libellé et réponse visée par chaque code.
function catalogue(etape, type, props) {
  const reponses = reponsesDeLEtape(type, etape)
  const table = libellesGestes(etape)
  const nonJoint = reponses.find((r) => r.outcome === 'non_joint')
  const groupe = organiserReponses(reponses).find((it) => it.cle === 'pas_joint')
  const repondu = reponses.find((r) => r.outcome === 'joint')
  // La colonne « sans réponse » ne porte qu'une réponse qui le DIT : jamais « numéro invalide ».
  const sansReponse = reponses.find((r) => ['pas_de_reponse', 'sans_reponse'].includes(r.id))
  const surFiche = Boolean(etape.lead) && !etape.exemple
  const aCorriger = numeroACorriger(etape)
  const horsWhatsApp = etape.canal === 'whatsapp' ? reponses.find((r) => r.id === 'pas_sur_whatsapp') : null
  // Étape à venir : « Fait » est verrouillé (sauf tâche, ou message déjà ouvert depuis l'ERP,
  // comme dans `RelanceEtapeRow`) — aucune réponse n'est alors offerte sur la ligne.
  const verrou = props.enAvance && !estTache(type)
    && !(['whatsapp', 'email'].includes(etape.canal) && heureTraite(etape.message_ouvert_le))
  const issue = (libelle, cible) => (verrou ? null : { libelle, chemin: cheminVers(reponses, cible) })
  return {
    appeler: aCorriger ? null : { libelle: table.appeler },
    // L5S-189 — le numéro se corrige sur la fiche ; le signaler ne propose jamais « Perdu ».
    corriger: aCorriger && surFiche ? { libelle: 'Corriger le numéro' } : null,
    numero: !aCorriger && surFiche && !estTache(type) && (etape.lead_telephone || etape.lead_whatsapp)
      ? { libelle: 'Numéro à corriger', panneau: true } : null,
    whatsapp: etape.lead_ne_plus_contacter ? null : { libelle: CANAL_LABELS.whatsapp },
    email: { libelle: CANAL_LABELS.email },
    tache: reponses[0] ? issue(reponses[0].label, reponses[0]) : null,
    // L5S-142 — un clic note la première réponse du groupe, comme « Fait » puis « Confirmer » ; `suite` se
    // lit avant ce clic.
    pasjoint: groupe && !verrou
      ? { libelle: groupe.label, chemin: [groupe.label], directe: groupe.membres[0].reponse, suite: suiteAnnoncee(etape, groupe.membres[0].reponse, props.joursOuvres) }
      : (nonJoint ? issue(PARCOURS.groupes?.pas_joint?.label, nonJoint) : null),
    // D-SUIVI-4 — le bouton s'écrit « Sans réponse » (mot de la table) ; le libellé entier de la réponse reste
    // le nom lu, avec le même mot en tête.
    // L5S-143 — message ouvert depuis l'ERP : un clic suffit. Sinon « Pas ouvert » demande d'abord la case.
    sansreponse: sansReponse && !verrou ? {
      ...issue(sansReponse.label, sansReponse), directe: sansReponse, suite: suiteAnnoncee(etape, sansReponse, props.joursOuvres),
      ...(heureTraite(etape.message_ouvert_le)
        ? { libelle: table.sans_reponse, nom: sansReponse.label.replace(/^Pas de réponse/, table.sans_reponse) }
        : { libelle: table.pas_ouvert, nom: PARCOURS.gestes.find((g) => g.id === 'pas_ouvert')?.nom_lu, panneau: true }),
    } : null,
    // L5S-144 — un panneau de réponses ; celle que l'étape n'a pas n'y paraît pas.
    repondu: repondu && !verrou ? { libelle: table.repondu, panneau: true, reponses } : null,
    // Ouvert depuis « Il a répondu », jamais un bouton de la ligne.
    perdu: surFiche && !verrou && etape.lead_stage !== SIGNED_STAGE ? { libelle: PARCOURS.modeles.perdu.label, panneau: true } : null,
    // « Classer » met la FICHE au Froid avec sa raison (maquette, D-SUIVI-15), sur toute ligne due ; en vieux
    // retard il monte sur la ligne (L5S-139). « Perdu » reste une réponse de l'étape. Jamais sur une étape à
    // venir, ni sur une fiche signée : en sortir dés-accepterait son devis.
    classer: surFiche && !props.enAvance && etape.lead_stage !== SIGNED_STAGE ? { libelle: table.classer, panneau: true } : null,
    // L5S-150 — les jours à toucher demandent `file.jours_ouvres` ; sans eux, les champs d'aujourd'hui.
    reporter: { libelle: table.reporter, panneau: Boolean(props.joursOuvres?.length) },
    // L5S-149 — aller à la ligne suivante, sans rien écrire : offert là où la file sait laquelle suit.
    // L5S-286 — `menu` : le mot entier de la maquette sous « ⋯ », à la place du mot court.
    passer: props.onPasser ? { libelle: table.passer, menu: `${table.passer} à la suivante, sans rien écrire` } : null,
    // L5S-284 — ce geste CLÔT l'étape (« sautée ») : il porte le mot de la table, le même que le bouton de
    // la ligne ouverte.
    sauter: estTache(type) || props.enAvance ? null : { libelle: table.sauter },
    // L5S-291 — deux gestes sur la FICHE, offerts dès que l'étape en porte une (jamais sur l'exemple).
    noter: surFiche ? { libelle: table.noter, menu: `${table.noter} (une note libre)`, panneau: true } : null,
    // L5S-286 — un message parti vers un numéro sans WhatsApp se note depuis le menu de sa ligne.
    paswa: horsWhatsApp ? issue(horsWhatsApp.label, horsWhatsApp) : null,
    confier: surFiche ? { libelle: table.confier, panneau: true } : null,
    // L5S-188 — deux signaux de suivi : rien ne part au client.
    remarque: surFiche ? { libelle: 'Laisser une remarque', panneau: true } : null,
    decision: surFiche ? { libelle: 'Demander une décision', panneau: true } : null,
  }
}

const sansAbonnement = () => () => {}

export default function LigneSuivi(props) {
  const {
    etape, whatsappExemple = false, readOnly = false, porteAncres = false, echec = null, onReessayer,
    onOuvrirMessage, pied, suiteTraitee = null,
  } = props
  // CAD80 — un brouillon laissé rouvre la ligne avec sa saisie. La ligne d'exemple que la prise en
  // main désigne (`porteAncres`) s'ouvre d'emblée : repliée, elle n'a pas tous les gestes à montrer.
  const [ouvert, setOuvert] = useState(
    () => whatsappExemple || (!readOnly && (Boolean(porteAncres && etape.exemple) || Boolean(lireBrouillon(etape.id)))),
  )
  const [appel, setAppel] = useState(false)
  const [enAppel, setEnAppel] = useState(false)
  const [suite, setSuite] = useState([])
  const [annonce, setAnnonce] = useState('')
  const busyId = echec?.etat === 'verif' ? etape.id : props.busyId
  const carteDoree = useCarteDoree()
  const disposition = useContext(MarqueSuivi)
  const [montage, setMontage] = useState(0)
  // L5S-291 — « Noter », « Confier » ou « Classer » : un panneau sous la ligne, sans la déplier.
  const [panneau, setHors] = useState(null)
  const [refus, setRefus] = useState('')
  const telephone = useEstTelephone()
  const [retour, fermerRetour] = useRetourAppel(etape.id)
  const aCorriger = useNumeroACorriger(etape)
  const racine = useRef(null)
  const dessous = useRef(null)
  // Geste activé au clavier : son bouton disparaît, le focus suit dans le panneau.
  const focusRef = useRef(false)

  const ouvrir = (chemin = []) => { setOuvert(true); setSuite(chemin) }
  // La saisie « Fait » mise de côté le temps d'ouvrir un AUTRE panneau.
  const gardeeRef = useRef(null)
  const rendreSaisie = () => {
    if (gardeeRef.current && !lireBrouillon(etape.id)) ecrireBrouillon(etape.id, gardeeRef.current)
  }
  // Un geste ouvre toujours SON panneau : les panneaux sont remontés à neuf. Hors « Fait »,
  // la saisie laissée est écartée le temps du clic (elle rouvrirait « Fait »), puis rendue.
  const ouvrirPanneau = (chemin) => {
    rendreSaisie()
    gardeeRef.current = null
    if (chemin[0] !== 'Fait') {
      gardeeRef.current = lireBrouillon(etape.id)
      effacerBrouillon(etape.id)
    }
    setMontage((n) => n + 1)
    ouvrir(chemin)
  }
  // Un geste presse, dans les panneaux ouverts sous la ligne, les boutons qui existent déjà :
  // mêmes gestionnaires, aucun envoi ajouté. Un bouton absent (verrou « à venir ») s'ignore.
  useEffect(() => {
    if (!suite.length) return undefined
    const minuterie = setTimeout(() => {
      const bouton = [...(dessous.current?.querySelectorAll('button') ?? [])]
        .find((b) => b.textContent.trim().startsWith(suite[0]))
      const dejaChoisi = ['aria-pressed', 'aria-expanded'].some((a) => bouton?.getAttribute(a) === 'true')
      if (bouton && !bouton.disabled && !dejaChoisi) bouton.click()
      // Le dernier bouton pressé : le panneau voulu est ouvert, la saisie écartée est rendue.
      if (suite.length === 1 && gardeeRef.current && !lireBrouillon(etape.id)) {
        ecrireBrouillon(etape.id, gardeeRef.current)
      }
      setSuite((s) => s.slice(1))
    }, 0)
    return () => clearTimeout(minuterie)
  }, [suite, etape.id])

  // N1 — une issue touchée dans le panneau d'appel ouvre son formulaire : il se place ENTIER à l'écran, une fois
  // ouvert puis une fois le script replié (deux passes : le même résultat dans tous les moteurs).
  const placerRef = useRef(false)
  // B1 — toute autre ouverture de la ligne (réponses, Perdu, Ne plus me contacter, Reporter, Confier, note…) suit
  // la même règle : entière à l'écran, entre l'en-tête et la barre d'onglets.
  const issueEnCours = useCallback(() => placerRef.current, [])
  usePlacerFormulaires(racine, issueEnCours)
  useEffect(() => {
    if (!placerRef.current || !ouvert || suite.length) return undefined
    const placer = () => {
      const champs = dessous.current?.querySelectorAll('input, textarea, select')
      // M1 — le libellé du premier champ compte : il ne reste pas sous l'en-tête.
      if (champs?.length) placerALecran(libelleDe(champs[0], dessous.current) ?? champs[0], dessous.current)
    }
    const minuteries = [setTimeout(placer, 0), setTimeout(() => { placerRef.current = false; placer() }, 300)]
    return () => minuteries.forEach(clearTimeout)
  }, [ouvert, suite, montage])

  useEffect(() => {
    if (!focusRef.current || !ouvert || suite.length) return undefined
    const minuterie = setTimeout(() => {
      focusRef.current = false
      const zone = dessous.current
      ;(zone?.querySelector('input, textarea, select') ?? zone)?.focus()
    }, 0)
    return () => clearTimeout(minuterie)
  }, [ouvert, suite, montage])

  // L5S-145 — la ligne faite se replie (hauteur, puis rien) ; sans cette animation, elle part d'un coup.
  useLayoutEffect(() => {
    const li = racine.current
    if (!etape.part || typeof li?.animate !== 'function') return
    li.style.overflow = 'hidden'
    li.animate([{ height: `${li.offsetHeight}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: DUREE_REPLI, easing: 'ease-out', fill: 'forwards' })
  }, [etape.part])

  // Classée ou perdue ici : plus aucun geste, tant que la liste n'a pas relu cette ligne.
  const [sortie, setSortie] = useState(null)
  const sortieFaite = () => { setSortie(etape); setOuvert(false); props.onFicheSortie?.(etape.lead) }
  const actif = !readOnly && sortie !== etape && (!etape.statut || etape.statut === 'a_faire')
  const motifFerme = !actif && suiteTraitee && !etape.annulation?.possible ? etape.annulation?.motif : ''
  const type = typeEtape(etape)
  const offre = actif ? catalogue(etape, type, { ...props, onPasser: disposition?.passer }) : {}
  // Un panneau se ferme de lui-même quand son geste n'en demande plus (message ouvert entre-temps).
  const hors = offre[panneau]?.panneau ? panneau : null
  useEffect(() => {
    if (!focusRef.current || !hors) return
    focusRef.current = false
    racine.current?.querySelector('.cs-ligne__hors :is(input, button, textarea, select):not(:disabled)')?.focus()
  }, [hors])
  const { ligne, menu, remplaces } = gestesDeLigne(etape, (code) => Boolean(offre[code]), type)

  const apresContact = () => {
    if (remplaces.length) setAnnonce(`${remplaces.map((c) => offre[c].libelle).join(', ')} : sous Plus`)
  }
  // Une réponse envoyée de la ligne même : un refus du serveur s'écrit sous elle, rien ne se ferme.
  // Une panne (réseau, délai) se dit par l'état de la ligne (`EchecLigne`), jamais deux fois.
  const direRefus = (champ) => (err) => (estRefusNomme(err) || !onReessayer) && setRefus(
    [nommerErreurs(erreursDuRefus(err), champ)].flatMap((e) => (e ? [...new Set(Object.values(e).flat())] : [])).join(' ')
      || messageRefus(err))
  const envoyer = (reponse, saisie = {}) => {
    setRefus('')
    envoyerDirect(etape, reponse, saisie, { onFait: props.onFait, onOuvrirMessage, afficherRefus: direRefus('Rappeler le') })
  }
  const reporter = (payload) => {
    setRefus('')
    Promise.resolve(props.onReporter(etape.id, payload)).then(() => setHors(null)).catch(direRefus('Reporter au'))
  }
  // Fermé, le panneau rend le clavier au bouton qui l'a ouvert.
  const fermerHors = () => {
    setRefus(''); setHors(null)
    setTimeout(() => racine.current?.querySelector(`[data-code="${hors}"]`)?.focus(), 0)
  }
  // L5S-179 — Échap ferme le panneau ouvert, et rien d'autre ; dans un champ ou sous une fenêtre, il ne lui appartient pas.
  const fermerAuClavier = (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || dansUnChamp(e.target) || dialogueParDessus(racine.current) || (!hors && !ouvert)) return
    e.preventDefault()
    if (hors) { fermerHors(); return }
    setAppel(false); setOuvert(false)
    racine.current?.querySelector('.cs-ligne__phrase')?.focus()
  }
  // Depuis le menu ou « Prochaine action » : le même « Ouvrir la fiche » que le lien de la ligne.
  const corrigerNumero = () => {
    const page = `/crm/leads?lead=${etape.lead}`
    if (disposition?.ouvrirFiche) disposition.ouvrirFiche(etape)
    else if (props.navigate) props.navigate(page)
    else window.location.assign(page)
  }
  const faire = (code, clavier = false) => {
    focusRef.current = clavier
    // Une saisie laissée sur la ligne n'est jamais perdue : « Fait » se rouvre avec elle.
    if (code === 'repondu' && lireBrouillon(etape.id)) ouvrirPanneau(['Fait'])
    else if (!offre[code].panneau && reponseDirecte(etape, offre[code].directe) && !lireBrouillon(etape.id)) envoyer(offre[code].directe)
    else if (code === 'appeler') {
      // « Appeler » ouvre le panneau d'appel AVANT de composer (CAD152).
      apresContact()
      setAppel(Boolean(etape.lead_telephone))
      // Déjà ouverte, la ligne remonte son panneau pour le montrer en appel.
      if (ouvert) setMontage((n) => n + 1)
      ouvrir()
    } else if (code === 'whatsapp') {
      apresContact()
      // Sans numéro, la ligne s'ouvre et dit pourquoi.
      if (etape.lead_whatsapp || etape.lead_telephone) onOuvrirMessage(etape)
      else ouvrir()
    } else if (offre[code].panneau) { setRefus(''); setHors(code) }
    else if (code === 'email') ouvrirPanneau([offre.email.libelle])
    else if (code === 'reporter') {
      // Ligne ouverte : le bouton du panneau est déjà là, il répond sans que la ligne se remonte.
      const bouton = dessous.current?.querySelector('[data-geste="reporter"]:not(:disabled)')
      if (bouton) bouton.click()
      else ouvrirPanneau([offre.reporter.libelle])
    }
    else if (code === 'passer') disposition.passer(etape.id)
    else if (code === 'corriger') corrigerNumero()
    else if (code === 'sauter') ouvrirPanneau([offre.sauter.libelle])
    else ouvrirPanneau(['Fait', ...offre[code].chemin])
  }

  // L5S-178 — au téléphone, « Appeler » est le vrai lien d'appel, et la ligne s'ouvre sur son script (F7). La fiche
  // d'exemple garde son panneau : on ne compose pas pour s'exercer. « Par écrit uniquement » aussi : la ligne
  // ouverte le dit avant tout appel.
  const lienAppel = telephone && !etape.exemple && etape.lead_contact_preference !== 'whatsapp_only' && !etape.lead_pii_masquee && !etape.lead_ne_plus_contacter && busyId !== etape.id
    ? telHref(etape.lead_telephone) : null
  // L5S-157 — les issues du retour d'appel. Une note déjà dictée suit dans le panneau « Fait » (son brouillon).
  const autreIssue = (note) => {
    fermerRetour()
    ecrireBrouillon(etape.id, { ...lireBrouillon(etape.id), parAppel: true, ...(note && { note }) })
    ouvrirPanneau(['Fait'])
  }
  const reponsesAppel = actif && retour && etape.canal === 'appel' && !estTache(type) ? reponsesDeLEtape(type, etape) : []
  const issuesRapides = reponsesAppel.filter((r) => r.outcome === 'non_joint' && !r.junk && !r.confirmation && reponseDirecte(etape, r))

  // L5S-155 — pendant l'appel : composer et noter, à droite en disposition large, sous le script sinon. Une étape à
  // venir et la fiche d'exemple gardent « Saisir l'issue de l'appel » dans leur panneau.
  const avecIssues = actif && etape.canal === 'appel' && !estTache(type) && !etape.exemple && !props.enAvance && !aCorriger
  const numeroAppel = etape.lead_pii_masquee || etape.lead_ne_plus_contacter ? null : telHref(etape.lead_telephone)
  const issuesEtape = avecIssues ? ISSUES.map((id) => reponsesDeLEtape(type, etape).find((r) => r.id === id)).filter(Boolean) : []
  const actionsAppel = !avecIssues ? null : [
    numeroAppel && { code: 'composer', libelle: 'Composer le numéro', suite: numeroLisible(etape.lead_telephone), href: numeroAppel },
    // Une `precision` décrit ce qui s'ouvre ensuite : elle se lit là-bas, pas pendant l'appel.
    ...issuesEtape.map((r) => ({ code: r.id, libelle: r.label, suite: suiteAnnoncee(etape, { ...r, precision: '' }, props.joursOuvres) })),
    { code: 'autre', libelle: 'Autre issue' },
    { code: 'fermer', libelle: 'Fermer sans noter' },
  ].filter(Boolean)
  const agirAppel = (code) => {
    if (code === 'composer') { enregistrerAppel(etape.id); return }
    if (busyId === etape.id) return
    const reponse = issuesEtape.find((r) => r.id === code)
    // L5S-144 — « À rappeler le… » attend sa date, comme depuis la ligne : il ouvre « Fait », rien ne part.
    if (reponse && reponseSansSaisie(etape, reponse) && !lireBrouillon(etape.id)) { envoyer(reponse); return }
    // Le script reste ouvert pendant qu'on note l'issue : aucun doré avant la fin de l'appel.
    if (code === 'fermer') { setAppel(false); setOuvert(false) }
    else { placerRef.current = true; ouvrirPanneau(['Fait', ...(reponse ? cheminVers(reponsesDeLEtape(type, etape), reponse) : [])]) }
  }
  const aDroite = Boolean(disposition?.large)
  const appelEnCours = Boolean(ouvert && enAppel && actionsAppel)
  // L5S-286 (maquette) — ouverte, la ligne garde ses gestes ; son panneau ne répète pas ceux qu'elle montre. Pendant
  // l'appel, les issues les remplacent ; la fiche d'exemple montre tous ses gestes dans son panneau.
  const gestesVisibles = !ouvert || (!appelEnCours && !etape.exemple)
  // Étroite : l'appel monte en haut de l'écran ; numéro, script et issues y tiennent ensemble (`.cs-appel`).
  useEffect(() => {
    if (!appelEnCours || aDroite) return undefined
    // Après la ligne, qui se place elle-même à son ouverture.
    // N1 — jamais pendant qu'une issue ouvre son formulaire : le script, remonté un instant, le chasserait de l'écran.
    const minuterie = setTimeout(() => { if (!placerRef.current) racine.current?.querySelector('.cs-appel')?.scrollIntoView?.({ block: 'start' }) }, 0)
    return () => clearTimeout(minuterie)
  }, [appelEnCours, aDroite])

  // La disposition sait qu'un panneau de la ligne est ouvert (« Noter », « Confier » et « Classer »
  // compris) : elle éteint son doré. Elle demande aussi son appel à la ligne.
  const occupee = ouvert || Boolean(hors && actif)
  useEffect(() => (occupee ? disposition?.ouverte(etape.id) : undefined), [occupee, disposition, etape.id])
  const tientDore = useSyncExternalStore(disposition?.suivreDore ?? sansAbonnement, () => disposition?.tientDore(etape.id) ?? true)
  // L5S-286 — avec son appel, la ligne confie à « Prochaine action » ses gestes d'après le premier (ceux
  // de ses colonnes) : mêmes gestionnaires que les boutons de la ligne, aucun envoi ajouté.
  // L5S-179 — les touches A, I et R passent par la même demande : un panneau s'ouvre, seulement si l'étape offre ce geste.
  useEffect(() => (actif ? disposition?.inscrire(etape.id, (code) => {
    if (code && (busyId === etape.id || !offre[code] || (code === 'appeler' && ligne[0] !== code))) return
    if (code && code !== 'appeler') faire(code, true)
    else if (ouvert) setSuite([offre.appeler.libelle])
    else faire('appeler', Boolean(code))
  }, appelEnCours ? actionsAppel.map((a) => ({ ...a, onClick: () => agirAppel(a.code) })) : ligne.slice(ligne[0] === 'corriger' ? 0 : 1).filter(Boolean).map((code) => ({
    code, libelle: offre[code].libelle, suite: !offre[code].panneau && offre[code].directe && offre[code].suite, onClick: () => faire(code),
  })), appelEnCours) : undefined))

  return (
    <li
      ref={racine} className="cs-ligne" data-testid="relance-etape-row" data-ligne={etape.id}
      data-ouverte={ouvert ? 'oui' : undefined} data-traitee={!actif && suiteTraitee ? 'oui' : undefined}
      onKeyDown={fermerAuClavier}
      onClickCapture={() => disposition?.agir(etape.id)} onFocusCapture={() => disposition?.agir(etape.id)}
    >
      <div className="cs-ligne__rang">
        <span className="cs-ligne__rond" aria-hidden="true"><span className="sg-rond">{initiale(etape.lead_nom, 1) || '?'}</span></span>
        <div className="cs-ligne__texte">
          <div className="cs-ligne__tete">
            {/* L5S-158 — le nom ouvre la fiche à côté. Au téléphone la ligne est une seule cible : « Ouvrir la fiche »
                est dans la ligne ouverte. */}
            {disposition?.ouvrirFiche && !telephone && etape.lead && !etape.exemple
              ? <LienFiche etape={etape} className="cs-ligne__fiche" title="Ouvrir la fiche à côté"><bdi className="cs-ligne__nom">{etape.lead_nom}</bdi></LienFiche>
              : <bdi className="cs-ligne__nom">{etape.lead_nom}</bdi>}
            {etape.exemple && !ouvert && <span className="cs-ligne__exemple">Exemple</span>}
            <Quand etape={etape} />
          </div>
          <button type="button" className="cs-ligne__phrase" aria-expanded={ouvert} onClick={() => { rendreSaisie(); setSuite([]); setAppel(false); setOuvert((v) => !v) }}>
            <span className="cs-ligne__coupe">{etape.libelle}</span>
          </button>
          {aCorriger && actif && <SigneEtat etat="regler">Numéro à corriger</SigneEtat>}
        </div>
        {actif && (
          <div className="cs-ligne__gestes">
            {gestesVisibles && ligne.map((code, i) => {
              if (!code) return <span key={i} />
              if (code === 'corriger') {
                return <LienFiche key={code} etape={etape} data-code={code} className="cs-geste cs-geste--un">{offre[code].libelle}</LienFiche>
              }
              const Icone = ICONES[code]
              const lien = code === 'appeler' ? lienAppel : null
              const Geste = lien ? 'a' : 'button'
              return (
                <Geste
                  {...(lien ? { href: lien } : { type: 'button', disabled: busyId === etape.id })} key={code} data-code={code}
                  className={`cs-geste${i ? '' : ' cs-geste--un'}${i || code !== 'whatsapp' ? '' : ' cs-geste--wa'}`}
                  data-aide={porteAncres ? ANCRES[code] : undefined}
                  title={offre[code].directe && !offre[code].panneau ? offre[code].suite || undefined : undefined}
                  aria-label={offre[code].nom && offre[code].nom !== offre[code].libelle ? offre[code].nom : undefined}
                  // F7 — le lien compose ; la ligne ne s'ouvre qu'après, pour que le lien touché reste en place.
                  onClick={(e) => { if (!lien) { faire(code, e.detail === 0); return } enregistrerAppel(etape.id); setTimeout(() => faire(code), 0) }}
                >
                  {Icone && <Icone className="size-4" aria-hidden="true" />}
                  {/* L5S-176 — au téléphone, « Il a répondu » s'écrit « Répondu » ; le nom lu reste entier. */}
                  {offre[code].libelle.startsWith('Il a ')
                    ? <span><span className="cs-geste__long">Il a</span>{' '}<span className="cs-geste__mot">{offre[code].libelle.slice(5)}</span></span>
                    : <span>{offre[code].libelle}</span>}
                </Geste>
              )
            })}
            <MenuPlus
              nom={etape.lead_nom}
              entrees={menu.map((code) => (code ? { code, libelle: offre[code].menu ?? offre[code].libelle, onClick: (e) => faire(code, e.detail === 0) } : null))}
            >
              {/* « Arrêter le suivi » n'est jamais l'action suivante : il ne porte pas le doré. */}
              <SansDore.Provider value>{pied}</SansDore.Provider>
            </MenuPlus>
          </div>
        )}
        {/* L5S-280 — étape traitée : « Annuler » tient dans la ligne, aucune rangée vide dessous. */}
        {!actif && suiteTraitee}
      </div>
      {/* F1 — pourquoi « Annuler » n'est pas offert : une phrase entière, SOUS le rang, comme « Fait aujourd'hui ». */}
      {motifFerme && <p className="cs-ligne__motif">{motifFerme}</p>}
      {/* L5S-142 — la suite se lit AVANT le clic. Étroite (46-suivi.css) : une seule fois dans la file pliée, sous la
          première ligne qui l'offre (`data-dit-suite`), et sous une ligne ouverte. Jamais liée à la marque : toucher
          une autre ligne ferait glisser la file sous le doigt (L5S-212). Large : « Prochaine action » la montre. */}
      {gestesVisibles && ligne.filter((code) => offre[code]?.directe && !offre[code].panneau && offre[code].suite).map((code) => (
        <p key={code} className="cs-ligne__effet" aria-hidden="true">{offre[code].libelle} : {offre[code].suite}</p>
      ))}
      {annonce && <p role="status" className="cs-ligne__annonce">{annonce}</p>}
      {echec && actif && (
        <EchecLigne echec={echec} nom={etape.lead_nom} onReessayer={() => onReessayer(etape.id).then((fait) => { if (fait) setHors(null) })} />
      )}
      {refus && actif && !hors && <p role="alert" className="cs-ligne__refus" data-testid="refus-ligne">{refus}</p>}
      {hors && actif && (
        <ChoixSobres.Provider value><SansDore.Provider value={ouvert || !tientDore || carteDoree}>
          {hors === 'reporter' ? (
            <ReporterLigne
              etape={etape} libelle={offre[hors].libelle} joursOuvres={props.joursOuvres} occupe={busyId === etape.id}
              refus={refus} onReporter={reporter} onFerme={fermerHors}
            />
          ) : hors === 'repondu' ? (
            <PanneauReponse
              etape={etape} libelle={offre[hors].libelle} reponses={offre[hors].reponses} joursOuvres={props.joursOuvres}
              ouvertureInconnue={['whatsapp', 'email'].includes(etape.canal) && !heureTraite(etape.message_ouvert_le)}
              occupe={busyId === etape.id} refus={refus} onEnvoyer={envoyer} onFerme={fermerHors}
              onPerdu={offre.perdu && (() => setHors('perdu'))}
              onAutre={(reponse) => { fermerHors(); ouvrirPanneau(['Fait', ...cheminVers(offre.repondu.reponses, reponse)]) }}
            />
          ) : hors === 'sansreponse' ? (
            <PanneauPasOuvert
              etape={etape} libelle={offre[hors].nom} geste={libellesGestes(etape).sans_reponse} occupe={busyId === etape.id} refus={refus}
              onEnvoyer={() => envoyer(offre[hors].directe)} onFerme={fermerHors}
            />
          ) : (
            <PanneauFiche
              key={hors} mode={hors} etape={etape} libelle={offre[hors].libelle}
              onFerme={() => setHors(null)} onFicheChangee={() => { if (SORTIES.includes(hors)) sortieFaite(); props.onLeadEcrit?.() }}
            />
          )}
        </SansDore.Provider></ChoixSobres.Provider>
      )}
      {actif && retour && (
        <RetourAppel
          etape={etape} joursOuvres={props.joursOuvres} rapides={issuesRapides} onAutre={autreIssue} occupe={busyId === etape.id} onFerme={fermerRetour}
          onEnvoyer={(reponse, note) => { fermerRetour(); envoyer(reponse, { note }) }}
        />
      )}
      {/* L5S-189 — le numéro reste lisible, sans lien d'appel. */}
      <LigneDepliee etape={etape} ouvert={ouvert} sansAppel={aCorriger} />
      {ouvert && (
        <ul
          className="cs-ligne__dessous" data-dessous ref={dessous} tabIndex={-1}
          onClick={(e) => placerPasSurWhatsApp(e.target.closest('button'), e.currentTarget)}
        >
          <RelanceEtapeRow
            key={montage}
            {...props} busyId={busyId} porteAncres={porteAncres}
            // L5S-151 — un seul « Reporter » par ligne : ouverte ou non, le même panneau.
            onReporterLigne={offre.reporter?.panneau ? () => faire('reporter') : null}
            panneauAppelInitial={appel}
            onPanneauAppel={setEnAppel}
            issuesAppel={actionsAppel ? (!aDroite && <GrilleIssues actions={actionsAppel} onAction={agirAppel} />) : undefined}
            dansLigne sansDore={!tientDore} gestesSurLigne={gestesVisibles ? ligne : undefined}
          />
        </ul>
      )}
    </li>
  )
}
