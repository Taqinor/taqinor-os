// YTEST14 — "load" scenario: a realistic READ-heavy traffic mix.
// Weighted mix: login (rare, ~5%) + list devis (40%) + list clients (35%) +
// list leads (25%, ADCG73 : base peuplée). Gate is the PERCENTILE (p95/p99), never the average —
// see docs/testing.md "percentile, pas moyenne".
import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, login, authHeaders, PERCENTILE_THRESHOLDS } from './common.js';

export const options = {
  scenarios: {
    load: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 20 },
        { duration: '2m', target: 20 },
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: PERCENTILE_THRESHOLDS,
};

const LISTES = [
  ['leads', '/api/django/crm/leads/'],
  ['devis', '/api/django/ventes/devis/'],
  ['clients', '/api/django/crm/clients/'],
];

export function setup() {
  const token = login();
  // ENF12 — sans jeton, plus de passe « verte » vide : l'ancien `return` dans
  // default() mesurait 0 requête métier. Échec franc dès setup().
  if (!token) {
    throw new Error('Connexion k6 impossible (compte de charge absent ?)');
  }
  // ADCG73 — mesurer une base PEUPLÉE : la société du compte de charge doit avoir des leads.
  // 04/12/2026 — la garde couvre les TROIS listes mesurées : les clients semés n'appartenaient à
  // aucune société, 35 % du trafic mesurait une liste vide (52 octets) sans que rien ne le dise.
  for (const [nom, chemin] of LISTES) {
    const liste = http.get(`${BASE_URL}${chemin}`, authHeaders(token));
    if (liste.status !== 200 || !(liste.json('count') > 0)) {
      throw new Error(`Base vide pour le compte de charge (${nom} ${liste.status}) : seed_scale absent ?`);
    }
  }
  return { token };
}

export default function (data) {
  if (!data.token) {
    return; // login already flagged as a failed check in setup()
  }
  const headers = authHeaders(data.token);
  const roll = Math.random();

  if (roll < 0.40) {
    const r = http.get(`${BASE_URL}/api/django/ventes/devis/`, headers);
    check(r, { 'list devis 200': (res) => res.status === 200 });
  } else if (roll < 0.75) {
    const r = http.get(`${BASE_URL}/api/django/crm/clients/`, headers);
    check(r, { 'list clients 200': (res) => res.status === 200 });
  } else {
    const r = http.get(`${BASE_URL}/api/django/crm/leads/`, headers);
    check(r, { 'list leads 200': (res) => res.status === 200 });
  }

  sleep(1);
}
