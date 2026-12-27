import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import installationsApi from '../../../api/installationsApi'
import documentsApi from '../../../api/documentsApi'
import recordsApi from '../../../api/recordsApi'
import { formatDate, formatNumber, toNumber } from '../../../lib/format'
import { downloadBlob } from '../../../utils/downloadBlob'
import ApercuWhatsAppDialog from '../../../components/ApercuWhatsAppDialog'
import SignatureActeDialog from '../../../pages/installations/contrats/SignatureActeDialog'
import { champsMontantReserve, TEXTE_MONTANT_RESERVE } from '../../../lib/champsIgnores'
import { estRefusFranchissable } from '../../../lib/passeOutre'
import Confirmation from '../../../pages/installations/contrats/Confirmation'
import { actionPrincipale, detailErreur, direReponsePerdue, libelleStatut, raisonAncienClient } from '../../../pages/installations/contrats/outils'
import LiensProcesVerbal from './LiensProcesVerbal'
import AccesClient from './AccesClient'
import GestesReserve from './GestesReserve'
import IdentifiantsManquants from './IdentifiantsManquants'
import PrevenirClient, { PrevenirDossier } from './PrevenirClient'
import ListePieces from './ListePieces'
import PiecesAFournir from './PiecesAFournir'
import ModifierReserve from './ModifierReserve'
import lireReception from './lireReception'
import pointsRecette, { bilanConstats, bilanRecette, constatNettoye, constatsClient } from './pointsRecette'
import { Coche, Svg } from './pictos'
import Verifications from './Verifications'
import useBrouillonsReserve from './useBrouillonsReserve'
import useReservesGardees from './useReservesGardees'
import useReserveVisible from './useReserveVisible'
import { STATUS_LABELS, canonicalRank, canonicalStatus, peutAjouterReserve, peutLeverReserve } from '../statuses'
import usePeutLireVentes from '../usePeutLireVentes'
import { ecritureOuverte } from '../ecritures'
import useEstDirecteurSansStore from '../../calepinage/useEstDirecteurSansStore'
import { useFieldOutbox } from '../offline/useFieldOutbox'
import { filerReserve } from '../offline/fieldOutbox'
import InterventionLecteurSon from '../InterventionLecteurSon'

/* ACHT1380 — « Réception avec le client » (tablette, maquette Reception) : les
   gestes EXISTANTS de la réception rangés sur un écran. Chaque geste appelle la
   route d'aujourd'hui : recette (lecture), réserves (ajouter / lever), pack de
   remise (lire / générer), acte « Réception des travaux » du dossier
   contractuel (émettre / signer, mêmes dialogues que l'onglet Contrats). Aucun
   montant calculé : le reste à régler est celui servi par `argent`, rien sinon.
   Le détail complet reste dans la fiche (onglets Jalons, Documents, Contrats). */

// Le résultat de la recette dit les ESSAIS ; les réserves ont leur propre
// temps, lu de la seule liste des réserves (jamais deux sources).
// Ce que « Générer le pack de remise » vient de faire, avec ce qui manque encore.
// `n` = les pièces obligatoires absentes de la liste affichée (null : aucune liste, donc aucun compte).
const bilanDuPack = (n) => `Pack de remise généré${n === null ? '' : n
  ? ` : ${n} pièce${n > 1 ? 's' : ''} obligatoire${n > 1 ? 's' : ''} manque${n > 1 ? 'nt' : ''} encore, marquée${n > 1 ? 's' : ''} dans la liste ci-dessus`
  : ' : aucune pièce obligatoire ne manque'}. Il s'ouvre dans la fiche du chantier, onglet Documents, bouton « Dossier de remise », une fois le chantier installé et sa checklist presque complète.`
const RESULTAT = { en_cours: 'Essais en cours', conforme: 'Essais conformes', reserves: 'Essais conformes', non_conforme: 'Essais non conformes' }
const ETAT_ACTE = { brouillon: 'À faire avec le client', emis: 'À faire avec le client', signe: 'Signée', annule: 'Annulée' }
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`
const jourFr = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' }) : null)
const dateFr = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : null)

const PictoPhoto = () => <Svg taille={18}><path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v10.5H4z" /><circle cx="12" cy="13.2" r="3.3" /></Svg>

// ACHT1405 écart 6 — durée d'une garantie servie en mois, en mots (« 3 ans », « 18 mois »).
const A_RENSEIGNER = 'à renseigner'
const duree = (mois) => {
  const n = toNumber(mois)
  if (n === null || n <= 0) return A_RENSEIGNER
  return n % 12 === 0 ? `${n / 12} an${n > 12 ? 's' : ''}` : `${n} mois`
}
/* Les pièces SERVIES du pack rangées comme la maquette. La pièce « garanties »
   se lit en trois lignes (panneaux, onduleur, pose) hors chantier agricole
   (pompage : ni panneaux-onduleur au sens du client). Durée des panneaux et de
   l'onduleur : `garanties` de la route de la réception (la même que sur le procès-verbal) ; sans elle, « à
   renseigner » et l'endroit où la saisir ; durée de pose : celle
   du chantier (`garantie_installation_mois`). La pièce « monitoring » devient
   « Identifiants de l'application ». Le reste va sous « Autres pièces ». */
// Rejeu G7 — une pièce que le serveur dit « Non concerné » (dossier 82-21 hors champ) n'est ni
// remise ni manquante : elle se lit, sans coche, et sort du compte.
// source-choix: installations.Reserve.origine
const ORIGINES_RESERVE = [
  { value: 'recette', label: 'Recette' },
]
// RC8-5 — ni numéro de loi ni sigle de chantier en titre devant le client (mêmes mots que `remise_client.LIBELLES`).
const MOTS_DU_CLIENT = {
  as_built: "Schéma de l'installation",
  commissioning: "Certificat des essais de l'installation",
  dossier_8221: "Dossier administratif de l'installation",
  pv_mise_sous_tension: 'Compte rendu de mise en marche',
  note_structure: 'Vérification de la solidité du support',
}
const garantieMateriel = (cle, libelle, p, garanties) => {
  const servie = garanties?.[cle] || null
  return { cle: `garantie-${cle}`, libelle, compte: p.obligatoire !== false, coche: !!p.present,
    // Où saisir la durée se dit à sa place, à droite : dessous, « cochée le … » se lit en entier.
    droite: servie ?? (!garanties || garanties.sans_vente ? A_RENSEIGNER : 'à saisir dans Stock'),
    sous: !servie && garanties?.sans_vente ? 'aucun devis lié' : null }
}
const horsCompte = (p) => p.reference === 'Non concerné'
// Une pièce hors du compte le dit SUR sa ligne : l'en-tête ne porte qu'un compte, celui des pièces attendues.
const FACULTATIF = 'facultatif'
const petitMot = (...mots) => mots.filter(Boolean).join(' · ') || null
function rangerPieces(pieces, inst, garanties) {
  const principales = []
  const autres = []
  let identifiants = null
  let detail = null
  for (const p of pieces) {
    if (p.type === 'garanties' && inst.type_installation !== 'agricole') {
      detail = p.detail || null
      principales.push(
        garantieMateriel('panneaux', 'Garantie des panneaux', p, garanties),
        garantieMateriel('onduleur', "Garantie de l'onduleur", p, garanties),
        { cle: 'garantie-pose', libelle: 'Garantie de pose', compte: p.obligatoire !== false, coche: duree(inst.garantie_installation_mois) !== A_RENSEIGNER, droite: duree(inst.garantie_installation_mois) },
      )
    } else if (p.type === 'monitoring') {
      identifiants = p
      if (p.present) principales.push({ cle: p.type, libelle: "Identifiants de l'application", coche: true, sous: p.obligatoire === false ? FACULTATIF : null, droite: p.reference || null })
    } else if (horsCompte(p)) {
      autres.push({ cle: p.type, libelle: MOTS_DU_CLIENT[p.type] ?? p.libelle, coche: false, sans: true, droite: 'non concerné' })
    } else {
      // RC8-5 — devant le client, le nom d'une norme n'est pas un titre : les mots du client d'abord, la norme en petit.
      const norme = /\b(IEC|NF|EN)\s?[\d-]+\b/.exec(p.libelle || '')?.[0] ?? null
      const petit = p.type === 'commissioning' && norme ? `norme ${norme}` : p.type === 'dossier_8221' ? 'loi 82-21' : null
      const libelle = MOTS_DU_CLIENT[p.type] ?? p.libelle
      const ligne = { compte: p.obligatoire !== false, cle: p.type, libelle, coche: !!p.present,
        droite: p.present ? (p.reference || null) : (p.obligatoire ? 'manque' : FACULTATIF),
        sous: (p.present ? null : (p.detail || null)) || petitMot(petit, p.present && p.obligatoire === false ? FACULTATIF : null) }
      if (p.type === 'as_built' || p.type === 'garanties') principales.push(ligne)
      else autres.push(ligne)
    }
  }
  // Ordre de la maquette : les garanties, puis le schéma, puis les identifiants.
  const rang = (l) => (l.cle.startsWith('garantie') ? 0 : l.cle === 'monitoring' ? 2 : 1)
  principales.sort((a, b) => rang(a) - rang(b))
  return { principales, autres, identifiants, detail }
}
/* D-CHL5-45 — les numéros de série relevés font partie de ce que l'on remet (aucune notice) : une ligne comptée. Une
   réception signée sans elle ne devient pas incomplète. Sans produit à numéro de série : aucune ligne. */
const lignesDeRemise = ({ numeros_serie: series, remis }, signee) => {
  if (!series) return []
  const compte = !signee || !!remis?.numeros_serie
  return [{ cle: 'numeros_serie', libelle: 'Numéros de série', compte, sous: compte ? null : FACULTATIF,
    coche: series.releves >= series.attendus, droite: `${series.releves} sur ${series.attendus} relevés` }]
}
// Ordre de la maquette : les garanties, le schéma, les numéros de série, les identifiants.
const rangLigne = (l) => (l.cle.startsWith('garantie') ? 0 : ['as_built', 'numeros_serie', 'monitoring'].indexOf(l.cle) + 1)
// Rejeu direct — la réception se fait une fois la pose terminée (« Installé »).
const RANG_INSTALLE = canonicalRank('installe')
const RANG_RECEPTIONNE = canonicalRank('receptionne')
// Rejeu 2 N2 — une page sans chantier (absent, hors portée) garde toujours une sortie :
// la liste des chantiers, ou l'écran d'où l'on vient.
function SansChantier({ children, onReessayer }) {
  const navigate = useNavigate()
  return (
    <main className="chantiers-v2 ch-reception">
      <div className="ch-reception__sans">
        <p role="alert">{children}</p>
        <p className="ch-reception__sortie">
          {onReessayer ? <button type="button" onClick={onReessayer}>Réessayer</button> : null}
          <Link to="/chantiers">Retour aux chantiers</Link>
          <button type="button" onClick={() => navigate(-1)}>Revenir en arrière</button>
        </p>
      </div>
    </main>
  )
}

/* AU4-17 — Échap et la flèche ramènent à l'écran d'où l'on vient (`state.retour`, un écran du
   module Chantiers), à défaut à la fiche. Échap ne quitte ni un dialogue ni un champ en saisie. */
function useRetour(id) {
  const { state } = useLocation()
  const navigate = useNavigate()
  const vers = typeof state?.retour === 'string' && /^\/chantiers(\/|\?|$)/.test(state.retour) ? state.retour : `/chantiers?id=${id}`
  useEffect(() => {
    const touche = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (document.querySelector('[role="dialog"], [role="alertdialog"]') || e.target.closest?.('input, textarea, select')) return
      navigate(vers)
    }
    document.addEventListener('keydown', touche)
    return () => document.removeEventListener('keydown', touche)
  }, [navigate, vers])
  return { vers, libelle: vers === '/chantiers/aujourdhui' ? 'Retour à Aujourd’hui' : vers === `/chantiers?id=${id}` ? 'Retour à la fiche du chantier' : 'Retour aux chantiers' }
}

export default function ReceptionChantier() {
  const [params] = useSearchParams()
  const id = Number(params.get('id')) || null
  const retour = useRetour(id)
  const [d, setD] = useState(null)
  const [texte, setTexte] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState({})
  // « Annuler » au dialogue commun du passe-outre : un CHOIX du Directeur, pas un refus à
  // afficher (même règle que l'onglet Contrats). L'erreur revient encore marquée franchissable.
  const noterRefus = (zone, err) => { if (!estRefusFranchissable(err)) setRefus((e) => ({ ...e, [zone]: err })) }
  const [aEmettre, setAEmettre] = useState(false)
  const [versRemise, setVersRemise] = useState(false)
  const [avertis, setAvertis] = useState([])
  const [avantSigner, setAvantSigner] = useState(false)
  const [echec, setEchec] = useState(null)
  // RC6-8, RC6-10 — l'amorce de la maquette en entier, sauf au téléphone où elle serait coupée.
  const [etroit] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 480px)')?.matches)
  // RC5-1 — « Lever », « Retirer » et « Modifier » répondent tout de suite : l'état voulu s'affiche avant la
  // réponse du serveur, avec sa phrase ; s'il refuse, son refus se lit et la liste est RELUE (la réserve a pu être levée
  // ailleurs entre-temps). Un texte que le serveur a gardé (`champs_ignores`) se dit : il n'est pas « modifié ».
  const [optimiste, setOptimiste] = useState({})
  const [faite, setFaite] = useState(null)
  const [levee, setLevee] = useState(null) // la réserve qu'on vient de lever : son message au client
  const gesteReserve = async (r, etat, phrase, appel) => {
    const oublier = () => setOptimiste((o) => Object.fromEntries(Object.entries(o).filter(([cle]) => cle !== String(r.id))))
    setOptimiste((o) => ({ ...o, [r.id]: etat }))
    setFaite(phrase); setLevee(etat === 'levee' ? r.id : null)
    const dire = (rendu) => { if (champsMontantReserve(rendu?.data).length) setFaite(TEXTE_MONTANT_RESERVE) }
    await geste('reserves', () => appel().then(dire), (err) => { oublier(); setFaite(null); if (err?.response) charger() })
    oublier()
  }
  const [echeance, setEcheance] = useState('')
  const [responsable, setResponsable] = useState('')
  const [coches, setCoches] = useState({}) // cases « Remis au client » : l'état voulu, avant la réponse
  const [aCocher, setACocher] = useState(false) // chantier déjà signé : noter quand même les pièces une à une
  const [aSigner, setASigner] = useState(false)
  const [suite, setSuite] = useState(null)
  const [notee, setNotee] = useState(null)
  const [aLever, setALever] = useState(null)
  const [voirLevees, setVoirLevees] = useState(false)
  // ACHT1528 — retrait d'une réserve saisie par erreur : la réserve visée, son motif, le refus du motif vide.
  const [aRetirer, setARetirer] = useState(null)
  const [aModifier, setAModifier] = useState(null) // RC7-3
  const saisies = useBrouillonsReserve()
  const [motif, setMotif] = useState('')
  const [motifRefuse, setMotifRefuse] = useState(false)
  // ACHT1509 — photo d'une réserve : la réserve visée par le sélecteur de fichier
  // (`null` = la réserve en cours de saisie), et la photo choisie avant « Ajouter ».
  const champPhoto = useRef(null)
  const ciblePhoto = useRef(null)
  const [photoNouvelle, setPhotoNouvelle] = useState(null)
  const [packDit, setPackDit] = useState(false)
  const [asBuiltDit, setAsBuiltDit] = useState(null)
  const [accesDit, setAccesDit] = useState(null) // la phrase du serveur après « Créer maintenant »
  const [wa, setWa] = useState(null) // message WhatsApp prêt à partir
  const peutLireVentes = usePeutLireVentes()
  const estDirecteur = useEstDirecteurSansStore()
  // Saisies de CETTE tablette encore en file (réseau absent) : compteur unique du terminal.
  const file = useFieldOutbox()
  const aEnvoyer = (file?.pending ?? 0) + (file?.pendingPhotos ?? 0)

  // Relecture sans réponse (réseau, délai, panne) : l'écran garde ce qu'il montrait ; il ne dit pas le chantier « introuvable ».
  const charger = useCallback(() => lireReception(id, peutLireVentes).then((etat) => {
    setD((avant) => (etat.sansReponse && avant?.inst ? avant : etat))
    return etat
  }), [id, peutLireVentes])

  useEffect(() => { if (id) charger() }, [id, charger])
  const gardees = useReservesGardees(id, charger)
  const { liste: listeReserves, attendre: attendreReserve } = useReserveVisible()

  // RC10-3 — `puis` : ce qui part APRÈS le geste, une fois qu'il est enregistré et relu (la photo d'une réserve). Son échec
  // est le sien : « Réessayer » ne rejoue que lui. `quoi` : ce que l'en-tête dit non enregistré.
  const geste = async (zone, appel, siEchec, { puis, quoi } = {}) => {
    setOccupe(true)
    setRefus((e) => ({ ...e, [zone]: null }))
    let suivant = null
    try { const rendu = await appel(); suivant = puis?.(rendu); setEchec(null); await charger() } catch (err) {
      siEchec?.(err)
      noterRefus(zone, err)
      // RC4-4 — sans réponse du serveur (réseau coupé), le geste n'est PAS enregistré : l'en-tête le dit et offre « Réessayer ».
      if (!err?.response) setEchec({ quoi, rejouer: () => geste(zone, appel, siEchec, { puis, quoi }) })
    } finally { setOccupe(false) }
    if (suivant) await suivant()
  }
  const [messages, setMessages] = useState({})
  useEffect(() => {
    let vivant = true
    Promise.all(Object.entries(refus).map(async ([z, e]) => [z, e ? await detailErreur(e) : null]))
      .then((l) => { if (vivant) setMessages(Object.fromEntries(l)) })
    return () => { vivant = false }
  }, [refus])
  const refusDe = (zone, suite) => (messages[zone] ? <><p className="ch-reception__refus" role="alert">{messages[zone]}</p>{suite ? <p className="ch-reception__note">{suite}</p> : null}</> : null)

  if (!id) return <SansChantier>Aucun chantier indiqué : ouvrez la réception depuis l'onglet Jalons du chantier.</SansChantier>
  if (!d) return <main className="chantiers-v2 ch-reception"><p role="status">Chargement de la réception…</p></main>
  if (d.sansReponse) return <SansChantier onReessayer={() => { setD(null); charger() }}>Le serveur n'a pas répondu : la réception n'a pas pu être ouverte. Attendez un instant, puis réessayez.</SansChantier>
  if (!d.inst) return <SansChantier>Ce chantier est introuvable ou vous n'y avez pas accès.</SansChantier>

  const { inst, pack, dossier, argent } = d
  const annule = !!(inst.annule || dossier?.chantier?.annule)
  const reception = d.reception ?? {}
  // En-tête (ACHT1507) : la date de pose et l'équipe SERVIES par la route de la réception. Quand
  // elle répond sans l'une d'elles, l'en-tête le DIT (« à renseigner ») au lieu de l'omettre ;
  // quand elle ne répond pas (lecture refusée), rien n'est affirmé.
  const receptionLue = d.reception != null
  // Gardé (E16) : le résumé du matériel servi est repris tel quel (« 1 onduleur » compris) et la date dit « pose le » :
  // c'est la date de POSE, plus précise que la maquette ; la date de réception n'est pas servie.
  const sousLigne = [inst.entete?.resume_materiel,
    jourFr(reception.date_pose) ? `pose le ${jourFr(reception.date_pose)}` : (receptionLue ? `pose : ${A_RENSEIGNER}` : 'pose et équipe : non disponibles'),
    reception.equipe_nom || (receptionLue ? `équipe : ${A_RENSEIGNER}` : null)].filter(Boolean).join(' · ')
  /* UNE liste : celle de la route de la réception quand elle répond (réserves du chantier ET
     de ses interventions, un seul modèle donc des identifiants uniques, avec photo, note
     dictée et retrait) ; sinon celle des réserves du chantier. « Lever » et « Retirer »
     du chantier acceptent les deux. */
  const servies = Array.isArray(reception.reserves) ? reception.reserves : d.reserves
  const toutes = servies.map((r) => (optimiste[r.id] === 'levee' ? { ...r, statut: 'resolue' }
    : optimiste[r.id] === 'retiree' ? { ...r, retrait: r.retrait ?? {} } : { ...r, ...optimiste[r.id] }))
  // ACHT1528 — une réserve RETIRÉE (saisie par erreur) est rangée à part : elle ne compte plus.
  const retirees = toutes.filter((r) => r.retrait)
  const reserves = toutes.filter((r) => !r.retrait)
  // Le serveur dit si CE compte peut retirer maintenant (bureau avant signature, Directeur après, jamais le Technicien).
  const peutRetirer = reception.peut_retirer_reserve === true
  // P410-04 — « Lever » absent quand le serveur dit qu'il le refusera à ce compte.
  const peutLever = peutLeverReserve(reception)
  /* Ce que CE compte peut faire de cette réserve. RC7-3 — modifier : mêmes droits que la création (`peut_remplir` servi).
     Levée ou retirée : au Directeur seul, par le dialogue « Passer outre » que le refus du serveur ouvre (E7). Procès-verbal signé : de même. */
  const gestesDe = (r) => ({
    lever: !r.retrait && r.statut === 'ouverte' && peutLever ? () => setALever(r) : null,
    retirer: !r.retrait && peutRetirer ? () => { setMotif(''); setMotifRefuse(false); setARetirer(r) } : null,
    modifier: ((!r.retrait && r.statut === 'ouverte' && !annule && !(reception.pv_signe ?? signee)) || estDirecteur) && inst.peut_remplir === true ? () => setAModifier(r) : null,
  })
  // P411-02 — ni champ ni « Ajouter » quand le serveur dit qu'il refusera l'ajout à ce compte.
  const peutAjouter = peutAjouterReserve(reception)
  const reservesInconnues = d.reservesRefusees === true
  // Qui remplit les cases du chantier joint une photo (`peut_remplir` et `ecritures.joindre` servis par la fiche).
  const peutPhoto = inst.peut_remplir === true && ecritureOuverte(inst, 'joindre') && !annule
  const packAGenerer = Boolean(pack) && !pack.persiste && ecritureOuverte(inst, 'pack_remise')
  const joindrePhoto = (reserveId, fichier) => {
    let piece = null // déjà envoyée : « Réessayer » ne fait que la rattacher
    return geste('reserves', async () => {
      piece ??= (await recordsApi.uploadAttachment('installations.installation', id, fichier)).data
      await installationsApi.joindrePhotoReserveChantier(id, reserveId, piece.id)
    }, null, { quoi: 'La photo' })
  }
  const choisirPhoto = (reserve) => { ciblePhoto.current = reserve; champPhoto.current?.click() }
  const photoChoisie = (e) => {
    const fichier = e.target.files?.[0] ?? null
    e.target.value = ''
    if (!fichier) return
    const reserve = ciblePhoto.current
    if (reserve) joindrePhoto(reserve.id, fichier)
    else setPhotoNouvelle(fichier)
  }
  // Signature servie (ACHT1508) : le tracé du procès-verbal signé, `null` sur papier.
  const signature = reception.signature ?? null
  const { fiche, points } = pointsRecette(d.recette, { agricole: inst.type_installation === 'agricole' })
  const resultat = fiche ? (RESULTAT[fiche.resultat] ?? 'Fiche de recette ouverte') : null
  const bilan = bilanRecette(points, fiche)
  // Le premier temps suit les constats affichés : un constat à renseigner n'est jamais couvert par « Fait ». Les essais
  // conformes suffisent en revanche à passer au temps suivant.
  const constats = points.length && inst.type_installation !== 'agricole' ? bilanConstats([...constatsClient(fiche, inst.entete?.resume_materiel), constatNettoye(reception)], reception.pv_signe) : null
  const verifie = bilan.fait && (constats?.complet ?? true)
  const compteVerifie = constats && [constats.court, bilan.fait && constats.aRenseigner ? `${constats.aRenseigner} à renseigner` : null].filter(Boolean).join(' · ')
  const dateEssai = dateFr(fiche?.date_essai ?? fiche?.date_recette)
  const ouvertes = reserves.filter((r) => r.statut === 'ouverte')
  const aLeverEnTout = ouvertes.length + gardees.length
  const notees = reserves.length + gardees.length
  // Sans réseau : la réserve est gardée sur la tablette (avec sa photo) au lieu d'un échec.
  const garderReserve = async (corps) => {
    setNotee(null); setFaite(null); setOccupe(true)
    try {
      await filerReserve({ chantier: id, corps, connues: servies.map((r) => r.id) }, photoNouvelle)
      setTexte(''); setEcheance(''); setResponsable(''); setPhotoNouvelle(null)
    } catch (err) { setFaite(err.message) } finally { setOccupe(false) }
  }
  const levees = reserves.filter((r) => r.statut !== 'ouverte')
  const bloquanteOuverte = ouvertes.some((r) => r.bloquante)
  const pieces = Array.isArray(pack?.pieces) ? pack.pieces : []
  const remis = rangerPieces(pieces, inst, reception.garanties)
  // Rejeu (2) — UNE liste, comme la maquette : toutes les pièces servies se lisent sans tiroir, et
  // le compte suit les LIGNES visibles (« 4 sur 6 » = quatre cases cochées sous les yeux). L'accès
  // à l'application qui manque compte pour une ligne.
  const remise = reception.remise ?? null
  // PV déjà signé et aucune case jamais cochée (chantier reçu avant les cases) : le serveur le dit, l'écran garde
  // l'ancien compte — les pièces au dossier — jamais « 0 sur N ». Un geste ouvre les cases.
  const auDossier = remise?.compte_presentes === true && !aCocher
  const avecCases = !!remise && !auDossier
  const lignes = [...remis.principales, ...(remise ? lignesDeRemise(remise, reception.pv_signe) : [])].sort((a, b) => rangLigne(a) - rangLigne(b)).concat(remis.autres).map((l) => {
    const note = coches[l.cle] ?? !!remise?.remis?.[l.cle]
    return { ...l, cochable: avecCases && !l.sans && (l.coche || note), remis: note, geste: note ? remise?.remis?.[l.cle] : null }
  })
  const estRemise = (l) => (avecCases ? l.remis : l.coche)
  const cocherPiece = remise?.peut_cocher === true && !occupe ? (l, valeur) => {
    const oublier = () => setCoches((c) => Object.fromEntries(Object.entries(c).filter(([cle]) => cle !== l.cle)))
    setCoches((c) => ({ ...c, [l.cle]: valeur }))
    geste('pack', () => installationsApi.noterRemiseClient(id, l.cle, valeur), oublier).then(oublier)
  } : null
  // Rejeu G7 — UNE lecture : le compte est celui des PIÈCES servies par le pack (les garanties
  // sont une pièce, lue en trois lignes), moins celles que le serveur dit « Non concerné ».
  // Tour 3 (Y3) — seules les pièces OBLIGATOIRES comptent (une facultative absente n'est pas un
  // manque) ; une facultative le dit sur sa ligne : UN seul compte à l'écran.
  // Tour 4 (RC4-6) — le compte se lit sur les LIGNES obligatoires visibles (les garanties font trois lignes).
  const comptees = lignes.filter((l) => l.compte)
  const totalLignes = comptees.length
  const remises = comptees.filter(estRemise).length
  const acte = dossier?.actes?.find((a) => a.type === 'pv_reception' && !a.ecarte) ?? null
  const sansMontant = !!acte?.sans_montant // profil terrain : le serveur lui sert l'acte sans montant
  const action = acte && !annule ? actionPrincipale(acte) : null
  const reste = toNumber(argent?.reste_ttc)
  // UN geste : « Faire signer » ouvre la signature si l'acte est émis ; sinon il
  // demande d'abord l'émission (même confirmation que l'onglet Contrats), puis
  // ouvre la signature sur l'acte RELU. Jamais « Régénérer » : un acte signé est figé.
  const faireSigner = () => {
    setSuite(null)
    if (action === 'signer') { if (rappels.length) setAvantSigner(true); else setASigner(true) }
    else if (action === 'emettre') setAEmettre(true)
  }
  // Réponse perdue sur un geste d'acte : même phrase que l'onglet Contrats, après relecture — l'acte est peut-être émis.
  const relireApresPerte = () => documentsApi.dossierContrats(id, { suppressErrorToast: true }).then(charger).then((etat) => !etat.sansReponse, () => false)
  const emettrePuisSigner = async () => {
    setAEmettre(false)
    setOccupe(true)
    setRefus((e) => ({ ...e, acte: null }))
    try {
      // Le serveur peut émettre ET prévenir (`avertissements_geste` : PDF non rangé…) :
      // la phrase s'affiche et RESTE, elle n'est jamais jetée ni remplacée par un succès.
      const emis = await documentsApi.emettreActe(acte.id)
      setAvertis(Array.isArray(emis?.data?.avertissements_geste) ? emis.data.avertissements_geste.filter((x) => typeof x === 'string' && x.trim()) : [])
      const frais = (await charger())?.dossier?.actes?.find((a) => a.type === 'pv_reception' && !a.ecarte)
      if (frais && actionPrincipale(frais) === 'signer') setASigner(true)
      else setSuite("L'acte est émis, mais le serveur ne l'ouvre pas encore à la signature : voyez l'onglet Contrats du chantier.")
    } catch (err) {
      noterRefus('acte', err?.response ? err : { response: { data: { detail: await direReponsePerdue(relireApresPerte) } } })
    } finally { setOccupe(false) }
  }
  // D-CHL5-18 — l'aperçu et l'envoi suivent ce que le serveur sert (`lisible`,
  // `peut_envoyer`) ; sans le droit des prix, le PDF et le lien sont sans montant.
  const lisible = !!acte && acte.lisible !== false
  const apercuActe = async () => {
    setOccupe(true)
    setRefus((e) => ({ ...e, acte: null }))
    try { downloadBlob((await documentsApi.pdfActe(acte.id)).data, `${acte.reference}.pdf`) } catch (err) { noterRefus('acte', err) } finally { setOccupe(false) }
  }
  const envoyer = async () => {
    setOccupe(true)
    setRefus((e) => ({ ...e, acte: null }))
    try {
      const { data } = await documentsApi.whatsappActe(acte.id, 'fr')
      setWa({ reference: acte.reference, message: data?.message ?? '', url: data?.url ?? '', wa_url: data?.wa_url ?? '', signable: !!data?.signable,
        // D-ACTR-12 (ACTR47) — le serveur dit si le client a demandé à ne plus être contacté.
        client_oppose: data?.client_oppose === true,
        // ACTR46 — numéro destinataire et durée du lien : ceux que le SERVEUR sert, sinon tus.
        phone: data?.phone ?? '', duree_jours: data?.duree_jours })
    } catch (err) { noterRefus('acte', err) } finally { setOccupe(false) }
  }
  // fin-ecrans T2-1 — une fois signée, la réception le DIT (date, signataire
  // servis par l'acte) à la place de la zone et du bouton doré.
  const signee = !annule && acte?.statut === 'signe'
  // Rejeu direct — avant « Installé », la réception n'est pas encore possible :
  // dit en clair, sans bouton doré actif. Statut inconnu : rien n'est supposé.
  const rang = canonicalRank(inst.statut)
  const tropTot = !annule && !signee && rang !== -1 && rang < RANG_INSTALLE
  // Rejeu G3 (tour 2) — chantier déjà à « Réceptionné » (ou au-delà) SANS procès-verbal signé :
  // l'écran le dit, et dit ce que fera le bouton.
  const receptionneSansPv = !annule && !signee && rang !== -1 && rang >= RANG_RECEPTIONNE
  const libelleEtape = STATUS_LABELS[inst.statut] ?? STATUS_LABELS[canonicalStatus(inst.statut)] ?? inst.statut
  const gesteOuvert = (action === 'emettre' || action === 'signer') && !occupe
  // ACHT1428 (Reda 23/12/2026) — avant « Installé », le SERVEUR refuse d'émettre le
  // PV de réception (`regles_etape.refus_emission_pv_reception`, contrat
  // `chantier_changer_statut.json` § pv_reception_avant_installe). Pour l'équipe le
  // bouton reste éteint et la phrase dit l'étape qui manque ; pour le Directeur il
  // reste ACTIF (comportement figé n° 37) : la requête part, le refus marqué
  // `passe_outre` ouvre le dialogue commun (`lib/passeOutre.js`), rien n'est écrit ici.
  const peutSigner = gesteOuvert && (!tropTot || estDirecteur)
  const signeeLe = signee && acte.signe_le ? formatDate(acte.signe_le, { long: true }) : null
  // RC10-2 — réceptionné sans PV : le bandeau au-dessus dit déjà ce que fait le bouton, une seule fois.
  // « Le client est prévenu », « le client reçoit son dossier » (maquette) : dits quand le message existe pour CE client
  // (D-CHL5-43, D-CHL5-44 : préparé par le serveur, parti d'un toucher du bureau) ; client opposé ou sans numéro : tus.
  const clientPrevenu = !!reception.messages_client && !reception.messages_client.motif
  // Le solde à facturer : la prochaine facture servie, quand elle couvre tout ce qui reste.
  const soldeAFacturer = reste !== null && argent?.prochaine_echeance?.a_facturer === true && toNumber(argent.prochaine_echeance.montant_ttc) === reste
  const suiteDite = clientPrevenu && (action === 'emettre' || action === 'signer') && !(tropTot && !estDirecteur) && !receptionneSansPv
  const montantReste = reste === null ? null : <strong>{formatNumber(reste, { decimals: Number.isInteger(reste) ? 0 : 2 })} DH</strong>
  const explication = (tropTot && !estDirecteur) || receptionneSansPv ? null : suiteDite
    ? `Après la signature : le client reçoit son dossier par WhatsApp, ses garanties démarrent${soldeAFacturer ? ',' : '.'}` : action === 'emettre'
    ? 'Deux temps : le procès-verbal de réception est préparé, puis le client le signe ici.'
    : action === 'signer' ? 'Après la signature : le procès-verbal signé est conservé dans le dossier du chantier.' : null
  const entete = inst.entete ?? { client: inst.client_nom || null, ville: inst.site_ville || null }
  // ACHT1405 écart 7 — chaque temps tient sur UNE ligne (maquette : « Fait · 6 sur 6 »,
  // « En cours · 1 notée », « 6 sur 7 · 1 manque », « À faire avec le client ») : mots courts.
  const manquantes = totalLignes - remises
  const absentes = comptees.filter((l) => !l.coche).length
  // Rejeu G5 — ce que le dialogue de signature annonce avant de continuer (rien d'inventé :
  // les comptes de cet écran ; des réserves non lues sont dites non disponibles).
  const rappels = [
    !bilan.compte ? "Aucun essai n'est saisi pour ce chantier." : null,
    reservesInconnues ? 'Les réserves ne sont pas disponibles pour votre compte.' : null,
    aLeverEnTout ? `${pluriel(aLeverEnTout, 'réserve')} ouverte${aLeverEnTout > 1 ? 's' : ''} : ${aLeverEnTout > 1 ? 'elles restent' : 'elle reste'} à lever après la signature.` : null,
    pieces.length && absentes ? `${absentes} pièce${absentes > 1 ? 's' : ''} obligatoire${absentes > 1 ? 's' : ''} du dossier ${absentes > 1 ? 'manquent' : 'manque'} encore.` : null,
  ].filter(Boolean)
  const etapes = [
    ['verifier', 'Vérifier ensemble', compteVerifie ?? bilan.compte ?? resultat ?? 'aucun essai', verifie],
    ['reserves', 'Réserves', reservesInconnues ? 'non disponibles' : aLeverEnTout ? pluriel(aLeverEnTout, aLeverEnTout === notees ? 'notée' : 'ouverte') : (reserves.length ? 'toutes levées' : 'aucune notée'), !reservesInconnues && aLeverEnTout === 0 && reserves.length > 0],
    ['documents', 'Documents remis', pieces.length ? `${remises} sur ${totalLignes}${absentes ? ` · ${absentes} manque${absentes > 1 ? 'nt' : ''}` : ''}` : 'pack à préparer', pieces.length > 0 && manquantes === 0],
    ['signature', 'Signature', annule ? 'Chantier annulé' : receptionneSansPv ? 'Réceptionné sans PV' : (ETAT_ACTE[acte?.statut] ?? 'Acte à préparer'), acte?.statut === 'signe'],
  ]
  // Part faite des documents : la barre du temps 3 se remplit d'autant (maquette : or sur 86 %).
  const partDocuments = pieces.length && manquantes ? Math.round((remises / totalLignes) * 100) : null
  // Le temps EN COURS : le premier qui n'est pas fait. Lui seul porte l'anneau.
  // « Aucune autre réserve » fait passer à la suite : le temps en cours devient les documents ou la signature.
  const courant = etapes.find(([cle, , , fait]) => !fait && !(cle === 'verifier' && bilan.fait) && !(cle === 'reserves' && reservesInconnues) && !(versRemise && (cle === 'verifier' || cle === 'reserves')))?.[0] ?? null
  const marque = (cle) => (courant === cle ? 'oui' : 'non')
  const versDocuments = () => {
    const cible = document.getElementById('reception-documents')
    cible?.scrollIntoView?.({ block: 'start' })
    cible?.focus()
    setVersRemise(true)
  }

  // Absent quand le serveur dit qu'il refusera ce geste à ce compte ; la liste des pièces reste lisible.
  const creerAcces = () => geste('acces', () => installationsApi.creerAccesClient(id).then((r) => setAccesDit(r?.data?.detail)))
  const genererPack = packAGenerer ? (
    <button type="button" className="ch-reception__lien" disabled={occupe}
      onClick={() => { setPackDit(false); geste('pack', () => installationsApi.genererPackRemise(id), null, { puis: () => () => setPackDit(true) }) }}>Générer le pack de remise</button>
  ) : null
  const liensPv = lisible && !annule ? <LiensProcesVerbal acte={acte} occupe={occupe} onVoir={apercuActe} onEnvoyer={envoyer} /> : null
  const identifiantsManquants = remis.identifiants && !remis.identifiants.present ? <IdentifiantsManquants sansMontant={sansMontant} acces={reception.acces_client} occupe={occupe} onCreer={annule || accesDit ? null : creerAcces} /> : null

  return (
    <main className="chantiers-v2 ch-reception">
      <h1 className="ch-reception__cache">Réception avec le client</h1>
      {/* ACHT1405 écart 4 — l'en-tête de la maquette : « Réception — client, ville »
          (un seul tiret), sous-ligne panneaux · kWc (jamais la référence interne,
          T1-7) ; à droite « Tout est enregistré sur la tablette » et, s'il reste
          des saisies en file sur cette tablette, « N à envoyer » (même compteur
          que Sur le toit). Date de pose et équipe : celles de la route de la réception. */}
      <header className="ch-bandeau ch-reception__entete">
        <Link to={retour.vers} className="ch-bandeau__retour" aria-label={retour.libelle}>
          <Svg taille={22}><path d="M15 18l-6-6 6-6" /></Svg>
        </Link>
        <span className="ch-bandeau__filet" aria-hidden="true" />
        <div className="ch-bandeau__titres">
          <span className="ch-bandeau__titre">{`Réception — ${[entete.client || inst.reference || 'chantier', entete.ville].filter(Boolean).join(', ')}`}</span>
          {sousLigne ? <span className="ch-bandeau__sous">{sousLigne}</span> : null}
        </div>
        <span className="ch-bandeau__espace" />
        {annule ? <span className="ch-bandeau__pastille">Annulé</span> : (
          <>
            {echec ? (
              <span className="ch-reception__enregistre" data-etat="echec" role="alert">
                {`${echec.quoi ?? 'Le dernier geste'} n'est pas ${echec.quoi ? 'enregistrée' : 'enregistré'}`}
                <button type="button" className="ch-reception__lien" disabled={occupe} onClick={() => echec.rejouer()}>Réessayer</button>
              </span>
            ) : file.online === false && aEnvoyer === 0 ? (
              <span className="ch-reception__enregistre" data-etat="hors-ligne" role="status">Hors ligne : rien ne part pour l'instant</span>
            ) : reservesInconnues ? null : (
              <span className="ch-reception__enregistre"><Svg taille={18} trait={2.4}><path d="M20 6L9 17l-5-5" /></Svg>Tout est enregistré<span className="ch-reception__sur-tablette"> sur la tablette</span></span>
            )}
            {aEnvoyer > 0 ? (
              <span className="ch-reception__a-envoyer">
                <Svg><path d="M7 18a4 4 0 010-8 5.5 5.5 0 0110.6 1.6A3.3 3.3 0 0117.5 18z" /><path d="M12 16v-5M9.8 13.2L12 11l2.2 2.2" /></Svg>
                {`${aEnvoyer} à envoyer`}
              </span>
            ) : null}
          </>
        )}
      </header>
      <div className="ch-reception__gauche">
        <nav className="ch-reception__etapes" aria-label="Étapes de la réception">
          <ol>
            {etapes.map(([cle, titre, etat, fait], i) => (
              <li key={cle} data-etape={cle} data-fait={fait ? 'oui' : 'non'} data-courant={marque(cle)} aria-current={courant === cle ? 'step' : undefined}>
                <a href={`#reception-${cle}`}>
                  <span className="ch-reception__barre" aria-hidden="true"
                    style={cle === 'documents' && partDocuments !== null ? { '--reception-part': `${partDocuments}%` } : undefined} />
                  <span><strong>{`${i + 1} ${titre}`}</strong>
                    <small>{fait ? `Fait · ${etat}` : (courant === cle && cle !== 'signature' && cle !== 'documents' ? `En cours · ${etat}` : etat)}</small></span></a>
              </li>
            ))}
          </ol>
        </nav>
        {/* ACHT1405 écart 1 — les deux cartes de gauche sont des éléments de la
            colonne (plus d'enveloppe) : la colonne ne défile plus, seules la grille
            des essais et la liste des réserves défilent si elles débordent. */}
        <Verifications id={id} courant={marque('verifier')} lecture={{ fiche, points }} bilan={bilan} resultat={resultat}
          dateEssai={dateEssai} reception={d.reception} agricole={inst.type_installation === 'agricole'} materiel={inst.entete?.resume_materiel} />
        <section id="reception-reserves" className="ch-carte ch-reception__reserves" data-courant={marque('reserves')} aria-label="Réserves">
          {reservesInconnues ? (
            /* Rejeu G2 — réserves refusées par le serveur (profil ou portée) : ni liste, ni compte,
               ni « aucune ». L'écran dit seulement qu'il ne les a pas. */
            <>
              <div className="ch-reception__tete"><h2 className="ch-reception__titre">Réserves</h2></div>
              <p className="ch-reception__note" role="status">Les réserves de ce chantier ne sont pas disponibles pour votre compte : rien n'est affirmé ici. Demandez-les au bureau.</p>
            </>
          ) : (
            <>
          {/* ACHT1405 écart 5 — la forme de la maquette : titre, pastille « en cours »,
              compte des réserves notées, la phrase, puis une carte par réserve. Les
              réserves levées restent lisibles derrière « N levées » (rien n'est retiré). */}
          <div className="ch-reception__tete">
            <h2 className="ch-reception__titre">Réserves</h2>
            {courant === 'reserves' ? <span className="ch-reception__pastille">en cours</span> : null}
            <span className="ch-reception__espace" />
            <span className="ch-reception__compte-reserves">{notees ? `${pluriel(notees, 'réserve')} notée${notees > 1 ? 's' : ''}` : 'Aucune réserve notée'}</span>
            {levees.length || retirees.length ? (
              <button type="button" className="ch-reception__levees" aria-expanded={voirLevees} onClick={() => setVoirLevees((v) => !v)}>
                {[levees.length ? `${levees.length} levée${levees.length > 1 ? 's' : ''}` : null,
                  retirees.length ? `${retirees.length} retirée${retirees.length > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ')}
              </button>
            ) : null}
          </div>
          {/* Avec une réserve bloquante ouverte, la phrase n'est pas dite (elle serait fausse pour elle). FID6-5 — la
              réserve qu'on vient de noter se dit ICI, au-dessus de la liste : dessous, la phrase la repoussait hors de vue. */}
          {notee ? <p className="ch-reception__phrase ch-reception__notee" role="status">{`Réserve notée : « ${notee} ». Elle s'affiche dans la liste ci-dessous.`}</p>
            : bloquanteOuverte ? null : <p className="ch-reception__phrase">{`Une réserve n'empêche pas de signer.${clientPrevenu ? ' Le client est prévenu quand elle est levée.' : ''}`}</p>}
          <ul className="ch-reception__liste" ref={listeReserves}>
            {[...ouvertes, ...(voirLevees ? [...levees, ...retirees] : [])].map((r) => (
              <li key={r.id} className="ch-reception__reserve" data-statut={r.retrait ? 'retiree' : r.statut} data-cle={!r.retrait && r.statut === 'ouverte' ? r.id : undefined}>
                {r.photo?.url
                  ? <img className="ch-reception__photo" src={r.photo.url} alt={`Photo de la réserve : ${r.description}`} loading="lazy" />
                  : (peutPhoto && !r.retrait ? (
                    <button type="button" className="ch-reception__photo ch-reception__photo--vide" disabled={occupe}
                      aria-label={`Ajouter une photo à la réserve : ${r.description}`} onClick={() => choisirPhoto(r)}>
                      <PictoPhoto /><span>Ajouter une photo</span>
                    </button>
                  ) : null)}
                <span><strong>{r.description}</strong>
                  {/* ACHT1509 — la note dictée se CONSULTE : son texte quand il existe, et l'écoute (`memo.url`) — sauf son réservé au bureau (`audio_reserve`), dit tel quel. */}
                  {r.memo?.transcription ? <small className="ch-reception__memo">{`« ${r.memo.transcription} »`}</small> : null}
                  {r.memo?.url
                    ? <InterventionLecteurSon className="ch-reception__ecoute" classeRepli="ch-reception__memo" src={r.memo.url} aria-label={`Écouter la note dictée de la réserve : ${r.description}`} />
                    : r.memo?.audio_reserve ? <small className="ch-reception__memo">Enregistrement réservé au bureau</small>
                    : (r.memo && !r.memo.transcription ? <small className="ch-reception__memo">Note dictée, sans texte ni enregistrement à écouter</small> : null)}
                  {r.responsable ? <small>Responsable : <b>{r.responsable}</b></small> : null}
                  <small className="ch-reception__statut">
                    {r.retrait
                      ? [`Retirée${r.retrait.le ? ` le ${dateFr(r.retrait.le)}` : ''}`, r.retrait.par ? `par ${r.retrait.par}` : null, r.retrait.motif ? `· motif : ${r.retrait.motif}` : null].filter(Boolean).join(' ')
                      : r.statut === 'ouverte'
                        ? <><Svg><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Svg>{`Ouverte${r.bloquante ? ' · bloquante' : ''}${r.date_echeance ? ` · à lever avant le ${dateFr(r.date_echeance)}` : ''}`}</>
                        : <><Coche />{`Levée${r.levee_le ? ` le ${dateFr(r.levee_le)}` : ''}`}</>}
                  </small>
                  {!r.retrait && r.statut !== 'ouverte' ? <PrevenirClient messages={reception.messages_client} reserve={r.id} /> : null}</span>
                <GestesReserve reserve={r} gestes={gestesDe(r)} occupe={occupe} />
              </li>
            ))}
            {gardees.map((g) => (
              <li key={g.cle} className="ch-reception__reserve" data-statut="ouverte" data-cle={g.cle}>
                <span><strong>{g.description}</strong>
                  {g.responsable ? <small>Responsable : <b>{g.responsable}</b></small> : null}
                  <small className="ch-reception__statut">
                    <Svg><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Svg>
                    {g.refus ? `Refusée par le serveur : ${g.refus}`
                      : ['À envoyer', g.photo ? 'avec sa photo' : null, g.date_echeance ? `· à lever avant le ${dateFr(g.date_echeance)}` : null].filter(Boolean).join(' ')}
                  </small></span>
              </li>
            ))}
          </ul>
          {faite ? <p className="ch-reception__note ch-reception__notee ch-reception__annonce" role="status" data-geste-fait="">{faite}</p> : null}
          {faite && levee ? <PrevenirClient messages={reception.messages_client} reserve={levee} /> : null}
          {/* « Photo » (maquette) : la photo choisie part avec la réserve qu'on ajoute (envoi
              de la pièce, puis rattachement, ACHT1509). « Dicter » (maquette) reste omis : un champ du
              terrain n'a que le micro NTMOB30 (garde EZ15), qui enregistre un mémo d'INTERVENTION sans
              écrire dans un champ, et le contrat n'en joint pas à une réserve posée sur le chantier. */}
          <input ref={champPhoto} type="file" accept="image/*" capture="environment" hidden
            aria-label="Photo de la réserve" onChange={photoChoisie} />
          {peutAjouter ? (
          <form className="ch-reception__ajout" noValidate onSubmit={(e) => {
            e.preventDefault()
            const description = texte.trim()
            if (description) attendreReserve()
            const corps = { description, origine: ORIGINES_RESERVE[0].value, bloquante: false, date_echeance: echeance || null, responsable: responsable.trim() }
            if (description && (file.online === false || navigator.onLine === false)) garderReserve(corps)
            else if (description) {
              setNotee(null); setFaite(null)
              geste('reserves', async () => {
                const creee = (await installationsApi.ajouterReserveChantier(id, corps))?.data
                setTexte(''); setEcheance(''); setResponsable(''); setPhotoNouvelle(null)
                setNotee(description)
                return creee
              }, null, { puis: (creee) => (photoNouvelle && creee?.id ? () => joindrePhoto(creee.id, photoNouvelle) : null) })
            }
          }}>
            <label className="ch-reception__champ">
              <Svg taille={18} trait={2.2}><path d="M12 5v14M5 12h14" /></Svg>
              <input id="reception-reserve" aria-label="Ajouter une réserve" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={etroit ? 'Ajouter une réserve' : 'Ajouter une réserve : ce qui reste à faire'} />
            </label>
            {/* RC4-3 — dès qu'une réserve est tapée : qui la lève et avant quand (facultatifs, acceptés par le serveur à l'ajout). */}
            {texte.trim() ? (
              <div className="ch-reception__precisions">
                <label>Responsable<input value={responsable} maxLength={120} onChange={(e) => setResponsable(e.target.value)} placeholder="Qui la lève" /></label>
                <label>À lever avant le<input type="date" value={echeance} onChange={(e) => setEcheance(e.target.value)} /></label>
              </div>
            ) : null}
            {peutPhoto ? (
              <button type="button" className="ch-reception__bouton ch-reception__bouton--picto" disabled={occupe}
                aria-pressed={!!photoNouvelle} onClick={() => choisirPhoto(null)}>
                <PictoPhoto /><span>{photoNouvelle ? 'Photo prête' : 'Photo'}</span>
              </button>
            ) : null}
            <button type="submit" className="ch-reception__bouton" disabled={occupe || !texte.trim()}>Ajouter</button>
          </form>
          ) : null}
          {refusDe('reserves', saisies.phrase)}
          <div className="ch-reception__pied">
            <span role="status">{versRemise ? 'Aucune autre réserve : la suite, ce sont les documents remis, puis la signature.' : <>Rien d&apos;autre à noter ? Passez aux documents remis<span className="ch-reception__a-droite">, à droite</span>.</>}</span>
            <button type="button" className="ch-reception__bouton" onClick={versDocuments}>Aucune autre réserve</button>
          </div>
                    </>
          )}
        </section>
      </div>
      <aside className="ch-reception__droite" aria-label="Remise et signature" data-courant={courant === 'documents' || courant === 'signature' ? 'oui' : 'non'}>
        {/* ACHT1405 écart 6 — « Remis au client aujourd'hui » à la forme de la maquette :
            les garanties avec leur durée, le schéma, puis la carte « Identifiants de
            l'application ». Tout vient des pièces SERVIES du pack (présentes ou non) ;
            les coches « remis » sont celles du journal du chantier (lot 4). Les pièces que
            la maquette ne montre pas suivent dans la MÊME liste (plus de tiroir : il
            poussait le bouton doré hors de la fenêtre), puis « Générer le pack de remise ». */}
        <section id="reception-documents" className="ch-reception__docs" aria-labelledby="reception-documents-titre" tabIndex={-1}>
          <div className="ch-reception__tete">
            <h2 id="reception-documents-titre" className="ch-reception__titre">Remis au client aujourd'hui</h2>
            {pieces.length ? <span className="ch-reception__compte" data-complet={manquantes === 0 ? 'oui' : 'non'}>{`${remises} sur ${totalLignes}`}</span> : null}
          </div>
          {pieces.length ? (
            <>
              {/* Rejeu E11/G6 — seule CETTE zone défile, atteignable au clavier ; dessous, toujours visibles : ce qui
                  reste plus bas et « Générer le pack de remise ». */}
              <ListePieces lignes={lignes} cocher={cocherPiece} detail={remis.detail} action={genererPack} />
              {auDossier && remise.peut_cocher === true ? <p className="ch-reception__note ch-reception__liens"><button type="button" className="ch-reception__lien" onClick={() => setACocher(true)}>Noter les pièces remises une à une</button></p> : null}
              {/* Tour 3 (Y5) — la carte des identifiants sort du défilement : toujours visible. */}
              {identifiantsManquants}
              <PiecesAFournir pieces={pieces} droits={reception.pieces_a_fournir} chantier={id} occupe={occupe} dit={asBuiltDit} refus={refusDe('as_built')}
                onDeposer={(type, fichier) => { setAsBuiltDit(null); geste('as_built', () => installationsApi.deposerAsBuilt(id, type, fichier).then((r) => setAsBuiltDit(r?.data?.detail)), null, { quoi: 'La pièce déposée' }) }} />
            </>
          ) : <p className="ch-reception__note">Le pack de remise n'est pas encore préparé : aucune pièce à lister.</p>}
          {!pieces.length && genererPack ? <p className="ch-reception__note ch-reception__liens">{genererPack}</p> : null}
          {packDit ? <p className="ch-reception__note" role="status">{bilanDuPack(pieces.length ? absentes : null)}</p> : null}
          {refusDe('pack')}
          {annule ? null : <AccesClient acces={reception.acces_client} occupe={occupe} refus={refusDe('acces')} dit={accesDit} onCreer={creerAcces}
            surLaCarte={pieces.length > 0 && !!identifiantsManquants && reception.acces_client?.etat === 'absent'} />}
        </section>
        <hr className="ch-reception__separateur" />
        <section id="reception-signature" className="ch-reception__signature" aria-labelledby="reception-signature-titre">
          <h2 id="reception-signature-titre" className="ch-reception__cache">Signature de la réception</h2>
          {refusDe('acte')}
          {avertis.length ? <ul className="ch-reception__refus ch-reception__avertis" role="alert">{avertis.map((x) => <li key={x}>{x}</li>)}</ul> : null}
          {annule ? <p className="ch-reception__refus" role="status">Ce chantier est annulé : la réception ne peut plus être signée.</p> : null}
          {receptionneSansPv ? (
            <p className="ch-reception__refus" role="status" data-receptionne-sans-pv="">
              {`Chantier marqué réceptionné sans procès-verbal signé (étape « ${libelleEtape} »). ${action === 'emettre'
                ? 'Le bouton prépare le procès-verbal de réception, puis le client le signe ici.'
                : action === 'signer' ? 'Le bouton ouvre la signature du procès-verbal déjà préparé.'
                  : "Le procès-verbal ne peut pas être signé depuis cet écran pour l'instant."}`}
            </p>
          ) : null}
          {tropTot ? (
            <p id="reception-trop-tot" className={estDirecteur ? 'ch-reception__note' : 'ch-reception__refus'} role="status">
              {estDirecteur
                ? `Chantier à l'étape « ${libelleEtape} », pose non terminée (« ${STATUS_LABELS.installe} ») : il vous sera demandé de confirmer.`
                : `La réception n'est pas encore possible : le chantier est à l'étape « ${libelleEtape} ». Elle se fait avec le client une fois la pose terminée (étape « ${STATUS_LABELS.installe} »).`}
            </p>
          ) : null}
          {!annule && !acte ? <p className="ch-reception__note" role="status">{d.erreurDossier ?? "L'acte de réception n'est pas encore préparé : ouvrez l'onglet Contrats du chantier."}</p> : null}
          {acte && !annule && !action && !signee ? <p className="ch-reception__note" role="status">{acte.statut === 'brouillon' ? "Le procès-verbal n'est pas encore prêt à signer : le bureau le prépare." : raisonAncienClient(acte) || `${acte.titre} · ${libelleStatut(acte)}`}</p> : null}
          {signee ? (
            <div className="ch-reception__signee" role="status">
              <span className="ch-reception__puce" aria-hidden="true">✓</span>
              <span><strong>Réception signée</strong>
                {signature?.image
                  ? <img className="ch-reception__trace" src={signature.image} alt={signature.signataire_nom || acte.signataire_nom ? `Signature de ${signature.signataire_nom || acte.signataire_nom}` : 'Signature du client'} />
                  : (signature?.mode === 'papier' ? <span className="ch-reception__signee-qui">Signée sur papier</span> : null)}
                {signeeLe || acte.signataire_nom
                  ? <span className="ch-reception__signee-qui">{['Signée', signeeLe ? `le ${signeeLe}` : null, acte.signataire_nom ? `par ${acte.signataire_nom}` : null].filter(Boolean).join(' ')}</span>
                  : null}
                <small>{raisonAncienClient(acte) || 'Le procès-verbal signé est conservé dans le dossier du chantier.'}</small>
                {liensPv}<PrevenirDossier messages={reception.messages_client} /></span>
            </div>
          ) : (
            <>
              <div className="ch-reception__cadre" data-liens={liensPv ? 'oui' : 'non'}>
              <button type="button" className="ch-reception__zone" disabled={!peutSigner} aria-describedby={tropTot ? 'reception-trop-tot' : undefined} onClick={faireSigner}>
                <strong>{inst.client_site?.nom || dossier?.client || 'Le client'}</strong><small>le client</small><span><Svg taille={18}><path d="M4 20c3-1 4-4 6-4s1 3 3 3 3-3 5-3M14.5 4.5l3 3L9 16H6v-3z" /></Svg>Signer ici</span>
              </button>
              {liensPv}
              </div>
              <button type="button" className="ch-reception__or" disabled={!peutSigner} aria-describedby={tropTot ? 'reception-trop-tot' : undefined} onClick={faireSigner}>
                <Svg taille={20} trait={2.2}><path d="M14.5 4.5l3 3L9 16H6v-3z" /><path d="M4 20h16" /></Svg>Faire signer la réception</button>
            </>
          )}
          {/* ACHT1405 écart 2 — UN paragraphe sous le bouton doré, comme la maquette :
              ce qui se passe à la signature, puis le reste à régler SERVI (rien sinon). */}
          {explication || reste !== null ? (
            <p className="ch-reception__note ch-reception__apres">
              {explication}{explication && reste !== null ? ' ' : null}
              {reste !== null ? (
                suiteDite && soldeAFacturer
                  ? <span data-solde="">le solde de {montantReste} est à facturer.</span>
                  : <span data-solde="">Reste à régler sur la vente : {montantReste}
                    {argent?.prochaine_echeance?.a_facturer === true && argent.prochaine_echeance.libelle ? ` · à facturer : ${argent.prochaine_echeance.libelle}` : ''}.</span>
              ) : null}
            </p>
          ) : null}
          {suite ? <p className="ch-reception__note" role="status">{suite}</p> : null}
          {/* ACHT1405 (T1-10) — plus de « Tout le détail du chantier » : le retour du bandeau mène à la fiche. */}
        </section>
      </aside>
      {/* fin-ecrans T2-2 — lue devant le client : une phrase simple, le même
          appel (émettre puis signer) ; deux fenêtres, donc « 1 sur 2 ». */}
      <Confirmation open={aEmettre} titre="Faire signer la réception · 1 sur 2"
        description="Nous préparons le procès-verbal de réception ; juste après, le client le signe sur cet écran."
        enfants={rappels.length || acte?.avertissements?.length > 0 ? <ul>{[...rappels, ...(acte?.avertissements ?? [])].map((a) => <li key={a}>{a}</li>)}</ul> : null}
        libelleConfirmer="Continuer" destructif={false} onRester={() => setAEmettre(false)}
        onConfirmer={emettrePuisSigner} />
      {/* Rejeu G5 — PV déjà émis : la signature s'ouvre après le même rappel (réserves ouvertes,
          pièces manquantes, essais non saisis). Sans rien à rappeler, elle s'ouvre directement. */}
      <Confirmation open={avantSigner} titre="Avant de faire signer"
        description="À dire au client avant qu'il signe la réception :"
        enfants={<ul>{rappels.map((a) => <li key={a}>{a}</li>)}</ul>}
        libelleConfirmer="Continuer" destructif={false} onRester={() => setAvantSigner(false)}
        onConfirmer={() => { setAvantSigner(false); setASigner(true) }} />
      {/* fin-ecrans T2-4 — lever une réserve se confirme (ou s'annule) ; le
          message d'ajout ne reste pas sous une réserve levée. */}
      <Confirmation open={!!aLever} titre="Lever cette réserve ?"
        description={aLever ? `« ${aLever.description} » passera à « Levée » : faites-le une fois le point réglé avec le client.` : ''}
        libelleConfirmer="Lever la réserve" destructif={false} onRester={() => setALever(null)}
        onConfirmer={() => {
          const r = aLever
          setALever(null)
          setNotee(null)
          if (r) gesteReserve(r, 'levee', 'Réserve levée.', () => installationsApi.leverReserveChantier(id, r.id))
        }} />
      {/* ACHT1528 — retirer une réserve saisie par erreur : UNE confirmation, un motif court
          (obligatoire, 200 signes). L'écran n'efface rien : il appelle la route, qui marque le retrait. */}
      <Confirmation open={!!aRetirer} titre="Retirer cette réserve ?"
        description={aRetirer ? `« ${aRetirer.description} » a été saisie par erreur ? Elle ne comptera plus, mais reste lisible dans l'historique : rien n'est effacé.` : ''}
        enfants={(
          <label className="ch-reception__motif">Motif du retrait
            <input value={motif} maxLength={200} aria-invalid={motifRefuse} placeholder="Par exemple : saisie en double"
              onChange={(e) => { setMotif(e.target.value); setMotifRefuse(false) }} />
            {motifRefuse ? <span role="alert">Écrivez un motif court dans ce champ avant de retirer la réserve.</span> : null}
          </label>
        )}
        libelleConfirmer="Retirer la réserve" onRester={() => setARetirer(null)}
        onConfirmer={(e) => {
          const r = aRetirer
          const raison = motif.trim()
          if (!raison) { e?.preventDefault?.(); setMotifRefuse(true); return }
          setARetirer(null)
          setNotee(null)
          if (r) gesteReserve(r, 'retiree', 'Réserve retirée.', () => installationsApi.retirerReserveChantier(id, r.id, raison))
        }} />
      {aModifier ? (
        <ModifierReserve key={aModifier.id} reserve={aModifier} brouillon={saisies.brouillons[aModifier.id]} gestes={gestesDe(aModifier)} onFermer={(abandon) => { setAModifier(null); if (abandon) saisies.oublier(aModifier.id) }}
          onEnregistrer={(corps) => {
            setNotee(null)
            gesteReserve(aModifier, corps, 'Réserve modifiée.', () => saisies.envoyer(aModifier, corps, () => installationsApi.modifierReserveChantier(id, aModifier.id, corps)))
          }} />
      ) : null}
      <ApercuWhatsAppDialog apercu={wa} titre={<>{wa?.signable ? 'Faire signer' : 'Envoyer'} par WhatsApp — {wa?.reference}</>}
        description={wa && (
          <>
            {`Rien n’est encore envoyé : vérifiez le texte, puis ouvrez WhatsApp.${wa.phone ? ` À : ${wa.phone}.` : ''} Le lien ouvre le procès-verbal sans compte${Number.isFinite(wa.duree_jours) ? `, pendant ${wa.duree_jours} jour${wa.duree_jours > 1 ? 's' : ''}` : ''}.`}
            {/* D-ACTR-12 (ACTR47) — averti, jamais bloqué : l'envoi reste un geste de l'agent, jamais automatique. */}
            {wa.client_oppose ? <span role="alert" className="contrats-acte__erreur mt-2 block">Ce client a demandé à ne plus être contacté : n’envoyez que ce document contractuel.</span> : null}
          </>
        )}
        onFermer={() => setWa(null)}
        onOuvrir={() => { if (wa?.wa_url) window.open(wa.wa_url, '_blank', 'noopener'); setWa(null) }} />
      {aSigner && acte && (
        <SignatureActeDialog open acte={acte} onPerte={relireApresPerte} onOpenChange={(o) => { if (!o) setASigner(false) }}
          onSigned={() => { setASigner(false); charger() }} />
      )}
    </main>
  )
}
