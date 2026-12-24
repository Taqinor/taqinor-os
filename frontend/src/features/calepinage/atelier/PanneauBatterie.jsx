import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import calepinageApi from '../../../api/calepinageApi'
import useResource from '../../../hooks/useResource'
import { StateBlock } from '../../../components/StateBlock'
import { formatNumber, formatPercent } from '../../../lib/format'
import { Button, Card, Checkbox, Input, Label, Spinner, Stat } from '../../../ui'
import { AvisConflit } from '../electrique/AvisSaisies'
import { refusParChamp } from '../electrique/entreeElectrique'
import { useEcritureElectrique } from '../electrique/useEcritureElectrique'
import { BoutonCalculer } from '../production/PanneauProduction'
import { CHAMPS_BATTERIE, STRATEGIES, avertissementsDeclaration, bandeauRefus, corpsDeclaration, refusLocalDeFenetres, depuisEntree, garderMasques, refusEnMots } from './PanneauBatterie.helpers'
import { MotifAbsence } from '../MotifAbsence'
import SemaineBatterie from './SemaineBatterie'
import Pourquoi from '../commun/Pourquoi'
import SecoursBatterie from './SecoursBatterie'
import { amenerDansLaVue } from './ouvrirChamp'
import ModeExpertBatterie from './ModeExpertBatterie'
import FaitsBatterie from './FaitsBatterie'
import SeuilsHorsReseau from './SeuilsHorsReseau'
import GroupeAppoint, { LectureGroupe } from './GroupeAppoint'
import { FenetresBatterie, ReglagesPointe } from './FenetresBatterie'
import useExpertParUrl from '../production/useExpertParUrl'
import ZoneEcriture from '../commun/ZoneEcriture'

/* ============================================================================
   CALX14 — LE PANNEAU « BATTERIE », ET CE QUE LA CHAÎNE CALCULE DEVIENT ENFIN
   VISIBLE.
   ----------------------------------------------------------------------------
   Constat : `services/batterie.py::simuler_batterie` (dispatch horaire, quatre
   stratégies) et `specs_batterie` n'avaient AUCUN appelant hors la chaîne de
   simulation elle-même (CALX188 écrit `resultat['batterie']`, CALX191
   `resultat['hors_reseau']`) — et rien côté navigateur ne les affichait.
   Parité OpenSolar (dispatch horaire de batterie) et PV*SOL (commande horaire
   réglable) :
   https://support.opensolar.com/hc/en-us/articles/12382460685455
   https://help.valentin-software.com/pvsol/en/pages/battery-system/timed-control/

   AUCUN CALCUL CÔTÉ ÉCRAN. Chaque grandeur affichée est EXACTEMENT celle que
   `GET resultat/` (CALX70) sert sous `batterie`/`hors_reseau` — ce panneau ne
   fait que la mettre en forme.

   TROIS ÉTATS DISTINCTS DU BLOC `batterie` (et, séparément, `hors_reseau`) —
   jamais confondus :
     1. `data.batterie === null` — LA SIMULATION ENTIÈRE n'a jamais tourné ou
        est PÉRIMÉE (CALX70) : le bandeau partagé (non-simulé / périmé) porte
        déjà le motif, ce panneau n'affiche alors aucun chiffre.
     2. `{groupes: [], total: null, motif_absence: "<texte nommé>"}` — la
        simulation A tourné mais CE bloc précis est OMIS (aucune fiche
        batterie déclarée, aucune stratégie choisie, un paramètre de stratégie
        manquant — seuil, réserve, heures de décalage — ou, pour
        `hors_reseau`, un calepinage simplement RACCORDÉ au réseau, cas le
        plus fréquent). Le panneau affiche ALORS le `motif_absence` du
        serveur, textuel, et AUCUN chiffre (Done).
     3. Le bloc porte un `total` (et, pour `hors_reseau`, des grandeurs non
        nulles) : la simulation a produit un résultat, affiché tel quel.

   PAS DE STRATÉGIE PAR DÉFAUT (décision fondateur, D-CALX 7) : la stratégie, les
   packs, le couplage, les seuils et le mode hors réseau se DÉCLARENT dans
   l'entrée électrique du calepinage (ACAL167 : `POST entree-electrique/`
   {batterie, hors_reseau}, relue par `GET entree-electrique/`), lue ensuite
   par la simulation. Rien n'est supposé : un champ laissé vide reste « non
   saisi », le serveur refuse une forme invalide EN NOMMANT le champ, et le
   produit comme les packs prennent par défaut la ligne batterie du devis lié.
   Le geste suivant est de RELANCER la simulation (`POST simuler/`,
   `forcer: true`) — jamais un chiffre calculé côté écran.
   ========================================================================== */

const MOIS = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
]

const STRATEGIE_LABELS = {
  autoconso: 'Autoconsommation',
  peak_shaving: 'Effacement de pointe',
  backup: 'Secours (backup)',
  decalage: 'Décalage horaire',
  plafond_injection: 'Plafond d’injection',
  heures_tarif: 'Heures du tarif',
}

const libelleStrategie = (s) => (s ? (STRATEGIE_LABELS[s] || s) : null)

function nonCalculee(valeur, rendu) {
  return valeur === null || valeur === undefined ? 'non calculée' : rendu(valeur)
}

const kwh = (v) => nonCalculee(v, (x) => `${formatNumber(x, { decimals: 0 })} kWh`)
const capaciteKwh = (v) => nonCalculee(v, (x) => `${formatNumber(x)} kWh`)
const heuresFmt = (v) => nonCalculee(v, (x) => `${formatNumber(x, { decimals: 0 })} h`)
const pourcent01 = (v) => nonCalculee(v, (x) => formatPercent(x * 100, { decimals: 1 }))
const pourcentBrut = (v) => nonCalculee(v, (x) => formatPercent(x, { decimals: 1 }))
const libelleMois = (m) => (m === null || m === undefined ? 'non calculé' : (MOIS[m - 1] || String(m)))

/* ACAL875 — chaque tuile porte son « ? » (`Pourquoi`) ; clé littérale `cle="…"` (garde). */

/* CALX48 — le même bandeau de péremption : `simulation_perimee` (CALX70)
   remplace tous les blocs par `null`, jamais un chiffre trompeur. */
function BandeauPerime({ motif }) {
  const texte = motif
    || 'Simulation périmée : le document ou un réglage de la société a changé depuis le dernier calcul.'
  return (
    <div
      className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm"
      data-testid="calx14-perime"
      role="status"
    >
      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
      <span>{texte}</span>
    </div>
  )
}

function BandeauNonSimule({ avertissements }) {
  const raison = avertissements?.[0]
    || 'Calepinage non simulé : aucune valeur de batterie n\'a encore été calculée.'
  return (
    <div
      className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm"
      data-testid="calx14-non-simule"
    >
      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
      <span>{raison}</span>
    </div>
  )
}


const VOCABULAIRE = {
  libelles: {
    'batterie.produit': 'Batterie',
    'batterie.strategie': 'Stratégie',
    'batterie.couplage': 'Couplage',
    'hors_reseau.jours_autonomie': 'Jours d’autonomie',
    ...Object.fromEntries(CHAMPS_BATTERIE.map((c) => [`batterie.${c.cle}`, c.libelle])),
  },
  mots: { ac: 'AC', dc: 'DC', ...Object.fromEntries(STRATEGIES.map((s) => [s, libelleStrategie(s)])) },
}

function DeclarationBatterie({ id, lectureSeule, onRelancer, reserve = null, secours = null, stock = null }) {
  const [entree, setEntree] = useState(null)
  const [servi, setServi] = useState(null) // ACAL1668 — la réponse entière : `candidats`, `materiel`
  const [etat, setEtat] = useState(null)
  const [erreurs, setErreurs] = useState({})
  const [message, setMessage] = useState(null)
  const expert = useExpertParUrl()

  const [avertissements, setAvertissements] = useState([])
  const [echecLecture, setEchecLecture] = useState(false)

  const lire = useCallback((garder = null) => Promise.resolve(calepinageApi.calepinages.entreeElectrique(id))
    .then((res) => {
      const lue = res?.data?.entree ?? {}
      setEchecLecture(false)
      setEntree(lue)
      setServi(res?.data ?? {})
      setAvertissements(avertissementsDeclaration(res)) // ACAL1667 — l'avertissement servi se relit à la réouverture
      setEtat(garderMasques(depuisEntree(lue), garder)) // ACAL1666 — les champs masqués survivent à la relecture
    })
    .catch(() => setEchecLecture(true)), [id])

  useEffect(() => { lire() }, [lire]) // lecture au montage / changement de calepinage
  const { ecrire, enCours, conflits, garder, recharger } = useEcritureElectrique(id, { relire: () => lire(), vocabulaire: VOCABULAIRE })

  // R41-27 — un enregistrement refusé : le bandeau de synthèse est amené en vue (même défilement que `?champ=`) et reçoit le focus.
  const bandeau = useRef(null)
  useEffect(() => {
    if (!erreurs.declaration || !bandeau.current) return
    amenerDansLaVue(bandeau.current, 'center')
    bandeau.current.focus?.({ preventScroll: true })
  }, [erreurs])

  // Lot 69 — déclaration jamais lue : jamais un formulaire vide à la place de ce qui est enregistré.
  if (!etat) {
    return echecLecture
      ? <StateBlock error="La déclaration de la batterie n’a pas pu être lue." onRetry={() => lire()} />
      : null
  }
  const poser = (cle, valeur) => setEtat((s) => ({ ...s, [cle]: valeur }))

  const enregistrer = (relancer) => (evenement) => {
    evenement.preventDefault()
    setErreurs({})
    setMessage(null)
    setAvertissements([])
    const local = refusLocalDeFenetres(etat)
    if (Object.keys(local).length) {
      setErreurs({ ...local, declaration: bandeauRefus(local) })
      return
    }
    ecrire({
      corps: corpsDeclaration(etat, entree),
      depart: corpsDeclaration(depuisEntree(entree), entree),
      lecture: servi,
      config: { suppressErrorToast: true },
      apres: (reponse) => lire(etat).then(() => {
        setAvertissements(avertissementsDeclaration(reponse))
        setMessage('Déclaration enregistrée.')
        if (relancer) onRelancer?.()
      }),
      refus: (err, phrase) => {
        const parChamp = refusParChamp(err?.response?.data)
        setErreurs(Object.keys(parChamp).length ? { ...refusEnMots(parChamp, etat), declaration: bandeauRefus(parChamp, etat) } : { declaration: phrase ?? 'Déclaration non enregistrée : le serveur n’a pas accepté la saisie.' })
      },
    })
  }

  const erreur = (cle) => erreurs[`batterie.${cle}`]
  // ACAL1668 — la liste du comparateur quand la simulation est fraîche ; sinon le catalogue servi par la MÊME
  // lecture (`GET entree-electrique/`, `candidats.batteries`) : choisir ne demande pas de simulation. La batterie
  // ENREGISTRÉE reste toujours proposée (sa désignation résolue par le serveur), même absente des deux listes.
  const catalogue = servi?.candidats?.batteries
  const produits = stock?.length > 0
    ? stock.map((s) => [String(s.produit), `${s.libelle} — ${formatNumber(s.capacite_utile_kwh)} kWh utiles`])
    : (catalogue ?? []).map((c) => [String(c.id), c.marque ? `${c.libelle} (${c.marque})` : c.libelle])
  const enregistre = entree?.batterie?.produit == null ? '' : String(entree.batterie.produit)
  if (enregistre && !produits.some(([v]) => v === enregistre)) {
    const resolue = servi?.materiel?.batterie
    produits.push([enregistre, String(resolue?.produit_id) === enregistre && resolue.designation
      ? resolue.designation : `Batterie enregistrée (produit n° ${enregistre})`])
  }
  const sansChoix = servi?.candidats?.batterie_du_devis ? 'Ligne batterie du devis lié' : '— aucune batterie choisie —'
  const champ = (cle, libelle, valeur, onChange, type = 'text', refus = erreur(cle), grise = false) => (
    <div key={cle} className="flex flex-col gap-1">
      <Label htmlFor={`acal167-${cle}`}>{libelle}</Label>
      <Input
        id={`acal167-${cle}`}
        type={type}
        step={type === 'number' ? 'any' : undefined}
        invalid={Boolean(refus)}
        disabled={grise}
        className="min-h-11"
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
      />
      {grise ? <p className="text-xs text-muted-foreground">Remplacée par les appareils</p> : null}
      {refus ? <p className="text-xs text-destructive" data-testid={`acal167-erreur-${cle}`}>{refus}</p> : null}
    </div>
  )
  const liste = (cle, libelle, valeur, options, refus, vide = '— non choisi —') => (
    <div key={cle} className="flex flex-col gap-1">
      <Label htmlFor={`acal167-${cle}`}>{libelle}</Label>
      <select
        id={`acal167-${cle}`}
        value={valeur}
        onChange={(e) => poser(cle, e.target.value)}
        aria-invalid={refus ? 'true' : undefined}
        className="h-[var(--control-h)] min-h-11 w-full rounded-md border border-input bg-card px-2 text-sm text-foreground"
      >
        <option value="">{vide}</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {refus ? <p className="text-xs text-destructive" data-testid={`acal167-erreur-${cle}`}>{refus}</p> : null}
    </div>
  )

  return (
    <ZoneEcriture>
    <form
      className="flex flex-col gap-3 border-b border-border/60 pb-4"
      onSubmit={enregistrer(false)}
      data-testid="acal167-declaration"
    >
      <h3 className="text-sm font-semibold">Déclarer la batterie</h3>
      {echecLecture
        ? <StateBlock error="Déclaration pas à jour : la relecture a échoué." onRetry={() => lire(etat)} />
        : null}
      <p className="text-xs text-muted-foreground">
        Aucune stratégie n’est choisie à votre place : sans elle, le bloc batterie est omis et le dit.
        {/* R100 F2 — seulement quand un devis porte une ligne batterie (`candidats.batterie_du_devis`). */}
        {servi?.candidats?.batterie_du_devis
          ? ' Le produit et le nombre de packs reprennent la ligne batterie du devis lié.' : null}
      </p>
      {erreurs.declaration
        ? <p ref={bandeau} tabIndex={-1} role="alert" className="text-sm text-destructive outline-none" data-testid="acal167-bandeau">{erreurs.declaration}</p>
        : null}
      <fieldset className="contents" disabled={lectureSeule}>
      <div className="grid gap-3 sm:grid-cols-2">
        {produits.length > 0 && liste('produit', 'Batterie du stock', etat.produit, produits, erreur('produit'), sansChoix)}
        {produits.length === 0 && Array.isArray(catalogue) && (
          <p className="text-xs text-muted-foreground" data-testid="acal1668-catalogue-vide">
            Aucune batterie dans le catalogue de la société : seul le nombre de packs se déclare ici.
          </p>
        )}
        {liste('strategie', 'Stratégie', etat.strategie, STRATEGIES.map((v) => [v, libelleStrategie(v)]), erreur('strategie'))}
        {liste('couplage', 'Couplage', etat.couplage, [['ac', 'AC'], ['dc', 'DC']], erreur('couplage'))}
        {CHAMPS_BATTERIE.map((c) => champ(
          c.cle, c.libelle, etat[c.cle], (v) => poser(c.cle, v), c.genre === 'nombre' ? 'number' : 'text',
          erreur(c.cle), c.cle === 'reserve_backup_kwh' && etat.strategie === 'backup' && etat.appareils.length > 0))}
      </div>
      {expert && etat.strategie === 'decalage' && (
        <FenetresBatterie fenetres={etat.fenetres} erreurs={erreurs} onChange={(v) => poser('fenetres', v)} />
      )}
      {expert && etat.strategie === 'peak_shaving' && (
        <ReglagesPointe
          part={etat.part_effacable_pct}
          plafond={etat.plafond_effacable_kw}
          erreurs={erreurs}
          onPart={(v) => poser('part_effacable_pct', v)}
          onPlafond={(v) => poser('plafond_effacable_kw', v)}
        />
      )}
      {etat.strategie === 'backup' && (
        <SecoursBatterie
          appareils={etat.appareils}
          duree={etat.duree_secours_h}
          erreurs={erreurs}
          reserve={reserve}
          onAppareils={(v) => poser('appareils', v)}
          onDuree={(v) => poser('duree_secours_h', v)}
          expert={expert}
          coupures={etat.coupures}
          secours={secours}
          onCoupures={(v) => poser('coupures', v)}
        />
      )}
      <fieldset className="flex flex-col gap-2" data-testid="acal167-hors-reseau">
        <legend className="text-sm font-semibold">Mode hors réseau</legend>
        <label className="flex min-h-11 items-center gap-2 text-sm" htmlFor="acal167-actif">
          <Checkbox id="acal167-actif" checked={etat.actif} onCheckedChange={(v) => poser('actif', v === true)} />
          Le site est hors réseau
        </label>
        {champ('jours', 'Jours d’autonomie', etat.jours, (v) => poser('jours', v), 'number', erreurs['hors_reseau.jours_autonomie'])}
        {expert && etat.actif && (
          <SeuilsHorsReseau seuils={etat.seuils} erreurs={erreurs} onChange={(v) => poser('seuils', v)} />
        )}
        {expert && etat.actif && (
          <GroupeAppoint groupe={etat.groupe} erreurs={erreurs} onChange={(v) => poser('groupe', v)} />
        )}
      </fieldset>
      </fieldset>
      <AvisConflit conflits={conflits} onGarder={garder} onRecharger={recharger} lectureSeule={lectureSeule || enCours} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={lectureSeule || enCours} data-testid="acal167-enregistrer">Enregistrer</Button>
        <Button type="button" size="sm" variant="outline" disabled={lectureSeule || enCours} onClick={enregistrer(true)} data-testid="acal167-enregistrer-relancer">
          Enregistrer et relancer la simulation
        </Button>
      </div>
      {message ? <p className="text-xs text-muted-foreground" role="status" data-testid="acal167-message">{message}</p> : null}
      {avertissements.length > 0 && (
        <ul className="list-disc pl-5 text-xs text-warning" role="status" data-testid="acal167-avertissements">
          {avertissements.map((a) => <li key={a}>{a}</li>)}
        </ul>
      )}
    </form>
    </ZoneEcriture>
  )
}

function LigneGroupe({ groupe }) {
  return (
    <tr className="border-t border-border/60" data-testid="calx14-groupe">
      <td className="px-3 py-1">{groupe.groupe}</td>
      <td className="px-3 py-1 text-right tabular-nums">{formatNumber(groupe.packs, { decimals: 0 })}</td>
      <td className="px-3 py-1 text-right tabular-nums">{capaciteKwh(groupe.capacite_utile_kwh)}</td>
      <td className="px-3 py-1">{libelleStrategie(groupe.strategie) || 'non calculée'}</td>
      <td className="px-3 py-1 text-right tabular-nums">{kwh(groupe.energie_restituee_kwh)}</td>
      <td className="px-3 py-1 text-right tabular-nums">
        {nonCalculee(groupe.profondeur_decharge_pct, (x) => `${formatNumber(x, { decimals: 0 })} %`)}
      </td>
    </tr>
  )
}

function BlocBatterie({ batterie }) {
  if (!batterie || batterie.motif_absence) {
    return (
      <MotifAbsence
        testId="calx14-batterie-motif"
        motif={batterie?.motif_absence
          || 'Aucune batterie déclarée sur ce calepinage : le bloc « batterie » '
            + 'est omis.'}
      />
    )
  }
  const { groupes = [], total } = batterie
  const v = { batterie }
  return (
    <div className="flex flex-col gap-3" data-testid="calx14-batterie">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="calx14-batterie-total">
        <Stat label={<>Stratégie retenue<Pourquoi cle="batterie.strategie" valeurs={v} /></>}
          value={libelleStrategie(total?.strategie) || 'non calculée'} />
        <Stat label={<>Capacité utile<Pourquoi cle="batterie.capacite_utile" valeurs={v} /></>}
          value={capaciteKwh(total?.capacite_utile_kwh)} />
        <Stat label={<>Énergie stockée<Pourquoi cle="batterie.energie_stockee" valeurs={v} /></>}
          value={kwh(total?.energie_stockee_kwh)} />
        <Stat label={<>Énergie restituée<Pourquoi cle="batterie.energie_restituee" valeurs={v} /></>}
          value={kwh(total?.energie_restituee_kwh)} />
        <Stat label={<>Taux d&apos;autonomie<Pourquoi cle="batterie.taux_autonomie" valeurs={v} /></>}
          value={pourcent01(total?.taux_autonomie)} />
        <Stat label={<>Heures sans import réseau<Pourquoi cle="batterie.heures_sans_import" valeurs={v} /></>}
          value={heuresFmt(total?.heures_sans_import)} />
      </div>
      {total?.definition && (
        <p className="text-xs text-muted-foreground" data-testid="calx14-batterie-definition">
          {total.definition}
        </p>
      )}
      {total?.energie && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="calx14-batterie-energie">
          <Stat label={<>Production<Pourquoi cle="batterie.production" valeurs={v} /></>}
            value={kwh(total.energie.production_kwh)} />
          <Stat label={<>Consommation<Pourquoi cle="batterie.consommation" valeurs={v} /></>}
            value={kwh(total.energie.consommation_kwh)} />
          <Stat label={<>Autoconsommée<Pourquoi cle="batterie.autoconsomme" valeurs={v} /></>}
            value={kwh(total.energie.autoconsomme_kwh)} />
          <Stat label={<>Exportée<Pourquoi cle="batterie.export" valeurs={v} /></>}
            value={kwh(total.energie.export_kwh)} />
          <Stat label={<>Importée du réseau<Pourquoi cle="batterie.import_reseau" valeurs={v} /></>}
            value={kwh(total.energie.import_reseau_kwh)} />
          <Stat label={<>Pertes de la batterie<Pourquoi cle="batterie.pertes_batterie" valeurs={v} /></>}
            value={kwh(total.energie.pertes_batterie_kwh)} />
        </div>
      )}
      {groupes.length > 0 && (
        <table className="w-full text-sm" data-testid="calx14-groupes">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="px-3 py-1 font-normal">Groupe</th>
              <th className="px-3 py-1 text-right font-normal">Packs</th>
              <th className="px-3 py-1 text-right font-normal">Capacité utile</th>
              <th className="px-3 py-1 font-normal">Stratégie</th>
              <th className="px-3 py-1 text-right font-normal">Énergie restituée</th>
              <th className="px-3 py-1 text-right font-normal">DoD</th>
            </tr>
          </thead>
          <tbody>
            {groupes.map((groupe) => <LigneGroupe key={groupe.groupe} groupe={groupe} />)}
          </tbody>
        </table>
      )}
      {batterie.avertissements?.length > 0 && (
        <ul className="list-disc pl-5 text-xs text-muted-foreground" data-testid="calx14-batterie-avertissements">
          {batterie.avertissements.map((a) => <li key={a}>{a}</li>)}
        </ul>
      )}
    </div>
  )
}

/* ============================================================================
   CALX271 — « COMPARER DES CAPACITÉS DU STOCK », SANS AUCUN PRIX.
   ----------------------------------------------------------------------------
   La chaîne de simulation compare les batteries du STOCK de la société (leurs
   fiches, jamais une capacité inventée) sur la série réelle et publie, pour
   chacune des trois motivations d'OpenSolar (Battery Design Assistant), une
   liste ORDONNÉE avec son critère écrit en toutes lettres
   (`resultat.batterie.capacites_candidates`, contrat
   `calepinage_simulation.json`). Ce bloc ne fait que l'AFFICHER : aucun
   classement n'est refait ici, aucun montant n'y transite, et aucune
   capacité n'est « recommandée » — la liste et son critère, rien de plus.
   Sans capacité au stock, le bouton est INACTIF et le motif du serveur est
   lu à côté. */
const MOTIF_SANS_COMPARAISON = 'La simulation enregistrée ne compare pas encore '
  + 'les capacités du stock : relancez la simulation pour obtenir la comparaison.'

const LIBELLES_INDICATEUR = {
  taux_autoconsommation: 'Taux d’autoconsommation',
  taux_couverture: 'Taux de couverture',
  pointe_apres_kw: 'Pointe après effacement',
}

function valeurIndicateur(indicateur, valeur) {
  if (valeur === null || valeur === undefined) return 'non calculée'
  if (indicateur === 'pointe_apres_kw') return `${formatNumber(valeur, { decimals: 1 })} kW`
  return formatPercent(valeur * 100, { decimals: 1 })
}

function ListeCandidates({ liste }) {
  if (!liste) return null
  if (liste.motif_absence) {
    return <MotifAbsence testId="calx271-motivation-motif" motif={liste.motif_absence} />
  }
  const entete = LIBELLES_INDICATEUR[liste.indicateur] || liste.indicateur
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted-foreground" data-testid="calx271-critere">
        <span className="font-medium">Critère : </span>
        {liste.critere}
      </p>
      <table className="w-full text-sm" data-testid="calx271-candidates">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th className="py-1 font-normal">Rang</th>
            <th className="py-1 font-normal">Batterie du stock</th>
            <th className="py-1 text-right font-normal">Capacité utile</th>
            <th className="py-1 text-right font-normal">{entete}</th>
          </tr>
        </thead>
        <tbody>
          {(liste.candidates || []).map((ligne) => (
            <tr key={`${ligne.rang}-${ligne.libelle}`} className="border-t border-border/60" data-testid="calx271-candidate">
              <td className="py-1 tabular-nums">{ligne.rang}</td>
              <td className="py-1">
                {ligne.libelle}
                {ligne.motif_absence && (
                  <span className="block text-xs text-muted-foreground">{ligne.motif_absence}</span>
                )}
              </td>
              <td className="py-1 text-right tabular-nums">{capaciteKwh(ligne.capacite_utile_kwh)}</td>
              <td className="py-1 text-right tabular-nums">{valeurIndicateur(liste.indicateur, ligne.valeur)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {liste.avertissements?.length > 0 && (
        <ul className="list-disc pl-5 text-xs text-muted-foreground" data-testid="calx271-avertissements">
          {liste.avertissements.map((a) => <li key={a}>{a}</li>)}
        </ul>
      )}
    </div>
  )
}

function ComparateurCapacites({ bloc }) {
  const [ouvert, setOuvert] = useState(false)
  const [choix, setChoix] = useState(null)

  const parMotivation = bloc?.par_motivation || null
  const motivations = parMotivation ? Object.keys(parMotivation) : []
  const actif = Boolean(parMotivation) && motivations.length > 0
    && (bloc?.capacites_stock?.length ?? 0) > 0 && !bloc?.motif_absence
  const declaree = bloc?.motivation_declaree && parMotivation?.[bloc.motivation_declaree]
    ? bloc.motivation_declaree : null
  const motivation = choix || declaree || motivations[0]

  return (
    <div className="flex flex-col gap-2 border-t border-border/60 pt-3" data-testid="calx271-comparateur">
      <Button
        type="button"
        size="sm"
        className="w-fit"
        disabled={!actif}
        aria-expanded={actif && ouvert}
        onClick={() => setOuvert((valeur) => !valeur)}
        data-testid="calx271-comparer"
      >
        Comparer des capacités du stock
      </Button>
      {!actif && (
        <p className="text-sm text-muted-foreground" data-testid="calx271-motif">
          {bloc?.motif_absence || MOTIF_SANS_COMPARAISON}
        </p>
      )}
      {actif && ouvert && (
        <div className="flex flex-col gap-2" data-testid="calx271-liste">
          {declaree && (
            <p className="text-xs text-muted-foreground" data-testid="calx271-motivation-declaree">
              Motivation déclarée par le client : {parMotivation[declaree].libelle}
            </p>
          )}
          <div className="flex flex-wrap gap-2" role="group" aria-label="Motivation du client">
            {motivations.map((nom) => (
              <Button
                key={nom}
                type="button"
                size="sm"
                variant={nom === motivation ? 'default' : 'outline'}
                aria-pressed={nom === motivation}
                onClick={() => setChoix(nom)}
                data-testid={`calx271-motivation-${nom}`}
              >
                {parMotivation[nom].libelle || nom}
              </Button>
            ))}
          </div>
          <ListeCandidates liste={parMotivation[motivation]} />
        </div>
      )}
    </div>
  )
}

function TableauParMois({ parMois }) {
  if (!parMois?.length) return null
  return (
    <table className="w-full text-sm" data-testid="calx14-hors-reseau-par-mois">
      <thead>
        <tr className="text-left text-xs text-muted-foreground">
          <th className="py-1 font-normal">Mois</th>
          <th className="py-1 text-right font-normal">Défaillance</th>
          <th className="py-1 text-right font-normal">Heures défaillantes</th>
        </tr>
      </thead>
      <tbody>
        {parMois.map((point) => (
          <tr key={point.mois} className="border-t border-border/60">
            <td className="py-1">{libelleMois(point.mois)}</td>
            <td className="py-1 text-right tabular-nums">{kwh(point.defaillance_kwh)}</td>
            <td className="py-1 text-right tabular-nums">{heuresFmt(point.heures_defaillantes)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function BlocHorsReseau({ horsReseau }) {
  if (!horsReseau || horsReseau.motif_absence) {
    return (
      <MotifAbsence
        testId="calx14-hors-reseau-motif"
        motif={horsReseau?.motif_absence
          || 'Ce calepinage est raccordé au réseau : le hors-réseau ne '
            + 's’applique pas.'}
      />
    )
  }
  const v = { hors_reseau: horsReseau }
  return (
    <div className="flex flex-col gap-3" data-testid="calx14-hors-reseau">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="calx14-hors-reseau-total">
        <Stat label={<>Défaillance annuelle<Pourquoi cle="hors_reseau.defaillance" valeurs={v} /></>}
          value={kwh(horsReseau.defaillance_kwh)} />
        <Stat label={<>Heures défaillantes<Pourquoi cle="hors_reseau.heures_defaillantes" valeurs={v} /></>}
          value={heuresFmt(horsReseau.heures_defaillantes)} />
        <Stat label={<>Taux de défaillance<Pourquoi cle="hors_reseau.taux_defaillance" valeurs={v} /></>}
          value={pourcent01(horsReseau.taux_defaillance)} />
        <Stat label={<>Pire mois<Pourquoi cle="hors_reseau.pire_mois" valeurs={v} /></>}
          value={libelleMois(horsReseau.mois_le_plus_defavorable)} />
        <Stat label={<>Servi<Pourquoi cle="hors_reseau.servi" valeurs={v} /></>}
          value={kwh(horsReseau.servi_kwh)} />
        <Stat label={<>Surplus perdu<Pourquoi cle="hors_reseau.surplus_perdu" valeurs={v} /></>}
          value={kwh(horsReseau.surplus_perdu_kwh)} />
      </div>
      {horsReseau.banque && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="calx14-hors-reseau-banque">
          <Stat label={<>Capacité utile<Pourquoi cle="hors_reseau.capacite_utile" valeurs={v} /></>}
            value={capaciteKwh(horsReseau.banque.capacite_utile_kwh)} />
          <Stat label={<>Capacité nominale<Pourquoi cle="hors_reseau.capacite_nominale" valeurs={v} /></>}
            value={kwh(horsReseau.banque.capacite_nominale_kwh)} />
          <Stat label={<>Jours d&apos;autonomie<Pourquoi cle="hors_reseau.jours_autonomie" valeurs={v} /></>}
            value={nonCalculee(horsReseau.banque.jours_autonomie, (x) => `${formatNumber(x, { decimals: 0 })} j`)}
          />
          <Stat label={<>Profondeur de décharge (fiche)<Pourquoi cle="hors_reseau.dod" valeurs={v} /></>}
            value={pourcentBrut(horsReseau.banque.dod_pct)} />
        </div>
      )}
      {horsReseau.quantiles_publiables === false && horsReseau.motif_quantiles && (
        <p className="text-xs text-muted-foreground" data-testid="calx14-hors-reseau-quantiles">
          {horsReseau.motif_quantiles}
        </p>
      )}
      <TableauParMois parMois={horsReseau.par_mois} />
      <LectureGroupe horsReseau={horsReseau} nomMois={libelleMois} />
      {horsReseau.mentions?.length > 0 && (
        <ul className="list-disc pl-5 text-xs text-muted-foreground" data-testid="calx14-hors-reseau-mentions">
          {horsReseau.mentions.map((m) => <li key={m}>{m}</li>)}
        </ul>
      )}
    </div>
  )
}

export default function PanneauBatterie({ calepinageId, intervalleMs = 2000, lectureSeule = false }) {
  const { id: idRoute } = useParams()
  const id = calepinageId ?? idRoute

  // Lot 69 — la lecture est étiquetée de son calepinage : gardée après un échec, jamais prêtée à un autre.
  const { data: lu, loading, error, refetch } = useResource(
    () => calepinageApi.calepinages.resultat(id).then((r) => ({ pour: id, data: r.data })), id,
    { errorMessage: 'Batterie indisponible.' },
  )
  const data = lu?.pour === id ? lu.data : null

  // ACAL167 — « Enregistrer et relancer » : le compteur déclenche la relance du bouton partagé.
  const [relance, setRelance] = useState(0)

  if (loading && !data) return <Spinner />
  if (error && !data) {
    return <div data-testid="calx14-erreur"><StateBlock error={error} onRetry={refetch} /></div>
  }

  const perime = data?.simulation_perimee === true

  return (
    <Card className="flex flex-col gap-4 p-4" data-testid="calx14-panneau">
      <h2 className="text-base font-semibold">Batterie</h2>
      {error ? <StateBlock error="Résultat batterie pas à jour : la relecture a échoué." onRetry={refetch} /> : null}
      {perime
        ? <BandeauPerime motif={data?.motif} />
        : (!data?.simule && <BandeauNonSimule avertissements={data?.avertissements} />)}
      <DeclarationBatterie
        id={id}
        lectureSeule={lectureSeule}
        onRelancer={() => setRelance((n) => n + 1)}
        reserve={!perime && data?.simule ? data?.batterie?.total?.reserve_secours : null}
        secours={!perime && data?.simule ? data?.batterie?.total?.secours : null}
        stock={!perime && data?.simule ? data?.batterie?.capacites_candidates?.capacites_stock : null}
      />
      <BoutonCalculer calepinageId={id} data={data} onTermine={refetch} declenchement={relance} intervalleMs={intervalleMs} />
      {!perime && data?.simule && (
        <>
          <FaitsBatterie batterie={data?.batterie} />
          <BlocBatterie batterie={data?.batterie} />
          <ModeExpertBatterie batterie={data?.batterie} />
          <ComparateurCapacites bloc={data?.batterie?.capacites_candidates} />
          {data?.batterie?.total && <SemaineBatterie calepinageId={id} />}
          <div className="border-t border-border/60 pt-3">
            <h3 className="mb-2 text-sm font-semibold">Hors réseau</h3>
            <BlocHorsReseau horsReseau={data?.hors_reseau} />
          </div>
        </>
      )}
    </Card>
  )
}
