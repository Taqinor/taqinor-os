import { useCallback, useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useNavigate } from 'react-router-dom'
import installationsApi from '../../../api/installationsApi'
import savApi from '../../../api/savApi'
import CoqueChantiers from '../coque/CoqueChantiers'
import { useCadrePlein } from '../coque/contexteCoque'
import { AJourModule, ChampRechercheModule, DansEnteteModule } from '../coque/EnteteModule'
import { todayLocalIso } from '../../../lib/dateLocale'
import { formatNumber, toNumber } from '../../../lib/format'
import { normalise } from '../../../lib/apps/appSearch'
import { lireToutesLesPages } from '../../../utils/fetchAllPages'
import { statusLabel } from '../statuses'
import { estAutoriseEntree } from '../../../router/moduleGating'
import { GestePlanifier } from '../../../pages/installations/PlanificationPage'
import { GesteCommander } from './MaterielChantiers'
import useDocumentTitle from '../../../hooks/useDocumentTitle'
import { useIsAdminOrResponsable } from '../../../hooks/useHasPermission'
import useDroitMetier from '../../sav/useDroitMetier'
import ApercuWhatsAppDialog from '../../../components/ApercuWhatsAppDialog'
import { toast } from '../../../ui'

/* ACHT1311 — vue « Aujourd'hui » (maquette Main.dc.html), l'écran du matin du
   gérant. Rend la réponse de `chantiers/aujourdhui/` (contrat
   chantiers_aujourdhui.json) telle quelle : rien n'est calculé ici. Une valeur
   non servie (null) omet sa zone ou dit « à renseigner », jamais un chiffre
   inventé ; « À encaisser » n'existe que si la clé est servie (droit ventes).
   Chaque bouton mène à un écran EXISTANT (fiche, demande d'achat, planning) et
   n'est rendu que si la route cible est permise ; une clé de geste inconnue
   n'affiche aucun bouton. Un seul bouton doré : le premier de « À régler ».
   Un bouton fait ce que dit son libellé : « Replanifier et prévenir » / « Fixer
   la date » ouvrent « Planifier la pose » de CE chantier puis proposent le
   message WhatsApp prêt (rien ne part seul) ; sans le droit de planifier, le
   bouton devient « Ouvrir le planning ». « Commander les manques » ouvre le MÊME
   dialogue « Préparer la commande » que la vue Matériel. « Donner des nouvelles »
   (ACHT1904) propose le message WhatsApp prêt ; sans ce droit, il mène à la fiche. « Fixer la réception »
   ouvre l'écran de réception du chantier, pas sa fiche (qui redemandait le geste). */

const A_RENSEIGNER = 'à renseigner'
const PLANNING = '/planification'
const fiche = (id) => `/chantiers?id=${id}`
// Posé sur chaque lien vers une fiche : l'écran où revenir en la fermant.
const DEPUIS_ICI = { retour: '/chantiers/aujourdhui' }
const MATERIEL = '/chantiers/materiel'
// Écran « Réception avec le client » : sa route est dans le routeur, pas dans module.config,
// et n'a pas d'autre garde que l'accès au module (la même que la fiche).
const RECEPTION = '/chantiers/reception'
// Clé de geste servie → écran existant (et droit éventuel en plus de la route).
const GESTES = {
  replanifier_prevenir: () => PLANNING,
  fixer_date_pose: () => PLANNING,
  ouvrir_planning: () => PLANNING,
  commander_manques: () => MATERIEL,
  voir_manques: () => MATERIEL,
  voir_demande: () => '/chantiers/demandes-achat',
  preparer_commande: fiche,
  imprimer_chargement: fiche,
  fixer_reception: (id) => `${RECEPTION}?id=${id}`,
  donner_nouvelles: fiche,
  envoyer_rappel_whatsapp: fiche,
  facturer_etape: fiche,
  demander_acompte: fiche,
}
const PERM_GESTE = { facturer_etape: 'ventes_voir', demander_acompte: 'ventes_voir' }
const PLANIFIER = new Set(['replanifier_prevenir', 'fixer_date_pose'])
const clientDe = (l) => (l.titre ? l.titre.split(' — ')[0] : l.reference)

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
function jourDe(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  if (!m) return null
  return { nom: JOURS[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()], n: Number(m[3]) }
}
const jourLong = (iso) => { const j = jourDe(iso); return j ? `${j.nom} ${j.n}` : null }
const jourCourt = (iso) => {
  const j = jourDe(iso)
  return j ? `${j.nom[0].toUpperCase()}${j.nom.slice(1, 3)}. ${j.n}` : A_RENSEIGNER
}
const entier = (n) => Number.isInteger(n) && n >= 0
const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`
const montant = (v) => { const n = toNumber(v); return n === null ? null : formatNumber(n, { decimals: Number.isInteger(n) ? 0 : 2 }) }
const motifEquipe = (e) => (e.motif ? `${e.motif}${e.jusquau ? ` jusqu'à ${jourLong(e.jusquau)}` : ''}` : null)

function Chiffre({ titre, valeur, unite, pied }) {
  return (
    <section className="ch-auj__chiffre" aria-label={titre}>
      <span className="ch-auj__surtitre">{titre}</span>
      <p className="ch-auj__valeur">
        {valeur === null ? <span className="ch-auj__vide">{A_RENSEIGNER}</span> : <><strong>{valeur}</strong> <span>{unite}</span></>}
      </p>
      {pied ? <p className="ch-auj__pied">{pied}</p> : null}
    </section>
  )
}

function EnCours({ s }) {
  const etapes = s?.par_etape ?? []
  const resume = etapes.map((e) => `${e.nombre} ${e.libelle}`).join(', ')
  return (
    <section className="ch-auj__encours" aria-label="Chantiers en cours">
      <span className="ch-auj__surtitre">Chantiers en cours</span>
      <p className="ch-auj__encours-total">
        <strong>{entier(s?.en_cours) ? s.en_cours : A_RENSEIGNER}</strong>
        {entier(s?.a_l_heure) && entier(s?.en_retard) ? (
          <span>dont <b>{s.a_l_heure} à l&apos;heure</b> et <b className={s.en_retard > 0 ? 'ch-auj__retard' : undefined}>{s.en_retard} en retard</b></span>
        ) : null}
      </p>
      <div className="ch-auj__repartition" role="img" aria-label={`Répartition : ${resume}`}>
        {etapes.map((e) => (
          <div key={e.cle} className="ch-auj__etape" data-etape={e.cle}>
            <span className="ch-auj__barre" aria-hidden="true" />
            <span className="ch-auj__etape-n">{e.nombre}</span>
            <span className="ch-auj__etape-l">{e.libelle}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ACHT1904 — « Donner des nouvelles » : le message, sans rien affirmer sur le chantier
   (l'écran n'en sait pas plus), s'ouvre dans WhatsApp où l'utilisateur le complète et
   l'envoie LUI-MÊME. Le lien est bâti par le serveur (ACRM50), qui refuse un client
   opposé : son motif est dit tel quel et aucun lien de repli n'est fabriqué ici.
   Ouvrir WhatsApp note le geste au journal du chantier (`nouvelle-donnee`), puis relit la
   journée : la ligne « sans nouvelle » disparaît. Fermer l'aperçu ne note rien.
   Mêmes droits que la route `lien-whatsapp` ; sans eux, la fiche du chantier. */
const MESSAGE_NOUVELLES = 'Bonjour, nous revenons vers vous au sujet de votre installation solaire. N’hésitez pas à nous répondre ici pour toute question.'
function GesteNouvelles({ l, vers, className, onFait }) {
  return (
    <GesteMessage id={l.installation_id} reference={l.reference} vers={vers} className={className} libelle={l.bouton} repli={l.bouton}
      titre={`Donner des nouvelles à ${clientDe(l)}`} message={MESSAGE_NOUVELLES}
      conseil="Complétez le message dans WhatsApp avec l’avancement du chantier." noteAuJournal="Ouvrir WhatsApp note au journal que vous avez donné des nouvelles."
      noter={async () => { await installationsApi.noterNouvelleDonnee(l.installation_id); await onFait?.() }} />
  )
}

/* Un message prêt pour le client : lien du serveur, aperçu, puis WhatsApp ; `noter`
   enregistre le geste quand le serveur sait le faire. */
function GesteMessage({ id, reference, vers, className, libelle, repli, titre, message, conseil, noteAuJournal = '', noter = null }) {
  const responsable = useIsAdminOrResponsable()
  const gerer = useDroitMetier('installation_gerer')
  const [apercu, setApercu] = useState(null)
  const [occupe, setOccupe] = useState(false)
  if (!responsable || !gerer) return <Link to={vers} state={DEPUIS_ICI} className={className}>{repli}</Link>
  const ouvrir = async () => {
    setOccupe(true)
    try {
      const { data } = await installationsApi.getLienWhatsappChantier(id, message)
      setApercu({ reference, message, url: null, wa_url: data?.wa_url ?? '', tel: Boolean(data?.wa_url) && !data.wa_url.includes('wa.me/?') })
    } catch (err) {
      const d = err?.response?.data?.detail
      toast.error(typeof d === 'string' ? d : 'Le message n’a pas pu être préparé. Vérifiez la connexion puis réessayez.')
    } finally { setOccupe(false) }
  }
  const ecrire = async () => {
    window.open(apercu.wa_url, '_blank', 'noopener')
    setApercu(null)
    if (!noter) return
    setOccupe(true)
    try {
      await noter()
    } catch (err) {
      const d = err?.response?.data?.detail
      toast.error(`WhatsApp s’est ouvert, mais le geste n’a pas été noté au journal : la ligne reste affichée.${typeof d === 'string' ? ` ${d}` : ''}`)
    } finally { setOccupe(false) }
  }
  const adresse = apercu?.tel === false
    ? 'Aucun numéro de contact sur la fiche du chantier : WhatsApp s’ouvre sans destinataire, choisissez le client.' : conseil
  return (<>
    <button type="button" className={className} disabled={occupe} onClick={ouvrir}>{libelle}</button>
    <ApercuWhatsAppDialog apercu={apercu} titre={titre}
      description={[adresse, 'Rien ne part sans vous.', noteAuJournal].filter(Boolean).join(' ')}
      onFermer={() => setApercu(null)}
      onOuvrir={ecrire} />
  </>)
}

function BoutonRegler({ l, vers, or, onFait }) {
  const classe = or ? 'ch-auj__bouton ch-auj__bouton--or' : 'ch-auj__bouton'
  if (PLANIFIER.has(l.geste)) {
    return <GestePlanifier cible={{ installation_id: l.installation_id, reference: l.reference, client: clientDe(l), replanifier: l.geste === 'replanifier_prevenir' }} libelle={l.bouton} className={classe} onFait={onFait} />
  }
  if (l.geste === 'commander_manques') return <GesteCommander installationId={l.installation_id} client={clientDe(l)} libelle={l.bouton} className={classe} onFait={onFait} />
  if (l.geste === 'donner_nouvelles') return <GesteNouvelles l={l} vers={vers} className={classe} onFait={onFait} />
  return <Link to={vers} state={DEPUIS_ICI} className={classe}>{l.bouton}</Link>
}

/* AUJ-4 — un manque servi SANS bouton (lecteur sans `achats_commander`) : la ligne la plus
   urgente ne reste pas une impasse, elle mène à la liste des manques. Commander reste au droit. */
const sansImpasse = (l) => (l.genre === 'manque' && !l.bouton ? { ...l, bouton: 'Voir les manques', geste: 'voir_manques' } : l)

/* Verdict 2 (1), choix de l'orchestrateur du 24/12 — l'argent dû tient en UNE ligne (nombre
   et total servis), ses tranches à un clic. `null` : rien de dû, ou montant non servi à ce
   lecteur (la ligne ne lui est pas montrée). */
function argentDu(donnees) {
  const a = donnees.synthese?.a_encaisser
  const total = montant(a?.montant_ttc)
  if (total === null || !a.tranches?.length) return null
  const connus = chantiersConnus(donnees, [])
  const titres = new Map((donnees.a_regler ?? []).map((l) => [l.installation_id, l.titre]))
  return {
    nb: a.nb_etapes, total,
    tranches: a.tranches.map((t) => {
      const c = connus.get(t.installation_id)
      return { ...t, reference: c?.reference, titre: titres.get(t.installation_id) ?? ([c?.client, c?.ville].filter(Boolean).join(' — ') || c?.titre || c?.reference || 'Chantier') }
    }),
  }
}

function Tranche({ t, cible }) {
  const du = montant(t.montant_ttc)
  const acompte = String(t.cle).split('#')[0] === 'acompte'
  const vers = cible(acompte ? 'demander_acompte' : 'facturer_etape', t.installation_id)
  return (
    <li className="ch-auj__tranche">
      <div className="ch-auj__ligne-texte">
        <Link to={fiche(t.installation_id)} state={DEPUIS_ICI} className="ch-auj__lien">{t.titre}</Link>
        <span className="ch-auj__detail">{t.libelle} · {du === null ? A_RENSEIGNER : `${du} DH`}</span>
      </div>
      {!vers ? null : acompte ? (
        <GesteMessage id={t.installation_id} reference={t.reference} vers={vers} className="ch-auj__bouton" libelle="Relancer l’acompte" repli="Voir l’argent"
          titre={`Relancer l’acompte de ${clientDe(t)}`} conseil="Relisez le message, puis envoyez-le dans WhatsApp."
          message={`Bonjour, l’acompte de votre installation solaire${du === null ? '' : ` (${du} DH TTC)`} reste à régler. N’hésitez pas à nous répondre ici pour toute question.`} />
      ) : <Link to={vers} state={DEPUIS_ICI} className="ch-auj__bouton">Voir l’argent</Link>}
    </li>
  )
}

function LigneArgent({ argent, cible }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <li className="ch-auj__ligne ch-auj__ligne--argent">
      <span className="ch-auj__point" data-genre="a_encaisser" aria-hidden="true" />
      <div className="ch-auj__ligne-texte">
        <span className="ch-auj__fort">À encaisser : {argent.nb} {pluriel(argent.nb, 'tranche')} {pluriel(argent.nb, 'due')}, {argent.total} DH</span>
      </div>
      <button type="button" className="ch-auj__bouton" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>{ouvert ? 'Masquer le détail' : 'Voir le détail'}</button>
      {ouvert ? (
        <ul className="ch-auj__tranches" aria-label="Tranches à encaisser">
          {argent.tranches.map((t, i) => <Tranche key={`${t.installation_id}-${t.cle}-${i}`} t={t} cible={cible} />)}
        </ul>
      ) : null}
    </li>
  )
}

/* Verdict 2 (2) — conflits du Planning (équipe OU personne prise sur deux chantiers le même
   jour). La synthèse ne les sert pas : ils sont lus à LEUR source, `planning-semaine`, sur les
   deux semaines que couvrent les 7 jours. `null` = pas (encore) lus : l'écran n'affirme rien. */
// Jour servi (`AAAA-MM-JJ`) + n jours : un calcul de calendrier, écrit et relu dans le même fuseau.
const plusJours = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return todayLocalIso(d, 'UTC')
}
const lundiDe = (iso, semaines = 0) => plusJours(iso, 7 * semaines - ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7))
const enMots = (noms) => (noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms.join(''))

function conflitsDe(semaine, jour) {
  const cartes = new Map((semaine.equipes ?? []).flatMap((e) => e.jours.flatMap((j) => j.cartes)).map((c) => [c.intervention_id, c]))
  return (semaine.conflits ?? []).filter((c) => c.date >= jour).map((c) => {
    const prises = c.cartes.map((id) => cartes.get(id)).filter(Boolean)
    const chantiers = [...new Map(prises.map((x) => [x.installation_id, x.client || x.reference])).values()]
    return {
      genre: 'conflit', cle: `${c.date}-${c.equipe_id ?? c.equipe_nom}-${c.cartes.join('.')}`, jour: c.date,
      installations: prises.map((x) => x.installation_id), titre: c.equipe_nom,
      detail: `En double ${jourLong(c.date)}${chantiers.length ? ` : ${enMots(chantiers)}` : ''}.`, bouton: 'Ouvrir le planning',
    }
  })
}

function useConflits(donnees, lisible) {
  const [conflits, setConflits] = useState(null)
  useEffect(() => {
    if (!lisible || !donnees.date) return undefined
    let vivant = true
    Promise.resolve()
      .then(() => Promise.all([0, 1].map((n) => installationsApi.getPlanningSemaine(lundiDe(donnees.date, n)))))
      .then((rs) => { if (vivant) setConflits(rs.flatMap((r) => conflitsDe(r.data, donnees.date))) })
      .catch(() => { if (vivant) setConflits(null) })
    return () => { vivant = false }
  }, [donnees, lisible])
  return conflits
}

/* Les lignes dans l'ordre d'urgence servi : retards, conflits, manques, réceptions, argent,
   clients sans nouvelle. Un conflit déjà dit par la ligne de manque de l'un de ses chantiers
   (« … est déjà prise lundi ») n'est pas répété. */
function lignesARegler(servies, conflits, argent) {
  const autres = servies.filter((l) => l.genre !== 'a_encaisser').map(sansImpasse)
  const dejaDit = (c) => autres.some((l) => l.genre === 'manque' && c.installations.includes(l.installation_id)
    && l.detail?.includes('déjà prise') && l.detail.includes(jourDe(c.jour).nom))
  const rang = (l) => ['retard', 'conflit', 'manque', 'reception', 'argent'].indexOf(l.genre) + 1 || 9
  return [...autres, ...(conflits ?? []).filter((c) => !dejaDit(c)), ...(argent ? [{ genre: 'argent', argent }] : [])]
    .sort((a, b) => rang(a) - rang(b))
}

function ARegler({ donnees, cible, voirPlanning, onFait }) {
  const servies = donnees.a_regler ?? []
  const conflits = useConflits(donnees, voirPlanning)
  const argent = argentDu(donnees)
  const lignes = lignesARegler(servies, conflits, argent)
  const avecBouton = lignes.map((l) => (l.genre === 'conflit' ? PLANNING : l.bouton ? cible(l.geste, l.installation_id) : null))
  const premier = avecBouton.findIndex(Boolean)
  const n = lignes.length
  // « Rien d'autre » seulement quand c'est su : planning lu et sans conflit, aucune ligne tue.
  const rienDAutre = conflits?.length === 0 && (argent || !servies.some((l) => l.genre === 'a_encaisser'))
  return (
    <section className="ch-auj__panneau ch-auj__regler" aria-label="À régler maintenant">
      <div className="ch-auj__tete">
        <h2 className="ch-auj__titre">À régler maintenant</h2>
        {n > 1 ? <span className="ch-auj__sous">{n}, du plus urgent au moins urgent</span> : null}
      </div>
      {n === 0 ? <p className="ch-auj__rien">Rien à régler pour l&apos;instant.</p> : (
        <ul className="ch-auj__liste">
          {lignes.map((l, i) => (l.argent ? <LigneArgent key="argent" argent={l.argent} cible={cible} /> : (
            <li key={`${l.genre}-${l.cle ?? l.installation_id}`} className="ch-auj__ligne">
              <span className="ch-auj__point" data-genre={l.genre} aria-hidden="true" />
              <div className="ch-auj__ligne-texte">
                <Link to={l.genre === 'conflit' ? PLANNING : fiche(l.installation_id)} state={DEPUIS_ICI} className="ch-auj__lien">{l.titre || l.reference}</Link>
                {l.detail ? <span className="ch-auj__detail">{l.detail}</span> : null}
              </div>
              {avecBouton[i] ? <BoutonRegler l={l} vers={avecBouton[i]} or={i === premier} onFait={onFait} /> : null}
            </li>
          )))}
        </ul>
      )}
      <p className="ch-auj__note">Une ligne disparaît dès qu&apos;elle est réglée.{rienDAutre ? ' Rien d\'autre ne demande votre attention.' : ''}</p>
    </section>
  )
}

function etatEquipe(t) {
  if (t.statut === 'sur_site') return `Sur site${t.depuis ? ` depuis ${t.depuis}` : ''}`
  if (t.statut === 'pas_parti') return 'Pas encore parti'
  if (t.statut === 'rentre') return 'Rentré au dépôt'
  return `En route${t.arrivee_prevue ? ` · arrivée vers ${t.arrivee_prevue}` : ''}`
}

function Equipe({ t }) {
  const sousTitre = [t.chantier || A_RENSEIGNER,
    [t.libelle, entier(t.jour) && entier(t.jours_total) ? `jour ${t.jour} sur ${t.jours_total}` : null].filter(Boolean).join(', ')]
    .filter(Boolean).join(' · ')
  const etat = etatEquipe(t)
  const ck = t.checklist && entier(t.checklist.faits) && entier(t.checklist.total) && t.checklist.total > 0 ? t.checklist : null
  const series = t.series && entier(t.series.releves) && entier(t.series.attendues) ? t.series : null
  // lot 2 — équipe arrivée (sur site, rentrée) : la barre et la ligne check-list /
  // photos / séries sont là (maquette, carte Hamza) ; une clé non servie y dit
  // « à renseigner », jamais un chiffre. lot 3 (écart 7) — équipe pas encore arrivée
  // et rien de mesuré : ni barre ni compteurs (maquette, carte Youssef « En route »).
  const mesures = t.statut === 'sur_site' || t.statut === 'rentre' || Boolean(ck) || entier(t.photos) || Boolean(series)
  // Verdict 2 (3) — les mesures non servies tiennent en UNE mention : la ligne ne passe plus à deux.
  const manquent = mesures ? [!ck && 'check-list', !entier(t.photos) && 'photos', !series && 'numéros de série'].filter(Boolean) : []
  const faits = [
    ck && <span key="ck">Check-list <strong>{ck.faits} / {ck.total}</strong></span>,
    entier(t.photos) && <span key="ph">Photos <strong>{t.photos}</strong></span>,
    series && <span key="se">Numéros de série <strong>{series.releves} / {series.attendues}</strong></span>,
    manquent.length > 0 && <span key="ar" className="ch-auj__a-renseigner">{enMots(manquent)[0].toUpperCase() + enMots(manquent).slice(1)} {A_RENSEIGNER}</span>,
    t.client_prevenu_a && <span key="cp">Client prévenu à {t.client_prevenu_a}</span>,
    t.a_faire && <span key="af">{t.a_faire}</span>,
  ].filter(Boolean)
  return (
    <article className="ch-auj__equipe">
      <div className="ch-auj__equipe-tete">
        <span className="ch-auj__initiale" aria-hidden="true">{t.initiale || '·'}</span>
        <div className="ch-auj__ligne-texte">
          <span className="ch-auj__fort">{t.equipe || 'Équipe à renseigner'}{entier(t.nb_poseurs) && t.nb_poseurs > 0 ? ` · ${t.nb_poseurs} ${pluriel(t.nb_poseurs, 'poseur')}` : ''}</span>
          <Link to={fiche(t.installation_id)} state={DEPUIS_ICI} className="ch-auj__detail ch-auj__lien-discret">{sousTitre}</Link>
        </div>
        <span className="ch-auj__etat" data-statut={t.statut}>{etat}</span>
      </div>
      {ck ? (
        <div className="ch-auj__progression" role="img" aria-label={`Check-list du jour : ${ck.faits} points sur ${ck.total}`}>
          <span style={{ width: `${Math.min(100, Math.round((ck.faits / ck.total) * 100))}%` }} />
        </div>
      ) : mesures ? <div className="ch-auj__progression ch-auj__progression--vide" role="img" aria-label="Check-list du jour : à renseigner" /> : null}
      {faits.length ? <div className="ch-auj__faits">{faits}</div> : null}
    </article>
  )
}

/* ACHT1901 (lot 3, contrat srv-syntheses) — `causes` ⊆ [pluie, vent] : un risque de vent
   SEUL ne porte pas le nuage de pluie. La phrase (`texte`) est servie prête, jamais recomposée ;
   `causes` absent (ancien contrat) = le pictogramme de la maquette. */
const ventSeul = (m) => Array.isArray(m.causes) && m.causes.includes('vent') && !m.causes.includes('pluie')

function Terrain({ terrain, equipes, meteo, voirPlanning }) {
  const dehors = new Set(terrain.map((t) => t.equipe))
  const restees = equipes.filter((e) => !dehors.has(e.nom) && (e.statut === 'indisponible' || e.statut === 'dispo'))
  return (
    <section className="ch-auj__panneau ch-auj__terrain" aria-label="Sur le terrain aujourd'hui">
      <h2 className="ch-auj__titre">Sur le terrain aujourd&apos;hui</h2>
      {terrain.length === 0 && restees.length === 0 ? <p className="ch-auj__rien">Aucune équipe sur le terrain aujourd&apos;hui.</p> : null}
      <div className="ch-auj__cartes">
      {terrain.map((t) => <Equipe key={`${t.equipe}-${t.installation_id}`} t={t} />)}
      {restees.map((e) => (
        <article key={e.equipe_id} className="ch-auj__equipe ch-auj__equipe--libre">
          <div className="ch-auj__equipe-tete">
            <span className="ch-auj__initiale" aria-hidden="true">{e.initiale || '·'}</span>
            <div className="ch-auj__ligne-texte">
              <span className="ch-auj__fort">{e.nom}</span>
              <span className="ch-auj__detail">
                {e.statut === 'indisponible'
                  ? `Pas de chantier : ${motifEquipe(e) ? `${motifEquipe(e)}${e.jusquau ? ' inclus' : ''}` : `indisponible, motif ${A_RENSEIGNER}`}`
                  : 'Pas de chantier aujourd\'hui'}
              </span>
            </div>
            {voirPlanning ? <Link to={PLANNING} className="ch-auj__lien-action">Voir le planning</Link> : null}
          </div>
        </article>
      ))}
      </div>
      {meteo.length ? (
        <div className="ch-auj__meteo-zone">
          {meteo.map((m) => (
            <p key={`${m.jour}-${m.installation_id}`} className="ch-auj__meteo" data-cause={ventSeul(m) ? 'vent' : 'pluie'}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                {ventSeul(m)
                  ? <path d="M12.8 19.6A2 2 0 1014 16H2M17.5 8a2.5 2.5 0 112 4H2M9.8 4.4A2 2 0 1111 8H2" />
                  : <><path d="M7 18a4 4 0 010-8 5.5 5.5 0 0110.6 1.6A3.3 3.3 0 0117.5 18z" /><path d="M9 21l1-2M13 21l1-2" /></>}
              </svg>
              {m.texte}
            </p>
          ))}
        </div>
      ) : null}
    </section>
  )
}

/* Verdict 2 (3) — « prochains jours » : la semaine commence demain. Un chantier du jour que
   « Sur le terrain » ne montre pas (posé, ou sans intervention) garde sa ligne « Auj. », sinon il
   ne serait nulle part. Une absence qui se répète est dite une fois, avec son dernier jour ;
   au bord de la fenêtre servie, la fin n'est pas connue : « au moins ». */
function semaineDe(jours, aujourdhui, equipes) {
  const bord = aujourdhui ? plusJours(aujourdhui, 7) : null
  const absences = new Map()
  const out = []
  for (const j of jours) {
    const lignes = []
    for (const l of j.lignes) {
      if (l.installation_id) { lignes.push({ ...l, texte: l.libelle }); continue }
      if (j.date === aujourdhui) continue // déjà dite par la carte de l'équipe
      const cle = `${l.equipe}|${l.libelle}`
      const plage = absences.get(cle)
      if (plage && plusJours(plage.fin, 1) === j.date) { plage.fin = j.date; continue }
      const ligne = { ...l, plage: { fin: j.date } }
      absences.set(cle, ligne.plage)
      lignes.push(ligne)
    }
    if (lignes.length) out.push({ date: j.date, lignes })
  }
  for (const j of out) for (const l of j.lignes) {
    if (!l.plage) continue
    const connue = equipes.find((e) => e.nom === l.equipe && e.jusquau >= l.plage.fin)?.jusquau
    const fin = connue ?? l.plage.fin
    l.texte = fin === j.date && fin !== bord ? l.libelle : `${l.libelle} jusqu'à ${jourLong(fin)}${!connue && fin === bord ? ' au moins' : ''}`
  }
  return out
}
// Deux chantiers le même jour : c'est celui qui n'a pas commencé qu'on déplace, pas la pose en cours.
const commence = (l) => entier(l.jour_rang) && l.jour_rang > 1
const aDeplacer = (l, lignes) => l.a_deplacer
  && !(commence(l) && lignes.some((o) => o.a_deplacer && o.equipe === l.equipe && !commence(o)))

function Semaine({ jours: servis, aujourdhui, equipes, voirPlanning }) {
  const jours = semaineDe(servis, aujourdhui, equipes)
  return (
    <section className="ch-auj__panneau ch-auj__semaine" aria-label="Les 7 prochains jours">
      <h2 className="ch-auj__titre">Les 7 prochains jours</h2>
      {jours.length === 0 ? <p className="ch-auj__rien">Rien de prévu sur les 7 prochains jours.</p> : (
        <ul className="ch-auj__jours">
          {jours.map((j) => (
            <li key={j.date}>
              <span className="ch-auj__jour">{j.date === aujourdhui ? 'Auj.' : jourCourt(j.date)}</span>
              <span className="ch-auj__jour-lignes">
                {j.lignes.map((l, i) => (
                  <span key={`${l.libelle}-${l.equipe}-${i}`} data-chantier={l.installation_id ? 'oui' : undefined}>
                    {i > 0 ? ' · ' : ''}{l.texte}
                    {aDeplacer(l, j.lignes) ? <> <strong className="ch-auj__deplacer">(à déplacer)</strong></> : null}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {voirPlanning ? <Link to={PLANNING} className="ch-auj__bouton ch-auj__bouton--plein">Ouvrir le planning</Link> : null}
    </section>
  )
}

/* AUJ-1 — la recherche de l'écran tient ce que son champ promet, sans accents ni casse :
   client, ville, référence et équipe de TOUS les chantiers non annulés (clôturés compris),
   numéros de série du parc posé si l'utilisateur peut le lire. Les chantiers déjà servis
   répondent tout de suite ; la liste complète est lue une fois, à la première frappe. */
const mots = (t) => normalise(t).split(/[\s—·,]+/).filter(Boolean)
const MAX_RESULTATS = 8
const SERIE_MIN = 4 // caractères, dont un chiffre : en dessous, ce n'est pas un numéro de série

function chantiersConnus(donnees, liste) {
  const par = new Map()
  const poser = (id, champs, equipe) => {
    if (!id) return
    const c = par.get(id) ?? { id, equipes: new Set() }
    for (const [cle, v] of Object.entries(champs)) if (v && !c[cle]) c[cle] = v
    if (equipe) c.equipes.add(equipe)
    par.set(id, c)
  }
  for (const c of liste) poser(c.id, { client: c.client_nom, ville: c.site_ville, reference: c.reference, statut: c.statut })
  for (const p of donnees.synthese?.positions ?? []) poser(p.installation_id, p)
  for (const l of donnees.a_regler ?? []) poser(l.installation_id, { titre: l.titre, reference: l.reference })
  for (const t of donnees.sur_le_terrain ?? []) poser(t.installation_id, { titre: t.chantier }, t.equipe)
  for (const j of donnees.jours ?? []) for (const l of j.lignes) poser(l.installation_id, { titre: l.libelle }, l.equipe)
  return par
}

function trouver(q, donnees, { liste, series }, voirPlanning) {
  const cherches = mots(q)
  const contient = (...textes) => { const t = normalise(textes.filter(Boolean).join(' ')); return cherches.every((m) => t.includes(m)) }
  const connus = chantiersConnus(donnees, liste)
  const parSerie = new Map(series.map((e) => [e.installation, e]))
  for (const e of series) if (!connus.has(e.installation)) connus.set(e.installation, { id: e.installation, equipes: new Set(), client: e.client_nom, reference: e.installation_reference })
  const chantiers = [...connus.values()]
    .filter((c) => parSerie.has(c.id) || contient(c.client ?? c.titre, c.ville, c.reference, ...c.equipes))
    .map((c) => ({
      cle: `c${c.id}`, vers: fiche(c.id), titre: c.client ? [c.client, c.ville].filter(Boolean).join(' — ') : c.titre || c.reference,
      detail: [c.reference, c.statut && statusLabel(c.statut), ...c.equipes, parSerie.has(c.id) && `n° de série ${parSerie.get(c.id).numero_serie}`].filter(Boolean).join(' · '),
    }))
  const occupees = new Set([...connus.values()].flatMap((c) => [...c.equipes]))
  const libres = (donnees.equipes_sorties?.detail ?? []).filter((e) => e.nom && !occupees.has(e.nom) && contient(e.nom))
    .map((e) => ({ cle: `e${e.nom}`, vers: voirPlanning ? PLANNING : null, titre: e.nom, detail: 'Aucun chantier dans les 7 prochains jours' }))
  return [...libres, ...chantiers]
}

function useSources(q) {
  const [liste, setListe] = useState({ etape: 'attente', lignes: [] })
  const [parc, setParc] = useState({ q: '', lignes: [], panne: false })
  const lue = useRef(false)
  const voitParc = useDroitMetier('equipement_voir')
  const texte = q.trim()
  const actif = texte !== ''
  useEffect(() => {
    if (!actif || lue.current) return
    lue.current = true
    lireToutesLesPages((p) => installationsApi.getInstallations({ annule: 'sans', ...p }))
      .then((lignes) => setListe({ etape: 'lue', lignes }))
      .catch(() => { lue.current = false; setListe({ etape: 'panne', lignes: [] }) })
  }, [actif])
  const serie = voitParc && texte.length >= SERIE_MIN && /\d/.test(texte) ? texte : ''
  useEffect(() => {
    if (!serie) return undefined
    let perime = false
    const minuteur = setTimeout(() => {
      lireToutesLesPages((p) => savApi.getEquipements({ search: serie, ...p }))
        .then((lignes) => { if (!perime) setParc({ q: serie, panne: false, lignes: lignes.filter((e) => e.installation && normalise(e.numero_serie).includes(normalise(serie))) }) })
        .catch(() => { if (!perime) setParc({ q: serie, panne: true, lignes: [] }) })
    }, 250)
    return () => { perime = true; clearTimeout(minuteur) }
  }, [serie])
  const parcAJour = !serie || parc.q === serie
  return {
    voitParc, liste: liste.lignes, series: serie && parcAJour ? parc.lignes : [],
    enCours: (liste.etape !== 'lue' && liste.etape !== 'panne') || !parcAJour,
    panne: liste.etape === 'panne' || Boolean(serie && parcAJour && parc.panne),
  }
}

function Resultats({ q, resultats, sources, onChoisir }) {
  const toutLErp = () => { onChoisir(); window.dispatchEvent(new CustomEvent('taqinor:command-palette', { detail: { q: q.trim() } })) }
  const reste = resultats.length - MAX_RESULTATS
  return (
    <div className="ch-auj__resultats" role="region" aria-label="Résultats de la recherche">
      {resultats.length ? (
        <ul>
          {resultats.slice(0, MAX_RESULTATS).map((x) => (
            <li key={x.cle}>
              {x.vers ? <Link to={x.vers} state={DEPUIS_ICI} onClick={onChoisir}><strong>{x.titre}</strong><span>{x.detail}</span></Link>
                : <p><strong>{x.titre}</strong> · {x.detail}</p>}
            </li>
          ))}
        </ul>
      ) : null}
      <p role="status">
        {sources.enCours ? 'Recherche en cours…' : null}
        {!sources.enCours && !resultats.length ? `Rien ne correspond à « ${q.trim()} ».${sources.voitParc ? ' Un numéro de série se trouve ici une fois le matériel entré au parc posé.' : ''}` : null}
        {!sources.enCours && reste > 0 ? `${reste} ${pluriel(reste, 'autre')} : précisez la recherche.` : null}
        {sources.panne ? ' La recherche est incomplète : une partie des chantiers n’a pas pu être lue.' : null}
      </p>
      <button type="button" onClick={toutLErp}>Chercher dans tout l&apos;ERP</button>
    </div>
  )
}

function Recherche({ donnees, voirPlanning }) {
  const [q, setQ] = useState('')
  const [ouvert, setOuvert] = useState(false)
  const naviguer = useNavigate()
  const sources = useSources(q)
  const actif = ouvert && q.trim() !== ''
  const resultats = actif ? trouver(q, donnees, sources, voirPlanning) : []
  const fermer = () => { setOuvert(false); setQ('') }
  const surTouche = (e) => {
    if (e.key === 'Escape') fermer()
    if (e.key === 'Enter' && e.target.tagName === 'INPUT' && resultats[0]?.vers) { fermer(); naviguer(resultats[0].vers, { state: DEPUIS_ICI }) }
  }
  return (
    <div className="ch-auj__cherche" onKeyDown={surTouche} onFocus={() => setOuvert(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOuvert(false) }}>
      <ChampRechercheModule valeur={q} onChange={(v) => { setQ(v); setOuvert(true) }}
        libelle={`Rechercher un client, une ville, une référence, une équipe${sources.voitParc ? ' ou un numéro de série' : ''}`}
        placeholder={sources.voitParc ? 'Client, ville, référence ou numéro de série' : 'Client, ville, référence ou équipe'} />
      {actif ? <Resultats q={q} resultats={resultats} sources={sources} onChoisir={fermer} /> : null}
    </div>
  )
}

/* fin-ecrans (Main-N1) — outils du bandeau (maquette Main) : la recherche de l'écran et
   « Tout est à jour », à l'heure RÉELLE du dernier chargement, absent tant qu'elle n'est
   pas connue. Pas de « Nouveau chantier » : décision D8, un chantier naît d'un devis signé. */
function OutilsBandeau({ chargeA, donnees, voirPlanning }) {
  return (<>
    <Recherche donnees={donnees} voirPlanning={voirPlanning} />
    <AJourModule heure={chargeA instanceof Date ? chargeA.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : null} />
  </>)
}

export function VueAujourdhui({ donnees, routes = [], onRecharger, chargeA = null }) {
  const role = useSelector((st) => st.auth?.role) || 'normal'
  const permissions = useSelector((st) => st.auth?.permissions)
  const permis = (chemin) => {
    const nu = chemin.split('?')[0]
    const route = routes.find((r) => r.path === (nu === RECEPTION ? '/chantiers' : nu))
    return Boolean(route) && (!route.roles || estAutoriseEntree(route, role, permissions))
  }
  const cible = (geste, id) => {
    const vers = GESTES[geste]
    if (!vers || !id) return null
    const perm = PERM_GESTE[geste]
    if (perm && role !== 'admin' && !(permissions || []).includes(perm)) return null
    const chemin = vers(id)
    return permis(chemin) ? chemin : null
  }
  const s = donnees.synthese || {}
  const eq = donnees.equipes_sorties || {}
  const indispo = (eq.detail || []).filter((e) => e.statut === 'indisponible')
  const piedEquipes = indispo.map((e) => `${e.nom} : ${motifEquipe(e) || `indisponible, motif ${A_RENSEIGNER}`}`).join(' · ')
  const prets = s.prets_a_poser
  const premierPret = prets?.chantiers?.[0]
  const encaisser = Object.prototype.hasOwnProperty.call(s, 'a_encaisser') ? s.a_encaisser : undefined
  const voirPlanning = permis(PLANNING)
  const plein = useCadrePlein()
  const outils = <OutilsBandeau chargeA={chargeA} donnees={donnees} voirPlanning={voirPlanning} />

  return (
    <div className="ch-auj">
      {/* L5 coque-cadre — en plein cadre, l'en-tête du module dit déjà le titre et la date. */}
      {plein ? <><h1 className="sr-only">Chantiers</h1><DansEnteteModule>{outils}</DansEnteteModule></> : (
        <header className="ch-auj__entete">
          <h1 className="ch-auj__module">Chantiers</h1>
          <span className="ch-auj__date">{donnees.jour_libelle || A_RENSEIGNER}</span>
          <span className="ch-auj__entete-outils">{outils}</span>
        </header>
      )}
      <div className="ch-auj__rangee ch-auj__rangee--haut">
        <EnCours s={s} />
        <Chiffre titre="Équipes sorties" valeur={entier(eq.sorties) ? eq.sorties : null}
          unite={entier(eq.total) ? `${pluriel(eq.sorties, 'équipe')} sur ${eq.total}` : ''} pied={piedEquipes} />
        <Chiffre titre="Prêts à poser" valeur={entier(prets?.nombre) ? prets.nombre : null}
          unite={pluriel(prets?.nombre, 'chantier')}
          pied={premierPret ? `${premierPret.client || premierPret.reference} : ${premierPret.resume ? premierPret.resume[0].toLowerCase() + premierPret.resume.slice(1) : A_RENSEIGNER}` : null} />
        {encaisser !== undefined ? (
          <Chiffre titre="À encaisser" valeur={montant(encaisser?.montant_ttc)} unite="DH"
            pied={entier(encaisser?.nb_etapes) && encaisser.nb_etapes > 0
              ? `${encaisser.nb_etapes} ${pluriel(encaisser.nb_etapes, 'étape')} ${encaisser.nb_etapes > 1 ? 'atteintes' : 'atteinte'}, pas encore ${encaisser.nb_etapes > 1 ? 'facturées' : 'facturée'}`
              : null} />
        ) : null}
      </div>
      <div className="ch-auj__rangee ch-auj__rangee--bas">
        <ARegler donnees={donnees} cible={cible} voirPlanning={voirPlanning} onFait={onRecharger} />
        <Terrain terrain={donnees.sur_le_terrain || []} equipes={eq.detail || []} meteo={donnees.meteo_a_risque || []}
          voirPlanning={voirPlanning} />
        <Semaine jours={donnees.jours || []} aujourdhui={donnees.date} equipes={eq.detail || []} voirPlanning={voirPlanning} />
      </div>
    </div>
  )
}

export default function AujourdhuiChantiers({ config = null }) {
  useDocumentTitle('Chantiers — Aujourd\'hui') // ACHT1402 (T1-8) — titre d'onglet de la maquette
  const [etat, setEtat] = useState({ etape: 'chargement', donnees: null, a: null })
  const affiche = useRef(false)
  const charger = useCallback(() => Promise.resolve()
    .then(() => installationsApi.getChantiersAujourdhui())
    .then((r) => { affiche.current = Boolean(r?.data); setEtat({ etape: 'pret', donnees: r?.data ?? null, a: new Date() }) })
    .catch(() => {
      // Une actualisation ratée ne vide jamais l'écran : la journée affichée et son heure restent.
      if (affiche.current) toast.error('La journée n’a pas pu être actualisée : ce qui est affiché date du dernier chargement.')
      else setEtat({ etape: 'erreur', donnees: null })
    }), [])
  useEffect(() => { charger() }, [charger])
  const badge = etat.donnees?.synthese?.badge_materiel

  return (
    <CoqueChantiers config={config} badgeMateriel={Number.isInteger(badge) ? badge : null}>
      {etat.etape === 'pret' && etat.donnees ? <VueAujourdhui donnees={etat.donnees} routes={config?.routes ?? []} onRecharger={charger} chargeA={etat.a} /> : (
        <div className="ch-auj">
          <p className="ch-auj__etat-page" role={etat.etape === 'erreur' ? 'alert' : 'status'}>
            {etat.etape === 'chargement' ? 'Chargement de la journée…' : 'La journée n\'a pas pu être chargée. Vérifiez la connexion puis réessayez.'}
          </p>
          {etat.etape !== 'chargement' ? (
            <button type="button" className="ch-auj__bouton" onClick={() => { setEtat({ etape: 'chargement', donnees: null }); charger() }}>Réessayer</button>
          ) : null}
        </div>
      )}
    </CoqueChantiers>
  )
}
