import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { SlidersHorizontal } from 'lucide-react'
import calepinageApi from '../../../api/calepinageApi'
import { Button, Card, Input, Label, Spinner } from '../../../ui'
import RetourAtelier from '../atelier/RetourAtelier'
import { AvisConflit, AvisReseau, AvisRetrouvees } from './AvisSaisies'
import {
  CHAMPS, EXIGENCE, GRANDEURS, nombreFr, propositionTemperatures,
} from './SaisiesElectriques.helpers'
import { useSaisiesElectriques } from './useSaisiesElectriques'
import { motifFermeture } from '../conflitEcriture'

/* ============================================================================
   ACAL153 — L'ONGLET « SAISIES ÉLECTRIQUES » DE L'ATELIER.
   ----------------------------------------------------------------------------
   Températures du site, longueurs de liaison, phases, régime de neutre, transformateur,
   exigence du marché et options du calcul — pré-remplis depuis l'entrée STOCKÉE
   (`GET entree-electrique/`), postés par `POST entree-electrique/` (fusion par clé côté
   serveur : seules les clés changées partent, avec le jeton de version lu ; l'état et
   l'écriture vivent dans `useSaisiesElectriques`). Le refus d'un champ s'affiche SOUS ce
   champ, mot pour mot ; un champ vidé envoie `null`, JAMAIS 0. Aucun calcul, aucun appel
   stock côté écran.
   ========================================================================== */

const idChamp = (cle) => `acal153-champ-${cle}`

function Champ({ cle, libelle, unite, genre, valeur, erreur, onChange, id = idChamp(cle) }) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{unite ? `${libelle} (${unite})` : libelle}</Label>
      {genre === 'booleen'
        ? (
          <select
            id={id}
            value={valeur}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={erreur ? 'true' : undefined}
            className="w-full rounded border border-border bg-background px-2 py-1 text-sm text-foreground"
          >
            <option value="">— non précisé —</option>
            <option value="oui">oui</option>
            <option value="non">non</option>
          </select>
        )
        : (
          <Input
            id={id}
            type={genre === 'nombre' ? 'number' : 'text'}
            step={genre === 'nombre' ? 'any' : undefined}
            invalid={Boolean(erreur)}
            aria-describedby={erreur ? `${id}-erreur` : undefined}
            value={valeur}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
      {erreur
        ? <p id={`${id}-erreur`} className="text-xs text-destructive" data-testid={`acal153-erreur-${cle}`}>{erreur}</p>
        : null}
    </div>
  )
}

/** Un calepinage, un formulaire : changer de calepinage repart d'un état neuf (la saisie de l'un ne passe pas à l'autre). */
export default function SaisiesElectriques({ calepinageId, lectureSeule = false, fermeture = null } = {}) {
  const { id: idRoute } = useParams()
  const id = calepinageId ?? idRoute
  return <FormulaireSaisies key={id} id={id} lectureSeule={lectureSeule} fermeture={fermeture} />
}

function FormulaireSaisies({ id, lectureSeule, fermeture }) {
  const {
    entree, saisie, erreurs, erreurLecture, enregistrement, message, conflits, retrouvees, changer, enregistrer, quitterChamp,
    garder, recharger, abandonner, horsLigne, relireEntree,
  } = useSaisiesElectriques(id, { lectureSeule })
  // ACAL974 — la proposition du serveur (`temperatures` de evaluer-electrique), facultative.
  const [temperatures, setTemperatures] = useState(null)

  // ACAL974 — rien à proposer quand une saisie est enregistrée ; une erreur n'affiche rien.
  const sansTemperatures = entree && entree.temperature_min_c == null && entree.temperature_max_c == null
  useEffect(() => {
    if (!sansTemperatures) return undefined
    let monte = true
    Promise.resolve()
      .then(() => calepinageApi.calepinages.evaluerElectrique(id, {}))
      .then((res) => { if (monte) setTemperatures(res?.data?.temperatures ?? null) })
      .catch(() => {})
    return () => { monte = false }
  }, [id, sansTemperatures])

  const poser = (cle, valeur) => changer((s) => ({ ...s, [cle]: valeur }))
  const poserSous = (bloc, cle, valeur) => changer((s) => ({ ...s, [bloc]: { ...s[bloc], [cle]: valeur } }))
  const poserGrandeur = (cle, champ, valeur) => changer((s) => ({
    ...s,
    transformateur: { ...s.transformateur, [cle]: { ...s.transformateur[cle], [champ]: valeur } },
  }))

  const soumettre = (evenement) => {
    evenement.preventDefault()
    enregistrer()
  }
  // R105-1 — comme à l'étape Toit : le champ quitté s'enregistre. Le clic sur « Enregistrer » le fait déjà ;
  // « Abandonner ma saisie » (`data-sans-envoi`) ne doit rien écrire, même parti d'un champ.
  const surSortie = ({ target, relatedTarget, currentTarget }) => {
    if (!target.matches('input, select') || relatedTarget?.type === 'submit') return
    if (relatedTarget?.closest?.('[data-sans-envoi]')) return
    quitterChamp([...currentTarget.elements].some((el) => el.validity?.badInput))
  }

  if (erreurLecture) {
    return (
      <>
        <RetourAtelier calepinageId={id} cle="saisies-electriques" />
        <p className="text-sm text-destructive" data-testid="acal153-erreur">{erreurLecture}</p>
        <button type="button" onClick={relireEntree}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-text underline">Réessayer</button>
      </>
    )
  }
  if (!saisie) {
    return (
      <>
        <RetourAtelier calepinageId={id} cle="saisies-electriques" />
        <Spinner />
      </>
    )
  }
  const groupes = [...new Set(CHAMPS.map((c) => c.groupe))]
  const proposition = propositionTemperatures(temperatures, entree)

  // Un refus s'affiche SOUS son champ ; celui qu'aucun champ ne porte reste en bandeau.
  const connues = new Set([
    ...CHAMPS.flatMap((c) => (c.dans ? [`${c.dans}.${c.cle}`, c.dans] : [c.cle])),
    'exigence_marche', ...EXIGENCE.map((c) => `exigence_marche.${c.cle}`),
    'transformateur', 'transformateur.declare',
    ...GRANDEURS.flatMap((g) => ['', '.valeur', '.source', '.reference'].map((s) => `transformateur.${g.cle}${s}`)),
  ])
  const sansChamp = Object.entries(erreurs).filter(([cle]) => !connues.has(cle))
  const erreurDe = (c) => erreurs[c.dans ? `${c.dans}.${c.cle}` : c.cle] ?? (c.dans ? erreurs[c.dans] : undefined)
  const erreurGrandeur = (cle) => ['.valeur', '.source', '.reference', '']
    .map((s) => erreurs[`transformateur.${cle}${s}`]).find(Boolean)

  return (
    <>
      <RetourAtelier calepinageId={id} cle="saisies-electriques" />
      <Card className="flex flex-col gap-4 p-4" data-testid="acal153-panneau">
        <header className="flex items-center gap-2">
          <SlidersHorizontal size={16} aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold">Saisies électriques</h2>
            <p className="text-sm text-muted-foreground">
              Ce que le calcul électrique ne peut pas deviner : relu du serveur, jamais complété ici.
              Un champ laissé vide reste « non saisi ».
            </p>
          </div>
        </header>

        {sansChamp.length
          ? (
            <p role="alert" className="text-sm text-destructive" data-testid="acal153-bandeau">
              {sansChamp.map(([, texte]) => texte).join(' ')}
            </p>
          ) : null}
        <AvisReseau texte={horsLigne} enCours={enregistrement} onReessayer={() => enregistrer()} />
        <AvisRetrouvees visibles={retrouvees} onAbandonner={abandonner} />
        <AvisConflit conflits={conflits} onGarder={garder} onRecharger={recharger} lectureSeule={lectureSeule} />

        <form className="flex flex-col gap-4" onSubmit={soumettre} onBlur={surSortie} data-testid="acal153-formulaire">
          {groupes.map((groupe) => (
            <fieldset key={groupe} disabled={lectureSeule} className="flex flex-col gap-3">
              <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{groupe}</legend>
              {groupe === 'Site' && proposition
                ? (
                  <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="acal974-proposition">
                    {proposition.etat === 'proposee'
                      ? (
                        <>
                          <p>
                            {`Proposée — à confirmer : ${nombreFr(proposition.froid)} °C / ${nombreFr(proposition.chaud)} °C`
                              + (proposition.noct ? ' (TMY + NOCT de la fiche)' : `, tirée de PVGIS. ${proposition.detail}`)}
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            data-testid="acal974-utiliser"
                            onClick={() => changer((s) => ({
                              ...s,
                              temperature_min_c: String(proposition.froid),
                              temperature_max_c: String(proposition.chaud),
                            }))}
                          >
                            Utiliser ces températures
                          </Button>
                        </>
                      )
                      : <p>Température du site non établie : saisissez-la.</p>}
                  </div>
                ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                {CHAMPS.filter((c) => c.groupe === groupe).map((c) => (
                  <Champ
                    key={c.cle}
                    cle={c.cle}
                    libelle={c.libelle}
                    unite={c.unite}
                    genre={c.genre}
                    valeur={saisie[c.cle]}
                    erreur={erreurDe(c)}
                    onChange={(v) => poser(c.cle, v)}
                  />
                ))}
              </div>
            </fieldset>
          ))}

          <fieldset disabled={lectureSeule} className="flex flex-col gap-3" data-testid="acal153-exigence">
            <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Exigence du marché</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {EXIGENCE.map((c) => (
                <Champ
                  key={c.cle}
                  id={idChamp(`exigence-${c.cle}`)}
                  cle={`exigence_marche.${c.cle}`}
                  libelle={c.libelle}
                  genre={c.genre}
                  valeur={saisie.exigence[c.cle]}
                  erreur={erreurs[`exigence_marche.${c.cle}`] ?? erreurs.exigence_marche}
                  onChange={(v) => poserSous('exigence', c.cle, v)}
                />
              ))}
            </div>
          </fieldset>

          <fieldset disabled={lectureSeule} className="flex flex-col gap-3" data-testid="acal153-transformateur">
            <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Transformateur</legend>
            <Champ
              id={idChamp('transformateur-declare')}
              cle="transformateur.declare"
              libelle="Un transformateur est déclaré"
              genre="booleen"
              valeur={saisie.transformateur.declare}
              erreur={erreurs['transformateur.declare'] ?? erreurs.transformateur}
              onChange={(v) => poserSous('transformateur', 'declare', v)}
            />
            {GRANDEURS.map((g) => (
              <div key={g.cle} className="flex flex-col gap-1" data-testid={`acal153-grandeur-${g.cle}`}>
                <div className="grid gap-3 sm:grid-cols-3">
                  {['valeur', 'source', 'reference'].map((champ) => (
                    <div key={champ} className="flex flex-col gap-1">
                      <Label htmlFor={idChamp(`${g.cle}-${champ}`)}>
                        {champ === 'valeur' ? `${g.libelle} (${g.unite})` : `${g.libelle} — ${champ === 'source' ? 'source' : 'référence'}`}
                      </Label>
                      <Input
                        id={idChamp(`${g.cle}-${champ}`)}
                        type={champ === 'valeur' ? 'number' : 'text'}
                        step={champ === 'valeur' ? 'any' : undefined}
                        invalid={Boolean(erreurs[`transformateur.${g.cle}.${champ}`])}
                        value={saisie.transformateur[g.cle][champ]}
                        onChange={(e) => poserGrandeur(g.cle, champ, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
                {erreurGrandeur(g.cle)
                  ? <p className="text-xs text-destructive" data-testid={`acal153-erreur-${g.cle}`}>{erreurGrandeur(g.cle)}</p>
                  : null}
              </div>
            ))}
          </fieldset>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={enregistrement || lectureSeule || Boolean(conflits)} title={lectureSeule ? motifFermeture(fermeture) : undefined} className={lectureSeule ? 'disabled:pointer-events-auto' : undefined} data-testid="acal153-enregistrer">
              {enregistrement ? 'Enregistrement…' : 'Enregistrer les saisies'}
            </Button>
            <p role="status" className="text-sm text-muted-foreground" data-testid="acal153-etat">{message}</p>
          </div>
        </form>
      </Card>
    </>
  )
}
