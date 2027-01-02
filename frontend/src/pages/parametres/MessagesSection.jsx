// Onglet « Messages & relances » de la page Paramètres (niveaux de relance,
// modèles WhatsApp FR/Darija). Restylé sur le système de design (@/ui) ;
// champs, libellés et comportement identiques.
import { useContext, useState } from 'react'
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import { AlertCircle, Check, ChevronRight, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Card, CardContent, Input, Textarea, Button, IconButton } from '../../ui'
import { SectionTitle, Field } from './peComponents'
import { ErreursChamps } from './valeursAvant'
import EchecLecture from './EchecLecture'
import { garderLeSens } from './sensLecture'
import Pli from './Pli'
import { PhrasePortee } from './SectionEnregistrement'

// L774 — valeurs d'exemple pour l'aperçu rendu d'un modèle WhatsApp.
// TP-13 — une valeur pour CHAQUE variable permise par le serveur.
const LIEN = 'https://taqinor.ma/p/exemple'
const SAMPLE = {
  civilite: 'M.', nom: 'Alami', prenom: 'Karim', ville: 'Casablanca',
  reference: 'DEV-2026-0001', n: '2', conseiller: 'Sara',
  lien: LIEN, lien_rdv: LIEN, lien_google: LIEN, lien_preuve: LIEN,
  lien_video_preuve: LIEN, date_validite: '15/02/2027', date_visite: 'mardi 12 janvier',
  mois_dossier: 'septembre', mois_preuve: 'mars 2026', ville_preuve: 'Rabat',
  puissance_preuve: '5', prescripteur: 'M. Bennani', societe: 'Atlas Agro',
}
// Comme à l'envoi, un mot non permis pour ce message reste tel quel.
// C13 — {marque} prend le vrai nom de la société, comme le message envoyé.
function renderPreview(corps, permises, marque) {
  const exemples = { ...SAMPLE, marque }
  return (corps || '').replace(/\{(\w+)\}/g,
    (m, k) => (k in exemples && permises?.includes(m) ? exemples[k] : m))
}
const apercuDe = (m, profile) => garderLeSens(renderPreview(
  m.corps_darija || m.corps_fr, m.placeholders, profile?.nom || 'Nom de votre société'))
function motsInconnus({ corps_fr, corps_darija, placeholders }) {
  const mots = `${corps_fr || ''} ${corps_darija || ''}`.match(/\{[^{}]*\}/g) || []
  return [...new Set(mots)].filter(mot => !placeholders?.includes(mot))
}

// Même règle que le serveur (texte_modele.accolade_fautive) : le morceau dont
// l'accolade est seule ou doublée.
function accoladeFautive(texte) {
  const doublee = (texte || '').match(/(?<!\{)\{{2,}[^{}]*\}+|\{[^{}]*\}{2,}/)
  if (doublee) return doublee[0]
  const reste = (texte || '').replace(/\{[^{}]*\}/g, ' ')
  return reste.match(/\{[^\s{}.,;:!?]*|(?<![^\s{}.,;:!?])[^\s{}.,;:!?]*\}/)?.[0] ?? null
}
function AlerteAccolade({ texte, champ }) {
  const fautif = accoladeFautive(texte)
  // Après un refus, la phrase du serveur est déjà sous le champ.
  const refuse = useContext(ErreursChamps)?.[champ]
  return fautif && !refuse && (
    <p className="mb-1 text-[11.5px] text-destructive">
      Accolade seule ou mal fermée : « {fautif} ». Ce message ne pourra pas être enregistré.
    </p>
  )
}

// TP-58 — « Modifié » : le texte diffère de l'origine. Un champ vide n'est pas
// une modification, le texte d'origine part alors à sa place.
const estModifie = (m) => Boolean((m.corps_fr && m.corps_fr !== m.default_fr)
  || (m.corps_darija && m.corps_darija !== m.default_darija))

// Près de soixante-dix messages : rangés par moment, d'après le début de leur nom.
const MOMENTS = [
  ['Devis, factures et service', /^(?!.* — )|^Devis/],
  ['Premier message', /^Identité/],
  ['Relances avant le devis', /^(Relance|Réponse|Après l'appel|Segment|Passation)/],
  ['Visite', /^(Visite|Après visite|Pompage)/],
  ['Après le devis', /^Après devis/],
  ['Anciens contacts', /^(Réveil|Réactivation)/],
  ['Après la signature', /^Après signature/],
  ['Autres messages', /^/],
]
// Ceux dont le nom ne dit pas le moment.
const MOMENT_DE = { annonce_appel_reda: 'Après le devis', offre_reda: 'Après le devis', resume_associe: 'Après le devis' }
const momentDe = (m) => MOMENT_DE[m.cle] ?? MOMENTS.find(([, debut]) => debut.test(m.label))[0]
const compte = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

export default function MessagesSection({
  profile,
  niveaux, niveauxModifies = false, setNiveau, saveNiveaux, niveauxSaved, niveauxError, addNiveau, delNiveau, seedNiveaux,
  messages, messageModifie = () => false, setMsgField, saveMessage, resetMessage, msgSavedCle,
  echecs = {}, relire = {},
}) {
  const peutModifier = useCanModifierParametres() // TP-42
  const refus = useContext(ErreursChamps) ?? {}
  const refuse = (debut) => Object.keys(refus).some((c) => c.startsWith(debut) && refus[c])
  // Le contenu, pas l'objet refait à chaque frappe : un bloc fermé le reste.
  const signal = JSON.stringify(refus)
  const [ajoute, setAjoute] = useState(null) // le niveau créé, une fois créé
  const moments = MOMENTS.map(([titre]) => [titre, messages.filter((m) => momentDe(m) === titre)])
    .filter(([, liste]) => liste.length > 0)
  return (
    <>
      {/* Niveaux de relance */}
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <SectionTitle label="Niveaux de relance" icon={<><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></>}/>
          <p className="mb-3.5 text-[11.5px] text-muted-foreground">
            Après combien de jours de retard relancer une facture impayée. Vaut pour
            les prochaines relances : celles déjà parties ne changent pas.
            Un niveau par e-mail part tout seul au client, avec ce message s&apos;il
            est rempli. Un niveau par WhatsApp, courrier ou appel donne une tâche
            à votre équipe.
          </p>
          <p className="mb-3.5 text-[11.5px] text-muted-foreground">
            Le nom du niveau sert d&apos;objet et son message, s&apos;il est rempli,
            passe avant le modèle « Rappel de paiement » de l&apos;onglet E-mails.
          </p>
          <EchecLecture erreur={echecs.niveaux} onRetry={relire.niveaux} />
          {niveaux.map((n) => (
            <div key={n.id} role="group" aria-label={n.nom} className="mb-2 rounded-lg border border-border px-3">
              <Pli niveau="h4" ancrage={{}} titre={`Niveau ${n.ordre} : ${n.nom || 'sans nom'}`}
                   valeurs={`${compte(Number(n.delai_jours) || 0, 'jour')} de retard, ${n.message ? 'message rempli' : 'sans message'}`}
                   ouvre={refuse(`niveau-${n.id}-`) || ajoute === n.id} signal={signal}>
              <div className="pe-grid-relance mb-2">
                <Field label="Nom" htmlFor={`pe-niv-nom-${n.id}`} champ={`niveau-${n.id}-nom`}>
                  <Input id={`pe-niv-nom-${n.id}`} value={n.nom}
                         onChange={e => setNiveau(n.id, 'nom', e.target.value)} />
                </Field>
                <Field label="Jours de retard" htmlFor={`pe-niv-jours-${n.id}`} champ={`niveau-${n.id}-delai_jours`}>
                  <Input id={`pe-niv-jours-${n.id}`} type="number" step="any" value={n.delai_jours}
                         onChange={e => setNiveau(n.id, 'delai_jours', e.target.value)} />
                </Field>
              </div>
              {/* L766 — message du niveau en textarea (round-trip à l'enregistrement). */}
              <Field label="Message au client, ou consigne à l’équipe" htmlFor={`pe-niv-msg-${n.id}`} champ={`niveau-${n.id}-message`}>
                <Textarea id={`pe-niv-msg-${n.id}`} className="min-h-[54px] resize-y"
                          value={n.message ?? ''}
                          placeholder="Ex : Rappel amiable, la facture {reference} est échue…"
                          onChange={e => setNiveau(n.id, 'message', e.target.value)} />
              </Field>
              {/* L767 — suppression d'un niveau. */}
              <div className="mt-1 flex justify-end">
                <IconButton size="sm" variant="outline" label="Supprimer ce niveau"
                            className="text-destructive hover:text-destructive"
                            onClick={() => delNiveau(n)}>
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </IconButton>
              </div>
              </Pli>
            </div>
          ))}
          {/* L768 — carte vide : proposer la création des niveaux par défaut. */}
          {!echecs.niveaux && niveaux.length === 0 && (
            <div className="mb-3 rounded-lg border border-dashed border-border p-4 text-center">
              <p className="mb-2 text-xs text-muted-foreground">Aucun niveau configuré.</p>
              <Button type="button" size="sm" variant="outline" onClick={seedNiveaux}>
                <Plus className="size-3.5" aria-hidden="true" /> Créer les niveaux par défaut (J+7 / J+15 / J+30)
              </Button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* L767 — ajout d'un niveau. */}
            <Button type="button" size="sm" variant="outline" onClick={async () => setAjoute(await addNiveau() ?? null)}>
              <Plus className="size-3.5" aria-hidden="true" /> Ajouter un niveau
            </Button>
            {peutModifier && (niveauxModifies || niveauxSaved) && (
              <Button type="button" variant={niveauxSaved ? 'success' : 'default'}
                      onClick={saveNiveaux}>
                {niveauxSaved ? (
                  <><Check className="size-4" aria-hidden="true" /> Niveaux enregistrés</>
                ) : 'Enregistrer les niveaux'}
              </Button>
            )}
          </div>
          {peutModifier && <PhrasePortee section="niveaux" className="mt-2" />}
          {/* ERR63 — échec par-ligne remonté en français (au lieu d'être avalé). */}
          {niveauxError && (
            <div className="mt-2 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-[12px] text-destructive">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>{niveauxError}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Messages WhatsApp */}
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <SectionTitle label="Messages WhatsApp" icon={<><path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.5 8.38 8.38 0 0 1-4-1L3 21l1-5.5a8.38 8.38 0 0 1-1-4A8.5 8.5 0 0 1 12.5 3 8.5 8.5 0 0 1 21 11.5z"/></>}/>
          <p className="mb-3.5 text-[11.5px] text-muted-foreground">
            Les textes que votre équipe envoie par WhatsApp, rangés par moment.
            En français et en darija. Mots remplacés à l’envoi :
            {' '}<code>{'{civilite}'}</code> <code>{'{nom}'}</code>{' '}
            <code>{'{reference}'}</code> <code>{'{lien}'}</code>{' '}
            <code>{'{n}'}</code>. Le lien envoyé est public, en lecture seule,
            expire après 30 jours et ne montre que le PDF client.
          </p>
          {peutModifier && <PhrasePortee section="messages" />}
          {moments.map(([titre, liste]) => (
          <Pli key={titre} niveau="h4" titre={titre} className="border-t border-border"
               valeurs={[compte(liste.length, 'message'),
                 liste.some(estModifie) && compte(liste.filter(estModifie).length, 'modifié')].filter(Boolean).join(', ')}
               aEnregistrer={peutModifier && liste.some(messageModifie)}
               ouvre={liste.some((m) => refuse(`message-${m.cle}-`))} signal={signal}>
          {liste.map(m => (
            // Un message par ligne, ouvert d'un toucher : tous ouverts, la page
            // faisait plus de quarante écrans de téléphone.
            <details key={m.cle} role="group" aria-label={m.label} className="group/msg border-t border-border">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 py-2 [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open/msg:rotate-90" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="text-sm font-medium text-foreground">{m.label}</span>
                  {estModifie(m) && (
                    <span className="ml-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary-text">
                      Modifié
                    </span>
                  )}
                  {peutModifier && messageModifie(m) && (
                    <span className="ml-1.5 text-[11.5px] font-medium text-destructive">À enregistrer</span>
                  )}
                  <span dir="auto" className="block truncate text-[11.5px] text-muted-foreground group-open/msg:hidden">
                    {apercuDe(m, profile)}
                  </span>
                </span>
              </summary>
              <div className="pb-3">
              {m.placeholders?.length > 0 && (
                <p className="mb-1 text-[11.5px] text-muted-foreground">
                  Mots possibles : {m.placeholders.join(' ')}
                </p>
              )}
              <Field label="Français" htmlFor={`pe-msg-fr-${m.cle}`} champ={`message-${m.cle}-corps_fr`}>
                <Textarea id={`pe-msg-fr-${m.cle}`} className="min-h-[54px] resize-y"
                          value={m.corps_fr}
                          onChange={e => setMsgField(m.cle, 'corps_fr', e.target.value)} />
              </Field>
              <AlerteAccolade texte={m.corps_fr} champ={`message-${m.cle}-corps_fr`} />
              <Field label="Darija (laisser vide = utiliser le Français)" htmlFor={`pe-msg-dr-${m.cle}`} champ={`message-${m.cle}-corps_darija`}>
                <Textarea id={`pe-msg-dr-${m.cle}`} className="min-h-[54px] resize-y"
                          value={m.corps_darija}
                          onChange={e => setMsgField(m.cle, 'corps_darija', e.target.value)} />
              </Field>
              <AlerteAccolade texte={m.corps_darija} champ={`message-${m.cle}-corps_darija`} />
              {/* L774 — aperçu rendu avec valeurs d'exemple substituées. */}
              <div className="mt-1 rounded-md border border-dashed border-border bg-muted/40 p-2">
                <div className="mb-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Aperçu (exemple)
                </div>
                <p dir="auto" className="whitespace-pre-wrap text-[11.5px] text-foreground">
                  {apercuDe(m, profile)}
                </p>
                {motsInconnus(m).length > 0 && (
                  <p className="mt-1 text-[11.5px] text-destructive">
                    Ce qui suit n’est pas reconnu : {motsInconnus(m).join(', ')}. Ce
                    message ne pourra pas être enregistré.
                  </p>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                {peutModifier && (messageModifie(m) || msgSavedCle === m.cle) && (
                  <Button type="button" size="sm"
                          variant={msgSavedCle === m.cle ? 'success' : 'default'}
                          onClick={() => saveMessage(m)}>
                    {msgSavedCle === m.cle ? (
                      <><Check className="size-3.5" aria-hidden="true" /> Enregistré</>
                    ) : 'Enregistrer'}
                  </Button>
                )}
                {/* L776 — remettre le texte d'origine de ce modèle. */}
                {peutModifier && resetMessage && (
                  <Button type="button" size="sm" variant="outline"
                          onClick={() => resetMessage(m)}>
                    <RotateCcw className="size-3.5" aria-hidden="true" /> Remettre le texte d&apos;origine
                  </Button>
                )}
              </div>
              </div>
            </details>
          ))}
          </Pli>
          ))}
          <EchecLecture erreur={echecs.messages} onRetry={relire.messages} />
          {!echecs.messages && messages.length === 0 && (
            <p className="text-xs text-muted-foreground">Chargement…</p>
          )}
        </CardContent>
      </Card>
    </>
  )
}
