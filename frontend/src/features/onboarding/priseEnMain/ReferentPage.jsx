/* PEM42 — le référent suit son collègue (maquettes `Referent` et `TelReferent`) :
   une question, deux réponses, jamais de note. Tout vient de `suivi/` (PEM6). */
import { useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, Check, Minus, Phone, MessageCircle } from 'lucide-react'
import useEstTelephone from '../../../hooks/useEstTelephone'
import { telHref, waHref } from '../../../lib/contactLinks'
import { fuseauMaroc } from '../../../lib/dateLocale'
import { envoyerMot, lireSuivi, relancerGeste, validerPret } from './directeurApi'
import { PAGE, CARTE, TITRE, OR, BOUTON, LIEN, CHAMP, dateSeule, jour, jourFinDePhrase, jourHeure, prenom, de, gestesDe, erreursDe, useLecture, aValider, PASTILLE_A_VALIDER } from './outils'
import { Attente, ConfirmerVuFaire, Erreur, MotsLaisses } from './directeur'
import { LIEUX, SANS_VISITE, adresseDe, decompte } from './commun'
import { relireSuivis } from './referentAcces'

const LONG = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
const fait = (g) => g.etat === 'fait' || g.etat === 'sait_deja'
const aujourdhui = () => {
  const d = new Date()
  const texte = new Intl.DateTimeFormat('fr-FR', { timeZone: fuseauMaroc(d), ...LONG }).format(d)
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}
const quand = (g) => {
  if (g.etat === 'sait_deja') return 'Savait déjà'
  if (!g.fait_le) return 'À faire'
  const date = jour(g.fait_le)
  return `Fait le ${date} à ${jourHeure(g.fait_le).slice(date.length + 1)}`
}
const ROND = {
  fait: 'bg-[#e6f2ec] text-[color:var(--v)] dark:bg-[#1a3a2e]',
  sait_deja: 'bg-[var(--p)] text-[color:var(--d)]',
  a_faire: 'border-2 border-solid border-[var(--p)]',
}
const Introuvable = () => <p role="alert" className="p-6 text-sm">Cette prise en main est introuvable.</p>

function Colonne({ palier }) {
  const compte = decompte(palier.gestes)
  return (
    <section aria-label={palier.titre} className="min-w-[200px] flex-1">
      <div className="flex min-h-[30px] items-baseline justify-between gap-2">
        <h2 className={`${TITRE} text-base`}>{palier.titre}</h2>
        <span className={`text-xs font-semibold ${compte.fini ? 'text-[color:var(--v)]' : 'text-[color:var(--d)]'}`}>{compte.texte}</span>
      </div>
      <ul className="m-0 list-none p-0">
        {palier.gestes.map((g) => (
          <li key={g.cle} className="flex min-h-[52px] items-center gap-2.5 border-0 border-t border-solid border-[var(--t)] py-1">
            <span aria-hidden="true" className={`box-border flex size-6 flex-none items-center justify-center rounded-full ${ROND[g.etat] ?? ROND.a_faire}`}>
              {g.etat === 'fait' && <Check size={14} strokeWidth={3} />}
              {g.etat === 'sait_deja' && <Minus size={14} strokeWidth={3} />}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-semibold">{g.titre}</span>
              <span className="text-xs text-[color:var(--d)]">{quand(g)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Barres({ paliers }) {
  return (
    <div className={`${CARTE} px-4 py-1`}>
      {paliers.map((p) => (
        <section key={p.cle} aria-label={p.titre} className="border-0 border-b border-solid border-[var(--t)] py-2.5 last:border-b-0">
          <div className="flex items-baseline justify-between">
            <h2 className={`${TITRE} text-base`}>{p.titre}</h2>
            <span className={`text-sm font-bold ${decompte(p.gestes).fini ? 'text-[color:var(--v)]' : ''}`}>{decompte(p.gestes).texte}</span>
          </div>
          <div aria-hidden="true" className="mt-2.5 flex gap-1">
            {p.gestes.filter((g) => g.etat !== 'sait_deja' && g.etat !== 'nouveau').map((g) => <span key={g.cle} className={`h-1.5 flex-1 rounded-full ${fait(g) ? 'bg-[var(--v)]' : 'bg-[var(--p)]'}`} />)}
          </div>
        </section>
      ))}
    </div>
  )
}

function Suivi({ fiche, onFiche, telephone }) {
  const [mot, setMot] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [aConfirmer, setAConfirmer] = useState(false)
  const [suite, setSuite] = useState({}) // le refus du serveur ou la confirmation, par geste
  const { employe, blocage, pret } = fiche
  const nom = prenom(employe.nom)
  const texte = mot.trim()
  const bloque = blocage && gestesDe(fiche).find((g) => g.cle === blocage.geste)

  const agir = async (cle, appel, confirmation) => {
    setEnvoi(true)
    setSuite({})
    try {
      onFiche(await appel())
      if (cle !== 'relance') setMot('')
      setSuite({ cle, confirmation })
    } catch (e) {
      setSuite({ cle, erreur: Object.values(erreursDe(e)).join(' ') })
    } finally {
      setEnvoi(false)
    }
  }
  const repondre = (decision) => agir('reponse', () => validerPret(employe.id, texte ? { decision, mot: texte } : { decision }))
  // Z32 (maquette TelReferent) — au téléphone, un chantier ce jour : le doré y mène et le rappel
  // passe au second rang ; rien à valider : un bloc neutre, la réponse sous les contacts.
  const chantier = telephone && bloque && LIEUX[blocage.geste] && blocage.intervention_du_jour
  const rienAValider = telephone && !pret && !fiche.validation_possible
  const classeRappel = chantier ? `${LIEN} !min-h-11 !text-[color:var(--at)] underline`
    : `${fiche.validation_possible ? BOUTON : OR} mt-2 !min-h-12`
  const attenteDite = `Vous direz quand la prise en main ${de(nom)} est terminée.`
  const retour = (cle) => suite.cle === cle && (
    suite.erreur ? <Erreur>{suite.erreur}</Erreur>
      : suite.confirmation && <p role="status" className="m-0 text-sm font-semibold">{suite.confirmation}</p>
  )

  const carteBlocage = bloque && !pret && (
    <section aria-label={`${nom} est bloqué`} className="flex flex-col gap-1 rounded-[20px] border border-solid border-[var(--ab)] bg-[var(--af)] px-4 py-3 text-[color:var(--at)] md:p-4">
      <p className="m-0 text-sm">Bloqué depuis {blocage.jours} jour{blocage.jours > 1 ? 's' : ''} sur</p>
      <h2 className={`${TITRE} ${telephone ? 'text-xl' : 'text-base'}`}>{bloque.titre}</h2>
      <p className="m-0 text-sm">{blocage.ouvertures ? `Ouvert ${blocage.ouvertures} fois, jamais terminé` : 'Pas encore ouvert'}</p>
      {chantier && (
        <Link to={adresseDe(blocage.geste, chantier)} className={`${OR} mt-2`}>
          Lui montrer sur le chantier<ArrowRight size={18} aria-hidden="true" />
        </Link>
      )}
      <button type="button" disabled={envoi} className={classeRappel}
        onClick={() => agir('relance', () => relancerGeste(employe.id, { cle: blocage.geste }), `Rappel envoyé. ${nom} le verra à sa prochaine connexion.`)}>
        Rappeler ce geste à {nom}
      </button>
      {retour('relance')}
    </section>
  )

  const reponse = (
    <section aria-label="Validation" className={`${CARTE} flex flex-col gap-2 p-4`}>
      {pret ? (
        <p className="m-0 text-sm font-bold">{pret.valide_soi_meme ? 'Validé directement' : 'Vu faire'} par {pret.par}, le {jourFinDePhrase(pret.le)}.</p>
      ) : (
        <>
          {!rienAValider && <p className="m-0 text-base font-bold">{fiche.validation_possible && !fiche.attente ? `Vous avez vu ${nom} faire ces gestes ?` : attenteDite}</p>}
          {!rienAValider && !fiche.validation_possible && <p className="m-0 text-sm text-[color:var(--d)]">{fiche.validation_raison}</p>}
          {fiche.reponse_referent?.reponse === 'pas_encore' && (
            <p className="m-0 text-sm text-[color:var(--d)]">Vous avez répondu « pas encore » le {jourFinDePhrase(fiche.reponse_referent.le)}. Vous pourrez changer votre réponse.</p>
          )}
        </>
      )}
      <label htmlFor="mot-referent" className={`${TITRE} mt-1 text-base`}>Un mot pour {nom}</label>
      <span id="mot-facultatif" className="text-xs text-[color:var(--l)]">Facultatif</span>
      <MotsLaisses mots={fiche.mots} />
      <input id="mot-referent" aria-describedby="mot-facultatif" placeholder="Une phrase courte" value={mot}
        onChange={(e) => setMot(e.target.value)} className={`${CHAMP} !min-h-12 !text-base`} />
      {!pret && fiche.validation_possible && (aConfirmer
        ? <ConfirmerVuFaire nom={nom} disabled={envoi} classe={`${OR} mt-1 w-full`} oui={() => repondre('vu_faire')} annuler={() => setAConfirmer(false)} />
        : <button type="button" disabled={envoi || Boolean(fiche.attente)} className={`${OR} mt-2 disabled:cursor-default disabled:opacity-50 disabled:shadow-none`} onClick={() => setAConfirmer(true)}>Je l’ai vu faire</button>
      )}
      {!pret && fiche.validation_possible && <p className="m-0 text-xs text-[color:var(--d)]">Tout est fait. Vous confirmez que le travail est bon.</p>}
      {!pret && <button type="button" disabled={envoi} className={`${BOUTON} !min-h-12`} onClick={() => repondre('pas_encore')}>Pas encore</button>}
      {texte && (
        <button type="button" disabled={envoi} className={`${LIEN} !min-h-12`}
          onClick={() => agir('mot', () => envoyerMot(employe.id, { mot: texte }), 'Mot envoyé.')}>
          {pret ? 'Envoyer ce mot' : 'Envoyer ce mot sans répondre'}
        </button>
      )}
      {retour('reponse')}{retour('mot')}
    </section>
  )

  const contacts = employe.telephone ? (
    <div className="flex gap-2">
      <a href={telHref(employe.telephone)} className={`${BOUTON} !min-h-12 flex-1`}><Phone size={18} aria-hidden="true" />Appeler {nom}</a>
      <a href={waHref(employe.telephone)} target="_blank" rel="noreferrer" className={`${BOUTON} !min-h-12 flex-1`}><MessageCircle size={18} aria-hidden="true" />WhatsApp {nom}</a>
    </div>
  ) : (
    <p className="m-0 text-sm text-[color:var(--d)]">Pas encore de numéro pour {nom} : il s’ajoute dans «&nbsp;Mes préférences&nbsp;».</p>
  )

  if (telephone) {
    return (
      <div className="flex flex-col gap-2.5">
        <header>
          <h1 className={`${TITRE} text-2xl`}>{nom}, que vous accompagnez</h1>
          <p className="m-0 mt-1 text-sm text-[color:var(--d)]">{aujourdhui()}</p>
        </header>
        {carteBlocage}
        {fiche.attente ? <p className="m-0 text-sm">{SANS_VISITE}</p> : <Barres paliers={fiche.paliers} />}
        {rienAValider ? (
          <div className="rounded-2xl bg-[var(--p)] px-4 py-3">
            <p className="m-0 text-sm font-bold">{attenteDite}</p>
            <p className="m-0 mt-1 text-sm text-[color:var(--d)]">{fiche.validation_raison}</p>
          </div>
        ) : reponse}
        {contacts}
        {rienAValider && reponse}
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-start gap-4">
      <article className={`${CARTE} min-w-0 flex-[1_1_640px] px-[26px] py-[22px]`}>
        <h1 className={`${TITRE} text-2xl`}>La prise en main {de(employe.nom)}</h1>
        <p className="m-0 mt-1 text-sm text-[color:var(--d)]">{employe.role} · arrivée {dateSeule(employe.arrive_le, LONG)} · vous l’accompagnez</p>
        {fiche.attente ? <p className="m-0 mt-6 text-sm">{SANS_VISITE}</p> : (
          <div className="mt-6 flex flex-wrap gap-7">
            {fiche.paliers.map((p) => <Colonne key={p.cle} palier={p} />)}
          </div>
        )}
      </article>
      <aside className="flex w-[360px] flex-none flex-col gap-3.5">
        {carteBlocage}
        {reponse}
      </aside>
    </div>
  )
}

export default function ReferentPage() {
  const { id } = useParams()
  const compte = useSelector((s) => s.auth.user?.id)
  const telephone = useEstTelephone()
  const { donnees, erreur, remplacer } = useLecture(lireSuivi)
  if (erreur?.response?.status === 403) return <Introuvable />
  if (!donnees) return <Attente erreur={erreur} />
  const suivis = donnees.employes.filter((e) => e.referent?.id === compte)
  const fiche = suivis.find((e) => String(e.employe.id) === id)
  if (!fiche) return <Introuvable />
  const onFiche = (neuve) => {
    remplacer({ ...donnees, employes: donnees.employes.map((e) => (e.employe.id === neuve.employe.id ? neuve : e)) })
    if (neuve.pret) relireSuivis() // la coque relit : plus personne à valider de ce côté
  }
  const attendent = suivis.filter(aValider).length
  // Au téléphone, les collègues tiennent sur une ligne qui défile : à dix-huit, ils prenaient l'écran.
  return (
    <div className={`${PAGE} p-4 pb-24 md:pb-4`}>
      {suivis.length > 1 && (
        <nav aria-label="Les collègues que vous accompagnez" className="mb-2 md:mb-3 md:flex md:flex-wrap md:gap-2">
          {/* D4 — seuls les noms défilent : le compte reste dans la largeur du téléphone. */}
          <div className="flex gap-2 overflow-x-auto md:contents">
          {suivis.map((e) => (
            <Link key={e.employe.id} to={`/prise-en-main/suivi/${e.employe.id}`} aria-current={e === fiche ? 'page' : undefined}
              ref={e === fiche ? (n) => { if (n) n.parentElement.scrollLeft = n.offsetLeft - n.parentElement.firstElementChild.offsetLeft } : undefined}
              className={`${BOUTON} !min-h-12 shrink-0 aria-[current=page]:!bg-[#0c1335] aria-[current=page]:!text-white`}>
              {e.employe.nom}
              {aValider(e) && <> <span className={PASTILLE_A_VALIDER}>À valider</span></>}
            </Link>
          ))}
          </div>
          {attendent > 0 && <p className="m-0 mt-1.5 self-center text-sm font-bold md:mt-0">{attendent} à valider</p>}
        </nav>
      )}
      <Suivi key={fiche.employe.id} fiche={fiche} onFiche={onFiche} telephone={telephone} />
    </div>
  )
}
