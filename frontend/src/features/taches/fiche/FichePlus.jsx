import { useEffect, useRef, useState } from 'react'
import { Hourglass, X } from 'lucide-react'

import { frenchError } from '../../../lib/frenchError'
import {
  annulerGeste, attendreTache, classerErreur, creerEtiquette, creerTache, listerToutesLesEtiquettes, modifierEtiquette, modifierRecurrence,
  nouvelleCle, poserRappel, recevoirTache, repeterRappel, restaurerTache, retirerRappel, sauterTache, supprimerEtiquette, supprimerTache, trancherTache,
  rechercher } from '../../../api/tachesApi'
import { signalerEcrite } from '../lib/fiche'
import { annoncer, proposerAnnuler } from '../lib/gestes'
import { maintenant } from '../lib/horloge'
import { accord, duree, grouperRappels, heure, jourCourt } from '../lib/textes'
import { versionVue } from '../lib/versions'
import { ChampRelance, useRelance } from '../ui/ActionsLigne'
import CaseRonde from '../ui/CaseRonde'
import LierFiche from './LierFiche'
import NomModifiable from '../ui/NomModifiable'
import { ajouterJours } from '../ui/SelecteurQuand'
import ReglageRepetition from './ReglageRepetition'

/* ============================================================================
   TCH85 — « Plus » d'une fiche : Rappel (avec la question du titre au 1er rappel) · Répéter ·
   Durée · En attente de… · Étiquettes (TCH166) · Jalon · Confidentielle · Fiche liée (TT-76) · Sous-tâches · Abandonner ·
   Supprimer (dialogue qui NOMME la tâche). Source : textes.md
   « Fiche d'une tâche, Quand, Rappel » ; maquettes ecran-fiche-plus.html, etat-question-rappel.html.
   Rouvrir ce volet montre les MÊMES valeurs : tout est lu de la tâche, rien n'est gardé ici sauf
   ce qui est en cours de frappe. La fiche (`Fiche.jsx`) fournit `ecrire` / `patcher` : un 400
   s'affiche sous le champ fautif, un 409 déclenche son bandeau de conflit.
   ========================================================================== */

const JOURS_SEMAINE = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const RANGS = ['premier', 'deuxième', 'troisième', 'quatrième']

const dateDe = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''))
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null
}

/** Les façons de répéter proposées à partir du jour de la tâche (libellés de `libelle_regle`, textes.md §2.4). */
function reglesProposees(jour) {
  const d = dateDe(jour)
  if (!d) return []
  const sem = d.getUTCDay()
  const masque = Array.from({ length: 7 }, (_, i) => (i === (sem + 6) % 7 ? '1' : '0')).join('')
  const jj = String(d.getUTCDate()).padStart(2, '0')
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  const rang = Math.ceil(d.getUTCDate() / 7) // le 29, 30 ou 31 : le dernier, « cinquième » n'existe pas tous les mois
  const nomRang = `${RANGS[rang - 1] ?? 'dernier'} ${JOURS_SEMAINE[sem]}`
  return [
    { cle: 'jour', libelle: 'chaque jour', regle: { frequence: 'quotidien', intervalle: 1 } },
    { cle: 'ouvre', libelle: 'chaque jour travaillé', regle: { frequence: 'jours_ouvres', intervalle: 1 } },
    { cle: 'semaine', libelle: `chaque ${JOURS_SEMAINE[sem]}`, regle: { frequence: 'hebdo', intervalle: 1, jours_semaine: masque } },
    { cle: 'mois', libelle: `chaque mois le ${d.getUTCDate()}`, regle: { frequence: 'mensuel', intervalle: 1, jour_du_mois: d.getUTCDate() } },
    { cle: 'rang', libelle: `chaque ${nomRang} du mois`, regle: { frequence: 'mensuel', intervalle: 1, jours_semaine: masque, rang_dans_mois: rang > 4 ? -1 : rang } },
    { cle: 'an', libelle: `chaque année le ${jj}/${mm}`, regle: { frequence: 'annuel', intervalle: 1 } },
  ]
}

/** Ce que chaque choix remet à zéro : une règle déjà posée ne garde ni ses jours, ni son quantième, ni son rang. */
const REGLE_NUE = { jours_semaine: '0000000', jour_du_mois: null, rang_dans_mois: null }

/** Le libellé du serveur sans « après fait », « jusqu'au … » ni « , 5 fois » : la façon de répéter seule. */
const facon = (libelle) => String(libelle ?? '').replace(/( (après fait|jusqu'au)|, \d+ fois).*$/, '')

/** R2-046 — un rappel ancré, dit comme on le dirait : « Le jour prévu à 22:00 », « Le jour même à 09:00 » (échéance,
 *  décalage 0), « 1 jour avant l'échéance à 18:00 », « 2 jours avant le jour prévu à 08:00 » — jamais « 0 jour avant ». */
function texteRappelAncre(r) {
  const n = Math.abs(Number(r.decalage_jours) || 0)
  const a = heure(r.heure)
  if (r.ancre === 'jour_prevu') return n === 0 ? `Le jour prévu à ${a}` : `${accord(n, 'jour')} avant le jour prévu à ${a}`
  return n === 0 ? `Le jour même à ${a}` : `${accord(n, 'jour')} avant l'échéance à ${a}`
}

/** R4-24 — dit sous le bloc Rappel d'une tâche sans jour ni échéance, et sous le champ quand le jour manque. */
const SANS_JOUR = "Cette tâche n'a pas de jour : choisis la date du rappel."
const JOUR_MANQUANT = 'Choisis le jour du rappel.'

const HEURE_MAROC = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** TT-60 — « 09:00 », sauf quand le jour visé est aujourd'hui et que 9 h est passée : la prochaine heure pleine. */
function heureProposee(jour, aujourdhui) {
  const heure = HEURE_MAROC.format(maintenant())
  if (jour !== aujourdhui || heure < '09:00') return '09:00'
  const suivante = Number(heure.slice(0, 2)) + 1
  return suivante > 23 ? '23:59' : `${String(suivante).padStart(2, '0')}:00`
}

function Rappel({ tache, aujourdhui, ecrire, annulable, onPoserJour, refus }) {
  const [choix, setMode] = useState('meme')
  const [heureTapee, setHeureRappel] = useState(null)
  const [jourChoisi, setJourChoisi] = useState('')
  const [manque, setManque] = useState(false)
  const pivot = tache.echeance ?? tache.jour_prevu
  // R4-24 — ni jour ni échéance : « Le jour même » / « La veille » n'ont rien à quoi s'accrocher (le serveur refusait
  // `jour: null` d'un « Jour : Ce champ ne peut être nul. » en toast) ; seul le jour choisi est proposé
  const sansJour = !pivot
  const mode = sansJour ? 'choisir' : choix
  const jourVise = mode === 'choisir' ? jourChoisi : mode === 'veille' ? ajouterJours(pivot, -1) : pivot
  const heureRappel = heureTapee ?? heureProposee(jourVise, aujourdhui)

  const poser = async () => {
    let corps
    if (mode === 'choisir' && !jourChoisi) { setManque(true); return }
    if (mode === 'choisir') corps = { jour: jourChoisi, heure: heureRappel }
    // ancré : « Le jour même » et « La veille » suivent la tâche quand on la reporte
    else corps = { ancre: tache.echeance ? 'echeance' : 'jour_prevu', decalage_jours: mode === 'veille' ? -1 : 0, heure: heureRappel }
    const r = await ecrire(() => poserRappel(tache.id, corps, { erreurSousLeChamp: true }), 'rappel')
    if (r) {
      const pose = r.data?.rappel ?? corps
      const quand = pose.jour ? `${jourCourt(pose.jour, aujourdhui)} à ${heure(pose.heure ?? heureRappel)}` : `à ${heure(heureRappel)}`
      annulable(`Rappel posé ${quand}`, r.geste)
    }
  }
  const retirer = (rappel) => ecrire(() => retirerRappel(rappel.id), 'rappel', undefined, true)
  const insister = async (rappel, oui) => {
    const r = await ecrire(() => repeterRappel(rappel.id, { insister: oui }, { erreurSousLeChamp: true }), 'rappel', undefined, true)
    if (r) annulable(oui ? 'Le rappel insiste' : "Le rappel n'insiste plus", r.geste)
  }
  const rang = (g) => tache.rappels.indexOf(g.premier) // l'ordre servi est gardé
  const groupes = grouperRappels(tache.rappels).sort((a, b) => rang(a) - rang(b))
  // Un décalage positif n'existe que pour une relance passée minuit : elle se lit comme un jour et une heure
  const quandSonne = (r) => (r.ancre && !(r.decalage_jours > 0) ? texteRappelAncre(r) : `${jourCourt(r.jour, aujourdhui)} ${heure(r.heure)}`)

  return (
    <section className="fiche-bloc" aria-label="Rappel">
      <h3 className="fiche-bloc-titre">Rappel</h3>
      {groupes.map(({ premier: r, suite }) => (
        <div key={r.id}>
          <p className="fiche-rappel-ligne chiffres">
            {suite.length ? `${quandSonne(r)}, insiste jusqu'à ${heure(suite.at(-1).heure)}` : quandSonne(r)}
            <button type="button" className="bouton-icone" aria-label={`Retirer le rappel de ${heure(r.heure)}`} onClick={() => retirer(r)}>
              <X className="i i-16" aria-hidden="true" />
            </button>
          </p>
          <label className="fiche-ajout">
            <input type="checkbox" checked={suite.length > 0} aria-label={`Insister sur le rappel de ${heure(r.heure)}`}
              onChange={(e) => insister(r, e.target.checked)} />
            <span>Insister</span>
            <span className="aide-champ">toutes les 10 min, 3 fois au plus</span>
          </label>
        </div>
      ))}
      {sansJour ? (
        <p className="aide-champ">
          {SANS_JOUR}
          {' '}
          {onPoserJour ? <button type="button" className="apercu-bascule" onClick={onPoserJour}>Poser le jour</button> : null}
        </p>
      ) : (
        <div className="segmente" role="radiogroup" aria-label="Quand sonner">
          {[['meme', 'Le jour même'], ['veille', 'La veille'], ['choisir', 'Choisir']].map(([cle, libelle]) => (
            <button key={cle} type="button" role="radio" aria-checked={mode === cle} onClick={() => setMode(cle)}>{libelle}</button>
          ))}
        </div>
      )}
      {mode === 'choisir' ? (
        <input type="date" className="champ-discret chiffres" aria-label="Jour du rappel" value={jourChoisi}
          aria-invalid={manque || undefined} aria-describedby={manque ? `rappel-jour-${tache.id}` : undefined}
          onChange={(e) => { setJourChoisi(e.target.value); setManque(false) }} />
      ) : null}
      {mode === 'choisir' && manque ? <p id={`rappel-jour-${tache.id}`} className="erreur-champ" role="alert">{JOUR_MANQUANT}</p> : null}
      <input type="time" className="champ-discret chiffres" aria-label="Heure du rappel" value={heureRappel}
        aria-invalid={refus || undefined} aria-describedby={refus ? `rappel-refus-${tache.id}` : undefined}
        onChange={(e) => setHeureRappel(e.target.value)} />
      {refus ? <p id={`rappel-refus-${tache.id}`} className="erreur-champ" role="alert">{refus}</p> : null}
      <button type="button" className="bouton second" onClick={poser}>Poser le rappel</button>
    </section>
  )
}

function Repeter({ tache, aujourdhui, ecrire, patcher, erreur }) {
  const regle = tache.recurrence?.actif === false ? null : tache.recurrence // arrêtée : la tâche ne se répète plus
  const debut = tache.jour_prevu ?? aujourdhui
  const propositions = reglesProposees(debut)
  const [apresFait, setApresFait] = useState(regle?.mode === 'apres_fait')

  const modifier = (corps) => ecrire(() => modifierRecurrence(tache.recurrence.id, corps), 'repeter', undefined, true)
  const choisir = async (proposition) => {
    const corps = { ...proposition.regle, mode: apresFait ? 'apres_fait' : 'calendrier', date_debut: debut }
    if (regle) await modifier({ ...REGLE_NUE, ...corps })
    else if (tache.recurrence) await modifier({ ...REGLE_NUE, ...corps, date_fin: null, fin_apres: null, actif: true })
    else await patcher({ recurrence: corps }, 'repeter')
  }
  const basculerApresFait = async (coche) => {
    setApresFait(coche)
    erreur('repeter', '')
    if (regle) await modifier({ mode: coche ? 'apres_fait' : 'calendrier' })
  }
  const arreter = () => modifier({ actif: false })
  const appliquer = () => modifier({ appliquer_a_l_ouverte: true })
  const sauter = () => ecrire(() => sauterTache(tache.id), 'repeter', undefined, true)

  return (
    <section className="fiche-bloc" aria-label="Répéter">
      <h3 className="fiche-bloc-titre">Répéter</h3>
      {regle ? <p className="chiffres">{regle.libelle}</p> : null}
      <div className="puces" role="radiogroup" aria-label="Répéter">
        {propositions.map((p) => (
          <button
            key={p.cle}
            type="button"
            role="radio"
            className="puce"
            aria-checked={facon(regle?.libelle) === p.libelle}
            onClick={() => choisir(p)}
          >
            {p.libelle}
          </button>
        ))}
      </div>
      <label className="fiche-ajout">
        <input type="checkbox" checked={apresFait} onChange={(e) => basculerApresFait(e.target.checked)} />
        <span>après fait</span>
      </label>
      {regle ? <ReglageRepetition regle={regle} jour={dateDe(debut)} aujourdhui={aujourdhui} modifier={modifier} /> : null}
      {regle ? (
        <div className="carte-actions">
          <button type="button" className="bouton second" onClick={sauter}>Sauter cette fois</button>
          <button type="button" className="bouton second" onClick={appliquer}>Appliquer à celle-ci aussi</button>
          <button type="button" className="bouton second" onClick={arreter}>Arrêter de répéter</button>
        </div>
      ) : null}
    </section>
  )
}

/** Les étiquettes de la tâche : celles du compte (`etiquettes/`) en puces à bascule, et un champ pour en créer une
 *  à la volée. Poser ou retirer = `PATCH taches/{id}/ {etiquettes:[ids]}` (la réponse remplace la tâche, aucune
 *  relecture de liste) ; « Annuler » défait le geste. Un nom refusé s'affiche sous le champ. */
function Etiquettes({ tache, patcher, erreur, annulable, charger }) {
  const [toutes, setToutes] = useState([])
  const [nom, setNom] = useState('')
  const ids = (tache.etiquettes ?? []).map((e) => e.id)

  useEffect(() => {
    let courant = true
    listerToutesLesEtiquettes()
      .then((liste) => { if (courant) setToutes(liste) })
      .catch((err) => { if (courant) erreur('etiquettes', frenchError(err)) })
    return () => { courant = false }
  }, [erreur])

  // TT-118 — renommer / supprimer : la fiche et les listes dessous se relisent, « Annuler » aussi
  const ecrite = async (message, geste) => {
    signalerEcrite()
    await charger()
    proposerAnnuler({
      message,
      onAnnuler: geste ? async () => {
        await annulerGeste(geste)
        setToutes(await listerToutesLesEtiquettes())
        signalerEcrite()
        await charger()
      } : undefined,
    })
  }
  const renommer = async (id, neuf) => {
    const { data } = await modifierEtiquette(id, { nom: neuf }, { erreurSousLeChamp: true })
    setToutes((liste) => liste.map((e) => (e.id === id ? { ...e, nom: data.nom } : e)))
    await ecrite('Renommée', data.geste_id)
  }
  const supprimer = async (id) => {
    try {
      const { data } = await supprimerEtiquette(id)
      setToutes((liste) => liste.filter((e) => e.id !== id))
      await ecrite('Supprimée', data?.geste_id)
    } catch (err) {
      erreur('etiquettes', frenchError(err))
    }
  }
  const basculer = async (id) => {
    const suite = ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]
    const r = await patcher({ etiquettes: suite }, 'etiquettes')
    if (r) annulable('Modifiée', r.geste)
  }
  const ajouter = async () => {
    const saisi = nom.trim()
    if (!saisi) return
    let cible = toutes.find((e) => e.nom.trim().toLowerCase() === saisi.toLowerCase())
    if (!cible) {
      try {
        // couture L7 — « Une étiquette « X » existe déjà. » (409) est dite une fois, sous le champ, sans toast
        const { data } = await creerEtiquette({ nom: saisi }, { erreurSousLeChamp: true })
        cible = { id: data.id, nom: data.nom, couleur: data.couleur }
        setToutes((liste) => [...liste, cible])
      } catch (err) {
        erreur('etiquettes', classerErreur(err).champs?.nom?.[0] || frenchError(err))
        return
      }
    }
    setNom('')
    if (!ids.includes(cible.id)) await basculer(cible.id)
  }

  return (
    <section className="fiche-bloc" aria-label="Étiquettes">
      <h3 className="fiche-bloc-titre">Étiquettes</h3>
      <div className="puces" role="group" aria-label="Étiquettes de la tâche">
        {toutes.map((e) => (
          <NomModifiable key={e.id} nom={e.nom} max={40} onRenommer={(neuf) => renommer(e.id, neuf)} onSupprimer={() => supprimer(e.id)}>
            <button
              type="button"
              className={ids.includes(e.id) ? 'puce active' : 'puce'}
              data-p={e.couleur}
              aria-pressed={ids.includes(e.id)}
              onClick={() => basculer(e.id)}
            >
              <i className="point" aria-hidden="true" />
              {e.nom}
            </button>
          </NomModifiable>
        ))}
      </div>
      <input
        type="text"
        className="champ-discret"
        aria-label="Ajouter une étiquette"
        placeholder="Ajouter une étiquette"
        maxLength={40}
        value={nom}
        onChange={(e) => { setNom(e.target.value); erreur('etiquettes', '') }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ajouter() } }}
      />
    </section>
  )
}

/** TT-78 — en haut de la fiche : qui on attend, et « Reçu » (sous « Plus », rien ne disait qu'on attendait quelqu'un). */
export function AttenteEnTete({ tache, aujourdhui, ecrire, annulable }) {
  if (!tache.en_attente_de && !tache.bloquee_par) return null
  const recevoir = async () => {
    const r = await ecrire(() => recevoirTache(tache.id), 'attente', undefined, true)
    if (r) annulable(tache.jour_prevu > aujourdhui ? "Reçue · à faire aujourd'hui" : 'Reçue', r.geste)
  }
  return (
    <p className="fiche-lien fiche-attente">
      <Hourglass className="i i-16" aria-hidden="true" />
      <span>{tache.en_attente_de ? `En attente de : ${tache.en_attente_de}` : `attend : ${tache.bloquee_par.titre}`}</span>
      {tache.en_attente_de ? <button type="button" className="bouton second" onClick={recevoir}>Reçu</button> : null}
    </p>
  )
}

function Attente({ tache, aujourdhui, ecrire, patcher, erreur }) {
  const servi = tache.en_attente_de ?? ''
  const [qui, setQui] = useState(servi)
  const [vu, setVu] = useState(servi)
  if (vu !== servi) { setVu(servi); setQui(servi) } // reçu, ou annulé : le champ suit ce que le serveur garde
  const [mode, setMode] = useState(tache.bloquee_par ? 'tache' : 'quelquun')
  const [q, setQ] = useState('')
  const [resultats, setResultats] = useState([])
  const enAttente = tache.statut === 'en_attente'
  const datable = mode === 'quelquun' && Boolean(qui.trim() || tache.en_attente_de)
  const relance = useRelance(enAttente ? tache.jour_prevu : null, aujourdhui, datable)

  const chercher = async (texte) => {
    setQ(texte)
    if (!texte.trim()) { setResultats([]); return }
    try {
      // TT-59 — dit sous le champ : le toast commun ne le redit pas
      const { data } = await rechercher({ q: texte, limite: 8 }, { suppressErrorToast: true })
      setResultats((data.taches ?? []).filter((t) => t.id !== tache.id))
      erreur('attente', '')
    } catch (err) {
      erreur('attente', frenchError(err))
    }
  }
  const attendreQui = (le) => ecrire((lock) => attendreTache(tache.id, { en_attente_de: qui, relancer_le: le, ...versionVue({ lock_version: lock }) }),
    'attente', undefined, true)
  // TT-78 — la date changée après la personne s'enregistre ; une date vide ou passée ne part pas
  const dater = (le) => { if (qui.trim() && le >= aujourdhui && le !== tache.jour_prevu) attendreQui(le) }
  const attendreTache2 = async (autre) => {
    setResultats([]); setQ('')
    await patcher({ bloquee_par_id: autre.id }, 'attente')
  }

  return (
    <section className="fiche-bloc" aria-label="En attente de">
      <h3 className="fiche-bloc-titre">En attente de…</h3>
      <div className="segmente" role="radiogroup" aria-label="En attente de">
        <button type="button" role="radio" aria-checked={mode === 'quelquun'} onClick={() => setMode('quelquun')}>Quelqu'un ou quelque chose</button>
        <button type="button" role="radio" aria-checked={mode === 'tache'} onClick={() => setMode('tache')}>Une autre tâche</button>
      </div>
      {mode === 'quelquun' ? (
        <>
          <input type="text" className="champ-discret" aria-label="De qui ou de quoi ?" placeholder="De qui ou de quoi ?" value={qui}
            onChange={(e) => setQui(e.target.value)} onBlur={() => { if (qui !== (tache.en_attente_de ?? '')) attendreQui(relance.valeur) }} />
          {datable ? <ChampRelance id={`attente-quand-${tache.id}`} relance={relance} aujourdhui={aujourdhui} onFin={dater} /> : null}
        </>
      ) : (
        <>
          {tache.bloquee_par?.titre ? <p>{`attend : ${tache.bloquee_par.titre}`}</p> : null}
          <input type="search" className="champ-discret" aria-label="Chercher une tâche" placeholder="Chercher une tâche" value={q} onChange={(e) => chercher(e.target.value)} />
          <div aria-label="Tâches trouvées">
            {resultats.map((t) => (
              <button key={t.id} type="button" className="fiche-ligne" onClick={() => attendreTache2(t)}>{t.titre}</button>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

function SousTaches({ tache, charger, erreur }) {
  const [titre, setTitre] = useState('')
  const enfants = tache.enfants ?? []
  const ajouter = async () => {
    if (!titre.trim()) return
    try {
      await creerTache({ titre: titre.trim(), parent_id: tache.id, client_id: nouvelleCle() })
      signalerEcrite()
      setTitre('')
      await charger()
    } catch (err) {
      erreur('sous_taches', classerErreur(err).champs?.titre?.[0] || frenchError(err))
    }
  }
  return (
    <section className="fiche-bloc" aria-label="Sous-tâches">
      <h3 className="fiche-bloc-titre">Sous-tâches</h3>
      {enfants.map((e) => (
        <div key={e.id} className="fiche-point">
          <CaseRonde coche={e.statut === 'fait'} desactivee libelle={`${e.statut === 'fait' ? 'Faite' : 'À faire'} : ${e.titre}`} />
          <span className="titre">{e.titre}</span>
        </div>
      ))}
      <input type="text" className="champ-discret" aria-label="Découper en sous-tâches" placeholder="Découper en sous-tâches" value={titre}
        onChange={(e) => setTitre(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ajouter() } }} />
    </section>
  )
}

/** `demande` > 0 : « Supprimer » choisi dans le ⋯ de l'en-tête — la question s'ouvre d'elle-même et se montre. */
function Supprimer({ tache, onFermer, erreur, demande = 0, avant = null }) {
  const [confirmation, setConfirmation] = useState(demande > 0)
  const question = useRef(null)
  useEffect(() => { if (demande > 0) question.current?.scrollIntoView?.({ block: 'center' }) }, [demande])
  const nb = (tache.enfants ?? []).length
  const supprimer = async () => {
    try {
      const { data } = await supprimerTache(tache.id)
      // « Annuler » défait le geste côté serveur (A7) ; sans `geste_id` (hors ligne, file), repli sur la restauration.
      const defaire = async () => {
        if (!data?.geste_id) { await restaurerTache(tache.id); signalerEcrite(); return }
        const { data: bilan } = await annulerGeste(data.geste_id)
        signalerEcrite()
        const conflits = bilan?.conflits?.length ?? 0
        if (conflits > 0) annoncer(`Annulé, sauf ${conflits} modifiée${conflits > 1 ? 's' : ''} depuis.`)
      }
      signalerEcrite() // R2-040 — la ligne quitte la liste sous la fiche, sans rechargement
      proposerAnnuler({ message: 'Supprimée', onAnnuler: defaire })
      onFermer?.()
    } catch (err) {
      erreur('general', frenchError(err))
    }
  }
  // R2-047 — la question se pose SOUS la rangée « Abandonner · Supprimer », sur sa propre ligne et pleine largeur :
  // posée dans la rangée, elle débordait de l'écran de l'iPhone (« Annuler » hors d'atteinte)
  return (
    <>
      <div className="carte-actions fiche-plus-pied">
        {avant}
        {confirmation ? null : <button type="button" className="bouton discret destructif" onClick={() => setConfirmation(true)}>Supprimer</button>}
      </div>
      {confirmation ? (
        <div ref={question} className="fiche-question fiche-supprimer" role="alertdialog" aria-label={`Supprimer « ${tache.titre} »`}>
          <p>{`Supprimer « ${tache.titre} » ?`}</p>
          {nb > 0 ? <p className="aide-champ">{nb === 1 ? '1 sous-tâche sera supprimée aussi.' : `${nb} sous-tâches seront supprimées aussi.`}</p> : null}
          <div className="carte-actions">
            <button type="button" className="bouton second destructif" onClick={supprimer}>{`Supprimer « ${tache.titre} »`}</button>
            <button type="button" className="bouton second" onClick={() => setConfirmation(false)}>Annuler</button>
          </div>
        </div>
      ) : null}
    </>
  )
}

export default function FichePlus({
  tache, aujourdhui, ecrire, patcher, erreur, erreurs, annulable, charger, onFermer, supprimerDemande = 0, onPoserJour,
}) {
  const [duree2, setDuree] = useState(null)
  const minutes = duree2 ?? (tache.estimation_minutes ?? '')

  const abandonner = async () => {
    const r = await ecrire((lock) => trancherTache(tache.id, { choix: 'abandonner', ...versionVue({ lock_version: lock }) }), 'general', undefined, true)
    if (r) { annulable('Abandonnée', r.data?.geste_id); onFermer?.() }
  }
  const enregistrerDuree = () => {
    if (duree2 === null) return
    const valeur = String(duree2).trim() === '' ? null : Number(duree2)
    patcher({ estimation_minutes: valeur }, 'duree').then((r) => { if (r) setDuree(null) })
  }

  return (
    <div className="fiche-plus">
      <Rappel tache={tache} aujourdhui={aujourdhui} ecrire={ecrire} annulable={annulable} onPoserJour={onPoserJour} refus={erreurs.rappel} />
      <Repeter tache={tache} aujourdhui={aujourdhui} ecrire={ecrire} patcher={patcher} erreur={erreur} />
      {erreurs.repeter ? <p className="erreur-champ" role="alert">{erreurs.repeter}</p> : null}

      <Etiquettes tache={tache} patcher={patcher} erreur={erreur} annulable={annulable} charger={charger} />
      {erreurs.etiquettes ? <p className="erreur-champ" role="alert">{erreurs.etiquettes}</p> : null}

      <div className="fiche-champ">
        <label className="fiche-ligne" htmlFor="fiche-duree">
          <span className="fiche-etiquette">{`Durée${tache.estimation_minutes ? ` · ${duree(tache.estimation_minutes)}` : ''}`}</span>
          <input
            id="fiche-duree"
            type="number"
            step="any"
            inputMode="numeric"
            className="champ-discret chiffres"
            placeholder="min"
            value={minutes}
            onChange={(e) => setDuree(e.target.value)}
            onBlur={enregistrerDuree}
          />
        </label>
        {erreurs.duree ? <p className="erreur-champ" role="alert">{erreurs.duree}</p> : null}
      </div>

      <Attente tache={tache} aujourdhui={aujourdhui} ecrire={ecrire} patcher={patcher} erreur={erreur} />
      {erreurs.attente ? <p className="erreur-champ" role="alert">{erreurs.attente}</p> : null}

      <div className="fiche-champ">
        <div className="fiche-ligne">
          <span className="fiche-etiquette">Jalon</span>
          <button type="button" className="interrupteur" role="switch" aria-checked={Boolean(tache.jalon)} aria-label="Jalon"
            onClick={() => patcher({ jalon: !tache.jalon }, 'jalon')} />
        </div>
      </div>

      <div className="fiche-champ">
        <div className="fiche-ligne">
          <span className="fiche-etiquette">Confidentielle</span>
          <button type="button" className="interrupteur" role="switch" aria-checked={Boolean(tache.confidentiel)} aria-label="Confidentielle"
            onClick={() => patcher({ confidentiel: !tache.confidentiel }, 'confidentiel')} />
        </div>
      </div>
      <LierFiche tache={tache} patcher={patcher} erreur={erreur} refus={erreurs.lien} annulable={annulable} />
      <SousTaches tache={tache} charger={charger} erreur={erreur} />
      {erreurs.sous_taches ? <p className="erreur-champ" role="alert">{erreurs.sous_taches}</p> : null}

      <Supprimer
        key={supprimerDemande}
        demande={supprimerDemande}
        tache={tache}
        onFermer={onFermer}
        erreur={erreur}
        avant={tache.statut === 'annule' ? null : <button type="button" className="bouton discret" onClick={abandonner}>Abandonner</button>}
      />
    </div>
  )
}
