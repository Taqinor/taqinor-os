import { useContext, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  LIBELLE_LECTURE_PRET, inscrireRelecteur, publierLecturePret, signalerColonne, useEtatLecturePret,
} from './lecturePretAEnvoyer'
import calepinageApi from '../../../api/calepinageApi'
import useResource from '../../../hooks/useResource'
import { Badge } from '../../../ui'
import EtatEcranAtelier from '../atelier/EtatEcranAtelier'
import { ecouterDevisGenere } from '../atelier/contexteAtelier'
import { PARAM_ONGLET } from '../atelier/onglets'
import { PARAM_CHAMP } from '../atelier/ouvrirChamp'
import { phraseACompleter, useCompteACompleter } from '../atelier/parcoursGuide'
import { libelleEtat } from '../electrique/etatVerdict'
import { lienManque } from '../production/lienManque'
import Pourquoi from './Pourquoi'
import { ContexteDevisSigne } from './devisSigne'
import {
  CIBLE_AFFECTATION, GROUPES, GROUPE_AUTRES, MESSAGE_ECHEC, MESSAGE_LENT, cibleDuReglage, inviteAAffecter, estDelaiDepasse, etatPret, groupeDuControle, heureDe,
  nombreDePointsDuDossier, valeurAffichee,
} from './PretAEnvoyer.helpers'
import GroupesPretAEnvoyer, { BoutonRelireCompte } from './GroupesPretAEnvoyer'

/* ============================================================================
   ACAL865 — « PRÊT À ENVOYER ? » (maquette `Electrique.dc.html`).
   ----------------------------------------------------------------------------
   Lit `GET calepinages/<id>/pret-a-envoyer/` (ACAL860, contrat
   `calepinage_pret_a_envoyer.json`) : UN compte (« n contrôles à régler »,
   n = bloquants + à régler, ou « Prêt à envoyer »), puis les rouges et les
   oranges — libellé, valeur servie, « ? » et « Régler » (qui pousse
   `?onglet=<cible.onglet>&champ=<cible.champ>`) —, les `info` en valeur sans
   pastille, les `ok` repliés. Aucun prix, aucun statut : l'écran LIT.
   Partagé : l'étape Électrique le monte en tête (son compte remplace l'ancienne
   synthèse), l'écran Documents le reprend (ACAL867).

   PROPS (additifs, le comportement par défaut ne change pas) — « POUR L3 » :
   - `groupes` (bool) : rend la maquette `Documents.dc.html` — « N contrôles sur M sont bons »,
     une pastille, les contrôles RANGÉS PAR ÉTAPE (Toit / Panneaux / Électrique / Résultats), une
     ligne par contrôle (pastille d'état, titre, courte phrase servie, « ? » qui ouvre la
     cause longue) et « Régler dans <étape> » sur les points à régler (mêmes cibles qu'avant).
   - `filtre` (clé d'étape : 'toit' | 'panneaux' | 'electrique' | 'resultats') : ne garde que les
     contrôles de CETTE étape — compte et lignes compris, dans les deux présentations
     (l'étape Électrique : `filtre="electrique"`).
   - `pied` (nœud) : en présentation `groupes`, posé à droite de la légende (l'écran Documents y met
     « Générer le devis »). Il reste à l'écran pendant la lecture et après un échec de lecture.
   - `court` (bool, L3 — maquette `Electrique.dc.html`) : la liste COURTE d'une étape (avec `filtre`) —
     « Prêt à envoyer ? » + pastille pâle « N points à régler », une ligne par contrôle servi (coche,
     titre, phrase de 12 px, « ? »), la ligne à régler en or pâle avec « Régler » marine.
   ========================================================================== */

const TON = { bloquant: 'danger', a_regler: 'warning' }
const MOT = { bloquant: 'Bloquant', a_regler: 'À régler' }
// La ligne `verdict_electrique` parle avec les mots de `etatVerdict.js` (ACAL935).
const ETAT_DOSSIER = { ok: 'pret', a_regler: 'a_completer', bloquant: 'bloquant' }

function pastille(controle) {
  if (controle.code === 'verdict_electrique') {
    if (controle.phraseCompte) return { libelle: controle.phraseCompte, ton: TON.a_regler }
    const points = nombreDePointsDuDossier(controle) // R6-N3 — le champ structuré `points`, à défaut le texte servi
    const dossier = libelleEtat(ETAT_DOSSIER[controle.etat], points)
    if (dossier) return dossier
  }
  return MOT[controle.etat] ? { libelle: MOT[controle.etat], ton: TON[controle.etat] } : null
}

function Ligne({ controle, onRegler, informatif = false }) {
  const marque = informatif ? null : pastille(controle)
  const cible = cibleDuReglage(controle) // T4-U4-007 — la cible du point servi
  const aRegler = !informatif && Boolean(TON[controle.etat]) && Boolean(cible?.onglet || cible?.lead)
  const pastilleAffichee = Boolean(marque) && controle.etat !== 'ok'
  return (
    <li data-testid={`cal-pret-ligne-${controle.code}`}
      className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 border-b border-border py-1.5 text-sm">
      {pastilleAffichee && <Badge tone={marque.ton}>{marque.libelle}</Badge>}
      <span className="font-medium">{controle.libelle}</span>
      {/* R3-10 : la pastille dit déjà « À compléter : 3 points » — pas deux fois. */}
      {!(pastilleAffichee && [controle.valeur_texte, valeurAffichee(controle)].includes(marque.libelle)) && (
        <span className="text-muted-foreground">{valeurAffichee(controle)}</span>
      )}
      <Pourquoi cle={`controle.${controle.code}`} valeurs={controle} />
      {aRegler && (
        <button type="button" data-testid={`cal-pret-regler-${controle.code}`}
          onClick={() => onRegler(cible)}
          className="ml-auto inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-primary hover:underline focus-ring">
          Régler
        </button>
      )}
      {!informatif && inviteAAffecter(controle) && (
        <button type="button" data-testid={`cal-pret-affecter-${controle.code}`} onClick={() => onRegler(CIBLE_AFFECTATION)}
          className="ml-auto inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-primary hover:underline focus-ring">
          Affecter les chaînes
        </button>
      )}
      {controle.etat !== 'ok' && controle.cause && (
        <p className="w-full text-xs text-muted-foreground">{controle.cause}</p>
      )}
    </li>
  )
}

const RANG = { bloquant: 0, a_regler: 1, info: 2 }

/* F3 (tour 2) — la DERNIÈRE lecture servie, par calepinage (mémoire de la page) : le contrôle est
   recalculé à chaque lecture côté serveur (10 à 25 s mesurés sur la pile de revue) ; en revenant sur
   l'étape (ou après un geste qui la remonte), la liste déjà servie reste affichée — marquée « mise
   à jour en cours » — pendant que la nouvelle lecture arrive, au lieu d'un squelette. Rien n'est
   calculé ici : ce sont les contrôles servis de la lecture précédente. */
const DERNIERES_LECTURES = new Map()

/* H3 (tour 3) — LENT n'est pas ÉCHOUÉ : un délai dépassé (le client abandonne à 20 s) dit « prend
   plus de temps que prévu » avec « Réessayer », et la dernière lecture servie de ce calepinage reste
   affichée, marquée de son heure (« lecture de HH:MM ») ; « n'a pas pu être lu » reste pour un vrai
   refus du serveur. La lecture d'une étape (`filtre`, `?etape=`) est gardée à part de la lecture
   complète : l'une ne s'affiche jamais à la place de l'autre. */

function AvisLent({ lueA, onReessayer }) {
  return (
    <div role="status" className="cel-pret-lent my-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-muted px-3 py-2 text-sm">
      <span className="font-medium">{MESSAGE_LENT}</span>
      {lueA && <span className="text-muted-foreground">{`Dernier verdict affiché : lecture de ${heureDe(lueA)}.`}</span>}
      <button type="button" className="cel-pret-regler ml-auto" onClick={onReessayer}>Réessayer</button>
    </div>
  )
}

export default function PretAEnvoyer({
  calepinageId, testIdCompte, groupes = false, filtre = null, pied = null, court = false,
  // T4-U4-007 — l'écran qui monte la liste peut régler une cible LUI-MÊME (rend `true`) : l'étape Électrique déplie
  // « Verdict », que l'URL ne peut pas redemander puisque c'est déjà son onglet d'ouverture.
  surRegler = null,
  // ACAL1830 — avec `court` : la carte ne montre que le premier point à régler, les autres vont dans « Contrôles » (compte dit).
  unSeulPoint = false,
}) {
  const signe = useContext(ContexteDevisSigne) // P95-03
  const [parametres, setParametres] = useSearchParams()
  const naviguer = useNavigate()
  const { data: lue, loading, error, refetch } = useResource(
    // `etape` : seuls les contrôles de l'étape (le serveur ne calcule plus le reste).
    (id) => calepinageApi.calepinages.pretAEnvoyer(id, filtre ? { etape: filtre } : undefined), calepinageId,
    { select: (r) => r.data, errorMessage: (err) => (estDelaiDepasse(err) ? MESSAGE_LENT : MESSAGE_ECHEC) },
  )
  // T4-B4-010 — la lecture servie est publiée pour le rail des étapes (même liste, même compte par étape).
  useEffect(() => {
    if (typeof lue?.pret === 'boolean') publierLecturePret(calepinageId, filtre, lue.controles ?? [])
  }, [lue, calepinageId, filtre])
  // Lot 22 (compte-pose-vivante) — relue UNE fois après chaque enregistrement de la pose (jamais par geste) ; tant que le
  // compte est périmé (pose changée, relecture en cours), la carte ne dit aucun nombre.
  useEffect(() => inscrireRelecteur(calepinageId, refetch), [calepinageId, refetch])
  // Lot 50 (rejeu 18) — la relecture d'après l'enregistrement part AU CLIC de « Générer le devis », avant que le devis
  // existe : « Devis à jour de la conception » et « Un seul chiffre de production » restaient « Vérifié à la création du
  // devis ». Le 201 (`annoncerDevisGenere`) relit la liste une fois de plus : elle lit alors le devis créé.
  useEffect(() => ecouterDevisGenere(calepinageId, () => { refetch() }), [calepinageId, refetch])
  const compte = useEtatLecturePret(calepinageId)
  const aCompleter = useCompteACompleter(calepinageId) // ELEC-EXPERT — le compte unique (ACAL935)
  const cle = `${calepinageId}|${filtre ?? ''}`
  if (typeof lue?.pret === 'boolean' && !loading && DERNIERES_LECTURES.get(cle)?.data !== lue) {
    DERNIERES_LECTURES.set(cle, { data: lue, lueA: new Date() })
  }
  const precedente = DERNIERES_LECTURES.get(cle) ?? null
  const lent = !loading && error === MESSAGE_LENT
  const data = typeof lue?.pret === 'boolean' && !loading ? lue : ((loading || lent) ? precedente?.data : lue)
  const lu = typeof data?.pret === 'boolean'
  const avis = lent ? <AvisLent lueA={lu ? precedente?.lueA : null} onReessayer={() => { refetch() }} /> : null
  // Lot 69 — les cartes de documents voisines disent ce que CETTE colonne affiche : attente, échec ou contrôles lus.
  const etatColonne = !loading && error && !(lent && lu) ? 'echec' : (lu ? 'lu' : 'attente')
  useEffect(() => {
    if (filtre) return undefined
    return signalerColonne(calepinageId, {
      etat: etatColonne, message: error, relire: refetch,
      bloquants: (data?.controles ?? []).filter((c) => c.etat === 'bloquant'),
    })
  }, [calepinageId, filtre, etatColonne, data, error, refetch])
  if ((loading || lent) && !lu && (court || groupes)) {
    // Le titre est posé tout de suite ; seules les lignes encore en lecture sont grisées (ou l'avis
    // « plus de temps que prévu »). Le `pied` reste à l'écran.
    return court
      ? <GroupesPretAEnvoyer court attente={loading} avis={avis} controles={[]} testIdCompte={testIdCompte} onRegler={() => {}} />
      : <GroupesPretAEnvoyer attente={loading} avis={avis} groupes={[]} testIdCompte={testIdCompte} pied={pied} onRegler={() => {}} />
  }
  if (lent && !lu) return avis
  if ((!loading && error && !lent) || !lu) {
    // Le `pied` (ex. le VRAI bouton de devis relayé, avec ses propres gardes) ne dépend pas de la
    // lecture des contrôles : il reste à l'écran pendant le chargement et après un échec.
    return (
      <>
        <EtatEcranAtelier id={calepinageId} loading={loading}
          error={error || MESSAGE_ECHEC} testIdErreur="cal-pret-erreur" />
        {pied && <div className="cdoc-pied">{pied}</div>}
      </>
    )
  }

  const servis = data.controles ?? []
  // ELEC-EXPERT — « Dossier électrique » dit la phrase du compte unique : le nombre de l'étape est nommé quand le total diffère.
  const phraseCompte = !signe && aCompleter?.etape > 0 ? phraseACompleter(aCompleter) : null
  const controles = (filtre ? servis.filter((c) => groupeDuControle(c) === filtre) : servis)
    .map((c) => (phraseCompte && c.code === 'verdict_electrique' && c.etat === 'a_regler'
      ? { ...c, valeur_texte: phraseCompte, phraseCompte } : c))
  const n = filtre
    ? controles.filter((c) => c.etat === 'bloquant' || c.etat === 'a_regler').length
    : Number(data.nombre_bloquants ?? 0) + Number(data.nombre_a_regler ?? 0)
  const etat = etatPret(controles, n, 'contrôle') // Critique O (K1) — la formule unique des cartes
  const enTete = controles.filter((c) => c.etat in RANG).sort((a, b) => RANG[a.etat] - RANG[b.etat])
  const reussis = controles.filter((c) => c.etat === 'ok')

  const regler = (cible) => {
    if (surRegler?.(cible) === true) return
    // ACAL1703 — `reglages` n'est pas un onglet de l'atelier : c'est la route nommée des réglages
    // (même lien que « Ce qui manque encore », `lienManque`), jamais `?onglet=reglages`.
    // Une cible qui porte un lead se règle sur SA fiche (`lienManque`).
    if (cible.onglet === 'reglages' || cible.lead) {
      naviguer(lienManque(calepinageId, cible))
      return
    }
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, cible.onglet)
    if (cible.champ) suivants.set(PARAM_CHAMP, cible.champ)
    else suivants.delete(PARAM_CHAMP)
    setParametres(suivants, cible.etapeSeule ? { state: { etapeChoisie: true } } : undefined) // ACAL864 : l'étape
  }

  if (signe) {
    // P95-03 — devis signé : ni compte « à régler », ni « Régler », ni « bloque le devis » : les points pour information.
    const releves = enTete.filter((c) => c.etat !== 'info')
    return (
      <section data-testid="cal-pret-a-envoyer" aria-label="Points relevés à la signature" className="mb-3 rounded-lg border border-border bg-card p-3">
        {avis}
        <h3 className="text-base font-semibold">Devis signé</h3>
        <p data-testid={testIdCompte} className="text-sm text-muted-foreground">
          {releves.length > 0
            ? `${releves.length} point${releves.length > 1 ? 's' : ''} relevé${releves.length > 1 ? 's' : ''} à la signature, pour information.`
            : 'Aucun point relevé à la signature.'}
        </p>
        <ul className="mt-2">
          {releves.map((c) => <Ligne key={c.code} controle={c} onRegler={regler} informatif />)}
        </ul>
        {pied && <div className="cdoc-pied">{pied}</div>}
      </section>
    )
  }

  if (court) {
    return <GroupesPretAEnvoyer court unSeulPoint={unSeulPoint} attente={loading} avis={avis} controles={controles} testIdCompte={testIdCompte} onRegler={regler} calepinageId={calepinageId} compte={compte} />
  }
  if (groupes) {
    const rangees = [...GROUPES, GROUPE_AUTRES]
      .map((g) => ({ ...g, controles: controles.filter((c) => groupeDuControle(c) === g.cle) }))
      .filter((g) => g.controles.length > 0)
    return <GroupesPretAEnvoyer groupes={rangees} avis={avis} testIdCompte={testIdCompte} pied={pied} onRegler={regler} calepinageId={calepinageId} compte={compte} />
  }

  return (
    <section data-testid="cal-pret-a-envoyer" aria-label="Prêt à envoyer ?" className="mb-3 rounded-lg border border-border bg-card p-3">
      {avis}
      <div className="flex flex-wrap items-baseline gap-x-2">
        {(!etat.pret || compte) && <h3 className="text-base font-semibold">Prêt à envoyer ?</h3>}
        <p data-testid={testIdCompte} className="text-base font-medium" data-lecture={compte ?? undefined}>
          {compte ? LIBELLE_LECTURE_PRET[compte] : etat.texte}
        </p>
        {compte === 'non_relu' && <BoutonRelireCompte calepinageId={calepinageId} />}
      </div>
      {enTete.length > 0 && (
        <ul className="mt-2">
          {enTete.map((c) => <Ligne key={c.code} controle={c} onRegler={regler} />)}
        </ul>
      )}
      {reussis.length > 0 && (
        <details data-testid="cal-pret-reussis" className="mt-2 text-sm">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium">
            {reussis.length > 1 ? `Voir les ${reussis.length} contrôles réussis` : 'Voir le contrôle réussi'}
          </summary>
          <ul>{reussis.map((c) => <Ligne key={c.code} controle={c} onRegler={regler} />)}</ul>
        </details>
      )}
    </section>
  )
}
