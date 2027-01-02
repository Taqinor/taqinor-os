import { useEffect, useRef } from 'react'

/* A11Y-12 — ce qu'un geste vient de produire prend le focus en paraissant : le bouton pressé
   a disparu ou s'est grisé, et sans cela le clavier repart du haut de la page. */
export function SuiteDuGeste({ className = '', ...props }) {
  const ref = useRef(null)
  useEffect(() => { ref.current?.focus() }, [])
  return <div ref={ref} tabIndex={-1} className={`rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`} {...props} />
}

/** La réponse à un envoi : « c'est fait » ou le refus du serveur. */
export function RetourGeste({ ok, erreur }) {
  return (
    <>
      {ok && <SuiteDuGeste role="status" className="text-sm text-success-text">{ok}</SuiteDuGeste>}
      {erreur && <SuiteDuGeste role="alert" className="text-sm text-destructive">{erreur}</SuiteDuGeste>}
    </>
  )
}
