import { useState } from 'react'
import { formatNumber, normalizePhoneE164 } from '../../../lib/format'
import { heureMaroc, todayLocalIso } from '../../../lib/dateLocale'
import { useSuivreFocus } from '../../lien/useSuivreFocus'
import { useBrouillon } from '../../lien/useBrouillon'
import { useT } from '../../lien/langueLien'
import PhotoEnGrand from './PhotoEnGrand'
import CoordonneesSociete from '../../lien/CoordonneesSociete'
import PiedContact, { Icone } from './PiedContact'

/* ACHT1371 — « Suivi du client » (maquette TelClient.dc.html, 390 × 844).
   Composant de PRÉSENTATION pur : `suivi` = réponse du contrat
   chantier_suivi_client.json (clé `suivi_client` de la page publique à jeton,
   ou GET chantiers/<id>/suivi-client/ pour l'aperçu interne). Aucun appel
   réseau. Rien que la liste blanche du contrat : les étapes avec les mots du
   client tels que servis, aucun prix, aucun identifiant.
   ACHT1902 (D-CHL5-3) — `pose.confirmation_client` servi : le client confirme sa
   date de pose ou en propose une autre. Le composant n'appelle pas le réseau :
   la page hôte passe `onRepondre(corps)` (rend le nouvel état servi) ; sans lui
   (aperçu interne), les gestes sont montrés mais inertes.
   `children` : bloc libre d'une page hôte, rendu sous les étapes (la page
   publique n'en pose plus : ACHT1406 écart 2). */

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre',
  'novembre', 'décembre']
const MOIS_COURT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const NOMBRES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix']
const NB = '\u00a0'
// pictogramme d'un document : une feuille
const FEUILLE = 'M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8zM14 3v5h5M9 13h6M9 17h4'

function lireDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  return m ? { a: Number(m[1]), m: Number(m[2]), j: Number(m[3]) } : null
}
function dateLongue(iso) {
  const d = lireDate(iso)
  if (!d) return null
  const jour = JOURS[new Date(Date.UTC(d.a, d.m - 1, d.j)).getUTCDay()]
  return `${jour} ${d.j === 1 ? '1er' : d.j}${NB}${MOIS[d.m - 1]}`
}
function dateCourte(iso) {
  const d = lireDate(iso)
  return d ? `${d.j === 1 ? '1er' : d.j}${NB}${MOIS_COURT[d.m - 1]}` : null
}
function heure(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || '')
  if (!m) return null
  return `${Number(m[1])}${NB}h${m[2] === '00' ? '' : `${NB}${m[2]}`}`
}
// PC12-01 — « prévue le 28 septembre » à la fin d'un libellé servi : le jour ne quitte pas le mois.
const dateInsecable = (texte) => (typeof texte === 'string' ? texte.replace(/(\d(?:er)?) (\p{L}+)$/u, `$1${NB}$2`) : texte)
// Relecture 2, T2-4 — « entre 9 h et 10 h » ne se coupe jamais en fin de ligne.
const plage = (debut, fin) => `entre${NB}${debut}${NB}et${NB}${fin}`
// fid-tel-2 — un « prénom » qui est un rôle (« Responsable », « Admin »…) n'est
// pas une personne : le pied retombe sur le nom de l'installateur.
const ROLES = new Set(['responsable', 'admin', 'administrateur', 'administratrice', 'commercial', 'commerciale',
  'technicien', 'technicienne', 'directeur', 'directrice', 'gerant', 'gérant', 'gérante', 'manager',
  'conseiller', 'conseillère', 'utilisateur', 'utilisatrice', 'support', 'equipe', 'équipe'])
const estPrenom = (p) => typeof p === 'string' && p.trim() !== '' && !ROLES.has(p.trim().toLowerCase())

// ACHT1406 écart 3 / ACHT1501 — le serveur décide qui saluer (`salutation_client.appel` :
// « M. Bennani », le prénom, la personne à joindre ou le nom de l'entreprise). Nul : « Bonjour »
// seul, sans virgule ; `client_nom` n'est jamais lu pour saluer.
const appelClient = (salutation) => (typeof salutation?.appel === 'string' ? salutation.appel.trim() : '')

// fid-tel-2 — l'intervention du lien (racine de la page publique) porte sa
// fenêtre d'arrivée : dite quand la pose ne la sert pas déjà. Rien sans heure.
// ACHT1406 écart 5 — une arrivée « prévue » un jour déjà passé n'est jamais dite
// (le lien vit jusqu'au lendemain de la date prévue) : la ligne est omise.
function isoLocal(decalageJours = 0) {
  const n = new Date(`${todayLocalIso()}T00:00:00Z`) // le jour du serveur, jamais celui du téléphone
  n.setUTCDate(n.getUTCDate() + decalageJours)
  return todayLocalIso(n, 'UTC')
}
const aujourdhuiIso = () => isoLocal(0)
// Relecture 3, PC3-09 — ce qui est déjà arrivé ne porte jamais un jour futur : date tue.
const datePassee = (iso) => (lireDate(iso) && iso.slice(0, 10) <= aujourdhuiIso() ? iso : null)
// PC3-10 — le jour même, une fois l'heure de fin du créneau passée, le créneau n'est
// plus annoncé : « ce matin », « cet après-midi », sinon « aujourd'hui ». `null` avant.
function momentAttendu(jourIso, debut, fin) {
  const hhmm = heureMaroc(Date.now())
  if (!heure(fin) || (jourIso || '').slice(0, 10) !== aujourdhuiIso() || hhmm < fin.slice(0, 5)) return null
  if (hhmm < '12') return 'ce matin'
  return (debut || fin) >= '12' && hhmm < '18' ? 'cet après-midi' : "aujourd'hui"
}
// Chaque date dit son objet : `libelle` (type de la visite) et `annonce` (« Raccordement prévu »)
// sont écrits par le serveur.
function ligneFenetre(intervention) {
  const objet = intervention?.libelle
  const debut = heure(intervention?.fenetre_debut)
  const prevue = /^\d{4}-\d{2}-\d{2}/.exec(intervention?.date_prevue || '')
  if (prevue && prevue[0] < aujourdhuiIso()) return null
  if (!debut) {
    // PC4-04 — passage prévu sans heure saisie (un contrôle, par exemple) : le jour seul.
    if (!prevue) return null
    return `${intervention.annonce || 'Passage prévu'} ${prevue[0] === aujourdhuiIso() ? "aujourd'hui" : dateLongue(prevue[0])}.`
  }
  const fin = heure(intervention?.fenetre_fin)
  const moment = momentAttendu(intervention?.date_prevue, intervention.fenetre_debut, intervention.fenetre_fin)
  if (moment) return objet ? `${objet}${NB}: l'équipe est attendue ${moment}.` : `L'équipe est attendue ${moment}.`
  const jour = dateLongue(intervention?.date_prevue)
  const quand = jour ? ` ${jour},` : ''
  const tete = objet ? `${objet}${NB}: arrivée prévue` : 'Arrivée prévue'
  return fin ? `${tete}${quand} ${plage(debut, fin)}.` : `${tete}${quand} à partir de ${debut}.`
}
// Distance à la française (« 4,2 km ») ; rien sans valeur servie.
function lignesArrivee(arrivee, enRoute) {
  if (!arrivee) return []
  const km = arrivee.distance_km != null ? `${formatNumber(arrivee.distance_km, { maxDecimals: 1 })}${NB}km` : null
  return [
    !enRoute && arrivee.eta_minutes != null ? `Arrivée estimée dans environ ${arrivee.eta_minutes} minutes.` : null,
    km ? `Votre équipe est à environ ${km}.` : null,
  ].filter(Boolean)
}
const enLettres = (n) => (n >= 0 && n <= 10 ? NOMBRES[n] : String(n))
const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const entierPositif = (n) => Number.isInteger(n) && n > 0

// Relecture 1 — durée de la pose : celle servie, sinon le nombre de jours du premier au
// dernier jour servis, compris. Un dimanche au milieu rend ce compte douteux : rien n'est dit.
function dureeDePose(pose) {
  // PC4-03 — pose commencée : les jours de travail servis (`jour.total`), jamais l'interruption comptée.
  if (pose?.commencee) return pose.jour?.total ?? null
  if (entierPositif(pose?.duree_jours)) return pose.duree_jours
  const a = lireDate(pose?.date_debut)
  const b = lireDate(pose?.date_fin)
  if (!a || !b) return null
  const debut = Date.UTC(a.a, a.m - 1, a.j)
  const jours = Math.round((Date.UTC(b.a, b.m - 1, b.j) - debut) / 86400000) + 1
  if (jours < 1 || new Date(debut).getUTCDay() + jours > 7) return null
  return jours
}

function lignesEquipe(pose, equipe) {
  // prénom absent, vide ou qui n'est pas une personne (un rôle) → « Notre équipe »
  const chef = estPrenom(equipe?.chef_prenom) ? equipe.chef_prenom.trim() : null
  const debut = heure(pose?.fenetre_debut)
  const fin = heure(pose?.fenetre_fin)
  const qui = chef ? `L'équipe de ${chef}` : 'Notre équipe'
  const moment = momentAttendu(pose?.date_debut, pose?.fenetre_debut, pose?.fenetre_fin)
  let arrivee = null
  if (moment) arrivee = `${qui} est attendue ${moment}.`
  else if (debut && fin) arrivee = `${qui} arrive ${plage(debut, fin)}.`
  else if (debut) arrivee = `${qui} arrive à partir de ${debut}.`
  else if (equipe) arrivee = `${qui} s'occupe de votre pose.`
  const n = equipe?.effectif
  const personnes = entierPositif(n) ? (n === 1 ? 'Une personne' : `${majuscule(enLettres(n))} personnes`) : null
  const d = lireDate(pose?.date_debut) ? dureeDePose(pose) : null // sans date, « pendant deux jours » ne dit rien
  const duree = entierPositif(d) ? (d === 1 ? 'une journée' : `${enLettres(d)} jours`) : null
  let combien = null
  if (personnes && duree) combien = `${personnes}, pendant ${duree}.`
  else if (personnes) combien = `${personnes}.`
  else if (duree) combien = `Pendant ${duree}.`
  return [arrivee, combien].filter(Boolean)
}

function Puce({ etat }) {
  const t = useT()
  if (etat === 'fait') {
    return (
      <span className="ch-suivi__puce" data-etat="fait" role="img" aria-label={t('fait')}>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M20 6L9 17l-5-5" /></svg>
      </span>
    )
  }
  if (etat === 'en_cours') {
    return <span className="ch-suivi__puce" data-etat="en_cours" role="img" aria-label={t('en cours')}><span /></span>
  }
  return <span className="ch-suivi__puce" data-etat="a_venir" role="img" aria-label={t('à venir')}><span /></span>
}

/* ACHT1406 / ACHT1903 — « Dernières nouvelles » (clé `nouvelles`, au plus 8 lignes
   servies, de la plus récente à la plus ancienne). Une ligne `etape` porte les
   mots du serveur ; une ligne `photo` est une photo choisie par le technicien ET
   relue par le bureau (D-CHL5-4), servie par un jeton propre à la photo. Les
   photos d'un même jour tiennent sur UNE ligne, comme la maquette. Rien n'est
   inventé : sans ligne servie, le bloc n'existe pas. */
const urlSure = (u) => (typeof u === 'string' && (/^\/(?!\/)/.test(u) || /^(https:\/\/|blob:)/.test(u)) ? u : null)
function lignesNouvelles(nouvelles) {
  const lignes = []
  for (const n of Array.isArray(nouvelles) ? nouvelles : []) {
    const texte = typeof n?.texte === 'string' ? n.texte.trim() : ''
    const photo = n?.type === 'photo' ? urlSure(n.photo_url) : null
    if (n?.type === 'photo' && !photo) continue
    if (!texte && !photo) continue
    const avant = lignes[lignes.length - 1]
    const date = datePassee(n.date)
    if (photo && avant?.photos.length > 0 && avant.date === date) { avant.photos.push(photo); continue }
    lignes.push({ date, texte, photos: photo ? [photo] : [] })
  }
  // PC6-01 — sans une seule nouvelle datée (ni photo), le bloc n'existe pas
  if (!lignes.some((l) => l.date || l.photos.length > 0)) return []
  return lignes.map((l) => (l.photos.length > 1 && l.texte === 'Photo de votre chantier'
    ? { ...l, texte: 'Photos de votre chantier' } : l))
}

/* ACHT1406 — ligne des garanties : seulement celles RÉELLEMENT saisies sur le
   chantier (clé `garanties`, libellé du serveur + durée) ; liste vide = ligne omise. */
function dureeEnMots(mois) {
  if (!entierPositif(mois)) return null
  if (mois % 12 !== 0) return `${mois}${NB}mois`
  return mois === 12 ? `1${NB}an` : `${mois / 12}${NB}ans`
}
function ligneGaranties(garanties) {
  const morceaux = (Array.isArray(garanties) ? garanties : [])
    .map((g) => (typeof g?.libelle === 'string' && g.libelle.trim() && dureeEnMots(g.duree_mois)
      ? `${g.libelle.trim()}${NB}: ${dureeEnMots(g.duree_mois)}` : null))
    .filter(Boolean)
  return morceaux.length > 0 ? morceaux.join(' · ') : null
}

/* PT-14 — le dossier de la loi 82-21 après la pose : ce que le serveur sait, rien de
   plus (ni date d'accord promise, ni organisme deviné). */
function ligneDossier(d) {
  if (!['depose', 'complement', 'accepte'].includes(d?.etat)) return null
  const depose = dateLongue(d.depose_le)
  const accepte = dateLongue(d.accepte_le)
  const chez = d.organisme ? ` (${d.organisme})` : ''
  const depot = depose ? `déposé le ${depose}` : 'déposé'
  if (d.etat === 'accepte') {
    return `${accepte ? `accepté le ${accepte}` : 'accepté'}${chez}${depose ? `, ${depot}` : ''}.`
  }
  return d.etat === 'complement'
    ? `${depot}. Un complément est demandé${chez}.`
    : `${depot}. En attente de la réponse de l'organisme${chez}.`
}

/* ACHT1902 — la réponse du client à sa date de pose. États servis :
   a_confirmer / confirmee / autre_date_proposee (rien à confirmer = `null`, le
   bloc n'existe pas). Le serveur écrit tout : la confirmation, ou la tâche du
   responsable quand une autre date est proposée (le planning ne bouge pas).
   Un refus est dit avec les mots du serveur quand il en donne. */
const ETATS_CONFIRMATION = new Set(['a_confirmer', 'confirmee', 'autre_date_proposee'])
const DELAI_MAX_JOURS = 180

function motsDuRefus(e) {
  const statut = e?.response?.status
  const corps = e?.response?.data
  if (!statut) return "Aucune réponse reçue. Vérifiez votre connexion internet, puis réessayez."
  if (statut >= 500) return 'Un souci de notre côté, réessayez dans un instant.'
  if (statut === 404) return "Ce lien n'est plus valide. Répondez au message qui vous l'a transmis pour en recevoir un nouveau."
  if (statut === 429) return "Trop d'essais à la suite. Réessayez dans une minute."
  if (typeof corps?.detail === 'string' && corps.detail.trim()) return corps.detail
  const champ = corps && typeof corps === 'object'
    ? Object.values(corps).map((v) => (Array.isArray(v) ? v[0] : v)).find((v) => typeof v === 'string' && v.trim())
    : null
  if (champ) return champ
  return statut === 409
    ? "Cette date n'est plus à confirmer. Rechargez la page."
    : "Votre réponse n'a pas pu être enregistrée. Rechargez la page et réessayez."
}

function ConfirmationDate({ confirmation, onRepondre }) {
  const t = useT()
  const [reponse, setReponse] = useState(null)
  const [{ proposee }, changer, vider, repris] = useBrouillon(`pose:${globalThis.location?.pathname}:${confirmation.date}`, { proposee: '' })
  const [ouvert, setOuvert] = useState(repris)
  const [envoi, setEnvoi] = useState(false)
  const [refus, setRefus] = useState(null)
  const c = reponse && ETATS_CONFIRMATION.has(reponse.etat) ? reponse : confirmation
  const zone = useSuivreFocus(`${ouvert}|${c.etat}`)
  const inerte = typeof onRepondre !== 'function'
  const jourPose = dateLongue(c.date)

  const envoyer = async (corps) => {
    if (inerte || envoi) return
    setEnvoi(true)
    setRefus(null)
    try {
      const suite = await onRepondre(corps)
      if (suite && ETATS_CONFIRMATION.has(suite.etat)) { setReponse(suite); setOuvert(false); vider() }
    } catch (e) {
      setRefus(motsDuRefus(e))
    } finally {
      setEnvoi(false)
    }
  }
  const proposer = (ev) => {
    ev.preventDefault()
    if (!proposee) { setRefus('Choisissez le jour qui vous conviendrait.'); return }
    if (proposee === c.date) { setRefus('Choisissez un jour différent de la date prévue.'); return }
    envoyer({ reponse: 'autre_date', date: c.date, date_proposee: proposee })
  }

  let etat = null
  const laPose = jourPose ? `la pose du ${jourPose}` : 'la date de votre pose'
  if (c.etat === 'confirmee') {
    etat = c.canal === 'telephone'
      ? `${majuscule(laPose)}${NB}: confirmée avec vous par téléphone.` : `Vous avez confirmé ${laPose}. Merci.`
  } else if (c.etat === 'autre_date_proposee') {
    const jour = dateLongue(c.date_proposee)
    etat = `${jour ? `Vous avez proposé ${jour}. ` : ''}Votre demande est transmise à la personne qui suit votre dossier.`
      + ` Tant qu'une nouvelle date n'est pas fixée avec vous, la pose reste prévue${jourPose ? ` ${jourPose}` : ''}.`
  }

  return (
    <div ref={zone} className="ch-suivi__reponse" data-etat={c.etat}>
      {etat && <p className="ch-suivi__reponse-etat" role="status">{t(etat)}</p>}
      {ouvert ? (
        <form className="ch-suivi__proposer" onSubmit={proposer} noValidate>
          <label className="ch-suivi__proposer-champ">
            <span>{t('Quel jour vous conviendrait pour la pose ?')}</span>
            <input type="date" value={proposee} min={isoLocal(1)} max={isoLocal(DELAI_MAX_JOURS)}
              onChange={(ev) => { changer({ proposee: ev.target.value }); setRefus(null) }} />
          </label>
          <div className="ch-suivi__gestes">
            <button type="submit" className="ch-suivi__confirmer" disabled={envoi}>
              {t(envoi ? 'Envoi…' : 'Envoyer cette date')}
            </button>
            <button type="button" className="ch-suivi__autre" disabled={envoi}
              onClick={() => { vider(); setOuvert(false); setRefus(null) }}>{t('Annuler')}</button>
          </div>
        </form>
      ) : (
        <div className="ch-suivi__gestes">
          {c.etat !== 'confirmee' && (
            <button type="button" className="ch-suivi__confirmer" disabled={inerte || envoi}
              onClick={() => envoyer({ reponse: 'confirmer', date: c.date })}>
              <Icone taille={18} trait={2.4} d="M20 6L9 17l-5-5" />
              {envoi ? t('Envoi…') : (
                <span className="ch-suivi__confirmer-texte">
                  {/* ACHT2024 — le bouton nomme la pose qu'il confirme : la carte peut écrire juste
                      au-dessus une autre date (raccordement, date proposée). Jamais « cette date ». */}
                  <span>{t(c.etat === 'autre_date_proposee' ? 'Garder la pose' : 'Confirmer la pose')}</span>{' '}
                  {dateCourte(c.date) && <span>{t(`du ${dateCourte(c.date)}`)}</span>}
                </span>
              )}
            </button>
          )}
          <button type="button" className="ch-suivi__autre" disabled={inerte || envoi}
            onClick={() => { setOuvert(true); setRefus(null) }}>
            {t('Proposer une autre date') === 'Proposer une autre date'
              ? <><span>Proposer une</span> <span>autre date</span></> : <span>{t('Proposer une autre date')}</span>}
          </button>
        </div>
      )}
      {refus && <p className="ch-suivi__reponse-refus" role="alert">{t(refus)}</p>}
    </div>
  )
}

/* Relecture 3, PC3-05 — le titre dit la MÊME étape que « Vous êtes ici » (même clé) :
   avant l'étape « Pose planifiée », la date de pose est une ligne, plus le titre. */
const Fort = ({ children }) => <span className="ch-suivi__date">{children}</span>
function titreDeLEtape(etape, datePose, passee) {
  switch (etape?.cle) {
    case 'signe':
      return <>Votre devis est <Fort>{etape.libelle === 'Devis accepté' ? 'accepté' : 'signé'}</Fort></>
    case 'materiel_commande':
      return <>Votre matériel est <Fort>{etape.libelle === 'Matériel reçu' ? 'reçu' : 'commandé'}</Fort></>
    case 'planifie':
      return datePose
        ? <>Votre pose {passee ? 'était' : 'est'} prévue <Fort>{datePose}</Fort></>
        : <>Votre pose est <Fort>planifiée</Fort></>
    case 'en_cours': return 'Votre pose est en cours'
    default: return etape?.libelle ? <>Votre installation : <Fort>{etape.libelle}</Fort></> : 'Votre installation solaire'
  }
}
// Le titre mis en valeur, dit en une phrase : ce que la traduction reconnaît.
const enTexte = (noeud) => (Array.isArray(noeud) ? noeud.map(enTexte).join('')
  : noeud?.props ? enTexte(noeud.props.children) : noeud ?? '')
function titreDit(titre, t) {
  const phrase = enTexte(titre)
  const traduit = t(phrase)
  if (traduit === phrase) return titre
  // MAQ-5 (maquette Portail-TelEtapeArabe) — la date garde sa couleur, traduite elle aussi.
  const fort = (Array.isArray(titre?.props?.children) ? titre.props.children : []).find((n) => n?.type === Fort)
  const mis = fort ? t(enTexte(fort)) : ''
  const debut = mis ? traduit.indexOf(mis) : -1
  return debut < 0 ? traduit : <>{traduit.slice(0, debut)}<Fort>{mis}</Fort>{traduit.slice(debut + mis.length)}</>
}
/* PC4-01 — dès l'étape « Pose », son jour est `pose.date_debut` (date servie, celle de la
   fiche) : la date portée par l'étape peut être celle du changement de statut, elle n'est lue
   ni dans la liste ni dans les nouvelles. Une étape d'AVANT datée après ce jour a le même
   défaut : sa date est tue. Une nouvelle d'étape restée sans date n'est pas montrée. */
const ETAPE_DE_LA_NOUVELLE = {
  'Votre devis est signé.': 'signe',
  'Votre devis est accepté.': 'signe',
  'Votre matériel est commandé.': 'materiel_commande',
  'Votre matériel est reçu.': 'materiel_commande',
  'La pose a commencé.': 'en_cours',
}
function avecLeJourDeLaPose(etapes, nouvelles, pose) {
  const rangPose = etapes.findIndex((e) => e.cle === 'en_cours')
  if (rangPose < 0 || etapes[rangPose].etat === 'a_venir') return { etapes, nouvelles }
  const servi = datePassee(pose?.date_debut)?.slice(0, 10) ?? null
  // PC8-01 — sans début RÉEL, `date_debut` n'est que la date prévue et le serveur ne date pas
  // l'étape : rien n'est dit. Il la tait aussi quand une étape d'avant est datée après ce jour.
  const reel = etapes[rangPose].date || pose?.commencee
    || etapes.slice(0, rangPose).some((e) => (e.date || '').slice(0, 10) > (servi ?? '9'))
  const jour = reel ? servi : null
  const dater = (cle, date) => {
    if (cle === 'en_cours') return jour
    const i = etapes.findIndex((e) => e.cle === cle)
    return jour && i >= 0 && i < rangPose && (date || '').slice(0, 10) > jour ? null : date
  }
  return {
    etapes: etapes.map((e) => ({ ...e, date: dater(e.cle, e.date) })),
    nouvelles: nouvelles
      .map((n) => (n?.type === 'etape' ? { ...n, date: dater(ETAPE_DE_LA_NOUVELLE[n.texte], n.date) } : n))
      .filter((n) => n?.type !== 'etape' || n.date)
      .sort((a, b) => (b?.date || '').localeCompare(a?.date || '')),
  }
}
/* PC5-02, PC5-04 — le retour de l'équipe est `pose.prochain_jour`, valeur du CHANTIER servie à
   tous ses liens et à l'aperçu de la fiche ; jamais la date de l'intervention du lien ouvert. */
const jourFutur = (iso) => (lireDate(iso) && iso.slice(0, 10) > aujourdhuiIso() ? iso.slice(0, 10) : null)
function retourDeLEquipe(pose) {
  const jour = pose?.commencee ? jourFutur(pose.prochain_jour) : null
  // PC7-02 — la fin prévue reste dite ; tombant ce même jour, elle tient dans la même phrase.
  const dernier = jour && jourFutur(pose.date_fin) === jour ? ', dernier jour prévu de la pose' : ''
  return jour ? `Votre équipe revient ${dateLongue(jour)}${dernier}.` : null
}
/* PC4-02 — pose commencée : le jour en cours sur le total, son premier jour, puis la suite. */
function lignesDePoseEnCours(pose, datePose, retour) {
  if (!pose?.commencee) return datePose ? [`Date de votre pose${NB}: ${datePose}.`] : []
  const { n, total } = pose.jour || {}
  const fin = jourFutur(pose.date_fin)
  return [
    entierPositif(n) && entierPositif(total) && total > 1 && n <= total ? `Aujourd'hui, jour ${n} sur ${total}.` : null,
    datePose ? `Pose commencée ${datePose}.` : null,
    retour,
    fin && !(retour && fin === jourFutur(pose.prochain_jour)) ? `Fin de la pose prévue ${dateLongue(fin)}.` : null,
  ].filter(Boolean)
}
/* PC3-06 — hors pose, la carte dit la date de l'étape si elle est servie, et l'étape suivante. */
function lignesDeLEtape(etapes, rang, datePose) {
  const etape = etapes[rang - 1]
  if (!etape) return []
  const suivante = etapes[rang]
  const date = rang > 4 ? dateLongue(etape.date) : null
  return [
    date ? `${etape.libelle}${NB}: ${date}.` : null,
    // D-PP-57 — son jour prévu est passé, rien n'est noté : la phrase neutre, jamais l'ancienne date.
    rang > 4 && !date && etape.date_depassee ? 'La nouvelle date est à fixer avec vous.' : null,
    rang > 4 && !suivante ? 'Toutes les étapes sont faites.' : null,
    suivante && (rang > 4 || (rang < 3 && !datePose)) ? `Étape suivante${NB}: ${suivante.libelle}.` : null,
    rang < 4 && !datePose ? `Date de votre pose${NB}: à fixer avec vous.` : null,
  ].filter(Boolean)
}

/* fin-ecrans T2-5 — `arrivee` (facultatif) : { en_route, eta_minutes, distance_km }
   de l'intervention du jour. En route (défaut quand `en_route` n'est pas dit), la
   carte du haut le dit d'abord ; minutes et distance ne viennent que du serveur,
   jamais d'une estimation de la page. ACHT1406 écart 2 : ces lignes vivaient dans
   un bloc « Votre intervention » ajouté, avec le nom d'un compte : bloc retiré. */
/* fid-tel-2 — `intervention` (facultatif) : { date_prevue, fenetre_debut,
   fenetre_fin } de l'intervention du lien, servis à la racine de la page publique. */
export default function SuiviClient({ suivi, niveauTitre = 1, children = null, arrivee = null, onRepondre = null }) {
  const t = useT()
  const s = suivi || {}
  const [photo, setPhoto] = useState(null) // PT-17 — la photo ouverte en grand
  const [cassees, setCassees] = useState([])
  // Le prochain passage est choisi par le SERVEUR, une fois pour l'aperçu du bureau et pour
  // chaque lien du client : aucune page n'en choisit un autre.
  const intervention = s.prochain_passage ?? null
  const { etapes, nouvelles: servies } = avecLeJourDeLaPose(Array.isArray(s.etapes) ? s.etapes : [],
    Array.isArray(s.nouvelles) ? s.nouvelles : [], s.pose)
  const documents = Array.isArray(s.documents) ? s.documents : []
  // MAQ-6 — une photo que le stockage ne rend pas n'est jamais montrée cassée ; sans photo, sa ligne part aussi.
  const nouvelles = lignesNouvelles(servies).map((n) => ({ ...n, photos: n.photos.filter((url) => !cassees.includes(url)), avait: n.photos.length }))
    .filter((n) => !n.avait || n.photos.length)
  const garanties = ligneGaranties(s.garanties)
  const dossier = ligneDossier(s.dossier_reseau)
  const idx = etapes.findIndex((e) => e.etat === 'en_cours')
  // PC3-05 — une seule clé : l'étape marquée « Vous êtes ici », à défaut le rang servi.
  const rang = idx >= 0 ? idx + 1 : Number.isInteger(s.etape_courante) ? s.etape_courante : null
  const courante = rang ? etapes[rang - 1] : null
  const datePose = dateLongue(s.pose?.date_debut)
  const avantPose = rang != null && rang <= 4
  const appel = appelClient(s.salutation_client)
  const Racine = niveauTitre === 1 ? 'main' : 'div' // A11Y-1 — seule la page du lien est un « contenu principal »
  const Titre = `h${niveauTitre}`
  const Sous = `h${Math.min(niveauTitre + 1, 6)}`
  // Phrase « Nous vous écrivons à chaque étape… » de la maquette OMISE (D-CHL5-24,
  // Reda 23/12/2026) : aucun envoi automatique ni avis de date changée n'existe.

  const enRoute = arrivee ? arrivee.en_route !== false : intervention?.en_route === true
  const surPlace = !enRoute && s.pose?.equipe_sur_place === true
  // ACHT1519 — `pose.a_venir` faux : le premier jour prévu est passé et le chantier n'en est
  // pas à la pose. Jamais « est prévue » ni une heure. « À fixer » n'est dit que si le DERNIER
  // jour prévu est passé aussi (une pose de deux jours peut être en cours).
  const passee = rang != null && rang < 4 && !!datePose && s.pose?.a_venir === false
  const finPassee = !(lireDate(s.pose?.date_fin) && s.pose.date_fin.slice(0, 10) >= aujourdhuiIso())
  let titre
  if (enRoute) {
    titre = arrivee?.eta_minutes != null
      ? `Votre équipe arrive, dans environ ${arrivee.eta_minutes} minutes`
      : 'Votre équipe est en route'
  } else titre = titreDeLEtape(courante, datePose, passee)
  // Rejeu N3 — l'étape est celle du statut ; une arrivée du jour ajoute seulement
  // cette ligne, et la date de pose reste dite jusqu'à la fin de la pose.
  // PC4-04 — le passage du lien est déjà dit par l'heure de la pose, le retour de l'équipe, le
  // jour de pose en cours, « en route », ou parce que c'est le jour même de la pose.
  const retour = rang === 4 ? retourDeLEquipe(s.pose) : null
  const jourDuLien = (intervention?.date_prevue || '').slice(0, 10)
  // Pose commencée : un lien daté jusqu'à la fin de pose est un jour de cette pose, déjà dite.
  const finDePose = (rang === 4 && s.pose?.commencee && s.pose.date_fin) || s.pose?.date_debut || ''
  const jourDejaDit = enRoute || (rang === 4 && !!s.pose?.jour && jourDuLien === aujourdhuiIso())
    || (avantPose && !!jourDuLien && (jourDuLien === finDePose.slice(0, 10)
      || (rang === 4 && !!s.pose?.commencee && jourDuLien <= finDePose.slice(0, 10))))
  // L'heure de la pose dit les jours de la pose, jamais une visite d'après (le raccordement).
  const apresLaPose = jourDuLien > (s.pose?.date_fin || s.pose?.date_debut || '').slice(0, 10)
  const dejaDit = (avantPose && !!heure(s.pose?.fenetre_debut) && !apresLaPose)
    || (jourDejaDit && !heure(intervention?.fenetre_debut))
  const lignes = [
    ...lignesArrivee(arrivee, enRoute),
    surPlace ? "Votre équipe est sur place aujourd'hui." : null,
    rang < 3 && datePose ? `Votre pose ${passee ? 'était' : 'est'} prévue ${datePose}.` : null,
    ...(enRoute || surPlace ? [] : lignesDeLEtape(etapes, rang, datePose)),
    ...(rang === 4 ? lignesDePoseEnCours(s.pose, datePose, retour) : []),
    // PT-13 — la raison est celle du serveur ; sans elle, rien n'est inventé.
    passee && !enRoute && !surPlace && finPassee ? s.pose.raison_depassee : null,
    passee && !enRoute && !surPlace && finPassee ? 'La nouvelle date est à fixer avec vous.' : null,
    ...(avantPose && !passee ? lignesEquipe(s.pose, s.equipe) : []),
    !surPlace && !passee && !dejaDit ? ligneFenetre(intervention) : null,
    // PT-12 — seulement une date saisie par une personne, qui est rappelée ce jour-là.
    (s.prochaine_nouvelle || '') >= isoLocal(0) && dateLongue(s.prochaine_nouvelle)
      ? `Prochaine nouvelle le ${dateLongue(s.prochaine_nouvelle)}.` : null,
  ].filter(Boolean)

  // ACHT1902 — la question n'est posée que si le serveur la sert, avant la pose,
  // et jamais par-dessus « votre équipe arrive » ou « est sur place ».
  const confirmation = rang != null && rang < 4 && !enRoute && !surPlace && !passee
    && ETATS_CONFIRMATION.has(s.pose?.confirmation_client?.etat)
    ? s.pose.confirmation_client : null

  const prenom = estPrenom(s.conseiller?.prenom) ? s.conseiller.prenom.trim() : null
  // ACHT1406 écart 4 / ACHT1502 — quand le pied nomme le conseiller, WhatsApp et
  // Appeler vont à SON numéro s'il est servi (`conseiller.telephone`, forme publiée
  // par entete_chantier.conseiller_du_chantier) ; sinon le numéro de la société.
  const e164 = (prenom ? normalizePhoneE164(s.conseiller?.telephone) : null) || normalizePhoneE164(s.societe?.telephone)
  const nomContact = prenom ? t(`${prenom},`) : s.societe?.nom || null
  const roleContact = prenom ? s.conseiller.role || 'votre contact' : 'votre installateur'

  return (
    <Racine className="chantiers-v2 ch-suivi">
      <header className="ch-suivi__entete">
        {s.societe?.nom ? <span className="ch-suivi__marque">{s.societe.nom}</span> : <span />}
        <span className="ch-suivi__lead">{t('Votre installation solaire')}{s.lieu ? ` · ${s.lieu}` : ''}</span>
      </header>

      <section className="ch-suivi__une" aria-label={t('Votre prochaine étape')}>
        <svg className="ch-suivi__lueur" width="200" height="140" viewBox="0 0 200 140" preserveAspectRatio="xMaxYMin slice" aria-hidden="true" focusable="false">
          <circle cx="172" cy="24" r="54" fill="none" stroke="currentColor" strokeOpacity="0.16" />
          <circle cx="172" cy="24" r="86" fill="none" stroke="currentColor" strokeOpacity="0.08" />
        </svg>
        <div className="ch-suivi__une-corps">
          <span className="ch-suivi__bonjour">{t(`Bonjour ${appel}`.trim())}</span>
          <Titre className="ch-suivi__titre">{titreDit(titre, t)}</Titre>
          {lignes.length > 0 && (
            <p className="ch-suivi__detail">{lignes.map((l) => <span key={l}>{t(l)}</span>)}</p>
          )}
          {confirmation && (
            <ConfirmationDate key={confirmation.date} confirmation={confirmation} onRepondre={onRepondre} />
          )}
        </div>
      </section>

      <section className="ch-suivi__carte" aria-label={t('Les étapes de votre installation')}>
        <div className="ch-suivi__tete">
          <Sous className="ch-suivi__h2">{t('Les étapes')}</Sous>
          {rang != null && etapes.length > 0 && (
            <span className="ch-suivi__compteur">{t(`étape ${rang} sur ${etapes.length}`)}</span>
          )}
        </div>
        <ol className="ch-suivi__etapes">
          {etapes.map((e) => {
            const date = e.etat === 'fait' ? dateCourte(datePassee(e.date)) : null
            const recu = date && e.libelle === 'Matériel reçu'
            return (
              <li key={e.cle} className="ch-suivi__etape" data-etat={e.etat}
                aria-current={e.etat === 'en_cours' ? 'step' : undefined}>
                <Puce etat={e.etat} />
                <span className="ch-suivi__libelle">
                  {/* La maquette : « Matériel commandé · reçu le 15 déc. » — la date servie est celle de la réception. */}
                  {t(recu ? 'Matériel commandé' : dateInsecable(e.libelle))}
                  {date && <span className="ch-suivi__quand">{' · '}{t(recu ? `reçu le ${date}` : date)}</span>}
                </span>
                {e.etat === 'en_cours' && <span className="ch-suivi__ici">{t('Vous êtes ici')}</span>}
              </li>
            )
          })}
        </ol>
        {dossier && (
          <p className="ch-suivi__dossier">
            <strong>{t(`Dossier réseau (loi${NB}82-21)`)}</strong>{NB}: {t(dossier)}
          </p>
        )}
      </section>

      {children}

      <section className="ch-suivi__carte" aria-label={t(nouvelles.length > 0 ? 'Nouvelles et documents' : 'Vos documents')}>
        {nouvelles.length > 0 && (
          <>
            <Sous className="ch-suivi__h2">{t('Dernières nouvelles')}</Sous>
            <ol className="ch-suivi__nouvelles">
              {nouvelles.map((n) => (
                <li key={`${n.date}|${n.texte}|${n.photos[0] || ''}`} className="ch-suivi__nouvelle">
                  {n.date && <span className="ch-suivi__nouvelle-date">{t(dateCourte(n.date))}</span>}
                  <span className="ch-suivi__nouvelle-texte">{t(n.texte)}</span>
                  {n.photos.length > 0 && (
                    <span className="ch-suivi__vignettes" data-rangee={n.photos.length > 3 ? 'entiere' : undefined}>
                      {n.photos.map((url, i) => (
                        <button key={url} type="button" className="ch-suivi__vignette"
                          onClick={() => setPhoto({
                            url, titre: t(`Photo de votre chantier${dateLongue(n.date) ? `, ${dateLongue(n.date)}` : ''}`) })}
                          aria-label={t(`Voir la photo${n.photos.length > 1 ? ` ${i + 1}` : ''}${dateLongue(n.date) ? ` du ${dateLongue(n.date)}` : ''}`)}>
                          <img src={url} alt="" width="44" height="44" loading="lazy"
                            onError={() => setCassees((c) => [...c, url])} />
                        </button>
                      ))}
                    </span>
                  )}
                </li>
              ))}
            </ol>
            <div className="ch-suivi__filet" aria-hidden="true" />
          </>
        )}
        <Sous className="ch-suivi__h2">{t('Vos documents')}</Sous>
        {documents.length > 0 ? (
          <ul className="ch-suivi__documents">
            {documents.map((doc) => (
              <li key={doc.url}>
                <a className="ch-suivi__document" href={doc.url} target="_blank" rel="noopener noreferrer">
                  <span className="ch-suivi__doc-picto">
                    <Icone taille={16} trait={1.9} d={FEUILLE} />
                  </span>
                  <span className="ch-suivi__doc-nom">
                    {t(doc.libelle)}
                    {/* PC3-13 — le point médian suit sa date ; si elle passe à la ligne, il disparaît */}
                    {dateCourte(doc.date) && (
                      <>
                        <span className="ch-suivi__blanc"> </span>
                        <span className="ch-suivi__quand"><span className="ch-suivi__point">·{NB}</span>{t(dateCourte(doc.date))}</span>
                      </>
                    )}
                  </span>
                  {/* D-CHL5-47 — seuls les comptes rendus sont servis ici : une page qui s'ouvre, jamais un PDF à montants. */}
                  <span className="ch-suivi__ouvrir">{t('Ouvrir')}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ch-suivi__vide">{t('Aucun document à consulter pour le moment.')}</p>
        )}
        {garanties && (
          <p className="ch-suivi__garanties">
            <Icone taille={16} trait={1.9} d="M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM12 7.5V12l3 2" />
            <span>{t(garanties)}</span>
          </p>
        )}
      </section>

      <CoordonneesSociete societe={{ ...s.societe, nom: prenom ? s.societe?.nom : null }} className="ch-suivi__societe" />
      <PiedContact nom={nomContact} role={roleContact} e164={e164} />
      <PhotoEnGrand photo={photo} onFermer={() => setPhoto(null)} />
    </Racine>
  )
}
