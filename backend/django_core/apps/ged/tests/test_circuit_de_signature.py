"""Le circuit de signature, de la demande au fichier signé : un test par fin.

Rien n'est simulé : vues du bureau, liens publics, vrai PDF, vrai stockage de
test. Les fins : signée (un ou plusieurs signataires), refusée, échue, annulée,
signée deux fois ; puis ce que le bureau récupère.
"""
from datetime import timedelta

import fitz
from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.ged import services
from apps.ged.models import Cabinet, DemandeSignatureDocument, Document, Folder
from authentication.models import Company

GED = '/api/django/ged/'
SIGNER = {'action': 'signer', 'consentement': True, 'signature_texte': 'Leïla Fassi'}


def vrai_pdf(texte='Contrat de maintenance'):
    with fitz.open() as pdf:
        pdf.new_page().insert_text((72, 72), texte)
        return pdf.tobytes()


def texte_du_pdf(octets):
    with fitz.open(stream=octets, filetype='pdf') as pdf:
        return ' '.join(' '.join(page.get_text() for page in pdf).split())


class CircuitDeSignature(TestCase):
    def setUp(self):
        self.co = Company.objects.create(nom='circuit', slug='circuit')
        self.bureau = self.client_de('bureau', 'admin')
        self.public = APIClient()
        cabinet = Cabinet.objects.create(company=self.co, nom='C')
        dossier = Folder.objects.create(company=self.co, cabinet=cabinet, nom='D')
        self.doc = Document.objects.create(company=self.co, nom='Contrat Fassi', folder=dossier)
        cle, _ = services._store_bytes(vrai_pdf(), mime='application/pdf')
        services.add_version(self.doc, file_key=cle, company=self.co, filename='contrat.pdf', mime='application/pdf')

    def client_de(self, nom, role, company=None):
        api = APIClient()
        api.force_authenticate(get_user_model().objects.create_user(
            username=f'circuit-{nom}', password='x', company=company or self.co, role_legacy=role))
        return api

    def simple(self):
        reponse = self.bureau.post(f'{GED}demandes-signature/', {
            'document': self.doc.pk, 'signataire_nom': 'Leïla Fassi',
            'signataire_email': 'leila@example.com'}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        return DemandeSignatureDocument.objects.get(pk=reponse.data['id'])

    def circuit(self, **plus):
        reponse = self.bureau.post(f'{GED}demandes-signature/creer-multi/', {
            'document': self.doc.pk, 'destinataires': [
                {'nom': 'Leïla Fassi', 'email': 'leila@example.com'},
                {'nom': 'Karim Bennani', 'email': 'karim@example.com'}], **plus}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        demande = DemandeSignatureDocument.objects.get(pk=reponse.data['id'])
        return demande, list(demande.signataires.order_by('ordre'))

    def lien(self, demande):
        return f'{GED}signature/{demande.token}/'

    def lien_de(self, signataire):
        return f'{GED}signataire/{signataire.token}/'

    def jouer(self, adresse, corps):
        return self.public.post(adresse, corps, format='json')

    def assert_fin(self, adresse, code):
        """Le lien dit sa fin, à la lecture comme à la réponse, et rien du document."""
        for reponse in (self.public.get(adresse), self.jouer(adresse, SIGNER)):
            self.assertEqual(reponse.status_code, 410, reponse.content)
            self.assertEqual(reponse.data['code'], code)
            self.assertNotIn('Fassi', str(reponse.data))

    def statut(self, demande):
        demande.refresh_from_db()
        return demande.statut


class FinsDuCircuitTests(CircuitDeSignature):
    def test_simple_signee(self):
        demande = self.simple()
        self.assertEqual(self.public.get(f'{self.lien(demande)}document/').content[:4], b'%PDF')
        self.assertEqual(self.jouer(self.lien(demande), SIGNER).status_code, 200)
        self.assertEqual(self.statut(demande), 'signe')
        self.assertEqual(demande.signature_texte, 'Leïla Fassi')
        self.assert_fin(self.lien(demande), 'signe')

    def test_la_page_dit_qui_envoie(self):
        get_user_model().objects.filter(username='circuit-bureau').update(first_name='Salma', last_name='Idrissi')
        _, (leila, _) = self.circuit()
        for adresse in (self.lien(self.simple()), self.lien_de(leila)):
            page = self.public.get(adresse).data
            self.assertEqual((page['societe'], page['envoye_par']), ('circuit', 'Salma Idrissi'))

    def test_plusieurs_signataires_chacun_son_tour(self):
        demande, (leila, karim) = self.circuit()
        self.assertEqual(self.jouer(self.lien_de(karim), SIGNER).status_code, 403)
        self.assertEqual(self.jouer(self.lien_de(leila), SIGNER).status_code, 200)
        self.assertEqual(self.statut(demande), 'en_attente')
        self.assertEqual(self.jouer(self.lien_de(karim), SIGNER).status_code, 200)
        self.assertEqual(self.statut(demande), 'signe')

    def test_simple_refusee_le_bureau_lit_pourquoi(self):
        demande = self.simple()
        self.assertEqual(self.jouer(self.lien(demande), {'action': 'refuser'}).status_code, 400)
        refus = self.jouer(self.lien(demande), {'action': 'refuser', 'motif': 'Montant faux'})
        self.assertEqual(refus.status_code, 200)
        self.assertEqual(self.bureau.get(f'{GED}demandes-signature/{demande.pk}/').data['motif_refus'], 'Montant faux')
        self.assert_fin(self.lien(demande), 'refuse')

    def test_un_refus_arrete_tout_le_circuit(self):
        demande, (leila, karim) = self.circuit(routage='parallele')
        self.jouer(self.lien_de(leila), {'action': 'refuser', 'motif': 'Montant faux'})
        self.assertEqual(self.statut(demande), 'refuse')
        self.assert_fin(self.lien_de(leila), 'refuse')
        self.assert_fin(self.lien_de(karim), 'close')

    def test_echue_rien_ne_se_signe(self):
        simple, (circuit, (leila, _)) = self.simple(), self.circuit()
        DemandeSignatureDocument.objects.update(expires_at=timezone.now() - timedelta(days=1))
        self.assert_fin(self.lien(simple), 'expire')
        self.assert_fin(self.lien_de(leila), 'expire')
        self.assertEqual(self.public.get(f'{self.lien(simple)}document/').status_code, 404)
        self.assertEqual([self.statut(simple), self.statut(circuit)], ['en_attente', 'en_attente'])

    def test_annulee_rien_ne_se_signe(self):
        simple, (circuit, (leila, _)) = self.simple(), self.circuit()
        for demande in (simple, circuit):
            self.assertEqual(self.bureau.post(f'{GED}demandes-signature/{demande.pk}/annuler/').status_code, 200)
        self.assert_fin(self.lien(simple), 'annule')
        self.assert_fin(self.lien_de(leila), 'annule')
        self.assertEqual(self.public.get(f'{self.lien(simple)}document/').status_code, 404)

    def test_signee_deux_fois_la_premiere_reste(self):
        demande = self.simple()
        self.jouer(self.lien(demande), SIGNER)
        self.statut(demande)
        avant = (demande.signature_texte, demande.date_signature, demande.hash_contenu)
        seconde = self.jouer(self.lien(demande), {**SIGNER, 'signature_texte': 'Un autre'})
        self.assertEqual((seconde.status_code, seconde.data['code']), (410, 'signe'))
        self.statut(demande)
        self.assertEqual((demande.signature_texte, demande.date_signature, demande.hash_contenu), avant)


class DeuxReponsesEnsembleTests(CircuitDeSignature):
    """Deux réponses au même instant : la demande est retenue avant d'être lue."""

    def assert_retenue_avant_lecture(self, adresse):
        with CaptureQueriesContext(connection) as requetes:
            self.assertEqual(self.jouer(adresse, SIGNER).status_code, 200)
        lectures = [r['sql'] for r in requetes if 'FROM "ged_demandesignaturedocument"' in r['sql']
                    or 'FROM "ged_signatairedemande"' in r['sql']]
        self.assertIn('FOR UPDATE', lectures[0])

    def test_simple(self):
        self.assert_retenue_avant_lecture(self.lien(self.simple()))

    def test_deux_derniers_signataires(self):
        demande, signataires = self.circuit(routage='parallele')
        for signataire in signataires:
            self.assert_retenue_avant_lecture(self.lien_de(signataire))
        self.assertEqual(self.statut(demande), 'signe')

    def test_consulter_ne_retient_rien(self):
        demande = self.simple()
        with CaptureQueriesContext(connection) as requetes:
            self.public.get(self.lien(demande))
        self.assertFalse([r for r in requetes if 'FOR UPDATE' in r['sql']])


class CeQueLeBureauRecupereTests(CircuitDeSignature):
    def preuve(self, demande, api=None):
        return (api or self.bureau).get(f'{GED}demandes-signature/{demande.pk}/preuve/')

    def test_le_fichier_signe_et_sa_preuve(self):
        demande, signataires = self.circuit()
        for signataire in signataires:
            self.jouer(self.lien_de(signataire), SIGNER)
        fichier = self.bureau.get(f'{GED}demandes-signature/{demande.pk}/pdf-signe/')
        self.assertEqual(fichier.status_code, 200)
        self.assertIn('Contrat de maintenance', texte_du_pdf(fichier.content))
        preuve = self.preuve(demande)
        self.assertEqual(preuve.status_code, 200)
        self.assertIn('Contrat Fassi-preuve-de-signature.pdf', preuve['Content-Disposition'])
        texte = texte_du_pdf(preuve.content)
        for attendu in ('Contrat Fassi', 'Karim Bennani', '127.0.0.1'):
            self.assertIn(attendu, texte)

    def test_la_preuve_tient_dans_la_page_empreintes_entieres(self):
        demande, signataires = self.circuit()
        for signataire in signataires:
            self.public.post(self.lien_de(signataire), SIGNER, format='json', HTTP_USER_AGENT='Mozilla/5.0 (X11) ' * 6)
        with fitz.open(stream=self.preuve(demande).content, filetype='pdf') as pdf:
            for page in pdf:
                self.assertLessEqual(max(mot[2] for mot in page.get_text('words')), page.rect.width)
            texte = ''.join(''.join(page.get_text() for page in pdf).split())
        for signataire in signataires:
            signataire.refresh_from_db()
            self.assertIn(signataire.hash_contenu, texte)

    def test_la_preuve_absente_du_stockage_est_rendue_de_nouveau(self):
        demande = self.simple()
        self.jouer(self.lien(demande), SIGNER)
        Document.objects.exclude(pk=self.doc.pk).delete()
        self.assertEqual(self.preuve(demande).content[:4], b'%PDF')

    def test_rien_a_recuperer_avant_la_signature(self):
        self.assertEqual(self.preuve(self.simple()).status_code, 409)

    def test_une_autre_societe_ne_la_voit_pas(self):
        demande = self.simple()
        self.jouer(self.lien(demande), SIGNER)
        voisine = Company.objects.create(nom='voisine', slug='voisine')
        self.assertEqual(self.preuve(demande, self.client_de('voisin', 'admin', voisine)).status_code, 404)

    def test_le_navigateur_du_signataire_ne_devient_jamais_du_html(self):
        demande = self.simple()
        self.public.post(self.lien(demande), SIGNER, format='json', HTTP_USER_AGENT='<img src="file:///etc/hostname">')
        self.statut(demande)
        html = services._certificat_html(demande)
        self.assertIn('&lt;img src=', html)
        self.assertNotIn('<img src="file', html)

    def test_marquee_par_le_bureau_la_preuve_ne_dit_pas_nom_tape(self):
        demande = self.simple()
        self.assertEqual(self.bureau.post(f'{GED}demandes-signature/{demande.pk}/marquer-signe/').status_code, 200)
        texte = texte_du_pdf(self.preuve(demande).content)
        self.assertIn('enregistrée par le bureau', texte)
        self.assertNotIn('Nom tapé', texte)
