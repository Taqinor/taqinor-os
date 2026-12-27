import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { CalendarClock } from 'lucide-react'
import crmApi from '../../api/crmApi'
import {
  Card, CardContent, Badge, Spinner,
  Tabs, TabsList, TabsTrigger,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Button, Input, Checkbox,
} from '../../ui'
import RelanceEtapeRow from '../../features/crm/relances/RelanceEtapeRow'
import ArretCadenceChamps from '../../features/crm/relances/ArretCadenceChamps'
import { PARCOURS } from '../../features/crm/relances/parcours'
import { traiterGesteTouche } from '../../features/crm/relances/refusGeste'
// SUIVI-RELOAD — la fusion des touches servies + la définition « en retard ».
import { estEnRetard, fusionnerLignes } from '../../features/crm/relances/fusionSuivi'
import ToucheMessageDialog from './ToucheMessageDialog'
import RelancesEquipePanel from './RelancesEquipePanel'
import BoutonDeleguerDossiers from '../../features/crm/relances/DelegationDialog'
import { useIsAdminOrResponsable } from '../../hooks/useHasPermission'
import { toastError } from '../../lib/toast'
import { TableauLignes } from '../../ui/TableauDefilant'
import CartePriseEnMain from '../../features/onboarding/priseEnMain/CartePriseEnMain'
import usePriseEnMain, { relirePriseEnMain } from '../../features/onboarding/priseEnMain/usePriseEnMain'
import { useModuleActif } from '../../hooks/useModuleActif'
import useFicheExemple from '../../features/onboarding/priseEnMain/useFicheExemple'
import { MONTRER_EXEMPLE, estTechnicien, reste, useFin } from '../../features/onboarding/priseEnMain/commun'
import { getApiError } from '../../lib/apiError'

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
   être rechargé et partagé. SUIVI-ÉQUIPE : les rôles responsable/admin ont en
   tête de page la « Vue d'équipe » (`RelancesEquipePanel.jsx`).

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
function todayCasa() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date())
}

// Décale une date AAAA-MM-JJ de `delta` jours, en arithmétique de calendrier
// pure (Date.UTC sur les composantes déjà extraites) — jamais une addition de
// millisecondes, qui glisserait d'un jour autour d'un changement d'heure.
function decalerJours(yyyyMmDd, delta) {
  const [y, m, d] = yyyyMmDd.split('-').map(Number)
  // ENF15 : formatage en-CA (AAAA-MM-JJ) ancré UTC — pas de 	oISOString.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d + delta)))
}

// Titre de groupe « lundi 7 septembre » — minuit LOCAL (comme `formatDateFr`
// de `LeadCard.jsx`), jamais UTC, pour ne jamais faire glisser le jour affiché.
function jourTitre(yyyyMmDd) {
  const d = new Date(`${yyyyMmDd}T00:00:00`)
  const semaine = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(d)
  const jour = new Intl.DateTimeFormat('fr-FR', { day: 'numeric' }).format(d)
  const mois = new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(d)
  return `${semaine} ${jour} ${mois}`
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
// tombe aujourd'hui, OU si elle est encore à faire et déjà en retard. Les
// trois autres onglets affichent TOUT ce que le serveur renvoie pour leur
// fenêtre — aucun filtrage supplémentaire.
function visiblesPourOnglet(onglet, results, today) {
  if (onglet !== 'aujourdhui') return results
  return results.filter((e) => e.due_date === today || estEnRetard(e, today))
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
  { cle: 'annulee', label: 'Annulées (moteur)', tone: 'outline', retient: (e) => e.statut === 'annulee' },
]
const CLES_STATUT = new Set(STATUTS_FILTRE.map((s) => s.cle))

/** Les statuts cochés lus dans l'URL (`?statut=a_faire&statut=fait`) ; une
 *  valeur inconnue est ignorée, jamais une erreur. */
function lireStatuts(searchParams) {
  return new Set(searchParams.getAll('statut').filter((v) => CLES_STATUT.has(v)))
}

/** Aucune case cochée = tout ; sinon l'UNION des règles cochées. */
function visiblesPourStatuts(coches, results, today) {
  if (coches.size === 0) return results
  const regles = STATUTS_FILTRE.filter((s) => coches.has(s.cle))
  return results.filter((e) => regles.some((s) => s.retient(e, today)))
}


// CAD100 (moitié écran de CAD87) — canal/jour en clair, mêmes clés que le
// serveur (jamais un vocabulaire inventé ici). `jour_semaine` : 0 = lundi
// (contrat `mesure_cadence.json`).
const CANAL_LABELS_MESURE = {
  appel: 'Appel', whatsapp: 'WhatsApp', email: 'E-mail', visite: 'Visite',
}
const JOURS_SEMAINE_LABELS = [
  'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche',
]
// CAD178 (constat CAD86 : les 4 écrans de cadence n'avaient aucune trace
// d'usage mobile) — libellés FR des deux dimensions du troisième tableau,
// mêmes clés que le serveur (`mesure_cadence.gestes_par_appareil`).
const GESTE_LABELS_MESURE = {
  fait: 'Fait', reporter: 'Reporter', appeler: 'Appeler', whatsapp: 'WhatsApp',
}
const APPAREIL_LABELS_MESURE = {
  mobile: 'Mobile', tablette: 'Tablette', ordinateur: 'Ordinateur',
  inconnu: 'Inconnu',
}

// Un tableau qui défile de côté se rejoint et se fait défiler au clavier (axe).
const defilable = (nom) => ({ tabIndex: 0, role: 'group', 'aria-label': `${nom}, tableau à faire défiler` })

/** CAD100 — les deux tableaux produits par CAD87 (`mesure_cadence`), en
 *  LECTURE SEULE : taux de joint par (touche × canal × heure × jour de
 *  semaine) et signatures par nombre de touches consommées. Rien n'est
 *  recalculé ici — les deux tableaux viennent TELS QUELS de la réponse
 *  serveur. Fenêtre temporelle propre à cette mesure (défaut serveur, 90 j) :
 *  indépendante du sélecteur de période des touches ci-dessus. */
function MesureCadencePanel() {
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState(false)
  const [donnees, setDonnees] = useState(null)

  useEffect(() => {
    let active = true
    // Garde défensive (même motif que `JournalRelance.jsx`) : une suite
    // existante qui mocke `crmApi` sans encore connaître `getMesureCadence`
    // doit se taire, jamais lever une TypeError.
    const requete = typeof crmApi.getMesureCadence === 'function'
      ? crmApi.getMesureCadence()
      : Promise.reject(new Error('getMesureCadence indisponible'))
    requete
      .then((r) => { if (active) setDonnees(r.data) })
      .catch(() => { if (active) setErreur(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  if (loading) {
    return <Card className="mt-3"><CardContent className="pt-4"><Spinner /></CardContent></Card>
  }
  if (erreur || !donnees) {
    return (
      <Card className="mt-3">
        <CardContent className="pt-4">
          <p className="text-sm text-muted-foreground">Mesure de la cadence indisponible pour le moment.</p>
        </CardContent>
      </Card>
    )
  }

  const creneaux = donnees.taux_joint_par_creneau ?? []
  const distribution = donnees.signatures_par_touches_consommees ?? []
  // CAD178 — additif : les 4 gestes clés, par famille d'appareil.
  const gestesAppareil = donnees.gestes_par_appareil ?? []
  // AGR541 — additif : les mêmes mesures découpées par segment (AGR540).
  const parSegment = donnees.par_segment ?? []

  return (
    <>
    <Card className="mt-3" data-testid="mesure-cadence-panel">
      <CardContent className="flex flex-col gap-4 pt-4">
        <section>
          <h3 className="mb-1.5 text-sm font-semibold">
            Taux de joint par touche × heure × jour × canal
          </h3>
          {creneaux.length === 0 ? (
            <p className="text-xs text-muted-foreground">—</p>
          ) : (
            <TableauLignes enveloppe="overflow-x-auto" className="w-full text-xs" data-testid="mesure-taux-joint"
              enveloppeProps={defilable('Taux de joint')}
              tete={(
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-1 pr-2">Touche</th>
                    <th className="py-1 pr-2">Canal</th>
                    <th className="py-1 pr-2">Jour</th>
                    <th className="py-1 pr-2 text-right">Heure</th>
                    <th className="py-1 pr-2 text-right">Closes</th>
                    <th className="py-1 pr-2 text-right">Joints</th>
                    <th className="py-1 text-right">Taux de joint</th>
                  </tr>
                </thead>
              )}>
              {creneaux.map((c) => (
                <tr
                  key={`${c.ordre}-${c.canal}-${c.jour_semaine}-${c.heure}`}
                  className="border-b border-border/50"
                >
                  <td className="py-1 pr-2">{c.ordre}</td>
                  <td className="py-1 pr-2">{CANAL_LABELS_MESURE[c.canal] ?? c.canal}</td>
                  <td className="py-1 pr-2">{JOURS_SEMAINE_LABELS[c.jour_semaine] ?? c.jour_semaine}</td>
                  <td className="py-1 pr-2 text-right tabular-nums">{c.heure}h</td>
                  <td className="py-1 pr-2 text-right tabular-nums">{c.closes}</td>
                  <td className="py-1 pr-2 text-right tabular-nums">{c.joints}</td>
                  <td className="py-1 text-right tabular-nums">
                    {c.taux_joint_pct == null ? '—' : `${c.taux_joint_pct} %`}
                  </td>
                </tr>
              ))}
            </TableauLignes>
          )}
        </section>
        <section>
          <h3 className="mb-1.5 text-sm font-semibold">Signatures par nombre de touches consommées</h3>
          {distribution.length === 0 ? (
            <p className="text-xs text-muted-foreground">—</p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-1 pr-2">Touches consommées</th>
                  <th className="py-1 text-right">Signatures</th>
                </tr>
              </thead>
              <tbody>
                {distribution.map((d) => (
                  <tr key={d.touches} className="border-b border-border/50">
                    <td className="py-1 pr-2">{d.touches}</td>
                    <td className="py-1 text-right tabular-nums">{d.signatures}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        {/* CAD178 (constat CAD86, 24/09/2026) — troisième mesure, JAMAIS
            mélangée aux deux ci-dessus : les 4 gestes clés de la cadence
            (Fait, Reporter, Appeler, WhatsApp), par famille d'appareil.
            Colonne « Appareil » manquante jusqu'ici sur tout l'écran. */}
        <section>
          <h3 className="mb-1.5 text-sm font-semibold">Gestes clés par famille d'appareil</h3>
          {gestesAppareil.length === 0 ? (
            <p className="text-xs text-muted-foreground">—</p>
          ) : (
            <table className="w-full text-xs" data-testid="mesure-gestes-appareil">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-1 pr-2">Geste</th>
                  <th className="py-1 pr-2">Appareil</th>
                  <th className="py-1 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {gestesAppareil.map((g) => (
                  <tr
                    key={`${g.geste}-${g.famille_appareil}`}
                    className="border-b border-border/50"
                  >
                    <td className="py-1 pr-2">{GESTE_LABELS_MESURE[g.geste] ?? g.geste}</td>
                    <td className="py-1 pr-2">
                      {APPAREIL_LABELS_MESURE[g.famille_appareil] ?? g.famille_appareil}
                    </td>
                    <td className="py-1 text-right tabular-nums">{g.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </CardContent>
    </Card>
    {parSegment.length > 0 && <MesureParSegment lignes={parSegment} />}
    </>
  )
}

// AGR541 — libellés des segments de `mesure_cadence.par_segment` (mêmes
// clés que le serveur, `crm.Lead.TypeInstallation` + `non_renseigne`).
const SEGMENT_LABELS_MESURE = {
  residentiel: 'Résidentiel', commercial: 'Commercial', industriel: 'Industriel',
  agricole: 'Agricole', non_renseigne: 'Non renseigné',
}
const AIDE_INCOHERENTS = 'leads non agricoles avec un devis agricole — '
  + 'corriger le type sur la fiche'
const TIRET = '—'

/** Une valeur servie, rendue TELLE QUELLE : `null` → « — », jamais 0 %. */
function valeur(v, suffixe = '') {
  return v == null ? TIRET : `${v}${suffixe}`
}

// CIQ519 — les colonnes que le C&I ajoute (CIQ518) : des COMPTES servis par
// le serveur, rendus tels quels (aucun calcul, aucune couleur). Les libellés
// des raisons sont ceux de la table du parcours (`raisons` de la réponse
// « En attente d'un accord »), jamais une liste retapée ici.
const LIBELLES_RAISON = Object.fromEntries(
  (PARCOURS.modeles?.attente_accord?.raisons ?? []).map((r) => [r.valeur, r.libelle]))
const LIBELLES_CRENEAU = {
  matin: 'Matin', midi: 'Midi', apres_midi: 'Après-midi', soir: 'Soir',
}
const LIBELLES_CANAL_CONVERTI = { email: 'e-mail', appel: 'appel' }

/** « Libellé : n · Libellé : n » d'un objet de comptes servi ; `null` → « — ». */
function comptes(objet, libelles, { sansZero = false } = {}) {
  if (objet == null || typeof objet !== 'object') return TIRET
  const morceaux = Object.entries(objet)
    .filter(([, n]) => !(sansZero && !n))
    .map(([cle, n]) => `${libelles[cle] ?? cle} : ${n}`)
  return morceaux.length ? morceaux.join(' · ') : TIRET
}

/** La liste servie des délais (jours), telle quelle ; `null` ou vide → « — ». */
function listeJours(liste) {
  return Array.isArray(liste) && liste.length ? liste.join(' · ') : TIRET
}

/** AGR541 — le tableau « Par segment » (AGR540), en LECTURE SEULE : une
 *  ligne par segment, les valeurs du serveur telles quelles, aucun calcul,
 *  aucune couleur de jugement. */
function MesureParSegment({ lignes }) {
  return (
    <Card className="mt-3" data-testid="mesure-par-segment">
      <CardContent className="flex flex-col gap-2 pt-4">
        <h3 className="text-sm font-semibold">Par segment</h3>
        <TableauLignes enveloppe="overflow-x-auto" className="w-full text-xs"
          enveloppeProps={defilable('Par segment')}
          tete={(
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="py-1 pr-2">Segment</th>
                <th className="py-1 pr-2 text-right">Leads</th>
                <th className="py-1 pr-2 text-right">Devis envoyés</th>
                <th className="py-1 pr-2 text-right">Délai médian 1er devis (j)</th>
                <th className="py-1 pr-2 text-right">Délai médian signature (j)</th>
                <th className="py-1 pr-2 text-right">Signatures</th>
                <th className="py-1 pr-2">Signatures par mois</th>
                <th className="py-1 pr-2 text-right">Taux froid</th>
                <th className="py-1 pr-2 text-right">Taux de joint</th>
                <th className="py-1 pr-2 text-right">En attente d’un accord</th>
                <th className="py-1 pr-2">Dossiers de subvention</th>
                <th className="py-1 pr-2 text-right" title={AIDE_INCOHERENTS}>Incohérents</th>
                <th className="py-1 pr-2">Attentes par raison</th>
                <th className="py-1 pr-2">Touches converties (e-mail / appel)</th>
                <th className="py-1 pr-2">Joints par créneau</th>
                <th className="py-1">Délais devis → signature (jours)</th>
              </tr>
            </thead>
          )}>
          {lignes.map((l) => {
            const parMois = Array.isArray(l.signatures_par_mois)
              ? l.signatures_par_mois : []
            const dossiers = Object.entries(l.dossiers_subvention || {})
            return (
              <tr
                key={l.segment} className="border-b border-border/50"
                data-testid={`mesure-segment-${l.segment}`}
              >
                <td className="py-1 pr-2">{SEGMENT_LABELS_MESURE[l.segment] ?? l.segment}</td>
                <td className="py-1 pr-2 text-right tabular-nums">{valeur(l.nb_leads)}</td>
                <td className="py-1 pr-2 text-right tabular-nums">{valeur(l.devis_envoyes)}</td>
                <td className="py-1 pr-2 text-right tabular-nums">
                  {valeur(l.delai_median_premier_devis_jours)}
                </td>
                <td className="py-1 pr-2 text-right tabular-nums">
                  {valeur(l.delai_median_signature_jours)}
                </td>
                <td className="py-1 pr-2 text-right tabular-nums">{valeur(l.signatures)}</td>
                <td className="py-1 pr-2">
                  {parMois.length === 0 ? TIRET
                    : parMois.map((m) => `${m.mois} : ${m.signatures}`).join(' · ')}
                </td>
                <td className="py-1 pr-2 text-right tabular-nums">{valeur(l.taux_froid_pct, ' %')}</td>
                <td className="py-1 pr-2 text-right tabular-nums">{valeur(l.taux_joint_pct, ' %')}</td>
                <td className="py-1 pr-2 text-right tabular-nums">{valeur(l.en_attente_accord)}</td>
                <td className="py-1 pr-2">
                  {dossiers.length === 0 ? TIRET
                    : dossiers.map(([etat, n]) => `${etat} : ${n}`).join(' · ')}
                </td>
                <td className="py-1 pr-2 text-right tabular-nums">{valeur(l.incoherents)}</td>
                <td className="py-1 pr-2" data-testid="mesure-attentes-par-raison">
                  {comptes(l.attente_accord_par_raison, LIBELLES_RAISON, { sansZero: true })}
                </td>
                <td className="py-1 pr-2" data-testid="mesure-touches-converties">
                  {comptes(l.touches_converties, LIBELLES_CANAL_CONVERTI)}
                </td>
                <td className="py-1 pr-2" data-testid="mesure-joints-par-creneau">
                  {comptes(l.joints_par_creneau, LIBELLES_CRENEAU)}
                </td>
                <td className="py-1" data-testid="mesure-delais-signature">
                  {listeJours(l.delais_signature_jours)}
                </td>
              </tr>
            )
          })}
        </TableauLignes>
        <p className="text-xs text-muted-foreground" data-testid="aide-incoherents">
          Incohérents : {AIDE_INCOHERENTS}.
        </p>
      </CardContent>
    </Card>
  )
}

// CAD50 — « Annuler » (retour arrière 24h, `crmApi.annulerRelanceEtape`) et
// « Arrêter la cadence » (motif obligatoire, `crmApi.arreterCadence` — même
// contrat que `SectionPipeline.jsx RelanceCadenceControls`) directement sur
// la ligne : les deux actions n'existaient jusqu'ici que sur la fiche du
// lead (`apps/crm/services.py annuler_touche_relance` porte déjà la fenêtre
// 24h, refus motivé au-delà). Contrairement au Cockpit
// (`RelancesDuJourWidget.jsx`), cet écran sert TOUS les statuts
// (`relance_etapes_periode`) : une touche fait/sautée récente est déjà dans
// `donnees.results`, aucun suivi local séparé n'est nécessaire ici. Rendu en
// `<li>` SIBLING de `RelanceEtapeRow` (jamais à l'intérieur — composant
// possédé par une autre lane) via un `Fragment` keyé.
function estAnnulable(etape) {
  if (!etape.traite_le) return false
  if (etape.statut !== 'fait' && etape.statut !== 'sautee') return false
  return Date.now() - new Date(etape.traite_le).getTime() < 24 * 3600 * 1000
}

function AnnulerArreterControl({ etape, onAnnuler, onArreter }) {
  const [ouvert, setOuvert] = useState(false)
  const [motif, setMotif] = useState('')
  const [busy, setBusy] = useState(false)
  const annulable = estAnnulable(etape)
  const arretable = etape.statut === 'a_faire'
  if (!annulable && !arretable) return null

  const annuler = async () => {
    setBusy(true)
    try {
      await onAnnuler(etape.id)
    } finally {
      setBusy(false)
    }
  }

  const confirmerArret = async () => {
    const m = motif.trim()
    if (!m) return
    setBusy(true)
    try {
      const ok = await onArreter(etape.lead, m)
      if (ok) { setOuvert(false); setMotif('') }
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="flex flex-wrap items-center gap-1.5 pb-1 pl-1" data-testid="cad50-controls">
      {annulable && (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={annuler}>
          Annuler
        </Button>
      )}
      {arretable && (
        <ArretCadenceChamps
          ouvert={ouvert} motif={motif} busy={busy}
          onOuvrir={() => setOuvert(true)}
          onFermer={() => { setOuvert(false); setMotif('') }}
          onMotif={setMotif} onConfirmer={confirmerArret}
        />
      )}
    </li>
  )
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

export default function RelancesSuiviPage() {
  const navigate = useNavigate()
  const isResponsableOuAdmin = useIsAdminOrResponsable()
  const currentUserId = useSelector((s) => s.auth.user?.id)
  const prenom = useSelector((s) => s.auth.user?.first_name)
  // PEM28 — `null` sans accord, ou fonction éteinte (aucune lecture) : l'écran reste alors exactement le même.
  const priseEnMain = usePriseEnMain(useModuleActif('prise_en_main') ? undefined : null, 'ouvrir_file_du_jour')
  const [carteFermee, setCarteFermee] = useState(false)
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
  const [donnees, setDonnees] = useState(null)
  const [busyId, setBusyId] = useState(null)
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
  const choisirOwnerDepuisBarre = (id) => setOwnerFiltre(id ? String(id) : 'tous')

  const today = useMemo(() => todayCasa(), [])
  const owner = ownerFiltre === 'moi'
    ? currentUserId
    : (ownerFiltre === 'tous' ? '' : ownerFiltre)
  // « Déléguer » agit sur le responsable précisément choisi (rôles responsable/
  // admin) ; « Moi » et « Toute l'équipe » = mes propres dossiers.
  const deDelegation = /^\d+$/.test(String(owner)) && String(owner) !== String(currentUserId)
    ? Number(owner) : null
  const deNomDelegation = deDelegation
    ? (users.find((u) => String(u.id) === String(deDelegation))?.username ?? '')
    : ''
  // La fenêtre SERVEUR de l'onglet courant : celle qui est demandée, et celle
  // que `resume` compte (lue aussi par `fusionnerLignes`).
  const bornes = useMemo(() => bornesOnglet(onglet, today), [onglet, today])

  // SUIVI-BLOCAGE — `enPlace` : relecture SANS spinner après un geste (Fait,
  // Sauter, Reporter, visite…). Avant, chaque geste remplaçait toute la carte
  // par un spinner : les lignes étaient démontées et toute fenêtre ouverte
  // (planification de la visite) disparaissait avec elles. Le spinner ne vaut
  // que pour un onglet ou un filtre qui change.
  const charger = ({ enPlace = false } = {}) => {
    let active = true
    const { date_debut, date_fin } = bornes
    // setState différé au prochain microtask (jamais synchrone dans l'effet) —
    // évite react-hooks/set-state-in-effect, même patron que
    // `RelancesDuJourWidget.jsx`/`KpiRelancesPanel.jsx`.
    queueMicrotask(() => { if (active) { if (!enPlace) setLoading(true); setErreur(false) } })
    const params = { date_debut, date_fin }
    if (owner) params.owner = owner
    crmApi.getRelanceEtapesSuivi(params)
      .then((r) => { if (active) { setDonnees(r.data); setPasAJour(false) } })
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
        if (!active) return
        if (enPlace) setPasAJour(true); else setErreur(true)
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }

  useEffect(() => charger(),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `charger` recrée une fermeture à chaque rendu (owner/today/onglet la referment déjà) ; l'ajouter provoquerait un rechargement à chaque frappe sans rien changer aux dépendances réelles. (D-ENF22)
    [onglet, owner, today])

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
      ? fusionnerLignes(prev, new Set([ligne.id]), [ligne], bornes, today)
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
            prev, ids, servies.filter((e) => e.lead === leadId), bornes, today)
        })
      })
      .catch(() => setPasAJour(true))
  }

  // CKP4 / SUIVI-REFUS — voir `traiterGesteTouche` (`features/crm/relances/
  // refusGeste.js`) : un refus NOMMÉ (400/409 `erreurs`/`detail`, 403 rôle)
  // s'affiche sous le geste, le toast ne reste que pour réseau/5xx.
  const traiter = (id, action, payload) => {
    const leadId = leadDeLaTouche(id)
    return traiterGesteTouche({
      action, id, payload, setBusyId,
      // SUIVI-RELOAD — la touche d'abord (depuis la réponse du geste, donc
      // sans attendre le réseau), puis les touches sœurs du lead.
      surSucces: (res) => {
        fusionnerUneLigne(res?.data)
        rafraichirLead(leadId)
      },
    })
  }

  // CAD50 — retour arrière (24h, refus motivé du serveur au-delà). La touche
  // redevenue `a_faire` est reprise de la réponse, puis du lead.
  const annulerTouche = async (id) => {
    const leadId = leadDeLaTouche(id)
    try {
      const res = await crmApi.annulerRelanceEtape(id)
      fusionnerUneLigne(res?.data)
      await rafraichirLead(leadId)
    } catch {
      toastError('Annulation impossible pour le moment.')
    }
  }

  // CAD50 — motif OBLIGATOIRE (même contrat que `SectionPipeline.jsx`).
  // Renvoie `true`/`false` (jamais un throw non capturé) : le contrôle
  // referme SEULEMENT sur succès.
  const arreterCadenceLead = async (leadId, motif) => {
    try {
      await crmApi.arreterCadence(leadId, { motif })
      // Un arrêt annule PLUSIEURS touches du lead : c'est le lead qu'on relit.
      await rafraichirLead(leadId)
      return true
    } catch {
      toastError('Arrêt de la cadence impossible pour le moment.')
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
      ? visiblesPourStatuts(statutsCoches, visiblesPourOnglet(onglet, donnees.results, today), today)
      : []
    const map = new Map()
    // PEM28 — la fiche d'exemple (`exemple`, PEM21) passe devant les jours.
    for (const etape of [...lignes].sort((a, b) => Number(Boolean(b.exemple)) - Number(Boolean(a.exemple)))) {
      const cle = etape.exemple ? 'exemple' : etape.due_date
      if (!map.has(cle)) map.set(cle, [])
      map.get(cle).push(etape)
    }
    return [...map.entries()]
  }, [donnees, onglet, today, statutsCoches])

  const resume = donnees?.resume ?? {
    a_faire: 0, en_retard: 0, fait: 0, sautee: 0, annulee: 0,
  }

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
    const aFaire = visiblesPourOnglet(onglet, donnees.results, today).filter((e) => e.statut === 'a_faire')
    const n = new Set(aFaire.filter((e) => !e.exemple).map((e) => e.lead)).size
    enTete = `${n} ${n > 1 ? 'leads' : 'lead'} dans votre file${aFaire.some((e) => e.exemple) ? ', plus votre fiche d’exemple' : ''}.`
  }

  return (
    <div className={carte ? 'page xl:relative xl:!max-w-[1616px] xl:min-h-[calc(100dvh-7rem)] xl:pr-[416px]' : 'page'}>
      <div className="lp-controlbar crm-controlbar mb-3">
        <h1 className="lp-cb-title flex items-center gap-2">
          <CalendarClock className="h-5 w-5" aria-hidden="true" />
          Suivi des relances
        </h1>
        {isResponsableOuAdmin && (
          <Select value={ownerFiltre} onValueChange={setOwnerFiltre}>
            <SelectTrigger className="w-48" aria-label="Responsable"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="moi">Moi</SelectItem>
              <SelectItem value="tous">Toute l&apos;équipe</SelectItem>
              {users.map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>{u.username}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {/* 17/11/2026 — confier ces dossiers à un collègue (droit crm_reassign,
            testé par le bouton) ; avec un responsable précis choisi, il agit
            sur SES dossiers (`de`), sinon sur les miens. */}
        <BoutonDeleguerDossiers
          de={deDelegation} deNom={deNomDelegation}
          onDone={() => charger({ enPlace: true })}
        />
      </div>

      {enTete && <p className="mb-3 text-sm text-muted-foreground">{enTete}</p>}

      {/* PEM28 — à droite de la file sur grand écran (maquette `Main`). */}
      {carte && (
        <div className="mb-3 xl:absolute xl:bottom-0 xl:right-0 xl:top-0 xl:mb-0 xl:w-[400px]">
          <div className="xl:sticky xl:top-0 xl:h-[calc(100dvh-7rem)]">
            <CartePriseEnMain prenom={prenom} donnees={priseEnMain} ligne={Boolean(ligneFaite) || ouvertes.some((e) => e.id === etapeAncree && joignable(e))}
              onFermer={() => { fermerPriseEnMain(currentUserId); setCarteFermee(true) }} />
          </div>
        </div>
      )}

      {/* SUIVI-ÉQUIPE — la vue d'équipe des responsables, AVANT la file ; elle
          suit le sélecteur Responsable ci-dessus (tuiles, frise) et sert la
          barre de TOUS les commerciaux quel qu'il soit. */}
      {isResponsableOuAdmin && (
        <RelancesEquipePanel owner={owner} onChoisirOwner={choisirOwnerDepuisBarre} />
      )}

      <Tabs value={onglet} onValueChange={setOnglet}>
        <TabsList>
          {ONGLETS.map((o) => (
            <TabsTrigger key={o.value} value={o.value} aria-controls="suivi-liste">{o.label}</TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* SUIVI-FILTRE — les compteurs du serveur (`resume`, jamais recomptés)
          sont aussi les cases du filtre d'écran. */}
      <div
        className="mt-3 flex flex-wrap items-center gap-2" role="group"
        aria-label="Filtrer par statut" data-testid="relances-suivi-resume"
      >
        <span className="text-xs text-muted-foreground">Afficher :</span>
        {STATUTS_FILTRE.map((f) => {
          const id = `statut-filtre-${f.cle}`
          return (
            <label key={f.cle} htmlFor={id} className="inline-flex cursor-pointer select-none items-center gap-1.5">
              <Checkbox
                id={id} aria-label={f.label} checked={statutsCoches.has(f.cle)}
                onCheckedChange={(v) => basculerStatut(f.cle, v === true)}
              />
              <Badge tone={f.tone}>{f.label} : {resume[f.cle] ?? 0}</Badge>
            </label>
          )
        })}
        {statutsCoches.size > 0 && (
          <Button type="button" size="sm" variant="ghost" onClick={effacerStatuts}>
            Tout afficher
          </Button>
        )}
      </div>

      {exempleRetire && (
        <p role="status" className="mt-3 text-sm font-medium">Votre fiche d’exemple est retirée</p>
      )}

      {/* `suivi-liste` = le panneau commun que désignent les onglets (axe). */}
      <Card className="mt-3" data-aide="geste-ouvrir-file-du-jour" id="suivi-liste" role="tabpanel" aria-label="Touches de la période">
        <CardContent className="pt-4">
          {/* SUIVI-RELOAD — le serveur n'a pas répondu, mais les touches
              affichées restent : on le DIT au lieu de vider l'écran, et on
              offre de réessayer. « Réessayer » relit la période en place. */}
          {pasAJour && !erreur && (
            <div
              className="mb-3 flex flex-wrap items-center gap-2"
              role="status" data-testid="suivi-pas-a-jour"
            >
              <span className="text-sm text-muted-foreground">
                Liste non rafraîchie — le serveur n’a pas répondu. Les touches
                affichées datent du dernier chargement réussi ; vos gestes
                enregistrés, eux, sont bien partis.
              </span>
              <Button
                type="button" size="sm" variant="outline"
                onClick={() => charger({ enPlace: true })}
              >
                Réessayer
              </Button>
            </div>
          )}
          {loading ? (
            <Spinner />
          ) : erreur ? (
            <p className="text-sm text-muted-foreground">Indisponible pour le moment.</p>
          ) : groupes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune touche sur cette période.</p>
          ) : (
            <div className="flex flex-col gap-4" data-aide-tete>
              {groupes.map(([jour, etapesJour]) => (
                <div key={jour}>
                  {jour === 'exemple'
                    ? (
                      <h3 className="mb-1.5">
                        <span className="inline-flex h-[22px] items-center rounded-full border border-dashed border-muted-foreground px-2.5 text-xs font-semibold text-muted-foreground">Exemple</span>
                      </h3>
                    )
                    : <h3 className="mb-1.5 text-sm font-semibold capitalize">{jourTitre(jour)}</h3>}
                  <ul className="space-y-2">
                    {etapesJour.map((etape) => (
                      <Fragment key={etape.id}>
                        <RelanceEtapeRow
                          etape={etape} busyId={busyId} navigate={navigate}
                          showStatut porteAncres={etape.id === etapeAncree}
                          whatsappExemple={etape.id === ligneFaite?.id}
                          readOnly={etape.statut !== 'a_faire'}
                          enAvance={Boolean(etape.due_date) && etape.due_date > today}
                          onFait={(id, payload) => traiter(id, 'fait', payload)}
                          onSauter={(id, note) => traiter(id, 'sauter', note)}
                          onReporter={(id, dueAt) => traiter(id, 'reporter', dueAt)}
                          onOuvrirMessage={setMessageEtape}
                          // SUIVI-BLOCAGE — visite planifiée / déplacée / abandonnée,
                          // pièce reçue, réponse écrite sur la fiche : les touches du
                          // LEAD sont relues (SUIVI-RELOAD), jamais toute la période.
                          onVisiteChanged={() => rafraichirLead(etape.lead)}
                          onPieceRecue={() => rafraichirLead(etape.lead)}
                          onLeadEcrit={() => rafraichirLead(etape.lead)}
                        />
                        {etape.exemple ? (
                          exemple.fiche?.lead === etape.lead && (
                            <RetraitExemple avis={exemple.fiche.avis} onRetirer={retirerExemple} />
                          )
                        ) : (
                          <AnnulerArreterControl
                            etape={etape} onAnnuler={annulerTouche} onArreter={arreterCadenceLead}
                          />
                        )}
                      </Fragment>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <MesureCadencePanel />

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
      />
    </div>
  )
}
