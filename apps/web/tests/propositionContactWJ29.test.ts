// WJ29 — « Être contacté » / « Demander un rappel » : logique PURE du proxy
// /api/proposition-contact (aucun DOM, aucun réseau). Le contrat central :
// la dégradation est TOUJOURS propre (404 backend pas encore construit / 5xx /
// panne réseau -> même message honnête qui renvoie vers WhatsApp), jamais une
// erreur technique brute affichée au client.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  contactEndpoint,
  buildContactBody,
  normalizeContactResponse,
} from '../src/lib/proposition';
import { prevenirEquipe } from '../src/lib/proposition/contactEquipe';
import {
  corpsDemandeVisite,
  creneauxProposes,
  defilementPourVoir,
  jourCasablanca,
  joursOuvres,
  defilementCentre,
  joursAProposer,
  lireVisiteClient,
  messageEchecVisite,
  messageRefusAcceptation409,
  partagerJours,
  signatureOuverte,
  visiteEndpoint,
} from '../src/lib/proposition/visite';

describe('WJ29 — contactEndpoint (URL backend attendue)', () => {
  it('construit la même convention que /accept/ avec /contact/', () => {
    expect(contactEndpoint('https://api.taqinor.ma', 'abc123')).toBe(
      'https://api.taqinor.ma/api/django/ventes/proposal/abc123/contact/',
    );
  });

  it('base vide → repli https://api.taqinor.ma', () => {
    expect(contactEndpoint('', 'tok')).toBe(
      'https://api.taqinor.ma/api/django/ventes/proposal/tok/contact/',
    );
  });

  it('trailing slash sur la base → normalisé (pas de double slash)', () => {
    expect(contactEndpoint('https://api.taqinor.ma/', 'tok')).toBe(
      'https://api.taqinor.ma/api/django/ventes/proposal/tok/contact/',
    );
  });

  it('token encodé (path segment sûr)', () => {
    expect(contactEndpoint('https://api.taqinor.ma', 'a/b c')).toBe(
      'https://api.taqinor.ma/api/django/ventes/proposal/a%2Fb%20c/contact/',
    );
  });
});

describe('WJ29 — buildContactBody (normalisation du canal + message)', () => {
  it('canal valide (rappel/whatsapp/question/voice) préservé', () => {
    expect(buildContactBody({ channel: 'rappel' })).toEqual({ channel: 'rappel', message: '' });
    expect(buildContactBody({ channel: 'whatsapp' })).toEqual({ channel: 'whatsapp', message: '' });
    expect(buildContactBody({ channel: 'question', message: 'Une question' })).toEqual({
      channel: 'question',
      message: 'Une question',
    });
    // WJ85 — invitation à la note vocale : canal distinct, préservé lui aussi.
    expect(buildContactBody({ channel: 'voice' })).toEqual({ channel: 'voice', message: '' });
  });

  it('canal invalide → repli "rappel"', () => {
    // @ts-expect-error — on teste volontairement une entrée hors-contrat
    expect(buildContactBody({ channel: 'autre' }).channel).toBe('rappel');
  });

  it('message trim + tronqué à 2000 caractères (jamais d’inondation de l’upstream)', () => {
    const long = 'x'.repeat(3000);
    const out = buildContactBody({ channel: 'rappel', message: `  ${long}  ` });
    expect(out.message.length).toBe(2000);
    expect(out.message.startsWith('x')).toBe(true);
  });

  it('message absent → chaîne vide (jamais undefined)', () => {
    expect(buildContactBody({ channel: 'rappel' }).message).toBe('');
  });
});

describe('P97-14 — prevenirEquipe : le message montré vient du résultat de l’envoi', () => {
  const reponse = (status: number, corps: unknown) => vi.fn(async () => new Response(JSON.stringify(corps), { status }));

  it('rappel accepté : la demande est postée au proxy, puis confirmée', async () => {
    const envoyer = reponse(200, { ok: true, detail: 'Merci — nous vous rappelons très vite.' });
    expect(await prevenirEquipe('jeton', 'rappel', envoyer)).toEqual({ ok: true, message: 'Merci — nous vous rappelons très vite.' });
    const [url, init] = envoyer.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/proposition-contact');
    expect(JSON.parse(String(init.body))).toEqual({ token: 'jeton', channel: 'rappel', message: '' });
  });

  it('rappel non passé : jamais « Merci », mais WhatsApp en secours', async () => {
    const panne = vi.fn(async () => { throw new Error('réseau'); });
    for (const envoyer of [panne, reponse(200, { ok: false }), reponse(502, {})]) {
      const r = await prevenirEquipe('jeton', 'rappel', envoyer as unknown as typeof fetch);
      expect(r.ok).toBe(false);
      expect(r.message).toMatch(/WhatsApp/);
    }
    expect(await prevenirEquipe('jeton', 'whatsapp', panne as unknown as typeof fetch)).toEqual({ ok: false, message: null });
  });
});

describe('WJ29 — normalizeContactResponse (dégradation TOUJOURS propre)', () => {
  it('2xx backend → confirmation client honnête', () => {
    const r = normalizeContactResponse(200, false);
    expect(r.ok).toBe(true);
    expect(r.degraded).toBe(false);
    expect(r.detail).toMatch(/rappelons/i);
  });

  it('404 (route de contact pas encore construite côté backend, QJ27) → dégradé propre', () => {
    const r = normalizeContactResponse(404, false);
    expect(r.ok).toBe(false);
    expect(r.degraded).toBe(true);
    expect(r.detail).toMatch(/whatsapp/i);
    expect(r.detail).not.toMatch(/404|error|exception/i);
  });

  it('5xx backend → dégradé propre, même message honnête', () => {
    const r = normalizeContactResponse(500, false);
    expect(r.ok).toBe(false);
    expect(r.degraded).toBe(true);
    expect(r.detail).toMatch(/whatsapp/i);
  });

  it('panne réseau (fetch a levé) → dégradé propre, jamais de détail technique', () => {
    const r = normalizeContactResponse(0, true);
    expect(r.ok).toBe(false);
    expect(r.degraded).toBe(true);
    expect(r.detail).toMatch(/whatsapp/i);
  });

  it('networkError=true l’emporte même si le status ressemble à un succès', () => {
    const r = normalizeContactResponse(200, true);
    expect(r.ok).toBe(false);
    expect(r.degraded).toBe(true);
  });
});

// CADV135 — « Visite d'abord, signature après » : logique PURE de la visite (lib/proposition/visite.ts).
describe('CADV135 — visite technique : état, créneaux, corps de la demande', () => {
  it('visite_client ABSENT → signature ouverte (le site part avant l’ERP : page d’aujourd’hui)', () => {
    expect(signatureOuverte({ reference: 'DEV-1' })).toBe(true);
    expect(signatureOuverte(null)).toBe(true);
    expect(signatureOuverte({ visite_client: { etat: 'inconnu', signature_ouverte: false } })).toBe(true);
    expect(signatureOuverte({ visite_client: { etat: 'a_demander', date_prevue: null, heure_debut: null, signature_ouverte: false } })).toBe(false);
  });

  it('lireVisiteClient garde date et heure (HH:MM) seulement quand elles sont bien formées', () => {
    expect(lireVisiteClient({ visite_client: { etat: 'planifiee', date_prevue: '2026-12-16', heure_debut: '10:00:00', signature_ouverte: false } }))
      .toEqual({ etat: 'planifiee', date_prevue: '2026-12-16', heure_debut: '10:00', signature_ouverte: false });
    expect(lireVisiteClient({ visite_client: { etat: 'planifiee', date_prevue: 'demain', heure_debut: 7, signature_ouverte: false } }))
      .toEqual({ etat: 'planifiee', date_prevue: null, heure_debut: null, signature_ouverte: false });
  });

  it('creneauxProposes : matin et après-midi sur 10 jours ouvrés, sans le jour même ni le week-end', () => {
    const samedi = creneauxProposes('2026-12-12');
    expect(samedi).toHaveLength(20);
    expect(samedi[0]).toEqual({ jour: '2026-12-14', moment: 'matin' });
    expect(samedi[1]).toEqual({ jour: '2026-12-14', moment: 'apres_midi' });
    expect(samedi.at(-1)).toEqual({ jour: '2026-12-25', moment: 'apres_midi' });
    expect(samedi.some((c) => c.jour === '2026-12-19' || c.jour === '2026-12-20')).toBe(false);
    const lundi = joursOuvres('2026-12-14');
    expect(lundi[0]).toBe('2026-12-15');
    expect(lundi).not.toContain('2026-12-14');
    expect(lundi.at(-1)).toBe('2026-12-28');
    expect(joursOuvres('pas-une-date')).toEqual([]);
  });

  it('jourCasablanca lit le jour civil à Casablanca', () => {
    // Instants choisis pour ne pas dépendre du décalage de Casablanca (UTC+0 ou UTC+1 selon la
    // version de tzdata du runner) mais trahir une lecture à l'heure locale de la machine
    // (Amérique : la veille ; Asie : le lendemain).
    expect(jourCasablanca(new Date('2026-12-15T00:30:00Z'))).toBe('2026-12-15');
    expect(jourCasablanca(new Date('2026-12-14T22:30:00Z'))).toBe('2026-12-14');
  });

  it('corpsDemandeVisite refuse 0 ou plus de 3 créneaux, un doublon ou une forme inconnue', () => {
    const c = (jour: string, moment = 'matin') => ({ jour, moment });
    expect(corpsDemandeVisite([], '')).toBeNull();
    expect(corpsDemandeVisite([c('2026-12-15'), c('2026-12-16'), c('2026-12-17'), c('2026-12-18')], '')).toBeNull();
    expect(corpsDemandeVisite([c('2026-12-15'), c('2026-12-15')], '')).toBeNull();
    expect(corpsDemandeVisite([c('2026-12-15', 'soir')], '')).toBeNull();
    expect(corpsDemandeVisite([c('15/12/2026')], '')).toBeNull();
    expect(corpsDemandeVisite('2026-12-15', '')).toBeNull();
    expect(corpsDemandeVisite([c('2026-12-15'), c('2026-12-15', 'apres_midi')], '  ')).toEqual({
      creneaux: [c('2026-12-15'), c('2026-12-15', 'apres_midi')],
    });
    expect(corpsDemandeVisite([c('2026-12-15')], ` ${'x'.repeat(600)} `)?.texte).toHaveLength(500);
  });

  it('S2 — joursAProposer : les jours servis par l’ERP (fériés exclus), repli lundi → vendredi sans eux', () => {
    const lu = lireVisiteClient({ visite_client: { etat: 'a_demander', date_prevue: null, heure_debut: null, signature_ouverte: false, jours_proposes: ['2026-12-31', 'pas-un-jour', '2027-01-02'] } });
    expect(lu?.jours_proposes).toEqual(['2026-12-31', '2027-01-02']);
    expect(joursAProposer(lu, '2026-12-29')).toEqual(['2026-12-31', '2027-01-02']);
    expect(joursAProposer(lu, '2026-12-29')).not.toContain('2027-01-01');
    expect(joursAProposer({ jours_proposes: undefined }, '2026-12-12')).toEqual(joursOuvres('2026-12-12'));
    expect(joursAProposer(null, '2026-12-12')).toHaveLength(10);
  });

  it('S2 — 400 : la phrase du serveur en FR, « choisissez un autre jour » traduit en EN/AR', () => {
    const phrase = 'Le 01/01/2027 n’est pas proposé pour une visite : choisissez un autre jour parmi ceux affichés.';
    expect(messageEchecVisite(400, phrase, 'fr')).toBe(phrase);
    expect(messageEchecVisite(400, phrase, 'en')).toBe('This day is no longer available: please pick another day.');
    expect(messageEchecVisite(400, phrase, 'ar')).toBe('هذا اليوم لم يعد متاحاً: اختاروا يوماً آخر.');
    expect(messageEchecVisite(400, '', 'fr')).toBe('Ce jour n’est plus proposé : choisissez un autre jour.');
    expect(messageEchecVisite(502, phrase, 'fr')).toMatch(/Réessayez/);
    expect(messageEchecVisite(0, undefined, 'en')).toMatch(/Try again/);
    // T2-08 — hors FR, le jour refusé (ISO servi avec le 400) est nommé dans la langue de la page.
    expect(messageEchecVisite(400, phrase, 'en', '2027-01-01')).toBe('Fri 1 Jan is no longer available: please pick another day.');
    expect(messageEchecVisite(400, phrase, 'ar', '2027-01-01')).toBe('يوم الجمعة 1 يناير لم يعد متاحاً: اختاروا يوماً آخر.');
    expect(messageEchecVisite(400, phrase, 'fr', '2027-01-01')).toBe(phrase);
    expect(messageEchecVisite(400, '', 'fr', '2027-01-01')).toBe('Le ven. 1 janv. n’est plus proposé : choisissez un autre jour.');
    expect(messageEchecVisite(400, phrase, 'en', 'pas-un-jour')).toBe('This day is no longer available: please pick another day.');
    expect(messageEchecVisite(409, undefined, 'en')).toBe('Your request could not be recorded. Please message us on WhatsApp.');
  });

  it('R1-06 — partagerJours : cinq jours d’emblée, le reste replié', () => {
    const dix = joursOuvres('2026-12-12');
    expect(partagerJours(dix)).toEqual({ visibles: dix.slice(0, 5), autres: dix.slice(5) });
    expect(partagerJours(dix.slice(0, 3))).toEqual({ visibles: dix.slice(0, 3), autres: [] });
  });

  it('T2-03 — defilementPourVoir : le bas du bouton remonte au-dessus de la barre collante, 0 s’il se voit déjà', () => {
    expect(defilementPourVoir(868, 844, 68)).toBe(868 - (844 - 68 - 12));
    expect(defilementPourVoir(700, 844, 68)).toBe(0);
    expect(defilementPourVoir(780, 844, 0)).toBe(0);
  });

  it('R1-02 — defilementCentre : la confirmation au centre de l’écran, calculé (pas d’ancrage)', () => {
    // Confirmation à −168 px (au-dessus de l'écran, WebKit), 55 px de haut, écran de 844 px.
    expect(defilementCentre(3000, -168, 55, 844)).toBe(Math.round(3000 - 168 - (844 - 55) / 2));
    expect(defilementCentre(0, 100, 55, 844)).toBe(0);
    expect(defilementCentre(500, 200, 2000, 844)).toBe(700);
    // P97-12 — même calcul à l'horizontale : à 390 px, la 2e carte (298 px de large) d'un conteneur de 350 px est centrée.
    expect(defilementCentre(0, 314, 298, 350)).toBe(288);
  });

  it('A4 — un 409 de l’acceptation n’est jamais un succès : phrase du serveur en FR, traduite sinon', () => {
    const visite = { detail: 'La signature se fera sur le devis final, après la visite technique. Demandez votre visite gratuite depuis cette page.', code: 'visite_avant_signature' };
    expect(messageRefusAcceptation409(visite, 'fr')).toBe(visite.detail);
    expect(messageRefusAcceptation409(visite, 'en')).toMatch(/^You will sign the final quote, after the technical visit\./);
    expect(messageRefusAcceptation409(visite, 'ar')).toContain('بعد الزيارة التقنية');
    // « déjà accepté » en 409 = accepté HORS du lien (ADVS31) : un refus nommé, jamais « signé ».
    const deja = { detail: 'Ce devis est déjà accepté.', code: 'statut' };
    expect(messageRefusAcceptation409(deja, 'fr')).toBe('Ce devis est déjà accepté.');
    expect(messageRefusAcceptation409({ detail: 'Inconnu.', code: 'xyz' }, 'en')).toBe('This proposal cannot be signed online right now. Please contact your advisor.');
    expect(messageRefusAcceptation409(null, 'fr')).toMatch(/ne peut pas être signée en ligne/);
  });

  it('A4 — la page ne bascule plus sur « signé » sur un 409', () => {
    const page = readFileSync(new URL('../src/pages/proposition/[...token].astro', import.meta.url), 'utf-8');
    const branche = page.slice(page.indexOf('if (res.status === 409) {'), page.indexOf('if (res.status === 409) {') + 200);
    expect(branche).toContain('showError(messageRefusAcceptation409(data, currentLang))');
    expect(branche).not.toContain('showSuccess');
  });

  it('visiteEndpoint : même montage que décliner', () => {
    expect(visiteEndpoint('https://api.taqinor.ma/', 'a/b')).toBe('https://api.taqinor.ma/api/django/ventes/proposal/a%2Fb/visite/');
    expect(visiteEndpoint('', 'tok')).toBe('https://api.taqinor.ma/api/django/ventes/proposal/tok/visite/');
  });
});
