import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'

// Les deux documents que le dossier accepte (contrat chantier_dossier_as_built.json).
const TYPES = [
  { value: 'schema_unifilaire', label: 'Schéma unifilaire' },
  { value: 'plan_chaines', label: 'Plan des chaînes' },
]
const FORMATS = 'application/pdf,image/png,image/jpeg,image/webp'

/* Ce que le bureau peut fournir pour une pièce obligatoire qui manque ; le dossier as-built déjà là se redépose
   (le serveur garde chaque version). `droits` = `pieces_a_fournir` de la
   réception : chaque geste n'est là que si le serveur l'accepte de ce compte. `dit` = la phrase du serveur
   après un dépôt (elle dit aussi pourquoi le document ne compterait pas encore). */
export default function PiecesAFournir({ pieces, droits, chantier, occupe, dit, refus, onDeposer }) {
  const champ = useRef(null)
  const [type, setType] = useState(TYPES[0].value)
  const manque = (cle) => pieces.some((p) => p.type === cle && !p.present && p.obligatoire !== false)
  const dejaLa = pieces.some((p) => p.type === 'as_built' && p.present)
  const schema = (dejaLa || manque('as_built')) && droits?.peut_deposer_as_built === true
  const loi = manque('dossier_8221') && droits?.peut_completer_8221 === true
  const lie = droits?.dossier_8221
  return (
    <>
      {schema ? (
        <div className="ch-reception__fournir">
          <select className="ch-reception__type" aria-label="Type de document as-built" value={type} disabled={occupe}
            onChange={(e) => setType(e.target.value)}>
            {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <button type="button" className="ch-reception__bouton" disabled={occupe} onClick={() => champ.current?.click()}>
            {dejaLa ? 'Déposer une nouvelle version' : 'Déposer le dossier as-built'}
          </button>
          <input ref={champ} type="file" accept={FORMATS} hidden aria-label="Fichier du dossier as-built"
            onChange={(e) => {
              const fichier = e.target.files?.[0]
              e.target.value = ''
              if (fichier) onDeposer(type, fichier)
            }} />
        </div>
      ) : null}
      {schema && !dit && droits.condition_as_built ? <p className="ch-reception__note">{droits.condition_as_built}</p> : null}
      {dit ? <p className="ch-reception__note" role="status">{dit}</p> : null}
      {refus}
      {loi ? (
        <p className="ch-reception__note ch-reception__liens">
          <Link className="ch-reception__lien" to={lie ? `/ventes/dossiers-reglementaires?dossier=${lie}` : `/chantiers?id=${chantier}&onglet=apercu`}>
            {lie ? 'Ouvrir le dossier réglementaire loi 82-21' : 'Renseigner le dossier loi 82-21 sur la fiche du chantier'}
          </Link>
        </p>
      ) : null}
    </>
  )
}
