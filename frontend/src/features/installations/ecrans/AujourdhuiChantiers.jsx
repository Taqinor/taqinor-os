import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import installationsApi from '../../../api/installationsApi'
import CoqueChantiers from '../coque/CoqueChantiers'
import { useCadrePlein } from '../coque/contexteCoque'
import { AJourModule, BoutonRechercheModule, DansEnteteModule } from '../coque/EnteteModule'
import { formatNumber, toNumber } from '../../../lib/format'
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
   (ACHT1904) propose le message WhatsApp prêt ; sans ce droit, il mène à la fiche. */

const A_RENSEIGNER = 'à renseigner'
const PLANNING = '/planification'
const fiche = (id) => `/chantiers?id=${id}`
// Clé de geste servie → écran existant (et droit éventuel en plus de la route).
const GESTES = {
  replanifier_prevenir: () => PLANNING,
  fixer_date_pose: () => PLANNING,
  ouvrir_planning: () => PLANNING,
  commander_manques: () => '/chantiers/materiel',
  voir_demande: () => '/chantiers/demandes-achat',
  preparer_commande: fiche,
  imprimer_chargement: fiche,
  fixer_reception: fiche,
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
          <span>dont <b>{s.a_l_heure} à l&apos;heure</b> et <b className="ch-auj__retard">{s.en_retard} en retard</b></span>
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
   Mêmes droits que la route `lien-whatsapp` ; sans eux, la fiche du chantier. */
const MESSAGE_NOUVELLES = 'Bonjour, nous revenons vers vous au sujet de votre installation solaire. N’hésitez pas à nous répondre ici pour toute question.'
function GesteNouvelles({ l, vers, className }) {
  const responsable = useIsAdminOrResponsable()
  const gerer = useDroitMetier('installation_gerer')
  const [apercu, setApercu] = useState(null)
  const [occupe, setOccupe] = useState(false)
  if (!responsable || !gerer) return <Link to={vers} className={className}>{l.bouton}</Link>
  const ouvrir = async () => {
    setOccupe(true)
    try {
      const { data } = await installationsApi.getLienWhatsappChantier(l.installation_id, MESSAGE_NOUVELLES)
      setApercu({ reference: l.reference, message: MESSAGE_NOUVELLES, url: null, wa_url: data?.wa_url ?? '', tel: Boolean(data?.wa_url) && !data.wa_url.includes('wa.me/?') })
    } catch (err) {
      const d = err?.response?.data?.detail
      toast.error(typeof d === 'string' ? d : 'Le message n’a pas pu être préparé. Vérifiez la connexion puis réessayez.')
    } finally { setOccupe(false) }
  }
  return (<>
    <button type="button" className={className} disabled={occupe} onClick={ouvrir}>{l.bouton}</button>
    <ApercuWhatsAppDialog apercu={apercu} titre={`Donner des nouvelles à ${clientDe(l)}`}
      description={apercu?.tel === false
        ? 'Aucun numéro de contact sur la fiche du chantier : WhatsApp s’ouvre sans destinataire, choisissez le client. Rien ne part sans vous.'
        : 'Complétez le message dans WhatsApp avec l’avancement du chantier. Rien ne part sans vous.'}
      onFermer={() => setApercu(null)}
      onOuvrir={() => { window.open(apercu.wa_url, '_blank', 'noopener'); setApercu(null) }} />
  </>)
}

function BoutonRegler({ l, vers, or, onFait }) {
  const classe = or ? 'ch-auj__bouton ch-auj__bouton--or' : 'ch-auj__bouton'
  if (PLANIFIER.has(l.geste)) {
    return <GestePlanifier cible={{ installation_id: l.installation_id, reference: l.reference, client: clientDe(l), replanifier: l.geste === 'replanifier_prevenir' }} libelle={l.bouton} className={classe} onFait={onFait} />
  }
  if (l.geste === 'commander_manques') return <GesteCommander installationId={l.installation_id} client={clientDe(l)} libelle={l.bouton} className={classe} onFait={onFait} />
  if (l.geste === 'donner_nouvelles') return <GesteNouvelles l={l} vers={vers} className={classe} />
  return <Link to={vers} className={classe}>{l.bouton}</Link>
}

function ARegler({ lignes, cible, onFait }) {
  const avecBouton = lignes.map((l) => (l.bouton ? cible(l.geste, l.installation_id) : null))
  const premier = avecBouton.findIndex(Boolean)
  const n = lignes.length
  return (
    <section className="ch-auj__panneau ch-auj__regler" aria-label="À régler maintenant">
      <div className="ch-auj__tete">
        <h2 className="ch-auj__titre">À régler maintenant</h2>
        {n > 1 ? <span className="ch-auj__sous">{n}, du plus urgent au moins urgent</span> : null}
      </div>
      {n === 0 ? <p className="ch-auj__rien">Rien à régler pour l&apos;instant.</p> : (
        <ul className="ch-auj__liste">
          {lignes.map((l, i) => (
            <li key={`${l.genre}-${l.installation_id}`} className="ch-auj__ligne">
              <span className="ch-auj__point" data-genre={l.genre} aria-hidden="true" />
              <div className="ch-auj__ligne-texte">
                <Link to={fiche(l.installation_id)} className="ch-auj__lien">{l.titre || l.reference}</Link>
                {l.detail ? <span className="ch-auj__detail">{l.detail}</span> : null}
              </div>
              {avecBouton[i] ? <BoutonRegler l={l} vers={avecBouton[i]} or={i === premier} onFait={onFait} /> : null}
            </li>
          ))}
        </ul>
      )}
      <p className="ch-auj__note">Une ligne disparaît dès qu&apos;elle est réglée. Rien d&apos;autre ne demande votre attention.</p>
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
  const vide = <strong className="ch-auj__a-renseigner">{A_RENSEIGNER}</strong>
  const faits = [
    mesures && <span key="ck">Check-list {ck ? <strong>{ck.faits} / {ck.total}</strong> : vide}</span>,
    mesures && <span key="ph">Photos {entier(t.photos) ? <strong>{t.photos}</strong> : vide}</span>,
    mesures && <span key="se">Numéros de série {series ? <strong>{series.releves} / {series.attendues}</strong> : vide}</span>,
    t.client_prevenu_a && <span key="cp">Client prévenu à {t.client_prevenu_a}</span>,
    t.a_faire && <span key="af">{t.a_faire}</span>,
  ].filter(Boolean)
  return (
    <article className="ch-auj__equipe">
      <div className="ch-auj__equipe-tete">
        <span className="ch-auj__initiale" aria-hidden="true">{t.initiale || '·'}</span>
        <div className="ch-auj__ligne-texte">
          <span className="ch-auj__fort">{t.equipe || 'Équipe à renseigner'}{entier(t.nb_poseurs) && t.nb_poseurs > 0 ? ` · ${t.nb_poseurs} ${pluriel(t.nb_poseurs, 'poseur')}` : ''}</span>
          <Link to={fiche(t.installation_id)} className="ch-auj__detail ch-auj__lien-discret">{sousTitre}</Link>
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

function Semaine({ jours, voirPlanning }) {
  return (
    <section className="ch-auj__panneau ch-auj__semaine" aria-label="Les 7 prochains jours">
      <h2 className="ch-auj__titre">Les 7 prochains jours</h2>
      {jours.length === 0 ? <p className="ch-auj__rien">Rien de prévu sur les 7 prochains jours.</p> : (
        <ul className="ch-auj__jours">
          {jours.map((j) => (
            <li key={j.date}>
              <span className="ch-auj__jour">{jourCourt(j.date)}</span>
              <span className="ch-auj__jour-lignes">
                {j.lignes.map((l, i) => (
                  <span key={`${l.libelle}-${l.equipe}-${i}`} data-chantier={l.installation_id ? 'oui' : undefined}>
                    {i > 0 ? ' · ' : ''}{l.libelle}
                    {l.a_deplacer ? <> <strong className="ch-auj__deplacer">(à déplacer)</strong></> : null}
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

/* fin-ecrans (Main-N1) — outils du bandeau (maquette Main) : la recherche ouvre la
   recherche transverse de l'ERP (Ctrl K, chantiers compris : CommandPalette) au lieu
   d'un second moteur ; « Tout est à jour » porte l'heure RÉELLE du dernier chargement,
   absent tant qu'elle n'est pas connue. Pas de « Nouveau chantier » : décision D8,
   un chantier naît d'un devis signé. */
const ouvrirRecherche = () => window.dispatchEvent(new Event('taqinor:command-palette'))
const heureFr = (d) => (d instanceof Date ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : null)
const LIBELLE_RECHERCHE = 'Rechercher un chantier, une équipe, une ville ou une référence (Ctrl K)'
const TEXTE_RECHERCHE = 'Chantier, équipe, ville ou référence'

function OutilsBandeau({ chargeA }) {
  return (<>
    <button type="button" className="ch-auj__recherche" onClick={ouvrirRecherche}
      aria-label={LIBELLE_RECHERCHE} aria-keyshortcuts="Control+K">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
        <circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" />
      </svg>
      <span className="ch-auj__recherche-texte">{TEXTE_RECHERCHE}</span>
      <kbd className="ch-auj__touche">Ctrl K</kbd>
    </button>
    {chargeA instanceof Date ? (
      <span className="ch-auj__ajour">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        {`Tout est à jour · ${heureFr(chargeA)}`}
      </span>
    ) : null}
  </>)
}

export function VueAujourdhui({ donnees, routes = [], onRecharger, chargeA = null }) {
  const role = useSelector((st) => st.auth?.role) || 'normal'
  const permissions = useSelector((st) => st.auth?.permissions)
  const permis = (chemin) => {
    const route = routes.find((r) => r.path === chemin.split('?')[0])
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

  return (
    <div className="ch-auj">
      {/* L5 coque-cadre — en plein cadre, l'en-tête du module dit déjà le titre et la date. */}
      {plein ? <><h1 className="sr-only">Chantiers</h1><DansEnteteModule>
        <BoutonRechercheModule libelle={LIBELLE_RECHERCHE} texte={TEXTE_RECHERCHE} onOuvrir={ouvrirRecherche} />
        <AJourModule heure={heureFr(chargeA)} />
      </DansEnteteModule></> : (
        <header className="ch-auj__entete">
          <h1 className="ch-auj__module">Chantiers</h1>
          <span className="ch-auj__date">{donnees.jour_libelle || A_RENSEIGNER}</span>
          <span className="ch-auj__entete-outils"><OutilsBandeau chargeA={chargeA} /></span>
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
        <ARegler lignes={donnees.a_regler || []} cible={cible} onFait={onRecharger} />
        <Terrain terrain={donnees.sur_le_terrain || []} equipes={eq.detail || []} meteo={donnees.meteo_a_risque || []}
          voirPlanning={voirPlanning} />
        <Semaine jours={donnees.jours || []} voirPlanning={voirPlanning} />
      </div>
    </div>
  )
}

export default function AujourdhuiChantiers({ config = null }) {
  useDocumentTitle('Chantiers — Aujourd\'hui') // ACHT1402 (T1-8) — titre d'onglet de la maquette
  const [etat, setEtat] = useState({ etape: 'chargement', donnees: null, a: null })
  const charger = useCallback(() => Promise.resolve()
    .then(() => installationsApi.getChantiersAujourdhui())
    .then((r) => setEtat({ etape: 'pret', donnees: r?.data ?? null, a: new Date() }))
    .catch(() => setEtat({ etape: 'erreur', donnees: null })), [])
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
