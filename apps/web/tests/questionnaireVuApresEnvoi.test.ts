// ALEA4 (D-ALEA-4) — après un envoi réussi, ce que le client a ENVOYÉ devient
// son « vu » : le POST suivant le porte en `prefill_vu`, si bien que le
// serveur (`_sans_ecrasement_equipe`) ne réécrase pas une correction faite par
// l'équipe entre-temps sur un champ que le client n'a pas retouché.
import { describe, expect, it, vi } from 'vitest';
import { lireSourceQuestionnaire } from './astroBlocsHelper';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { POST } from '../src/pages/api/questionnaire-repondre';
import {
  buildQuestionnairePostBody,
  envoyerSectionQuestionnaire,
  messageErreurQuestionnaire,
  parseQuestionnairePostResponse,
  prefillApresEnvoi,
  QUESTIONNAIRE_PROXY_PATH,
} from '../src/lib/questionnaire';

vi.mock('cloudflare:workers', () => ({ env: {}, waitUntil: undefined }));

describe('prefill_vu après un envoi réussi (ALEA4)', () => {
  it('après un envoi réussi, le corps du POST suivant porte prefill_vu = valeurs envoyées', () => {
    // Le client voit X (facture_hiver 500), envoie Y (800) : enregistré.
    const prefillGet = { facture_hiver: 500, conso_mensuelle_kwh: 300 };
    const body1 = buildQuestionnairePostBody(
      'energie', { facture_hiver: '800', conso_mensuelle_kwh: '300' }, null, undefined, prefillGet,
    );
    expect(body1.prefill_vu?.facture_hiver).toBe(500);

    const apres = prefillApresEnvoi(prefillGet, body1.reponses);
    expect(apres.facture_hiver).toBe(800);
    // L'équipe corrige 800→Z côté ERP ; le client retouche UN AUTRE champ.
    const body2 = buildQuestionnairePostBody(
      'energie', { facture_hiver: '800', conso_mensuelle_kwh: '350' }, null, undefined, apres,
    );
    expect(body2.prefill_vu?.facture_hiver).toBe(800); // = valeur renvoyée → retirée côté serveur
    expect(body2.reponses.conso_mensuelle_kwh).toBe(350);
  });

  it('ne mute pas le prefill reçu et ne touche pas les champs non envoyés', () => {
    const prefill = { facture_hiver: 500, email: 'a@b.ma' };
    const apres = prefillApresEnvoi(prefill, { facture_hiver: 800 });
    expect(prefill.facture_hiver).toBe(500);
    expect(apres).toEqual({ facture_hiver: 800, email: 'a@b.ma' });
  });

  // ALEA46 — l'envoi + la fusion sont jugés par leur COMPORTEMENT (seul le `fetch` est simulé).
  it('un envoi refusé ne fusionne pas le vu ; le POST suivant porte le vu du dernier envoi réussi', async () => {
    const statuts = [200, 400, 200];
    const corps: Array<Record<string, unknown>> = [];
    const fetchSimule = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe(QUESTIONNAIRE_PROXY_PATH);
      corps.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      const status = statuts[corps.length - 1];
      // Le vrai serveur répond avec les NOMS DE COLONNES écrites (R0-2), jamais le nom de la section.
      return new Response(JSON.stringify(status === 200 ? { ok: true, enregistrees: Object.keys(corps[corps.length - 1].reponses as object) } : { ok: false }), { status });
    });
    let prefill: Record<string, unknown> = { facture_hiver: 500, conso_mensuelle_kwh: 300 };
    const envoyer = async (raw: Record<string, string>) => {
      const body = buildQuestionnairePostBody('energie', raw, null, undefined, prefill);
      const envoi = await envoyerSectionQuestionnaire(fetchSimule as unknown as typeof fetch, 'jeton-1', body, prefill);
      prefill = envoi.prefill;
      return envoi.result;
    };
    expect((await envoyer({ facture_hiver: '800' })).ok).toBe(true);
    expect((await envoyer({ conso_mensuelle_kwh: '350' })).ok).toBe(false);
    expect((await envoyer({ conso_mensuelle_kwh: '350' })).ok).toBe(true);
    expect(corps[0].token).toBe('jeton-1');
    expect((corps[1].prefill_vu as Record<string, unknown>).facture_hiver).toBe(800);
    expect((corps[2].prefill_vu as Record<string, unknown>).conso_mensuelle_kwh).toBe(300); // le 400 n'a rien fusionné

    // Panne réseau : rien n'est fusionné, le message de la page est rendu.
    const panne = await envoyerSectionQuestionnaire(
      vi.fn(async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch,
      'jeton-1', buildQuestionnairePostBody('energie', { facture_hiver: '900' }, null, undefined, prefill), prefill,
    );
    expect(panne.prefill).toBe(prefill);
    expect(panne.result).toEqual({ ok: false, enregistrees: [], detail: 'Connexion impossible. Vérifiez votre réseau et réessayez.', code: 'reseau' });
  });

  it('la page envoie par envoyerSectionQuestionnaire et en reprend le prefill', () => {
    const src = lireSourceQuestionnaire();
    expect(src).toMatch(/const envoi = await envoyerSectionQuestionnaire\(fetch, init\.token, body, init\.prefill, /);
    expect(src).toMatch(/init\.prefill = envoi\.prefill;/);
  });
});

// R0-2 (recette contre le vrai serveur, 08/12/2026) : le serveur répond 200 `ok: true` et
// n'écrit PAS une valeur hors de ses choix — la page affichait quand même « Réponse
// enregistrée ». Ce que l'écran a envoyé est maintenant comparé à `enregistrees`.
describe('R0-2 — une réponse que le serveur ignore n’est jamais « enregistrée »', () => {
  const serveur = (corps: Record<string, unknown>) => vi.fn(async () => new Response(JSON.stringify({ ok: true, ...corps }), { status: 200 })) as unknown as typeof fetch;
  const envoyer = (f: typeof fetch, section: 'energie' | 'photo_compteur', raw: Record<string, unknown>, prefill: Record<string, unknown>, photo?: string) =>
    envoyerSectionQuestionnaire(f, 'jeton-1', buildQuestionnairePostBody(section, raw, photo, undefined, prefill), prefill);

  it('colonne envoyée mais absente de enregistrees ⇒ manquantes ; son « vu » n’est pas fusionné', async () => {
    const prefill = { facture_hiver: null, raccordement: null };
    const { result, prefill: apres } = await envoyer(serveur({ enregistrees: ['facture_hiver'] }), 'energie', { facture_hiver: 900, raccordement: 'monophase' }, prefill);
    expect(result.ok).toBe(true);
    expect(result.manquantes).toEqual(['raccordement']);
    expect(apres.facture_hiver).toBe(900);
    expect(apres.raccordement).toBeNull(); // jamais vu comme enregistré : le renvoi reste « modifié »
  });

  it('tout est dans enregistrees ⇒ aucune manquante', async () => {
    const { result } = await envoyer(serveur({ enregistrees: ['facture_hiver', 'raccordement'] }), 'energie', { facture_hiver: 900, raccordement: 'triphase' }, { facture_hiver: null, raccordement: null });
    expect(result.manquantes).toBeUndefined();
  });

  it('valeur identique au pré-remplissage, ou vide : le contrôle ne la compte pas (« 850.00 » = 850)', async () => {
    const { result } = await envoyer(serveur({ enregistrees: [] }), 'energie', { facture_hiver: 850, raccordement: undefined }, { facture_hiver: '850.00', raccordement: null });
    expect(result.manquantes).toBeUndefined();
  });

  it('une réponse écartée parce que l’équipe a corrigé la valeur (ignorees) n’est pas un échec', async () => {
    const { result } = await envoyer(serveur({ enregistrees: [], ignorees: ['facture_hiver'] }), 'energie', { facture_hiver: 900 }, { facture_hiver: null });
    expect(result.manquantes).toBeUndefined();
    expect(parseQuestionnairePostResponse(200, { ok: true, enregistrees: [], ignorees: ['x', 3] }).ignorees).toEqual(['x']);
  });

  it('un « faux » ou un 0 est une réponse : absent de enregistrees ⇒ manquante', async () => {
    const { result } = await envoyer(serveur({ enregistrees: [] }), 'energie', { ete_differente: 'non' }, { ete_differente: null });
    expect(result.manquantes).toEqual(['ete_differente']);
  });

  it('une photo que le serveur n’a pas gardée ⇒ manquantes: [photo]', async () => {
    const url = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBD';
    const sans = await envoyer(serveur({ enregistrees: [] }), 'photo_compteur', {}, {}, url);
    expect(sans.result.manquantes).toEqual(['photo']);
    const avec = await envoyer(serveur({ enregistrees: ['photo'] }), 'photo_compteur', {}, {}, url);
    expect(avec.result.manquantes).toBeUndefined();
  });

  it('un refus (ok:false) n’ajoute pas de manquantes : c’est déjà un échec', async () => {
    const { result } = await envoyer(vi.fn(async () => new Response('{}', { status: 500 })) as unknown as typeof fetch, 'energie', { facture_hiver: 900 }, {});
    expect(result.ok).toBe(false);
    expect(result.manquantes).toBeUndefined();
  });

  it('la page : écran gardé avec le message, « Continuer quand même », jamais « enregistrée » ni au récapitulatif', () => {
    const page = readFileSync(fileURLToPath(new URL('../src/scripts/questionnaire/page.ts', import.meta.url)), 'utf-8');
    expect(page).toMatch(/if \(envoi\.result\.manquantes\?\.length\) return \{ ok: true, envoye, manquantes/);
    expect(page).toContain("result.manquantes ? 'non_enregistree' : result.code");
    expect(page).toContain('messageErreurQuestionnaire(code, currentLang)');
    expect(page).toContain('nonEnregistres.add(id)');
    // Le résumé du relevé pro (pro?.resume) passe par la même garde que les autres écrans.
    expect(page).toContain("gardee ? (pro?.resume(e.id, currentLang) ?? resumeEcran(k)) : ''");
    expect(page).toContain("gardee ? (pro?.resume(cle, currentLang) ?? resumeEcran(k, [w])) : ''");
    expect(page).toContain('const texte = facultatifVide ? COQUE.recapFacultatif[currentLang] : vide ? COQUE.recapVide[currentLang] : resumeBrut;');
    expect(page).toContain("passerEl?.addEventListener('click'");
    expect(readFileSync(fileURLToPath(new URL('../src/components/questionnaire/QPied.astro', import.meta.url)), 'utf-8')).toContain('id="q-passer"');
  });

  it('le message du client est dit en clair, dans sa langue, avec une issue (R0-2)', () => {
    expect(messageErreurQuestionnaire('non_enregistree', 'fr')).toBe('Cette réponse n’a pas pu être enregistrée. Réessayez, ou continuez : votre conseiller vous la redemandera.');
    for (const l of ['en', 'ar'] as const) expect(messageErreurQuestionnaire('non_enregistree', l)).not.toBe(messageErreurQuestionnaire('echec', l));
  });
});

// R0-3 (recette contre le vrai serveur) : stockage des photos coupé = 30 s d'attente sans un mot,
// puis le récapitulatif affichait « Photo ajoutée ». L'attente est bornée côté client, la photo non
// gardée est dite en clair, et seule une photo GARDÉE par le serveur compte au récapitulatif.
describe('R0-3 — photo non envoyée : attente bornée, message clair, récapitulatif honnête', () => {
  const url = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBD';
  const corps = () => buildQuestionnairePostBody('photo_compteur', {}, url, undefined, {});

  it('un serveur qui ne répond pas est abandonné après le délai : échec réseau, jamais d’attente infinie', async () => {
    const lent = vi.fn((_u: string, init?: RequestInit) => new Promise<Response>((_res, rej) => {
      init?.signal?.addEventListener('abort', () => rej(new DOMException('Aborted', 'AbortError')));
    }));
    const t0 = Date.now();
    const envoi = await envoyerSectionQuestionnaire(lent as unknown as typeof fetch, 'jeton-1', corps(), {}, 40);
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(envoi.result).toMatchObject({ ok: false, code: 'reseau' });
  });

  it('sans délai demandé, aucun signal d’abandon n’est posé (sections de texte inchangées)', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true, enregistrees: ['photo'] }), { status: 200 }));
    await envoyerSectionQuestionnaire(f as unknown as typeof fetch, 'jeton-1', corps(), {});
    expect((f.mock.calls[0] as unknown as [string, RequestInit])[1].signal).toBeUndefined();
  });

  it('le message photo est clair, avec une issue, dans les trois langues', () => {
    expect(messageErreurQuestionnaire('photo_non_envoyee', 'fr')).toBe('La photo n’a pas pu être envoyée. Vous pouvez continuer sans elle : votre conseiller vous la redemandera.');
    for (const l of ['en', 'ar'] as const) expect(messageErreurQuestionnaire('photo_non_envoyee', l)).not.toBe(messageErreurQuestionnaire('echec', l));
  });

  it('la page : 15 s maximum, message photo, « Photo ajoutée » seulement pour une photo gardée', () => {
    const page = readFileSync(fileURLToPath(new URL('../src/scripts/questionnaire/page.ts', import.meta.url)), 'utf-8');
    expect(page).toMatch(/DELAI_PHOTO_MS = 15_000/);
    expect(page).toMatch(/envoyerSectionQuestionnaire\(fetch, init\.token, body, init\.prefill, isPhotoSection\(section\) \? DELAI_PHOTO_MS : undefined\)/);
    expect(page).toContain("'photo_non_envoyee'");
    // choisie ≠ gardée : le récapitulatif lit `repondu` (posé seulement quand le serveur a gardé la photo)
    // (tour 1, lane PRO : une photo offerte sur deux écrans n'est résumée qu'une fois — `photoIci`).
    expect(page).toMatch(/for \(const p of photosDe\) if \(photoIci\(k, p\.section\)\) morceaux\.push\(COQUE\.photoChoisie/);
    expect(page).toContain('if (!isPhotoSection(section) || repondu[section] !== true) return false;');
    expect(page).not.toContain('[data-photo][data-ok="oui"]');
    // « Continuer quand même » : la photo non gardée quitte la file et la carte n'est plus cochée
    expect(page).toContain("removeAttribute('data-ok')");
  });
});

describe('CQSTW2 — écran de fin : devis_possible', () => {
  it('le serveur dit devis_possible:true ⇒ devisPossible, sinon absent', () => {
    expect(parseQuestionnairePostResponse(200, { ok: true, enregistrees: [], devis_possible: true }).devisPossible).toBe(true);
    expect(parseQuestionnairePostResponse(200, { ok: true, enregistrees: [], devis_possible: false }).devisPossible).toBeUndefined();
    expect(parseQuestionnairePostResponse(200, { ok: true, enregistrees: [] }).devisPossible).toBeUndefined();
  });
  it('la page montre le message devis (FR/EN/AR, sans chiffre) seulement quand devisPossible', () => {
    const src = lireSourceQuestionnaire();
    const bloc = src.slice(src.indexOf('id="q-done-devis"'), src.indexOf('</p>', src.indexOf('id="q-done-devis"')));
    expect(bloc).toContain('data-en=');
    expect(bloc).toContain('data-ar=');
    expect(bloc.replace(/class="[^"]*"/, '').replace('data-i18n', '')).not.toMatch(/\d/);
    expect(src).toContain("$('q-done-devis')?.classList.toggle('hidden', !devisPossible)");
    expect(src).toContain('On vous recontacte très vite');
  });
});

describe('CQSTW5 — lien expiré', () => {
  it('le proxy rend le marqueur expire sur un 404 amont', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ detail: 'Introuvable' }), { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    const req = new Request('https://taqinor.ma/api/questionnaire-repondre', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://taqinor.ma' },
      body: JSON.stringify({ token: 'tok-expire', section: 'contact', reponses: { ville: 'Rabat' } }),
    });
    const res = await POST({ request: req } as never);
    vi.unstubAllGlobals();
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.code).toBe('expire');
    const r = parseQuestionnairePostResponse(200, body);
    expect(r.code).toBe('expire');
    expect(messageErreurQuestionnaire(r.code, 'fr')).toContain('demandez-en un nouveau à votre conseiller');
    expect(messageErreurQuestionnaire(r.code, 'fr')).not.toContain('Réessayez');
  });
  it('une panne 500 amont reste un échec à réessayer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));
    const req = new Request('https://taqinor.ma/api/questionnaire-repondre', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://taqinor.ma' },
      body: JSON.stringify({ token: 'tok-500', section: 'contact', reponses: {} }),
    });
    const body = await (await POST({ request: req } as never)).json();
    vi.unstubAllGlobals();
    expect(body.code).toBe('echec');
  });
});
