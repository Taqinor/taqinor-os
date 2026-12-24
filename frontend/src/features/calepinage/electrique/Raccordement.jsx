import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { PlugZap } from 'lucide-react'
import calepinageApi from '../../../api/calepinageApi'
import useResource from '../../../hooks/useResource'
import { formatNumber, formatPercent } from '../../../lib/format'
import { Badge, Button, Card, Input, Label, Spinner } from '../../../ui'
import RetourAtelier from '../atelier/RetourAtelier'
import { messageLectureSimulation } from '../delaiReseau'
import { AlerteEcriture, AvisConflit } from './AvisSaisies'
import { motifFermeture } from '../conflitEcriture'
import { PORTE_RACCORDEMENT } from './ecritureElectrique'
import { useEcritureElectrique } from './useEcritureElectrique'
import RegimeEtInjection from './RegimeEtInjection'
import Pourquoi from '../commun/Pourquoi'
import {
  CHAMPS, PLAGES_MAXIMUM, champExpertEnErreur, libelleDuRefus, TONS_STATUT, corpsDeSaisie, erreursParChamp, libelleStatut, limitesDistributeurSaisies, saisieVide,
} from './Raccordement.helpers'
import ZoneEcriture from '../commun/ZoneEcriture'

/* ACAL44 — le motif d'un bouton d'écriture en lecture seule (devis lié figé). */

/** L'identifiant DOM d'un champ — le bandeau s'en sert pour y renvoyer. */
function idChamp(cle) {
  return `calx244-champ-${cle}`
}

function valeurAffichee(saisie, cle) {
  const valeur = saisie?.[cle]
  return valeur === null || valeur === undefined ? '' : String(valeur)
}

/**
 * ACAL158 — « valeurs du lead » : la proposition du serveur (`proposition_lead`), avec sa source
 * visible. Le bouton REMPLIT le formulaire sans rien enregistrer ; absent dès qu'une saisie
 * existe (la proposition reste alors lisible, jamais appliquée).
 */
function PropositionLead({ proposition, peutReprendre, onReprendre, lectureSeule = false, motif }) {
  if (!proposition) return null
  return (
    <div
      className="flex flex-col gap-2 border border-border/60 px-3 py-2 text-sm"
      data-testid="acal158-proposition"
    >
      <p>
        {'Valeurs du lead : '}
        <strong data-testid="acal158-valeurs">
          {[
            proposition.puissance_souscrite_kva != null
              ? `${formatNumber(proposition.puissance_souscrite_kva, { decimals: 1 })} kVA` : null,
            proposition.phases != null ? `${proposition.phases} phase${proposition.phases > 1 ? 's' : ''}` : null,
          ].filter(Boolean).join(' · ') || '—'}
        </strong>
        {proposition.source
          ? <span className="text-xs text-muted-foreground" data-testid="acal158-source">{` — source : ${proposition.source}`}</span>
          : null}
      </p>
      {peutReprendre
        ? (
          <div>
            <ZoneEcriture>
            <Button
              type="button"
              onClick={onReprendre}
              disabled={lectureSeule}
              title={lectureSeule ? motif : undefined}
              data-testid="acal158-reprendre"
            >
              Reprendre les valeurs du lead
            </Button>
            </ZoneEcriture>
            <span className="ml-2 text-xs text-muted-foreground">Rien n’est enregistré avant « Enregistrer ».</span>
          </div>
        )
        : <p className="text-xs text-muted-foreground">Une saisie existe déjà : la proposition n’est pas appliquée.</p>}
    </div>
  )
}

/** ACAL830 — les lignes de plage (de h, à h, plafond kW), trois au plus. */
function PlagesInjection({ plages, erreurs, modifier }) {
  const lignes = Array.isArray(plages) ? plages : []
  const changer = (rang, cle, valeur) => modifier(
    'plages_plafond_injection', lignes.map((p, i) => (i === rang ? { ...p, [cle]: valeur } : p)))
  return (
    <div id={idChamp('plages_plafond_injection')} className="flex flex-col gap-2" data-testid="acal830-plages">
      {lignes.map((plage, rang) => {
        const erreur = erreurs[`plages_plafond_injection[${rang}]`]
        return (
          <div key={rang} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-end gap-2">
              {[['debut_h', 'De (h)'], ['fin_h', 'À (h)'], ['plafond_kw', 'Plafond (kW)']].map(([cle, libelle]) => (
                <div key={cle} className="flex flex-col gap-1">
                  <Label htmlFor={`${idChamp('plages_plafond_injection')}-${rang}-${cle}`}>{libelle}</Label>
                  <Input
                    id={`${idChamp('plages_plafond_injection')}-${rang}-${cle}`}
                    type="number"
                    step="any"
                    invalid={Boolean(erreur)}
                    value={valeurAffichee(plage, cle)}
                    onChange={(e) => changer(rang, cle, e.target.value)}
                  />
                </div>
              ))}
              <Button
                type="button"
                className="min-h-11"
                onClick={() => modifier('plages_plafond_injection', lignes.filter((_, i) => i !== rang))}
              >
                Retirer
              </Button>
            </div>
            {erreur
              ? <p className="text-xs text-destructive" data-testid={`calx244-erreur-plages_plafond_injection[${rang}]`}>{erreur}</p>
              : null}
          </div>
        )
      })}
      {lignes.length < PLAGES_MAXIMUM
        ? (
          <div>
            <Button
              type="button"
              className="min-h-11"
              data-testid="acal830-ajouter-plage"
              onClick={() => modifier('plages_plafond_injection', [...lignes, { debut_h: '', fin_h: '', plafond_kw: '' }])}
            >
              Ajouter une plage
            </Button>
          </div>
        )
        : null}
    </div>
  )
}

/** Un champ de la saisie : libellé, badge « simulation », saisie, refus ou aide (+ conversion A → kW, ACAL830). */
function ChampRaccordement({ champ, saisie, bloc, erreurs, modifier }) {
  const { cle, libelle, unite, texte, aide, simulation, plages } = champ
  const conversion = cle === 'plafond_injection_a' ? bloc?.calcul : null
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={idChamp(cle)}>
        {unite ? `${libelle} (${unite})` : libelle}
      </Label>
      {/* ACAL156 — une valeur ENREGISTRÉE de ces deux champs alimente la simulation :
          l'écran le dit, plutôt que de laisser croire à une saisie décorative. */}
      {simulation && valeurAffichee(bloc?.saisie, cle) !== ''
        ? (
          <Badge tone="info" data-testid={`acal156-simulation-${cle}`}>
            utilisé par la simulation
          </Badge>
        )
        : null}
      {plages
        ? <PlagesInjection plages={saisie?.[cle]} erreurs={erreurs} modifier={modifier} />
        : (
          <Input
            id={idChamp(cle)}
            name={cle}
            type={texte ? 'text' : 'number'}
            step={texte ? undefined : 'any'}
            invalid={Boolean(erreurs[cle])}
            aria-describedby={erreurs[cle] ? `${idChamp(cle)}-erreur` : undefined}
            value={valeurAffichee(saisie, cle)}
            onChange={(e) => modifier(cle, e.target.value)}
          />
        )}
      {conversion && (conversion.plafond_injection_kw_converti != null || conversion.plafond_injection_conversion)
        ? (
          <p className="text-xs text-muted-foreground" data-testid="acal830-conversion">
            {conversion.plafond_injection_kw_converti != null
              ? `= ${formatNumber(conversion.plafond_injection_kw_converti, { decimals: 3 })} kW — ` : ''}
            {conversion.plafond_injection_conversion}
          </p>
        )
        : null}
      {erreurs[cle]
        ? (
          <p
            id={`${idChamp(cle)}-erreur`}
            className="text-xs text-destructive"
            data-testid={`calx244-erreur-${cle}`}
          >
            {erreurs[cle]}
          </p>
        )
        : <p className="text-xs text-muted-foreground">{aide}</p>}
      {/* ACAL1251 (D-ACAL-63) — la saisie est gardée ; le serveur dit quand elle dépasse 10 fois l'attendu. */}
      {(bloc?.avertissements ?? []).filter((a) => a.champ === cle).map((a) => (
        <p key={a.message} role="status" className="text-xs text-warning" data-testid={`acal1251-avertissement-${cle}`}>
          {a.message}
        </p>
      ))}
    </div>
  )
}

/** Le bandeau qui NOMME les champs fautifs et y renvoie d'un clic. */
const CLASSE_BANDEAU = 'border border-destructive/50 bg-destructive/5 px-3 py-2 text-sm text-destructive'

function BandeauRefus({ erreurs }) {
  // Lot 80 — `sansReponse` : le serveur n'a rien refusé (délai, relecture…) ; sa phrase se lit seule, aucun champ à corriger.
  if (erreurs.sansReponse) return <AlerteEcriture signal={erreurs} data-testid="calx244-bandeau" className={CLASSE_BANDEAU}>{erreurs.sansReponse}</AlerteEcriture>
  const cles = Object.keys(erreurs).filter((cle) => cle !== 'error') // `error` : l'enveloppe du serveur, pas un champ
  if (cles.length === 0) return null
  const libelleDe = libelleDuRefus
  const nommes = cles.map((cle) => ({ cle, libelle: libelleDe(cle) ?? 'un champ du raccordement' }))
  // Aucun champ nommé (permission, repli) : la PHRASE du serveur reste lue, sous le bandeau.
  const generaux = cles.filter((cle) => !libelleDe(cle))
  return (
    <AlerteEcriture
      signal={erreurs}
      data-testid="calx244-bandeau"
      className={CLASSE_BANDEAU}
    >
      {'Raccordement non enregistré — à corriger : '}
      {nommes.map(({ cle, libelle }, index) => (
        <span key={cle}>
          {index > 0 ? ', ' : ''}
          <button
            type="button"
            className="underline"
            data-testid={`calx244-aller-${cle}`}
            onClick={() => (document.getElementById(idChamp(cle)) ?? document.getElementById(idChamp(cle.split('[')[0])))?.focus()}
          >
            {libelle}
          </button>
        </span>
      ))}
      {generaux.map((cle) => <span key={cle} className="block" data-testid="calx244-refus-general">{erreurs[cle]}</span>)}
    </AlerteEcriture>
  )
}

/** Un verdict : son intitulé, son statut, et le MOTIF du serveur mot pour mot. */
function Verdict({ verdict }) {
  return (
    <li
      className="flex flex-col gap-1 border-b border-border/60 pb-2 last:border-0"
      data-testid={`calx244-verdict-${verdict.code}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{verdict.libelle}</span>
        <Badge
          tone={TONS_STATUT[verdict.statut] ?? 'neutral'}
          data-testid={`calx244-statut-${verdict.code}`}
        >
          {libelleStatut(verdict.statut)}
        </Badge>
      </div>
      <p
        className="text-sm text-muted-foreground"
        data-testid={`calx244-detail-${verdict.code}`}
      >
        {verdict.detail}
      </p>
      {verdict.source
        ? (
          <p className="text-xs text-muted-foreground" data-testid={`calx244-source-${verdict.code}`}>
            {verdict.source}
          </p>
        )
        : null}
    </li>
  )
}

const VOCABULAIRE = { libelles: Object.fromEntries(CHAMPS.map((c) => [c.cle, c.libelle])) }

export default function Raccordement({ calepinageId, lectureSeule = false, fermeture = null } = {}) {
  const motif = motifFermeture(fermeture) // FERMETURE — les mots de l'atelier, pas « conception figée » hors devis figé
  const { id: idRoute } = useParams()
  const id = calepinageId ?? idRoute

  // ACAL2075 — une lecture en panne nomme la simulation et le geste (phrase partagée), « Réessayer » la relance.
  const { data, loading, error, refetch } = useResource(
    () => calepinageApi.calepinages.raccordement(id), id,
    { select: (r) => r.data, errorMessage: messageLectureSimulation },
  )

  /* `brouillon` reste `null` tant que rien n'est tapé : la saisie affichée
     est alors celle du SERVEUR, sans aucun état recopié dans un effet. */
  const [brouillon, setBrouillon] = useState(null)
  const [blocPoste, setBlocPoste] = useState(null)
  const [erreurs, setErreurs] = useState({})
  // ACAL1188 — une erreur sur un champ du pli expert l'ouvre et y place le focus.
  const pliExpert = useRef(null)
  useEffect(() => {
    const cle = champExpertEnErreur(erreurs)
    if (!cle || !pliExpert.current) return
    pliExpert.current.open = true
    document.getElementById(idChamp(cle.split('[')[0]))?.focus()
  }, [erreurs])

  const bloc = blocPoste ?? data
  const saisie = brouillon ?? bloc?.saisie ?? {}
  // R105-7 — le raccordement a son propre jeton (`empreinte` de sa saisie stockée), au même mécanisme que l'entrée électrique.
  const lecture = useMemo(() => ({ entree: bloc?.saisie ?? {}, empreinte: bloc?.empreinte ?? null }), [bloc])
  const { ecrire, enCours: enregistrement, conflits, garder, recharger } = useEcritureElectrique(id, {
    porte: PORTE_RACCORDEMENT,
    vocabulaire: VOCABULAIRE,
    relire: () => { setBlocPoste(null); setBrouillon(null); return refetch() },
  })
  const calcul = bloc?.calcul ?? {}
  const verdicts = Array.isArray(bloc?.verdicts) ? bloc.verdicts : []
  // ACAL1188 — l'alerte demande de déclarer le dispositif : le pli qui porte le champ s'ouvre.
  const limitationInjectionAAlerte = verdicts.some((v) => v.code === 'limitation_injection' && v.statut === 'alerte')

  const modifier = (cle, valeur) => {
    setBrouillon({ ...saisie, [cle]: valeur })
  }

  // ACAL158 — reprendre = remplir le brouillon (puissance, phases), JAMAIS poster.
  const proposition = bloc?.proposition_lead ?? null
  const reprendreLead = () => {
    if (!proposition) return
    setBrouillon({
      ...saisie,
      puissance_souscrite_kva: proposition.puissance_souscrite_kva ?? saisie.puissance_souscrite_kva ?? null,
      phases: proposition.phases ?? saisie.phases ?? null,
    })
  }

  const enregistrer = (evenement) => {
    evenement.preventDefault()
    setErreurs({})
    ecrire({
      corps: corpsDeSaisie(saisie),
      depart: corpsDeSaisie(bloc?.saisie),
      lecture,
      // ACAL2062 — l'alerte flottante nomme le champ avec le libellé du bandeau, jamais la clé.
      config: { libelleDeChamp: libelleDuRefus },
      apres: (reponse) => {
        setBlocPoste(reponse?.data ?? null)
        setBrouillon(null)
        return reponse ? undefined : refetch() // sans réponse, le bloc enregistré se relit
      },
      refus: (err, phrase) => {
        const donnees = err?.response?.data
        const parChamp = erreursParChamp(donnees)
        if (phrase) setErreurs({ sansReponse: phrase })
        else {
          setErreurs(Object.keys(parChamp).length > 0
            ? parChamp
            : { raccordement: 'Raccordement non enregistré : le serveur n’a pas accepté la saisie.' })
        }
      },
    })
  }

  if (loading) {
    return (
      <>
        <RetourAtelier calepinageId={id} cle="raccordement" />
        <Spinner />
      </>
    )
  }
  if (error) {
    return (
      <>
        <RetourAtelier calepinageId={id} cle="raccordement" />
        <p className="text-sm text-destructive" data-testid="calx244-erreur">{error}</p>
        <Button variant="outline" onClick={refetch} data-testid="cal-reessayer-lecture">Réessayer</Button>
      </>
    )
  }

  return (
    <>
      <RetourAtelier calepinageId={id} cle="raccordement" />
      <Card className="flex flex-col gap-4 p-4" data-testid="calx244-panneau">
        <header className="flex items-center gap-2">
          <PlugZap size={16} aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold">Raccordement réseau</h2>
            <p className="text-sm text-muted-foreground">
              Ce que votre contrat avec le distributeur impose, et ce que cela
              change pour l’installation.
            </p>
          </div>
        </header>

        <BandeauRefus erreurs={erreurs} />

        <RegimeEtInjection
          regime={bloc?.regime ?? null}
          injection={bloc?.injection ?? null}
          injectionMotif={bloc?.injection_motif ?? null}
        />

        <PropositionLead
          proposition={proposition}
          peutReprendre={saisieVide(bloc?.saisie)}
          onReprendre={reprendreLead}
          lectureSeule={lectureSeule}
          motif={motif}
        />

        <p className="text-xs text-muted-foreground" data-testid="acal156-note-simulation">
          {'Le cos φ imposé et le plafond d’injection enregistrés ici sont lus par la simulation '
            + '(autoconsommation et batterie) : après un changement, relancez-la — le panneau '
            + 'Production signale un résultat périmé.'}
        </p>

        <ZoneEcriture>
        <form className="flex flex-col gap-3" onSubmit={enregistrer} data-testid="calx244-formulaire">
          <fieldset disabled={lectureSeule} className="grid gap-3 sm:grid-cols-2">
            {CHAMPS.filter((champ) => !champ.expert).map((champ) => (
              <ChampRaccordement key={champ.cle} champ={champ} saisie={saisie} bloc={bloc}
                erreurs={erreurs} modifier={modifier} />
            ))}
          </fieldset>
          {/* ACAL830 — limites du distributeur : replié, niveau expert ; ouvert si une valeur y est déjà saisie. */}
          <details ref={pliExpert} open={limitesDistributeurSaisies(bloc?.saisie) || limitationInjectionAAlerte || undefined} data-testid="acal830-limites">
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">
              Limites imposées par le distributeur
            </summary>
            <fieldset disabled={lectureSeule} className="grid gap-3 pt-2 sm:grid-cols-2">
              {CHAMPS.filter((champ) => champ.expert).map((champ) => (
                <ChampRaccordement key={champ.cle} champ={champ} saisie={saisie} bloc={bloc}
                  erreurs={erreurs} modifier={modifier} />
              ))}
            </fieldset>
          </details>
          <AvisConflit conflits={conflits} onGarder={garder} onRecharger={recharger} lectureSeule={lectureSeule || enregistrement} />
          <div>
            <Button
              type="submit"
              disabled={enregistrement || lectureSeule}
              title={lectureSeule ? motif : undefined}
              data-testid="calx244-enregistrer"
            >
              {enregistrement ? 'Enregistrement…' : 'Enregistrer le raccordement'}
            </Button>
          </div>
        </form>
        </ZoneEcriture>

        <section className="flex flex-wrap gap-4 text-sm" data-testid="calx244-calcul">
          <span>
            {'Élévation de tension : '}
            <strong data-testid="calx244-elevation">
              {formatPercent(calcul.elevation_pct, { decimals: 2 })}
            </strong>
            <Pourquoi cle="electrique.elevation_tension" valeurs={bloc} />
          </span>
          <span>
            {'Marge à la limite : '}
            <strong data-testid="calx244-marge">
              {formatPercent(calcul.ecart_limite_pct, { decimals: 2 })}
            </strong>
            <Pourquoi cle="electrique.marge_limite" valeurs={bloc} />
          </span>
          <span>
            {'Puissance injectée : '}
            <strong data-testid="calx244-injectee">
              {calcul.puissance_injectee_kva === null || calcul.puissance_injectee_kva === undefined
                ? '—'
                : `${formatNumber(calcul.puissance_injectee_kva, { decimals: 1 })} kVA`}
            </strong>
            <Pourquoi cle="electrique.puissance_injectee" valeurs={bloc} />
          </span>
          <span>
            {'Déséquilibre entre phases : '}
            <strong data-testid="calx244-desequilibre">
              {formatPercent(calcul.desequilibre_pct, { decimals: 2 })}
            </strong>
            <Pourquoi
              cle="electrique.desequilibre_phases"
              valeurs={bloc}
              motif={calcul.desequilibre_pct === null || calcul.desequilibre_pct === undefined
                ? verdicts.find((v) => v.code === 'desequilibre_phases')?.detail ?? null
                : null}
            />
          </span>
        </section>

        <ul className="flex flex-col gap-2" data-testid="calx244-verdicts">
          {verdicts.map((verdict) => (
            <Verdict key={verdict.code} verdict={verdict} />
          ))}
        </ul>
      </Card>
    </>
  )
}
