import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { CalendarClock } from 'lucide-react'
import crmApi from '../../api/crmApi'
import {
  Card, CardContent, Badge,
  Tabs, TabsList, TabsTrigger,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Button, Input, Checkbox,
} from '../../ui'
import LigneSuivi from '../../features/crm/relances/LigneSuivi'
import { AnnulerArreterControl } from '../../features/crm/relances/AnnulerArreter'
import { MesureCadencePanel } from '../../features/crm/relances/MesureCadence'
import useGestesSuivi, { phraseDuRefus } from '../../features/crm/relances/useGestesSuivi'
import BandeauAnnuler from '../../features/crm/relances/BandeauAnnuler'
// SUIVI-RELOAD — la fusion des touches servies + la définition « en retard ».
import { estEnRetard, fusionnerLignes } from '../../features/crm/relances/fusionSuivi'
import { aujourdhuiCasa, heureCasa, jourTitre, suivreLeJour } from '../../features/crm/relances/datesSuivi'
import ToucheMessageDialog from '../../features/crm/relances/ToucheMessageDialog'
import { EtatFile, FileEnChargement, FilePasArrivee, FiltreSansResultat } from '../../features/crm/relances/EtatsFile'
import BlocPanne from '../../features/crm/relances/BlocPanne'
import ControleSuiviPanel from './ControleSuiviPanel'
import BoutonDeleguerDossiers from '../../features/crm/relances/DelegationDialog'
import { todayLocalIso } from '../../lib/dateLocale'
import { useIsAdminOrResponsable } from '../../hooks/useHasPermission'
import { toastError } from '../../lib/toast'
import CartePriseEnMain from '../../features/onboarding/priseEnMain/CartePriseEnMain'
import usePriseEnMain, { relirePriseEnMain } from '../../features/onboarding/priseEnMain/usePriseEnMain'
import { useModuleActif } from '../../hooks/useModuleActif'
import useFicheExemple from '../../features/onboarding/priseEnMain/useFicheExemple'
import { MONTRER_EXEMPLE, estTechnicien, reste, useFin } from '../../features/onboarding/priseEnMain/commun'
import { getApiError } from '../../lib/apiError'
import CoqueSuivi from '../../features/crm/relances/coque/CoqueSuivi'
import Piece from '../../features/crm/relances/coque/Piece'
import DispositionSuivi, { EquipeSuivi } from '../../features/crm/relances/ColonneSuivi'
import { CompteFile, FiltresFile, SuiteFile, useFiltreEtTranche } from '../../features/crm/relances/FileSuivi'
import useEstTelephone from '../../hooks/useEstTelephone'
import FaitAujourdhui from '../../features/crm/relances/FaitAujourdhui'
import { nomPersonne, resumeEquipe } from '../../features/crm/relances/libellesSuivi'
import MenuAfficher from '../../features/crm/relances/MenuAfficher'

/* ============================================================================
   MRY31 — Écran « Suivi des relances » (`/crm/relances`) : la commerciale et sa
   direction voient les touches par jour avec leur statut, sur quatre plages
   (« Aujourd'hui + retard » / « Demain » / « 7 prochains jours » / « 7
   derniers jours »), filtrables par responsable (Moi par défaut ; « toute
   l'équipe » ou un commercial nommé — visible aux rôles responsable et admin
   seulement, comme le reste du CRM : un commercial normal ne voit QUE ses
   propres touches, la portée serveur `scope_queryset` l'impose déjà).

   Lit `GET relance-etapes/suivi/` (contrat committé
   `apps/crm/contract_samples/relance_etapes_suivi.json`, PAYLOAD importé dans
   les tests — jamais un objet retapé à la main). `resume` (à faire / en
   retard / faites / sautées) vient TEL QUEL du serveur, jamais recompté ici.

   Distinct de `RelancesDuJourWidget.jsx` (Cockpit, aujourd'hui + retard
   seulement, format compact) — les deux partagent la même ligne d'action
   (`features/crm/relances/RelanceEtapeRow.jsx`, MRY31).

   SUIVI-FILTRE (fondateur, 29/10/2026) : les cinq compteurs sont des CASES À
   COCHER (multi-sélection) — cocher « À faire » ne garde que ce qu'il reste à
   faire, « En retard » que les touches ouvertes déjà échues ; rien de coché =
   tout est affiché. Le filtrage se fait CÔTÉ ÉCRAN sur les lignes servies
   (comme l'onglet « Aujourd'hui + retard »), les compteurs restent ceux du
   serveur ; le choix vit dans l'URL (`?statut=a_faire&statut=en_retard`) pour
   être rechargé et partagé. L5S-286 : les pièces Contrôle et Équipe
   du cockpit ; la « Vue d'équipe » détaillée est à `/crm/cockpit-equipe`.

   SUIVI-RELOAD (02/11/2026) — DEUX règles de rafraîchissement, nées d'un
   incident de production : la commerciale ouvrait WhatsApp, revenait cocher
   « Fait », et recevait un « problème de connexion » puis un écran sans
   aucune suite — elle se déconnectait et se reconnectait pour retrouver sa
   file. Relevé dans les journaux du serveur : CHAQUE geste (y compris la
   simple ouverture de WhatsApp) relisait la période entière — jusqu'à 62
   jours, ~1,5 Mo — et cette relecture dépassait le délai d'attente du
   navigateur (20 s, `api/axios.js`) pendant que les ouvriers du serveur
   redémarraient ; l'écran remplaçait alors TOUTE la liste par « Indisponible
   pour le moment. ». Donc : (1) un geste ne relit plus la période, mais la
   touche rendue par sa propre réponse puis les touches du SEUL lead concerné
   (`?lead=`, quelques Ko) — `fusionnerLignes` ci-dessous ; (2) un
   rafraîchissement en échec n'efface JAMAIS la liste déjà servie : elle reste
   affichée, dite « non rafraîchie », avec « Réessayer ». Seul un chargement
   de nouvelle fenêtre (onglet, responsable) peut encore tomber en erreur.
   ========================================================================== */

// Bornes Casablanca — même trick que `LeadCard.jsx estAujourdhuiCasa` : `en-CA`
// formate nativement en AAAA-MM-JJ, ancré au fuseau EXPLICITE (jamais celui du
// navigateur — un commercial en déplacement verrait sinon le mauvais « demain »).
// Décale une date AAAA-MM-JJ de `delta` jours, en arithmétique de calendrier
// pure (Date.UTC sur les composantes déjà extraites) — jamais une addition de
// millisecondes, qui glisserait d'un jour autour d'un changement d'heure.
function decalerJours(yyyyMmDd, delta) {
  const [y, m, d] = yyyyMmDd.split('-').map(Number)
  // ENF15 : formatage en-CA (AAAA-MM-JJ) ancré UTC — pas de 	oISOString.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d + delta)))
}

const ONGLETS = [
  { value: 'aujourdhui', label: "Aujourd'hui + retard" },
  { value: 'demain', label: 'Demain' },
  { value: 'semaine', label: '7 prochains jours' },
  { value: 'precedente', label: '7 derniers jours' },
]

/** Bornes [date_debut, date_fin] envoyées au serveur pour chaque onglet (62 j
 *  d'écart max, cf. le contrat) : l'onglet « Aujourd'hui + retard » élargit la
 *  fenêtre serveur à 62 j en arrière — CAD112 (audit L3 du 21/09/2026) : à
 *  -30 j, un retard de 35 j apparaissait dans le cockpit (`scope='all'`,
 *  AUCUNE borne basse côté serveur, `selectors.relance_etapes_dues`) mais pas
 *  ici — même onglet HOMONYME « Aujourd'hui + retard », deux résultats
 *  différents pour la même touche. -62 j est le MAXIMUM que le serveur
 *  accepte (`SUIVI_JOURS_MAX`) : on ne peut pas aller plus loin sans retirer
 *  la borne basse côté serveur, ce que la tâche interdit explicitement (elle
 *  protège la requête). Le filtrage FIN (aujourd'hui ou encore à faire en
 *  retard) se fait CÔTÉ ÉCRAN — voir `visiblesPourOnglet` ci-dessous. */
function bornesOnglet(onglet, today) {
  if (onglet === 'demain') {
    const demain = decalerJours(today, 1)
    return { date_debut: demain, date_fin: demain }
  }
  if (onglet === 'semaine') {
    return { date_debut: decalerJours(today, 1), date_fin: decalerJours(today, 7) }
  }
  if (onglet === 'precedente') {
    return { date_debut: decalerJours(today, -7), date_fin: decalerJours(today, -1) }
  }
  return { date_debut: decalerJours(today, -62), date_fin: today }
}

// Seul l'onglet « Aujourd'hui + retard » filtre CÔTÉ ÉCRAN (fenêtre serveur
// volontairement plus large que la plage affichée) : une ligne compte si elle
// tombe aujourd'hui, OU si elle est encore à faire et déjà en retard, OU si
// elle vient d'être faite ou sautée aujourd'hui (elle garde son « Annuler »). Les
// trois autres onglets affichent TOUT ce que le serveur renvoie pour leur
// fenêtre — aucun filtrage supplémentaire.
function visiblesPourOnglet(onglet, results, today) {
  if (onglet !== 'aujourdhui') return results
  const traiteeCeJour = (e) => ['fait', 'sautee'].includes(e.statut) && e.traite_le
    && todayLocalIso(new Date(e.traite_le)) === today
  return results.filter((e) => e.due_date === today || estEnRetard(e) || traiteeCeJour(e))
}

// SUIVI-FILTRE — les cinq cases à cocher, dans l'ordre des compteurs ; `cle`
// = la clé du `resume` serveur (le compteur affiché), `retient` = la règle
// d'écran qui garde une ligne servie. « En retard » est un sous-ensemble de
// « À faire » (contrat) : cocher les deux revient à cocher « À faire ».
const STATUTS_FILTRE = [
  { cle: 'a_faire', label: 'À faire', tone: 'outline', retient: (e) => e.statut === 'a_faire' },
  { cle: 'en_retard', label: 'En retard', tone: 'danger', retient: estEnRetard },
  { cle: 'fait', label: 'Faites', tone: 'success', retient: (e) => e.statut === 'fait' },
  { cle: 'sautee', label: 'Sautées', tone: 'neutral', retient: (e) => e.statut === 'sautee' },
  // CKP1/CKP3 — colonne SÉPARÉE (jamais fondue avec « Sautées ») : un arrêt
  // du moteur (lead signé, devis accepté…) n'est jamais un manquement humain.
  { cle: 'annulee', label: 'Annulées automatiquement', tone: 'outline', retient: (e) => e.statut === 'annulee' },
]
const CLES_STATUT = new Set(STATUTS_FILTRE.map((s) => s.cle))

/** Les statuts cochés lus dans l'URL (`?statut=a_faire&statut=fait`) ; une
 *  valeur inconnue est ignorée, jamais une erreur. */
function lireStatuts(searchParams) {
  return new Set(searchParams.getAll('statut').filter((v) => CLES_STATUT.has(v)))
}

/** Aucune case cochée = tout ; sinon l'UNION des règles cochées. */
function visiblesPourStatuts(coches, results) {
  if (coches.size === 0) return results
  const regles = STATUTS_FILTRE.filter((s) => coches.has(s.cle))
  return results.filter((e) => regles.some((s) => s.retient(e)))
}


// PEM21 — la fiche d'exemple se retire en un geste, confirmé dans la ligne (aucune fenêtre). Un
// refus du serveur se dit près du bouton.
function RetraitExemple({ avis, onRetirer }) {
  const [confirme, setConfirme] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refus, setRefus] = useState(null)
  const retirer = async () => {
    setBusy(true)
    setRefus(null)
    try {
      await onRetirer()
    } catch (erreur) {
      setRefus(getApiError(erreur).message)
      setBusy(false)
    }
  }
  return (
    <li className="flex flex-wrap items-center gap-1.5 pb-1 pl-1">
      {avis && <p className="m-0 w-full text-xs text-muted-foreground">{avis}</p>}
      {confirme ? (
        <>
          <span className="text-sm">Retirer votre fiche d’exemple ?</span>
          <Button type="button" size="sm" variant="outline" className="min-h-11" disabled={busy} onClick={retirer}>Oui, la retirer</Button>
          <Button type="button" size="sm" variant="ghost" className="min-h-11" disabled={busy} onClick={() => setConfirme(false)}>La garder</Button>
        </>
      ) : (
        <Button type="button" size="sm" variant="ghost" className="min-h-11" onClick={() => setConfirme(true)}>Retirer la fiche d’exemple</Button>
      )}
      {refus && <p role="alert" className="m-0 w-full text-sm text-destructive">{refus}</p>}
    </li>
  )
}

// PEM28 — la croix de « Ma prise en main » vaut pour la session, et pour ce seul compte.
const clePriseEnMain = (compte) => `crm.priseEnMainFermee.${compte}`
function priseEnMainFermee(compte) {
  try { return sessionStorage.getItem(clePriseEnMain(compte)) === '1' } catch { return false }
}
function fermerPriseEnMain(compte) {
  try { sessionStorage.setItem(clePriseEnMain(compte), '1') } catch { console.warn('RelancesSuiviPage (fermerPriseEnMain) : stockage indisponible') }
}

export default function RelancesSuiviPage({ configCoque } = {}) {
  // L5S-211 — en pleine fenêtre, le titre est au bandeau de la coque ; au téléphone, pas de bandeau.
  const telephone = useEstTelephone()
  const auBandeau = Boolean(configCoque) && !telephone
  const navigate = useNavigate()
  const isResponsableOuAdmin = useIsAdminOrResponsable()
  const currentUserId = useSelector((s) => s.auth.user?.id)
  const prenom = useSelector((s) => s.auth.user?.first_name)
  // PEM28 — `null` sans accord, ou fonction éteinte (aucune lecture) : l'écran reste alors exactement le même.
  const priseEnMain = usePriseEnMain(useModuleActif('prise_en_main') ? undefined : null, 'ouvrir_file_du_jour')
  const [carteFermee, setCarteFermee] = useState(false)
  const [equipe, setEquipe] = useState({ lignes: [] })
  const redireEquipe = useCallback((lignes, info) => setEquipe({ lignes, ...info }), [])
  const { retiree: finVue } = useFin(priseEnMain)
  const carte = priseEnMain && !finVue && !carteFermee && !priseEnMainFermee(currentUserId)
  const [onglet, setOnglet] = useState('aujourdhui')
  // CAD112 — défaut aligné sur le Cockpit (`RelancesDuJourWidget.jsx`), qui
  // n'envoie AUCUN filtre propriétaire : à « Moi », un admin/responsable
  // ouvrant le Suivi ne voyait que SES touches alors que le même admin, sur
  // le même onglet homonyme du cockpit, voyait toute l'équipe. « Tous » ne
  // PERCE rien : `scope_queryset` reste la seule autorité (un commercial
  // normal, qui n'a pas ce sélecteur, reste borné à sa propre portée par le
  // serveur quel que soit `owner`).
  const [ownerFiltre, setOwnerFiltre] = useState('tous')
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState(false)
  // SUIVI-RELOAD — « la liste affichée n'est pas forcément à jour » : un
  // rafraîchissement a échoué alors que des touches étaient déjà à l'écran.
  // Distinct de `erreur`, qui dit « rien à montrer pour cette fenêtre ».
  const [pasAJour, setPasAJour] = useState(false)
  // Heure de la dernière lecture réussie de la période, dite par l'avis ci-dessus.
  const [lueA, setLueA] = useState(null)
  const [donnees, setDonnees] = useState(null)
  // La pièce Contrôle relit après tout geste réussi et après une relecture en
  // place de la file, jamais une seconde fois au montage.
  const [versionControle, setVersionControle] = useState(0)
  const [resumeControle, setResumeControle] = useState(null)
  const [messageEtape, setMessageEtape] = useState(null)

  // Employés assignables pour le sélecteur Responsable — inutile (et non
  // requêté) pour un rôle normal, qui ne voit jamais ce contrôle.
  useEffect(() => {
    if (!isResponsableOuAdmin) return
    crmApi.getAssignableUsers()
      .then((r) => setUsers(r.data?.results ?? r.data ?? []))
      .catch(() => {})
  }, [isResponsableOuAdmin])

  // SUIVI-FILTRE — les cases cochées vivent dans l'URL, dans l'ordre des
  // compteurs (URL stable, partageable : « En retard · toute l'équipe »).
  const [searchParams, setSearchParams] = useSearchParams()
  const statutsCoches = useMemo(() => lireStatuts(searchParams), [searchParams])
  const basculerStatut = (cle, coche) => {
    setSearchParams((prev) => {
      const suivant = new URLSearchParams(prev)
      const ens = lireStatuts(prev)
      if (coche) ens.add(cle); else ens.delete(cle)
      suivant.delete('statut')
      STATUTS_FILTRE.filter((f) => ens.has(f.cle)).forEach((f) => suivant.append('statut', f.cle))
      return suivant
    }, { replace: true })
  }
  const effacerStatuts = () => setSearchParams((prev) => {
    const suivant = new URLSearchParams(prev)
    suivant.delete('statut')
    return suivant
  }, { replace: true })
  // SUIVI-ÉQUIPE — cliquer un commercial dans la barre de la vue d'équipe
  // borne la file à lui (re-cliquer revient à toute l'équipe).

  // L'écran reste ouvert des heures : le jour est relu après minuit et au retour
  // sur l'onglet, et un jour qui change relit la liste (effet plus bas).
  const [today, setToday] = useState(aujourdhuiCasa)
  useEffect(() => suivreLeJour(setToday), [])
  const owner = ownerFiltre === 'moi'
    ? currentUserId
    : (ownerFiltre === 'tous' ? '' : ownerFiltre)
  // « Déléguer » agit sur le responsable précisément choisi (rôles responsable/
  // admin) ; « Moi » et « Toute l'équipe » = mes propres dossiers.
  const deDelegation = /^\d+$/.test(String(owner)) && String(owner) !== String(currentUserId)
    ? Number(owner) : null
  const deNomDelegation = deDelegation
    ? nomPersonne(users.find((u) => String(u.id) === String(deDelegation)))
    : ''
  // La fenêtre SERVEUR de l'onglet courant : celle qui est demandée, et celle
  // que `resume` compte (lue aussi par `fusionnerLignes`).
  const bornes = useMemo(() => bornesOnglet(onglet, today), [onglet, today])

  // SUIVI-BLOCAGE — `enPlace` : relecture SANS spinner après un geste (Fait,
  // Sauter, Reporter, visite…). Avant, chaque geste remplaçait toute la carte
  // par un spinner : les lignes étaient démontées et toute fenêtre ouverte
  // (planification de la visite) disparaissait avec elles. Le spinner ne vaut
  // que pour un onglet ou un filtre qui change.
  // La fenêtre (onglet, responsable) des lignes réellement servies.
  const servie = useRef(null)
  // L5S-241 — jour des lignes SERVIES : l'onglet du jour filtre avec lui jusqu'à la lecture réussie du nouveau jour.
  const [jourServi, setJourServi] = useState(today)
  const demande = useRef(0) // seule la DERNIÈRE demande a le droit d'écrire l'écran
  const charger = ({ enPlace: demandeEnPlace = false } = {}) => {
    let active = true
    const numero = ++demande.current
    const perimee = () => !active || numero !== demande.current
    const { date_debut, date_fin } = bornes
    const fenetre = `${onglet}|${owner}`
    const jourDemande = today
    // « En place » n'a de sens que sur des lignes de CETTE fenêtre.
    const enPlace = demandeEnPlace && servie.current === fenetre
    // setState différé au prochain microtask (jamais synchrone dans l'effet) —
    // évite react-hooks/set-state-in-effect, même patron que
    // `RelancesDuJourWidget.jsx`/`KpiRelancesPanel.jsx`.
    queueMicrotask(() => { if (active) { if (!enPlace) setLoading(true); setErreur(false) } })
    const params = { date_debut, date_fin }
    if (owner) params.owner = owner
    crmApi.getRelanceEtapesSuivi(params)
      .then((r) => {
        if (perimee()) return
        servie.current = fenetre
        setJourServi(jourDemande)
        setDonnees(r.data)
        setPasAJour(false)
        setLueA(new Date().toISOString())
        if (enPlace) setVersionControle((v) => v + 1)
      })
      // SUIVI-RELOAD (02/11/2026) — une relecture EN PLACE qui échoue ne VIDE
      // plus l'écran. Mesuré en production ce jour-là : la relecture de la
      // période (~1,5 Mo) dépassait le délai d'attente du navigateur pendant
      // que les ouvriers du serveur redémarraient, et la file de travail de
      // la commerciale était remplacée en pleine séance par « Indisponible
      // pour le moment. » — d'où le « problème de connexion » et la
      // reconnexion pour retrouver ses touches. La liste déjà servie reste
      // donc affichée, simplement dite « non rafraîchie ». Seul un chargement
      // de NOUVELLE fenêtre (onglet, responsable) tombe en erreur : les
      // lignes de l'ancienne fenêtre ne répondraient pas à la question posée.
      .catch(() => {
        if (perimee()) return
        if (enPlace) setPasAJour(true); else setErreur(true)
      })
      .finally(() => { if (!perimee()) setLoading(false) })
    return () => { active = false }
  }

  // Seul le jour change (minuit, retour sur l'onglet) : relecture en place.
  const fenetreDemandee = useRef(null)
  useEffect(() => {
    const jourSeul = fenetreDemandee.current === `${onglet}|${owner}`
    fenetreDemandee.current = `${onglet}|${owner}`
    return charger({ enPlace: jourSeul })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `charger` recrée une fermeture à chaque rendu (owner/today/onglet la referment déjà) ; l'ajouter provoquerait un rechargement à chaque frappe sans rien changer aux dépendances réelles. (D-ENF22)
  }, [onglet, owner, today])

  // Z22 A3-09 — « Prise en main » : la touche reportée de la fiche d'exemple est à venir.
  useEffect(() => {
    const montrerExemple = (e) => {
      if (onglet === 'semaine') return
      e.preventDefault()
      const { montrer, sinon } = e.detail
      const params = { ...bornesOnglet('semaine', today), ...(owner ? { owner } : {}) }
      crmApi.aToucheExempleAFaire(params)
        .then((aFaire) => {
          if (!aFaire) { sinon(); return }
          setOnglet('semaine')
          montrer()
        })
        .catch(sinon)
    }
    window.addEventListener(MONTRER_EXEMPLE, montrerExemple)
    return () => window.removeEventListener(MONTRER_EXEMPLE, montrerExemple)
  }, [onglet, owner, today])

  // Z10 N-02 — la liste a changé après un geste : la carte se coche sous les yeux.
  const listeServie = useRef(null)
  useEffect(() => {
    if (priseEnMain && listeServie.current && donnees && listeServie.current !== donnees) relirePriseEnMain()
    listeServie.current = donnees
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seul un changement de la liste compte : relire « moi » ne doit pas se redéclencher lui-même.
  }, [donnees])

  /** Le lead d'une touche AFFICHÉE (jamais un aller-retour pour le savoir). */
  const leadDeLaTouche = (id) => donnees?.results?.find((e) => e.id === id)?.lead

  /** SUIVI-RELOAD — la touche que le serveur vient de rendre, fusionnée dans
   *  la liste affichée. Renvoie `true` si la réponse portait bien une ligne :
   *  l'écran dit alors la vérité du serveur SANS une requête de plus. */
  const fusionnerUneLigne = (ligne) => {
    if (ligne?.id == null) return false
    setDonnees((prev) => (prev
      ? fusionnerLignes(prev, new Set([ligne.id]), [ligne], bornes)
      : prev))
    return true
  }

  /** SUIVI-RELOAD (02/11/2026) — après un geste, on ne relit plus la PÉRIODE
   *  ENTIÈRE (jusqu'à 62 jours, ~1,5 Mo mesurés en production) : on relit les
   *  touches du SEUL lead concerné (`?lead=`, quelques Ko, tous statuts,
   *  MÊME sérialiseur) et on les fusionne. C'est ce qui garde exactes les
   *  touches SŒURS que le moteur vient d'annuler, de faire naître ou de
   *  décaler (l'action `reporter` décale les suivantes du même delta).
   *
   *  Son échec ne défait rien et ne TOASTE rien (`suppressErrorToast`) : le
   *  geste est déjà enregistré et sa ligne déjà fusionnée depuis sa réponse —
   *  un toast d'erreur ici ferait croire le geste perdu. La liste est
   *  seulement dite « non rafraîchie ». */
  const rafraichirLead = (leadId) => {
    if (!leadId) return Promise.resolve()
    return crmApi.getRelanceEtapesDues({ lead: leadId }, { suppressErrorToast: true })
      .then((r) => {
        const servies = r?.data?.results
        if (!Array.isArray(servies)) return
        setDonnees((prev) => {
          if (!prev?.results) return prev
          const ids = new Set(prev.results
            .filter((e) => e.lead === leadId).map((e) => e.id))
          return fusionnerLignes(
            prev, ids, servies.filter((e) => e.lead === leadId), bornes)
        })
      })
      .catch(() => setPasAJour(true))
  }

  // Un geste réussi a changé une étape : le lead est relu, et la pièce Contrôle
  // aussi (ses comptes viennent de changer).
  const apresEtapeChangee = (leadId) => {
    setVersionControle((v) => v + 1)
    return rafraichirLead(leadId)
  }

  // CKP4 / SUIVI-REFUS — un refus NOMMÉ s'affiche sous le geste (`refusGeste.js`). SUIVI-RELOAD — la
  // touche d'abord (depuis la réponse du geste, donc sans attendre le réseau), puis ses sœurs du lead.
  const apresReponse = (id, res) => {
    const leadId = leadDeLaTouche(id)
    fusionnerUneLigne(res?.data)
    const autres = new Set((res?.data?.etapes_retirees ?? []).map((e) => e.id))
    // Retirées par ce geste : elles quittent la liste tout de suite, la relecture du lead les rend « annulées ».
    if (autres.size) setDonnees((prev) => (prev ? fusionnerLignes(prev, autres, [], bornes) : prev))
    return apresEtapeChangee(leadId)
  }
  const { busyId, traiter, annuler, bandeau, mouvement, echecs, reessayer } = useGestesSuivi({
    trouver: (id) => donnees?.results?.find((e) => e.id === id),
    apresGeste: (id, _action, res) => apresReponse(id, res),
    apresAnnulation: apresReponse,
  })

  // CAD50 — retour arrière depuis la ligne (24h, refus motivé du serveur au-delà).
  const annulerTouche = async (id) => {
    try {
      await annuler(id)
    } catch (err) {
      toastError(phraseDuRefus(err))
    }
  }

  // CAD50 — motif OBLIGATOIRE (même contrat que `SectionPipeline.jsx`).
  // Renvoie `true`/`false` (jamais un throw non capturé) : le contrôle
  // referme SEULEMENT sur succès.
  const arreterCadenceLead = async (leadId, motif) => {
    try {
      await crmApi.arreterCadence(leadId, { motif })
      // Un arrêt annule PLUSIEURS touches du lead : c'est le lead qu'on relit.
      await apresEtapeChangee(leadId)
      return true
    } catch {
      toastError('Arrêt du suivi impossible pour le moment.')
      return false
    }
  }

  // CAD44 (TRANCHÉ 21/09/2026) puis SUIVI-BLOCAGE (30/09/2026) — les onglets
  // « Demain » et « 7 prochains jours » ne sont plus en lecture seule : la
  // MÊME règle que le cockpit (règle CADX — deux écrans ne désignent jamais
  // deux gestes différents pour la même touche). Une touche à venir s'appelle,
  // s'écrit, se reporte ; ses tâches se traitent ; « Fait » attend son jour
  // sur une touche du protocole (`enAvance`). Une touche déjà résolue
  // (fait/sautée/annulée) ne porte jamais d'action.

  // PEM21 — le retrait n'est proposé que sur LA fiche que `fiche-exemple/` dit être la mienne.
  const exemple = useFicheExemple(Boolean(priseEnMain) && !estTechnicien(priseEnMain)
    && Boolean(donnees?.results.some((e) => e.exemple)))
  const [exempleRetire, setExempleRetire] = useState(false)
  const retirerExemple = async () => {
    await exemple.retirer()
    setExempleRetire(true)
    setDonnees((d) => d && { ...d, results: d.results.filter((e) => !e.exemple) })
    charger({ enPlace: true })
  }

  const groupes = useMemo(() => {
    const lignes = donnees
      ? visiblesPourStatuts(statutsCoches, visiblesPourOnglet(onglet, donnees.results, jourServi))
      : []
    const map = new Map()
    // PEM28 — la fiche d'exemple (`exemple`, PEM21) passe devant les jours.
    for (const etape of [...lignes].sort((a, b) => Number(Boolean(b.exemple)) - Number(Boolean(a.exemple)))) {
      const cle = etape.exemple ? 'exemple' : etape.due_date
      if (!map.has(cle)) map.set(cle, [])
      map.get(cle).push(etape)
    }
    return [...map.entries()]
  }, [donnees, onglet, jourServi, statutsCoches])

  // L5S-136 — filtre par type et tranche de 50, sur la liste affichée : l'ordre et les jours restent.
  const { filtre, setFiltre, limite, garde, libelleVide, voirSuite } = useFiltreEtTranche(`${onglet}|${[...statutsCoches].sort().join(',')}`)
  const chargees = groupes.flatMap(([, liste]) => liste)
  const retenues = chargees.filter(garde)
  const montrees = new Set(retenues.slice(0, limite))
  const groupesMontres = groupes
    .map(([jour, liste]) => [jour, liste.filter((e) => montrees.has(e))])
    .filter(([, liste]) => liste.length > 0)

  // Le compte d'une case = les lignes qu'elle montre. L'onglet du jour montre moins que la fenêtre servie
  // (62 jours) : ses comptes viennent de ses lignes. Ailleurs, `resume` du serveur, jamais recompté.
  const lignesDuJour = donnees && onglet === 'aujourdhui'
    ? visiblesPourOnglet(onglet, donnees.results, jourServi).filter((e) => !e.exemple) : null
  const resume = lignesDuJour
    ? Object.fromEntries(STATUTS_FILTRE.map((f) => [f.cle, lignesDuJour.filter(f.retient).length]))
    : donnees?.resume ?? {}

  const surLaPeriode = donnees ? visiblesPourOnglet(onglet, donnees.results, jourServi).filter((e) => !e.exemple).length : 0

  // PEM16 — la ligne de la file qui porte les ancres : la première à faire
  // qui offre Appeler et WhatsApp, à défaut la première à faire.
  const ouvertes = groupes.flatMap(([, liste]) => liste).filter((e) => e.statut === 'a_faire')
  // La fiche d'exemple d'abord : on ne désigne jamais un vrai client pour s'exercer.
  const joignable = (e) => e.canal !== 'email' && e.lead_telephone
  // Tant que la personne n'est pas « prête », seule sa ligne d'exemple porte les repères : absente
  // de l'onglet affiché, aucun repère (le geste mène alors à sa fiche d'exemple).
  const sExerce = Boolean(priseEnMain?.accorde && !priseEnMain.pret)
  // K20 — appel noté, WhatsApp pas encore fait : la ligne d'exemple faite garde son bouton et ses repères.
  const whatsappReste = sExerce && !ouvertes.some((e) => e.exemple)
    && priseEnMain.paliers.some((p) => p.gestes.some((g) => g.cle === 'envoyer_whatsapp' && reste(g)))
  const ligneFaite = whatsappReste
    ? groupes.flatMap(([, liste]) => liste).find((e) => e.exemple && e.statut === 'fait' && e.lead_telephone) : undefined
  const etapeAncree = (ouvertes.find((e) => e.exemple && joignable(e)) ?? ouvertes.find((e) => e.exemple)
    ?? (sExerce ? ligneFaite : ouvertes.find(joignable) ?? ouvertes[0]))?.id

  // PEM28 — « N leads dans votre file » : ce qu'il reste à faire, la fiche
  // d'exemple à part. Dit seulement quand la file affichée est la sienne.
  let enTete = null
  if (priseEnMain && donnees && !loading && !erreur && onglet === 'aujourdhui'
    && (!isResponsableOuAdmin || ownerFiltre === 'moi')) {
    const aFaire = visiblesPourOnglet(onglet, donnees.results, jourServi).filter((e) => e.statut === 'a_faire')
    const n = new Set(aFaire.filter((e) => !e.exemple).map((e) => e.lead)).size
    enTete = `${n} ${n > 1 ? 'leads' : 'lead'} dans votre file${aFaire.some((e) => e.exemple) ? ', plus votre fiche d’exemple' : ''}.`
  }

  /* 17/11/2026 — confier ces dossiers à un collègue (droit crm_reassign, testé par le bouton) ; avec un
     responsable précis choisi, il agit sur SES dossiers (`de`), sinon sur les miens. */
  const delegation = (
    <BoutonDeleguerDossiers
      de={deDelegation} deNom={deNomDelegation}
      onDone={() => charger({ enPlace: true })}
    />
  )

  // SE13, L5S-286 — la tête de file, comme au cockpit : le compte et les pastilles, au-dessus de la pièce ; les
  // périodes et les réglages en haut de la pièce. Au téléphone, les réglages passent sous la file. Le compte vient des lignes de la pastille « Tout » (`CompteFile`), jamais de
  // `resume`, qui couvre toute la fenêtre lue.
  const titre = (
    <div className="cs-suivi-titre">
      {!auBandeau && (
        <h1 className="lp-cb-title flex items-center gap-2">
          <CalendarClock className="h-5 w-5" aria-hidden="true" />
          Suivi des relances
        </h1>
      )}
      <h2 className="cs-suivi-compte">
        {loading || erreur || !donnees ? 'Relances' : <CompteFile lignes={chargees} />}
        {telephone && statutsCoches.size > 0 && ' · filtré'}
      </h2>
      {/* Au téléphone, le jour des lignes SERVIES (`jourServi`) sous le compte. */}
      {telephone && <p className="cs-suivi-date">{jourTitre(jourServi)}</p>}
      {!telephone && enTete && <p className="m-0 text-xs text-muted-foreground">{enTete}</p>}
    </div>
  )
  // L5S-173 — pas arrivée : les pastilles gardent leur place, et aucun nombre nulle part.
  const attente = loading || erreur || !donnees
  const pastilles = (attente || groupes.length > 0) && (
    <FiltresFile lignes={chargees} actif={filtre} onChoisir={setFiltre} attente={attente} />
  )
  const periodes = (
    <Tabs value={onglet} onValueChange={setOnglet} className="cs-suivi-onglets">
      <TabsList>
        {ONGLETS.map((o) => (
          <TabsTrigger key={o.value} value={o.value} aria-controls="suivi-liste">{o.label}</TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
  const reglages = (
    <div className="cs-suivi-outils">
      {/* SUIVI-FILTRE — les compteurs du serveur (`resume`, jamais recomptés) sont aussi les cases du
          filtre d'écran. */}
      <MenuAfficher
        nombre={statutsCoches.size} role="group" aria-label="Filtrer par statut"
        data-testid="relances-suivi-resume"
      >
        {STATUTS_FILTRE.map((f) => {
          const id = `statut-filtre-${f.cle}`
          return (
            <label key={f.cle} htmlFor={id} className="inline-flex cursor-pointer select-none items-center gap-1.5">
              <Checkbox
                id={id} aria-label={f.label} checked={statutsCoches.has(f.cle)}
                onCheckedChange={(v) => basculerStatut(f.cle, v === true)}
              />
              <Badge tone={f.tone}>{f.label}{attente ? '' : ` : ${resume[f.cle] ?? 0}`}</Badge>
            </label>
          )
        })}
        {statutsCoches.size > 0 && (
          <Button type="button" size="sm" variant="ghost" onClick={effacerStatuts}>
            Tout afficher
          </Button>
        )}
      </MenuAfficher>
      {isResponsableOuAdmin && (
        <Select value={ownerFiltre} onValueChange={setOwnerFiltre}>
          <SelectTrigger className="cs-suivi-responsable" aria-label="Responsable"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="moi">Moi</SelectItem>
            <SelectItem value="tous">Toute l&apos;équipe</SelectItem>
            {users.map((u) => (
              <SelectItem key={u.id} value={String(u.id)}>{nomPersonne(u)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {delegation}
    </div>
  )

  // L5S-286 — l'ordre RÉEL de cette page (le serveur trie par jour, puis par heure), pas celui du cockpit.
  // Dit dès le chargement : sa place est prise avant que les lignes arrivent (L5S-174).
  const ordreDeLaListe = (
    <div className="cs-ordre" data-titree="oui" data-testid="ordre-suivi">
      <p className="cs-ordre__phrase">{telephone || onglet !== 'aujourdhui' ? 'Ordre : par jour, puis par heure.' : 'Ordre : jour par jour, les retards les plus anciens d’abord, puis par heure.'}</p>
    </div>
  )
  const contenu = (
    <div className="page">
      <DispositionSuivi
        tete={titre} filtres={pastilles} telephone={telephone}
        lignes={loading || erreur ? [] : groupesMontres.flatMap(([, liste]) => liste)}
        // « Prochaine action » suit l'onglet entier : ni les cases de statut ni les pastilles ne la vident.
        entiere={loading || erreur || !donnees ? [] : visiblesPourOnglet(onglet, donnees.results, today)}
        illisible={Boolean(erreur)}
        chargement={loading} onOuvrirMessage={setMessageEtape} mouvement={mouvement} onFicheModifiee={apresEtapeChangee}
        bandeau={<BandeauAnnuler {...bandeau} onOuvrirMessage={setMessageEtape} />}
        avant={carte ? (
          <CartePriseEnMain prenom={prenom} donnees={priseEnMain} ligne={Boolean(ligneFaite) || ouvertes.some((e) => e.id === etapeAncree && joignable(e))}
            onFermer={() => { fermerPriseEnMain(currentUserId); setCarteFermee(true) }} />
        ) : null}
        /* L5S-286 — les deux mêmes pièces qu'au cockpit, sur une seule lecture ; la vue d'équipe détaillée
           (tuiles, barres, frise) est à `/crm/cockpit-equipe`. */
        controle={(
          <div data-testid="suivi-controle-suivi">
            <ControleSuiviPanel
              rafraichir={versionControle} onCommerciaux={redireEquipe} onResume={setResumeControle}
              onEcrit={() => charger({ enPlace: true })}
            />
          </div>
        )}
        resumeControle={resumeControle}
        equipe={isResponsableOuAdmin && equipe.lignes.length > 0
          ? <EquipeSuivi commerciaux={equipe.lignes} segment={equipe.segment} perime={equipe.perime} /> : null}
        resumeEquipe={resumeEquipe(equipe.lignes, equipe.perime)}
        file={(
          <div className="cs-suivi-pile">
      {/* Les périodes restent (D-SUIVI, CAD44) mais dans la pièce : la tête porte le compte et les pastilles seuls. */}
      {telephone ? periodes : <div className="cs-suivi-barre">{periodes}{reglages}</div>}

      {exempleRetire && (
        <p role="status" className="mt-3 text-sm font-medium">Votre fiche d’exemple est retirée</p>
      )}

      {/* `suivi-liste` = le panneau commun que désignent les onglets (axe). */}
      <Card className="mt-3" data-aide="geste-ouvrir-file-du-jour" id="suivi-liste" role="tabpanel" aria-label="Étapes de la période">
        <CardContent className="pt-4">
          {/* SUIVI-RELOAD — le serveur n'a pas répondu, mais les touches
              affichées restent : on le DIT au lieu de vider l'écran, et on
              offre de réessayer. « Réessayer » relit la période en place. */}
          {pasAJour && !erreur && (
            <BlocPanne
              role="status" className="mb-3" data-testid="suivi-pas-a-jour"
              onReessayer={() => charger({ enPlace: true })}
            >
              Liste non rafraîchie — le serveur n’a pas répondu. Les étapes
              affichées {lueA
                ? `sont à jour à ${heureCasa(lueA).replace(':', ' h ')}`
                : 'datent du dernier chargement réussi'} ; vos gestes
              enregistrés, eux, sont bien partis.
            </BlocPanne>
          )}
          {loading ? (
            <>{ordreDeLaListe}<FileEnChargement titreDeJour /></>
          ) : erreur ? (
            <FilePasArrivee onReessayer={() => charger()}>
              Les étapes de la période n’ont pas pu être chargées.
            </FilePasArrivee>
          ) : groupes.length === 0 && statutsCoches.size > 0 ? (
            <FiltreSansResultat reste={surLaPeriode} onEnlever={effacerStatuts}>
              Aucune étape de cette période n’a le statut choisi.
            </FiltreSansResultat>
          ) : groupes.length === 0 ? (
            <EtatFile genre={pasAJour ? 'panne' : 'fini'} role={undefined} titre={pasAJour ? 'Liste vide à la dernière lecture' : 'Rien à faire ici'}><p>Aucune étape sur cette période.</p></EtatFile>
          ) : (
            <>
            {retenues.length > 0 && ordreDeLaListe}
            <div className="flex flex-col gap-4" data-aide-tete>
              {retenues.length === 0 && (
                <FiltreSansResultat reste={chargees.filter((e) => !e.exemple).length} onEnlever={() => setFiltre('tout')}>{libelleVide}</FiltreSansResultat>
              )}
              {groupesMontres.map(([jour, etapesJour]) => (
                <div key={jour}>
                  {jour === 'exemple'
                    ? (
                      <h3 className="mb-1.5">
                        <span className="inline-flex h-[22px] items-center rounded-full border border-dashed border-muted-foreground px-2.5 text-xs font-semibold text-muted-foreground">Exemple</span>
                      </h3>
                    )
                    : <h3 className="mb-1.5 text-sm font-semibold">{jourTitre(jour)}</h3>}
                  <ul className="space-y-2">
                    {etapesJour.map((etape) => (
                      <Fragment key={etape.id}>
                        <LigneSuivi
                          etape={etape} busyId={busyId} navigate={navigate}
                          showStatut porteAncres={etape.id === etapeAncree}
                          whatsappExemple={etape.id === ligneFaite?.id}
                          readOnly={etape.statut !== 'a_faire'}
                          enAvance={Boolean(etape.due_date) && etape.due_date > today}
                          onFait={(id, payload) => traiter(id, 'fait', payload)}
                          onSauter={(id, note) => traiter(id, 'sauter', note)}
                          onReporter={(id, dueAt) => traiter(id, 'reporter', dueAt)} joursOuvres={donnees?.jours_ouvres}
                      echec={echecs[etape.id]} onReessayer={reessayer}
                          onOuvrirMessage={setMessageEtape}
                          // SUIVI-BLOCAGE — visite planifiée / déplacée / abandonnée,
                          // pièce reçue, réponse écrite sur la fiche : les touches du
                          // LEAD sont relues (SUIVI-RELOAD), jamais toute la période.
                          onVisiteChanged={() => apresEtapeChangee(etape.lead)}
                          onPieceRecue={() => apresEtapeChangee(etape.lead)}
                          onLeadEcrit={() => apresEtapeChangee(etape.lead)}
                          // L5S-139 — sur une étape à faire, « Arrêter » est rangé sous « ⋯ ».
                          pied={!etape.exemple && etape.statut === 'a_faire' ? (
                            <AnnulerArreterControl
                              etape={etape} onAnnuler={annulerTouche} onArreter={arreterCadenceLead}
                            />
                          ) : null}
                          // L5S-280 — « Annuler » d'une étape traitée : dans sa ligne.
                          suiteTraitee={!etape.exemple && etape.statut !== 'a_faire' ? (
                            <AnnulerArreterControl
                              enLigne etape={etape} onAnnuler={annulerTouche} onArreter={arreterCadenceLead}
                            />
                          ) : null}
                        />
                        {etape.exemple && exemple.fiche?.lead === etape.lead && (
                          <RetraitExemple avis={exemple.fiche.avis} onRetirer={retirerExemple} />
                        )}
                      </Fragment>
                    ))}
                  </ul>
                </div>
              ))}
              <SuiteFile reste={retenues.length - montrees.size} onSuite={voirSuite} />
            </div>
            </>
          )}
          {/* L5S-286 — comme au cockpit. Le responsable choisi vaut ici aussi ; un geste relit la section. */}
          {onglet === 'aujourdhui' && !loading && !erreur && (
            <FaitAujourdhui owner={owner} lueA={`${lueA}|${versionControle}`} onAnnuler={annuler} />
          )}
        </CardContent>
      </Card>
      {telephone && enTete && <p className="mt-3 text-xs text-muted-foreground">{enTete}</p>}
      {telephone && <div className="mt-3">{reglages}</div>}

          </div>
        )}
      />

      {/* L5S-134 — sous la file, en pièce blanche. */}
      <Piece as="div" className="cs-bloc mt-4"><MesureCadencePanel /></Piece>

      {/* SUIVI-RELOAD — le clic « Ouvrir WhatsApp » (POST `whatsapp/`) renvoie
          DÉJÀ la touche à jour (`etape` de la forme rendue, RLC3 « message
          ouvert ») : elle est fusionnée, et ce geste — le plus fréquent de la
          journée — ne coûte plus AUCUNE lecture de liste. Sans cette ligne
          (réponse d'une forme inattendue), on retombe sur la relecture du
          lead, jamais sur celle de la période. */}
      <ToucheMessageDialog
        etape={messageEtape}
        open={!!messageEtape}
        onOpenChange={(o) => { if (!o) setMessageEtape(null) }}
        onSent={(id, data) => {
          const leadId = messageEtape?.lead
          setMessageEtape(null)
          if (!fusionnerUneLigne(data?.etape)) rafraichirLead(leadId)
        }}
        // CAD63 — la langue écrite sur la fiche : seules les touches du lead
        // sont relues, la fenêtre reste ouverte.
        onLangueEnregistree={() => rafraichirLead(messageEtape?.lead)}
      />
    </div>
  )

  if (!configCoque) return contenu
  return (
    <CoqueSuivi config={configCoque} titre="Suivi des relances" titreEnH1 lueA={lueA} attente={loading ? 'chargement' : erreur ? 'panne' : null}>{contenu}</CoqueSuivi>
  )
}
