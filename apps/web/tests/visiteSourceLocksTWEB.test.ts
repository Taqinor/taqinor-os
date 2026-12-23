// LANE T-WEB (25/08/2026) — verrous de source : la balise de visite site
// entier est bien branchée dans le layout partagé, la bannière d'aperçu
// interne de la page proposition est bien gatée sur `apercuInterne`, aucune
// balise/beacon ne part depuis un aperçu interne, et `appareil_id` est bien
// joint aux 3 flux additifs (tunnel, questionnaire, proposition). Même
// discipline « lecture de la source brute » que cardSelectedWJ117.test.ts —
// ces éléments vivent dans des <script>/attributs Astro non couverts par un
// test comportemental unitaire.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { lireSourceTunnel } from './astroBlocsHelper';
import { fileURLToPath } from 'node:url';
import { etatVide } from '../src/lib/tunnel/champs';
import { construireCorps } from '../src/lib/tunnel/corps';
import { lirePageProposition, lireLibProposition } from './astroBlocsHelper';

const read = (rel: string) => lireSourceTunnel(fileURLToPath(new URL(rel, import.meta.url)));

describe('Layout.astro — balise de visite branchée sitewide', () => {
  const layout = read('../src/layouts/Layout.astro');

  it('déclare la prop skipVisitBeacon (défaut false — rendu inchangé partout ailleurs)', () => {
    expect(layout).toMatch(/skipVisitBeacon\?:\s*boolean/);
    expect(layout).toContain('skipVisitBeacon = false');
  });

  it('importe et appelle demarrerBalise depuis lib/visite', () => {
    expect(layout).toContain("import { demarrerBalise } from '../lib/visite';");
    expect(layout).toMatch(/demarrerBalise\(location\.pathname/);
  });

  it('la balise est gatée sur apercuInterne via le flag skip transmis au module client', () => {
    expect(layout).toContain('apercuInterne: init?.skip === true');
  });
});

describe('proposition/[...token].astro — bandeau + désactivation aperçu interne', () => {
  const src = lirePageProposition();

  it("calcule apercuInterne depuis data.apercu_interne (backend L-INTPREV)", () => {
    expect(src).toContain('const apercuInterne = ok && data?.apercu_interne === true;');
  });

  it('F3#8-web — le fetch SSR transmet l’IP réelle du visiteur (X-Forwarded-For + CF-Connecting-IP)', () => {
    expect(src).toContain('const visitorIp = clientIpFromRequest(Astro.request);');
    const fetchBlock = src.slice(src.indexOf('await fetch(proposalEndpoint'), src.indexOf('await fetch(proposalEndpoint') + 700);
    // ADEP103 — une seule copie des en-têtes d'IP et du secret de relais (`entetesIpVisiteur`,
    // `_apiBase.ts`), qui omet aussi l'IP 'unknown' (propositionAcceptEnTetes.test.ts).
    expect(fetchBlock).toContain('...entetesIpVisiteur(visitorIp),');
  });

  it('transmet skipVisitBeacon={apercuInterne} au Layout — aucune balise en aperçu interne', () => {
    expect(src).toContain('skipVisitBeacon={apercuInterne}');
  });

  it('le bandeau « Aperçu interne » est gaté sur apercuInterne et sticky', () => {
    expect(src).toMatch(/\{apercuInterne && \(/);
    expect(src).toContain('id="apercu-interne-banner"');
    expect(src).toContain('Aperçu interne — le client ne voit pas cette visite');
    expect(src).toMatch(/id="apercu-interne-banner"[\s\S]{0,40}class="sticky top-0/);
  });

  it('le formulaire de signature est masqué ET le bouton désactivé sous apercuInterne', () => {
    expect(src).toContain("hidden={offerState !== 'live' || apercuInterne}");
    expect(src).toContain("disabled={offerState === 'expired' || apercuInterne}");
  });

  it('les 3 liens de contact perdent leur href et deviennent non cliquables sous apercuInterne', () => {
    // P97-14 — « Demander un rappel » est un bouton : son état est lu sur la page rendue, dans
    // `propositionRemplacee.test.ts` (désactivé en aperçu interne, actif chez le client).
    const contactHrefGuards = src.match(/href=\{apercuInterne \? undefined : \w+\}/g) ?? [];
    expect(contactHrefGuards.length).toBe(3);
    expect(src).toMatch(/pointer-events-none opacity-50/);
    const rappel = src.match(/<button\b[^>]*data-contact-channel="rappel"/)?.[0] ?? '';
    expect(rappel).toContain('disabled={apercuInterne || undefined}');
  });

  it('les formulaires « Demander une modification » et « Décliner » sont désactivés sous apercuInterne (4 puces + textarea + submit, puis motifs + textarea + envoi)', () => {
    const disabledGuards = src.match(/disabled=\{apercuInterne\}/g) ?? [];
    // 4 puces de type (AGQ42 : « eau » en pompage, « kWc » et « batterie » sinon, « autre »)
    // + textarea + envoi = 6 ; ADEV98 : + motif de déclin (gabarit) + textarea + envoi = 9.
    expect(disabledGuards.length).toBe(9);
  });

  it('AUCUN beacon (proposition-track NI funnel-beacon) ne part sous apercuInterne', () => {
    const trackFn = src.slice(src.indexOf('function trackProposalEvent'));
    expect(trackFn.slice(0, 400)).toContain('if (cfg.apercuInterne) return;');
    const funnelFn = src.slice(src.indexOf('function sendProposalFunnelBeacon'));
    expect(funnelFn.slice(0, 400)).toContain('if (cfg.apercuInterne) return;');
  });

  it('appareil_id est joint au beacon d’engagement (proposition-track), additif', () => {
    expect(src).toContain('appareilId: appareilId(),');
    expect(src).toContain("import { appareilId } from '../../lib/visite';");
  });

  it('SignConfig porte apercuInterne, transmis depuis le frontmatter serveur', () => {
    expect(src).toMatch(/interface SignConfig \{[\s\S]*?apercuInterne\?:\s*boolean;/);
    const signConfigBlock = src.slice(src.indexOf('const signConfig = ok'), src.indexOf('const signConfig = ok') + 1200);
    expect(signConfigBlock).toContain('apercuInterne,');
    expect(signConfigBlock).toContain(': null;');
  });
});

describe('questionnaire/[token].astro — appareil_id joint au POST', () => {
  const src = read('../src/pages/questionnaire/[token].astro');

  it("importe appareilId et le joint à buildQuestionnairePostBody", () => {
    expect(src).toContain("import { appareilId } from '../../lib/visite';");
    expect(src).toContain('buildQuestionnairePostBody(section, raw, photo, appareilId(), init.prefill);');
  });

  it('transmet skipVisitBeacon={interne} au Layout — aucune balise sous aperçu interne questionnaire', () => {
    expect(src).toContain('skipVisitBeacon={interne}');
  });

  it('F3#8-web — le fetch SSR transmet l’IP réelle du visiteur (X-Forwarded-For + CF-Connecting-IP)', () => {
    expect(src).toContain('const visitorIp = clientIpFromRequest(Astro.request);');
    const fetchBlock = src.slice(src.indexOf('await fetch(questionnaireEndpoint'), src.indexOf('await fetch(questionnaireEndpoint') + 700);
    // ADEP103 — une seule copie des en-têtes d'IP et du secret de relais (`entetesIpVisiteur`,
    // `_apiBase.ts`), qui omet aussi l'IP 'unknown' (propositionAcceptEnTetes.test.ts).
    expect(fetchBlock).toContain('...entetesIpVisiteur(visitorIp),');
  });
});

describe('devis/mon-toit.astro (FR) — appareil_id additif au payload lead du tunnel', () => {
  const src = read('../src/pages/devis/mon-toit.astro');

  it("importe appareilId et le joint au corps du lead, jamais bloquant", () => {
    // RWEB17-M19 — la page passe par lib/tunnel/tunnel.ts ; la section validation importe l'empreinte.
    expect(src).toContain("import { appareilId } from '../visite';");
    // QJW5 — la page LIT l'empreinte dans son état ; c'est le registre partagé
    // qui décide de l'émettre (et l'OMET quand le stockage est indisponible).
    expect(src).toContain('appareilId: appareilId(),');
  });

  it("le corps du lead porte l'empreinte quand elle existe, et RIEN sinon", () => {
    const corps = (appareil: string) =>
      construireCorps(
        { ...etatVide(), appareilId: appareil },
        { messages: { nomComplet: 'Nom complet requis' } },
      ).body;
    expect(corps('abc123').appareilId).toBe('abc123');
    // Stockage indisponible → '' → clé ABSENTE, jamais une chaîne vide envoyée.
    expect(corps('')).not.toHaveProperty('appareilId');
  });
});

describe('lib/lead.ts — appareilId accepté, additif, anti-garbage', () => {
  const src = read('../src/lib/lead.ts');

  it('ValidatedLead porte appareilId en champ optionnel', () => {
    expect(src).toMatch(/appareilId\?:\s*string;/);
  });

  it("validateOptionalFields n'accepte qu'un format uuid plausible", () => {
    expect(src).toMatch(
      /if \(appareilId && \/\^\[0-9a-f\]\{8\}-\[0-9a-f\]\{4\}-\[0-9a-f\]\{4\}-\[0-9a-f\]\{4\}-\[0-9a-f\]\{12\}\$\/i\.test\(appareilId\)\) \{/,
    );
  });
});

describe('lib/questionnaire.ts — appareil_id additif au corps POST par section', () => {
  const src = read('../src/lib/questionnaire.ts');

  it('buildQuestionnairePostBody accepte un 4e paramètre appareilId, additif', () => {
    expect(src).toMatch(/buildQuestionnairePostBody\(\s*section: QuestionnaireSectionId,\s*raw: Record<string, unknown>,\s*photoDataUrl\?: string \| null,\s*appareilId\?: string,/);
    expect(src).toContain('if (appareilId) body.appareil_id = appareilId;');
  });
});

describe('lib/proposition.ts — appareil_id additif au payload de track', () => {
  const src = lireLibProposition();

  it('buildProposalTrackPayload accepte un appareilId optionnel, omis quand absent', () => {
    expect(src).toContain('appareilId?: string,');
    expect(src).toContain('...(appareilId ? { appareil_id: appareilId } : {}),');
  });
});

describe('pages/api/visite.ts — proxy same-origin, même discipline que les autres', () => {
  const src = read('../src/pages/api/visite.ts');

  it('applique la garde same-origin + rejet cross-site (même chemin que le tunnel)', () => {
    // La garde vit désormais dans le prélude commun `preludeBalise` (lib/apiPreludeJeton).
    const prelude = read('../src/lib/apiPreludeJeton.ts');
    expect(src).toContain("import { preludeBalise } from '../../lib/apiPreludeJeton';");
    expect(src).toContain("preludeBalise(request, { scope: 'visite'");
    expect(prelude).toContain("import { crossSiteRejection, isSameOriginRequest } from './lead';");
    expect(prelude).toContain('if (!isSameOriginRequest(request)) return { response: crossSiteRejection() };');
  });

  it('applique un rate-limit par IP dédié', () => {
    const prelude = read('../src/lib/apiPreludeJeton.ts');
    expect(src).toMatch(/preludeBalise\(request, \{ scope: 'visite', limit: 60 \}\)/);
    expect(prelude).toMatch(/rateLimit\(`\$\{opts\.scope\}:\$\{clientIpFromRequest\(request\)\}`/);
  });

  it('relaie vers /api/django/crm/public/visite/ EN SIGNANT avec le secret du webhook de lead (recalage 25/08)', () => {
    expect(src).toContain("/api/django/crm/public/visite/");
    // F3#15 — le récepteur backend EXIGE la même auth webhook que la capture
    // de lead (hmac.compare_digest, refus 401 sinon) : le proxy DOIT lire
    // LEAD_WEBHOOK_SECRET et l'envoyer via X-Webhook-Secret ; sans secret, il
    // ne doit même pas appeler (la balise reste best-effort). L'assertion
    // précédente vérifiait l'INVERSE par accident de graphie
    // ('x-webhook-secret' minuscule alors que le code écrit 'X-Webhook-Secret').
    expect(src).toContain('LEAD_WEBHOOK_SECRET');
    expect(src).toContain('X-Webhook-Secret');
  });

  it("n'appelle pas le backend quand le secret est absent du Worker (best-effort strict)", () => {
    expect(src).toMatch(/if \(!secret\) return;/);
  });

  it('valide le corps via validateVisiteBody avant tout relais', () => {
    expect(src).toContain("import { validateVisiteBody } from '../../lib/visite';");
    expect(src).toContain('const validated = validateVisiteBody(body);');
  });
});

describe('ADCG56 — base de l’API ERP des pages SSR', () => {
  const PAGES = [
    '../src/pages/confiance.astro',
    '../src/pages/proposition/[...token].astro',
    '../src/pages/questionnaire/[token].astro',
    '../src/pages/status/index.astro',
    '../src/pages/status/[incident].astro',
    '../src/pages/suivi/[token].astro',
  ];

  it('les pages SSR lisent la base API par resolveApiBase, jamais import.meta.env.PUBLIC_API_BASE', () => {
    for (const page of PAGES) {
      const src = read(page);
      expect(src, page).not.toContain('import.meta.env.PUBLIC_API_BASE');
      expect(src, page).toMatch(/const API_BASE = resolveApiBase\(\);/);
      expect(src, page).toMatch(/import \{[^}]*\bresolveApiBase\b[^}]*\} from '\.{1,2}\/api\/_apiBase';/);
    }
  });
});
