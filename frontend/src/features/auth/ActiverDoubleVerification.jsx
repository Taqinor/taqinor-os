import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Copy, KeyRound } from 'lucide-react'
import { renderTrustedSvg } from '../../lib/trustedSvg'
import { Button, Input, toast } from '../../ui'

async function copier(texte, quoi) {
  try {
    await navigator.clipboard.writeText(texte)
    return true
  } catch (err) {
    console.warn('Copie impossible', err)
    toast.error(`Copie impossible : recopiez ${quoi} à la main.`)
    return false
  }
}

/** TR-66 — les deux gestes de l'activation. Sur un téléphone, on ne se photographie pas soi-même :
 *  l'application s'ouvre d'un toucher (`otpauth:`), ou la clé se copie. */
export function ActiverDoubleVerification({ setup, code, setCode, occupe, erreur, onValider, onAnnuler, sobre }) {
  const champ = useRef(null)
  // Un code refusé se dit sous le champ, et le curseur y revient.
  useEffect(() => { if (erreur) { champ.current?.focus(); champ.current?.select() } }, [erreur])
  const image = renderTrustedSvg(setup.qr_svg)
  return (
    <form className="flex flex-col gap-4 rounded-lg border border-border p-4"
      onSubmit={(e) => { e.preventDefault(); onValider() }}>
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold">1. Ajoutez votre compte à une application de codes</h3>
        <p className="text-sm text-muted-foreground">Par exemple Google Authenticator. Avec un autre écran, photographiez ce carré.</p>
        {image && (
          <div role="img" aria-label="Carré à photographier avec l'application de codes"
            className="size-40 overflow-hidden rounded border border-border bg-white p-1 [&>svg]:size-full"
            dangerouslySetInnerHTML={image} />
        )}
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="min-h-11 sm:hidden"><a href={setup.otpauth_uri}>Ouvrir mon application</a></Button>
          <Button type="button" variant="outline" className="min-h-11"
            onClick={async () => { if (await copier(setup.secret, 'la clé')) toast.success('Clé copiée.') }}>
            <Copy className="size-4" aria-hidden="true" /> Copier la clé
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">Ou tapez cette clé : <code className="break-all font-mono text-foreground">{setup.secret}</code></p>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="code-activation" className="text-sm font-semibold">2. Tapez le code à 6 chiffres qu&apos;elle affiche</label>
        <Input id="code-activation" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456"
          ref={champ} inputMode="numeric" autoComplete="one-time-code" className="min-h-11 w-36 font-mono text-base"
          aria-invalid={!!erreur} aria-describedby={erreur ? 'code-activation-erreur' : undefined} />
        {erreur && <p id="code-activation-erreur" role="alert" className="text-sm font-medium text-destructive">{erreur}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11" variant={sobre ? 'outline' : 'default'} loading={occupe} disabled={occupe || !code.trim()}>Activer</Button>
        <Button type="button" variant="ghost" className="min-h-11" onClick={onAnnuler} disabled={occupe}>Annuler</Button>
      </div>
    </form>
  )
}

/** Montrés une seule fois : ils restent à l'écran jusqu'à « C'est noté ». */
export function CodesDeSecours({ codes, onNote }) {
  const [copie, setCopie] = useState(false)
  const toutCopier = async () => {
    if (!await copier(codes.join('\n'), 'les codes')) return
    setCopie(true)
    // VX201 — le presse-papiers est souvent partagé entre appareils : on le vide.
    setTimeout(() => {
      navigator.clipboard.writeText('').catch((e) => console.warn('Presse-papiers non vidé', e))
    }, 60000)
  }
  return (
    <div role="region" aria-label="Codes de secours" className="mb-4 flex flex-col gap-3 rounded-lg border-2 border-warning p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <KeyRound className="size-4" aria-hidden="true" /> La double vérification est activée. Notez ces codes
      </h3>
      <p className="text-sm">
        Téléphone perdu ? Un de ces codes remplace celui de l&apos;application. Chacun sert une fois.
        <strong> Ils ne seront plus jamais affichés.</strong>
      </p>
      <ul className="grid grid-cols-2 gap-2 font-mono text-sm">
        {codes.map((c) => <li key={c} className="rounded border border-border bg-muted px-2 py-1 text-center">{c}</li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="min-h-11" onClick={toutCopier}>
          {copie ? <><CheckCircle2 className="size-4" aria-hidden="true" /> Copiés</> : <><Copy className="size-4" aria-hidden="true" /> Copier les codes</>}
        </Button>
        <Button type="button" variant="outline" className="min-h-11" onClick={onNote}>C&apos;est noté</Button>
      </div>
      {copie && <p className="text-sm text-muted-foreground">La copie s&apos;efface dans une minute : collez-la tout de suite.</p>}
    </div>
  )
}
