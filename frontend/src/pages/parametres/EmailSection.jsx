// Onglet « Email » de la page Paramètres (N87/N88) — compte d'envoi & capture.
// Section AUTONOME, informative : elle affiche l'état du compte d'envoi email
// (configuré ou non) et l'adresse expéditrice, sans rien modifier. La
// configuration réelle (clé Brevo, expéditeur, capture entrante) se fait par
// variables d'environnement côté serveur ; tant qu'aucune clé n'est posée,
// l'envoi reste un NO-OP qui préserve le comportement actuel (aucun email réel
// n'est envoyé). Aucun secret n'est affiché ici.
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, AlertCircle, ChevronRight, Mail, Inbox, Check, RotateCcw } from 'lucide-react'
import ventesApi from '../../api/ventesApi'
import parametresApi from '../../api/parametresApi'
import { Card, CardContent, Spinner, Textarea, Input, Button } from '../../ui'
import { toast, useConfirmDialog } from '../../ui/confirm'
import frenchError from '../../lib/frenchError'
import { SectionTitle, Field } from './peComponents'
import useDirtyGuard from '../../ui/useDirtyGuard'
import EchecLecture from './EchecLecture'
import useEchecsLecture from './useEchecsLecture'
import { useResultatEnregistrement } from './enregistrement'
import { EtatEnregistrement, PhrasePortee } from './SectionEnregistrement'
import { useEcritureSure } from './ecrituresConcurrentes'
import { ErreursChamps, erreursDeReponse } from './valeursAvant'
import EmailApercu from './EmailApercu'

// ASOC99 — les traductions servies par l'API (colonnes NTI18N26) : une
// paire sujet/corps repliable par langue ; l'arabe se saisit de droite à gauche.
const LANGUES_TRADUITES = [
  { code: 'en', libelle: 'Anglais', dir: 'ltr' },
  { code: 'ar', libelle: 'Arabe', dir: 'rtl' },
]

// Le serveur marque le texte ENREGISTRÉ (`personnalise`) ; la saisie en cours
// compte aussi, pour pouvoir revenir en arrière avant d'enregistrer.
const differeDeLOrigine = (t) => t.personnalise
  || t.sujet !== t.sujet_defaut || t.corps !== t.corps_defaut
  || LANGUES_TRADUITES.some(({ code }) => t[`sujet_${code}`] || t[`corps_${code}`])

// TP-58 — les textes qu'un utilisateur saisit dans un modèle.
const CHAMPS_SAISIS = ['sujet', 'corps', ...LANGUES_TRADUITES.flatMap(
  ({ code }) => [`sujet_${code}`, `corps_${code}`])]
const NOMS = Object.fromEntries([
  ['sujet', 'Sujet'], ['corps', 'Corps'],
  ...LANGUES_TRADUITES.flatMap(({ code, libelle }) => [
    [`sujet_${code}`, `Sujet (${libelle.toLowerCase()})`],
    [`corps_${code}`, `Corps (${libelle.toLowerCase()})`],
  ]),
])
const listeDe = (data) => data.results ?? data

export default function EmailSection() {
  const peutModifier = useCanModifierParametres() // TP-42
  const { confirm } = useConfirmDialog()
  const [config, setConfig] = useState(null)
  const [loading, setLoading] = useState(true)

  // ZSAL5 — modèles d'e-mail éditables par clé (envoi_devis, etc.), parité
  // WhatsApp (MessagesSection). Couche de RENDU uniquement — aucun statut
  // n'est touché ici ; `apps.ventes.email_service` résout ce modèle au moment
  // de l'envoi réel (fallback sur le défaut usine si rien n'est personnalisé).
  const [templates, setTemplates] = useState([])
  const [lus, setLus] = useState([]) // dernière version lue ou enregistrée
  const [cleSaisie, setCleSaisie] = useState(null)
  const [cleRetour, setCleRetour] = useState(null)
  const { resultat, reussir, echouer, effacer } = useResultatEnregistrement(templates)
  const [echecs, suivre] = useEchecsLecture()
  const verifier = useEcritureSure()
  const [refus, setRefus] = useState({}) // refus du serveur : { cle, champs }

  const modifies = templates.filter(t => {
    const lu = lus.find(x => x.cle === t.cle)
    return lu && CHAMPS_SAISIS.some(c => (t[c] ?? '') !== (lu[c] ?? ''))
  })
  // Un seul bouton doré : le modèle en cours de saisie, sinon le premier modifié.
  const cleDoree = (modifies.find(t => t.cle === cleSaisie) ?? modifies[0])?.cle
  useDirtyGuard(modifies.length > 0)

  const lireConfig = useCallback(() => suivre('config', ventesApi.getEmailConfig()
    .then(res => setConfig(res.data))), [suivre])
  const lireModeles = useCallback(() => suivre('modeles', parametresApi.getEmailTemplates()
    .then(res => {
      const liste = listeDe(res.data)
      setLus(liste)
      setTemplates(liste)
    })), [suivre])

  useEffect(() => {
    lireConfig().finally(() => setLoading(false))
    lireModeles()
  }, [lireConfig, lireModeles])

  const setTemplateField = (cle, field, value) => {
    setCleSaisie(cle)
    setRefus(r => {
      if (r.cle !== cle || !r.champs[field]) return r
      const { [field]: _corrige, ...champs } = r.champs
      return { cle, champs }
    })
    setTemplates(ts => ts.map(t => (t.cle === cle ? { ...t, [field]: value } : t)))
  }

  // Le serveur renvoie tous les modèles : seule la ligne écrite est reprise,
  // la saisie non enregistrée des autres reste à l'écran.
  const reprendre = (cle, data) => {
    const ligne = listeDe(data).find(x => x.cle === cle)
    const remplacer = liste => liste.map(x => (x.cle === cle ? ligne ?? x : x))
    setLus(remplacer)
    setTemplates(remplacer)
  }

  const saveTemplate = async (t) => {
    setCleRetour(t.cle)
    effacer()
    setRefus({})
    try {
      const changes = await verifier({
        lire: () => parametresApi.getEmailTemplates()
          .then(r => listeDe(r.data).find(x => x.cle === t.cle)),
        lu: lus.find(x => x.cle === t.cle), saisi: t, champs: CHAMPS_SAISIS, noms: NOMS,
      })
      if (!changes) return
      const res = await parametresApi.saveEmailTemplates([{ cle: t.cle, ...changes }])
      reprendre(t.cle, res.data)
      reussir()
    } catch (e) {
      echouer(e)
      setRefus({ cle: t.cle, champs: erreursDeReponse(e) })
    }
  }

  // Remet le texte d'origine, traductions comprises : le serveur efface les
  // textes de la société et l'écrit dans l'historique.
  const resetTemplate = async (t) => {
    if (!(await confirm({
      title: `Remettre le texte d'origine de « ${t.label} » ?`,
      description: "Votre texte et ses traductions seront effacés. L'ancien texte reste lisible dans l'historique des réglages.",
      confirmLabel: 'Remettre', cancelLabel: 'Annuler', destructive: false,
    }))) return
    effacer()
    try {
      const res = await parametresApi.saveEmailTemplates([
        { cle: t.cle, reset: true },
      ])
      reprendre(t.cle, res.data)
    } catch (e) {
      toast.error(frenchError(e, "Le texte d'origine n'a pas pu être remis."))
    }
  }

  if (loading) {
    return (
      <Card><CardContent className="pt-4 sm:pt-5">
        <Spinner /> <span className="text-xs text-muted-foreground">Chargement…</span>
      </CardContent></Card>
    )
  }

  const sortant = !!config?.configured
  const entrant = !!config?.inbound_configured

  return (
    <>
      {/* Compte d'envoi (sortant) */}
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <SectionTitle label="Compte d'envoi email" icon={<Mail className="size-4" />} />
          <p className="mb-3 text-[11.5px] text-muted-foreground">
            Les devis, les factures et les relances partent aux clients par ce
            compte. Sans compte branché, aucun e-mail ne part.
          </p>
          <EchecLecture erreur={echecs.config} onRetry={lireConfig} />
          {!echecs.config && (<>
          <div className="flex items-center gap-2 text-sm">
            {sortant ? (
              <><CheckCircle2 className="size-4 text-emerald-600" />
                <span>Compte d'envoi configuré.</span></>
            ) : (
              <><AlertCircle className="size-4 text-amber-600" />
                <span>Aucun compte d'envoi branché : aucun e-mail ne part.</span></>
            )}
          </div>
          <div className="mt-2 text-[11.5px] text-muted-foreground">
            Adresse expéditrice : <code>{config?.from_email || '—'}</code>
          </div>
          </>)}
          <p className="mt-3 text-[11px] text-muted-foreground">
            Ce compte se branche sur le serveur, pas depuis cet écran : demandez-le à la
            personne qui gère l’hébergement.
          </p>
        </CardContent>
      </Card>

      {/* Capture entrante */}
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <SectionTitle label="Capture des emails entrants" icon={<Inbox className="size-4" />} />
          <p className="mb-3 text-[11.5px] text-muted-foreground">
            Range la réponse d'un client avec son devis ou sa facture, quand
            l'e-mail en cite le numéro.
          </p>
          {echecs.config ? (
            <p className="text-xs text-muted-foreground">État non lu.</p>
          ) : (
          <div className="flex items-center gap-2 text-sm">
            {entrant ? (
              <><CheckCircle2 className="size-4 text-emerald-600" />
                <span>Capture entrante configurée.</span></>
            ) : (
              <><AlertCircle className="size-4 text-amber-600" />
                <span>Les réponses des clients ne sont pas lues : aucune boîte branchée.</span></>
            )}
          </div>
          )}
        </CardContent>
      </Card>

      {/* ZSAL5 — Modèles d'e-mail éditables (sujet + corps, par clé). */}
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <SectionTitle label="Modèles d'e-mail" icon={<Mail className="size-4" />} />
          <p className="mb-3.5 text-[11.5px] text-muted-foreground">
            Sujet et corps des e-mails envoyés aux clients (devis, factures,
            relances). Un champ laissé vide reprend le texte d'origine.
          </p>
          {peutModifier && <PhrasePortee section="messages" />}
          {templates.map(t => (
            <ErreursChamps.Provider key={t.cle} value={refus.cle === t.cle ? refus.champs : null}>
            <div role="group" aria-label={t.label} className="border-t border-border">
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 py-2 [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">
                {t.label}
                {modifies.includes(t) && (
                  <span className="ml-1.5 text-xs font-normal text-warning-text">À enregistrer</span>
                )}
                {t.personnalise && (
                  <span className="ml-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary-text">
                    Modifié
                  </span>
                )}
                </span>
                <span className="block truncate text-[11.5px] text-muted-foreground group-open:hidden">{t.sujet || t.sujet_defaut}</span>
                </span>
              </summary>
              <div className="pb-3">
              {t.placeholders?.length > 0 && (
                <p className="mb-1 text-[11.5px] text-muted-foreground">
                  Mots possibles : {t.placeholders.join(' ')}
                </p>
              )}
              {t.cle === 'relance' && (
                <p className="mb-2 text-[11.5px] text-muted-foreground">
                  Le nom et le message d&apos;un niveau de relance (onglet Messages) passent
                  avant ce modèle : il sert quand le niveau n&apos;a pas de message.
                </p>
              )}
              <Field champ="sujet" label="Sujet" htmlFor={`pe-email-sujet-${t.cle}`}>
                <Input id={`pe-email-sujet-${t.cle}`} value={t.sujet}
                       onChange={e => setTemplateField(t.cle, 'sujet', e.target.value)} />
              </Field>
              {/* AMSG89 — clé « sujet seul » (rappel J-1) : aucun corps à régler. */}
              {t.corps_modifiable === false ? (
                <p className="mb-1.5 text-[11.5px] text-muted-foreground">
                  Le texte de ce rappel suit le modèle de message WhatsApp du rappel de rendez-vous ; seul le sujet se règle ici.
                </p>
              ) : (
                <Field champ="corps" label="Corps" htmlFor={`pe-email-corps-${t.cle}`}>
                  <Textarea id={`pe-email-corps-${t.cle}`} className="min-h-[80px] resize-y"
                            value={t.corps}
                            onChange={e => setTemplateField(t.cle, 'corps', e.target.value)} />
                </Field>
              )}
              {LANGUES_TRADUITES.map(({ code, libelle, dir }) => (
                <details key={code} className="group/langue mb-1.5">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-[12.5px] font-medium text-foreground [&::-webkit-details-marker]:hidden">
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open/langue:rotate-90" aria-hidden="true" />
                    {libelle}
                  </summary>
                  <Field champ={`sujet_${code}`} label={`Sujet (${libelle.toLowerCase()})`} htmlFor={`pe-email-sujet-${code}-${t.cle}`}>
                    <Input id={`pe-email-sujet-${code}-${t.cle}`} dir={dir}
                           value={t[`sujet_${code}`] ?? ''}
                           onChange={e => setTemplateField(t.cle, `sujet_${code}`, e.target.value)} />
                  </Field>
                  {t.corps_modifiable !== false && (
                    <Field champ={`corps_${code}`} label={`Corps (${libelle.toLowerCase()})`} htmlFor={`pe-email-corps-${code}-${t.cle}`}>
                      <Textarea id={`pe-email-corps-${code}-${t.cle}`} dir={dir}
                                className="min-h-[80px] resize-y"
                                value={t[`corps_${code}`] ?? ''}
                                onChange={e => setTemplateField(t.cle, `corps_${code}`, e.target.value)} />
                    </Field>
                  )}
                </details>
              ))}
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                {peutModifier && (<>
                  {(modifies.includes(t) || (cleRetour === t.cle && resultat?.ok)) && (
                    <Button type="button" size="sm"
                            variant={cleRetour === t.cle && resultat?.ok
                              ? 'success' : cleDoree === t.cle ? 'default' : 'outline'}
                            onClick={() => saveTemplate(t)}>
                      {cleRetour === t.cle && resultat?.ok ? (
                        <><Check className="size-3.5" aria-hidden="true" /> Enregistré</>
                      ) : 'Enregistrer'}
                    </Button>
                  )}
                  {differeDeLOrigine(t) && (
                    <Button type="button" size="sm" variant="outline"
                            onClick={() => resetTemplate(t)}>
                      <RotateCcw className="size-3.5" aria-hidden="true" /> Remettre le texte d&apos;origine
                    </Button>
                  )}
                </>)}
                {cleRetour === t.cle && !resultat?.ok && <EtatEnregistrement resultat={resultat} />}
              </div>
              <EmailApercu modele={t} />
              </div>
            </details>
            </div>
            </ErreursChamps.Provider>
          ))}
          <EchecLecture erreur={echecs.modeles} onRetry={lireModeles} />
          {!echecs.modeles && templates.length === 0 && (
            <p className="text-xs text-muted-foreground">Chargement…</p>
          )}
        </CardContent>
      </Card>
    </>
  )
}
