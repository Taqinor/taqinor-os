import { formatNumber, normalizePhoneE164 } from '../../../lib/format'
import useDocumentTitle from '../../../hooks/useDocumentTitle'

/* ACHT1371 — « Suivi du client » (maquette TelClient.dc.html, 390 × 844).
   Composant de PRÉSENTATION pur : `suivi` = réponse du contrat
   chantier_suivi_client.json (clé `suivi_client` de la page publique à jeton,
   ou GET chantiers/<id>/suivi-client/ pour l'aperçu interne). Aucun appel
   réseau. Rien que la liste blanche du contrat : les étapes avec les mots du
   client tels que servis, aucun prix, aucun identifiant. Décisions attendues :
   confirmation de la date (ACHT1902) → aucun bouton « Je confirme » ; nouvelles
   et photos (ACHT1903) → zone omise. `children` : bloc libre de la page hôte
   (ex. l'intervention du jour sur la page publique), rendu sous les étapes. */

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre',
  'novembre', 'décembre']
const MOIS_COURT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const NOMBRES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix']
const NB = '\u00a0'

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
// fid-tel-2 — un « prénom » qui est un rôle (« Responsable », « Admin »…) n'est
// pas une personne : le pied retombe sur le nom de l'installateur.
const ROLES = new Set(['responsable', 'admin', 'administrateur', 'administratrice', 'commercial', 'commerciale',
  'technicien', 'technicienne', 'directeur', 'directrice', 'gerant', 'gérant', 'gérante', 'manager',
  'conseiller', 'conseillère', 'utilisateur', 'utilisatrice', 'support', 'equipe', 'équipe'])
const estPrenom = (p) => typeof p === 'string' && p.trim() !== '' && !ROLES.has(p.trim().toLowerCase())

// fid-tel-2 — l'intervention du lien (racine de la page publique) porte sa
// fenêtre d'arrivée : dite quand la pose ne la sert pas déjà. Rien sans heure.
// ACHT1406 écart 5 — une arrivée « prévue » un jour déjà passé n'est jamais dite
// (le lien vit jusqu'au lendemain de la date prévue) : la ligne est omise.
function aujourdhuiIso() {
  const n = new Date()
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
}
function ligneFenetre(intervention) {
  const debut = heure(intervention?.fenetre_debut)
  if (!debut) return null
  const prevue = /^\d{4}-\d{2}-\d{2}/.exec(intervention?.date_prevue || '')
  if (prevue && prevue[0] < aujourdhuiIso()) return null
  const fin = heure(intervention?.fenetre_fin)
  const jour = dateLongue(intervention?.date_prevue)
  const quand = jour ? ` ${jour},` : ''
  return fin ? `Arrivée prévue${quand} entre ${debut} et ${fin}.` : `Arrivée prévue${quand} à partir de ${debut}.`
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

function lignesEquipe(pose, equipe) {
  const chef = equipe?.chef_prenom
  const debut = heure(pose?.fenetre_debut)
  const fin = heure(pose?.fenetre_fin)
  const qui = chef ? `L'équipe de ${chef}` : "L'équipe"
  let arrivee = null
  if (debut && fin) arrivee = `${qui} arrive entre ${debut} et ${fin}.`
  else if (debut) arrivee = `${qui} arrive à partir de ${debut}.`
  else if (chef) arrivee = `${qui} s'occupe de votre pose.`
  const n = equipe?.effectif
  const personnes = entierPositif(n) ? (n === 1 ? 'Une personne' : `${majuscule(enLettres(n))} personnes`) : null
  const d = pose?.duree_jours
  const duree = entierPositif(d) ? (d === 1 ? 'une journée' : `${enLettres(d)} jours`) : null
  let combien = null
  if (personnes && duree) combien = `${personnes}, pendant ${duree}.`
  else if (personnes) combien = `${personnes}.`
  else if (duree) combien = `Pendant ${duree}.`
  return [arrivee, combien].filter(Boolean)
}

function Puce({ etat }) {
  if (etat === 'fait') {
    return (
      <span className="ch-suivi__puce" data-etat="fait" role="img" aria-label="fait">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M20 6L9 17l-5-5" /></svg>
      </span>
    )
  }
  if (etat === 'en_cours') {
    return <span className="ch-suivi__puce" data-etat="en_cours" role="img" aria-label="en cours"><span /></span>
  }
  return <span className="ch-suivi__puce" data-etat="a_venir" role="img" aria-label="à venir"><span /></span>
}

const Icone = ({ d, taille = 18, trait = 2 }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={trait}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={d} /></svg>
)

/* fin-ecrans T2-5 — `arrivee` (facultatif) : { en_route, eta_minutes, distance_km }
   de l'intervention du jour. En route (défaut quand `en_route` n'est pas dit), la
   carte du haut le dit d'abord ; minutes et distance ne viennent que du serveur,
   jamais d'une estimation de la page. ACHT1406 écart 2 : ces lignes vivaient dans
   un bloc « Votre intervention » ajouté, avec le nom d'un compte : bloc retiré. */
/* fid-tel-2 — `intervention` (facultatif) : { date_prevue, fenetre_debut,
   fenetre_fin } de l'intervention du lien, servis à la racine de la page publique. */
export default function SuiviClient({ suivi, niveauTitre = 1, children = null, arrivee = null, intervention = null }) {
  const s = suivi || {}
  const etapes = Array.isArray(s.etapes) ? s.etapes : []
  const documents = Array.isArray(s.documents) ? s.documents : []
  const idx = etapes.findIndex((e) => e.etat === 'en_cours')
  const rang = Number.isInteger(s.etape_courante) ? s.etape_courante : idx >= 0 ? idx + 1 : null
  const courante = idx >= 0 ? etapes[idx] : rang ? etapes[rang - 1] : null
  const datePose = dateLongue(s.pose?.date_debut)
  const avantPose = rang != null && rang <= 4
  const Titre = `h${niveauTitre}`
  const Sous = `h${Math.min(niveauTitre + 1, 6)}`
  // ACHT1406 — onglet nommé sur la page publique seulement (niveau 1) ; l'aperçu
  // interne (niveau 3, fiche) laisse l'onglet de l'ERP tel quel. Marque = nom servi.
  // Phrase « Nous vous écrivons à chaque étape… » et ligne des garanties de la
  // maquette OMISES : aucun envoi WhatsApp automatique ni avis de date changée
  // n'existe (services.py::_notifier_client_jalon_atteint), aucune garantie servie.
  useDocumentTitle(niveauTitre === 1
    ? `Suivi de votre installation${s.societe?.nom ? ` · ${s.societe.nom}` : ''}` : null)

  const enRoute = !!arrivee && arrivee.en_route !== false
  let titre
  if (enRoute) {
    titre = arrivee.eta_minutes != null
      ? `Votre équipe arrive, dans environ ${arrivee.eta_minutes} minutes`
      : 'Votre équipe est en route'
  } else if (rang === 4) titre = 'Votre pose est en cours'
  else if (avantPose && datePose) titre = <>Votre pose est prévue <span className="ch-suivi__date">{datePose}</span></>
  else if (avantPose) titre = <>Date de votre pose : <span className="ch-suivi__date">à fixer</span></>
  else if (courante?.libelle) titre = <>Votre installation : <span className="ch-suivi__date">{courante.libelle}</span></>
  else titre = 'Votre installation solaire'
  // Rejeu N3 — l'étape est celle du statut ; une arrivée du jour ajoute seulement
  // cette ligne, et la date de pose reste dite jusqu'à la fin de la pose.
  const surPlace = !enRoute && s.pose?.equipe_sur_place === true
  const lignes = [
    ...lignesArrivee(arrivee, enRoute),
    surPlace ? "Votre équipe est sur place aujourd'hui." : null,
    rang === 4 && datePose ? `Date de votre pose : ${datePose}.` : null,
    ...(avantPose ? lignesEquipe(s.pose, s.equipe) : []),
    !surPlace && !(avantPose && heure(s.pose?.fenetre_debut)) ? ligneFenetre(intervention) : null,
  ].filter(Boolean)

  const e164 = normalizePhoneE164(s.societe?.telephone)
  const prenom = estPrenom(s.conseiller?.prenom) ? s.conseiller.prenom.trim() : null
  const nomContact = prenom ? `${prenom},` : s.societe?.nom || null
  const roleContact = prenom ? 'suit votre dossier' : 'votre installateur'

  return (
    <div className="chantiers-v2 ch-suivi">
      <header className="ch-suivi__entete">
        {s.societe?.nom ? <span className="ch-suivi__marque">{s.societe.nom}</span> : <span />}
        <span className="ch-suivi__lead">Votre installation solaire</span>
      </header>

      <section className="ch-suivi__une" aria-label="Votre prochaine étape">
        <svg className="ch-suivi__lueur" width="200" height="140" viewBox="0 0 200 140" aria-hidden="true" focusable="false">
          <circle cx="172" cy="24" r="54" fill="none" stroke="currentColor" strokeOpacity="0.16" />
          <circle cx="172" cy="24" r="86" fill="none" stroke="currentColor" strokeOpacity="0.08" />
        </svg>
        <div className="ch-suivi__une-corps">
          {/* Rejeu C12 — `client_nom` est un nom de famille et aucune civilité n'est
              servie : « Bonjour, Tazi » sonnait faux, M./Mme serait inventé → « Bonjour ». */}
          <span className="ch-suivi__bonjour">Bonjour</span>
          <Titre className="ch-suivi__titre">{titre}</Titre>
          {lignes.length > 0 && (
            <p className="ch-suivi__detail">{lignes.map((l) => <span key={l}>{l}</span>)}</p>
          )}
        </div>
      </section>

      <section className="ch-suivi__carte" aria-label="Les étapes de votre installation">
        <div className="ch-suivi__tete">
          <Sous className="ch-suivi__h2">Les étapes</Sous>
          {rang != null && etapes.length > 0 && (
            <span className="ch-suivi__compteur">étape {rang} sur {etapes.length}</span>
          )}
        </div>
        <ol className="ch-suivi__etapes">
          {etapes.map((e) => {
            const date = e.etat === 'fait' ? dateCourte(e.date) : null
            return (
              <li key={e.cle} className="ch-suivi__etape" data-etat={e.etat}
                aria-current={e.etat === 'en_cours' ? 'step' : undefined}>
                <Puce etat={e.etat} />
                <span className="ch-suivi__libelle">
                  {e.libelle}
                  {date && <span className="ch-suivi__quand"> · {date}</span>}
                </span>
                {e.etat === 'en_cours' && <span className="ch-suivi__ici">Vous êtes ici</span>}
              </li>
            )
          })}
        </ol>
      </section>

      {children}

      <section className="ch-suivi__carte" aria-label="Vos documents">
        <Sous className="ch-suivi__h2">Vos documents</Sous>
        {documents.length > 0 ? (
          <ul className="ch-suivi__documents">
            {documents.map((doc) => (
              <li key={doc.url}>
                <a className="ch-suivi__document" href={doc.url} target="_blank" rel="noopener noreferrer">
                  <span className="ch-suivi__doc-picto">
                    <Icone taille={16} trait={1.9} d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8zM14 3v5h5M9 13h6M9 17h4" />
                  </span>
                  <span className="ch-suivi__doc-nom">
                    {doc.libelle}
                    {dateCourte(doc.date) && <span className="ch-suivi__quand"> · {dateCourte(doc.date)}</span>}
                  </span>
                  <span className="ch-suivi__ouvrir">Ouvrir</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ch-suivi__vide">Aucun document à consulter pour le moment.</p>
        )}
      </section>

      {(nomContact || e164) && (
        <footer className="ch-suivi__contact">
          <span className="ch-suivi__qui">
            {nomContact && <span className="ch-suivi__qui-nom">{nomContact}</span>}
            {nomContact && <span className="ch-suivi__qui-role">{roleContact}</span>}
          </span>
          {e164 && (
            <>
              <a className="ch-suivi__appel" href={`https://wa.me/${e164}`} target="_blank" rel="noopener noreferrer">
                <Icone d="M4 20l1.4-4.2A8 8 0 1112 20a8 8 0 01-3.6-.9z" />
                WhatsApp
              </a>
              <a className="ch-suivi__appel" href={`tel:+${e164}`}>
                <Icone d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" />
                Appeler
              </a>
            </>
          )}
        </footer>
      )}
    </div>
  )
}
