import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import calepinageApi from '../../../api/calepinageApi'
import { dateHeureMaroc } from '../../../lib/format'
import RetourAtelier from './RetourAtelier'
import { motifFermeture } from '../conflitEcriture'
import { LIBELLE_SOURCE } from '../SaisiePente.helpers'
import { refusServeur } from '../commun/refusServeur'

/* ============================================================================
   CALX365 — LA REPRISE DE LA VISITE TECHNIQUE, EN ONGLET DE L'ATELIER.
   ----------------------------------------------------------------------------
   CONSTAT. `PhotoSiteCalage.jsx` affichait un état vide invitant à « déposer
   une photo » sans contrôle de dépôt, et rien ne disait au concepteur qu'une
   visite technique VALIDÉE portait déjà des mesures et des photos du toit : il
   les ressaisissait. Parité Scoop Solar — partage bureau/terrain en temps
   réel (https://www.scoop.solar/apps/commercial-solar-site-survey-app/).

   LE CONTRAT EST CELUI DU SERVEUR : `contract_samples/
   calepinage_releve_visite.json` (CALX336), servi par
   `GET/POST calepinages/<pk>/releve-visite/` (CALX364). GET et POST rendent
   la MÊME forme : ce panneau n'enchaîne aucun second appel.

   CE QUE CE PANNEAU NE FAIT JAMAIS
     * convertir ou compléter une mesure (D7) : chaque valeur s'affiche telle
       que saisie sur le toit, avec l'unité DÉCLARÉE par la checklist, ou sans
       unité quand la checklist n'en déclare aucune ;
     * inventer un motif : sans visite validée, il affiche `motif_absence` TEL
       QUEL (le serveur nomme ce qui manque — visite non faite, ou pas encore
       validée, ou calepinage sans lead) ;
     * présenter une autre date à la place du feu vert : `validee_le` peut
       valoir `null` (la visite n'horodate pas encore sa validation), l'écran
       le dit plutôt que d'afficher une date de réalisation à sa place.
   Une reprise DÉJÀ faite désactive le bouton, AVEC sa raison ; le bandeau
   dit la date et l'auteur de la reprise. Un refus du serveur s'affiche SOUS
   le bouton, et le bandeau NOMME le champ fautif (règle du 08/09/2026).
   ========================================================================== */

/** Repli quand le serveur n'a servi AUCUN motif (réponse vide, hors contrat). */
const MOTIF_PAR_DEFAUT = 'Aucune visite technique validée n’est disponible pour ce calepinage.'

/** `AAAA-MM-JJ` → `JJ/MM/AAAA`, sans fuseau (une date n'a pas d'heure). */
function dateLisible(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''))
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || '—')
}

/** La valeur SAISIE, lisible, avec son unité déclarée — jamais convertie. */
function valeurLisible(mesure) {
  const { valeur, unite } = mesure ?? {}
  let texte
  if (valeur === true) texte = 'oui'
  else if (valeur === false) texte = 'non'
  else texte = String(valeur)
  return unite ? `${texte} ${unite}` : texte
}

/** La raison pour laquelle « Reprendre » est désactivé — `null` s'il ne l'est pas. */
function raisonDesactivation(etat) {
  if (!etat || etat.visite_id === null || etat.visite_id === undefined) {
    return etat?.motif_absence || MOTIF_PAR_DEFAUT
  }
  if (etat.deja_repris) {
    return 'Cette visite est déjà reprise dans ce calepinage : une seconde reprise ne créerait rien.'
  }
  return null
}

/* ACAL211 — un relevé DÉJÀ repris dont la visite a changé depuis (`a_jour: false`) : le
   tableau d'écarts nomme, pour chaque mesure qui diverge, la valeur reprise ET la valeur
   actuelle de la visite — plus jamais un « déjà repris » qui laisse croire que tout est à jour. */
function aEcart(etat) {
  return Boolean(etat) && etat.deja_repris === true && etat.a_jour === false
}

function TableauEcarts({ etat }) {
  const ecarts = Array.isArray(etat?.ecart) ? etat.ecart : []
  const mesures = Array.isArray(etat?.mesures) ? etat.mesures : []
  const mesureDe = (code) => mesures.find((m) => m.code === code) ?? { code }
  return (
    <div className="mt-4" data-testid="cal-reprise-ecart">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Écart entre le relevé repris et la visite</p>
      <table className="mt-1 w-full text-left text-sm text-foreground">
        <thead>
          <tr className="text-muted-foreground">
            <th scope="col">Mesure</th>
            <th scope="col">Reprise</th>
            <th scope="col">Visite actuelle</th>
          </tr>
        </thead>
        <tbody>
          {ecarts.map((ligne) => {
            const mesure = mesureDe(ligne.code)
            return (
              <tr key={ligne.code} data-testid={`cal-reprise-ecart-${ligne.code}`}>
                <td>{mesure.libelle || ligne.code}</td>
                <td data-testid={`cal-reprise-ecart-${ligne.code}-releve`}>
                  {valeurLisible({ valeur: ligne.releve, unite: mesure.unite })}
                </td>
                <td data-testid={`cal-reprise-ecart-${ligne.code}-visite`}>
                  {valeurLisible({ valeur: ligne.visite, unite: mesure.unite })}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/* ACAL527 — « n écarts avec la visite » : les mesures de la visite face au toit DESSINÉ
   (`ecart_dessin`, ACAL526). L'écart est affiché, jamais jugé : aucune ligne n'est coloriée. */
// Les champs que le serveur nomme (clé du corps du refus) : jamais la clé brute à l'écran.
const LIBELLES_CHAMPS = { visite_id: 'Visite technique', releve_le: 'Date du relevé', notes: 'Notes de terrain' }
const LIBELLES_ECART = { pente: 'Pente', longueur: 'Longueur', largeur: 'Largeur', orientation: 'Orientation' }
const UNITES_ECART = { pente: '°', longueur: ' m', largeur: ' m', orientation: '°' }
const valeurEcart = (v, mesure) => (v === null || v === undefined ? '—' : `${v}${typeof v === 'number' ? UNITES_ECART[mesure] ?? '' : ''}`)

function EcartsAvecVisite({ etat }) {
  const [ouvert, setOuvert] = useState(false)
  if (!Array.isArray(etat?.ecart_dessin)) return null
  const lignes = etat.ecart_dessin
  const n = lignes.filter((l) => typeof l.ecart === 'number' && l.ecart !== 0).length
  // ACAL1411 — une ligne qui porte la valeur de la visite, un motif et aucun écart : la comparaison n'a pas pu se faire
  // (pans à rapprocher à la main) ; jamais « aucun écart » pour une comparaison non faite. Le motif est celui du serveur.
  const aMain = n === 0 ? lignes.find((l) => l.motif && l.ecart == null && l.visite != null) : null
  // Une grandeur « non relevé » (visite muette, aucun écart, pas de motif de rapprochement) n'a PAS été comparée :
  // le bandeau le dit au lieu de laisser croire qu'elle l'a été. L'orientation se lit côte à côte, sans écart par nature.
  const nonReleves = lignes.filter((l) => l.mesure !== 'orientation' && l.ecart == null && l.visite == null).length
  const suffixe = nonReleves > 0 ? ` ; ${nonReleves} non relevée${nonReleves > 1 ? 's' : ''}` : ''
  const titre = aMain ? 'Comparaison à faire à la main'
    : n === 0 ? (nonReleves > 0 ? `Aucun écart sur les grandeurs relevées${suffixe}` : 'Aucun écart mesurable avec la visite')
      : `${n} écart${n > 1 ? 's' : ''} avec la visite${suffixe}`
  const sources = [...new Set(lignes.filter((l) => l.source_dessin).map((l) => `${LIBELLES_ECART[l.mesure] ?? l.mesure} : ${LIBELLE_SOURCE[l.source_dessin] ?? l.source_dessin}`))]
  return (
    <div className="mt-3" role="status" data-testid="cal-reprise-ecarts">
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}
        className="min-h-11 w-full border border-border bg-muted px-3 text-left text-sm font-semibold text-foreground">
        {titre}
      </button>
      {aMain && <p className="mt-1 text-sm text-foreground" data-testid="cal-reprise-ecarts-motif">{`Motif : ${aMain.motif}`}</p>}
      {ouvert && (
        <>
          <table className="mt-2 w-full text-left text-sm text-foreground" aria-label="Visite, dessin et écart">
            <thead><tr className="text-muted-foreground">
              <th scope="col">Mesure</th><th scope="col">Visite</th><th scope="col">Dessin</th><th scope="col">Écart</th>
            </tr></thead>
            <tbody>
              {lignes.map((l, i) => (
                <tr key={`${l.pan}-${l.mesure}-${i}`}>
                  <td>{LIBELLES_ECART[l.mesure] ?? l.mesure}</td>
                  <td>{valeurEcart(l.visite, l.mesure)}</td>
                  <td>{valeurEcart(l.dessin, l.mesure)}</td>
                  <td>{typeof l.ecart === 'number' ? valeurEcart(l.ecart, l.mesure) : (l.motif ?? (l.mesure === 'orientation' ? '—' : 'non relevé'))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-xs text-muted-foreground">
            {[etat.validee_le ? `visite validée le ${dateHeureMaroc(etat.validee_le)}` : 'visite validée', ...sources].join(' · ')}
          </p>
        </>
      )}
    </div>
  )
}

function BandeauReprise({ releve }) {
  if (!releve) return null
  const auteur = releve.releve_par ? ` par ${releve.releve_par}` : ''
  return (
    <p
      role="status"
      data-testid="cal-reprise-bandeau"
      className="mt-3 rounded border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-100"
    >
      {`Visite reprise le ${dateLisible(releve.releve_le)}${auteur} — relevé n° ${releve.id}, `
        + `${(releve.photos || []).length} photo(s) rattachée(s).`}
    </p>
  )
}

export default function RepriseVisite({ calepinageId: idPropose, lectureSeule = false, fermeture = null, raisonDite = false } = {}) {
  const { id: idUrl } = useParams()
  const calepinageId = idPropose ?? idUrl

  const [etat, setEtat] = useState(null)
  const [erreurLecture, setErreurLecture] = useState(null)
  const [erreurs, setErreurs] = useState({})
  const [enCours, setEnCours] = useState(false)

  const charger = useCallback(() => {
    if (!calepinageId) return Promise.resolve()
    return Promise.resolve(calepinageApi.calepinages.releveVisite(calepinageId))
      .then((res) => setEtat(res?.data && typeof res.data === 'object' ? res.data : {}))
      .catch(() => setErreurLecture('La visite technique de ce calepinage n’a pas pu être lue.'))
  }, [calepinageId])

  useEffect(() => { charger() }, [charger])

  const reprendre = (remplacer = false) => {
    if (!calepinageId || lectureSeule) return // Lot 2 critique #32
    setEnCours(true)
    setErreurs({})
    // ACAL211 — « Mettre à jour » envoie `{remplacer: true}` ; la première reprise n'a pas de corps.
    Promise.resolve(remplacer
      ? calepinageApi.calepinages.reprendreVisite(calepinageId, { remplacer: true })
      : calepinageApi.calepinages.reprendreVisite(calepinageId))
      .then((res) => setEtat(res?.data && typeof res.data === 'object' ? res.data : {}))
      .catch((err) => {
        const { message, champs } = refusServeur(err)
        setErreurs(Object.keys(champs).length ? champs : { detail: message || 'La reprise a été refusée par le serveur.' })
      })
      .finally(() => setEnCours(false))
  }

  const champsFautifs = Object.keys(erreurs)
  const champsNommes = champsFautifs.filter((c) => LIBELLES_CHAMPS[c]).map((c) => LIBELLES_CHAMPS[c])
  const raison = raisonDesactivation(etat)
  const aVisite = Boolean(etat) && etat.visite_id !== null && etat.visite_id !== undefined

  return (
    <>
    {/* ACAL208 — le fil d'Ariane de retour : ne rend rien dans l'atelier, le lien profond oui. */}
    <RetourAtelier calepinageId={calepinageId} />
    <div className="rounded-xl border border-border bg-card mt-6 p-6" data-testid="cal-reprise-visite">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">Reprise de la visite technique</p>

      {champsFautifs.length > 0 && (
        <p
          role="alert"
          data-testid="cal-reprise-refus-bandeau"
          className="mt-3 rounded border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200"
        >
          {champsNommes.length ? `Reprise refusée — champ en cause : ${champsNommes.join(', ')}` : 'Reprise refusée.'}
        </p>
      )}

      {erreurLecture && (
        <p role="alert" data-testid="cal-reprise-erreur-lecture" className="mt-3 text-sm text-[color:var(--cal-refus)]">
          {erreurLecture}
        </p>
      )}

      {etat === null && !erreurLecture && (
        <p className="mt-3 text-sm text-muted-foreground" data-testid="cal-reprise-chargement">
          Lecture de la visite technique…
        </p>
      )}

      {etat !== null && !aVisite && (
        <p className="mt-3 text-sm text-muted-foreground" data-testid="cal-reprise-vide">
          {raison}
        </p>
      )}

      {aVisite && (
        <>
          <p className="mt-3 text-sm text-muted-foreground" data-testid="cal-reprise-visite-entete">
            {`Visite technique n° ${etat.visite_id} — `}
            {etat.validee_le
              ? `validée le ${dateHeureMaroc(etat.validee_le)}`
              : 'validée (la visite n’enregistre pas encore l’heure de sa validation)'}
          </p>

          <BandeauReprise releve={etat.releve} />
          <EcartsAvecVisite etat={etat} />

          <p className="text-xs font-semibold uppercase tracking-wide mt-4 text-muted-foreground">Mesures relevées sur le toit</p>
          {(etat.mesures || []).length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground" data-testid="cal-reprise-mesures-vide">
              Aucune mesure saisie pendant la visite.
            </p>
          ) : (
            <ul className="mt-1 space-y-1" data-testid="cal-reprise-mesures">
              {etat.mesures.map((mesure) => (
                <li key={mesure.code} className="text-sm text-foreground" data-testid={`cal-reprise-mesure-${mesure.code}`}>
                  <span className="text-muted-foreground">{mesure.libelle}</span>
                  {' : '}
                  <span>{valeurLisible(mesure)}</span>
                </li>
              ))}
            </ul>
          )}

          <p className="text-xs font-semibold uppercase tracking-wide mt-4 text-muted-foreground">Photos retenues</p>
          {(etat.photos || []).length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground" data-testid="cal-reprise-photos-vide">
              Aucune photo retenue pendant la visite.
            </p>
          ) : (
            <ul className="mt-1 space-y-1" data-testid="cal-reprise-photos">
              {etat.photos.map((photo) => (
                <li
                  key={photo.attachment_id}
                  className="text-sm text-foreground"
                  data-testid={`cal-reprise-photo-${photo.attachment_id}`}
                >
                  {photo.libelle || photo.slot_code}
                </li>
              ))}
            </ul>
          )}

          {/* ACAL211 — relevé repris mais visite modifiée depuis : l'écart et la mise à jour. */}
          {aEcart(etat) && (
            <>
              <TableauEcarts etat={etat} />
              <button
                type="button"
                onClick={() => reprendre(true)}
                disabled={enCours || lectureSeule} title={lectureSeule ? motifFermeture(fermeture) : undefined}
                data-testid="cal-reprise-maj"
                className="mt-5 block rounded bg-brass-500/20 px-4 py-2 text-sm font-semibold text-primary-text disabled:opacity-50"
              >
                {enCours ? 'Mise à jour…' : 'Mettre à jour depuis la visite'}
              </button>
            </>
          )}
          {etat.deja_repris === true && etat.a_jour === true && (
            <p className="mt-4 text-sm text-emerald-200" data-testid="cal-reprise-a-jour">
              Reprise à jour
            </p>
          )}
          {!aEcart(etat) && (
            <button
              type="button"
              onClick={() => reprendre(false)}
              disabled={Boolean(raison) || enCours || lectureSeule} title={lectureSeule ? motifFermeture(fermeture) : undefined}
              data-testid="cal-reprise-bouton"
              className="mt-5 block rounded bg-brass-500/20 px-4 py-2 text-sm font-semibold text-primary-text disabled:opacity-50"
            >
              {enCours ? 'Reprise en cours…' : 'Reprendre dans ce calepinage'}
            </button>
          )}
          {lectureSeule && !raisonDite && (
            <p className="mt-2 text-xs text-muted-foreground" data-testid="cal-reprise-lecture-seule">
              {motifFermeture(fermeture)}
            </p>
          )}
          {raison && !aEcart(etat) && (
            <p className="mt-2 text-xs text-muted-foreground" data-testid="cal-reprise-raison">
              {raison}
            </p>
          )}
        </>
      )}

      {champsFautifs.map((champ) => (
        <p
          key={champ}
          role="alert"
          data-testid={`cal-reprise-erreur-${champ}`}
          className="mt-2 text-xs text-[color:var(--cal-refus)]"
        >
          {erreurs[champ]}
        </p>
      ))}
    </div>
    </>
  )
}
