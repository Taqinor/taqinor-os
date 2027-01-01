import { useRef } from 'react'
import { Camera, Plus, Trash2 } from 'lucide-react'
import { Button } from '../../../ui/Button'
import { Checkbox } from '../../../ui/Checkbox'
import { Titre, CHAMP } from './Champs'
import { lignePiece, nouvelleCle } from './saisie'

const apercuDe = (fichier) => (typeof URL.createObjectURL === 'function' ? URL.createObjectURL(fichier) : null)

function etatEnvoi(cle, partis, echecs, parti, attente) {
  if (partis[cle]) return parti
  if (echecs.some((e) => e.cle === cle)) return 'Échec, réessayer'
  return attente ? 'En attente' : null
}

export function SectionPhotos({ saisie, maj, partis, echecs, attente }) {
  const champ = useRef(null)
  const ajouter = (fichiers) => maj({
    photos: [...saisie.photos,
      ...[...fichiers].map((fichier) => ({ cle: nouvelleCle(), fichier, apercu: apercuDe(fichier) }))],
  })
  const retirer = (photo) => {
    if (photo.apercu) URL.revokeObjectURL(photo.apercu)
    maj({ photos: saisie.photos.filter((p) => p.cle !== photo.cle) })
  }
  return (
    <section className="flex flex-col gap-2">
      <Titre texte="Photos" />
      <ul className="flex flex-col gap-2">
        {saisie.photos.map((photo) => {
          const cle = `photo-${photo.cle}`
          return (
            <li key={photo.cle} className="flex min-h-11 items-center gap-3 text-sm">
              {photo.apercu && <img src={photo.apercu} alt="" className="size-14 rounded-md object-cover" />}
              <span className="min-w-0 flex-1 break-all">
                {photo.fichier.name}
                <span className="block text-xs text-muted-foreground">
                  {etatEnvoi(cle, partis, echecs, 'Envoyée', attente) ?? 'Partira avec la clôture'}
                </span>
              </span>
              {!partis[cle] && (
                <Button type="button" variant="ghost" className="size-11 px-0"
                  aria-label={`Retirer la photo ${photo.fichier.name}`} onClick={() => retirer(photo)}>
                  <Trash2 />
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      {saisie.photos.some((p) => !partis[`photo-${p.cle}`]) && (
        <p className="text-xs text-muted-foreground">
          Les photos pas encore envoyées ne sont pas gardées si la page est rechargée ou fermée.
        </p>
      )}
      <input ref={champ} type="file" multiple accept="image/png,image/jpeg,image/webp"
        className="sr-only" tabIndex={-1} aria-label="Photos à joindre"
        onChange={(e) => { ajouter(e.target.files); e.target.value = '' }} />
      <Button type="button" variant="outline" className="min-h-11" onClick={() => champ.current?.click()}>
        <Camera /> Ajouter une photo
      </Button>
    </section>
  )
}

function ListeProduits({ produits }) {
  const compatibles = produits.filter((p) => p.compatible)
  const option = (p) => <option key={p.id} value={p.id}>{p.nom}{p.sku ? ` (${p.sku})` : ''}</option>
  return (
    <>
      <option value="">— Aucune pièce —</option>
      {compatibles.length > 0 && (
        <optgroup label="Compatibles avec l'équipement">{compatibles.map(option)}</optgroup>
      )}
      {produits.filter((p) => !p.compatible).map(option)}
    </>
  )
}

function LignePiece({ piece, rang, produits, peutStock, etat, verrou, changer, retirer }) {
  const suffixe = rang ? ` ${rang + 1}` : ''
  return (
    <li className="flex flex-col gap-2">
      <div className="flex gap-2">
        <select aria-label={`Produit de la pièce${suffixe}`} className={`${CHAMP} min-w-0 flex-1`}
          disabled={verrou} value={piece.produit} onChange={(e) => changer({ produit: e.target.value })}>
          <ListeProduits produits={produits} />
        </select>
        <input type="number" min="0" step="any" inputMode="decimal" aria-label={`Quantité${suffixe}`}
          className={`${CHAMP} !w-20`} disabled={verrou} value={piece.quantite}
          onChange={(e) => changer({ quantite: e.target.value })} />
        {retirer && !verrou && (
          <Button type="button" variant="ghost" className="size-11 shrink-0 px-0"
            aria-label={`Retirer la pièce${suffixe}`} onClick={retirer}>
            <Trash2 />
          </Button>
        )}
      </div>
      {peutStock && piece.produit && (
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <Checkbox className="min-h-0" checked={piece.decrement} disabled={verrou}
            onCheckedChange={(v) => changer({ decrement: !!v })} />
          Décrémenter le stock
        </label>
      )}
      {etat && <p className="text-xs text-muted-foreground">{etat}</p>}
    </li>
  )
}

export function SectionPieces({ saisie, maj, produits, peutStock, partis, echecs }) {
  const { pieces } = saisie
  const changer = (cle) => (patch) => maj({ pieces: pieces.map((p) => (p.cle === cle ? { ...p, ...patch } : p)) })
  return (
    <section className="flex flex-col gap-2">
      <Titre texte="Pièce posée" />
      <ul className="flex flex-col gap-3">
        {pieces.map((piece, rang) => (
          <LignePiece key={piece.cle} piece={piece} rang={rang} produits={produits} peutStock={peutStock}
            etat={etatEnvoi(`piece-${piece.cle}`, partis, echecs, 'Enregistrée')}
            verrou={!!partis[`piece-${piece.cle}`]} changer={changer(piece.cle)}
            retirer={pieces.length > 1 ? () => maj({ pieces: pieces.filter((p) => p.cle !== piece.cle) }) : null} />
        ))}
      </ul>
      {pieces.at(-1)?.produit && (
        <Button type="button" variant="ghost" className="min-h-11 self-start"
          onClick={() => maj({ pieces: [...pieces, lignePiece()] })}>
          <Plus /> Ajouter une autre pièce
        </Button>
      )}
    </section>
  )
}

export function SectionCompteRendu({ saisie, maj, interventions, intervention, verrou }) {
  if (!interventions.chargees) return null
  return (
    <section className="flex flex-col gap-2">
      <Titre texte="Compte rendu" />
      {!intervention && (
        <p className="text-sm text-muted-foreground">
          {interventions.illisibles ? 'Interventions illisibles pour le moment' : 'Aucune intervention sur ce ticket'}
          {' '}: le compte rendu sera écrit en note sur le ticket.
        </p>
      )}
      {interventions.liste.length > 1 && (
        <select aria-label="Intervention du compte rendu" className={CHAMP} disabled={verrou}
          value={String(intervention.id)} onChange={(e) => maj({ intervention: e.target.value })}>
          {interventions.liste.map((iv) => (
            <option key={iv.id} value={iv.id}>
              {[iv.type_intervention_display, iv.date_realisee || iv.date_prevue].filter(Boolean).join(' — ') || `Intervention ${iv.id}`}
            </option>
          ))}
        </select>
      )}
      <textarea aria-label="Compte rendu" rows={3} className={CHAMP} disabled={verrou}
        value={saisie.compteRendu ?? intervention?.compte_rendu ?? ''}
        onChange={(e) => maj({ compteRendu: e.target.value })} />
    </section>
  )
}
