// La mesure de la cadence de l'écran « Suivi des relances »
// (`pages/crm/RelancesSuiviPage.jsx`), en lecture seule.
import { useEffect, useState } from 'react'
import crmApi from '../../../api/crmApi'
import { Card, CardContent, Spinner } from '../../../ui'
import { TableauLignes } from '../../../ui/TableauDefilant'
import { PARCOURS } from './parcours'
import { CANAL_LABELS } from './libellesSuivi'

// CAD100 (moitié écran de CAD87) — canal/jour en clair, mêmes clés que le
// serveur (jamais un vocabulaire inventé ici). `jour_semaine` : 0 = lundi
// (contrat `mesure_cadence.json`).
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
export function MesureCadencePanel() {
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
                  <td className="py-1 pr-2">{CANAL_LABELS[c.canal] ?? c.canal}</td>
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
