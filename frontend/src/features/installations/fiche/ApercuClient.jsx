import { useEffect, useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../../../ui/Dialog'
import { dateLongue, heureParlee } from './dates'

/* « Ce que voit le client » — aperçu EN LECTURE SEULE de la page de suivi du
   client, lu sur GET chantiers/{id}/suivi-client/ (contrat
   chantier_suivi_client : liste blanche, jamais un prix). Les mots sont ceux
   servis (étapes dans les mots du client) ; rien n'est inventé : une donnée
   absente est dite absente. Aucun geste d'écriture. */

const ETATS = { fait: 'fait', en_cours: 'en cours', a_venir: 'à venir' }

function phrasePose(pose, equipe) {
  const debut = dateLongue(pose?.date_debut)
  if (!debut) return ["La date de votre pose n'est pas encore fixée."]
  const lignes = [`Votre pose est prévue ${debut}.`]
  const de = heureParlee(pose.fenetre_debut)
  const a = heureParlee(pose.fenetre_fin)
  const chef = equipe?.chef_prenom
  if (de && a) lignes.push(`${chef ? `L'équipe de ${chef}` : "L'équipe"} arrive entre ${de} et ${a}.`)
  const effectif = Number.isInteger(equipe?.effectif) && equipe.effectif > 0 ? equipe.effectif : null
  const jours = Number.isInteger(pose.duree_jours) && pose.duree_jours > 0 ? pose.duree_jours : null
  if (effectif && jours) {
    lignes.push(`${effectif} personne${effectif > 1 ? 's' : ''}, pendant ${jours} jour${jours > 1 ? 's' : ''}.`)
  }
  return lignes
}

function Contenu({ suivi }) {
  const etapes = Array.isArray(suivi.etapes) ? suivi.etapes : []
  const documents = Array.isArray(suivi.documents) ? suivi.documents : []
  const nouvelles = Array.isArray(suivi.nouvelles) ? suivi.nouvelles : []
  return (
    <div className="ch-apercu__corps">
      <p className="ch-apercu__bonjour">{/* C12 — même salutation que la page publique : aucune civilité inventée. */}
      {String(suivi.client_nom ?? '').trim() ? `Bonjour, ${String(suivi.client_nom).trim()}` : 'Bonjour'}</p>
      {phrasePose(suivi.pose, suivi.equipe).map((l) => <p key={l} className="ch-apercu__texte">{l}</p>)}

      <section aria-labelledby="ch-apercu-etapes">
        <h3 id="ch-apercu-etapes" className="ch-apercu__titre">
          Les étapes{Number.isInteger(suivi.etape_courante) && etapes.length > 0
            ? ` · étape ${suivi.etape_courante} sur ${etapes.length}` : ''}
        </h3>
        <ol className="ch-apercu__etapes">
          {etapes.map((e) => (
            <li key={e.cle} data-etat={e.etat}>
              <span>{e.libelle}</span>
              <span className="ch-apercu__etat">
                {ETATS[e.etat] ?? ''}{e.etat === 'fait' && dateLongue(e.date) ? ` le ${dateLongue(e.date)}` : ''}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="ch-apercu-nouvelles">
        <h3 id="ch-apercu-nouvelles" className="ch-apercu__titre">Dernières nouvelles</h3>
        {nouvelles.length === 0
          ? <p className="ch-apercu__texte">Aucune nouvelle pour l&apos;instant.</p>
          : <ul>{nouvelles.map((n, i) => <li key={n.id ?? i}>{n.texte ?? n.libelle ?? ''}</li>)}</ul>}
      </section>

      <section aria-labelledby="ch-apercu-documents">
        <h3 id="ch-apercu-documents" className="ch-apercu__titre">Vos documents</h3>
        {documents.length === 0
          ? <p className="ch-apercu__texte">Aucun document pour l&apos;instant.</p>
          : (
            <ul className="ch-apercu__documents">
              {documents.map((d) => (
                <li key={d.url}>
                  <a href={d.url} target="_blank" rel="noopener noreferrer">{d.libelle}</a>
                  {dateLongue(d.date) ? ` · ${dateLongue(d.date)}` : ''}
                </li>
              ))}
            </ul>
          )}
      </section>

      {(suivi.conseiller?.prenom || suivi.societe?.nom) && (
        <p className="ch-apercu__texte">
          {suivi.conseiller?.prenom ? `Votre contact : ${suivi.conseiller.prenom}` : ''}
          {suivi.conseiller?.prenom && suivi.societe?.nom ? ' · ' : ''}
          {[suivi.societe?.nom, suivi.societe?.telephone].filter(Boolean).join(', ')}
        </p>
      )}
    </div>
  )
}

// Monté à l'ouverture (la fiche le rend quand on le demande) : chaque ouverture relit.
export default function ApercuClient({ id, ouvert = true, onFermer }) {
  const [etat, setEtat] = useState({ statut: 'chargement', suivi: null })

  useEffect(() => {
    if (!ouvert) return undefined
    let vivant = true
    Promise.resolve().then(() => installationsApi.getSuiviClient(id))
      .then((r) => { if (vivant) setEtat({ statut: r?.data ? 'pret' : 'vide', suivi: r?.data ?? null }) })
      .catch((e) => { if (vivant) setEtat({ statut: e?.response?.status === 403 ? 'refus' : 'erreur', suivi: null }) })
    return () => { vivant = false }
  }, [id, ouvert])

  return (
    <Dialog open={ouvert} onOpenChange={(o) => { if (!o) onFermer?.() }}>
      <DialogContent showClose={false} className="chantiers-v2 ch-apercu">
        <DialogTitle className="ch-apercu__entete">Ce que voit le client</DialogTitle>
        <DialogDescription className="ch-apercu__aide">
          Lecture seule : la page de suivi telle que le client la lit. Aucun prix n&apos;y figure.
        </DialogDescription>
        {etat.statut === 'chargement' && <p className="ch-apercu__texte" role="status">Chargement de la page du client…</p>}
        {etat.statut === 'refus' && <p className="ch-apercu__texte" role="alert">Vous n&apos;avez pas accès à la page de suivi de ce chantier.</p>}
        {etat.statut === 'erreur' && <p className="ch-apercu__texte" role="alert">La page du client n&apos;a pas pu être chargée. Réessayez dans un instant.</p>}
        {etat.statut === 'vide' && <p className="ch-apercu__texte">Rien n&apos;est encore montré au client pour ce chantier.</p>}
        {etat.statut === 'pret' && <Contenu suivi={etat.suivi} />}
        <div className="ch-apercu__pied">
          <button type="button" className="ch-apercu__fermer" onClick={() => onFermer?.()}>Fermer l&apos;aperçu</button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
