import { useCallback, useEffect, useState } from 'react'
import PortailValiderMotDePasse from './PortailValiderMotDePasse'
import { Link, useLocation } from 'react-router-dom'
import portailApi from '../../api/portailApi'
import { normalizeTenantTheme, resetTenantTheme, setTenantTheme } from '../../design/tenantTheme'
import { CIBLES } from './cibles'
import { LANGUES, chrome, directionLangue, phraseInvitation } from './langue'
import { Button } from '../../ui/Button'
import { Form, FormField } from '../../ui/Form'
import { Input } from '../../ui/Input'

/* ============================================================================
   ADOC117 — Page PUBLIQUE d'acceptation d'une invitation portail
   (`/portail/invitation/accepter#token=…`, lien de l'e-mail ADOC116).
   ----------------------------------------------------------------------------
   Hors layout et sans session : l'invité n'a pas encore de compte. Il choisit
   son mot de passe ; le serveur (contrat `invitation_accepter.json`) répond
     - 200 {detail}                 → compte créé, renvoi vers /login ;
     - 400 {mot_de_passe:[…]}       → refus de la politique, affiché SOUS le
                                      champ (rien n'est créé) ;
     - 404 {detail}                 → jeton inconnu/expiré/utilisé/révoqué.
   PT-09 — le lien se vérifie À L'OUVERTURE (`invitation_verifier.json`) : mort,
   la page le dit sans aucun champ ; ouvert, elle porte la marque de la société
   et la langue du compte qui invite. Lien mort : marque du domaine.
   Le jeton part dans le corps, jamais l'e-mail ni le rôle (lus côté serveur).
   ========================================================================== */

export default function PortailInvitationAccepter() {
  // SEC-2 — après « # », le jeton ne part jamais au serveur ni dans son journal ; « ? » : liens déjà envoyés.
  const { hash, search } = useLocation()
  const token = new URLSearchParams(hash.slice(1)).get('token') || new URLSearchParams(search).get('token') || ''
  const [etat, setEtat] = useState(token ? 'verification' : 'incomplet')
  const [marque, setMarque] = useState(() => normalizeTenantTheme(null))
  const [langue, setLangue] = useState('fr')
  const [mdp, setMdp] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [identifiant, setIdentifiant] = useState('')
  const [busy, setBusy] = useState(false)
  const [refus, setRefus] = useState([])
  const [erreur, setErreur] = useState(null)
  const t = (cle) => phraseInvitation(langue, cle)

  const habiller = useCallback((brute) => {
    setMarque(normalizeTenantTheme(brute))
    setTenantTheme(brute)
  }, [])

  const marqueDuDomaine = useCallback(() => portailApi.themePublic()
    .then((r) => habiller(r.data)).catch(() => {}), [habiller])

  const verifier = useCallback(() => portailApi.invitation.verifier(token)
    .then((r) => {
      habiller(r.data?.marque)
      if (LANGUES.includes(r.data?.langue)) setLangue(r.data.langue)
      setEtat('ouverte')
    })
    .catch((err) => {
      // Seul le 404 dit « lien mort » ; le reste est une panne, à réessayer.
      const mort = [400, 404].includes(err?.response?.status)
      setEtat(mort ? 'morte' : 'panne')
      if (mort) marqueDuDomaine()
    }), [token, habiller, marqueDuDomaine])

  useEffect(() => {
    if (token) verifier()
    else marqueDuDomaine()
    return () => resetTenantTheme()
  }, [token, verifier, marqueDuDomaine])

  const submit = async (e) => {
    e.preventDefault()
    setRefus([])
    setErreur(null)
    if (mdp !== confirmation) {
      setErreur(t('differents'))
      return
    }
    setBusy(true)
    try {
      const { data } = await portailApi.invitation.accepter({ token, mot_de_passe: mdp })
      setIdentifiant(data?.identifiant || '')
      setEtat('creee')
    } catch (err) {
      const data = err?.response?.data
      const messages = data?.mot_de_passe
      if (messages) setRefus(Array.isArray(messages) ? messages : [String(messages)])
      // Le lien est mort pendant la saisie : plus aucun champ à remplir.
      else if (err?.response?.status === 404) setEtat('morte')
      else setErreur(data?.detail || t('echec'))
    } finally {
      setBusy(false)
    }
  }

  const connexion = (
    <Button asChild><Link to="/login">{t('connexion')}</Link></Button>
  )

  // POI-3 — ancrée en haut, jamais centrée : le titre ne saute pas. MAQ-7 — même habillage que les autres pages du client.
  return (
    <main className={`chantiers-v2 ch-suivi ${CIBLES}`}
         lang={langue} dir={directionLangue(langue)}>
      <div className="ch-suivi__entete mt-2 flex-wrap">
        {marque.logoUrl ? (
          <img src={marque.logoUrl} alt="" aria-hidden="true"
               className="h-8 w-auto max-w-[160px] object-contain" />
        ) : null}
        {marque.nomAffichage ? (
          <span className="ch-suivi__marque">{marque.nomAffichage}</span>
        ) : null}
        <div className="ms-auto flex items-center gap-1" role="group" aria-label={chrome(langue, 'langue')}>
          {LANGUES.map((code) => (
            <Button key={code} type="button" size="sm" variant={code === langue ? 'secondary' : 'ghost'}
                    className="pointer-coarse:min-h-12 pointer-coarse:min-w-12"
                    aria-pressed={code === langue} onClick={() => setLangue(code)}>
              {code.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>

      <h1 className="ch-suivi__lien-mort-titre pt-4">{t('titre')}</h1>

      {etat === 'incomplet' ? (
        <p className="text-sm text-destructive" role="alert">{t('incomplet')}</p>
      ) : etat === 'verification' ? (
        <p className="text-sm text-muted-foreground" role="status">{t('verification')}</p>
      ) : etat === 'morte' ? (
        <section className="ch-suivi__carte flex flex-col gap-3">
          <p className="text-sm font-medium" role="alert">{t('mort')}</p>
          <p className="text-sm text-muted-foreground">{t('suite')}</p>
          <p className="text-sm text-muted-foreground">{t('dejaCompte')}</p>
          {connexion}
        </section>
      ) : etat === 'panne' ? (
        <section className="ch-suivi__carte flex flex-col gap-3">
          <p className="text-sm" role="alert">{t('panne')}</p>
          <Button onClick={() => { setEtat('verification'); verifier() }}>{t('reessayer')}</Button>
        </section>
      ) : etat === 'creee' ? (
        <section className="ch-suivi__carte flex flex-col gap-3">
          <div role="status">
            <p className="text-sm">{t('cree')}</p>
            {/* SEC-9 — pas toujours l'e-mail : sans lui, la connexion échoue sans dire pourquoi. */}
            {identifiant ? <p className="text-sm">{t('identifiant')}{' '}<bdi className="break-all font-semibold">{identifiant}</bdi></p> : null}
          </div>
          {connexion}
        </section>
      ) : (
        <section className="ch-suivi__carte">
          <Form onSubmit={submit} className="flex flex-col gap-3 pb-0">
            <p className="text-sm text-muted-foreground">{t('consigne')}</p>
            <FormField label={t('motDePasse')}>
              <Input type="password" aria-label={t('motDePasse')} value={mdp} autoComplete="new-password"
                     onChange={(e) => setMdp(e.target.value)} required />
            </FormField>
            {refus.length > 0 ? (
              <ul className="text-sm text-destructive" role="alert">
                {refus.map((m) => <li key={m}>{m}</li>)}
              </ul>
            ) : null}
            <FormField label={t('confirmation')}>
              <Input type="password" aria-label={t('confirmation')} value={confirmation}
                     autoComplete="new-password"
                     onChange={(e) => setConfirmation(e.target.value)} required />
            </FormField>
            <PortailValiderMotDePasse erreur={erreur} busy={busy}>{t('creer')}</PortailValiderMotDePasse>
          </Form>
        </section>
      )}
    </main>
  )
}
