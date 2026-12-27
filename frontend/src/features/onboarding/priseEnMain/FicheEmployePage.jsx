/* PEM45 — la fiche d'un employé (maquette `DirFiche`). Écart voulu avec le dessin : « Prêt » est
   validé par le référent (« Je l'ai vu faire » / « Pas encore ») ; le Directeur garde
   « Valider moi-même », tracé. Chaque route rend la fiche relue : l'écran l'affiche telle quelle. */
import { useCallback, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import { envoyerMot, lireReferents, lireSuivi, marquerSaitDeja, poserAccord, relancerGeste, validerPret } from './directeurApi'
import { Attente, Cadre, ConfirmerVuFaire, Erreur, Interrupteur, MotsLaisses } from './directeur'
import { SANS_VISITE, decompte } from './commun'
import {
  BOUTON, CARTE, CHAMP, LIEN, OR, TITRE, compter, dateSeule, de, erreursDe, gestesDe, heure, jour, jourAHeure, jourHeure, prenom, useLecture,
} from './outils'

const PROFILS = [
  ['debute', 'Débute dans le métier', 'Tous les gestes, pas à pas'],
  ['metier', 'A déjà du métier', 'L’essentiel de la maison'],
]

function Geste({ geste, blocage }) {
  const fait = geste.etat === 'fait'
  const regle = fait || geste.etat === 'sait_deja'
  const bloque = blocage?.geste === geste.cle
  return (
    <li className={`flex min-h-[62px] items-center gap-3 border-0 border-t border-solid py-2 ${bloque ? 'rounded-xl border-[var(--ab)] bg-[var(--af)] px-3 text-[color:var(--at)]' : 'border-[var(--t)]'}`}>
      <span aria-hidden="true" className={`box-border flex size-[22px] flex-none items-center justify-center rounded-full text-xs font-bold ${fait ? 'bg-[#e3f2eb] text-[#1e7a57]' : bloque ? 'bg-[#c99a2b] text-white' : regle ? 'bg-[var(--p)] text-[color:var(--d)]' : 'border-2 border-solid border-[#a9b1d6]'}`}>
        {fait ? <Check size={13} strokeWidth={3} /> : bloque ? '!' : regle ? '–' : null}
      </span>
      <div className="min-w-0">
        <p className="m-0 text-sm font-bold">{geste.titre}</p>
        <p className="m-0 text-xs">
          {fait && <><b className="text-[color:var(--v)]">Fait</b> · {[geste.preuve, geste.fait_le && jourHeure(geste.fait_le)].filter(Boolean).join(', ')}</>}
          {geste.etat === 'sait_deja' && <><b>Sait déjà</b>{geste.preuve && ` · ${geste.preuve}`}</>}
          {!regle && (bloque
            ? `Bloqué depuis ${compter(blocage.jours, 'jour')}${blocage.ouvertures > 0 ? ` · ouvert ${blocage.ouvertures} fois, jamais terminé` : ''}`
            : <>{geste.etat === 'nouveau' ? 'Nouveau' : 'Pas encore'} · se coche quand {geste.se_coche_quand}</>)}
        </p>
      </div>
    </li>
  )
}

function Palier({ palier, blocage }) {
  const { dits, total, texte } = decompte(palier.gestes)
  return (
    <section aria-label={palier.titre}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className={`${TITRE} text-base`}>{palier.titre}</h2>
        <span className="text-[13px] font-semibold text-[color:var(--d)]">{total ? `${dits} sur ${total}` : texte}</span>
      </div>
      <ul className="m-0 list-none p-0">
        {palier.gestes.map((g) => <Geste key={g.cle} geste={g} blocage={blocage} />)}
      </ul>
    </section>
  )
}

export default function FicheEmployePage() {
  const id = Number(useParams().id)
  const moi = useSelector((s) => s.auth.user?.id)
  const suivi = useLecture(lireSuivi)
  const liste = useLecture(useCallback(() => lireReferents({ employe: id }), [id]))
  const [erreurs, setErreurs] = useState({})
  const [envoi, setEnvoi] = useState(false)
  const [choix, setChoix] = useState(null)
  const [mot, setMot] = useState(null)
  const [confirme, setConfirme] = useState('')
  const [retour, setRetour] = useState({})
  // Le geste déjà relancé dont le renvoi attend un « oui ».
  const [aRenvoyer, setARenvoyer] = useState('')

  if (!suivi.donnees) return <Attente erreur={suivi.erreur} />
  const fiche = suivi.donnees.employes.find((f) => f.employe.id === id)
  if (!fiche) return <p role="alert" className="p-6 text-sm">Cet employé n’a pas de prise en main. <Link to="/prises-en-main">Retour à Qui en est où</Link></p>

  const { employe, referent, blocage } = fiche
  const nom = prenom(employe.nom)
  const [premier, semaine, ...suite] = fiche.paliers
  // Les paliers qui font « Prêt » : la confirmation dit ce qui n'y est pas prouvé.
  const requis = [premier, semaine].flatMap((p) => p?.gestes ?? []).filter((g) => g.etat !== 'sait_deja')
  const reste = requis.filter((g) => g.etat === 'a_faire' || g.etat === 'nouveau').length
  const compte = reste
    ? `${reste} ${reste > 1 ? 'gestes' : 'geste'} sur ${requis.length} ${reste > 1 ? 'ne sont pas encore prouvés' : 'n’est pas encore prouvé'}`
    : 'aucun geste ne reste à prouver'
  const questionMoiMeme = referent?.id === moi
    ? `Valider ${nom} alors que ${compte} ?`
    : `Valider ${nom} sans le référent ? ${compte[0].toUpperCase()}${compte.slice(1)}.`
  // Maquette DirFiche (CORRECTIONS-v1.2 F) : la condition dite avec ce qui reste et son avancement.
  const ouverts = [premier, semaine].filter((p) => p?.gestes.some((g) => g.etat === 'a_faire' || g.etat === 'nouveau'))
  const avance = decompte(ouverts.flatMap((p) => p.gestes))
  const condition = ouverts.length ? `Possible quand ${ouverts.map((p) => p.titre).join(' et ')} ${ouverts.length > 1 ? 'sont terminés' : 'est terminé'}. ${nom} en est à ${avance.dits} sur ${avance.total}.` : fiche.validation_raison ?? (fiche.validation_possible && 'Tout est fait.')
  const aRegler = gestesDe(fiche).filter((g) => g.etat === 'a_faire' || g.etat === 'nouveau')
  // Le geste qui bloque est proposé d'office.
  const geste = choix ?? (aRegler.some((g) => g.cle === blocage?.geste) ? blocage.geste : '')
  const texteMot = mot ?? ''
  const titres = new Map(gestesDe(fiche).map((g) => [g.cle, g.titre]))
  const relances = (fiche.relances ?? []).filter((r) => titres.has(r.geste))
  const dejaRelance = relances.find((r) => r.geste === geste)
  const possibles = liste.donnees?.referents ?? []

  // `ou` : la carte qui porte le geste — l'erreur du serveur s'affiche à côté.
  async function agir(ou, appel, ensuite) {
    setEnvoi(true)
    setErreurs({})
    setRetour({})
    setARenvoyer('')
    try {
      const nouvelle = await appel()
      suivi.remplacer({ ...suivi.donnees, employes: suivi.donnees.employes.map((f) => (f.employe.id === id ? nouvelle : f)) })
      ensuite?.(nouvelle)
    } catch (e) {
      setErreurs({ [ou]: erreursDe(e) })
    } finally {
      setEnvoi(false)
    }
  }
  const accord = (champs) => agir('accord', () => poserAccord(id, { accorde: fiche.accorde, ...champs }))
  const valider = (decision) => agir('pret', () => validerPret(id, { decision }), () => setConfirme(''))
  const messages = (ou) => Object.values(erreurs[ou] ?? {}).join(' ')
  const relancer = () => agir('geste', () => relancerGeste(id, { cle: geste }), () => setRetour({ geste: `Rappel envoyé. ${nom} le verra à sa prochaine connexion.` }))
  const direMot = (texte) => agir('mot', () => envoyerMot(id, { mot: texte }), (nouvelle) => {
    setMot(null)
    if (!texte) setRetour({ mot: 'Mot retiré.' })
    else if (nouvelle.mot) setRetour({ mot: `Envoyé à ${nom}, ${heure(nouvelle.mot.le)}` })
  })
  const dit = (ou) => retour[ou] && <p role="status" className="m-0 text-[13px] font-semibold text-[color:var(--v)]">{retour[ou]}</p>

  return (
    <Cadre actif="suivi">
    <div className="flex flex-wrap items-stretch gap-4">
      <section className={`${CARTE} min-w-0 flex-1 lg:min-w-[560px] px-[26px] py-[22px]`}>
        <Link to="/prises-en-main" className={LIEN}>Retour à Qui en est où</Link>
          <div>
            <h1 className={`${TITRE} text-2xl`}>La prise en main {de(employe.nom)}</h1>
            <p className="m-0 text-[13px] text-[color:var(--d)]">
              {[employe.role, `arrivée : ${dateSeule(employe.arrive_le, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`,
                PROFILS.find(([v]) => v === fiche.profil)?.[1].toLowerCase(), referent && `référent ${prenom(referent.nom)}`].filter(Boolean).join(' · ')}
            </p>
            {fiche.pret && <p className="m-0 text-[13px] font-semibold text-[color:var(--v)]">Terminée le {jourAHeure(fiche.pret.le)}</p>}
          </div>
        {fiche.paliers.length === 0 ? <p className="mt-6 text-sm">Rien ne s’affiche sur son compte : la prise en main n’est pas accordée.</p> : fiche.attente ? <p className="mt-6 text-sm">{SANS_VISITE}</p> : (
          <div className="mt-5 grid grid-cols-1 gap-8 lg:grid-cols-2">
            <div className="flex flex-col gap-[22px]">
              {[premier, ...suite].filter(Boolean).map((p) => <Palier key={p.cle} palier={p} blocage={blocage} />)}
            </div>
            <div>{semaine && <Palier palier={semaine} blocage={blocage} />}</div>
          </div>
        )}
      </section>

      <div className="flex w-full flex-col gap-3.5 xl:w-[392px]">
        <section className={`${CARTE} flex flex-col gap-3 p-5`}>
          <div className="flex items-center justify-between gap-3"><h2 className={`${TITRE} text-base`}>Pour {nom}</h2><div><Interrupteur libelle="Accordée" actif={fiche.accorde} disabled={envoi} onChange={(v) => accord({ accorde: v })} /></div></div>
          {fiche.accorde && (
            <>
              <div role="group" aria-label="Profil" className="grid grid-cols-2 gap-2">
                {PROFILS.map(([valeur, titre, sous]) => (
                  <button key={valeur} type="button" aria-pressed={fiche.profil === valeur} disabled={envoi} onClick={() => accord({ profil: valeur })}
                    className={`min-h-[62px] cursor-pointer rounded-xl border-0 px-3 py-2 text-left ${fiche.profil === valeur ? 'bg-[#0c1335] text-white dark:bg-[#e2b54a] dark:text-[#0c1335]' : 'bg-[var(--f)] text-[color:var(--e)]'}`}>
                    <span className="block text-[13px] font-bold">{titre}</span>
                    <span className="block text-xs opacity-80">{sous}</span>
                  </button>
                ))}
              </div>
              <label className="text-xs text-[color:var(--l)]">Référent
                <select className={`${CHAMP} mt-1`} value={referent?.id ?? ''} disabled={envoi}
                  onChange={(e) => accord({ referent: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">Aucun</option>
                  {referent && !possibles.some((c) => c.id === referent.id) && <option value={referent.id} disabled>{referent.nom}</option>}
                  {possibles.map((c) => <option key={c.id} value={c.id}>{c.nom}{c.role && ` (${c.role})`}</option>)}
                </select>
              </label>
            </>
          )}
          <Erreur>{messages('accord')}</Erreur>
          {fiche.accorde && aRegler.length > 0 && (
            <>
              <label className="text-xs text-[color:var(--l)]">Un geste en particulier
                <select className={`${CHAMP} mt-1`} value={geste} onChange={(e) => { setChoix(e.target.value); setARenvoyer('') }}>
                  <option value="">Choisissez un geste</option>
                  {aRegler.map((g) => <option key={g.cle} value={g.cle}>{g.titre}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={BOUTON} disabled={envoi || !geste} onClick={() => agir('geste', () => marquerSaitDeja(id, { cle: geste, sait_deja: true }), () => setChoix(null))}>Marquer « sait déjà »</button>
                {(!fiche.pret || aRegler.some((g) => g.etat === 'nouveau')) && (
                  <button type="button" className={BOUTON} disabled={envoi || !geste} onClick={() => (dejaRelance ? setARenvoyer(geste) : relancer())}>Relancer ce geste</button>
                )}
              </div>
              {dejaRelance && aRenvoyer === geste && (
                <div role="group" aria-label="Confirmer la relance" className="flex flex-wrap items-center gap-2">
                  <p className="m-0 w-full text-[13px]">Déjà relancé le {jourAHeure(dejaRelance.le)}. Envoyer un second rappel ?</p>
                  <button type="button" className={BOUTON} disabled={envoi} onClick={relancer}>Oui, relancer</button>
                  <button type="button" className={LIEN} onClick={() => setARenvoyer('')}>Annuler</button>
                </div>
              )}
            </>
          )}
          <Erreur>{messages('geste')}</Erreur>
          {dit('geste')}
          {relances.length > 0 && (
            <ul aria-label="Relances envoyées" className="m-0 list-none p-0 text-xs text-[color:var(--d)]">
              {relances.map((r) => <li key={r.geste}>{titres.get(r.geste)} : relancé le {jourAHeure(r.le)}</li>)}
            </ul>
          )}
        </section>

        {/* `peut_ecrire` : le serveur dit qui peut laisser un mot (N-12) ; les autres lisent le dernier. */}
        {fiche.accorde && (fiche.peut_ecrire || fiche.mot) && (
          <section className={`${CARTE} flex flex-col gap-3 p-5`}>
            <h2 className={`${TITRE} text-base`}>Un mot pour {nom}</h2>
            {fiche.peut_ecrire && <input aria-label={`Un mot pour ${nom}`} className={CHAMP} maxLength={500} placeholder="Une phrase courte" value={texteMot} onChange={(e) => setMot(e.target.value)} />}
            {fiche.peut_ecrire && <button type="button" className={`${BOUTON} self-start`} disabled={envoi || !texteMot.trim()} onClick={() => direMot(texteMot)}>Envoyer le mot</button>}
            <Erreur>{messages('mot')}</Erreur>
            {dit('mot')}
            <MotsLaisses mots={fiche.mots} disabled={envoi} retirer={fiche.peut_ecrire ? () => direMot('') : undefined} />
          </section>
        )}

        {fiche.accorde && (
          <section className={`${CARTE} mt-auto flex flex-col gap-2 p-5`}>
            {fiche.pret ? (
              <>
                <h2 className={`${TITRE} text-base`}>La prise en main {de(nom)} est terminée</h2>
                <p className="m-0 text-[13px]">{fiche.pret.valide_soi_meme ? 'Validée directement' : 'Vu faire'} par {fiche.pret.par}{fiche.pret.le && `, ${jour(fiche.pret.le)}`}</p>
              </>
            ) : (
              <>
                <h2 className={`${TITRE} text-base`}>{referent ? `${referent.id === moi ? 'Vous direz' : `${prenom(referent.nom)} dira`} quand la prise en main ${de(nom)} est terminée` : 'Aucun référent nommé'}</h2>
                {condition && <p className="m-0 text-[13px] text-[color:var(--d)]">{condition}</p>}
                {fiche.reponse_referent?.reponse === 'pas_encore' && <p className="m-0 text-[13px] font-semibold">Réponse : pas encore, {jour(fiche.reponse_referent.le)}</p>}
                {referent && referent.id === moi && confirme !== 'vu_faire' && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={`${OR} disabled:cursor-default disabled:opacity-50 disabled:shadow-none`} disabled={envoi || !fiche.validation_possible || Boolean(fiche.attente)} onClick={() => setConfirme('vu_faire')}>Je l’ai vu faire</button>
                    <button type="button" className={BOUTON} disabled={envoi} onClick={() => valider('pas_encore')}>Pas encore</button>
                  </div>
                )}
                {confirme === 'vu_faire' && <ConfirmerVuFaire nom={nom} disabled={envoi} classe={BOUTON} oui={() => valider('vu_faire')} annuler={() => setConfirme('')} />}
                {confirme === 'moi_meme' ? (
                  <div role="group" aria-label="Confirmer la validation" className="flex flex-wrap items-center gap-2">
                    <p className="m-0 w-full text-[13px]">{questionMoiMeme} Ce geste est définitif et sera tracé à votre nom.</p>
                    <button type="button" className={BOUTON} disabled={envoi} onClick={() => valider('moi_meme')}>Oui, valider</button>
                    <button type="button" className={LIEN} onClick={() => setConfirme('')}>Annuler</button>
                  </div>
                ) : <button type="button" className={`${LIEN} self-start`} onClick={() => setConfirme('moi_meme')}>Valider moi-même</button>}
              </>
            )}
            <Erreur>{messages('pret')}</Erreur>
          </section>
        )}
      </div>
    </div>
    </Cadre>
  )
}
