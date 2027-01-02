import { useEffect, useState } from 'react'

import { chercherFiches } from '../../../api/tachesApi'
import { useEnLigne } from '../lib/enLigne'
import FeuilleACrans from '../ui/FeuilleACrans'

/* ============================================================================
   TT-76 C4 — « Plus » : lier une tâche existante à une fiche de l'ERP, la changer ou retirer le lien. La recherche est
   la recherche globale (société, droits et rôle appliqués par le serveur) ; seuls les quatre types liables sont
   gardés. Le PATCH revérifie la portée : son refus se dit sous le bloc.
   ========================================================================== */

const TYPES = [
  ['lead', 'crm.lead', 'Leads'],
  ['client', 'crm.client', 'Clients'],
  ['devis', 'ventes.devis', 'Devis'],
  ['chantier', 'installations.installation', 'Chantiers'],
]
const DELAI_MS = 300

function Recherche({ onChoisir }) {
  const [q, setQ] = useState('')
  const [essai, setEssai] = useState(0)
  const [reponse, setReponse] = useState(null) // { q, essai, groupes | panne }
  const cherche = q.trim()
  const assez = cherche.length >= 2

  useEffect(() => {
    if (!assez) return undefined
    let vivant = true // une frappe plus récente rend cette réponse périmée
    const minuteur = setTimeout(() => {
      chercherFiches(cherche).then(
        ({ data }) => { if (vivant) setReponse({ q: cherche, essai, groupes: data?.groups ?? [] }) },
        () => { if (vivant) setReponse({ q: cherche, essai, panne: true }) },
      )
    }, DELAI_MS)
    return () => { vivant = false; clearTimeout(minuteur) }
  }, [cherche, assez, essai])

  const lue = assez && reponse?.q === cherche && reponse.essai === essai ? reponse : null
  const groupes = TYPES.map(([type, cible, titre]) => (
    { cible, titre, lignes: lue?.groupes?.find((g) => g.type === type)?.results ?? [] }
  )).filter((g) => g.lignes.length > 0)

  return (
    <div className="lier-fiche">
      <input type="search" className="champ" aria-label="Chercher une fiche" placeholder="Nom, numéro, ville…"
        autoComplete="off" data-focus-initial value={q} onChange={(e) => setQ(e.target.value)} />
      {!assez ? <p className="aide-champ">Tape au moins 2 caractères.</p> : null}
      {assez && !lue ? <p className="aide-champ" role="status">Recherche…</p> : null}
      {lue?.panne ? (
        <div className="carte-actions">
          <p className="erreur-champ" role="alert">La recherche n&apos;a pas abouti.</p>
          <button type="button" className="bouton second" onClick={() => setEssai((n) => n + 1)}>Réessayer</button>
        </div>
      ) : null}
      {lue && !lue.panne && groupes.length === 0 ? <p className="aide-champ" role="status">{`Rien pour « ${cherche} »`}</p> : null}
      {groupes.map((g) => (
        <section key={g.cible} aria-label={g.titre}>
          <h3 className="fiche-bloc-titre">{g.titre}</h3>
          <ul className="lier-fiche-liste">
            {g.lignes.map((r) => (
              <li key={r.id}>
                <button type="button" className="lier-fiche-item" onClick={() => onChoisir({ cible: g.cible, id: r.id })}>
                  <span>{r.label}</span>
                  {r.sublabel ? <span className="aide-champ">{r.sublabel}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

export default function LierFiche({ tache, patcher, erreur, refus, annulable }) {
  const [ouvert, setOuvert] = useState(false)
  const enLigne = useEnLigne()
  const ecrire = async (lien, message) => {
    const r = await patcher({ lien }, 'lien')
    if (r) annulable(message, r.geste)
  }

  return (
    <section className="fiche-bloc" aria-label="Fiche liée">
      <div className="carte-actions">
        <button type="button" className="bouton second" disabled={!enLigne}
          onClick={() => { erreur('lien', ''); setOuvert(true) }}>
          {tache.lien ? 'Changer la fiche liée' : 'Lier à une fiche'}
        </button>
        {tache.lien ? (
          <button type="button" className="bouton discret" disabled={!enLigne} onClick={() => ecrire(null, 'Lien retiré')}>
            Retirer le lien
          </button>
        ) : null}
      </div>
      {!enLigne ? <p className="aide-champ">Possible une fois connecté</p> : null}
      {refus ? <p className="erreur-champ" role="alert">{refus}</p> : null}
      <FeuilleACrans ouverte={ouvert} onFermer={() => setOuvert(false)} titre="Lier à une fiche" cranInitial="90">
        <Recherche onChoisir={(lien) => {
          setOuvert(false)
          ecrire(lien, tache.lien ? 'Fiche liée changée' : 'Fiche liée')
        }} />
      </FeuilleACrans>
    </section>
  )
}
