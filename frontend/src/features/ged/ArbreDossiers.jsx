// DT-47 — l'arbre des dossiers de l'armoire : il reste à l'écran, la recherche
// et la liste des documents à côté de lui.
import { useState } from 'react'
import { ChevronDown, ChevronRight, Folder, FolderOpen, FolderPlus } from 'lucide-react'
import { Button, CarteContenu } from '../../ui'

/** DT-48 — l'arbre est UN arrêt de Tab ; dedans : ↑ ↓ Début Fin passent d'un dossier
    à l'autre, → ouvre ou descend, ← ferme ou remonte. Rend le dossier visé. */
function viser(touche, visible, rang, expanded, basculer) {
  const node = visible[rang]
  const ouvert = node.hasChildren && expanded.has(node.id)
  const parent = visible.slice(0, rang).findLast((n) => n.depth < node.depth)
  switch (touche) {
    case 'ArrowDown': return visible[rang + 1]
    case 'ArrowUp': return visible[rang - 1]
    case 'Home': return visible[0]
    case 'End': return visible.at(-1)
    case 'ArrowRight':
      if (ouvert) return visible[rang + 1]
      if (node.hasChildren) basculer(node.id)
      return node
    case 'ArrowLeft':
      if (!ouvert) return parent
      basculer(node.id)
      return node
    default: return null
  }
}

function Dossier({ node, ouvert, choisi, atteint, onChoisir, onFocus }) {
  const Icone = node.hasChildren && ouvert ? FolderOpen : Folder
  const Fleche = ouvert ? ChevronDown : ChevronRight
  return (
    <li role="none">
      <button type="button" role="treeitem" aria-level={node.depth + 1} aria-selected={choisi}
        aria-expanded={node.hasChildren ? ouvert : undefined}
        tabIndex={atteint ? 0 : -1} data-dossier={node.id} onFocus={onFocus}
        className={`flex w-full items-center gap-1.5 rounded px-1.5 py-1.5 text-left text-sm hover:bg-muted${choisi ? ' bg-muted font-medium' : ''}`}
        style={{ paddingInlineStart: `${node.depth * 16 + 6}px` }}
        onClick={() => onChoisir(node)}>
        <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
          {node.hasChildren ? <Fleche className="size-3.5" aria-hidden="true" /> : null}
        </span>
        <Icone className={`size-4 shrink-0 ${Icone === FolderOpen ? 'text-primary' : 'text-muted-foreground'}`} aria-hidden="true" />
        <span className="min-w-0 [overflow-wrap:anywhere]">{node.nom}</span>
      </button>
    </li>
  )
}

export default function ArbreDossiers({ visible, total, expanded, selected, peutRanger, onChoisir, onBasculer, onCreer }) {
  const [courant, setCourant] = useState(null)
  const atteint = [courant, selected?.id].find((id) => visible.some((n) => n.id === id)) ?? visible[0]?.id
  const auClavier = (e) => {
    const rang = visible.findIndex((n) => String(n.id) === e.target.dataset.dossier)
    const vise = rang >= 0 && viser(e.key, visible, rang, expanded, onBasculer)
    if (!vise) return
    e.preventDefault()
    e.currentTarget.querySelector(`[data-dossier="${vise.id}"]`)?.focus()
  }
  return (
    <CarteContenu contenu="p-2" classe="order-last md:order-none">
      <div className="mb-2 flex items-center gap-1 px-1">
        <span className="text-xs font-medium text-muted-foreground">{total} dossier{total > 1 ? 's' : ''}</span>
        {peutRanger && (
          <Button size="sm" variant="ghost" className="ml-auto" onClick={onCreer}>
            <FolderPlus className="size-4" aria-hidden="true" /> Dossier
          </Button>
        )}
      </div>
      {visible.length === 0 ? (
        // U14 — état vide de l'arbre : créer le premier dossier.
        <div className="px-2 py-4 text-center">
          <p className="text-sm text-muted-foreground">Aucun dossier dans cette armoire.</p>
          {peutRanger && (
            <Button size="sm" variant="secondary" className="mt-2" onClick={onCreer}>
              <FolderPlus className="size-4" aria-hidden="true" /> Créer un dossier
            </Button>
          )}
        </div>
      ) : (
        <ul className="flex flex-col" role="tree" aria-label="Dossiers" onKeyDown={auClavier}>
          {visible.map((node) => (
            <Dossier key={node.id} node={node} ouvert={expanded.has(node.id)} choisi={selected?.id === node.id}
              atteint={atteint === node.id} onFocus={() => setCourant(node.id)} onChoisir={onChoisir} />
          ))}
        </ul>
      )}
    </CarteContenu>
  )
}
