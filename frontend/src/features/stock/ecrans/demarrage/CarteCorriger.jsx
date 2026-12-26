import { useState } from 'react'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { CHAMPS, proposition } from './fichier'

/* Les lignes qui bloquent : on corrige ici (Entrée ou sortie du champ), ou on les laisse pour plus tard. */
function Saisie({ libelle, onValider, className = '', ...reste }) {
  const [texte, setTexte] = useState('')
  const valider = () => { if (texte.trim()) onValider(texte.trim()) }
  return (
    <input className={className} aria-label={libelle} placeholder={libelle} value={texte} {...reste}
      onChange={(e) => setTexte(e.target.value)} onBlur={valider} onKeyDown={(e) => { if (e.key === 'Enter') valider() }} />
  )
}

function Quantite({ ligne, corriger }) {
  const { valeur, unite } = proposition(ligne.quantite_stock)
  const [texte, setTexte] = useState(valeur)
  return (
    <>
      <input className="dm-court" type="text" inputMode="numeric" aria-label={`Quantité de la ligne ${ligne.n}`}
        value={texte} onChange={(e) => setTexte(e.target.value)} />
      <span className="dm-unite">{unite}</span>
      <button type="button" className="st-bouton dm-nuit" disabled={!texte.trim()}
        onClick={() => corriger(ligne.n, 'quantite_stock', texte.trim())}>Accepter</button>
    </>
  )
}

function Blocage({ ligne, incertain }) {
  const { sorte, autre, champ, par, raison } = ligne.blocage
  if (sorte === 'nom') return <span>Le nom manque.{ligne.sku && ` Référence : ${ligne.sku}.`}</span>
  if (sorte === 'quantite') return <span>Quantité écrite « {ligne.quantite_stock} » : il faut un nombre seul.</span>
  if (sorte === 'prix') return <span>Le {CHAMPS[champ]} n&apos;est pas un nombre.</span>
  if (sorte === 'refus') return <span>Refusée à l&apos;écriture : {raison}.</span>
  return (
    <span className="dm-doublon">
      <Icone nom="alerte" taille={14} />
      <span>{sorte === 'catalogue' ? `Déjà au catalogue (même ${par}). ${incertain ? "Un envoi resté sans réponse a pu l'écrire, avec sa quantité." : 'La quantité du tableur ne sera pas ajoutée.'}`
        : `Doublon : même ${par} que la ligne ${autre}${ligne.sku ? `, ${ligne.sku}` : ''}.`}</span>
    </span>
  )
}

function Correction({ ligne, corriger, ecarter }) {
  const { sorte, champ } = ligne.blocage
  if (sorte === 'quantite') return <Quantite ligne={ligne} corriger={corriger} />
  if (sorte === 'nom') return <Saisie className="dm-long" libelle="Écrire le nom" onValider={(v) => corriger(ligne.n, 'nom', v)} />
  if (sorte === 'refus') return <button type="button" className="st-bouton dm-contour" onClick={() => ecarter(ligne.n)}>Écarter</button>
  if (sorte === 'prix') return <Saisie libelle={`Récrire le ${CHAMPS[champ]}`} inputMode="decimal" onValider={(v) => corriger(ligne.n, champ, v)} />
  return (
    <>
      <Saisie libelle="Nouvelle référence" onValider={(v) => corriger(ligne.n, 'sku', v)} />
      <button type="button" className="st-bouton dm-contour" onClick={() => ecarter(ligne.n)}>Même article</button>
    </>
  )
}

export default function CarteCorriger({ lignes, corriger, ecarter, incertain }) {
  return (
    <section className="st-carte dm-corriger" aria-label="Lignes à corriger">
      <header>
        <h2>{lignes.length > 0 && <Icone nom="alerte" taille={20} />}{lignes.length ? `${lignes.length} à corriger` : 'Rien à corriger'}</h2>
        {lignes.length > 0 && <span>Corrigez ici, ou laissez-les pour plus tard.</span>}
      </header>
      {lignes.length > 0 && (
        <>
          <div className="dm-grille dm-entete" aria-hidden="true"><span>Ligne</span><span>Article</span><span>Ce qui bloque</span><span>Correction</span></div>
          <ul>
            {lignes.map((l) => (
              <li key={`${l.n}-${l.blocage.sorte}`} className="dm-grille" data-testid={`dm-ligne-${l.n}`}>
                <b>{l.n}</b>
                <span className="dm-article">
                  {l.nom ? <Vignette produit={l} taille={36} />
                    : <span className="dm-sansnom" aria-hidden="true"><Icone nom="etiquette" taille={18} /></span>}
                  {l.nom ? <strong>{l.nom}</strong> : <em>Sans nom</em>}
                </span>
                <span className="dm-blocage"><Blocage ligne={l} incertain={incertain} /></span>
                <span className="dm-correction"><Correction ligne={l} corriger={corriger} ecarter={ecarter} /></span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
