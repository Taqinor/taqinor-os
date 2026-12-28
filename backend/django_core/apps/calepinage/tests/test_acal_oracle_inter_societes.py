"""ACAL298 — un id d'une autre société et un id absent : la MÊME réponse.

Constat C-ACAL-015 (C5, S3). Deux sociétés réelles en base de test, aucun
mock : pour chaque paire (id voisin, id absent), les deux réponses (400 ; 404
pour un id de sérialiseur, IdInconnu404Mixin) sont
octet-identiques hors l'id cité — même clé de champ, même texte, même code.

* ``devis`` / ``client`` au POST, ``responsable`` au PATCH : bornés par
  ``core.mixins.SameCompanyFKSerializerMixin.get_fields`` ;
* ``module_produit`` / ``onduleur_produit`` / ``optimiseur_produit`` de
  l'entrée électrique : validés par ``apps.stock.selectors.get_produit_scoped``
  AVANT toute écriture (``services/electrique.py:enregistrer_entree``).

Run :
    python manage.py test apps.calepinage.tests.test_acal_oracle_inter_societes -v2
"""
import re
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import transaction
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.calepinage.models import Calepinage
from apps.crm.models import Client, Lead
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    COMMERCIAL_PERMISSIONS, COMMERCIAL_RESP_PERMISSIONS, DIRECTEUR_PERMISSIONS, TECHNICIEN_PERMISSIONS)
from apps.stock.models import Produit
from apps.ventes.models import Devis, ShareLink
from authentication.models import Company

User = get_user_model()

URL = '/api/django/calepinage/calepinages/'
ABSENT = 999999


def _normalise(donnees, pk):
    """La réponse rendue comparable : l'id cité remplacé par « N ».

    L'enveloppe additive ``error`` (YAPIC3, ``core.exceptions``) porte un
    ``request_id`` tiré au hasard à CHAQUE requête : il est retiré avant la
    comparaison (le reste de l'enveloppe — code, message, champs — reste
    comparé octet pour octet).
    """
    donnees = dict(donnees)
    enveloppe = donnees.get('error')
    if isinstance(enveloppe, dict):
        donnees['error'] = {k: v for k, v in enveloppe.items()
                            if k != 'request_id'}
    return {cle: [str(m).replace(str(pk), 'N') for m in
                  (valeurs if isinstance(valeurs, list) else [valeurs])]
            for cle, valeurs in donnees.items()}


def _champs(donnees):
    """Les clés de champ du 400, hors l'enveloppe additive ``error``."""
    return [cle for cle in donnees if cle != 'error']


class OracleInterSocietesTest(TestCase):
    def setUp(self):
        self.societe = Company.objects.create(nom='ACAL298 Six',
                                              slug='acal298-six')
        self.voisine = Company.objects.create(nom='ACAL298 Deux',
                                              slug='acal298-deux')
        role = Role.objects.create(company=self.societe, nom='Directeur',
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        self.user = User.objects.create_user(
            username='acal298_admin', password='x', company=self.societe,
            role=role)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

        self.lead = Lead.objects.create(company=self.societe,
                                        nom='Toiture ACAL298')
        self.calepinage = Calepinage.objects.create(
            company=self.societe, lead_id=self.lead.pk, titre='Villa 298')

        self.client_voisin = Client.objects.create(company=self.voisine,
                                                   nom='Client voisin')
        self.devis_voisin = Devis.objects.create(
            company=self.voisine, client=self.client_voisin,
            reference='DEV-ACAL298-VOISIN')
        self.user_voisin = User.objects.create_user(
            username='acal298_voisin', password='x', company=self.voisine)
        self.produit_voisin = Produit.objects.create(
            company=self.voisine, nom='Module voisin', sku='ACAL298-MOD',
            prix_achat=Decimal('1'), prix_vente=Decimal('2'),
            quantite_stock=1)

    # ── utilitaires ─────────────────────────────────────────────────────
    def _paire(self, envoi, etranger, statut=400):
        r1 = envoi(etranger)
        r2 = envoi(ABSENT)
        self.assertEqual(r1.status_code, statut, r1.data)
        self.assertEqual(r2.status_code, statut, r2.data)
        self.assertEqual(_normalise(r1.data, etranger),
                         _normalise(r2.data, ABSENT))
        return r1

    def _instantane(self):
        c = Calepinage.objects.get(pk=self.calepinage.pk)
        return (c.devis_id, c.client_id, c.responsable_id,
                (c.resultat or {}).get('entree_electrique'))

    # ── sérialiseur : devis / client / responsable ─────────────────────
    def test_devis_etranger_et_absent_meme_reponse(self):
        # Réconciliation vague B : ACAL33 fait de ``lier_devis`` le SEUL
        # écrivain de ``Calepinage.devis`` — le champ est en LECTURE SEULE au
        # CRUD. Un devis d'une autre société et un devis absent reçoivent donc
        # la MÊME réponse : la création réussit, rien n'est lié, aucun 400
        # ne trahit l'existence du devis voisin. ACAL182 (un seul calepinage
        # ouvert par lead) : chaque envoi vise un lead encore libre.
        reponses = []
        for pk in (self.devis_voisin.pk, ABSENT):
            libre = Lead.objects.create(company=self.societe,
                                        nom=f'Lead libre {pk}')
            reponse = self.api.post(URL, {
                'titre': 'Nouveau', 'lead': libre.pk, 'devis': pk},
                format='json')
            self.assertEqual(reponse.status_code, 201, reponse.data)
            self.assertIsNone(reponse.data['devis'])
            self.assertIsNone(
                Calepinage.objects.get(pk=reponse.data['id']).devis_id)
            reponses.append(sorted(reponse.data))
        self.assertEqual(reponses[0], reponses[1])
        self.assertFalse(Calepinage.objects.filter(
            devis_id=self.devis_voisin.pk).exists())

    def test_client_etranger_et_absent_meme_reponse(self):
        r = self._paire(lambda pk: self.api.post(URL, {
            'titre': 'Nouveau', 'client': pk}, format='json'),
            self.client_voisin.pk, statut=404)
        self.assertEqual(_champs(r.data), ['client'])
        self.assertEqual(r.data['client'][0].code, 'does_not_exist')

    def test_responsable_etranger_et_absent_meme_reponse_au_patch(self):
        avant = self._instantane()
        r = self._paire(lambda pk: self.api.patch(
            f'{URL}{self.calepinage.pk}/', {'responsable': pk},
            format='json'), self.user_voisin.pk, statut=409)  # ENF45 a : mise à jour = 409
        self.assertEqual(_champs(r.data), ['responsable'])
        self.assertEqual(r.data['responsable'][0].code, 'does_not_exist')
        self.assertEqual(self._instantane(), avant)

    # ── entrée électrique : produits désignés ──────────────────────────
    def _entree(self, champ):
        return lambda pk: self.api.post(
            f'{URL}{self.calepinage.pk}/entree-electrique/', {champ: pk},
            format='json')

    def test_entree_electrique_produit_etranger_refuse_comme_absent(self):
        for champ in ('module_produit', 'onduleur_produit',
                      'optimiseur_produit'):
            with self.subTest(champ=champ):
                # ENF11 : id bien formé inconnu / d'une autre société = 404.
                r = self._paire(self._entree(champ), self.produit_voisin.pk,
                                statut=404)
                self.assertEqual(_champs(r.data), [champ])
                self.assertEqual(
                    _normalise(r.data, self.produit_voisin.pk)[champ],
                    ['Produit introuvable dans votre catalogue (#N).'])

    def test_entree_electrique_refus_n_ecrit_rien(self):
        avant = self._instantane()
        r = self.api.post(
            f'{URL}{self.calepinage.pk}/entree-electrique/',
            {'module_produit': self.produit_voisin.pk, 'dc_m': 42.0},
            format='json')
        self.assertEqual(r.status_code, 404, r.data)
        self.assertEqual(self._instantane(), avant)

    def test_entree_electrique_produit_de_la_societe_et_effacement_admis(self):
        mien = Produit.objects.create(
            company=self.societe, nom='Mon module', sku='ACAL298-MIEN',
            prix_achat=Decimal('1'), prix_vente=Decimal('2'),
            quantite_stock=1)
        from apps.calepinage.services.electrique import enregistrer_entree
        entree = enregistrer_entree(self.calepinage,
                                    {'module_produit': mien.pk})
        self.assertEqual(entree['module_produit'], mien.pk)
        entree = enregistrer_entree(self.calepinage, {'module_produit': None})
        self.assertIsNone(entree['module_produit'])
        entree = enregistrer_entree(self.calepinage, {'onduleur_produit': ''})
        self.assertEqual(entree['onduleur_produit'], '')

    # ── évaluation à chaud : mêmes produits désignés (ACAL615) ─────────
    def _a_chaud(self, champ):
        return lambda pk: self.api.post(
            f'{URL}{self.calepinage.pk}/evaluer-electrique/',
            {'entree_electrique': {champ: pk}}, format='json')

    def test_evaluer_electrique_produit_etranger_a_chaud_comme_absent(self):
        avant = self._instantane()
        for champ in ('module_produit', 'onduleur_produit',
                      'optimiseur_produit'):
            with self.subTest(champ=champ):
                r = self._paire(self._a_chaud(champ), self.produit_voisin.pk,
                                statut=404)
                self.assertEqual(_champs(r.data), [champ])
                # Le MÊME corps qu'``entree-electrique``.
                ref = self._entree(champ)(self.produit_voisin.pk)
                self.assertEqual(_normalise(r.data, self.produit_voisin.pk),
                                 _normalise(ref.data, self.produit_voisin.pk))
        r = self._a_chaud('onduleur_produit')('abc')
        self.assertEqual(r.status_code, 404, r.data)
        self.assertEqual(_champs(r.data), ['onduleur_produit'])
        self.assertEqual(self._instantane(), avant)

    # ── contrôle d'une chaîne sans dessin (ACAL627) ─────────────────────
    def _controle(self, **corps):
        base = {'module_produit': ABSENT, 'onduleur_produit': ABSENT,
                'nombre_modules': 22, 'temperature_min_c': -5.0,
                'temperature_max_c': 70.0}
        base.update(corps)
        base = {cle: v for cle, v in base.items() if v is not None}
        return self.api.post(f'{URL}controle-chaine/', base, format='json')

    def test_controle_chaine_temperature_absente_400_nommee(self):
        r = self._controle(temperature_min_c=None)
        self.assertEqual(r.status_code, 400, r.data)
        self.assertEqual(_champs(r.data), ['temperature_min_c'])

    def test_controle_chaine_produit_etranger_comme_absent(self):
        avant = self._instantane()
        r = self._paire(lambda pk: self._controle(module_produit=pk),
                        self.produit_voisin.pk, statut=404)
        self.assertEqual(_champs(r.data), ['module_produit'])
        self.assertEqual(self._instantane(), avant)


def _routes_a_objet(prefixe):
    """``(chemin avec « {pk} », méthodes)`` de chaque route à identifiant sous ``prefixe``,
    lues au routeur : une route ajoutée demain est jugée sans toucher à ce test."""
    from django.urls import get_resolver

    def feuilles(motifs, avant=''):
        for motif in motifs:
            chemin = avant + str(motif.pattern)
            if hasattr(motif, 'url_patterns'):
                yield from feuilles(motif.url_patterns, chemin)
            else:
                yield chemin, getattr(motif.callback, 'actions', None)
    for chemin, actions in feuilles(get_resolver().url_patterns):
        brut = chemin.replace('^', '').replace('$', '').replace('\\', '')
        if not actions or not brut.startswith(prefixe) or 'format' in brut or '(?P<pk>' not in brut:
            continue
        brut = re.sub(r'\(\?P<pk>[^)]*\)', '{pk}', brut)
        yield '/' + re.sub(r'\(\?P<\w+>[^)]*\)', '1', brut), sorted(m for m in actions if m != 'head')


class DeuxSocietesQuatreRolesTest(TestCase):
    """ACAL1254, essai (1) — aucun rôle de la société B n'atteint un calepinage, un lead ou un
    devis de la société A, par aucune route ni méthode : 404, ou le refus de droit que ce rôle
    reçoit aussi pour un dossier qui n'existe pas. Les listes de B n'en montrent aucun."""

    LISTES = ('/api/django/calepinage/calepinages/', '/api/django/crm/leads/', '/api/django/ventes/devis/')

    def setUp(self):
        self.a = Company.objects.create(nom='ACAL1254 A', slug='acal1254-a')
        self.b = Company.objects.create(nom='ACAL1254 B', slug='acal1254-b')
        lead = Lead.objects.create(company=self.a, nom='Lead 1254 A')
        client = Client.objects.create(company=self.a, nom='Client 1254 A')
        devis = Devis.objects.create(company=self.a, client=client, lead=lead, reference='DEV-ACAL1254-A')
        cal = Calepinage.objects.create(company=self.a, lead_id=lead.pk, devis=devis, titre='Villa 1254 A')
        self.objets = dict(zip(self.LISTES, (cal.pk, lead.pk, devis.pk)))

    def _api(self, societe, nom, permissions):
        role = Role.objects.create(company=societe, nom=nom, permissions=list(permissions))
        user = User.objects.create_user(username=f'acal1254_{societe.pk}_{role.pk}', password='x',
                                        company=societe, role=role)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def test_aucun_role_de_b_n_atteint_un_dossier_de_a(self):
        # Témoin : par ces mêmes chemins, le Directeur de A ouvre bien ses trois dossiers.
        chez_lui = self._api(self.a, 'Directeur', DIRECTEUR_PERMISSIONS)
        for liste, pk in self.objets.items():
            self.assertEqual(self._statut(chez_lui, 'get', liste + '{pk}/', pk), 200, liste)
        ecarts, joues = [], 0
        for nom, permissions in (('Directeur', DIRECTEUR_PERMISSIONS), ('Commercial', COMMERCIAL_PERMISSIONS),
                                 ('Commercial responsable', COMMERCIAL_RESP_PERMISSIONS),
                                 ('Technicien', TECHNICIEN_PERMISSIONS)):
            api = self._api(self.b, nom, permissions)
            for liste, pk in self.objets.items():
                servie = api.get(liste)
                if servie.status_code == 200:
                    self.assertEqual(servie.data['count'] if 'count' in servie.data else len(servie.data), 0, liste)
                else:
                    self.assertEqual((nom, servie.status_code), ('Technicien', 403), liste)
                for chemin, methodes in _routes_a_objet(liste[1:]):
                    self.assertIn('{pk}', chemin)
                    for methode in methodes:
                        joues += 1
                        vu = self._statut(api, methode, chemin, pk)
                        # Un refus autre que 404 n'est admis que s'il ne dit rien du dossier de A.
                        if vu != 404 and (vu != 403 or self._statut(api, methode, chemin, ABSENT) != 403):
                            ecarts.append((nom, methode, chemin, vu))
        self.assertEqual(ecarts, [])
        self.assertGreater(joues, 1000)  # la liste des routes n'est jamais vide par accident

    def test_le_lien_de_partage_de_a_se_lit_par_son_seul_jeton(self):
        """Sans compte comme avec un compte de B : la même proposition ; un jeton voisin ⇒ 404."""
        devis_id = self.objets[self.LISTES[2]]
        lignes = Devis.objects.get(pk=devis_id).lignes
        for nom, quantite in (('Panneau 550W', 10), ('Onduleur réseau 5kW Monophasé', 1)):
            produit = Produit.objects.create(company=self.a, nom=nom, sku=f'ACAL1254-{quantite}', quantite_stock=50,
                                             prix_achat=Decimal('1'), prix_vente=Decimal('1000'))
            lignes.create(produit=produit, designation=nom, quantite=Decimal(quantite), prix_unitaire=Decimal('1000'))
        Devis.objects.filter(pk=devis_id).update(statut='envoye')
        lien = ShareLink.objects.create(company=self.a, devis_id=devis_id)
        url = '/api/django/public/proposal/{}/data/'
        for api in (APIClient(), self._api(self.b, 'Directeur', DIRECTEUR_PERMISSIONS)):
            servie = api.get(url.format(lien.token))
            self.assertEqual(servie.status_code, 200, servie.data)
            self.assertIn('DEV-ACAL1254-A', str(servie.data))
            self.assertEqual(api.get(url.format(f'{lien.token}x')).status_code, 404)

    @staticmethod
    def _statut(api, methode, chemin, pk):
        with transaction.atomic():
            statut = getattr(api, methode)(chemin.format(pk=pk), {}, format='json').status_code
            transaction.set_rollback(True)
        return statut
