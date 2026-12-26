import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { adresses } from '../../commun/api'
import { compte, jour } from '../../commun/mots'
import { CANAL, jourEntier, nomDe, quantiteNommee, raison, resteDe } from './donnees'

/* Stock L5 — Achats : une commande envoyée. « Relancer » ouvre WhatsApp sans rien changer à la commande. */
export default function EnRoute({ bon, retard, commencee, choisie, droits, envoyer, cleDe, cleFinie, onChange, auj, contact }) {
  const naviguer = useNavigate()
  const boite = useRef(null)
  const [date, setDate] = useState(null)
  const [avis, setAvis] = useState(null)
  const [encours, setEncours] = useState(false)
  /* Le lien WhatsApp ouvert, tant que la personne n'a pas dit si elle a envoyé. */
  const [demande, setDemande] = useState(null)
  /* « Relancer » quand le fournisseur a les deux : par où ; et le courriel au sort inconnu, à renvoyer sur accord. */
  const [choix, setChoix] = useState(false)
  const [doute, setDoute] = useState(null)
  const verrou = useRef(false)
  useEffect(() => { if (choisie) boite.current?.scrollIntoView?.({ block: 'nearest' }) }, [choisie])

  const restantes = bon.lignes.filter((l) => resteDe(l) > 0)
  const attendue = bon.date_confirmee_fournisseur || bon.date_livraison_prevue
  const confirmee = Boolean(bon.date_confirmee_fournisseur) || bon.etat_affiche === 'confirmee'
  const partie = bon.etat_affiche === 'recue_en_partie' || bon.lignes.some((l) => Number(l.quantite_recue) > 0)
  const etat = retard
    ? { ton: 'manque', icone: 'alerte', mot: `En retard de ${compte(retard.jours_de_retard, 'jour')}` }
    : attendue === auj ? { ton: 'ok', icone: 'boite', mot: "Attendue aujourd'hui" }
      : bon.etat_affiche === 'en_retard' ? { ton: 'manque', icone: 'alerte', mot: 'En retard' }
        : { ton: 'neutre', icone: 'horloge', mot: partie ? 'Reçue en partie' : 'Envoyée' }
  const noms = restantes.map((l) => quantiteNommee(resteDe(l), { nom: nomDe(l) }))
  const attendus = restantes.length > 1 || resteDe(restantes[0] ?? {}) > 1 ? 'attendus' : 'attendu'
  const contenu = !partie || noms.length === 0 ? noms.join(', ')
    : `${[noms.slice(0, -1).join(', '), noms.at(-1)].filter(Boolean).join(' et ')} encore ${attendus}`
  const echeance = attendue && attendue !== auj ? `prévue ${retard ? jourEntier(attendue) : jour(attendue, { auj })}` : null
  const leJour = (iso) => jour(iso.slice(0, 10), { relatif: false, auj })
  const { envoi, derniere_relance: relance } = bon
  const depart = envoi?.le
    ? [[`Envoyée ${leJour(envoi.le)}`, CANAL[envoi.canal]].filter(Boolean).join(' '), envoi.par && `par ${envoi.par}`]
    : [bon.date_commande && `Commande du ${jour(bon.date_commande, { relatif: false, auj })}`, bon.created_by_username && `par ${bon.created_by_username}`]
  const histoire = [
    depart.filter(Boolean).join(', '),
    confirmee ? 'confirmée' : "le fournisseur n'a pas encore confirmé",
    bon.nb_relances ? `relancée ${bon.nb_relances} fois` : retard && !relance && 'pas encore relancée',
    relance?.le && ['dernière relance', leJour(relance.le), CANAL[relance.canal]].filter(Boolean).join(' '),
  ].filter(Boolean).join(' · ')

  const essayer = async (geste, rate) => {
    if (verrou.current) return
    verrou.current = true
    setEncours(true)
    setAvis(null)
    try { await geste() } catch (e) { setAvis({ texte: `${rate} : ${raison(e)}` }) }
    verrou.current = false
    setEncours(false)
  }
  const parWhatsApp = () => essayer(async () => {
    setChoix(false)
    const nom = `relance:${bon.id}`
    const { donnees } = await envoyer({ titre: 'Relance', url: adresses.whatsapp(bon.id), corps: { relance: true, marquer: false }, cle: cleDe(nom), gardable: false })
    cleFinie(nom)
    const lien = donnees.wa_link ?? donnees.wa_url
    window.open(lien, '_blank', 'noopener')
    setDemande(lien)
  }, "La relance n'a pas été préparée")
  /* Le courriel part vraiment : le serveur compte la relance à l'envoi, il n'y a rien à confirmer ensuite. */
  const parCourriel = (renvoyer = false) => essayer(async () => {
    setChoix(false)
    setDoute(null)
    const nom = `relance-courriel:${bon.id}`
    if (renvoyer) cleFinie(nom)
    try {
      await envoyer({ titre: 'Relance', url: adresses.courriel(bon.id), corps: { relance: true, ...(renvoyer ? { renvoyer: true } : {}) }, cle: cleDe(nom), gardable: false })
    } catch (e) {
      if (e.response?.data?.code === 'envoi_inconnu') setDoute(e.response.data.detail)
      else if (typeof e.response?.data?.detail === 'string') cleFinie(nom)
      throw e
    }
    cleFinie(nom)
    setAvis({ bon: true, texte: 'Relance envoyée par courriel.' })
    onChange()
  }, "La relance n'est pas partie")
  const relancer = () => {
    if (contact?.email && contact?.telephone) setChoix(true)
    else if (contact?.email) parCourriel()
    else parWhatsApp()
  }
  const confirmer = () => essayer(async () => {
    const nom = `confirmer:${bon.id}`
    await envoyer({ titre: 'Commande envoyée', url: adresses.confirmerEnvoi(bon.id), corps: { canal: 'whatsapp' }, cle: cleDe(nom), gardable: false })
    cleFinie(nom)
    setDemande(null)
    onChange()
  }, "La relance n'est pas notée")
  const noter = () => essayer(async () => {
    const nom = `date:${bon.id}:${date}`
    const { etat: sort } = await envoyer({ titre: 'Date confirmée', url: `/stock/bons-commande-fournisseur/${bon.id}/confirmer/`, corps: { date_confirmee_fournisseur: date }, cle: cleDe(nom) })
    setDate(null)
    if (sort === 'garde') { setAvis({ texte: "Date gardée sur ce téléphone : elle n'est pas encore notée sur le serveur." }); return }
    cleFinie(nom)
    onChange()
  }, "La date n'a pas été notée")

  return (
    <article ref={boite} className="st-carte st-achats__bon" data-choisie={choisie ? 'oui' : undefined}>
      <header>
        <Link to={`/stock/bons-commande-fournisseur?ref=${bon.reference}`}><h3>{bon.fournisseur_nom}</h3> <span>{bon.reference}</span></Link>
        <strong data-ton={etat.ton}><Icone nom={etat.icone} taille={14} trait={2} />{etat.mot}</strong>
      </header>
      <p className="st-achats__contenu">{[contenu, echeance].filter(Boolean).join(' · ')}</p>
      {commencee && <p className="st-achats__contenu">Réception commencée</p>}
      <p className="st-achats__histoire" role={avis ? (avis.bon ? 'status' : 'alert') : undefined} data-ton={avis && !avis.bon ? 'manque' : undefined}>{avis?.texte ?? histoire}</p>
      {choix && (
        <div className="st-achats__demande">
          <p>Relancer par où ?</p>
          <button type="button" className="st-bouton st-bouton--nuit" disabled={encours} onClick={parWhatsApp}>Par WhatsApp</button>
          <button type="button" className="st-bouton st-bouton--nuit" disabled={encours} onClick={() => parCourriel()}>Par courriel</button>
          <button type="button" className="st-bouton st-bouton--contour" onClick={() => setChoix(false)}>Annuler</button>
        </div>
      )}
      {doute && (
        <div className="st-achats__demande">
          <p>Le fournisseur pourrait recevoir la relance deux fois.</p>
          <button type="button" className="st-bouton st-bouton--nuit" disabled={encours} onClick={() => parCourriel(true)}>Renvoyer quand même</button>
          <button type="button" className="st-bouton st-bouton--contour" onClick={() => { setDoute(null); setAvis(null) }}>Ne pas renvoyer</button>
        </div>
      )}
      {demande && (
        <div className="st-achats__demande">
          <p>WhatsApp est ouvert avec le message prêt. L&apos;avez-vous envoyé ?</p>
          <a className="st-bouton st-bouton--lien" href={demande} target="_blank" rel="noreferrer">Rouvrir WhatsApp</a>
          <button type="button" className="st-bouton st-bouton--nuit" disabled={encours} onClick={confirmer}>Oui, envoyée</button>
          <button type="button" className="st-bouton st-bouton--contour" disabled={encours} onClick={() => { setDemande(null); setAvis(null) }}>Pas partie</button>
        </div>
      )}
      <footer>
        <span className="st-achats__images">
          {restantes.slice(0, 3).map((l) => <Vignette key={l.id} produit={{ nom: nomDe(l) }} />)}
        </span>
        <span className="st-achats__ressort" />
        {date !== null && (
          <>
            <input type="date" aria-label="Date confirmée par le fournisseur" value={date} onChange={(e) => setDate(e.target.value)} />
            <button type="button" className="st-bouton st-bouton--nuit" disabled={!date || encours} onClick={noter}>Noter</button>
          </>
        )}
        {droits.commander && retard && !demande && !choix && <button type="button" className="st-bouton st-bouton--nuit" disabled={encours} onClick={relancer}>Relancer</button>}
        {droits.commander && !confirmee && !retard && date === null && (
          <button type="button" className="st-bouton st-achats__confirme" onClick={() => setDate('')}>Il a confirmé, pour le… <Icone nom="bas" taille={14} trait={2} /></button>
        )}
        {droits.recevoir && (
          <button type="button" className={`st-bouton ${etat.ton === 'ok' ? 'st-bouton--nuit' : 'st-bouton--discret'}`}
            onClick={() => naviguer(`/stock/recevoir?commande=${bon.id}`)}>{commencee ? 'Reprendre' : 'Recevoir'}</button>
        )}
      </footer>
    </article>
  )
}
