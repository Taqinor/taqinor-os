/**
 * QJR536 (Groupe QJR5, contrat QJR501) — le lien public d'une version
 * REMPLACÉE s'affiche « remplacée », sans signature, et mène à la version en
 * vigueur si elle a été envoyée.
 *
 * Les cas viennent de l'échantillon COMMITTÉ `proposal_data.json` (fragments
 * `exemple_remplace_par_envoye` / `exemple_remplace_par_brouillon`) — jamais
 * un mock écrit à la main (PACT10).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';

vi.mock('cloudflare:workers', () => ({ env: {} }));

import Page from '../src/pages/proposition/[...token].astro';

import {
  isOfferDead,
  resolveOfferState,
  resolveRemplacement,
  type ProposalResponse,
} from '../src/lib/proposition';

const CONTRAT = JSON.parse(readFileSync(
  fileURLToPath(new URL('../src/contract_samples/proposal_data.json', import.meta.url)),
  'utf-8',
)) as Record<string, Record<string, unknown>>;

const ENVOYE = CONTRAT.exemple_remplace_par_envoye!.remplace_par as ProposalResponse['remplace_par'];
const BROUILLON = CONTRAT.exemple_remplace_par_brouillon!.remplace_par as ProposalResponse['remplace_par'];
const EXEMPLE = CONTRAT.exemple as unknown as ProposalResponse;

describe('QJR536 — une version remplacée n’est plus signable', () => {
  it('statut « envoye » + remplace_par ⇒ withdrawn', () => {
    expect(resolveOfferState({ statut: 'envoye', remplace_par: ENVOYE } as never)).toBe('withdrawn');
    expect(isOfferDead(resolveOfferState({ statut: 'envoye', remplace_par: ENVOYE } as never))).toBe(true);
  });

  it('successeur encore brouillon : toujours withdrawn, mais aucun lien', () => {
    expect(resolveOfferState({ statut: 'envoye', remplace_par: BROUILLON } as never)).toBe('withdrawn');
    expect(resolveRemplacement({ remplace_par: BROUILLON })).toEqual({
      reference: 'DEV-202609-0012', url: null, enPreparation: true,
    });
  });

  it('successeur envoyé : la référence ET le chemin public', () => {
    expect(resolveRemplacement({ remplace_par: ENVOYE })).toEqual({
      reference: 'DEV-202609-0012', url: '/proposition/<slug>/<token>', enPreparation: false,
    });
  });

  it('l’exemple du contrat (remplace_par: null) n’est pas « retiré »', () => {
    expect(EXEMPLE.remplace_par).toBeNull();
    expect(resolveRemplacement(EXEMPLE)).toBeNull();
    expect(resolveOfferState(EXEMPLE)).not.toBe('withdrawn');
    expect(resolveOfferState({ statut: 'envoye', remplace_par: null } as never)).toBe('live');
  });

  it('défensif : une URL externe ou une référence vide n’est jamais servie', () => {
    expect(resolveRemplacement({ remplace_par: { reference: 'DEV-1', url: 'https://evil.test/x' } }))
      .toEqual({ reference: 'DEV-1', url: null, enPreparation: false });
    expect(resolveRemplacement({ remplace_par: { reference: '  ', url: '/proposition/a/b' } })).toBeNull();
    expect(resolveRemplacement({})).toBeNull();
  });
});

// Décision de Reda du 20/12/2026 — « Réviser » ne coupe plus le lien du client :
// tant que la nouvelle version est un brouillon, la VRAIE page se lit, dit
// « Une nouvelle version de ce devis est en préparation. » et n'offre aucune
// signature. Rendue par `experimental_AstroContainer` (fetch servant
// l'exemple du contrat + le fragment `remplace_par`).
const JETON = 'Zx8kq2Lm9Pq4Rt6Vw1Yb3Nc5Df7Gh0Jk';
const PHRASE = 'Une nouvelle version de ce devis est en préparation.';

async function rendre(remplacePar: unknown, change: Record<string, unknown> = {}): Promise<string> {
  const corps = { ...(CONTRAT.exemple as Record<string, unknown>), remplace_par: remplacePar, ...change };
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(corps), {
    status: 200, headers: { 'content-type': 'application/json' },
  })));
  const container = await AstroContainer.create({ astroConfig: { site: 'https://taqinor.ma' } } as never);
  return container.renderToString(Page, {
    params: { token: JETON },
    request: new Request(`https://taqinor.ma/proposition/${JETON}`),
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('version en préparation — la page se lit, rien ne s’y signe', () => {
  it('successeur brouillon : la phrase, aucun formulaire de signature visible', async () => {
    const html = await rendre(BROUILLON);
    expect(html).toContain(PHRASE);
    expect(html).not.toContain('Cette proposition a été remplacée par DEV-202609-0012');
    expect(html).toMatch(/<form id="sign-form"[^>]*\shidden/);
    // Les chiffres restent ceux du devis reçu (montant de l’exemple servi).
    expect(html).toMatch(/114[\s\u00a0\u202f]000/);
  });

  it('P97-06 : la phrase est dite dès le haut, et plus rien n’invite à signer', async () => {
    const html = await rendre(BROUILLON);
    expect(html.indexOf(PHRASE)).toBeLessThan(html.indexOf('id="prop-fold-figures"'));
    expect(html).not.toContain('vous pouvez la signer en ligne');
    expect(html).not.toMatch(/href="#signer"[^>]*data-fr="(?:Signer|Signer en ligne|C’est mon devis — aller à la signature)"/);
    expect(html).not.toContain('Valable jusqu’au');
    const collant = html.slice(html.indexOf('id="sticky-cta"'));
    expect(collant).toContain('data-fr="Écrire à mon conseiller"');
    expect(collant).not.toContain('Demander un devis actualisé');
  });

  it('P97-06 : nouvelle version envoyée — le haut de page et la barre y mènent', async () => {
    const html = await rendre({ ...(ENVOYE as object), url: '/proposition/k2/abc' });
    expect(html).toMatch(/id="prop-fold-cta-suite"[^>]*href="\/proposition\/k2\/abc"[^>]*data-fr="Voir la proposition en vigueur"/);
    expect(html).not.toContain('vous pouvez la signer en ligne');
  });

  it('successeur envoyé : le message de remplacement d’avant, sans la phrase', async () => {
    const html = await rendre(ENVOYE);
    expect(html).toContain('Cette proposition a été remplacée par DEV-202609-0012');
    expect(html).not.toContain(PHRASE);
  });
});

describe('P97-14 — « Demander un rappel » en aperçu interne', () => {
  const bouton = (html: string): string => /<button\b[^>]*data-contact-channel="rappel"[^>]*>/.exec(html)?.[0] ?? '';

  it('désactivé pour l’équipe, actif chez le client', async () => {
    expect(bouton(await rendre(null, { apercu_interne: true }))).toMatch(/\sdisabled(?=[\s=>])/);
    const client = bouton(await rendre(null));
    expect(client).toContain('data-contact-channel="rappel"');
    expect(client).not.toMatch(/\sdisabled(?=[\s=>])/);
  });
});

describe('P97-06 — un devis déjà accepté ne demande plus de signature', () => {
  const INVITE = /href="#signer"[^>]*data-fr="(?:Signer|Signer en ligne|C’est mon devis — aller à la signature)"/;
  const accepte = { accepted: true, statut: 'accepte', date_acceptation: '05/12/2026', avenant: null };

  it('l’en-tête dit qu’il est accepté, à la date servie, et mène au suivi', async () => {
    const html = await rendre(null, accepte);
    expect(html).toContain('Vous l’avez acceptée le 5 décembre 2026 : il n’y a plus rien à signer.');
    expect(html).toMatch(new RegExp(`id="prop-fold-cta-suite"[^>]*href="/suivi/${JETON}/"`));
    expect(html).not.toMatch(INVITE);
    expect(html).not.toContain('vous pouvez la signer en ligne');
    expect(html).not.toContain('Vous signez en ligne ci-dessus');
    expect(html).not.toContain('avant%20de%20signer');
  });

  it('sans date servie, aucune date n’est dite', async () => {
    const html = await rendre(null, { ...accepte, date_acceptation: '' });
    expect(html).toContain('Vous l’avez acceptée : il n’y a plus rien à signer.');
  });

  it('un avenant à signer garde l’invitation à signer', async () => {
    const html = await rendre(null, { ...accepte, visite_client: null, avenant: { a_signer: true, remplace: { reference: 'DEV-1' }, signe_le: null } });
    expect(html).toMatch(INVITE);
    expect(html).not.toContain('plus rien à signer');
  });
});
