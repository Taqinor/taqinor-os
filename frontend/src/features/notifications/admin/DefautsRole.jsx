import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { Button, Card, CardContent, Label, Spinner } from '../../../ui'
import notificationsApi from '../../../api/notificationsApi'
import Famille from '../reglages/Famille'
import { annulerPose, dejaRegle, parFamille, pourAnnuler } from '../reglages/niveaux'

/* NT-45 — ce que reçoit une personne de ce rôle tant qu'elle n'a rien choisi. */
export default function DefautsRole() {
  const [roles, setRoles] = useState([])
  const [role, setRole] = useState('')
  const [types, setTypes] = useState(null)
  const [message, setMessage] = useState(null)
  const [ouvertes, setOuvertes] = useState({})
  const dernier = useRef(0)

  // Une réponse en retard ne remplace jamais celle du dernier geste.
  const poser = (requete, texte, annuler, famille) => {
    const numero = ++dernier.current
    return requete.then((r) => {
      if (numero !== dernier.current) return
      setRoles(r.data.roles ?? [])
      setTypes(r.data.types)
      setMessage(texte ? { texte: `Enregistré : ${texte}`, annuler: annulerPose(annuler), famille } : null)
    }).catch((err) => {
      console.warn('DefautsRole : échec', err)
      if (numero !== dernier.current) return
      setMessage({ erreur: true, famille, texte: texte
        ? 'Ce réglage n’a pas été enregistré.' : 'Ces réglages n’ont pas pu être chargés.' })
    })
  }
  useEffect(() => { poser(notificationsApi.defautsRole()) }, [])

  const choisir = (id) => {
    setRole(id)
    setTypes(null)
    setMessage(null)
    poser(notificationsApi.defautsRole(id))
  }
  const regler = (reglages, texte, annulable = true) => {
    // Envoi en vol (pas encore de « Annuler ») : `types` date d'avant, on envoie.
    if (annulable && message?.annuler && dejaRegle(types, reglages)) return
    const retour = pourAnnuler(types, reglages)
    setMessage(null)
    const famille = types.find((t) => t.event_type === reglages[0].event_type)?.famille
    poser(notificationsApi.reglerDefautsRole(Number(role), reglages), texte,
      annulable ? () => regler(retour, 'réglage d’avant remis', false) : null, famille)
  }

  // Dit à côté de la famille touchée ; sans famille (lecture), sous le rôle.
  const retourDit = (
    <div role={message?.erreur ? 'alert' : role ? 'status' : undefined}
         className={`flex min-h-11 flex-wrap items-center gap-2 text-sm ${message?.famille
           ? 'sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 bg-card md:bottom-0' : ''}`}>
      {message && (
        <span>
          {!message.erreur && <Check className="mr-2 inline size-4 text-success" aria-hidden="true" />}
          {message.texte}
        </span>
      )}
      {message?.annuler && (
        <Button variant="ghost" className="min-h-11" onClick={message.annuler}>Annuler</Button>
      )}
      {message?.erreur && !types && (
        <Button variant="outline" className="min-h-11"
                onClick={() => poser(notificationsApi.defautsRole(role))}>Réessayer</Button>
      )}
    </div>
  )

  return (
    <Card className="mb-4" role="region" aria-label="Réglages de départ par rôle">
      <CardContent className="pt-4 sm:pt-6">
        <h3 className="text-lg font-semibold">Réglages de départ par rôle</h3>
        <p className="py-2 text-sm text-muted-foreground">
          Ce que reçoit une personne de ce rôle tant qu’elle n’a rien choisi.
          Un choix personnel passe toujours avant et n’est jamais effacé.
        </p>
        <Label htmlFor="defauts-role">Rôle</Label>
        <select id="defauts-role" value={role} onChange={(e) => choisir(e.target.value)}
                className="focus-ring mt-1 block min-h-11 w-full rounded-lg border border-input bg-card px-3 text-base sm:w-72 sm:text-sm">
          <option value="" disabled>Choisir un rôle</option>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.nom}</option>)}
        </select>
        {!message?.famille && retourDit}
        {role && !types && !message?.erreur && <Spinner />}
        {role && types && (
          <ul>
            {parFamille(types).map(({ nom, types: liste }) => (
              <Famille key={nom} nom={nom} types={liste} regler={regler} avecEmail
                       ouverte={Boolean(ouvertes[nom])}
                       basculer={() => setOuvertes((o) => ({ ...o, [nom]: !o[nom] }))}>
                {message?.famille === nom && retourDit}
              </Famille>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
