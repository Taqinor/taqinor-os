// Onglet « Email » de la page Paramètres (N87/N88) — compte d'envoi & capture.
// Section AUTONOME, informative : elle affiche l'état du compte d'envoi email
// (configuré ou non) et l'adresse expéditrice, sans rien modifier. La
// configuration réelle (clé Brevo, expéditeur, capture entrante) se fait par
// variables d'environnement côté serveur ; tant qu'aucune clé n'est posée,
// l'envoi reste un NO-OP qui préserve le comportement actuel (aucun email réel
// n'est envoyé). Aucun secret n'est affiché ici.
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import { useEffect, useState } from 'react'
import { CheckCircle2, AlertCircle, Mail, Inbox, Check, RotateCcw } from 'lucide-react'
import ventesApi from '../../api/ventesApi'
import parametresApi from '../../api/parametresApi'
import { Card, CardContent, Spinner, Textarea, Input, Button } from '../../ui'
import { toast, useConfirmDialog } from '../../ui/confirm'
import frenchError from '../../lib/frenchError'
import { SectionTitle, Field } from './peComponents'
import useBrouillonGarde from './useBrouillonGarde'
import { useResultatEnregistrement } from './enregistrement'
import { EtatEnregistrement } from './SectionEnregistrement'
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
  const [cleRetour, setCleRetour] = useState(null)
  const { resultat, reussir, echouer, effacer } = useResultatEnregistrement(templates)
  const recaler = useBrouillonGarde(templates)

  useEffect(() => {
    let alive = true
    ventesApi.getEmailConfig()
      .then(res => { if (alive) setConfig(res.data) })
      .catch(() => { if (alive) setConfig({ configured: false, from_email: '', inbound_configured: false }) })
      .finally(() => { if (alive) setLoading(false) })
    parametresApi.getEmailTemplates()
      .then(res => { if (alive) { setTemplates(res.data.results ?? res.data); recaler() } })
      .catch(() => {})
    return () => { alive = false }
  }, [recaler])

  const setTemplateField = (cle, field, value) =>
    setTemplates(ts => ts.map(t => (t.cle === cle ? { ...t, [field]: value } : t)))

  const saveTemplate = async (t) => {
    setCleRetour(t.cle)
    effacer()
    try {
      const res = await parametresApi.saveEmailTemplates([
        {
          cle: t.cle, sujet: t.sujet, corps: t.corps,
          sujet_en: t.sujet_en ?? '', corps_en: t.corps_en ?? '',
          sujet_ar: t.sujet_ar ?? '', corps_ar: t.corps_ar ?? '',
        },
      ])
      setTemplates(res.data.results ?? res.data)
      recaler()
      reussir()
    } catch (e) {
      echouer(e)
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
      setTemplates(res.data.results ?? res.data)
      recaler()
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
            Envoi des documents clients (devis, factures) et des relances par
            email. Tant qu'aucune clé n'est configurée, l'envoi reste inactif :
            aucun email réel n'est expédié (le comportement actuel est préservé).
          </p>
          <div className="flex items-center gap-2 text-sm">
            {sortant ? (
              <><CheckCircle2 className="size-4 text-emerald-600" />
                <span>Compte d'envoi configuré.</span></>
            ) : (
              <><AlertCircle className="size-4 text-amber-600" />
                <span>Aucun compte d'envoi configuré — envoi inactif (NO-OP).</span></>
            )}
          </div>
          <div className="mt-2 text-[11.5px] text-muted-foreground">
            Adresse expéditrice : <code>{config?.from_email || '—'}</code>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Activation (administrateur serveur) : définir
            {' '}<code>EMAIL_BACKEND</code>,{' '}<code>BREVO_API_KEY</code> et
            {' '}<code>DEFAULT_FROM_EMAIL</code> dans l'environnement.
          </p>
        </CardContent>
      </Card>

      {/* Capture entrante */}
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <SectionTitle label="Capture des emails entrants" icon={<Inbox className="size-4" />} />
          <p className="mb-3 text-[11.5px] text-muted-foreground">
            Rattache automatiquement les réponses des clients au bon fil
            (devis/facture) lorsqu'une référence est reconnue. Inactive tant
            qu'aucune boîte de réception n'est configurée.
          </p>
          <div className="flex items-center gap-2 text-sm">
            {entrant ? (
              <><CheckCircle2 className="size-4 text-emerald-600" />
                <span>Capture entrante configurée.</span></>
            ) : (
              <><AlertCircle className="size-4 text-amber-600" />
                <span>Capture entrante inactive (NO-OP).</span></>
            )}
          </div>
        </CardContent>
      </Card>

      {/* ZSAL5 — Modèles d'e-mail éditables (sujet + corps, par clé). */}
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <SectionTitle label="Modèles d'e-mail" icon={<Mail className="size-4" />} />
          <p className="mb-3.5 text-[11.5px] text-muted-foreground">
            Sujet et corps des e-mails envoyés aux clients (devis, factures,
            relances). Un champ laissé vide retombe sur le modèle par défaut —
            le comportement d'envoi actuel reste inchangé tant que rien n'est
            personnalisé ici.
          </p>
          {templates.map(t => (
            <div key={t.cle} className="mt-2.5 border-t border-border pt-2.5">
              <div className="mb-1 text-xs font-semibold text-foreground">
                {t.label}
                {t.placeholders?.length > 0 && (
                  <span className="ml-1.5 font-normal text-muted-foreground">
                    ({t.placeholders.join(' ')})
                  </span>
                )}
                {t.personnalise && (
                  <span className="ml-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                    Modifié
                  </span>
                )}
              </div>
              <Field label="Sujet" htmlFor={`pe-email-sujet-${t.cle}`}>
                <Input id={`pe-email-sujet-${t.cle}`} value={t.sujet}
                       onChange={e => setTemplateField(t.cle, 'sujet', e.target.value)} />
              </Field>
              {/* AMSG89 — clé « sujet seul » (rappel J-1) : aucun corps à régler. */}
              {t.corps_modifiable === false ? (
                <p className="mb-1.5 text-[11.5px] text-muted-foreground">
                  Le texte de ce rappel suit le modèle de message WhatsApp du rappel de rendez-vous ; seul le sujet se règle ici.
                </p>
              ) : (
                <Field label="Corps" htmlFor={`pe-email-corps-${t.cle}`}>
                  <Textarea id={`pe-email-corps-${t.cle}`} className="min-h-[80px] resize-y"
                            value={t.corps}
                            onChange={e => setTemplateField(t.cle, 'corps', e.target.value)} />
                </Field>
              )}
              {LANGUES_TRADUITES.map(({ code, libelle, dir }) => (
                <details key={code} className="mb-1.5">
                  <summary className="cursor-pointer text-[11.5px] font-medium text-muted-foreground">
                    {libelle}
                  </summary>
                  <Field label={`Sujet (${libelle.toLowerCase()})`} htmlFor={`pe-email-sujet-${code}-${t.cle}`}>
                    <Input id={`pe-email-sujet-${code}-${t.cle}`} dir={dir}
                           value={t[`sujet_${code}`] ?? ''}
                           onChange={e => setTemplateField(t.cle, `sujet_${code}`, e.target.value)} />
                  </Field>
                  {t.corps_modifiable !== false && (
                    <Field label={`Corps (${libelle.toLowerCase()})`} htmlFor={`pe-email-corps-${code}-${t.cle}`}>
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
                  <Button type="button" size="sm"
                          variant={cleRetour === t.cle && resultat?.ok ? 'success' : 'default'}
                          onClick={() => saveTemplate(t)}>
                    {cleRetour === t.cle && resultat?.ok ? (
                      <><Check className="size-3.5" aria-hidden="true" /> Enregistré</>
                    ) : 'Enregistrer'}
                  </Button>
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
          ))}
          {templates.length === 0 && (
            <p className="text-xs text-muted-foreground">Chargement…</p>
          )}
        </CardContent>
      </Card>
    </>
  )
}
