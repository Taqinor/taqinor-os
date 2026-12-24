"""API du dossier contractuel — portée, droits, refus, personnalisation,
formes servies (contract_samples/dossier_contractuel.json et
acte_contractuel.json).

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.documents.tests.test_contrats_api"
"""
import base64
import json
from datetime import date
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase, tag
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.documents.contrats import contenu as K
from apps.documents.contrats import liens as L
from apps.documents.contrats import services as S
from apps.documents.contrats import types as T
from apps.documents.models import ActeContractuel
from apps.documents.tests.test_contrats_dossier import (
    SIG, Vente, charger_echantillon, cles, texte_pdf,
)
from apps.installations.models import Installation
from apps.roles.models import Role

User = get_user_model()


def selectors_acte_public(acte_id):
    from apps.documents.contrats import selectors
    return selectors.acte_du_lien_public(acte_id)


def jeton_de(lien):
    """Le jeton que porte le lien de la page publique d'un acte."""
    return lien.rstrip('/').rsplit('/', 1)[1]


DOSSIER = '/api/django/documents/chantiers/{}/contrats/'
ACTE = '/api/django/documents/actes/{}/'


def api(user):
    a = APIClient()
    a.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return a


#: Clés servies au-delà de l'échantillon : aucune (la liste reste vide ; une
#: entrée ici serait un écart au contrat d'API à faire valider).
ECARTS_ADMIS = set()


class ApiContratsTests(TestCase):
    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)

    def _detail(self, acte, **params):
        r = self.api.get(ACTE.format(acte.pk), params)
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        return r.data

    def _patch(self, acte, surcharges, langue=None, client=None):
        corps = {'surcharges': surcharges}
        if langue:
            corps['langue'] = langue
        return (client or self.api).patch(ACTE.format(acte.pk), corps,
                                          format='json')

    # ── Portée et droits ────────────────────────────────────────────────

    def test_autre_societe_404(self):
        autre = Vente(self)
        for url in (DOSSIER.format(autre.chantier.pk),
                    ACTE.format(autre.acte(T.CONTRAT).pk),
                    ACTE.format(autre.acte(T.CONTRAT).pk) + 'pdf/'):
            with self.subTest(url=url):
                self.assertEqual(self.api.get(url).status_code, 404)
        r = self._patch(autre.acte(T.CONTRAT), {'titre': 'X'})
        self.assertEqual(r.status_code, 404)
        r = self.api.post(ACTE.format(autre.acte(T.CONTRAT).pk) + 'emettre/')
        self.assertEqual(r.status_code, 404)
        self.assertEqual(autre.acte(T.CONTRAT).statut, T.BROUILLON)

    GESTES = ('emettre/', 'rouvrir/', 'regenerer/', 'signer/',
              'marquer-signe/', 'modele/', 'whatsapp/')

    def test_id_invisible_404_avant_permission(self):
        """Garde de classe : l'acte est résolu avant le 403 (modèle réservé
        au Directeur) — un acte d'une autre société répond 404 à l'écriture."""
        acte = Vente(self).acte(T.CONTRAT)
        for geste in self.GESTES:
            with self.subTest(geste=geste):
                self.assertEqual(
                    self.api.post(ACTE.format(acte.pk) + geste).status_code,
                    404)

    def test_verbe_non_servi_405_quel_que_soit_l_id(self):
        """Règle du fuzz de l'API (« unsupported method ») : un verbe que la
        route ne sert pas répond 405 — même réponse pour un acte à soi, celui
        d'une autre société et un id inconnu (rien ne fuit). Le modèle,
        réservé au Directeur, refuse d'abord le rôle : 403 au responsable,
        405 au Directeur, là encore quel que soit l'id."""
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        role = Role.objects.create(company=self.v.company, nom='Directeur',
                                   est_systeme=True,
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        directeur = api(User.objects.create_user(
            username=f'ctr-dir-v-{self.v.company.pk}', password='x',
            company=self.v.company, role=role))
        for pk in (self.v.acte(T.CONTRAT).pk,
                   Vente(self).acte(T.CONTRAT).pk, 0):
            for suite, verbes in (
                    [('', ('post', 'put', 'delete')),
                     ('pdf/', ('post', 'put', 'patch', 'delete'))]
                    + [(g, ('get', 'put', 'patch', 'delete'))
                       for g in self.GESTES]):
                for verbe in verbes:
                    with self.subTest(pk=pk, suite=suite, verbe=verbe):
                        url = ACTE.format(pk) + suite
                        if suite == 'modele/':
                            self.assertEqual(
                                getattr(self.api, verbe)(url).status_code, 403)
                        client = directeur if suite == 'modele/' else self.api
                        self.assertEqual(
                            getattr(client, verbe)(url).status_code, 405)

    def test_chantier_annule_409_a_chaque_verbe_servi(self):
        """Chantier annulé : 409 ``chantier_annule`` sur le dossier et sur
        chaque route d'acte, lectures et écritures, avant le 403."""
        acte = self.v.acte(T.CONTRAT)
        Installation.objects.filter(pk=self.v.chantier.pk).update(annule=True)
        sondes = [('get', DOSSIER.format(self.v.chantier.pk))] + [
            ('get', ACTE.format(acte.pk) + s) for s in ('', 'pdf/')] + [
            ('patch', ACTE.format(acte.pk))] + [
            ('post', ACTE.format(acte.pk) + g) for g in self.GESTES]
        for verbe, url in sondes:
            with self.subTest(verbe=verbe, url=url):
                r = getattr(self.api, verbe)(url)
                self.assertEqual((r.status_code, r.data['code']),
                                 (409, T.CODE_CHANTIER_ANNULE))
                self.assertEqual(r.data['detail'], 'Chantier annulé')

    def test_role_lecture_seule_ne_peut_pas_ecrire(self):
        role = Role.objects.create(company=self.v.company, nom='Lecture',
                                   permissions=['installation_voir'])
        lecteur = User.objects.create_user(
            username=f'ctr-lect-{self.v.company.pk}', password='x',
            company=self.v.company, role=role)
        a = api(lecteur)
        acte = self.v.acte(T.CONTRAT)
        r = a.get(DOSSIER.format(self.v.chantier.pk))
        self.assertEqual(r.status_code, 200)
        # S11 : les peut_* disent la vérité — aucun geste proposé.
        gestes = ('peut_modifier', 'peut_emettre', 'peut_signer',
                  'peut_rouvrir', 'peut_envoyer')
        self.assertFalse(any(x[g] for x in r.data['actes'] for g in gestes))
        r = a.get(ACTE.format(acte.pk))
        # D-ACAL-165 : sans le droit des prix, aucun rendu d'acte à montants.
        self.assertEqual(r.status_code, 403)
        self.assertNotIn('contenu', r.data)
        moi = self._detail(acte)
        self.assertTrue(moi['peut_modifier'] and moi['peut_emettre'])
        self.assertFalse(moi['peut_enregistrer_modele'])
        self.assertEqual(self._patch(acte, {'titre': 'X'}, client=a)
                         .status_code, 403)
        for geste in ('emettre/', 'rouvrir/', 'modele/', 'whatsapp/'):
            with self.subTest(geste=geste):
                self.assertEqual(
                    a.post(ACTE.format(acte.pk) + geste).status_code, 403)
        self.assertEqual(self.v.acte(T.CONTRAT).surcharges, {})

    # ── Remise au client par WhatsApp (lien public) ─────────────────────

    def test_jeton_du_lien_public_un_acte_une_langue(self):
        """Le jeton nomme un acte et une langue, ne se fabrique pas, expire ;
        un brouillon ne se sert pas (404 neutre), même avec un jeton vrai."""
        acte = self.v.acte(T.CONTRAT)
        autre = Vente(self).acte(T.CONTRAT)
        for langue in T.LANGUES:
            with self.subTest(langue=langue):
                self.assertEqual(L.lire_jeton(L.jeton_public(acte, langue)),
                                 (acte.pk, langue))
        jeton = L.jeton_public(acte)
        self.assertNotIn(':', jeton)
        self.assertNotIn('/', jeton)
        # Le corps d'un autre acte sous la signature de celui-ci : refusé.
        greffe = '.'.join([L.jeton_public(autre).split('.')[0]]
                          + jeton.split('.')[1:])
        for faux in ('', None, 'abc', 'a.b.c', greffe, jeton + 'x'):
            with self.subTest(faux=faux):
                self.assertIsNone(L.lire_jeton(faux))
        with mock.patch.object(L, '_AGE_MAX_S', -1):
            self.assertIsNone(L.lire_jeton(jeton))
        self.assertEqual(acte.statut, T.BROUILLON)
        self.assertIsNone(selectors_acte_public(acte.pk))
        for j in (jeton, greffe, 'abc'):
            with self.subTest(jeton=j):
                r = APIClient().get(L.CHEMIN_PUBLIC.format(jeton=j))
                self.assertEqual(r.status_code, 404)
                self.assertEqual(r['X-Robots-Tag'],
                                 'noindex, nofollow, noarchive')
                self.assertEqual(r['Cache-Control'], 'private, no-store')

    def test_whatsapp_refuse_un_brouillon_et_un_client_sans_numero(self):
        acte = self.v.acte(T.CONTRAT)
        url = ACTE.format(acte.pk) + 'whatsapp/'
        self.assertFalse(self._detail(acte)['peut_envoyer'])
        r = self.api.post(url)
        self.assertEqual((r.status_code, r.data['code']), (409, T.CODE_ETAT))
        r = self.api.post(url, {'langue': 'xx'}, format='json')
        self.assertEqual((r.status_code, r.data['code']),
                         (400, T.CODE_CONTENU_INVALIDE))
        # Émis sans passer par le rendu : seule la règle d'envoi est jouée.
        ActeContractuel.objects.filter(pk=acte.pk).update(
            statut=T.EMIS, contenu=K.contenu_de(acte, 'fr'))
        self.assertTrue(self._detail(acte)['peut_envoyer'])
        type(self.v.client).objects.filter(pk=self.v.client.pk).update(
            telephone='')
        r = self.api.post(url)
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_SANS_TELEPHONE))
        self.assertFalse(self.v.chantier.activites.filter(
            body__contains='Lien WhatsApp').exists())

    def test_whatsapp_exige_le_droit_d_ecrire_les_actes(self):
        """Un rôle qui écrit ailleurs (interventions) sans le droit de
        la grille des chantiers ne remet pas un acte, même émis : le
        drapeau servi et la route disent la même chose."""
        acte = self.v.acte(T.CONTRAT)
        ActeContractuel.objects.filter(pk=acte.pk).update(
            statut=T.EMIS, contenu=K.contenu_de(acte, 'fr'))
        role = Role.objects.create(
            company=self.v.company, nom='Technicien',
            permissions=['installation_voir', 'intervention_gerer'])
        technicien = User.objects.create_user(
            username=f'ctr-tech-{self.v.company.pk}', password='x',
            company=self.v.company, role=role)
        a = api(technicien)
        r = a.get(DOSSIER.format(self.v.chantier.pk))
        self.assertEqual(r.status_code, 200)
        self.assertFalse(any(x['peut_envoyer'] for x in r.data['actes']))
        self.assertEqual(
            a.post(ACTE.format(acte.pk) + 'whatsapp/').status_code, 403)
        self.assertTrue(self._detail(acte)['peut_envoyer'])
        self.assertFalse(self.v.chantier.activites.filter(
            body__contains='Lien WhatsApp').exists())

    FAUX_PDF = b'%PDF-1.4 acte temoin'

    def _lien_public(self, acte, langue=None):
        """Prépare l'envoi : la réponse du geste et le chemin public du PDF
        que lit la page du lien (même jeton)."""
        r = self.api.post(ACTE.format(acte.pk) + 'whatsapp/',
                          {'langue': langue} if langue else {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return r, L.CHEMIN_PUBLIC.format(jeton=jeton_de(r.data['url']))

    def test_whatsapp_prepare_le_message_sans_rien_envoyer(self):
        """Acte émis : le geste rend le numéro, le message et son lien, écrit
        une ligne à l'historique du chantier, et ne rend aucun PDF."""
        from apps.ventes.utils.whatsapp import marque_societe
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        with mock.patch('apps.documents.contrats.rendu.pdf_de') as rendu:
            r, chemin = self._lien_public(acte)
            ar, chemin_ar = self._lien_public(acte, 'ar')
        rendu.assert_not_called()
        self.assertEqual(set(r.data), set(charger_echantillon(
            'acte_contractuel.json')['exemple_whatsapp']))
        # Le lien du message est la page publique de l'acte, absolue.
        self.assertTrue(r.data['url'].startswith('http'), r.data['url'])
        self.assertTrue(r.data['url'].endswith(
            L.CHEMIN_PAGE.format(jeton=jeton_de(r.data['url']))))
        self.assertNotIn('/api/', r.data['url'])
        self.assertIs(r.data['signable'], True)
        self.assertIn('à lire et à signer en ligne', r.data['message'])
        self.assertEqual(r.data['phone'], '+212611223344')
        self.assertTrue(r.data['wa_url'].startswith(
            'https://wa.me/212611223344?text='), r.data['wa_url'])
        marque = marque_societe(self.v.company)
        self.assertTrue(marque)
        for attendu in ('Bonjour Youssef EXEMPLE,', acte.reference,
                        "Contrat d'installation", r.data['url'], '30 jours',
                        marque):
            with self.subTest(attendu=attendu):
                self.assertIn(attendu, r.data['message'])
        # Arabe : le message et le lien suivent la langue demandée.
        self.assertIn('السلام عليكم', ar.data['message'])
        self.assertIn(acte.reference, ar.data['message'])
        self.assertIn(ar.data['url'], ar.data['message'])
        for lien, langue in ((chemin, 'fr'), (chemin_ar, 'ar')):
            with self.subTest(langue=langue):
                self.assertEqual(
                    L.lire_jeton(lien.rstrip('/').rsplit('/', 1)[1]),
                    (acte.pk, langue))
        notes = list(self.v.chantier.activites.filter(
            body__contains='Lien WhatsApp préparé'))
        self.assertEqual(len(notes), 2)
        for note in notes:
            self.assertIn(acte.reference, note.body)
            self.assertEqual(note.user_id, self.v.user.pk)

    def test_lien_public_sert_le_pdf_sans_compte_et_sans_rien_ecrire(self):
        """Le lien sert le contenu figé, sans compte, dans la langue du lien,
        sans rien écrire en base ni rien déposer en GED — là où la route
        authentifiée range le PDF manquant. Rendu remplacé (palier de chaque
        fusion) : le vrai PDF est joué par ``ApiContratsPdfTests``."""
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        anonyme = APIClient()
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=self.FAUX_PDF) as rendu, \
                mock.patch.object(S, '_deposer_langue') as depot:
            _r, chemin = self._lien_public(acte)
            _ar, chemin_ar = self._lien_public(acte, 'ar')
            with CaptureQueriesContext(connection) as requetes:
                p = anonyme.get(chemin)
            self.assertEqual(p.status_code, 200)
            self.assertEqual(p.content, self.FAUX_PDF)
            self.assertEqual(p['Content-Type'], 'application/pdf')
            self.assertEqual(p['Content-Disposition'],
                             f'inline; filename="{acte.reference}.pdf"')
            self.assertEqual(p['X-Robots-Tag'], 'noindex, nofollow, noarchive')
            self.assertEqual(p['Cache-Control'], 'private, no-store')
            self.assertEqual(p['X-Content-Type-Options'], 'nosniff')
            rendu.assert_called_once_with(acte.contenu)
            self.assertEqual(
                [q['sql'] for q in requetes
                 if q['sql'].lstrip().upper().startswith(
                     ('INSERT', 'UPDATE', 'DELETE'))], [])
            p_ar = anonyme.get(chemin_ar)
            self.assertEqual(p_ar.status_code, 200)
            self.assertEqual(p_ar['Content-Disposition'],
                             f'inline; filename="{acte.reference}-ar.pdf"')
            rendu.assert_called_with(acte.contenu_ar)
            depot.assert_not_called()
            self.assertEqual(self.api.get(
                ACTE.format(acte.pk) + 'pdf/').status_code, 200)
            depot.assert_called_once()

    def _ranger_comme_avant(self, acte, langues=('fr', 'ar')):
        """Range en GED un PDF de ``acte`` marqué comme un dépôt d'avant le
        niveau de rendu (aucune clé ``niveau_rendu``)."""
        for langue in langues:
            contenu = acte.contenu_ar if langue == 'ar' else acte.contenu
            self.assertEqual(S._deposer_langue(
                acte, langue, contenu, b'%PDF-1.4 rendu d avant'), [])
            document = S.document_ged(acte, langue)
            self.assertTrue(S.document_a_jour(document, acte, contenu))
            marque = {k: v for k, v in document.custom_data.items()
                      if k != 'niveau_rendu'}
            type(document).objects.filter(pk=document.pk).update(
                custom_data=marque)
            self.assertFalse(S.document_a_jour(
                S.document_ged(acte, langue), acte, contenu))

    def test_pdf_range_avec_un_rendu_d_avant_est_refait(self):
        """Fondateur, 04/12/2026 — le RENDU change (cadre de la société
        rempli seul) sans que le contenu figé bouge. Le PDF rangé avec le
        rendu d'avant n'est plus servi : le lien public le re-rend sans rien
        écrire, la route authentifiée le refait et le range ; le contenu
        figé, son empreinte et le statut ne bougent pas. Rendu remplacé
        (palier de chaque fusion)."""
        from apps.documents.contrats.rendu import NIVEAU_RENDU
        acte = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        self._ranger_comme_avant(acte, ('fr',))
        fige = (acte.statut, acte.version, S.empreinte(acte.contenu))
        _r, chemin = self._lien_public(acte)
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=self.FAUX_PDF) as rendu:
            with CaptureQueriesContext(connection) as requetes:
                p = APIClient().get(chemin)
            self.assertEqual((p.status_code, p.content), (200, self.FAUX_PDF))
            self.assertEqual(
                [q['sql'] for q in requetes
                 if q['sql'].lstrip().upper().startswith(
                     ('INSERT', 'UPDATE', 'DELETE'))], [])
            self.assertFalse(S.document_a_jour(
                S.document_ged(acte), acte, acte.contenu))
            r = self.api.get(ACTE.format(acte.pk) + 'pdf/')
            self.assertEqual((r.status_code, r.content), (200, self.FAUX_PDF))
            self.assertEqual(rendu.call_count, 2)
        document = S.document_ged(acte)
        self.assertEqual(document.custom_data['niveau_rendu'], NIVEAU_RENDU)
        self.assertTrue(S.document_a_jour(document, acte, acte.contenu))
        # Rangé au niveau en vigueur : servi tel quel, sans nouveau rendu.
        with mock.patch('apps.documents.contrats.rendu.pdf_de') as rendu:
            self.assertEqual(self.api.get(
                ACTE.format(acte.pk) + 'pdf/').content, self.FAUX_PDF)
            self.assertEqual(APIClient().get(chemin).content, self.FAUX_PDF)
        rendu.assert_not_called()
        frais = self.v.acte(T.CONTRAT)
        self.assertEqual(
            (frais.statut, frais.version, S.empreinte(frais.contenu)), fige)

    def test_commande_du_deploiement_refait_les_pdf_ranges_perimes(self):
        """``rafraichir_pdfs_actes`` (lancée à chaque déploiement) refait le
        PDF rangé de chaque acte émis ou signé qui n'est plus au niveau du
        rendu — ou qui manque —, dans les deux langues, une seule fois ; un
        brouillon jamais ; une panne du rendu est comptée, sans rien
        arrêter."""
        import io

        from django.core.management import call_command

        def lancer(**options):
            sortie = io.StringIO()
            call_command('rafraichir_pdfs_actes', stdout=sortie, **options)
            return sortie.getvalue().strip()

        signe = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        emis = figer(self.v.acte(T.RECEPTION), T.EMIS)
        self._ranger_comme_avant(signe)
        chemin = 'apps.documents.contrats.rendu.pdf_de'
        with mock.patch(chemin, side_effect=RuntimeError('rendu en panne')):
            self.assertEqual(lancer(), '0 PDF refait(s), 4 en échec.')
        with mock.patch(chemin, return_value=self.FAUX_PDF) as rendu:
            self.assertEqual(lancer(company=self.v.company.pk + 1000),
                             '0 PDF refait(s), 0 en échec.')
            rendu.assert_not_called()
            self.assertEqual(lancer(), '4 PDF refait(s), 0 en échec.')
            self.assertEqual(rendu.call_count, 4)
            rendu.reset_mock()
            self.assertEqual(lancer(), '0 PDF refait(s), 0 en échec.')
            rendu.assert_not_called()
        for acte, langue in ((signe, 'fr'), (signe, 'ar'),
                             (emis, 'fr'), (emis, 'ar')):
            with self.subTest(acte=acte.type, langue=langue):
                contenu = acte.contenu_ar if langue == 'ar' else acte.contenu
                self.assertTrue(S.document_a_jour(
                    S.document_ged(acte, langue), acte, contenu))
        self.assertIsNone(S.document_ged(self.v.acte(T.CLOTURE)))

    def test_lien_public_ne_montre_plus_rien_hors_acte_emis_ou_signe(self):
        """Le même 404 neutre : lien expiré, acte inexistant, rouvert, annulé,
        chantier annulé. L'acte signé, lui, reste servi par le même lien."""
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        actes = ActeContractuel.objects.filter(pk=acte.pk)
        anonyme = APIClient()
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=self.FAUX_PDF):
            _r, lien = self._lien_public(acte)
            self.assertEqual(anonyme.get(lien).status_code, 200)
            with mock.patch.object(L, '_AGE_MAX_S', -1):
                p = anonyme.get(lien)
            self.assertEqual(p.status_code, 404)
            self.assertNotIn(acte.reference, p.content.decode())
            fantome = L.jeton_public(mock.Mock(pk=acte.pk + 10 ** 6))
            self.assertEqual(anonyme.get(
                L.CHEMIN_PUBLIC.format(jeton=fantome)).status_code, 404)
            actes.update(statut=T.BROUILLON)
            self.assertEqual(anonyme.get(lien).status_code, 404)
            actes.update(statut=T.SIGNE)
            self.assertTrue(self._detail(acte)['peut_envoyer'])
            self.assertEqual(anonyme.get(lien).status_code, 200)
            actes.update(statut=T.ANNULE)
            self.assertEqual(anonyme.get(lien).status_code, 404)
            self.assertFalse(self._detail(acte)['peut_envoyer'])
            refus = self.api.post(ACTE.format(acte.pk) + 'whatsapp/')
            self.assertEqual((refus.status_code, refus.data['code']),
                             (409, T.CODE_ETAT))
            self.assertIn('annulé', refus.data['detail'])
            self.assertNotIn('PROJET', refus.data['detail'])
            actes.update(statut=T.SIGNE)
            self.assertEqual(anonyme.get(lien).status_code, 200)
            Installation.objects.filter(pk=self.v.chantier.pk).update(
                annule=True)
            self.assertEqual(anonyme.get(lien).status_code, 404)

    # ── Signature à distance (page publique du lien) ────────────────────

    AGENT = 'Mozilla/5.0 (Linux; Android 14) telephone-du-client'

    def _etat(self, jeton):
        return APIClient().get(L.CHEMIN_PUBLIC.format(jeton=jeton) + 'etat/')

    def _corps(self, jeton, **surcharges):
        """Ce que la page envoie : nom tapé, signature tracée, case cochée,
        et l'empreinte que ``etat/`` vient de lui servir."""
        return {'signataire_nom': 'Youssef EXEMPLE', 'signature_client': SIG,
                'consentement': True,
                'empreinte': self._etat(jeton).data['empreinte'],
                **surcharges}

    def _signer(self, jeton, corps):
        return APIClient().post(
            L.CHEMIN_PUBLIC.format(jeton=jeton) + 'signer/', corps,
            format='json', HTTP_USER_AGENT=self.AGENT)

    @staticmethod
    def _png_annonce(largeur, hauteur):
        """Un tracé de quelques octets dont l'en-tête PNG annonce ces
        dimensions."""
        entete = (b'\x89PNG\r\n\x1a\n' + (13).to_bytes(4, 'big') + b'IHDR'
                  + largeur.to_bytes(4, 'big') + hauteur.to_bytes(4, 'big')
                  + b'\x08\x06\x00\x00\x00')
        return 'data:image/png;base64,' + base64.b64encode(entete).decode()

    def _ecritures(self, requetes):
        return [q['sql'] for q in requetes
                if q['sql'].lstrip().upper().startswith(
                    ('INSERT', 'UPDATE', 'DELETE'))]

    def test_etat_public_la_forme_du_contrat_sans_rien_ecrire(self):
        """``etat/`` sert la forme de l'échantillon, dans la langue du lien,
        lue du contenu figé, sans compte et sans une seule écriture."""
        from apps.documents.contrats.rendu.libelles import libelle
        exemple = charger_echantillon('acte_public.json')['exemple']
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        lignes = self.v.chantier.activites.count()
        with mock.patch('apps.documents.contrats.rendu.pdf_de') as rendu:
            for langue, contenu in (('fr', acte.contenu),
                                    ('ar', acte.contenu_ar)):
                with self.subTest(langue=langue):
                    jeton = L.jeton_public(acte, langue)
                    with CaptureQueriesContext(connection) as requetes:
                        r = self._etat(jeton)
                    self.assertEqual(r.status_code, 200, r.data)
                    self.assertEqual(self._ecritures(requetes), [])
                    self.assertEqual(set(r.data), set(exemple))
                    self.assertEqual(r.data, {
                        'type': T.CONTRAT,
                        'titre': libelle('h1_contrat', langue),
                        'reference': acte.reference, 'version': 1,
                        'langue': langue, 'statut': T.EMIS,
                        'societe': contenu['societe']['nom_court'],
                        'client': 'Youssef EXEMPLE', 'signable': True,
                        'empreinte': S.empreinte(contenu), 'signe_le': None,
                        'signataire_nom': '', 'mode_signature': ''})
                    self.assertEqual(r['X-Robots-Tag'],
                                     'noindex, nofollow, noarchive')
                    self.assertEqual(r['Cache-Control'], 'private, no-store')
        rendu.assert_not_called()
        self.assertNotEqual(S.empreinte(acte.contenu),
                            S.empreinte(acte.contenu_ar))
        self.assertEqual(self.v.chantier.activites.count(), lignes)

    def test_etat_public_signable_trois_actes_jamais_le_quitus(self):
        """Décision du fondateur (04/12/2026) : le contrat, la livraison et
        la réception se signent depuis le lien ; le quitus se remet. Un acte
        déjà signé ne se signe plus, et le message WhatsApp suit."""
        cas = ((T.CONTRAT, ''), (T.LIVRAISON, T.RESTE_A_REGLER),
               (T.RECEPTION, ''), (T.CLOTURE, ''))
        for type_acte, variante in cas:
            with self.subTest(acte=type_acte):
                acte = figer(self.v.acte(type_acte, variante), T.EMIS)
                signable = type_acte != T.CLOTURE
                r = self._etat(L.jeton_public(acte))
                self.assertEqual((r.status_code, r.data['signable']),
                                 (200, signable))
                envoi, _chemin = self._lien_public(acte)
                self.assertIs(envoi.data['signable'], signable)
                self.assertEqual(
                    'à lire et à signer en ligne' in envoi.data['message'],
                    signable)
                self.assertEqual(
                    'pensez à enregistrer' in envoi.data['message'],
                    not signable)
        signe = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        r = self._etat(L.jeton_public(signe))
        self.assertEqual(
            (r.data['statut'], r.data['signable'], r.data['mode_signature'],
             r.data['signataire_nom'], r.data['empreinte']),
            (T.SIGNE, False, 'papier', 'Youssef EXEMPLE', 'a' * 64))
        self.assertIsNotNone(r.data['signe_le'])
        envoi, _chemin = self._lien_public(signe)
        self.assertIs(envoi.data['signable'], False)
        self.assertIn('pensez à enregistrer', envoi.data['message'])

    def test_signer_a_distance_pose_la_preuve_et_trace_au_chantier(self):
        """Le client signe depuis le lien : l'acte est signé « à distance »
        par la même fonction que sur place — signature portée sur les deux
        contenus, les deux PDF re-déposés, preuve complète (empreintes, IP,
        appareil, lecture, consentement, aucun compte), une ligne à
        l'historique. L'écran de l'ERP le montre."""
        echantillon = charger_echantillon('acte_public.json')
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        sha, sha_ar = S.empreinte(acte.contenu), S.empreinte(acte.contenu_ar)
        jeton = L.jeton_public(acte)
        corps = self._corps(jeton)
        self.assertEqual(set(corps), set(echantillon['corps_signer']))
        self.assertEqual(corps['empreinte'], sha)
        avant = timezone.now()
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=self.FAUX_PDF) as rendu, \
                mock.patch.object(S, '_deposer_langue',
                                  return_value=[]) as depot:
            r = self._signer(jeton, corps)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data), set(echantillon['exemple_signe']))
        self.assertEqual(
            (r.data['statut'], r.data['signable'], r.data['mode_signature'],
             r.data['signataire_nom'], r.data['empreinte']),
            (T.SIGNE, False, T.MODE_DISTANCE, 'Youssef EXEMPLE', sha))
        signe = self.v.acte(T.CONTRAT)
        self.assertEqual(
            (signe.statut, signe.mode_signature, signe.signataire_nom,
             signe.signature_client),
            (T.SIGNE, 'distance', 'Youssef EXEMPLE', SIG))
        self.assertGreaterEqual(signe.signe_le, avant)
        # La signature est portée sur le français ET sur l'arabe.
        attendue = {'image': SIG, 'nom': 'Youssef EXEMPLE',
                    'signe_le': timezone.localdate().isoformat(),
                    'preuve': f' · signé à distance · empreinte {sha[:16]}'}
        for contenu in (signe.contenu, signe.contenu_ar):
            self.assertEqual(contenu['signatures']['client'], attendue)
        self.assertEqual([a.args[1] for a in depot.call_args_list],
                         ['fr', 'ar'])
        self.assertEqual([a.args[0] for a in rendu.call_args_list],
                         [signe.contenu, signe.contenu_ar])
        preuve = dict(signe.preuve)
        self.assertTrue(preuve.pop('enregistre_le'))
        self.assertEqual(preuve, {
            'empreinte_sha256': sha, 'empreinte_sha256_ar': sha_ar,
            'ip': '127.0.0.1', 'agent': self.AGENT, 'utilisateur_id': None,
            'mode': 'distance', 'langue_lue': 'fr', 'empreinte_lue': sha,
            'consentement': True})
        # Une ligne à l'historique du chantier, sans auteur (aucun compte).
        note = self.v.chantier.activites.get(
            body__contains='signé à distance')
        self.assertIsNone(note.user_id)
        for attendu in (acte.reference, 'Youssef EXEMPLE', 'WhatsApp',
                        'version 1'):
            self.assertIn(attendu, note.body)
        # L'ERP : le détail et le dossier disent qui, quand, comment.
        detail = self._detail(acte)
        ligne = next(a for a in self.api.get(DOSSIER.format(
            self.v.chantier.pk)).data['actes'] if a['id'] == acte.pk)
        for servi in (detail, ligne):
            self.assertEqual(
                (servi['statut'], servi['mode_signature'],
                 servi['signataire_nom'], servi['peut_signer']),
                (T.SIGNE, 'distance', 'Youssef EXEMPLE', False))
            self.assertEqual(servi['signe_le'], r.data['signe_le'])
        # Le même lien montre désormais l'acte signé ; signer deux fois : 409.
        self.assertEqual(self._etat(jeton).data, r.data)
        with mock.patch('apps.documents.contrats.rendu.pdf_de') as rendu:
            encore = self._signer(jeton, {**corps, 'signataire_nom': 'Autre'})
        self.assertEqual(
            (encore.status_code, encore.data),
            (409, echantillon['exemple_409_deja_signe']))
        rendu.assert_not_called()
        self.assertEqual(self.v.acte(T.CONTRAT).signataire_nom,
                         'Youssef EXEMPLE')
        self.assertEqual(self.v.chantier.activites.filter(
            body__contains='signé à distance').count(), 1)

    def test_signer_a_distance_historique_en_panne_garde_la_signature(self):
        """La ligne d'historique ne se pose pas (panne) : la signature, déjà
        enregistrée, est rendue au client — jamais une erreur pour un document
        bien signé. Un tracé aux dimensions d'un vrai cadre passe."""
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        jeton = L.jeton_public(acte)
        corps = self._corps(
            jeton, signature_client=self._png_annonce(3000, 540))
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=self.FAUX_PDF), \
                mock.patch.object(S, '_deposer_langue', return_value=[]), \
                mock.patch('apps.installations.activity.log_note',
                           side_effect=RuntimeError('panne')), \
                self.assertLogs('apps.documents.public_views', 'WARNING'):
            r = self._signer(jeton, corps)
        self.assertEqual((r.status_code, r.data['statut']), (200, T.SIGNE))
        self.assertEqual(self.v.acte(T.CONTRAT).statut, T.SIGNE)
        self.assertFalse(self.v.chantier.activites.filter(
            body__contains='signé à distance').exists())

    def test_signer_a_distance_depuis_le_lien_arabe(self):
        """Le lien arabe se signe sur l'empreinte du contenu arabe : celle
        du français y est refusée ; la preuve dit la langue lue."""
        acte = figer(self.v.acte(T.RECEPTION), T.EMIS)
        jeton = L.jeton_public(acte, 'ar')
        corps = self._corps(jeton)
        self.assertEqual(corps['empreinte'], S.empreinte(acte.contenu_ar))
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=self.FAUX_PDF), \
                mock.patch.object(S, '_deposer_langue', return_value=[]):
            r = self._signer(jeton, {**corps,
                                     'empreinte': S.empreinte(acte.contenu)})
            self.assertEqual((r.status_code, r.data['code']),
                             (409, T.CODE_DOCUMENT_MODIFIE))
            r = self._signer(jeton, corps)
        self.assertEqual((r.status_code, r.data['langue'], r.data['statut']),
                         (200, 'ar', T.SIGNE))
        signe = self.v.acte(T.RECEPTION)
        self.assertEqual(
            (signe.preuve['langue_lue'], signe.preuve['empreinte_lue'],
             signe.preuve['empreinte_sha256']),
            ('ar', corps['empreinte'], S.empreinte(acte.contenu)))
        self.assertEqual(r.data['empreinte'], corps['empreinte'])

    def test_signer_a_distance_refuse_un_corps_invalide_sans_signer(self):
        """400 ``contenu_invalide`` : case non cochée, nom vide, signature
        absente, qui n'est pas un PNG ou qui annonce des dimensions géantes
        (quelques octets qui épuiseraient la mémoire au rendu), empreinte
        absente. Un corps qui n'est
        pas un objet JSON est refusé par le socle commun (400 lui aussi).
        Jamais 500, et l'acte reste émis."""
        echantillon = charger_echantillon('acte_public.json')
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        jeton = L.jeton_public(acte)
        bon = self._corps(jeton)
        lignes = self.v.chantier.activites.count()
        mauvais = [{**bon, 'consentement': False}, {**bon, 'consentement': 3},
                   {**bon, 'signataire_nom': '   '},
                   {**bon, 'signataire_nom': 'N' * 151},
                   {**bon, 'signataire_nom': {'a': 1}},
                   {**bon, 'signature_client': 'pas une image'},
                   {**bon, 'signature_client':
                    'data:image/png;base64,' + 'A' * 40},
                   {**bon, 'signature_client': ['x']},
                   {**bon, 'signature_client': self._png_annonce(60000, 60000)},
                   {**bon, 'signature_client': self._png_annonce(9000, 10)},
                   {**bon, 'empreinte': ''}, {**bon, 'empreinte': 'e' * 65},
                   {}]
        for cle in bon:
            mauvais.append({k: v for k, v in bon.items() if k != cle})
        with mock.patch('apps.documents.contrats.rendu.pdf_de') as rendu:
            for corps in mauvais:
                with self.subTest(corps=str(corps)[:80]):
                    r = self._signer(jeton, corps)
                    self.assertEqual((r.status_code, r.data['code']),
                                     (400, T.CODE_CONTENU_INVALIDE), r.data)
            r = self._signer(jeton, {**bon, 'consentement': False})
            self.assertEqual(r.data,
                             echantillon['exemple_400_contenu_invalide'])
            # Corps qui n'est pas un objet JSON : refusé à la lecture par le
            # socle commun (core.parseurs.NegociationCorpsObjet), jamais 500.
            for corps in ([bon], 'texte', None):
                with self.subTest(corps=str(corps)[:40]):
                    self.assertEqual(self._signer(jeton, corps).status_code,
                                     400)
            # JSON illisible : 400 de l'enveloppe commune, jamais 500.
            r = APIClient().post(
                L.CHEMIN_PUBLIC.format(jeton=jeton) + 'signer/', '{"a":',
                content_type='application/json')
            self.assertEqual(r.status_code, 400)
        rendu.assert_not_called()
        self.assertEqual(self.v.acte(T.CONTRAT).statut, T.EMIS)
        self.assertEqual(self.v.chantier.activites.count(), lignes)

    def test_signer_a_distance_409_document_refait_ou_quitus(self):
        """409 : l'acte a été refait depuis la lecture (l'empreinte lue n'est
        plus la sienne) — rien n'est signé ; le quitus ne se signe pas."""
        echantillon = charger_echantillon('acte_public.json')
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        jeton = L.jeton_public(acte)
        lu = self._corps(jeton)
        # Régénéré entre la lecture et la signature : le contenu a changé.
        contenu = dict(acte.contenu, conditions_particulieres='Texte refait.')
        ActeContractuel.objects.filter(pk=acte.pk).update(
            contenu=contenu, version=2)
        quitus = figer(self.v.acte(T.CLOTURE), T.EMIS)
        jeton_quitus = L.jeton_public(quitus)
        with mock.patch('apps.documents.contrats.rendu.pdf_de') as rendu:
            r = self._signer(jeton, lu)
            self.assertEqual(
                (r.status_code, r.data),
                (409, echantillon['exemple_409_document_modifie']))
            r = self._signer(jeton_quitus, self._corps(jeton_quitus))
            self.assertEqual(
                (r.status_code, r.data),
                (409, echantillon['exemple_409_etat_invalide']))
        rendu.assert_not_called()
        self.assertEqual(self.v.acte(T.CONTRAT).statut, T.EMIS)
        self.assertEqual(self.v.acte(T.CLOTURE).statut, T.EMIS)
        # La page recharge l'état : la nouvelle empreinte se signe.
        self.assertEqual(self._etat(jeton).data['empreinte'],
                         S.empreinte(contenu))

    def test_signer_a_distance_meme_404_neutre_pour_tout_refus_du_lien(self):
        """Jeton altéré ou expiré, acte inconnu, rouvert, annulé, chantier
        annulé : ``etat/`` et ``signer/`` répondent le MÊME 404, sans la
        moindre différence, et rien n'est écrit. Un corps invalide n'y change
        rien : le lien est jugé d'abord."""
        from apps.ventes.public.noyau import LINK_EXPIRED_MESSAGE
        echantillon = charger_echantillon('acte_public.json')
        neutre = {'detail': LINK_EXPIRED_MESSAGE}
        self.assertEqual(echantillon['exemple_404'], neutre)
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        actes = ActeContractuel.objects.filter(pk=acte.pk)
        jeton = L.jeton_public(acte)
        corps = self._corps(jeton)
        lignes = self.v.chantier.activites.count()
        fantome = L.jeton_public(mock.Mock(pk=acte.pk + 10 ** 6))

        def refuse(j):
            for r in (self._etat(j), self._signer(j, corps),
                      self._signer(j, {'consentement': False})):
                self.assertEqual((r.status_code, r.data), (404, neutre))
                self.assertEqual(r['Cache-Control'], 'private, no-store')
                self.assertNotIn(acte.reference, r.content.decode())

        with mock.patch('apps.documents.contrats.rendu.pdf_de') as rendu:
            for faux in ('abc', jeton + 'x', fantome):
                with self.subTest(jeton=faux[:12]):
                    refuse(faux)
            with mock.patch.object(L, '_AGE_MAX_S', -1):
                refuse(jeton)
            for statut in (T.BROUILLON, T.ANNULE):
                with self.subTest(statut=statut):
                    actes.update(statut=statut)
                    refuse(jeton)
            actes.update(statut=T.EMIS)
            Installation.objects.filter(pk=self.v.chantier.pk).update(
                annule=True)
            refuse(jeton)
        rendu.assert_not_called()
        self.assertEqual(self.v.acte(T.CONTRAT).statut, T.EMIS)
        self.assertEqual(self.v.acte(T.CONTRAT).signataire_nom, '')
        self.assertEqual(self.v.chantier.activites.count(), lignes)

    def test_signer_a_distance_acte_rouvert_pendant_la_requete(self):
        """Le service rejuge l'acte une fois verrouillé : rouvert ou annulé
        entre la lecture du lien et la signature, il lève ``LienPublicMort``
        (le 404 neutre de la vue) ; déjà signé, 409."""
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        signer = dict(signature_client=SIG, signataire_nom='Youssef EXEMPLE',
                      empreinte_lue=S.empreinte(acte.contenu))
        actes = ActeContractuel.objects.filter(pk=acte.pk)
        for statut in (T.BROUILLON, T.ANNULE):
            with self.subTest(statut=statut):
                actes.update(statut=statut)
                with self.assertRaises(S.LienPublicMort):
                    S.signer_a_distance(acte, **signer)
        actes.update(statut=T.SIGNE)
        with self.assertRaises(S.ErreurActe) as refus:
            S.signer_a_distance(acte, **signer)
        self.assertEqual((refus.exception.code, refus.exception.statut_http),
                         (T.CODE_DEJA_SIGNE, 409))
        actes.update(statut=T.EMIS)
        Installation.objects.filter(pk=self.v.chantier.pk).update(annule=True)
        with self.assertRaises(S.LienPublicMort):
            S.signer_a_distance(acte, **signer)
        vue = mock.patch.object(S, 'signer_a_distance',
                                side_effect=S.LienPublicMort())
        Installation.objects.filter(pk=self.v.chantier.pk).update(annule=False)
        jeton = L.jeton_public(acte)
        corps = self._corps(jeton)
        with vue:
            r = self._signer(jeton, corps)
        self.assertEqual(r.status_code, 404)
        self.assertEqual(set(r.data), {'detail'})

    def test_routes_du_lien_public_verbes_et_debit(self):
        """``etat/`` ne se poste pas, ``signer/`` ne se lit pas (405, aucune
        écriture sur un GET) ; les trois routes du lien partagent la limite
        de débit par adresse et par jeton (429)."""
        from apps.ventes.public.noyau import PublicLinkRateThrottle
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        jeton = L.jeton_public(acte)
        base = L.CHEMIN_PUBLIC.format(jeton=jeton)
        anonyme = APIClient()
        with CaptureQueriesContext(connection) as requetes:
            self.assertEqual(anonyme.get(base + 'signer/').status_code, 405)
        self.assertEqual(self._ecritures(requetes), [])
        for verbe in ('post', 'put', 'patch', 'delete'):
            with self.subTest(verbe=verbe):
                self.assertEqual(
                    getattr(anonyme, verbe)(base + 'etat/').status_code, 405)
        self.assertEqual(self.v.acte(T.CONTRAT).statut, T.EMIS)
        autre = L.jeton_public(acte, 'ar')
        debit = mock.patch.multiple(
            PublicLinkRateThrottle, rate='2/minute',
            get_rate=mock.Mock(return_value='2/minute'))
        with debit:
            base = L.CHEMIN_PUBLIC.format(jeton=autre)
            self.assertEqual(anonyme.get(base + 'etat/').status_code, 200)
            self.assertEqual(anonyme.get(base + 'etat/').status_code, 200)
            self.assertEqual(anonyme.get(base + 'etat/').status_code, 429)
            self.assertEqual(anonyme.post(base + 'signer/', {},
                                          format='json').status_code, 429)
        self.assertEqual(self.v.acte(T.CONTRAT).statut, T.EMIS)

    def test_modele_reserve_au_directeur(self):
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        acte = self.v.acte(T.CONTRAT)
        self.assertEqual(self.api.post(ACTE.format(acte.pk) + 'modele/')
                         .status_code, 403)
        role = Role.objects.create(company=self.v.company, nom='Directeur',
                                   est_systeme=True,
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        directeur = User.objects.create_user(
            username=f'ctr-dir-{self.v.company.pk}', password='x',
            company=self.v.company, role=role)
        self._patch(acte, {'societe': {'representant': 'Reda, gérant'}})
        self.assertTrue(api(directeur).get(ACTE.format(acte.pk)).data[
            'peut_enregistrer_modele'])
        r = api(directeur).post(ACTE.format(acte.pk) + 'modele/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn('Modèle enregistré', r.data['detail'])
        livraison = self.v.acte(T.LIVRAISON, T.RESTE_A_REGLER)
        self.assertEqual(
            self._detail(livraison)['contenu']['societe']['representant'],
            'Reda, gérant')

    # ── Refus 409 / 400 ─────────────────────────────────────────────────

    def test_refus_400(self):
        acte = self.v.acte(T.CONTRAT)
        cas = (
            {'montants': {'total_ttc': '1.00'}},
            {'paiement': {'total_regle': '1.00'}},
            {'echeancier_textes': {'acompte': {'montant_ttc': '1.00'}}},
            {'articles': 'pas une liste'},
            {'garanties': [{'cle': 'x', 'duree_mois': 'longtemps'}]},
        )
        for surcharges in cas:
            with self.subTest(surcharges=surcharges):
                r = self._patch(acte, surcharges)
                self.assertEqual((r.status_code, r.data['code']),
                                 (400, T.CODE_CONTENU_INVALIDE))
        r = self._patch(acte, {'options': {'reserve_propriete': False}},
                        langue='ar')
        self.assertEqual((r.status_code, r.data['code']),
                         (400, T.CODE_CONTENU_INVALIDE))
        r = self.api.patch(ACTE.format(acte.pk), {'surcharges': 'x'},
                           format='json')
        self.assertEqual(r.status_code, 400)
        for url in (ACTE.format(acte.pk), ACTE.format(acte.pk) + 'pdf/'):
            with self.subTest(url=url):
                r = self.api.get(url, {'langue': 'xx'})
                self.assertEqual(r.status_code, 400)
        r = self.api.post(ACTE.format(acte.pk) + 'signer/',
                          {'signature_client': SIG}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.v.acte(T.CONTRAT).surcharges, {})

    # ── Personnalisation ────────────────────────────────────────────────

    def test_patch_fusion_et_remise_au_defaut(self):
        acte = self.v.acte(T.CONTRAT)
        r = self._patch(acte, {'conditions_particulieres': 'Accès terrasse.'})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['contenu']['conditions_particulieres'],
                         'Accès terrasse.')
        self.assertEqual(r.data['sections_personnalisees'],
                         ['conditions_particulieres'])
        self.assertTrue(r.data['personnalise'])
        r = self._patch(acte, {'delais': {'date_limite': '2027-01-23',
                                          'detail': 'Pose comprise.'}})
        delais = r.data['contenu']['delais']
        self.assertEqual(delais['date_limite'], '2027-01-23')
        self.assertIn('23 janvier 2027', delais['resume'])
        self.assertEqual(r.data['contenu']['conditions_particulieres'],
                         'Accès terrasse.')
        articles = r.data['contenu']['articles']
        modifie = dict(articles[0], paragraphes=['Texte modifié.'])
        r = self._patch(acte, {'articles': [modifie]})
        self.assertEqual(r.data['contenu']['articles'][0]['paragraphes'],
                         ['Texte modifié.'])
        self.assertEqual(len(r.data['contenu']['articles']), len(articles))
        # Le détail dit quels articles portent un texte propre (« Rétablir »).
        self.assertEqual(r.data['articles_personnalises'], [articles[0]['cle']])
        r = self._patch(acte, {'conditions_particulieres': None,
                               'garanties': [{'cle': '', 'designation': 'Toit',
                                              'duree_mois': 120}]})
        self.assertEqual(r.data['contenu']['conditions_particulieres'], '')
        self.assertEqual(r.data['contenu']['garanties'][0]['cle'], 'perso_1')
        self.assertNotIn('conditions_particulieres',
                         r.data['sections_personnalisees'])
        avert = r.data['avertissements']
        self.assertTrue(any('traduction arabe' in a for a in avert))

    def test_patch_arabe_ecrit_seulement_la_traduction(self):
        acte = self.v.acte(T.CONTRAT)
        r = self._patch(acte, {'conditions_particulieres': 'نص عربي'},
                        langue='ar')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['langue'], 'ar')
        self.assertEqual(r.data['contenu']['conditions_particulieres'],
                         'نص عربي')
        acte.refresh_from_db()
        self.assertEqual(acte.surcharges, {})
        self.assertEqual(acte.surcharges_ar,
                         {'conditions_particulieres': 'نص عربي'})
        fr = self._detail(acte)
        self.assertEqual(fr['contenu']['conditions_particulieres'], '')
        self.assertNotIn('options', self._detail(acte, langue='ar')[
            'sections_modifiables'])

    # ── S10 : vider un champ facultatif l'efface ────────────────────────

    def test_champ_vide_efface_le_defaut_ne_revient_pas(self):
        Installation.objects.filter(pk=self.v.chantier.pk).update(
            date_mise_en_service=date(2026, 12, 20))
        recep = self.v.acte(T.RECEPTION)
        self.assertEqual(self._detail(recep)['contenu']['reception'][
            'date_mise_en_service'], '2026-12-20')
        r = self._patch(recep, {'reception': {
            'date_mise_en_service': '', 'delai_levee_reserves': ''}})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIsNone(r.data['contenu']['reception'][
            'date_mise_en_service'])
        self.assertEqual(r.data['contenu']['reception'][
            'delai_levee_reserves'], '')
        livraison = self.v.acte(T.LIVRAISON, T.RESTE_A_REGLER)
        self._patch(livraison, {'livraison': {'date': '2026-12-02'}})
        r = self._patch(livraison, {'livraison': {'date': ''}})
        self.assertIsNone(r.data['contenu']['livraison']['date'])
        cloture = self.v.acte(T.CLOTURE)
        self._patch(cloture, {'sav': {'horaires': '9 h – 18 h'}})
        r = self._patch(cloture, {'sav': {'horaires': ''}})
        self.assertEqual(r.data['contenu']['sav']['horaires'], '')
        from apps.documents.models import ModeleActe
        ModeleActe.objects.create(
            company=self.v.company, type=T.CONTRAT,
            surcharges={'societe': {'representant': 'Reda, gérant'}})
        contrat = self.v.acte(T.CONTRAT)
        self.assertEqual(self._detail(contrat)['contenu']['societe'][
            'representant'], 'Reda, gérant')
        r = self._patch(contrat, {'societe': {'representant': ''}})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['contenu']['societe']['representant'], '')

    # ── S5 / S14 : corps envoyés par l'écran en arabe ───────────────────

    def test_arabe_delais_detail_seul_date_commune(self):
        acte = self.v.acte(T.CONTRAT)
        r = self._patch(acte, {'delais': {'date_limite': '2027-02-10'}})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertFalse(any('traduction arabe' in a
                             for a in r.data['avertissements']))
        r = self._patch(acte, {'delais': {'detail': 'يشمل كل شيء.'}},
                        langue='ar')
        self.assertEqual(r.status_code, 200, r.data)
        delais = r.data['contenu']['delais']
        self.assertEqual(delais['detail'], 'يشمل كل شيء.')
        self.assertEqual(delais['date_limite'], '2027-02-10')
        # Une date ou un résumé reçus en arabe ne changent rien.
        r = self._patch(acte, {'delais': {'detail': 'نص', 'resume': 'x',
                                          'date_limite': '2030-01-01'}},
                        langue='ar')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['contenu']['delais']['date_limite'],
                         '2027-02-10')
        self.assertNotEqual(r.data['contenu']['delais']['resume'], 'x')
        self.assertEqual(self._detail(acte)['contenu']['delais'][
            'date_limite'], '2027-02-10')

    def test_arabe_garanties_textes_seulement(self):
        acte = self.v.acte(T.CONTRAT)
        fr = self._detail(acte)['contenu']['garanties']
        lignes = [dict(g, duree_mois=36) if g['cle'] == 'installation' else g
                  for g in fr]
        r = self._patch(acte, {'garanties': lignes})
        self.assertEqual(r.status_code, 200, r.data)
        ar = self._detail(acte, langue='ar')['contenu']['garanties']
        self.assertEqual([(g['cle'], g['duree_mois']) for g in ar],
                         [(g['cle'], g['duree_mois'])
                          for g in r.data['contenu']['garanties']])
        corps = [{'cle': g['cle'], 'designation': g['designation'],
                  'garant': g['garant'], 'detail': g['detail']} for g in ar]
        corps[0] = dict(corps[0], designation='تسمية معدلة', duree_mois=1,
                        fin='2030-01-01')
        corps = corps[:-1] + [{'cle': 'inconnue', 'designation': 'زائد',
                               'garant': '', 'detail': ''}]
        r = self._patch(acte, {'garanties': corps}, langue='ar')
        self.assertEqual(r.status_code, 200, r.data)
        servi = r.data['contenu']['garanties']
        self.assertEqual([g['cle'] for g in servi], [g['cle'] for g in ar])
        self.assertEqual(servi[0]['designation'], 'تسمية معدلة')
        self.assertEqual(servi[0]['duree_mois'], ar[0]['duree_mois'])
        self.assertEqual(servi[-1]['designation'], ar[-1]['designation'])
        pose = [g for g in servi if g['cle'] == 'installation'][0]
        self.assertEqual(pose['duree_mois'], 36)
        r = self._patch(acte, {'garanties': [{'designation': 'بلا مفتاح'}]},
                        langue='ar')
        self.assertEqual((r.status_code, r.data['code']),
                         (400, T.CODE_CONTENU_INVALIDE))

    # ── Une garantie par chantier : la clôture règle celle du contrat ───

    def _pose(self, acte, langue='fr'):
        return next(g for g in self._detail(acte, langue=langue)[
            'contenu']['garanties'] if g['cle'] == 'installation')

    def _garanties_cloture(self, **pose):
        return [dict(g, **pose) if g['cle'] == 'installation' else g
                for g in self._detail(self.v.acte(T.CLOTURE))[
                    'contenu']['garanties']]

    def test_duree_tapee_sur_la_cloture_portee_au_contrat_brouillon(self):
        """Défaut vécu (25/11/2026) : 36 mois tapés sur le certificat de
        garantie, « Enregistrer », l'écran réaffichait 24 — la clôture
        stockait 36 mais lisait toujours la durée du contrat."""
        contrat, cloture = self.v.acte(T.CONTRAT), self.v.acte(T.CLOTURE)
        self.assertEqual(self._detail(cloture)['garanties_du_contrat'],
                         T.BROUILLON)
        self.assertEqual(self._detail(contrat)['garanties_du_contrat'], '')
        texte_contrat = self._pose(contrat)['detail']
        r = self._patch(cloture, {'garanties': self._garanties_cloture(
            duree_mois=36, detail='Pose et câblage.')})
        self.assertEqual(r.status_code, 200, r.data)
        pose = next(g for g in r.data['contenu']['garanties']
                    if g['cle'] == 'installation')
        self.assertEqual((pose['duree_mois'], pose['detail']),
                         (36, 'Pose et câblage.'))
        for langue in T.LANGUES:
            with self.subTest(langue=langue):
                self.assertEqual(self._pose(cloture, langue)['duree_mois'], 36)
                self.assertEqual(self._pose(contrat, langue)['duree_mois'], 36)
        # Le texte tapé sur la clôture reste le sien : le contrat garde le
        # sien, et ne reçoit jamais une date de fin.
        self.assertEqual(self._pose(contrat)['detail'], texte_contrat)
        stockees = self.v.acte(T.CONTRAT).surcharges['garanties']
        self.assertTrue(all(g['fin'] is None for g in stockees))
        # Une ligne retirée sur la clôture l'est pour tout le chantier.
        sans_pose = [g for g in self._garanties_cloture()
                     if g['cle'] != 'installation']
        r = self._patch(cloture, {'garanties': sans_pose})
        self.assertEqual(r.status_code, 200, r.data)
        for acte in (cloture, contrat):
            self.assertNotIn('installation', [
                g['cle'] for g in self._detail(acte)['contenu']['garanties']])

    def test_duree_portee_au_contrat_brouillon_ecrite_sur_le_chantier(self):
        """La durée de pose portée au contrat s'écrit aussi sur le chantier
        (le SAV compte la même) — quel que soit le rôle."""
        r = self._patch(self.v.acte(T.CLOTURE), {
            'garanties': self._garanties_cloture(duree_mois=36)})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(Installation.objects.get(
            pk=self.v.chantier.pk).garantie_installation_mois, 36)
        self.assertEqual(self._pose(self.v.acte(T.CONTRAT))['duree_mois'], 36)

    def test_texte_seul_sur_la_cloture_ne_touche_pas_le_contrat(self):
        r = self._patch(self.v.acte(T.CLOTURE), {
            'garanties': self._garanties_cloture(detail='Pose et câblage.')})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self._pose(self.v.acte(T.CLOTURE))['detail'],
                         'Pose et câblage.')
        self.assertEqual(self.v.acte(T.CONTRAT).surcharges, {})

    def test_contrat_emis_la_duree_ne_se_regle_plus_sur_la_cloture(self):
        contrat, cloture = self.v.acte(T.CONTRAT), self.v.acte(T.CLOTURE)
        ActeContractuel.objects.filter(pk=contrat.pk).update(
            statut=T.EMIS, contenu=K.construire_contenu(contrat),
            contenu_ar=K.construire_contenu(contrat, 'ar'))
        self.assertEqual(self._detail(cloture)['garanties_du_contrat'], T.EMIS)
        r = self._patch(cloture, {'garanties': self._garanties_cloture(
            duree_mois=36, detail='Pose et câblage.')})
        self.assertEqual(r.status_code, 200, r.data)
        pose = self._pose(cloture)
        self.assertEqual((pose['duree_mois'], pose['detail']),
                         (24, 'Pose et câblage.'))
        self.assertEqual(self.v.acte(T.CONTRAT).surcharges, {})
        # Règle de l'équipe : le chantier ne bouge pas non plus.
        self.assertIsNone(Installation.objects.get(
            pk=self.v.chantier.pk).garantie_installation_mois)
        ActeContractuel.objects.filter(pk=contrat.pk).update(statut=T.SIGNE)
        self.assertEqual(self._detail(cloture)['garanties_du_contrat'],
                         T.SIGNE)

    def test_paiement_modalites_seules_dans_les_deux_langues(self):
        acte = self.v.acte(T.CONTRAT)
        r = self._patch(acte, {'paiement': {'modalites': 'Par chèque.'}})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['contenu']['paiement']['modalites'],
                         'Par chèque.')
        self.assertIn('paiement', self._detail(acte, langue='ar')[
            'sections_modifiables'])
        r = self._patch(acte, {'paiement': {'modalites': 'بشيك.'}},
                        langue='ar')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['contenu']['paiement']['modalites'], 'بشيك.')
        self.assertEqual(self._detail(acte)['contenu']['paiement'][
            'modalites'], 'Par chèque.')
        r = self._patch(acte, {'paiement': {'engagement': 'Autre.'}})
        self.assertEqual((r.status_code, r.data['code']),
                         (400, T.CODE_CONTENU_INVALIDE))
        cloture = self.v.acte(T.CLOTURE)
        for langue, texte in (('fr', 'Bienvenue.'), ('ar', 'مرحبًا.')):
            with self.subTest(langue=langue):
                r = self._patch(cloture, {'conseils_intro': texte},
                                langue=langue)
                self.assertEqual(r.status_code, 200, r.data)
                self.assertEqual(r.data['contenu']['conseils_intro'], texte)

    # ── Formes servies = contrat d'API ──────────────────────────────────

    def test_formes_egales_aux_echantillons(self):
        self.v.payer(self.v.plan()['tranches'][0]['montant_ttc'],
                     jour=date(2026, 12, 2))
        dossier = charger_echantillon('dossier_contractuel.json')
        r = self.api.get(DOSSIER.format(self.v.chantier.pk))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(cles(r.json()), cles(dossier['exemple']))
        actes = charger_echantillon('acte_contractuel.json')
        paires = (
            ('exemple', T.CONTRAT, ''),
            ('exemple_pv_livraison_reste_a_regler', T.LIVRAISON,
             T.RESTE_A_REGLER),
            ('exemple_pv_livraison_tranche_reglee', T.LIVRAISON,
             T.TRANCHE_REGLEE),
            ('exemple_pv_reception', T.RECEPTION, ''),
            ('exemple_cloture_garanties', T.CLOTURE, ''),
        )
        for cle, type_acte, variante in paires:
            acte = self.v.acte(type_acte, variante)
            for langue in T.LANGUES:
                with self.subTest(acte=cle, langue=langue):
                    r = self.api.get(ACTE.format(acte.pk), {'langue': langue})
                    servi = cles(r.json())
                    attendu = cles(actes[cle])
                    self.assertEqual(servi - attendu, ECARTS_ADMIS)
                    self.assertEqual(attendu - servi, set())

    def test_dossier_prochaine_action_et_sans_devis(self):
        r = self.api.get(DOSSIER.format(self.v.chantier.pk))
        prochaine = r.data['prochaine_action']
        self.assertEqual(prochaine['type'], T.CONTRAT)
        self.assertEqual(len(r.data['actes']), 5)
        self.assertEqual([a['rang'] for a in r.data['actes']], [1, 2, 2, 3, 4])
        chantier = Installation.objects.create(
            company=self.v.company, reference='CHT-2026-11-9999')
        r = self.api.get(DOSSIER.format(chantier.pk))
        self.assertEqual(r.status_code, 200)
        self.assertIsNone(r.data['prix_ttc'])
        self.assertIsNone(r.data['prochaine_action'])
        self.assertEqual(ActeContractuel.objects.filter(
            chantier=chantier).count(), 5)
        self.assertFalse(any(a['peut_emettre'] for a in r.data['actes']))


#: En-tête que l'écran pose quand le Directeur a confirmé « Passer outre ».
PASSE_OUTRE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}


def directeur_de(company):
    """Le Directeur de la société : rôle fin portant ``DIRECTEUR_PERMISSIONS``
    (même patron que ``installations.tests_aud326_cloture_gelee``)."""
    from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
    role = Role.objects.create(company=company, nom='Directeur',
                               est_systeme=True,
                               permissions=list(DIRECTEUR_PERMISSIONS))
    user = User.objects.create_user(username=f'ctr-po-dir-{company.pk}',
                                    password='x', company=company)
    user.role = role
    user.save(update_fields=['role'])
    return user


def figer(acte, statut, **champs):
    """Fige ``acte`` (émis ou signé) sans rendu PDF : son contenu vivant."""
    if statut == T.SIGNE:
        champs = {'signataire_nom': 'Youssef EXEMPLE', 'mode_signature': 'papier',
                  'signe_le': timezone.now(),
                  'preuve': {'empreinte_sha256': 'a' * 64, 'mode': 'papier'},
                  **champs}
    ActeContractuel.objects.filter(pk=acte.pk).update(
        statut=statut, contenu=K.construire_contenu(acte),
        contenu_ar=K.construire_contenu(acte, 'ar'), emis_le=timezone.now(),
        **champs)
    return ActeContractuel.objects.get(pk=acte.pk)


def lignes_passe_outre():
    from apps.audit.models import AuditLog
    from core.passe_outre import PREFIXE_JOURNAL
    return AuditLog.objects.filter(detail__startswith=PREFIXE_JOURNAL)


class PasseOutreDirecteurTests(TestCase):
    """Règle fondateur du 03/12/2026 : un acte émis ou signé reste figé pour
    l'équipe ; le Directeur passe outre (en-tête) et le geste est journalisé.
    Sans en-tête : 409, marqué pour le Directeur seulement ; en-tête d'un
    Responsable : 409 inchangé."""

    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)  # Responsable (rôle hérité)
        self.dir = api(directeur_de(self.v.company))

    def _patch(self, acte, surcharges, client, **extra):
        return client.patch(ACTE.format(acte.pk), {'surcharges': surcharges},
                            format='json', **extra)

    def _pose(self, acte):
        r = self.api.get(ACTE.format(acte.pk))
        return next(g for g in r.data['contenu']['garanties']
                    if g['cle'] == 'installation')

    def _garanties_cloture(self, **pose):
        r = self.api.get(ACTE.format(self.v.acte(T.CLOTURE).pk))
        return [dict(g, **pose) if g['cle'] == 'installation' else g
                for g in r.data['contenu']['garanties']]

    def test_rouvrir_signe_refus_marque_pour_le_directeur_seul(self):
        acte = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        url = ACTE.format(acte.pk) + 'rouvrir/'
        r = self.api.post(url)
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_DEJA_SIGNE))
        self.assertNotIn('passe_outre', r.data)
        r = self.dir.post(url)
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_DEJA_SIGNE))
        self.assertEqual(r.data['detail'],
                         'Cet acte est signé : il ne se rouvre pas.')
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertEqual(r.data['passe_outre_effet'],
                         S.EFFET_REOUVERTURE_SIGNE)
        r = self.api.post(url, **PASSE_OUTRE)
        self.assertEqual(r.status_code, 409)
        self.assertNotIn('passe_outre', r.data)
        self.assertEqual(self.v.acte(T.CONTRAT).statut, T.SIGNE)
        self.assertFalse(lignes_passe_outre().exists())

    def test_rouvrir_signe_passe_outre_garde_la_version_signee(self):
        acte = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        signe = acte.contenu
        r = self.dir.post(ACTE.format(acte.pk) + 'rouvrir/', **PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['statut'], r.data['version']),
                         (T.BROUILLON, 2))
        acte = self.v.acte(T.CONTRAT)
        self.assertEqual((acte.signataire_nom, acte.signe_le), ('', None))
        versions = acte.preuve[T.CLE_VERSIONS_SIGNEES]
        self.assertEqual(len(versions), 1)
        self.assertEqual(versions[0]['version'], 1)
        self.assertEqual(versions[0]['signataire_nom'], 'Youssef EXEMPLE')
        self.assertEqual(versions[0]['preuve']['empreinte_sha256'], 'a' * 64)
        self.assertEqual(versions[0]['contenu'], signe)
        self.assertEqual(lignes_passe_outre().filter(
            object_id=str(acte.pk)).count(), 1)

    # ── ACHT1428 — le PV de réception ne se (ré)émet pas avant « Installé » ──

    def _pv_emis_puis_chantier_recule(self):
        """Un PV émis à « Installé », puis le chantier reculé d'étape."""
        acte = figer(self.v.acte(T.RECEPTION), T.EMIS)
        Installation.objects.filter(pk=self.v.chantier.pk).update(
            statut='signe')
        return acte

    def _refus_d_etape(self, appel, acte):
        """Responsable : 409 nu ; Directeur sans en-tête : 409 marqué ;
        en-tête d'un Responsable : 409 nu. Rien ne bouge, rien au journal."""
        version = acte.version
        for client, extra, marque in ((self.api, {}, False),
                                      (self.dir, {}, True),
                                      (self.api, PASSE_OUTRE, False)):
            r = appel(client, **extra)
            self.assertEqual((r.status_code, r.data['code']),
                             (409, T.CODE_ETAT), r.data)
            self.assertIn('« Installé »', r.data['detail'])
            self.assertEqual(r.data.get('passe_outre'),
                             'directeur' if marque else None)
        frais = self.v.acte(T.RECEPTION)
        self.assertEqual((frais.statut, frais.version), (acte.statut, version))
        self.assertFalse(lignes_passe_outre().exists())

    def _passe_par_le_directeur(self, appel):
        """Avec l'en-tête, le Directeur n'est plus arrêté par l'étape ; si le
        geste aboutit, le passe-outre d'étape est au journal du chantier."""
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=b'%PDF-1.4 essai'), \
                mock.patch.object(S, '_deposer_langue', return_value=[]):
            r = appel(self.dir, **PASSE_OUTRE)
        self.assertNotIn('« Installé »', str(r.data.get('detail', '')))
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(lignes_passe_outre().filter(
            detail__contains="avant l'étape « Installé »",
            object_id=str(self.v.chantier.pk)).exists())

    def test_acht1428_emettre_le_pv_avant_installe_par_la_route(self):
        acte = self.v.acte(T.RECEPTION)
        Installation.objects.filter(pk=self.v.chantier.pk).update(
            statut='signe')
        url = ACTE.format(acte.pk) + 'emettre/'
        self._refus_d_etape(lambda c, **e: c.post(url, **e), acte)
        self._passe_par_le_directeur(lambda c, **e: c.post(url, **e))

    def test_acht1428_regenerer_le_pv_d_un_chantier_recule(self):
        """ROUGE AVANT : le PV émis était réémis sans garde ni passe-outre."""
        acte = self._pv_emis_puis_chantier_recule()
        url = ACTE.format(acte.pk) + 'regenerer/'
        self._refus_d_etape(lambda c, **e: c.post(url, **e), acte)
        self._passe_par_le_directeur(lambda c, **e: c.post(url, **e))

    def test_acht1428_modifier_le_pv_emis_d_un_chantier_recule(self):
        """Modifier un acte émis le réémet : même garde, par la route."""
        acte = self._pv_emis_puis_chantier_recule()
        corps = {'delai_levee_reserves': '15 jours'}
        self._refus_d_etape(
            lambda c, **e: self._patch(acte, {'reception': corps}, c, **e),
            acte)
        self._passe_par_le_directeur(
            lambda c, **e: self._patch(acte, {'reception': corps}, c, **e))

    def test_acht1428_a_installe_le_pv_se_regenere_sans_passe_outre(self):
        acte = figer(self.v.acte(T.RECEPTION), T.EMIS)
        Installation.objects.filter(pk=self.v.chantier.pk).update(
            statut='installe')
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=b'%PDF-1.4 essai'), \
                mock.patch.object(S, '_deposer_langue', return_value=[]):
            r = self.api.post(ACTE.format(acte.pk) + 'regenerer/')
        self.assertNotIn('« Installé »', str(r.data.get('detail', '')))
        self.assertFalse(lignes_passe_outre().exists())

    def test_modifier_emis_refus_annonce_la_version_suivante(self):
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        corps = {'conditions_particulieres': 'Accès terrasse.'}
        r = self._patch(acte, corps, self.api)
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_ACTE_FIGE))
        self.assertNotIn('passe_outre', r.data)
        r = self._patch(acte, corps, self.dir)
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_ACTE_FIGE))
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertEqual(r.data['passe_outre_effet'],
                         "L'acte sera réémis (version 2) avec vos "
                         "modifications.")
        r = self._patch(acte, corps, self.api, **PASSE_OUTRE)
        self.assertEqual(r.status_code, 409)
        self.assertNotIn('passe_outre', r.data)
        acte = self.v.acte(T.CONTRAT)
        self.assertEqual((acte.statut, acte.version, acte.surcharges),
                         (T.EMIS, 1, {}))
        self.assertFalse(lignes_passe_outre().exists())

    def test_modifier_signe_passe_outre_rouvre_avec_la_modification(self):
        acte = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        corps = {'conditions_particulieres': 'Accès terrasse.'}
        r = self._patch(acte, corps, self.dir)
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_DEJA_SIGNE))
        self.assertEqual(r.data['passe_outre_effet'],
                         S.EFFET_REOUVERTURE_SIGNE)
        r = self._patch(acte, corps, self.api, **PASSE_OUTRE)
        self.assertEqual(r.status_code, 409)
        self.assertNotIn('passe_outre', r.data)
        r = self._patch(acte, corps, self.dir, **PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['statut'], r.data['version']),
                         (T.BROUILLON, 2))
        self.assertEqual(r.data['contenu']['conditions_particulieres'],
                         'Accès terrasse.')
        acte = self.v.acte(T.CONTRAT)
        self.assertEqual(len(acte.preuve[T.CLE_VERSIONS_SIGNEES]), 1)
        self.assertEqual(lignes_passe_outre().count(), 1)

    def test_cloture_durees_contrat_emis_refus_directeur_seul(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        cloture = self.v.acte(T.CLOTURE)
        corps = {'garanties': self._garanties_cloture(duree_mois=36)}
        # L'équipe : comme avant, en-tête ou non — enregistré, contrat intact.
        for extra in ({}, PASSE_OUTRE):
            with self.subTest(responsable=extra):
                r = self._patch(cloture, corps, self.api, **extra)
                self.assertEqual(r.status_code, 200, r.data)
                self.assertEqual(self._pose(cloture)['duree_mois'], 24)
        r = self._patch(cloture, corps, self.dir)
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_ACTE_FIGE))
        self.assertEqual(r.data['detail'],
                         'Le contrat est émis : les durées de garantie ne se '
                         'règlent plus sur le certificat.')
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertEqual(r.data['passe_outre_effet'],
                         'La garantie sera portée au contrat, réémis en '
                         'version 2.')
        contrat.refresh_from_db()
        self.assertEqual((contrat.statut, contrat.version, contrat.surcharges),
                         (T.EMIS, 1, {}))
        self.assertIsNone(Installation.objects.get(
            pk=self.v.chantier.pk).garantie_installation_mois)
        # Un texte seul ne change aucune durée : rien à passer outre.
        r = self._patch(cloture, {'garanties': self._garanties_cloture(
            detail='Pose et câblage.')}, self.dir)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertFalse(lignes_passe_outre().exists())

    def test_cloture_durees_contrat_signe_passe_outre_rouvre_le_contrat(self):
        figer(self.v.acte(T.CONTRAT), T.SIGNE)
        cloture = self.v.acte(T.CLOTURE)
        corps = {'garanties': self._garanties_cloture(duree_mois=36)}
        r = self._patch(cloture, corps, self.dir)
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_DEJA_SIGNE))
        self.assertIn('redevient un brouillon', r.data['passe_outre_effet'])
        r = self._patch(cloture, corps, self.dir, **PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        contrat = self.v.acte(T.CONTRAT)
        self.assertEqual((contrat.statut, contrat.version),
                         (T.BROUILLON, 2))
        self.assertEqual(len(contrat.preuve[T.CLE_VERSIONS_SIGNEES]), 1)
        self.assertEqual(self._pose(contrat)['duree_mois'], 36)
        self.assertEqual(self._pose(cloture)['duree_mois'], 36)
        self.assertEqual(Installation.objects.get(
            pk=self.v.chantier.pk).garantie_installation_mois, 36)
        self.assertEqual(lignes_passe_outre().filter(
            object_id=str(contrat.pk)).count(), 1)

    def test_acte_signe_rouvert_par_le_directeur_protege_le_chantier(self):
        """Un acte signé rouvert est un brouillon qui garde sa version signée :
        il protège le chantier comme un acte signé (sa preuve ne part jamais
        avec lui)."""
        from django.db.models import ProtectedError
        acte = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        r = self.dir.post(ACTE.format(acte.pk) + 'rouvrir/', **PASSE_OUTRE)
        self.assertEqual((r.status_code, r.data['statut']),
                         (200, T.BROUILLON), r.data)
        with self.assertRaisesRegex(ProtectedError, r'ActeContractuel\.chantier'):
            self.v.chantier.delete()
        self.assertTrue(ActeContractuel.objects.filter(pk=acte.pk).exists())


@tag('pdf')
class PasseOutreDirecteurPdfTests(TestCase):
    """Les passe-outre qui RÉÉMETTENT (rendu WeasyPrint réel, GED de test) —
    palier « pdf »."""

    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)
        self.dir = api(directeur_de(self.v.company))

    def _pose(self, acte):
        r = self.api.get(ACTE.format(acte.pk))
        return next(g for g in r.data['contenu']['garanties']
                    if g['cle'] == 'installation')

    def test_modifier_emis_passe_outre_reemis_tout_ou_rien(self):
        acte = self.v.acte(T.CONTRAT)
        self.assertEqual(self.api.post(
            ACTE.format(acte.pk) + 'emettre/').status_code, 200)
        r = self.dir.patch(ACTE.format(acte.pk), {'surcharges': {
            'conditions_particulieres': 'Accès terrasse.'}}, format='json',
            **PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['statut'], r.data['version']), (T.EMIS, 2))
        reemis = self.v.acte(T.CONTRAT)
        self.assertEqual(reemis.contenu['conditions_particulieres'],
                         'Accès terrasse.')
        self.assertEqual(lignes_passe_outre().count(), 1)
        # Tout ou rien : une ré-émission refusée ne change rien, sa raison
        # revient.
        Installation.objects.filter(pk=self.v.chantier.pk).update(devis=None)
        r = self.dir.patch(ACTE.format(acte.pk), {'surcharges': {
            'conditions_particulieres': 'Autre.'}}, format='json',
            **PASSE_OUTRE)
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_SANS_DEVIS))
        reste = self.v.acte(T.CONTRAT)
        self.assertEqual((reste.statut, reste.version), (T.EMIS, 2))
        self.assertEqual(reste.contenu, reemis.contenu)
        self.assertEqual(reste.surcharges, reemis.surcharges)
        self.assertEqual(lignes_passe_outre().count(), 1)

    def test_regenerer_signe_passe_outre(self):
        from apps.ged import services as ged_services
        acte = self.v.acte(T.CONTRAT)
        self.assertEqual(self.api.post(
            ACTE.format(acte.pk) + 'emettre/').status_code, 200)
        self.assertEqual(self.api.post(
            ACTE.format(acte.pk) + 'marquer-signe/',
            {'signataire_nom': 'Youssef EXEMPLE'},
            format='json').status_code, 200)
        url = ACTE.format(acte.pk) + 'regenerer/'
        r = self.dir.post(url)
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_DEJA_SIGNE))
        self.assertIn('(version 2)', r.data['passe_outre_effet'])
        r = self.api.post(url, **PASSE_OUTRE)
        self.assertEqual(r.status_code, 409)
        self.assertNotIn('passe_outre', r.data)
        r = self.dir.post(url, **PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['statut'], r.data['version']), (T.EMIS, 2))
        acte = self.v.acte(T.CONTRAT)
        signee = acte.preuve[T.CLE_VERSIONS_SIGNEES][0]
        self.assertEqual((signee['version'], signee['mode_signature']),
                         (1, 'papier'))
        self.assertEqual(len(signee['preuve']['empreinte_sha256']), 64)
        # Le PDF signé reste en GED (le document qui le porte existe toujours).
        self.assertTrue(signee['documents_ged'])
        for langue, pk in signee['documents_ged'].items():
            with self.subTest(langue=langue):
                document = ged_services.find_document_by_source(
                    self.v.company, source_type=S.source_ged(acte, langue),
                    source_id=acte.pk)
                self.assertEqual(document.pk, pk)
        self.assertEqual(lignes_passe_outre().count(), 1)

    def test_cloture_durees_contrat_emis_passe_outre_reemet_le_contrat(self):
        contrat = self.v.acte(T.CONTRAT)
        self.assertEqual(self.api.post(
            ACTE.format(contrat.pk) + 'emettre/').status_code, 200)
        cloture = self.v.acte(T.CLOTURE)
        r = self.api.get(ACTE.format(cloture.pk))
        lignes = [dict(g, duree_mois=36) if g['cle'] == 'installation' else g
                  for g in r.data['contenu']['garanties']]
        r = self.dir.patch(ACTE.format(cloture.pk),
                           {'surcharges': {'garanties': lignes}},
                           format='json', **PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        contrat = self.v.acte(T.CONTRAT)
        self.assertEqual((contrat.statut, contrat.version), (T.EMIS, 2))
        fige = next(g for g in contrat.contenu['garanties']
                    if g['cle'] == 'installation')
        self.assertEqual(fige['duree_mois'], 36)
        self.assertEqual(self._pose(cloture)['duree_mois'], 36)
        self.assertEqual(Installation.objects.get(
            pk=self.v.chantier.pk).garantie_installation_mois, 36)
        self.assertEqual(lignes_passe_outre().filter(
            object_id=str(contrat.pk)).count(), 1)


@tag('pdf')
class ApiContratsPdfTests(TestCase):
    """Gestes qui rendent un PDF (WeasyPrint réel, GED de test) — palier
    « pdf »."""

    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)

    def _patch(self, acte, surcharges, langue=None, client=None):
        corps = {'surcharges': surcharges}
        if langue:
            corps['langue'] = langue
        return (client or self.api).patch(ACTE.format(acte.pk), corps,
                                          format='json')

    def test_refus_409(self):
        acte = self.v.acte(T.CONTRAT)
        r = self.api.post(ACTE.format(acte.pk) + 'emettre/')
        self.assertEqual(r.status_code, 200, r.data)
        r = self._patch(acte, {'titre': 'X'})
        self.assertEqual((r.status_code, r.data['code']), (409, T.CODE_ACTE_FIGE))
        r = self.api.post(ACTE.format(acte.pk) + 'marquer-signe/',
                          {'signataire_nom': 'Youssef EXEMPLE',
                           'signe_le': '2099-01-01'}, format='json')
        self.assertEqual((r.status_code, r.data['code']),
                         (400, T.CODE_CONTENU_INVALIDE))  # date future
        r = self.api.post(ACTE.format(acte.pk) + 'marquer-signe/',
                          {'signataire_nom': 'Youssef EXEMPLE'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], T.SIGNE)
        self.assertEqual(r.data['mode_signature'], 'papier')
        r = self.api.post(ACTE.format(acte.pk) + 'signer/',
                          {'signature_client': SIG,
                           'signataire_nom': 'Youssef EXEMPLE'}, format='json')
        self.assertEqual((r.status_code, r.data['code']), (409, T.CODE_DEJA_SIGNE))
        cloture = self.v.acte(T.CLOTURE)
        r = self.api.post(ACTE.format(cloture.pk) + 'emettre/')
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_SOLDE_NON_REGLE))
        self.assertIn('restent dus', r.data['detail'])
        Installation.objects.filter(pk=self.v.chantier.pk).update(annule=True)
        r = self._patch(self.v.acte(T.RECEPTION), {'titre': 'X'})
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_CHANTIER_ANNULE))

    def test_regenerer_refait_l_acte_emis_tout_ou_rien(self):
        """« Régénérer » : un acte émis non signé est refigé avec les textes
        et les données du jour (version suivante) ; brouillon et acte signé
        refusés ; si la ré-émission est refusée, l'acte émis ne bouge pas."""
        acte = self.v.acte(T.CONTRAT)
        url = ACTE.format(acte.pk) + 'regenerer/'
        r = self.api.post(url)
        self.assertEqual((r.status_code, r.data['code']), (409, T.CODE_ETAT))
        self.assertEqual(self.api.post(
            ACTE.format(acte.pk) + 'emettre/').status_code, 200)
        # Le contenu figé vieillit (un texte par défaut a changé depuis).
        perime = dict(self.v.acte(T.CONTRAT).contenu, titre='Ancien titre')
        ActeContractuel.objects.filter(pk=acte.pk).update(contenu=perime)
        self.assertEqual(
            self.api.get(ACTE.format(acte.pk)).data['contenu']['titre'],
            'Ancien titre')
        r = self.api.post(url)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['statut'], r.data['version']), (T.EMIS, 2))
        self.assertNotEqual(r.data['contenu']['titre'], 'Ancien titre')
        frais = self.v.acte(T.CONTRAT)
        self.assertEqual(frais.contenu['titre'], r.data['contenu']['titre'])
        self.assertIsNotNone(frais.emis_le)
        # Tout ou rien : sans devis la ré-émission est refusée, rien ne bouge.
        Installation.objects.filter(pk=self.v.chantier.pk).update(devis=None)
        r = self.api.post(url)
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_SANS_DEVIS))
        reste = self.v.acte(T.CONTRAT)
        self.assertEqual((reste.statut, reste.version), (T.EMIS, 2))
        self.assertEqual(reste.contenu, frais.contenu)
        Installation.objects.filter(pk=self.v.chantier.pk).update(
            devis=self.v.devis)
        # Signé : la preuve ne se régénère pas.
        self.assertEqual(self.api.post(
            ACTE.format(acte.pk) + 'marquer-signe/',
            {'signataire_nom': 'Youssef EXEMPLE'},
            format='json').status_code, 200)
        r = self.api.post(url)
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_DEJA_SIGNE))
        self.assertIn('ne se régénère pas', r.data['detail'])

    def test_lien_public_sert_le_vrai_pdf_emis_puis_signe(self):
        """Rendu réel : le lien reçu par WhatsApp sert le PDF de l'acte émis,
        en français et en arabe, sans rien déposer même quand le PDF rangé en
        GED est périmé ; rouvert il ne montre plus rien ; signé, il sert la
        version signée (le nom du signataire est dans le PDF)."""
        acte = self.v.acte(T.CONTRAT)
        url = ACTE.format(acte.pk) + 'whatsapp/'
        self.assertEqual(self.api.post(
            ACTE.format(acte.pk) + 'emettre/').status_code, 200)

        def chemin(reponse):
            self.assertEqual(reponse.status_code, 200, reponse.data)
            return L.CHEMIN_PUBLIC.format(jeton=jeton_de(reponse.data['url']))

        anonyme = APIClient()
        fr = chemin(self.api.post(url))
        ar = chemin(self.api.post(url, {'langue': 'ar'}, format='json'))
        for lien, suffixe in ((fr, ''), (ar, '-ar')):
            with self.subTest(lien=suffixe or 'fr'):
                p = anonyme.get(lien)
                self.assertEqual(p.status_code, 200)
                self.assertEqual(p['Content-Type'], 'application/pdf')
                self.assertEqual(
                    p['Content-Disposition'],
                    f'inline; filename="{acte.reference}{suffixe}.pdf"')
                self.assertTrue(p.content.startswith(b'%PDF'))
        frais = self.v.acte(T.CONTRAT)
        self.assertEqual((frais.statut, frais.version), (T.EMIS, 1))
        # PDF rangé en GED périmé : la route authentifiée re-dépose, le lien
        # public ne dépose rien et n'écrit rien en base.
        document = S.document_ged(frais, 'fr')
        if document is not None:
            type(document).objects.filter(pk=document.pk).update(
                custom_data={})
        with mock.patch.object(S, '_deposer_langue') as depot:
            with CaptureQueriesContext(connection) as requetes:
                p = anonyme.get(fr)
            self.assertEqual(p.status_code, 200)
            self.assertTrue(p.content.startswith(b'%PDF'))
            depot.assert_not_called()
            self.assertEqual(
                [q['sql'] for q in requetes
                 if q['sql'].lstrip().upper().startswith(
                     ('INSERT', 'UPDATE', 'DELETE'))], [])
            self.assertEqual(self.api.get(
                ACTE.format(acte.pk) + 'pdf/').status_code, 200)
            depot.assert_called_once()
        # Rouvert : le lien déjà envoyé ne montre plus rien.
        self.assertEqual(self.api.post(
            ACTE.format(acte.pk) + 'rouvrir/').status_code, 200)
        self.assertEqual(anonyme.get(fr).status_code, 404)
        # Réémis puis signé : le même lien sert la version signée.
        self.assertEqual(self.api.post(
            ACTE.format(acte.pk) + 'emettre/').status_code, 200)
        self.assertEqual(self.api.post(
            ACTE.format(acte.pk) + 'marquer-signe/',
            {'signataire_nom': 'Signataire TEMOIN'},
            format='json').status_code, 200)
        self.assertTrue(
            self.api.get(ACTE.format(acte.pk)).data['peut_envoyer'])
        p = anonyme.get(fr)
        self.assertEqual(p.status_code, 200)
        self.assertIn('Signataire TEMOIN', texte_pdf(p.content))

    def test_signature_a_distance_rendu_reel_sur_les_deux_pdf(self):
        """Rendu réel : le client lit l'acte émis depuis le lien, le signe,
        et le même lien sert aussitôt le PDF signé — son nom et la mention
        « signé à distance » y sont imprimés — en français comme dans la
        traduction arabe ; les deux PDF rangés en GED sont ceux de l'acte
        signé."""
        acte = self.v.acte(T.CONTRAT)
        self.assertEqual(self.api.post(
            ACTE.format(acte.pk) + 'emettre/').status_code, 200)
        envoi = self.api.post(ACTE.format(acte.pk) + 'whatsapp/')
        self.assertEqual(envoi.status_code, 200, envoi.data)
        self.assertIs(envoi.data['signable'], True)
        base = L.CHEMIN_PUBLIC.format(jeton=jeton_de(envoi.data['url']))
        anonyme = APIClient()
        etat = anonyme.get(base + 'etat/')
        self.assertEqual((etat.status_code, etat.data['signable']),
                         (200, True))
        lu = anonyme.get(base)
        self.assertEqual(lu.status_code, 200)
        self.assertNotIn('Cliente TEMOIN', texte_pdf(lu.content))
        r = anonyme.post(base + 'signer/', {
            'signataire_nom': 'Cliente TEMOIN', 'signature_client': SIG,
            'consentement': True, 'empreinte': etat.data['empreinte']},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['statut'], r.data['mode_signature']),
                         (T.SIGNE, T.MODE_DISTANCE))
        signe = self.v.acte(T.CONTRAT)
        self.assertEqual(signe.statut, T.SIGNE)
        texte = texte_pdf(anonyme.get(base).content)
        for attendu in ('Cliente TEMOIN', 'signé à distance',
                        signe.preuve['empreinte_sha256'][:16]):
            with self.subTest(attendu=attendu):
                self.assertIn(attendu, texte)
        arabe = anonyme.get(L.CHEMIN_PUBLIC.format(
            jeton=L.jeton_public(signe, 'ar')))
        self.assertEqual(arabe.status_code, 200)
        self.assertIn('TEMOIN', texte_pdf(arabe.content))
        for langue, contenu in (('fr', signe.contenu),
                                ('ar', signe.contenu_ar)):
            with self.subTest(ged=langue):
                document = S.document_ged(signe, langue)
                self.assertIsNotNone(document)
                self.assertTrue(S.document_a_jour(document, signe, contenu))

    def test_pdf_inline(self):
        acte = self.v.acte(T.CONTRAT)
        for langue, suffixe in (('fr', ''), ('ar', '-ar')):
            with self.subTest(langue=langue):
                r = self.api.get(ACTE.format(acte.pk) + 'pdf/',
                                 {'langue': langue})
                self.assertEqual(r.status_code, 200)
                self.assertEqual(r['Content-Type'], 'application/pdf')
                self.assertEqual(
                    r['Content-Disposition'],
                    f'inline; filename="{acte.reference}{suffixe}.pdf"')


def _schema_json(noeud, composants):
    """Schéma OpenAPI 3.0 → JSON Schema validable : ``$ref`` résolu sur place,
    ``nullable`` devient « ou null »."""
    if isinstance(noeud, list):
        return [_schema_json(n, composants) for n in noeud]
    if not isinstance(noeud, dict):
        return noeud
    if '$ref' in noeud:
        return _schema_json(composants[noeud['$ref'].rsplit('/', 1)[1]],
                            composants)
    sortie = {k: _schema_json(v, composants) for k, v in noeud.items()
              if not (k == 'nullable' and isinstance(v, bool))}
    if noeud.get('nullable') is True:
        return {'anyOf': [{'type': 'null'}, sortie]}
    return sortie


@tag('pdf')
class ReponsesConformesAuSchemaTests(TestCase):
    """Le schéma OpenAPI des dix routes dit vrai : chaque réponse servie
    valide le schéma DÉCLARÉ pour son statut, et aucun statut servi n'est
    absent du schéma. C'est le contrôle « Response violates schema » du fuzz
    de l'API, joué ici sur de VRAIS actes — le fuzz, qui n'a aucun id d'acte,
    ne voit que les 404 (file de fusion du 24/11/2026 : neuf 404 déclarés
    ``{detail, code}`` et servis sans ``code``)."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        import types

        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator
        urls = types.ModuleType('urlconf_dossier_contractuel')
        urls.urlpatterns = [
            path('api/django/documents/', include('apps.documents.urls'))]
        cls.schema = SchemaGenerator(urlconf=urls).get_schema(
            request=None, public=True)

    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)

    def _conforme(self, attendu, verbe, pk, suite='', client=None, **kw):
        """Joue la requête, exige le statut, valide le corps sur le schéma
        déclaré pour ce statut. ``suite=None`` : la route du dossier."""
        from jsonschema import Draft4Validator
        gabarit = (DOSSIER.format('{id}') if suite is None
                   else ACTE.format('{id}') + suite)
        r = getattr(client or self.api, verbe)(
            gabarit.replace('{id}', str(pk)), **kw)
        self.assertEqual(r.status_code, attendu, getattr(r, 'data', r))
        ou = f'{verbe} {gabarit} {attendu}'
        declare = self.schema['paths'][gabarit][verbe]['responses']
        self.assertIn(str(attendu), declare, f'{ou} : statut non déclaré')
        contenu = declare[str(attendu)]['content']
        if 'application/json' not in contenu:
            self.assertIn(r['Content-Type'], contenu, ou)
            return r
        schema = _schema_json(contenu['application/json']['schema'],
                              self.schema['components']['schemas'])
        self.assertEqual(
            [f'{"/".join(map(str, e.absolute_path))} : {e.message[:200]}'
             for e in Draft4Validator(schema).iter_errors(
                 json.loads(r.content))], [], ou)
        return r

    def test_lectures(self):
        self._conforme(200, 'get', self.v.chantier.pk, None)
        self._conforme(404, 'get', 0, None)
        self._conforme(401, 'get', self.v.chantier.pk, None,
                       client=APIClient())
        for acte in self.v.actes():
            for langue in T.LANGUES:
                with self.subTest(acte=acte.type, variante=acte.variante,
                                  langue=langue):
                    self._conforme(200, 'get', acte.pk,
                                   data={'langue': langue})
        acte = self.v.acte(T.CONTRAT)
        self._conforme(200, 'get', acte.pk, 'pdf/')
        for suite in ('', 'pdf/'):
            with self.subTest(suite=suite):
                self._conforme(400, 'get', acte.pk, suite,
                               data={'langue': 'xx'})
                self._conforme(404, 'get', 0, suite)
                self._conforme(401, 'get', acte.pk, suite, client=APIClient())
        self._conforme(404, 'patch', 0, data={'surcharges': {}},
                       format='json')
        for geste in ('emettre/', 'rouvrir/', 'regenerer/', 'signer/',
                      'marquer-signe/', 'modele/', 'whatsapp/'):
            with self.subTest(geste=geste):
                self._conforme(404, 'post', 0, geste)

    def test_ecritures_et_refus(self):
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        acte = self.v.acte(T.CONTRAT)
        json_ = {'format': 'json'}
        self._conforme(200, 'patch', acte.pk,
                       data={'surcharges': {'titre': 'Contrat'}}, **json_)
        self._conforme(400, 'patch', acte.pk,
                       data={'surcharges': {'articles': 'x'}}, **json_)
        self._conforme(400, 'patch', acte.pk, data={'surcharges': 'x'},
                       **json_)
        self._conforme(403, 'post', acte.pk, 'modele/')
        role = Role.objects.create(company=self.v.company, nom='Directeur',
                                   est_systeme=True,
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        directeur = User.objects.create_user(
            username=f'ctr-dir-s-{self.v.company.pk}', password='x',
            company=self.v.company, role=role)
        self._conforme(200, 'post', acte.pk, 'modele/', client=api(directeur))
        self._conforme(409, 'post', acte.pk, 'whatsapp/')
        self._conforme(200, 'post', acte.pk, 'emettre/')
        self._conforme(200, 'post', acte.pk, 'whatsapp/')
        self._conforme(400, 'post', acte.pk, 'whatsapp/',
                       data={'langue': 'xx'}, **json_)
        self._conforme(409, 'patch', acte.pk,
                       data={'surcharges': {'titre': 'X'}}, **json_)
        self._conforme(200, 'post', acte.pk, 'rouvrir/')
        self._conforme(409, 'post', acte.pk, 'rouvrir/')
        self._conforme(409, 'post', acte.pk, 'regenerer/')
        self._conforme(200, 'post', acte.pk, 'emettre/')
        self._conforme(200, 'post', acte.pk, 'regenerer/')
        self._conforme(400, 'post', acte.pk, 'signer/',
                       data={'signature_client': SIG}, **json_)
        self._conforme(200, 'post', acte.pk, 'signer/',
                       data={'signature_client': SIG,
                             'signataire_nom': 'Youssef EXEMPLE'}, **json_)
        self._conforme(409, 'post', acte.pk, 'marquer-signe/',
                       data={'signataire_nom': 'Youssef EXEMPLE'}, **json_)
        self._conforme(200, 'get', acte.pk)
        self._conforme(200, 'get', self.v.chantier.pk, None)
        livraison = self.v.acte(T.LIVRAISON, T.RESTE_A_REGLER)
        self._conforme(200, 'post', livraison.pk, 'emettre/')
        self._conforme(400, 'post', livraison.pk, 'marquer-signe/',
                       data={'signataire_nom': 'Youssef EXEMPLE',
                             'signe_le': '2099-01-01'}, **json_)
        self._conforme(200, 'post', livraison.pk, 'marquer-signe/',
                       data={'signataire_nom': 'Youssef EXEMPLE'}, **json_)
        self._conforme(409, 'post', self.v.acte(T.CLOTURE).pk, 'emettre/')
        Installation.objects.filter(pk=self.v.chantier.pk).update(annule=True)
        self._conforme(409, 'get', self.v.chantier.pk, None)
        self._conforme(409, 'get', acte.pk)
        self._conforme(409, 'post', acte.pk, 'emettre/')


class LienPublicConformeAuSchemaTests(TestCase):
    """Les trois routes du lien public disent vrai au schéma OpenAPI : chaque
    réponse servie valide le schéma DÉCLARÉ pour son statut, et aucun statut
    servi n'en est absent. C'est le contrôle du fuzz de l'API, que seule la
    file de fusion joue et qui n'a aucun jeton valide (il ne voit que les
    404). Sans rendu réel : palier de chaque fusion."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        import types

        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator
        urls = types.ModuleType('urlconf_lien_public_acte')
        urls.urlpatterns = [path('api/django/public/documents/',
                                 include('apps.documents.public_urls'))]
        cls.schema = SchemaGenerator(urlconf=urls).get_schema(
            request=None, public=True)

    def setUp(self):
        self.v = Vente(self)

    def _conforme(self, attendu, verbe, jeton, suite='', **kw):
        from jsonschema import Draft4Validator
        gabarit = L.CHEMIN_PUBLIC.format(jeton='{token}') + suite
        r = getattr(APIClient(), verbe)(
            gabarit.replace('{token}', jeton), **kw)
        self.assertEqual(r.status_code, attendu, getattr(r, 'data', r))
        ou = f'{verbe} {gabarit} {attendu}'
        declare = self.schema['paths'][gabarit][verbe]['responses']
        self.assertIn(str(attendu), declare, f'{ou} : statut non déclaré')
        contenu = declare[str(attendu)]['content']
        if 'application/json' not in contenu:
            self.assertIn(r['Content-Type'], contenu, ou)
            return r
        schema = _schema_json(contenu['application/json']['schema'],
                              self.schema['components']['schemas'])
        self.assertEqual(
            [f'{"/".join(map(str, e.absolute_path))} : {e.message[:200]}'
             for e in Draft4Validator(schema).iter_errors(
                 json.loads(r.content))], [], ou)
        return r

    def test_les_trois_routes_du_lien(self):
        acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        quitus = figer(self.v.acte(T.CLOTURE), T.EMIS)
        jeton, jeton_ar = L.jeton_public(acte), L.jeton_public(acte, 'ar')
        jeton_quitus = L.jeton_public(quitus)
        json_ = {'format': 'json'}
        for suite in ('', 'etat/'):
            with self.subTest(suite=suite):
                self._conforme(404, 'get', 'jeton-invente', suite)
        self._conforme(404, 'post', 'jeton-invente', 'signer/', **json_)
        with mock.patch('apps.documents.contrats.rendu.pdf_de',
                        return_value=b'%PDF-1.4 acte temoin'), \
                mock.patch.object(S, '_deposer_langue', return_value=[]):
            self._conforme(200, 'get', jeton)
            lu = self._conforme(200, 'get', jeton, 'etat/').data
            self._conforme(200, 'get', jeton_ar, 'etat/')
            corps = {'signataire_nom': 'Youssef EXEMPLE',
                     'signature_client': SIG, 'consentement': True,
                     'empreinte': lu['empreinte']}
            for mauvais in ({}, {**corps, 'consentement': False},
                            {**corps, 'signature_client': 'x'}, [corps]):
                self._conforme(400, 'post', jeton, 'signer/', data=mauvais,
                               **json_)
            self._conforme(409, 'post', jeton, 'signer/',
                           data={**corps, 'empreinte': 'f' * 64}, **json_)
            self._conforme(409, 'post', jeton_quitus, 'signer/',
                           data={**corps, 'empreinte': S.empreinte(
                               quitus.contenu)}, **json_)
            self._conforme(200, 'post', jeton, 'signer/', data=corps, **json_)
            self._conforme(409, 'post', jeton, 'signer/', data=corps, **json_)
            self._conforme(200, 'get', jeton, 'etat/')
            self._conforme(200, 'get', jeton)
