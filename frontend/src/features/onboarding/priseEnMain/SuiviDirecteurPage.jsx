/* PEM45 — « Qui en est où » (maquette `DirSuivi`). Les comptes, « à aider » et le geste qui
   bloque viennent du serveur : l'écran ne calcule rien. */
import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { lireSuivi } from './directeurApi'
import { Attente, Avatar, Cadre } from './directeur'
import { decompte } from './commun'
import {
  BOUTON, CARTE, NOUVEL_EMPLOYE, OR, TITRE, compter, dateSeule, de, gestesDe, jourHeure, prenom, useLecture, aValider, PASTILLE_A_VALIDER } from './outils'

const titreDe = (fiche, cle) => gestesDe(fiche).find((g) => g.cle === cle)?.titre ?? cle
const ouvrir = (f) => (
  <Link to={`/prises-en-main/${f.employe.id}`} aria-label={`Ouvrir la prise en main ${de(f.employe.nom)}`} className={BOUTON}>Ouvrir</Link>
)

function Palier({ palier }) {
  const { faits, total, fini, texte } = decompte(palier.gestes)
  return (
    <div className="w-[112px] flex-none">
      <p className="m-0 mb-2 text-xs text-[color:var(--l)]">{palier.titre}</p>
      <div aria-hidden="true" className="flex gap-[3px]">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded ${i < faits ? 'bg-[var(--v)]' : 'bg-[var(--p)]'}`} />
        ))}
      </div>
      <p className={`m-0 mt-2 flex items-center gap-1 text-[13px] font-semibold ${fini ? 'text-[color:var(--v)]' : ''}`}>
        {texte}{fini && <Check size={14} strokeWidth={3} aria-hidden="true" />}
      </p>
    </div>
  )
}

function Carte({ fiche }) {
  const { employe, blocage, dernier_fait: dernier, referent } = fiche
  return (
    <article aria-label={employe.nom} className={`${CARTE} flex min-h-[168px] flex-wrap items-center gap-4 px-[22px] py-4`}>
      <div className="flex w-[220px] flex-none gap-3">
        <Avatar nom={employe.nom} />
        <div>
          <h2 className={`${TITRE} text-base`}>{employe.nom}</h2>
          <p className="m-0 text-[13px] text-[color:var(--d)]">{employe.role}</p>
          <p className="m-0 text-xs text-[color:var(--l)]">Arrivée : {dateSeule(employe.arrive_le)}</p>
          {aValider(fiche) && <span className={`mr-1.5 mt-1.5 ${PASTILLE_A_VALIDER}`}>À valider</span>}
          {fiche.a_aider && <span className="mt-1.5 inline-block rounded-full border border-solid border-[var(--ab)] bg-[var(--af)] px-2.5 py-0.5 text-xs font-bold text-[color:var(--at)]">à aider</span>}
        </div>
      </div>
      {fiche.paliers.map((p) => <Palier key={p.cle} palier={p} />)}
      <div className="w-[96px] flex-none text-[13px]">
        <p className="m-0 text-xs text-[color:var(--l)]">Référent</p>
        <p className="m-0 font-semibold">{referent ? prenom(referent.nom) : 'Aucun'}</p>
        {referent && <p className="m-0 text-xs text-[color:var(--l)]">{fiche.pret ? 'a validé' : 'validera'}</p>}
      </div>
      <div className="min-w-[150px] flex-1 text-[13px]">
        {blocage ? (
          <div className="rounded-xl border border-solid border-[var(--ab)] bg-[var(--af)] px-3.5 py-2.5 text-[color:var(--at)]">
            <p className="m-0 text-xs">Bloqué depuis {compter(blocage.jours, 'jour')} sur</p>
            <p className="m-0 font-bold">{titreDe(fiche, blocage.geste)}</p>
            <p className="m-0 text-xs">{blocage.ouvertures > 0 ? `Ouvert ${blocage.ouvertures} fois, jamais terminé` : 'Pas encore ouvert'}</p>
          </div>
        ) : (
          <>
            <p className="m-0 text-xs text-[color:var(--l)]">Dernier fait</p>
            <p className="m-0 font-semibold">{dernier ? titreDe(fiche, dernier.geste) : 'Rien pour le moment'}</p>
            {dernier && <p className="m-0 text-xs text-[color:var(--l)]">{[dernier.preuve, dernier.fait_le && jourHeure(dernier.fait_le)].filter(Boolean).join(' · ')}</p>}
          </>
        )}
      </div>
      {ouvrir(fiche)}
    </article>
  )
}

function Ligne({ fiche, employes }) {
  const { employe, situation } = fiche
  const suivis = employes.filter((f) => f.referent?.id === employe.id).map((f) => prenom(f.employe.nom))
  return (
    <li className="flex min-h-16 flex-wrap items-center gap-5 border-0 border-t border-solid border-[var(--t)] py-2">
      <div className="flex w-[236px] flex-none items-center gap-3">
        <Avatar nom={employe.nom} discret />
        <div>
          <p className="m-0 text-sm font-semibold">{employe.nom}</p>
          <p className="m-0 text-xs text-[color:var(--l)]">{employe.role}</p>
        </div>
      </div>
      <p className={`m-0 flex w-[200px] items-center gap-1.5 text-[13px] font-semibold ${situation === 'terminee' ? 'text-[color:var(--v)]' : 'text-[color:var(--l)]'}`}>
        {situation === 'terminee' ? <><Check size={14} strokeWidth={3} aria-hidden="true" />Terminée</> : 'Non accordée'}
      </p>
      <p className="m-0 min-w-0 flex-1 text-[13px] text-[color:var(--d)]">
        {suivis.length > 0 ? `Référent ${suivis.map(de).join(', ')}` : situation === 'non_accordee' && 'Rien ne s’affiche sur son compte'}
      </p>
      {ouvrir(fiche)}
    </li>
  )
}

export default function SuiviDirecteurPage() {
  const { donnees, erreur } = useLecture(lireSuivi)
  if (!donnees) return <Attente erreur={erreur} />
  const { employes } = donnees
  const enCours = employes.filter((f) => f.situation === 'en_cours')
  const autres = employes.filter((f) => f.situation !== 'en_cours')
  const aAider = enCours.find((f) => f.a_aider)
  return (
    <Cadre actif="suivi">
    <div className="flex flex-col gap-5">
      <header className={`${CARTE} flex min-h-24 flex-wrap items-center gap-4 px-[22px] py-3`}>
        <div className="flex-1">
          <h1 className={`${TITRE} text-2xl`}>Qui en est où</h1>
          <p className="m-0 mt-1 text-sm text-[color:var(--d)]">
            <strong className="text-[color:var(--e)]">{donnees.en_cours} en cours · {donnees.a_aider} à aider · {donnees.a_valider} à valider</strong> · des faits datés, mis à jour quand le travail est fait
          </p>
        </div>
        <Link to={NOUVEL_EMPLOYE} className={BOUTON}>Nouvel employé</Link>
        {aAider && <Link to={`/prises-en-main/${aAider.employe.id}`} className={OR}>Aider {prenom(aAider.employe.nom)}</Link>}
      </header>
      {enCours.map((f) => <Carte key={f.employe.id} fiche={f} />)}
      {employes.length === 0 && <p className="m-0 px-2 text-sm">Aucune prise en main n’est encore accordée.</p>}
      {autres.length > 0 && (
        <section className={`${CARTE} px-[22px] pb-1 pt-4`}>
          <h2 className={`${TITRE} mb-2 text-base`}>Les autres</h2>
          <ul className="m-0 list-none p-0">
            {autres.map((f) => <Ligne key={f.employe.id} fiche={f} employes={employes} />)}
          </ul>
        </section>
      )}
    </div>
    </Cadre>
  )
}
