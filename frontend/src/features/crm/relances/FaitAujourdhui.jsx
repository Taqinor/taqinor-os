import { useEffect, useId, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import crmApi from '../../../api/crmApi'
import { Button, Spinner } from '../../../ui'
import { formatNumber } from '../../../lib/format'
import { lignesEntieres } from './suiviApi'
import BlocPanne from './BlocPanne'
import { heureTraite, messageRefus } from './brouillonTouche'
import { heureLisible } from './datesSuivi'
import { erreursDuRefus } from './refusGeste'

/* L5S-286 / L5S-147 — « Fait aujourd'hui », sous la file, repliée. Le compte est celui du bloc `file` ; la
   liste est lue à l'ouverture (`scope=faites`), donc elle survit à un rechargement. `annulation` (servie)
   dit si le geste se défait, sinon pourquoi : aucune règle de délai n'est recopiée ici. */

// La fiche d'exemple de la prise en main peut précéder la liste : hors compteurs, elle n'y figure pas. Un
// serveur qui ne connaît pas `faites` répond la file DUE : jamais présentée comme faite.
async function lireFaites(owner) {
  const lignes = lignesEntieres(await crmApi.getRelanceEtapesDues({ scope: 'faites', ...(owner && { owner }) }, { suppressErrorToast: true })).filter((l) => !l.exemple)
  if (lignes.some((l) => l.statut !== 'fait')) throw new Error('scope=faites non servi')
  return lignes
}

function LigneFaite({ etape, refus, busy, onAnnuler }) {
  const a = heureLisible(heureTraite(etape.traite_le))
  const { possible, motif } = etape.annulation ?? {}
  return (
    <li className="cs-faite" data-testid="ligne-faite">
      <Check className="cs-faite__coche size-4" aria-hidden="true" />
      {a && <span className="cs-faite__heure"><bdi dir="ltr">{a}</bdi></span>}
      <p className="cs-faite__texte">
        <b><bdi>{etape.lead_nom}</bdi></b> {etape.libelle}
        {etape.traite_par_nom && <>, par <bdi>{etape.traite_par_nom}</bdi></>}
      </p>
      {possible
        ? (
          <Button
            type="button" size="sm" variant="outline" disabled={busy}
            aria-label={`Annuler : ${etape.lead_nom}, ${etape.libelle}`} onClick={() => onAnnuler(etape.id)}
          >
            Annuler
          </Button>
        )
        : motif && <span className="cs-faite__motif">{motif}</span>}
      {refus && <p role="alert" className="cs-faite__refus">{refus}</p>}
    </li>
  )
}

/** `compte` : `file.traitees_aujourdhui`, ou `null` quand l'écran ne lit pas la file (`/crm/relances`) : la section
 *  ne dit son nombre qu'une fois ouverte, celui de sa propre liste : aucune lecture de plus à l'arrivée. `owner` : le responsable choisi ; `lueA` : instant de la dernière lecture de la file (une file relue
 *  relit la section ouverte) ; `onAnnuler(id)` : promesse, rejetée avec le refus du serveur. */
export default function FaitAujourdhui({ compte = null, owner = null, lueA, onAnnuler }) {
  const [ouvert, setOuvert] = useState(false)
  const [lignes, setLignes] = useState(null)
  const [erreur, setErreur] = useState(false)
  const [essai, setEssai] = useState(0)
  const [busyId, setBusyId] = useState(null)
  const [refus, setRefus] = useState(null)
  const id = useId()

  useEffect(() => {
    if (!ouvert) return undefined
    let active = true
    lireFaites(owner)
      .then((lues) => {
        if (active) { setLignes(lues); setErreur(false) }
      })
      .catch(() => { if (active) setErreur(true) })
    return () => { active = false }
  }, [ouvert, lueA, essai, owner])

  const nombre = compte ?? lignes?.length ?? null

  const annuler = async (etapeId) => {
    setBusyId(etapeId)
    setRefus(null)
    try {
      await onAnnuler(etapeId)
      setLignes((prev) => prev.filter((l) => l.id !== etapeId))
    } catch (err) {
      const nomme = Object.values(erreursDuRefus(err) ?? err?.response?.data?.erreurs ?? {}).flat()[0]
      setRefus({ id: etapeId, message: nomme || messageRefus(err) })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="cs-faites" data-testid="fait-aujourdhui">
      <h2>
        <button
          type="button" className="cs-faites__titre focus-ring" aria-expanded={ouvert} aria-controls={id}
          onClick={() => setOuvert((o) => !o)}
        >
          <span>Fait aujourd&apos;hui</span>{' '}
          {nombre !== null && (
            <span className="cs-faites__compte">
              {formatNumber(nombre)} {nombre > 1 ? 'étapes' : 'étape'}
              {/* L5S-286 — la mention de la maquette ; au téléphone, le compte seul. 24 h : la règle du serveur. */}
              <span className="cs-faites__long"> {nombre > 1 ? 'faites' : 'faite'}, annulables pendant 24&nbsp;h</span>
            </span>
          )}
          <ChevronDown className="size-4" aria-hidden="true" />
        </button>
      </h2>
      <div id={id} hidden={!ouvert}>
        {erreur && (
          <BlocPanne role={lignes ? 'status' : 'alert'} className="mb-2" onReessayer={() => setEssai((n) => n + 1)}>
            {lignes
              ? 'Pas à jour : le serveur n’a pas répondu.'
              : 'Les étapes faites aujourd’hui n’ont pas pu être chargées.'}
          </BlocPanne>
        )}
        {!lignes && !erreur && <Spinner />}
        {lignes?.length === 0 && <p className="cs-faites__vide">Rien pour l&apos;instant.</p>}
        {lignes?.length > 0 && (
          <ul>
            {lignes.map((etape) => (
              <LigneFaite
                key={etape.id} etape={etape} busy={busyId === etape.id} onAnnuler={annuler}
                refus={refus?.id === etape.id ? refus.message : null}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
