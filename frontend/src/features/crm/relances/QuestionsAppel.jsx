// Les questions du panneau d'appel (`PanneauScriptAppel.jsx`) : le texte d'une
// question, sa saisie, les sous-questions « propres à l'activité » et la
// section qui les liste. Aucun état ici : tout descend du panneau par
// propriétés.
import { Check } from 'lucide-react'
import { Button, Input } from '../../../ui'
import BoutonDore from './BoutonDore'
import BoutonChoix from './BoutonChoix'
import fieldLabels from '../workspace/fieldLabels'
import { COMMERCIAL_CATEGORY_QUESTIONS } from '../../ventes/solar'
import {
  texteQuestion, decouperQuestion, normaliserSaisie, AUCUNE_QUESTION,
  CONSIGNE_OUVERT_24H, CONSIGNE_CONTRAT_INCONNU, CONSIGNE_HMT_INCONNUE,
} from './appelGuidance'

/** Le texte de la question : le `help_text` servi ; à défaut (colonne sans
 *  question écrite, ex. `pompe_cv`), le libellé que la FICHE affiche pour ce
 *  champ (`fieldLabels`) plutôt que le `verbose_name` technique. Découpé en
 *  `{ question, consigne }` : la question seule se lit au client, la
 *  consigne (remarques internes du `help_text`) s'affiche en retrait. */
/** CSV2 — l'unité affichée à côté des saisies de facture : la question parle
 *  de dirhams ET de kWh, la case ne prend qu'une unité (jamais « 12 000 » MAD
 *  tapé dans la case des kWh). */
const UNITES_SAISIE = Object.freeze({
  conso_mensuelle_kwh: 'kWh / mois',
  facture_hiver: 'MAD / mois',
})

const PERIODES_FACTURE = Object.freeze([
  { valeur: 'mensuelle', libelle: '1 mois' },
  { valeur: 'bimestrielle', libelle: '2 mois' },
])

function texteDeLaQuestion(entree) {
  return decouperQuestion(
    entree?.question || fieldLabels[entree?.champ]?.label || texteQuestion(entree))
}

/** L5S-156 — la réponse est sur la fiche : une coche à sa place, aucun message. */
function Coche() {
  return <Check className="cs-appel__coche size-4" role="img" aria-label="Réponse enregistrée" aria-hidden={false} />
}

/** CSV1 — la définition (type, options) d'une sous-question d'activité, lue
 *  dans la table du générateur (`COMMERCIAL_CATEGORY_QUESTIONS`, lecture seule :
 *  aucune seconde table de types). Catégorie connue d'abord, sinon la première
 *  catégorie qui porte cette clé. */
function definitionSousQuestion(categorie, cle) {
  const dans = (liste) => (liste || []).find((q) => q.key === cle)
  const trouve = dans(COMMERCIAL_CATEGORY_QUESTIONS[categorie])
    || Object.values(COMMERCIAL_CATEGORY_QUESTIONS).map(dans).find(Boolean)
  return trouve || { key: cle, type: 'text' }
}

/** CSV13 — les clés que le moteur C&I lit pour la courbe : des HEURES
 *  (`[[début, fin]]`, heures civiles, deux cases) et des DATES (`AAAA-MM-JJ`,
 *  le moteur y lit le mois et le jour). Aucune n'a de type dans la table du
 *  générateur : le type vient de la clé servie. */
const CLES_PLAGE_HEURES = Object.freeze(['heures', 'heures_cuisson', 'heures_garde'])
const CLES_DATE = Object.freeze(['fermeture_du', 'fermeture_au'])

/** CSV1 — « réponses propres à l'activité » : UNE entrée par clé encore vide,
 *  chaque réponse réécrit l'objet FUSIONNÉ `{...existant, cle: valeur}` (le PATCH
 *  remplace tout le JSON). Booléens en vrai/faux JSON, nombres numériques,
 *  choix en chaîne. */
function SousQuestions({
  entree, existant, categorie, saisies, occupe, onSaisie, onEcrire, erreur, onErreur, faite,
}) {
  const ecrire = (cle, valeur) => onEcrire({ ...existant, [cle]: valeur })
  const enregistrerPlage = (sous) => {
    const cle = `${entree.champ}.${sous.cle}`
    const [debut, fin] = ['de', 'a'].map((bout) => String(saisies[`${cle}.${bout}`] ?? '').trim())
    const bornes = [debut, fin].map((v) => (v === '' ? NaN : Number(v.replace(',', '.'))))
    if (bornes.some((h) => !Number.isFinite(h) || h < 0 || h > 24) || bornes[0] === bornes[1]) {
      onErreur(`${decouperQuestion(sous.libelle).question} : indiquez deux heures différentes, de 0 à 24.`)
      return
    }
    ecrire(sous.cle, [bornes])
  }
  const enregistrerLibre = (sous, def) => {
    const brut = saisies[`${entree.champ}.${sous.cle}`] ?? ''
    if (def.type === 'number') {
      const { valeur, erreur: e } = normaliserSaisie({ ...sous, libelle: sous.libelle, nature: 'nombre' }, brut)
      if (e) { onErreur(e); return }
      ecrire(sous.cle, Number(valeur))
      return
    }
    const texte = String(brut).trim()
    if (!texte) { onErreur(`« ${sous.libelle} » : saisissez la réponse avant d’enregistrer.`); return }
    ecrire(sous.cle, texte)
  }
  return (
    <div className="flex flex-col gap-2" data-testid={`question-appel-${entree.champ}`}>
      <p className="text-sm text-foreground">{faite && <Coche />}{texteDeLaQuestion(entree).question}</p>
      {entree.sous_questions.map((sous) => {
        const def = definitionSousQuestion(categorie, sous.cle)
        const id = `panneau-appel-${entree.champ}-${sous.cle}`
        const { question: libelle } = decouperQuestion(sous.libelle)
        return (
          <div key={sous.cle} className="flex flex-col gap-1" data-testid={`sous-question-${sous.cle}`}>
            {def.type === 'bool' || def.type === 'select' ? (
              <p className="text-sm text-foreground">{libelle}</p>
            ) : (
              <label className="text-sm text-foreground" htmlFor={id}>{libelle}</label>
            )}
            {def.type === 'bool' ? (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={libelle}>
                {[{ v: true, l: 'Oui' }, { v: false, l: 'Non' }].map((c) => (
                  <Button
                    key={String(c.v)} type="button" size="sm" variant="outline"
                    disabled={occupe} onClick={() => ecrire(sous.cle, c.v)}
                  >
                    {c.l}
                  </Button>
                ))}
              </div>
            ) : def.type === 'select' ? (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={libelle}>
                {(def.options || []).map((c) => (
                  <Button
                    key={c.value} type="button" size="sm" variant="outline"
                    disabled={occupe} onClick={() => ecrire(sous.cle, c.value)}
                  >
                    {c.label}
                  </Button>
                ))}
              </div>
            ) : CLES_PLAGE_HEURES.includes(sous.cle) ? (
              <div className="flex flex-wrap items-center gap-1.5" data-testid={`plage-${sous.cle}`}>
                {[['de', 'De', 'début'], ['a', 'à', 'fin']].map(([bout, mot, nom]) => (
                  <label key={bout} className="flex items-center gap-1 text-sm text-muted-foreground">
                    {mot}
                    <Input
                      className="w-20" inputMode="decimal" aria-label={`${libelle} — ${nom}`}
                      value={typeof saisies[`${entree.champ}.${sous.cle}.${bout}`] === 'string'
                        ? saisies[`${entree.champ}.${sous.cle}.${bout}`] : ''}
                      onChange={(e) => onSaisie(`${entree.champ}.${sous.cle}.${bout}`, e.target.value)}
                    />
                    h
                  </label>
                ))}
                <BoutonDore type="button" size="sm" disabled={occupe} onClick={() => enregistrerPlage(sous)}>
                  Enregistrer
                </BoutonDore>
              </div>
            ) : CLES_DATE.includes(sous.cle) ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <Input
                  id={id} type="date" className="w-44"
                  value={typeof saisies[`${entree.champ}.${sous.cle}`] === 'string'
                    ? saisies[`${entree.champ}.${sous.cle}`] : ''}
                  onChange={(e) => onSaisie(`${entree.champ}.${sous.cle}`, e.target.value)}
                />
                <BoutonDore
                  type="button" size="sm" disabled={occupe}
                  onClick={() => enregistrerLibre(sous, { type: 'date' })}
                >
                  Enregistrer
                </BoutonDore>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <Input
                  id={id} className="w-44"
                  value={typeof saisies[`${entree.champ}.${sous.cle}`] === 'string'
                    ? saisies[`${entree.champ}.${sous.cle}`] : ''}
                  inputMode={def.type === 'number' ? 'decimal' : undefined}
                  onChange={(e) => onSaisie(`${entree.champ}.${sous.cle}`, e.target.value)}
                />
                <BoutonDore
                  type="button" size="sm" disabled={occupe}
                  onClick={() => enregistrerLibre(sous, def)}
                >
                  Enregistrer
                </BoutonDore>
              </div>
            )}
          </div>
        )
      })}
      {erreur && (
        <p className="text-xs text-danger" role="alert" data-testid={`erreur-question-${entree.champ}`}>
          {erreur}
        </p>
      )}
    </div>
  )
}

function Question({
  entree, saisie, erreur, occupe, onChoix, onSaisie, onEnregistrer, periode, onPeriode, faite, marquer,
}) {
  const id = `panneau-appel-${entree.champ}`
  const { question, consigne } = texteDeLaQuestion(entree)
  // AGR418 — `choix_multiple` (mois d'irrigation…) : des boutons À COCHER, puis
  // « Enregistrer » écrit la LISTE (jamais une seule valeur par clic).
  const multiple = entree.nature === 'choix_multiple' && Array.isArray(entree.choix)
  const coches = multiple && Array.isArray(saisie) ? saisie : []
  const basculer = (valeur) => onSaisie(coches.includes(valeur)
    ? coches.filter((v) => v !== valeur)
    : [...coches, valeur].sort((a, b) => (a > b ? 1 : -1)))
  return (
    <div className="flex flex-col gap-1" data-testid={`question-appel-${entree.champ}`}>
      {Array.isArray(entree.choix) ? (
        <p className="text-sm text-foreground">{faite && <Coche />}{question}</p>
      ) : (
        <label className="text-sm text-foreground" htmlFor={id}>{faite && <Coche />}{question}</label>
      )}
      {consigne && (
        <p className="text-xs text-muted-foreground" data-testid={`consigne-question-${entree.champ}`}>
          {consigne}
        </p>
      )}
      {entree.champ === 'contrat_electricite' && (
        <p className="text-xs text-muted-foreground" data-testid="consigne-contrat-inconnu">
          {CONSIGNE_CONTRAT_INCONNU}
        </p>
      )}
      {entree.champ === 'pompe_hmt_m' && (
        <p className="text-xs text-muted-foreground" data-testid="consigne-hmt-inconnue">
          {CONSIGNE_HMT_INCONNUE}
        </p>
      )}
      {['heure_debut', 'heure_fin'].includes(entree.champ) && (
        <p className="text-xs text-muted-foreground" data-testid={`consigne-24h-${entree.champ}`}>
          {CONSIGNE_OUVERT_24H}
        </p>
      )}
      {multiple ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={entree.libelle}>
            {entree.choix.map((c) => (
              <BoutonChoix
                key={String(c.valeur)} type="button" size="sm"
                choisi={coches.includes(c.valeur)}
                aria-pressed={coches.includes(c.valeur)}
                disabled={occupe} onClick={() => basculer(c.valeur)}
              >
                {c.libelle}
              </BoutonChoix>
            ))}
          </div>
          <BoutonDore
            type="button" size="sm" disabled={occupe || coches.length === 0}
            onClick={() => onChoix(coches)}
          >
            Enregistrer
          </BoutonDore>
          {/* Rejeu CSV11 — « aucun mois de fermeture » est une réponse (`[]`) :
              sans ce bouton l'étape restait ouverte et cachait les questions
              d'activité qui la suivent. */}
          {entree.champ === 'fermeture_mois' && (
            <Button
              type="button" size="sm" variant="outline" disabled={occupe}
              data-testid="fermeture-aucun-mois" onClick={() => onChoix([])}
            >
              Aucun mois
            </Button>
          )}
        </div>
      ) : Array.isArray(entree.choix) ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={entree.libelle}>
          {entree.choix.map((c) => {
            const pris = marquer && saisie === c.valeur
            const Bouton = marquer ? BoutonChoix : Button
            return (
              <Bouton
                key={String(c.valeur)} type="button" size="sm" {...(marquer ? { choisi: pris, 'aria-pressed': pris } : { variant: 'outline' })}
                disabled={occupe} onClick={() => onChoix(c.valeur)}
              >
                {c.libelle}
              </Bouton>
            )
          })}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          <Input
            id={id} className="w-44" value={typeof saisie === 'string' ? saisie : ''}
            invalid={Boolean(erreur)}
            inputMode={entree.nature === 'nombre' ? 'decimal' : undefined}
            onChange={(e) => onSaisie(e.target.value)}
          />
          {onPeriode ? (
            <>
              <span className="text-sm text-muted-foreground">MAD pour</span>
              <div
                className="flex gap-1.5" role="group" aria-label="La facture couvre"
                data-testid={`periode-${entree.champ}`}
              >
                {PERIODES_FACTURE.map((p) => (
                  <BoutonChoix
                    key={p.valeur} type="button" size="sm"
                    choisi={periode === p.valeur}
                    aria-pressed={periode === p.valeur}
                    disabled={occupe} onClick={() => onPeriode(p.valeur)}
                  >
                    {p.libelle}
                  </BoutonChoix>
                ))}
              </div>
            </>
          ) : UNITES_SAISIE[entree.champ] && (
            <span className="text-sm text-muted-foreground" data-testid={`unite-${entree.champ}`}>
              {UNITES_SAISIE[entree.champ]}
            </span>
          )}
          <BoutonDore type="button" size="sm" disabled={occupe} onClick={onEnregistrer}>
            Enregistrer
          </BoutonDore>
        </div>
      )}
      {entree.complements?.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Ensuite, selon la réponse : {entree.complements
            .map((c) => fieldLabels[c.champ]?.label || c.libelle).join(', ')}.
        </p>
      )}
      {erreur && (
        <p className="text-xs text-danger" role="alert" data-testid={`erreur-question-${entree.champ}`}>
          {erreur}
        </p>
      )}
    </div>
  )
}

/** Une question posée : l'étape à saisies groupées, les sous-questions
 *  d'activité ou la question simple. L'état (saisies, erreurs, écritures) vit
 *  dans le panneau et arrive par propriétés. */
export function QuestionPosee({ entree, ...contexte }) {
  const {
    leadId, prefill, objetsEcrits, saisies, erreurs, enCours, periodes,
    setSaisies, setErreurs, setPeriodes, ecrire, choisir, avecPeriode,
    enregistrerLibre, ecrites,
  } = contexte
  const faite = Boolean(ecrites && Object.hasOwn(ecrites, entree.champ))
  return entree.complementsVisibles ? (
    // CSV2 — l'étape facture : la question une fois, puis les DEUX saisies
    // (dirhams et kWh) côte à côte, chacune étiquetée de son unité.
    <div key={entree.champ} className="flex flex-col gap-2" data-testid="groupe-appel-visible">
      <p className="text-sm text-foreground">{texteDeLaQuestion(entree).question}</p>
      {[entree, ...entree.complements].map((c) => (
        <QuestionPosee
          key={c.champ}
          entree={{ ...c, question: '', complements: [], complementsVisibles: false }}
          {...contexte}
        />
      ))}
    </div>
  ) : entree.sous_questions?.length > 0 ? (
    <SousQuestions
      key={entree.champ}
      entree={entree}
      existant={objetsEcrits[`${leadId}.${entree.champ}`] || prefill?.[entree.champ] || {}}
      categorie={prefill?.categorie_commerciale}
      saisies={saisies}
      occupe={Boolean(enCours)}
      erreur={erreurs[entree.champ] || ''} faite={faite}
      onSaisie={(cle, valeur) => {
        setSaisies((s) => ({ ...s, [cle]: valeur }))
        setErreurs((e) => ({ ...e, [entree.champ]: '' }))
      }}
      onErreur={(message) => setErreurs((e) => ({ ...e, [entree.champ]: message }))}
      onEcrire={(objet) => ecrire(entree, objet)}
    />
  ) : (
    <Question
      key={entree.champ}
      entree={entree}
      saisie={saisies[entree.champ] ?? ''}
      erreur={erreurs[entree.champ] || ''} faite={faite} marquer={Boolean(ecrites)}
      occupe={Boolean(enCours)}
      onChoix={(valeur) => choisir(entree, valeur)}
      onSaisie={(valeur) => {
        setSaisies((s) => ({ ...s, [entree.champ]: valeur }))
        setErreurs((e) => ({ ...e, [entree.champ]: '' }))
      }}
      onEnregistrer={() => enregistrerLibre(entree)}
      periode={periodes[entree.champ] || 'mensuelle'}
      onPeriode={avecPeriode(entree)
        ? (valeur) => setPeriodes((p) => ({ ...p, [entree.champ]: valeur })) : undefined}
    />
  )
}

/** La liste ordonnée des questions de l'appel (segment livré). */
export function SectionQuestions({ g, contexte, liste = null }) {
  // Q5 — la présence en journée remonte EN TÊTE : la liste ordonnée ne la
  // répète pas (l'ordre des autres étapes reste celui de CAD162).
  const questions = liste ?? g.questions.filter((q) => !g.enTete || q.champ !== g.enTete.champ)
  return (
    <div className="flex flex-col gap-2" data-testid="questions-appel">
      <p className="font-medium text-foreground">
        {g.phase === 'rappel' ? 'Questions du rappel' : 'Questions de l’appel'}
      </p>
      {questions.length > 0
        ? questions.map((q) => <QuestionPosee key={q.champ} entree={q} {...contexte} />)
        : (liste || !g.enTete) && <p data-testid="aucune-question">{AUCUNE_QUESTION}</p>}
      {/* CAD175 — réponses sans colonne : à NOTER, jamais un champ inventé. */}
      {g.aNoter?.length > 0 && (
        <ul className="ml-4 list-disc" data-testid="a-noter">
          {g.aNoter.map((t) => <li key={t}>{t}</li>)}
        </ul>
      )}
    </div>
  )
}
