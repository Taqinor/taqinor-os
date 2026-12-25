import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import installationsApi from '../../../api/installationsApi'
import documentsApi from '../../../api/documentsApi'
import recordsApi from '../../../api/recordsApi'
import { formatDate, formatNumber, toNumber } from '../../../lib/format'
import { downloadBlob } from '../../../utils/downloadBlob'
import ApercuWhatsAppDialog from '../../../components/ApercuWhatsAppDialog'
import SignatureActeDialog from '../../../pages/installations/contrats/SignatureActeDialog'
import { estRefusFranchissable } from '../../../lib/passeOutre'
import Confirmation from '../../../pages/installations/contrats/Confirmation'
import { actionPrincipale, detailErreur, libelleAction, libelleStatut } from '../../../pages/installations/contrats/outils'
import ModifierReserve from './ModifierReserve'
import pointsRecette from './pointsRecette'
import { STATUS_LABELS, canonicalRank, canonicalStatus, peutAjouterReserve, peutLeverReserve } from '../statuses'
import usePeutLireVentes from '../usePeutLireVentes'
import { ecritureOuverte } from '../ecritures'
import useEstDirecteurSansStore from '../../calepinage/useEstDirecteurSansStore'
import { useFieldOutbox } from '../offline/useFieldOutbox'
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
const RESULTAT = { en_cours: 'Essais en cours', conforme: 'Essais conformes', reserves: 'Essais conformes', non_conforme: 'Essais non conformes' }
const ETAT_ACTE = { brouillon: 'À faire avec le client', emis: 'À faire avec le client', signe: 'Signée', annule: 'Annulée' }
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`
const jourFr = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' }) : null)
const dateFr = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : null)
const lire = (r) => (r.status === 'fulfilled' ? r.value?.data ?? null : null)

const PUCE = { oui: '✓', non: '✕', vide: '…', info: 'i' }
// Pictos de la maquette (traits, couleur du texte courant).
const Svg = ({ children, taille = 16, trait = 2 }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={trait}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>
)
const Coche = () => <Svg trait={2.6}><path d="M20 6L9 17l-5-5" /></Svg>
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
   l'onduleur : non servie par le pack → « à renseigner » ; durée de pose : celle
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
const horsCompte = (p) => p.reference === 'Non concerné'
function rangerPieces(pieces, inst) {
  const principales = []
  const autres = []
  let identifiants = null
  let detail = null
  for (const p of pieces) {
    if (p.type === 'garanties' && inst.type_installation !== 'agricole') {
      detail = p.detail || null
      principales.push(
        { cle: 'garantie-panneaux', libelle: 'Garantie des panneaux', compte: p.obligatoire !== false, coche: !!p.present, droite: A_RENSEIGNER },
        { cle: 'garantie-onduleur', libelle: "Garantie de l'onduleur", compte: p.obligatoire !== false, coche: !!p.present, droite: A_RENSEIGNER },
        { cle: 'garantie-pose', libelle: 'Garantie de pose', compte: p.obligatoire !== false, coche: duree(inst.garantie_installation_mois) !== A_RENSEIGNER, droite: duree(inst.garantie_installation_mois) },
      )
    } else if (p.type === 'monitoring') {
      identifiants = p
      if (p.present) principales.push({ cle: p.type, libelle: "Identifiants de l'application", coche: true, droite: p.reference || null })
    } else if (horsCompte(p)) {
      autres.push({ cle: p.type, libelle: MOTS_DU_CLIENT[p.type] ?? p.libelle, coche: false, sans: true, droite: 'non concerné' })
    } else {
      // RC8-5 — devant le client, le nom d'une norme n'est pas un titre : les mots du client d'abord, la norme en petit.
      const norme = /\b(IEC|NF|EN)\s?[\d-]+\b/.exec(p.libelle || '')?.[0] ?? null
      const petit = p.type === 'commissioning' && norme ? `norme ${norme}` : p.type === 'dossier_8221' ? 'loi 82-21' : null
      const libelle = MOTS_DU_CLIENT[p.type] ?? p.libelle
      const ligne = { compte: p.obligatoire !== false, cle: p.type, libelle, coche: !!p.present,
        droite: p.present ? (p.reference || null) : (p.obligatoire ? 'manque' : 'facultatif'),
        sous: (p.present ? null : (p.detail || null)) || petit }
      if (p.type === 'as_built' || p.type === 'garanties') principales.push(ligne)
      else autres.push(ligne)
    }
  }
  // Ordre de la maquette : les garanties, puis le schéma, puis les identifiants.
  const rang = (l) => (l.cle.startsWith('garantie') ? 0 : l.cle === 'monitoring' ? 2 : 1)
  principales.sort((a, b) => rang(a) - rang(b))
  return { principales, autres, identifiants, detail }
}
/* Lot 4 — la notice et les numéros de série de la maquette, servis par `remise` (chantier_reception.json).
   Hors du compte : le pack ne les exige pas. Sans produit à numéro de série : aucune ligne. */
const lignesDeRemise = (remise) => [
  { cle: 'notice', libelle: "Notice simple d'utilisation", coche: !!remise.notice, droite: remise.notice ? null : 'à joindre' },
  remise.numeros_serie ? { cle: 'numeros_serie', libelle: 'Numéros de série', coche: remise.numeros_serie.releves >= remise.numeros_serie.attendus,
    droite: `${remise.numeros_serie.releves} sur ${remise.numeros_serie.attendus} relevés` } : null,
].filter(Boolean)
// Ordre de la maquette : les garanties, la notice, le schéma, les numéros de série, les identifiants.
const rangLigne = (l) => (l.cle.startsWith('garantie') ? 0 : ['notice', 'as_built', 'numeros_serie', 'monitoring'].indexOf(l.cle) + 1)
/* Une pièce au dossier porte la CASE de la maquette dès que le serveur garde les coches (`remise`) ; sinon, et pour
   une pièce qui manque (on ne remet pas ce qui n'existe pas), un ÉTAT lu : pastille ronde ou tiret (RC6-5). */
const lignePiece = (l, cocher) => {
  const texte = (
    <>
      <span><strong>{l.libelle}</strong>{l.sous ? <small>{l.sous}</small> : null}</span>
      {l.droite ? <span className="ch-reception__droit">{l.droite}</span> : null}
    </>
  )
  return (
    <li key={l.cle} className="ch-reception__piece" data-present={l.sans ? 'sans' : l.coche ? 'oui' : 'non'}>
      {l.cochable ? (
        <label className="ch-reception__coche">
          <input type="checkbox" checked={l.remis} disabled={!cocher} aria-label={`${l.libelle} : remis au client`}
            onChange={(e) => cocher?.(l, e.target.checked)} />
          {texte}
        </label>
      ) : <><span className="ch-reception__puce ch-reception__case" aria-hidden="true">{l.coche ? '✓' : '—'}</span>{texte}</>}
    </li>
  )
}

// Rejeu direct — la réception se fait une fois la pose terminée (« Installé »).
const RANG_INSTALLE = canonicalRank('installe')
const RANG_RECEPTIONNE = canonicalRank('receptionne')
// Rejeu 2 N2 — une page sans chantier (absent, hors portée) garde toujours une sortie :
// la liste des chantiers, ou l'écran d'où l'on vient.
function SansChantier({ children }) {
  const navigate = useNavigate()
  return (
    <main className="chantiers-v2 ch-reception">
      <div className="ch-reception__sans">
        <p role="alert">{children}</p>
        <p className="ch-reception__sortie">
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
  // réponse du serveur, avec sa phrase ; s'il refuse, la réserve revient et son refus se lit.
  const [optimiste, setOptimiste] = useState({})
  const [faite, setFaite] = useState(null)
  const gesteReserve = async (r, etat, phrase, appel) => {
    const oublier = () => setOptimiste((o) => Object.fromEntries(Object.entries(o).filter(([cle]) => cle !== String(r.id))))
    setOptimiste((o) => ({ ...o, [r.id]: etat }))
    setFaite(phrase)
    await geste('reserves', appel, () => { oublier(); setFaite(null) })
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
  const [motif, setMotif] = useState('')
  const [motifRefuse, setMotifRefuse] = useState(false)
  // ACHT1509 — photo d'une réserve : la réserve visée par le sélecteur de fichier
  // (`null` = la réserve en cours de saisie), et la photo choisie avant « Ajouter ».
  const champPhoto = useRef(null)
  const ciblePhoto = useRef(null)
  const [photoNouvelle, setPhotoNouvelle] = useState(null)
  const [wa, setWa] = useState(null) // message WhatsApp prêt à partir
  const peutLireVentes = usePeutLireVentes()
  const estDirecteur = useEstDirecteurSansStore()
  // Saisies de CETTE tablette encore en file (réseau absent) : compteur unique du terminal.
  const file = useFieldOutbox()
  const aEnvoyer = (file?.pending ?? 0) + (file?.pendingPhotos ?? 0)

  // Rejeu lot 2 V6 — le chantier d'abord : s'il n'est pas lisible pour ce
  // profil (404), les lectures qui en dépendent ne partent pas (elles
  // répondaient 403 et empilaient chacune le même toast).
  const charger = useCallback(() => installationsApi.getInstallation(id).then((x) => Promise.allSettled([
    x, installationsApi.getReservesChantier(id),
    installationsApi.getPackRemise(id), documentsApi.dossierContrats(id),
    // Rejeu direct 5 — sans le droit de lire les ventes, l'argent n'est pas demandé (pas de 403 en console).
    peutLireVentes ? installationsApi.getChantierArgent(id) : Promise.resolve({ data: null }),
    // Temps B — date de pose, équipe, signature, photo et mémo des réserves (contrat chantier_reception).
    installationsApi.getChantierReception(id),
  ]), (err) => (err?.response ? null : 'coupee')).then(async (r) => {
    // Relecture coupée (réseau) : l'écran garde ce qu'il montrait ; il ne dit pas le chantier « introuvable ».
    if (!Array.isArray(r)) { const etat = { inst: null }; setD((avant) => (r === 'coupee' && avant?.inst ? avant : etat)); return etat }
    const inst = lire(r[0])
    const recette = inst ? await (inst.type_installation === 'agricole'
      ? installationsApi.getRecettePompage(id) : installationsApi.getRecette(id)).then((x) => x.data, () => null) : null
    const etat = { inst, recette, reserves: Array.isArray(lire(r[1])) ? lire(r[1]) : [], pack: lire(r[2]),
      dossier: lire(r[3]), argent: lire(r[4]), reception: lire(r[5]),
      // Rejeu G2 — les DEUX lectures des réserves refusées : l'écran ne sait rien, il n'affirme rien.
      reservesRefusees: r[1].status === 'rejected' && r[5].status === 'rejected', erreurDossier: r[3].status === 'rejected' ? await detailErreur(r[3].reason) : null }
    setD(etat)
    return etat
  }), [id, peutLireVentes])

  useEffect(() => { if (id) charger() }, [id, charger])

  // RC10-3 — `puis` : ce qui part APRÈS le geste, une fois qu'il est enregistré et relu (la photo d'une réserve). Son échec
  // est le sien : « Réessayer » ne rejoue que lui. `quoi` : ce que l'en-tête dit non enregistré.
  const geste = async (zone, appel, siEchec, { puis, quoi } = {}) => {
    setOccupe(true)
    setRefus((e) => ({ ...e, [zone]: null }))
    let suivant = null
    try { const rendu = await appel(); suivant = puis?.(rendu); setEchec(null); await charger() } catch (err) {
      siEchec?.()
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
  const refusDe = (zone) => (messages[zone] ? <p className="ch-reception__refus" role="alert">{messages[zone]}</p> : null)

  if (!id) return <SansChantier>Aucun chantier indiqué : ouvrez la réception depuis l'onglet Jalons du chantier.</SansChantier>
  if (!d) return <main className="chantiers-v2 ch-reception"><p role="status">Chargement de la réception…</p></main>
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
  const juges = points.filter((p) => p.etat !== 'info')
  const conformes = juges.filter((p) => p.etat === 'oui').length
  const dateEssai = dateFr(fiche?.date_essai ?? fiche?.date_recette)
  const ouvertes = reserves.filter((r) => r.statut === 'ouverte')
  const levees = reserves.filter((r) => r.statut !== 'ouverte')
  const bloquanteOuverte = ouvertes.some((r) => r.bloquante)
  const pieces = Array.isArray(pack?.pieces) ? pack.pieces : []
  const remis = rangerPieces(pieces, inst)
  // Rejeu (2) — UNE liste, comme la maquette : toutes les pièces servies se lisent sans tiroir, et
  // le compte suit les LIGNES visibles (« 4 sur 6 » = quatre cases cochées sous les yeux). L'accès
  // à l'application qui manque compte pour une ligne.
  const remise = reception.remise ?? null
  // PV déjà signé et aucune case jamais cochée (chantier reçu avant les cases) : le serveur le dit, l'écran garde
  // l'ancien compte — les pièces au dossier — jamais « 0 sur N ». Un geste ouvre les cases.
  const auDossier = remise?.compte_presentes === true && !aCocher
  const avecCases = !!remise && !auDossier
  const lignes = [...remis.principales, ...(remise ? lignesDeRemise(remise) : [])].sort((a, b) => rangLigne(a) - rangLigne(b)).concat(remis.autres).map((l) => {
    const note = coches[l.cle] ?? !!remise?.remis?.[l.cle]
    return { ...l, cochable: avecCases && !l.sans && (l.coche || note), remis: note }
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
  // manque) ; les facultatives sont dites à part, sous la liste.
  // Tour 4 (RC4-6) — le compte se lit sur les LIGNES obligatoires visibles (les garanties font trois lignes).
  const comptees = lignes.filter((l) => l.compte)
  const totalLignes = comptees.length
  const remises = comptees.filter(estRemise).length
  // Lot 4 — avec les cases, « N sur M » compte ce qui est REMIS ; ce qui n'est pas encore au dossier se dit à part.
  const facultatives = remise ? lignes.filter((l) => !l.compte && !l.sans) : pieces.filter((p) => !horsCompte(p) && p.obligatoire === false)
  const facultativesRemises = facultatives.filter((p) => (remise ? estRemise(p) : p.present)).length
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
    } catch (err) { noterRefus('acte', err) } finally { setOccupe(false) }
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
  const explication = (tropTot && !estDirecteur) || receptionneSansPv ? null : action === 'emettre'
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
    juges.length === 0 ? "Aucun essai n'est saisi pour ce chantier." : null,
    reservesInconnues ? 'Les réserves ne sont pas disponibles pour votre compte.' : null,
    ouvertes.length ? `${pluriel(ouvertes.length, 'réserve')} ouverte${ouvertes.length > 1 ? 's' : ''} : ${ouvertes.length > 1 ? 'elles restent' : 'elle reste'} à lever après la signature.` : null,
    pieces.length && absentes ? `${absentes} pièce${absentes > 1 ? 's' : ''} obligatoire${absentes > 1 ? 's' : ''} du dossier ${absentes > 1 ? 'manquent' : 'manque'} encore.` : null,
  ].filter(Boolean)
  const etapes = [
    ['verifier', 'Vérifier ensemble', juges.length ? `${conformes} sur ${juges.length}` : (resultat ?? 'aucun essai'), fiche?.passe === true || ['conforme', 'reserves'].includes(fiche?.resultat)],
    ['reserves', 'Réserves', reservesInconnues ? 'non disponibles' : ouvertes.length ? pluriel(ouvertes.length, 'ouverte') : (reserves.length ? 'toutes levées' : (versRemise ? 'aucune' : 'aucune notée')), !reservesInconnues && ouvertes.length === 0 && (reserves.length > 0 || versRemise)],
    ['documents', 'Documents remis', pieces.length ? `${remises} sur ${totalLignes}${absentes ? ` · ${absentes} manque${absentes > 1 ? 'nt' : ''}` : ''}` : 'pack à préparer', pieces.length > 0 && manquantes === 0],
    ['signature', 'Signature', annule ? 'Chantier annulé' : receptionneSansPv ? 'Réceptionné sans PV' : (ETAT_ACTE[acte?.statut] ?? 'Acte à préparer'), acte?.statut === 'signe'],
  ]
  // Part faite des documents : la barre du temps 3 se remplit d'autant (maquette : or sur 86 %).
  const partDocuments = pieces.length && manquantes ? Math.round((remises / totalLignes) * 100) : null
  // Le temps EN COURS : le premier qui n'est pas fait. Lui seul porte l'anneau.
  // « Aucune autre réserve » fait passer à la suite : le temps en cours devient les documents ou la signature.
  const courant = etapes.find(([cle, , , fait]) => !fait && !(cle === 'reserves' && reservesInconnues) && !(versRemise && (cle === 'verifier' || cle === 'reserves')))?.[0] ?? null
  const marque = (cle) => (courant === cle ? 'oui' : 'non')
  const versDocuments = () => {
    const cible = document.getElementById('reception-documents')
    cible?.scrollIntoView?.({ block: 'start' })
    cible?.focus()
    setVersRemise(true)
  }

  const identifiantsManquants = remis.identifiants && !remis.identifiants.present ? (
            <div className="ch-reception__identifiants">
              <div><span className="ch-reception__rond" role="img" aria-label="manque" /><strong>Identifiants de l'application</strong></div>
              {/* « Créer maintenant » (maquette) : omis, aucune route ne crée l'accès depuis cet écran. */}
              {/* RC7-6 — la phrase dépend du profil : on n'envoie pas le bureau « demander au bureau ». */}
              <p>{sansMontant ? 'Pas encore créés : demandez-les au bureau.' : 'Pas encore créés, à faire ailleurs.'}</p>
            </div>
          ) : null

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
            ) : file.online === false ? (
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
        <section id="reception-verifier" className="ch-carte ch-reception__verifs" data-courant={marque('verifier')}
          data-dense={points.length > 6 ? 'oui' : 'non'} aria-label="Ce que nous avons vérifié ensemble">
          <div className="ch-reception__tete">
            <h2 className="ch-reception__titre">Ce que nous avons vérifié ensemble</h2>
            {juges.length || resultat || dateEssai ? (
              <span className="ch-reception__bilan" data-fait={juges.length > 0 && conformes === juges.length ? 'oui' : 'non'}>
                {juges.length > 0 && conformes === juges.length ? <Coche /> : null}
                {[juges.length ? `${conformes} sur ${juges.length}` : resultat, dateEssai ? `essais du ${dateEssai}` : null].filter(Boolean).join(' · ')}
              </span>
            ) : null}
          </div>
          {points.length ? (
            <ul className="ch-reception__grille">
              {points.map((p) => (
                <li key={p.cle} data-etat={p.etat}>
                  <span className="ch-reception__puce" aria-hidden="true">{PUCE[p.etat]}</span>
                  <span><strong>{p.titre}</strong>
                    <small className="ch-reception__mesure">{[p.mesure, p.attendu].filter(Boolean).map((t) => `${t} · `).join('')}<span className="ch-reception__mot">{p.mot}</span></small></span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="ch-reception__vide" role="status">
              <p className="ch-reception__note">{fiche
                ? "La fiche de recette est ouverte, mais aucun résultat d'essai n'y est encore saisi. Les essais se saisissent dans la fiche du chantier, onglet Jalons."
                : "Aucun essai n'est encore saisi pour ce chantier. Les essais se saisissent dans la fiche du chantier, onglet Jalons."}</p>
              <a className="ch-reception__bouton ch-reception__bouton--lien" href={`/chantiers?id=${id}&onglet=jalons`}>Ouvrir la fiche du chantier</a>
            </div>
          )}
        </section>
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
            <span className="ch-reception__compte-reserves">{reserves.length ? `${pluriel(reserves.length, 'réserve')} notée${reserves.length > 1 ? 's' : ''}` : 'Aucune réserve notée'}</span>
            {levees.length || retirees.length ? (
              <button type="button" className="ch-reception__levees" aria-expanded={voirLevees} onClick={() => setVoirLevees((v) => !v)}>
                {[levees.length ? `${levees.length} levée${levees.length > 1 ? 's' : ''}` : null,
                  retirees.length ? `${retirees.length} retirée${retirees.length > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ')}
              </button>
            ) : null}
          </div>
          {/* « Le client est prévenu quand elle est levée » (maquette) : omis, aucun
              envoi au client n'existe à la levée. Avec une réserve bloquante ouverte,
              la phrase n'est pas dite (elle serait fausse pour elle). */}
          {bloquanteOuverte ? null : <p className="ch-reception__phrase">Une réserve n'empêche pas de signer.</p>}
          <ul className="ch-reception__liste">
            {[...ouvertes, ...(voirLevees ? [...levees, ...retirees] : [])].map((r) => (
              <li key={r.id} className="ch-reception__reserve" data-statut={r.retrait ? 'retiree' : r.statut}>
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
                        : <><Coche />Levée</>}
                  </small></span>
                {/* Gardé (E4) : « Lever » et « Retirer » (ACHT1528) avant le « Modifier » de la maquette, à droite de la carte (RC7-3). */}
                {!r.retrait && r.statut === 'ouverte' && peutLever && (
                  <button type="button" className="ch-reception__bouton" disabled={occupe}
                    onClick={() => setALever(r)}>Lever</button>
                )}
                {/* ACHT1528 — offert seulement si le serveur l'acceptera de ce compte. */}
                {!r.retrait && peutRetirer && (
                  <button type="button" className="ch-reception__bouton ch-reception__bouton--discret" disabled={occupe}
                    aria-label={`Retirer la réserve : ${r.description}`}
                    onClick={() => { setMotif(''); setMotifRefuse(false); setARetirer(r) }}>Retirer</button>
                )}
                {/* RC7-3 — mêmes droits que la création (`peut_remplir` servi). Levée ou retirée : au Directeur seul,
                    par le dialogue « Passer outre » que le refus du serveur ouvre (E7). */}
                {((!r.retrait && r.statut === 'ouverte') || estDirecteur) && inst.peut_remplir === true && (
                  <button type="button" className="ch-reception__bouton" disabled={occupe}
                    aria-label={`Modifier la réserve : ${r.description}`} onClick={() => setAModifier(r)}>Modifier</button>
                )}
              </li>
            ))}
          </ul>
          {faite ? <p className="ch-reception__note ch-reception__notee ch-reception__annonce" role="status" data-geste-fait="">{faite}</p> : null}
          {notee ? <p className="ch-reception__note ch-reception__notee" role="status">{`Réserve notée : « ${notee} ». Elle s'affiche dans la liste ci-dessus.`}</p> : null}
          {/* « Photo » (maquette) : la photo choisie part avec la réserve qu'on ajoute (envoi
              de la pièce, puis rattachement, ACHT1509). « Dicter » reste omis : le contrat
              dit qu'une note dictée ne se joint pas à une réserve posée sur le chantier. */}
          <input ref={champPhoto} type="file" accept="image/*" capture="environment" hidden
            aria-label="Photo de la réserve" onChange={photoChoisie} />
          {peutAjouter ? (
          <form className="ch-reception__ajout" noValidate onSubmit={(e) => {
            e.preventDefault()
            const description = texte.trim()
            if (description) {
              setNotee(null); setFaite(null)
              geste('reserves', async () => {
                const creee = (await installationsApi.ajouterReserveChantier(id, { description, origine: ORIGINES_RESERVE[0].value, bloquante: false, date_echeance: echeance || null, responsable: responsable.trim() }))?.data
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
          {refusDe('reserves')}
          <div className="ch-reception__pied">
            <span role="status">{versRemise ? 'Aucune autre réserve : la suite, ce sont les documents remis, puis la signature.' : "Rien d'autre à noter ? Passez aux documents remis."}</span>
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
              {/* Rejeu E11/G6 — seule CETTE zone défile (ombre en bas tant qu'il reste des lignes,
                  atteignable au clavier) ; « Générer le pack de remise » reste dessous, toujours visible. */}
              <div className="ch-reception__defile"><div className="ch-reception__vue" role="group" aria-label="Pièces remises" tabIndex={0}>
                <ul className="ch-reception__pieces">{lignes.map((l) => lignePiece(l, cocherPiece))}</ul>
                {/* RC10-2 — les précisions suivent la liste DANS la zone qui défile : dessous, elles lui prenaient deux lignes. */}
                {remis.detail ? <p className="ch-reception__detail" title={remis.detail}>{remis.detail}</p> : null}
                {facultatives.length ? <p className="ch-reception__note ch-reception__facultatives">{`En plus, hors compte : ${facultativesRemises} pièce${facultativesRemises > 1 ? 's' : ''} facultative${facultativesRemises > 1 ? 's' : ''} remise${facultativesRemises > 1 ? 's' : ''} sur ${facultatives.length}.`}</p> : null}
              </div></div>
              {auDossier && remise.peut_cocher === true ? <p className="ch-reception__note ch-reception__liens"><button type="button" className="ch-reception__lien" onClick={() => setACocher(true)}>Noter les pièces remises une à une</button></p> : null}
              {/* Tour 3 (Y5) — la carte des identifiants sort du défilement : toujours visible. */}
              {identifiantsManquants}
            </>
          ) : <p className="ch-reception__note">Le pack de remise n'est pas encore préparé : aucune pièce à lister.</p>}
          {refusDe('pack')}
          {/* Tour 4 — l'aperçu et l'envoi du procès-verbal sont des DOCUMENTS : rangés ici, ils ne
              poussent plus la zone de signature 48 px au-dessus de sa place dans la maquette. */}
          {/* RC10-2 — un seul rang de liens (pack, procès-verbal, envoi) : la place gagnée va aux pièces. */}
          {/* Absent quand le serveur dit qu'il refusera ce geste à ce compte ; la liste des pièces reste lisible. */}
          {packAGenerer || (lisible && !annule) ? (
            <p className="ch-reception__note ch-reception__liens">
              {packAGenerer ? (
                <button type="button" className="ch-reception__lien" disabled={occupe}
                  onClick={() => geste('pack', () => installationsApi.genererPackRemise(id))}>Générer le pack de remise</button>
              ) : null}
              {lisible && !annule ? (
                <>
                  <button type="button" className="ch-reception__lien" disabled={occupe} onClick={apercuActe}>Voir le procès-verbal</button>
                  {acte.sans_montant ? <strong data-sans-montant="">Version sans montant</strong> : null}
                  {acte.peut_envoyer ? <button type="button" className="ch-reception__lien" disabled={occupe} onClick={envoyer}>{libelleAction('whatsapp', acte)}</button> : null}
                </>
              ) : null}
            </p>
          ) : null}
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
          {acte && !annule && !action && !signee ? <p className="ch-reception__note" role="status">{acte.statut === 'brouillon' ? "Le procès-verbal n'est pas encore prêt à signer : le bureau le prépare." : `${acte.titre} · ${libelleStatut(acte)}`}</p> : null}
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
                <small>Le procès-verbal signé est conservé dans le dossier du chantier.</small></span>
            </div>
          ) : (
            <>
              <button type="button" className="ch-reception__zone" disabled={!peutSigner} aria-describedby={tropTot ? 'reception-trop-tot' : undefined} onClick={faireSigner}>
                <strong>{inst.client_site?.nom || dossier?.client || 'Le client'}</strong><small>le client</small><span><Svg taille={18}><path d="M4 20c3-1 4-4 6-4s1 3 3 3 3-3 5-3M14.5 4.5l3 3L9 16H6v-3z" /></Svg>Signer ici</span>
              </button>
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
                <span data-solde="">Reste à régler sur la vente : <strong>{formatNumber(reste, { decimals: Number.isInteger(reste) ? 0 : 2 })} DH</strong>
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
        <ModifierReserve key={aModifier.id} reserve={aModifier} onFermer={() => setAModifier(null)}
          onEnregistrer={(corps) => {
            setNotee(null)
            gesteReserve(aModifier, corps, 'Réserve modifiée.', () => installationsApi.modifierReserveChantier(id, aModifier.id, corps))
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
        <SignatureActeDialog open acte={acte} onOpenChange={(o) => { if (!o) setASigner(false) }}
          onSigned={() => { setASigner(false); charger() }} />
      )}
    </main>
  )
}
