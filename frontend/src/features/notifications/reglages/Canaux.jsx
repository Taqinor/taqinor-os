import { useCallback, useEffect, useState } from 'react'
import { Button, toast } from '../../../ui'
import {
  lireCanaux, noterChoixPush, unsubscribeFromPush,
} from '../../pwa/pushSubscribe'
import { choisirSon, sonActif } from '../son'
import { activerPush, surTelephone } from './activerPush'
import { essayer } from './essai'

const ETATS = {
  actif: ['Actives : vous êtes prévenu même quand l’application est fermée.', 'Couper'],
  inactif: ['Inactives : rien ne s’affiche quand l’application est fermée.', 'Activer'],
  perdu: ['Interrompues : cet appareil ne reçoit plus rien.', 'Réactiver'],
  bloque: ['Bloquées par votre navigateur. Autorisez les notifications de ce site dans ses réglages, puis revenez ici.', null],
  serveur: ['L’envoi sur les appareils n’est pas encore branché.', null],
  impossible: ['Ce navigateur ne sait pas afficher de notifications. Sur iPhone, ajoutez d’abord l’application à l’écran d’accueil.', null],
  inconnu: ['L’état de cet appareil n’a pas pu être lu.', null],
  lecture: ['Lecture en cours…', null],
}

function Canal({ titre, texte, children }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
      <div className="min-w-0 flex-1 basis-[min(10rem,100%)]">
        <p className="font-semibold wrap-anywhere">{titre}</p>
        <p className="text-sm text-muted-foreground">{texte}</p>
      </div>
      {children}
    </li>
  )
}

/* NT-43 — l'essai, et ce qu'il est devenu. */
function Essai({ canal, adresse, nom }) {
  const [texte, setTexte] = useState('')
  const [occupe, setOccupe] = useState(false)
  const envoyer = () => {
    setOccupe(true)
    setTexte('Essai en cours…')
    // La réponse peut précéder la seconde tape d'un double geste.
    const pause = new Promise((fin) => setTimeout(fin, 1000))
    essayer(canal, adresse)
      .then(setTexte)
      .catch((err) => {
        console.warn('Essai : échec', err)
        setTexte('L’essai n’a pas abouti. Réessayez dans un instant.')
      })
      .finally(() => pause.then(() => setOccupe(false)))
  }
  return (
    <div className="basis-full">
      <Button variant="ghost" className="min-h-11 px-0 text-info" aria-label={`M’envoyer un essai ${nom}`}
              disabled={occupe} onClick={envoyer}>
        M’envoyer un essai
      </Button>
      <p role="status" className="text-sm">{texte}</p>
    </div>
  )
}

/* NT-29 — par où les notifications arrivent vraiment, cet appareil en tête.
   `canaux` : voir `lireCanaux`. */
export default function Canaux({ canaux, setCanaux, emailActif, basculerEmail }) {
  const [occupe, setOccupe] = useState(false)
  const [son, setSon] = useState(sonActif)
  const lire = useCallback(() => lireCanaux().then(setCanaux).catch((err) => {
    console.warn('Canaux.lire : état illisible', err)
    setCanaux({ push: 'inconnu' })
  }), [setCanaux])
  useEffect(() => { lire() }, [lire])

  const [texte, geste] = ETATS[canaux.push]
  const agir = async () => {
    setOccupe(true)
    if (canaux.push === 'actif') {
      await unsubscribeFromPush()
      noterChoixPush(false)
    } else {
      const res = await activerPush()
      if (!res.ok) toast.error(res.message)
    }
    await lire()
    setOccupe(false)
  }

  return (
    <ul className="grid grid-cols-1 gap-3 lg:grid-cols-3" aria-label="Par où vous êtes prévenu">
      <Canal titre={surTelephone() ? 'Sur ce téléphone' : 'Sur cet ordinateur'} texte={texte}>
        {geste && (
          <Button variant={canaux.push === 'actif' ? 'outline' : 'default'}
                  aria-label={`${geste} les notifications ${surTelephone() ? 'sur ce téléphone' : 'sur cet ordinateur'}`}
                  className="min-h-11 max-sm:w-full" disabled={occupe} onClick={agir}>
            {geste}
          </Button>
        )}
        {canaux.push === 'actif' && <Essai canal="push" nom="sur cet appareil" />}
      </Canal>
      <Canal titre="Dans l’application"
             texte={`La cloche garde la liste complète. ${son ? 'Un son annonce l’urgent, et rien d’autre.' : 'Aucun son.'}`}>
        <Button variant="outline" className="min-h-11 max-sm:w-full" onClick={() => {
          choisirSon(!son)
          setSon(!son)
        }}>
          {son ? 'Couper le son' : 'Activer le son'}
        </Button>
      </Canal>
      {canaux.email_configure !== undefined && (
        <Canal titre="Par e-mail"
               texte={!canaux.email_configure ? 'L’envoi d’e-mails n’est pas encore branché.'
                 : !canaux.adresse ? 'Votre compte n’a pas d’adresse e-mail.'
                   : emailActif ? `Actifs, à ${canaux.adresse}.` : 'Coupés.'}>
          {canaux.email_configure && canaux.adresse && (
            <Button variant="outline" className="min-h-11 max-sm:w-full"
                    aria-label={emailActif ? 'Couper les e-mails' : 'Activer les e-mails'}
                    onClick={basculerEmail}>
              {emailActif ? 'Couper' : 'Activer'}
            </Button>
          )}
          {canaux.email_configure && canaux.adresse && (
            <Essai canal="email" adresse={canaux.adresse} nom="par e-mail" />
          )}
        </Canal>
      )}
    </ul>
  )
}
