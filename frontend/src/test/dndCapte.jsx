/* Le vrai DndContext, dont on capte `onDragEnd` : un dépôt sur une colonne n'est
   pas jouable dans jsdom (toutes les boîtes mesurent zéro). Usage :
     vi.mock('@dnd-kit/core', async (charger) => (await import('…/test/dndCapte')).dndKitCapte(charger)) */
export const dnd = { onDragEnd: null }

export async function dndKitCapte(charger) {
  const reel = await charger()
  // Enveloppe transparente : le contexte reste le vrai.
  const DndContext = (props) => {
    dnd.onDragEnd = props.onDragEnd
    return <reel.DndContext {...props} />
  }
  return { ...reel, DndContext }
}
