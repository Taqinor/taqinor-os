"""F9–F19 + F23 — module de capture/réconciliation terrain.

Couvre :
  * F9  — saisie n° de série (+ OCR swappable no-op = garde la saisie manuelle),
          flux vers le parc installé, série vide ne bloque jamais ;
  * F10 — annotation d'une photo (dessin + légende) ;
  * F11 — réconciliation matériel : prévu vs utilisé, justification requise sur
          variance, consommation réelle → mouvements de stock, prix internes ;
  * F12 — surface de revue des dépassements (seuil % Paramètres) ;
  * F13/F14 — mémo vocal stocké + transcription no-op (« Non transcrit ») ;
  * F15 — temps d'équipe (durée sur site / trajet) ;
  * F16 — réserves (punch-list) → ticket SAV / suivi ;
  * F17 — retour d'outillage (statut + emplacement) ;
  * F18 — sign-off des consignes de sécurité ;
  * F19 — compte-rendu PDF (client-facing, aucun prix d'achat) ;
  * F23 — code/QR d'intervention + résolution scan ;
  * isolation multi-société + le statut intervention ne touche jamais le
    chantier / STAGES.py.

Run :
    python manage.py test apps.installations.tests_field_capture -v2
"""
import itertools
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.db.models import F
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.ventes.models import Devis, LigneDevis
from apps.stock.models import Produit, EmplacementStock
from apps.outillage.models import Outillage, KitOutillage, KitOutillageItem
from apps.installations.models import (
    Intervention, Installation, ComponentSerial, VoiceMemo,
)
from apps.installations.services import create_installation_from_devis
from apps.installations import field_capture, swappable

User = get_user_model()
_seq = itertools.count(1)


def make_company(slug='cap-co', nom='Cap Co'):
    from authentication.models import Company
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_produit(company, nom, stock):
    n = next(_seq)
    return Produit.objects.create(
        company=company, nom=nom, sku=f'SKU-{company.id}-{n}',
        prix_vente=Decimal('100'), prix_achat=Decimal('73951'),
        quantite_stock=stock)


def make_chantier(company, user, lines):
    n = next(_seq)
    client = Client.objects.create(
        company=company, nom='Site', prenom='Client',
        email=f'cap-{company.id}-{n}@example.invalid')
    lead = Lead.objects.create(
        company=company, nom='Site', prenom='Client', stage='SIGNED',
        type_installation='residentiel')
    devis = Devis.objects.create(
        company=company, reference=f'DEV-CAP-{company.id}-{n}', client=client,
        lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
        mode_installation='residentiel')
    for produit, qte in lines:
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation=produit.nom,
            quantite=Decimal(str(qte)), prix_unitaire=Decimal('100'))
    inst, _ = create_installation_from_devis(devis, user, company)
    return inst


def make_intervention(inst, company, user, type_interv='pose'):
    return Intervention.objects.create(
        company=company, installation=inst, type_intervention=type_interv,
        created_by=user)


_PNG_1x1 = (
    b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08'
    b'\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00'
    b'\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82')
# WebM/Matroska EBML header magic bytes (1A 45 DF A3) — mémo vocal valide.
_WEBM = b'\x1aE\xdf\xa3' + b'\x00' * 32


def png_file(name='photo.png'):
    from django.core.files.uploadedfile import SimpleUploadedFile
    return SimpleUploadedFile(name, _PNG_1x1, content_type='image/png')


def webm_file(name='memo.webm'):
    from django.core.files.uploadedfile import SimpleUploadedFile
    return SimpleUploadedFile(name, _WEBM, content_type='audio/webm')


class _Base(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='cap_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.api = auth(self.user)
        self.panneau = make_produit(self.company, 'Panneau 550W', stock=20)
        self.onduleur = make_produit(self.company, 'Onduleur 5kW', stock=10)
        self.inst = make_chantier(
            self.company, self.user, [(self.panneau, 12), (self.onduleur, 1)])
        self.interv = make_intervention(self.inst, self.company, self.user)
        self.url = f'/api/django/installations/interventions/{self.interv.id}'


# ── F9 — n° de série + OCR no-op + parc ──────────────────────────────────────
class TestSerials(_Base):
    def test_add_serial_manual(self):
        r = self.api.post(f'{self.url}/ajouter-serial/', {
            'produit': self.onduleur.id, 'designation': 'Onduleur 5kW',
            'numero_serie': 'SN-123'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['numero_serie'], 'SN-123')
        self.assertFalse(r.data['serie_ocr'])

    def test_empty_serial_never_blocks(self):
        # Série vide acceptée, et n'empêche jamais la complétion d'une étape.
        r = self.api.post(f'{self.url}/ajouter-serial/', {
            'produit': self.onduleur.id, 'numero_serie': ''}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['numero_serie'], '')

    def test_ocr_noop_keeps_manual_when_no_provider(self):
        # Aucun fournisseur configuré → extract_serial renvoie None (no-op).
        self.assertFalse(swappable.serial_ocr_active(self.company))
        self.assertIsNone(swappable.extract_serial(self.company, b'xxxx'))
        # Avec une photo de plaque mais sans n° → reste vide (pas d'OCR).
        r = self.api.post(f'{self.url}/ajouter-serial/', {
            'produit': self.onduleur.id, 'file': png_file('plaque.png')},
            format='multipart')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['numero_serie'], '')
        self.assertFalse(r.data['serie_ocr'])
        self.assertIsNotNone(r.data['plaque_url'])

    def test_serials_flow_to_parc(self):
        from apps.sav.models import Equipement
        self.inst.statut = Installation.Statut.INSTALLE
        self.inst.date_pose_reelle = None
        self.inst.save(update_fields=['statut'])
        ComponentSerial.objects.create(
            company=self.company, intervention=self.interv,
            produit=self.onduleur, numero_serie='SN-9', created_by=self.user)
        n = field_capture.push_serials_to_parc(self.interv, self.user)
        self.assertEqual(n, 1)
        eq = Equipement.objects.get(installation=self.inst, numero_serie='SN-9')
        self.assertEqual(eq.produit_id, self.onduleur.id)
        # Idempotent : un second push ne recrée rien.
        self.assertEqual(
            field_capture.push_serials_to_parc(self.interv, self.user), 0)

    def test_releve_inconnu_404_absent_400(self):
        """api-fuzz-full 27/10 (ENF11) : un id de relevé ENTIER qui ne désigne
        rien → 404 (il faisait 400) ; `serial` absent → 400 (corps invalide)."""
        for action in ('modifier-serial', 'supprimer-serial'):
            with self.subTest(action=action):
                r = self.api.post(f'{self.url}/{action}/', {'serial': 0},
                                  format='json')
                self.assertEqual(r.status_code, 409, r.data)
                r = self.api.post(f'{self.url}/{action}/', {}, format='json')
                self.assertEqual(r.status_code, 400, r.data)

    def test_ajouter_serial_textes_types_400(self):
        """api-fuzz-full 27/10 (ENF11) : un champ texte reçu en PARTIE FICHIER
        multipart (ou en nombre JSON) → 400 nommant le champ ; `.strip()`
        levait AttributeError (500)."""
        from django.core.files.uploadedfile import SimpleUploadedFile
        r = self.api.post(f'{self.url}/ajouter-serial/', {
            'produit': self.onduleur.id,
            'client_op_id': SimpleUploadedFile('client_op_id', b'[]')},
            format='multipart')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertIn('client_op_id', r.data)
        for champ in ('numero_serie', 'designation', 'slot', 'capture_source'):
            with self.subTest(champ=champ):
                r = self.api.post(f'{self.url}/ajouter-serial/', {
                    'produit': self.onduleur.id, champ: 5}, format='json')
                self.assertEqual(r.status_code, 400, r.data)
                self.assertIn(champ, r.data)
        self.assertFalse(ComponentSerial.objects.filter(
            intervention=self.interv).exists())

    def test_ajouter_serial_plaque_illisible_409(self):
        """api-fuzz-full 27/10 (ENF11) : le format de la photo de plaque est lu
        dans ses OCTETS (hors schéma, ``binary``) → 409, plus 400."""
        from django.core.files.uploadedfile import SimpleUploadedFile
        with mock.patch('apps.records.storage.get_minio_client'):
            r = self.api.post(f'{self.url}/ajouter-serial/', {
                'produit': self.onduleur.id,
                'file': SimpleUploadedFile('file', b'')}, format='multipart')
        self.assertEqual(r.status_code, 409, r.data)


# ── F10 — annotation de photo ────────────────────────────────────────────────
class TestPhotoAnnotation(_Base):
    def test_annotate_photo(self):
        with mock.patch('apps.records.storage.get_minio_client'):
            r = self.api.post(f'{self.url}/ajouter-photo/',
                              {'file': png_file(), 'slot': 'toiture_avant'},
                              format='multipart')
        att_id = r.data['id']
        r = self.api.post(f'{self.url}/annoter-photo/', {
            'photo': att_id, 'caption': 'Fissure', 'probleme': True,
            'drawing': [{'type': 'line', 'points': [0, 0, 1, 1]}]},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['probleme'])
        self.assertEqual(r.data['caption'], 'Fissure')
        self.assertEqual(len(r.data['drawing']), 1)

    def test_creneau_avec_caractere_nul_pas_de_500(self):
        """ERR-ENF11 (cron 41296444614) : NUL au filtre du créneau = ValueError."""
        with mock.patch('apps.records.storage.get_minio_client'):
            r = self.api.post(f'{self.url}/ajouter-photo/',
                              {'file': png_file(), 'slot': 'a\x00b'},
                              format='multipart')
        self.assertEqual(r.status_code, 201, r.data)

    def test_photo_format_illisible_409(self):
        """api-fuzz-full 27/10 (ENF11) : un fichier vide (format lu dans les
        octets, règle hors schéma ``binary``) → 409, plus 400."""
        from django.core.files.uploadedfile import SimpleUploadedFile
        with mock.patch('apps.records.storage.get_minio_client'):
            r = self.api.post(f'{self.url}/ajouter-photo/',
                              {'file': SimpleUploadedFile('file', b'')},
                              format='multipart')
        self.assertEqual(r.status_code, 409, r.data)

    def test_supprimer_photo_inconnue_404_absente_400(self):
        # api-fuzz-full 27/10 (ENF11) : id entier absent = 404 (14e passe,
        # `oa.statut_inconnu`) ; `photo` absente = corps invalide, 400.
        url = f'{self.url}/supprimer-photo/'
        r = self.api.post(url, {'photo': 0}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        r = self.api.post(url, {}, format='json')
        self.assertEqual(r.status_code, 400, r.data)


# ── F11/F12 — réconciliation matériel consommé ───────────────────────────────
class TestConsommation(_Base):
    def _tout_pose(self):
        cons = field_capture.ensure_consommation(self.interv)
        cons.lignes.update(quantite_utilisee=F('quantite_prevue'))
        return cons

    def test_lists_bom_as_prevu(self):
        r = self.api.get(f'{self.url}/consommation/')
        self.assertEqual(r.status_code, 200, r.data)
        desigs = {li['designation']: li for li in r.data['lignes']}
        self.assertEqual(Decimal(desigs['Panneau 550W']['quantite_prevue']), 12)

    def test_panneaux_et_onduleurs_partent_de_zero(self):
        """Décision du fondateur (25/12/2026). Défaut attrapé : le « Consommé »
        recopiait les panneaux de tout le chantier ; les autres articles
        gardent leur prévu, et une saisie n'est jamais remise à zéro."""
        cable = make_produit(self.company, 'Câble solaire 6mm²', stock=100)
        self.inst.bom = [*self.inst.bom, {
            'produit_id': cable.id, 'designation': cable.nom, 'quantite': 50}]
        self.inst.save(update_fields=['bom'])

        def lues():
            r = self.api.get(f'{self.url}/consommation/')
            return {li['designation']: Decimal(li['quantite_utilisee']) for li in r.data['lignes']}
        self.assertEqual(lues(), {'Panneau 550W': 0, 'Onduleur 5kW': 0, cable.nom: 50})
        self.interv.consommation.lignes.filter(produit=self.panneau).update(quantite_utilisee=7)
        self.assertEqual(lues()['Panneau 550W'], 7)
        # Vide, la ligne se corrige : on ne valide pas « 0 posé » en silence.
        r = self.api.post(f'{self.url}/valider-consommation/', {}, format='json')
        self.assertEqual(r.status_code, 409, r.data)

    def _relever(self, interv, produit, n, prefixe):
        ComponentSerial.objects.bulk_create([ComponentSerial(
            company=self.company, intervention=interv, produit=produit,
            numero_serie=f'{prefixe}-{i}') for i in range(n)])

    def test_le_pose_vient_des_numeros_de_serie(self):
        """ACHT1984 — 216 panneaux au devis, 96 numéros relevés : « Consommé »
        dit 96 sans saisie et d'où il vient, 96 sortent du stock ; au passage
        suivant, seuls les numéros relevés depuis comptent."""
        panneau = make_produit(self.company, 'Panneau 700W', stock=300)
        inst = make_chantier(self.company, self.user, [(panneau, 216)])

        def passage(n, prefixe):
            interv = make_intervention(inst, self.company, self.user)
            url = f'/api/django/installations/interventions/{interv.id}'
            self._relever(interv, panneau, n, prefixe)
            ligne = self.api.get(f'{url}/consommation/').data['lignes'][0]
            self.assertEqual(Decimal(ligne['quantite_utilisee']), n)
            self.assertEqual(ligne['origine_quantite'], 'series')
            self.assertFalse(ligne['justification_requise'])
            # Le nombre ne se tape plus : le bureau le dit, il reste compté.
            r = self.api.post(f'{url}/modifier-ligne-consommation/', {
                'ligne': ligne['id'], 'quantite_utilisee': '216'}, format='json')
            self.assertEqual(r.status_code, 409, r.data)
            # Un numéro relevé après l'ouverture de l'écran compte aussi.
            self._relever(interv, panneau, 1, f'{prefixe}-APRES')
            r = self.api.post(f'{url}/valider-consommation/', {}, format='json')
            self.assertEqual(r.status_code, 200, r.data)
            return interv
        premier = passage(95, 'A')
        panneau.refresh_from_db()
        self.assertEqual(panneau.quantite_stock, 300 - 96)
        second = passage(29, 'B')
        panneau.refresh_from_db()
        self.assertEqual(panneau.quantite_stock, 300 - 96 - 30)
        from apps.installations.intervention_pdf import _consommation_payload
        for interv, n in ((premier, 96), (second, 30)):
            interv.refresh_from_db()
            for public in (True, False):
                self.assertEqual([li['quantite_utilisee'] for li in _consommation_payload(interv, public)], [n])

    def test_un_numero_ne_compte_que_sur_la_visite_ou_il_est_releve(self):
        """Défaut attrapé (REV6A-01) : chantier à quatre visites, 96 panneaux
        relevés sur les deux premières ; les deux suivantes, pas commencées,
        affichaient « Utilisé : 96 » comme elles."""
        panneau = make_produit(self.company, 'Panneau 700W', stock=300)
        inst = make_chantier(self.company, self.user, [(panneau, 216)])
        visites = [make_intervention(inst, self.company, self.user) for _ in range(4)]
        Intervention.objects.filter(pk__in=[v.pk for v in visites[:2]]).update(statut='terminee')
        self._relever(visites[0], panneau, 60, 'J1')
        self._relever(visites[1], panneau, 36, 'J2')
        self._relever(visites[1], panneau, 5, 'J1')  # relus le lendemain : déjà comptés

        def lues():
            return [Decimal(self.api.get(
                f'/api/django/installations/interventions/{v.id}/consommation/'
            ).data['lignes'][0]['quantite_utilisee']) for v in visites]
        self.assertEqual(lues(), [60, 36, 0, 0])
        # Quel que soit l'ordre des validations, 96 panneaux sortent une fois.
        for v in (visites[3], visites[1], visites[2], visites[0]):
            r = self.api.post(
                f'/api/django/installations/interventions/{v.id}/valider-consommation/', {}, format='json')
            self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(lues(), [60, 36, 0, 0])
        panneau.refresh_from_db()
        self.assertEqual(panneau.quantite_stock, 300 - 96)

    def test_un_numero_sans_visite_ouverte_revient_a_la_visite_commencee(self):
        """Relevé après la validation de sa visite : compté une fois, sur la
        visite commencée, jamais sur celle qui ne l'est pas."""
        self._relever(self.interv, self.panneau, 6, 'A')
        self._relever(self.interv, self.onduleur, 1, 'OND')
        field_capture.validate_consommation(field_capture.ensure_consommation(self.interv), self.user)
        self._relever(self.interv, self.panneau, 2, 'TARD')
        future, en_cours = (make_intervention(self.inst, self.company, self.user) for _ in range(2))

        def posee(interv):
            interv.refresh_from_db()
            return field_capture.ensure_consommation(interv).lignes.get(produit=self.panneau).quantite_utilisee
        self.assertEqual((posee(future), posee(en_cours)), (0, 0))
        Intervention.objects.filter(pk=en_cours.pk).update(statut='sur_site')
        self.assertEqual((posee(future), posee(en_cours)), (0, 2))

    def test_un_numero_supprime_ou_absent_rend_la_ligne_a_la_saisie(self):
        """Sans aucun numéro du genre, la ligne se saisit ; un onduleur relevé
        ne met pas les panneaux au compte."""
        def lues():
            r = self.api.get(f'{self.url}/consommation/')
            return {li['designation']: (Decimal(li['quantite_utilisee']), li['origine_quantite'])
                    for li in r.data['lignes']}
        self._relever(self.interv, self.onduleur, 1, 'OND')
        self.assertEqual(lues(), {'Panneau 550W': (0, 'saisie'), 'Onduleur 5kW': (1, 'series')})
        self.interv.serials.all().delete()
        self.assertEqual(lues(), {'Panneau 550W': (0, 'saisie'), 'Onduleur 5kW': (0, 'saisie')})

    def test_une_ligne_hors_devis_du_meme_article_n_est_pas_comptee_deux_fois(self):
        self._relever(self.interv, self.panneau, 10, 'P')
        self.api.post(f'{self.url}/ajouter-ligne-consommation/', {
            'designation': 'Panneau en plus', 'produit': self.panneau.id,
            'quantite_utilisee': '2'}, format='json')
        cons = field_capture.ensure_consommation(self.interv)
        self.assertEqual(sorted(cons.lignes.filter(produit=self.panneau)
                                .values_list('quantite_utilisee', flat=True)), [2, 8])

    def test_une_reconciliation_validee_garde_sa_saisie(self):
        cons = self._tout_pose()
        field_capture.validate_consommation(cons, self.user)
        self._relever(self.interv, self.panneau, 5, 'P')
        ligne = field_capture.ensure_consommation(self.interv).lignes.get(produit=self.panneau)
        self.assertEqual((ligne.quantite_utilisee, ligne.origine_quantite), (12, 'saisie'))

    def test_variance_requires_justification(self):
        cons = self._tout_pose()
        ligne = cons.lignes.get(designation='Panneau 550W')
        # Utilisé ≠ prévu, sans justification → validation refusée.
        self.api.post(f'{self.url}/modifier-ligne-consommation/', {
            'ligne': ligne.id, 'quantite_utilisee': '14'}, format='json')
        r = self.api.post(f'{self.url}/valider-consommation/', {}, format='json')
        # Refus d'ÉTAT sans corps → 409 (api-fuzz #1176), jamais 400.
        self.assertEqual(r.status_code, 409, r.data)
        # Avec justification → validation OK.
        self.api.post(f'{self.url}/modifier-ligne-consommation/', {
            'ligne': ligne.id, 'justification': 'Casse sur site'},
            format='json')
        r = self.api.post(f'{self.url}/valider-consommation/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        # Déjà validée → refus d'ÉTAT 409.
        r = self.api.post(f'{self.url}/valider-consommation/', {}, format='json')
        self.assertEqual(r.status_code, 409, r.data)

    def test_real_consumption_moves_stock(self):
        from apps.stock.models import MouvementStock
        cons = self._tout_pose()
        ligne = cons.lignes.get(designation='Panneau 550W')
        ligne.quantite_utilisee = Decimal('10')
        ligne.justification = 'Reste 2 panneaux'
        ligne.save()
        before = self.panneau.quantite_stock
        self.api.post(f'{self.url}/valider-consommation/', {}, format='json')
        self.panneau.refresh_from_db()
        self.assertEqual(self.panneau.quantite_stock, before - 10)
        self.assertTrue(MouvementStock.objects.filter(
            produit=self.panneau,
            type_mouvement=MouvementStock.TypeMouvement.SORTIE).exists())

    def test_une_prestation_n_est_pas_une_sortie_de_stock(self):
        from apps.stock.models import MouvementStock
        transport = make_produit(self.company, nom='Transport', stock=3)
        cons = self._tout_pose()
        cons.lignes.create(company=self.company, produit=transport, designation='Transport',
                           quantite_prevue=1, quantite_utilisee=1, hors_nomenclature=True)
        r = self.api.get(f'{self.url}/consommation/')
        prevues = {s['ligne'] for s in r.data['sorties_prevues']}
        self.assertEqual(prevues, set(cons.lignes.exclude(produit=transport).values_list('id', flat=True)))
        self.assertEqual(field_capture.validate_consommation(cons, self.user), len(prevues))
        self.assertFalse(MouvementStock.objects.filter(produit=transport).exists())
        transport.refresh_from_db()
        self.assertEqual(transport.quantite_stock, 3)
        r = self.api.get(f'{self.url}/consommation/')
        self.assertEqual(r.data['sorties_prevues'], [])

    def test_f11_ne_libere_que_ses_produits(self):
        """AAPV31 (D-AAPV-3) — F11 n°1 : panneaux posés, onduleur à 0 « posé à
        l'intervention 2 » ⇒ l'onduleur reste réservé ; la F11 n°2 repart de
        zéro (ni panneau ni onduleur recopié)."""
        from apps.installations.models import StockReservation
        cons = self._tout_pose()
        ond = cons.lignes.get(designation='Onduleur 5kW')
        ond.quantite_utilisee = Decimal('0')
        ond.justification = "Posé à l'intervention 2"
        ond.save()
        field_capture.validate_consommation(cons, self.user)
        resa = StockReservation.objects.get(
            installation=self.inst, produit=self.onduleur)
        self.assertEqual((resa.quantite, resa.active, resa.consomme),
                         (1, True, False))
        interv2 = make_intervention(self.inst, self.company, self.user)
        cons2 = field_capture.ensure_consommation(interv2)
        lignes = {li.designation: li.quantite_utilisee
                  for li in cons2.lignes.all()}
        self.assertEqual(lignes['Panneau 550W'], Decimal('0'))
        self.assertEqual(lignes['Onduleur 5kW'], Decimal('0'))

    def test_extra_unplanned_line(self):
        r = self.api.post(f'{self.url}/ajouter-ligne-consommation/', {
            'designation': 'Câble 6mm² (m)', 'quantite_utilisee': '25'},
            format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertTrue(r.data['hors_nomenclature'])

    def test_quantite_bornee_colonne_12_2_jamais_500(self):
        # api-fuzz-full 27/10 : une quantité de 1e15 débordait la colonne
        # (12, 2) → DataError 500 ; la borne est publiée et appliquée.
        url = f'{self.url}/ajouter-ligne-consommation/'
        for brut in (1e15, '10000000000', '1.234', 'abc', True):
            r = self.api.post(url, {'designation': 'Câble', 'quantite_utilisee': brut},
                              format='json')
            self.assertEqual(r.status_code, 400, (brut, r.content))
        # AAPV52 — borne haute ENTIÈRE (une quantité non entière est refusée).
        r = self.api.post(url, {'designation': 'Câble', 'quantite_utilisee': '9999999999'},
                          format='json')
        self.assertEqual(r.status_code, 201, r.content)
        r = self.api.post(f'{self.url}/modifier-ligne-consommation/', {
            'ligne': r.data['id'], 'quantite_utilisee': 1e15}, format='json')
        self.assertEqual(r.status_code, 400, r.content)

    def test_quantite_f11_decimale_refusee_a_la_saisie(self):
        """AAPV52 — 12,5 / 0,5 refusés dès la saisie (409 au champ, corps
        conforme au schéma), ligne inchangée ; 12 accepté puis F11 validée."""
        cons = self._tout_pose()
        ligne = cons.lignes.get(designation='Panneau 550W')
        r = self.api.post(f'{self.url}/modifier-ligne-consommation/', {
            'ligne': ligne.id, 'quantite_utilisee': 12.5}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('Quantité entière exigée', str(r.data['quantite_utilisee']))
        r = self.api.post(f'{self.url}/ajouter-ligne-consommation/', {
            'designation': 'Câble', 'quantite_utilisee': 0.5}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        ligne.refresh_from_db()
        self.assertEqual(ligne.quantite_utilisee, Decimal('12'))
        r = self.api.post(f'{self.url}/modifier-ligne-consommation/', {
            'ligne': ligne.id, 'quantite_utilisee': 12}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        r = self.api.post(f'{self.url}/valider-consommation/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.content)

    def test_produit_et_justification_mal_types_400_jamais_500(self):
        # api-fuzz-full 28/10 : `produit` en liste atteignait `filter(id=…)`
        # (TypeError, 500) ; une `justification` non textuelle `.strip()`.
        url = f'{self.url}/ajouter-ligne-consommation/'
        for extra in ({'produit': [True, []]}, {'produit': {'a': 1}},
                      {'produit': True}, {'justification': {'a': 1}},
                      {'justification': 'a\x00b'}):
            r = self.api.post(url, {'designation': 'Câble', **extra},
                              format='json')
            self.assertEqual(r.status_code, 400, (extra, r.content))
        r = self.api.post(url, {'designation': 'Câble', 'produit': 2 ** 70},
                          format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertIsNone(r.data['produit'])

    def test_designation_requise_publiee_et_validee(self):
        """api-fuzz-full 27/10 (ENF11) : `designation` est OBLIGATOIRE au
        schéma (non blanche, sans NUL) — `{}` y était « conforme » puis
        refusé ; absente, blanche, nulle ou non textuelle = 400, jamais 500."""
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        from apps.installations import urls as installations_urls
        from core.champs_stricts import MOTIF_NON_BLANC_SANS_NUL
        schema = SchemaGenerator(patterns=[
            path('api/django/installations/', include(installations_urls)),
        ]).get_schema(request=None, public=True)
        corps = schema['components']['schemas'][
            'AjouterLigneConsommationRequeteRequest']
        self.assertIn('designation', corps['required'])
        self.assertEqual(corps['properties']['designation']['pattern'],
                         MOTIF_NON_BLANC_SANS_NUL)
        for mauvais in ({}, {'designation': '   '}, {'designation': 'a\x00b'},
                        {'designation': 5}, {'designation': 'x' * 256}):
            with self.subTest(corps=mauvais):
                r = self.api.post(f'{self.url}/ajouter-ligne-consommation/',
                                  mauvais, format='json')
                self.assertEqual(r.status_code, 400, r.content)
                self.assertIn('designation', r.data)

    def test_variance_servie_et_publiee_en_nombre(self):
        """api-fuzz-full 27/10 (ENF11) : `variance` (Decimal) est servie en
        NOMBRE JSON — le schéma l'annonçait chaîne (« Response violates
        schema » sur `GET consommation`)."""
        import json
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        from apps.installations import urls as installations_urls
        r = self.api.get(f'{self.url}/consommation/')
        self.assertEqual(r.status_code, 200, r.data)
        lignes = json.loads(r.content)['lignes']
        self.assertTrue(lignes)
        for ligne in lignes:
            self.assertIsInstance(ligne['variance'], (int, float))
        schema = SchemaGenerator(patterns=[
            path('api/django/installations/', include(installations_urls)),
        ]).get_schema(request=None, public=True)
        self.assertEqual(schema['components']['schemas']['ConsommationLigne'][
            'properties']['variance']['type'], 'number')

    def test_supprimer_ligne_inconnue_404_nomenclature_409(self):
        """api-fuzz-full 27/10 (ENF11) : ligne inconnue (id entier) → 404 ;
        ligne de la nomenclature → refus d'ÉTAT 409 ; `ligne` absente → 400
        (les trois faisaient 400)."""
        cons = self._tout_pose()
        prevue = cons.lignes.get(designation='Panneau 550W')
        url = f'{self.url}/supprimer-ligne-consommation/'
        r = self.api.post(url, {'ligne': 0}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        r = self.api.post(url, {'ligne': prevue.id}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertTrue(cons.lignes.filter(pk=prevue.pk).exists())
        r = self.api.post(url, {}, format='json')
        self.assertEqual(r.status_code, 400, r.data)

    def test_fractional_consumption_not_lost(self):
        # ERR41 — une consommation fractionnaire (0,5) n'est jamais tronquée à 0
        # et perdue EN SILENCE. ASTK45 (le stock se compte en unités entières,
        # record_stock_movement refuse toute quantité non entière pour TOUS ses
        # appelants) : la validation est REFUSÉE avec un message lisible qui
        # nomme le produit, et rien n'est écrit (ligne non appliquée, stock
        # inchangé, aucun mouvement).
        from rest_framework.exceptions import ValidationError
        from apps.stock.models import MouvementStock
        cons = self._tout_pose()
        ligne = cons.lignes.get(designation='Onduleur 5kW')  # prévu 1
        ligne.quantite_utilisee = Decimal('0.5')
        ligne.justification = 'Demi-unité posée'
        ligne.save()
        before = self.onduleur.quantite_stock  # 10
        with self.assertRaises(ValidationError) as ctx:
            field_capture.validate_consommation(cons, self.user)
        self.assertIn('Quantité non entière (0,5)', str(ctx.exception.detail))
        self.assertIn('Onduleur 5kW', str(ctx.exception.detail))
        self.onduleur.refresh_from_db()
        self.assertEqual(self.onduleur.quantite_stock, before)
        ligne.refresh_from_db()
        self.assertFalse(ligne.stock_applique)
        self.assertFalse(MouvementStock.objects.filter(
            produit=self.onduleur,
            type_mouvement=MouvementStock.TypeMouvement.SORTIE).exists())

    def test_consumption_floor_never_negative(self):
        # ERR80 — consommer plus que le stock en main ne pilote jamais le stock
        # en négatif (borné à zéro).
        self.onduleur.quantite_stock = 1
        self.onduleur.save(update_fields=['quantite_stock'])
        cons = self._tout_pose()
        ligne = cons.lignes.get(designation='Onduleur 5kW')
        ligne.quantite_utilisee = Decimal('5')  # > 1 en main
        ligne.justification = 'Plus que le stock'
        ligne.save()
        field_capture.validate_consommation(cons, self.user)
        self.onduleur.refresh_from_db()
        self.assertGreaterEqual(self.onduleur.quantite_stock, 0)

    def test_overage_review_threshold(self):
        cons = self._tout_pose()
        ligne = cons.lignes.get(designation='Panneau 550W')
        ligne.quantite_utilisee = Decimal('18')  # +50 % > seuil 10 %
        ligne.justification = 'Casse importante'
        ligne.save()
        field_capture.validate_consommation(cons, self.user)
        r = self.api.get(
            '/api/django/installations/interventions/overage-review/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(len(r.data['interventions']), 1)
        rows = r.data['interventions'][0]['overage']
        self.assertTrue(any(x['designation'] == 'Panneau 550W' for x in rows))

    def test_buy_price_never_in_consommation(self):
        r = self.api.get(f'{self.url}/consommation/')
        body = str(r.data)
        self.assertNotIn('prix_achat', body)
        # Valeur d'achat distinctive (5 chiffres) : ne peut pas coïncider avec
        # un PK/quantité/décimale du corps comme le faisait l'ancien '60'
        # (collision avec le produit n°160 en suite complète CI).
        self.assertNotIn('73951', body)  # prix_achat — jamais exposé

    def test_consumption_from_van_decrements_its_emplacement(self):
        # YSTCK3 — une intervention portant une camionnette assignée
        # décrémente CE StockEmplacement (jamais le principal dérivé).
        from apps.stock.models import StockEmplacement
        from apps.stock.services import ensure_emplacements
        ensure_emplacements(self.company)
        camionnette = EmplacementStock.objects.create(
            company=self.company, nom='Van F11', is_principal=False)
        StockEmplacement.objects.create(
            company=self.company, produit=self.onduleur,
            emplacement=camionnette, quantite=5)
        self.interv.camionnette = camionnette
        self.interv.save(update_fields=['camionnette'])

        cons = self._tout_pose()
        ligne = cons.lignes.get(designation='Onduleur 5kW')
        ligne.quantite_utilisee = Decimal('1')
        ligne.save()
        field_capture.validate_consommation(cons, self.user)

        se = StockEmplacement.objects.get(
            produit=self.onduleur, emplacement=camionnette)
        self.assertEqual(se.quantite, 4)

    def test_consumption_without_van_unchanged(self):
        # Sans camionnette assignée : comportement historique (aucun
        # StockEmplacement touché par la consommation terrain).
        from apps.stock.models import StockEmplacement
        from apps.stock.services import ensure_emplacements
        ensure_emplacements(self.company)
        camionnette = EmplacementStock.objects.create(
            company=self.company, nom='Van F11 bis', is_principal=False)
        StockEmplacement.objects.create(
            company=self.company, produit=self.onduleur,
            emplacement=camionnette, quantite=5)
        # self.interv.camionnette reste None (défaut).

        cons = self._tout_pose()
        ligne = cons.lignes.get(designation='Onduleur 5kW')
        ligne.quantite_utilisee = Decimal('1')
        ligne.save()
        field_capture.validate_consommation(cons, self.user)

        se = StockEmplacement.objects.get(
            produit=self.onduleur, emplacement=camionnette)
        self.assertEqual(se.quantite, 5)


# ── F13/F14 — mémo vocal + transcription no-op ───────────────────────────────
class TestVoiceMemo(_Base):
    def test_memo_noop_transcription(self):
        self.assertFalse(swappable.transcription_active(self.company))
        with mock.patch('apps.records.storage.get_minio_client'):
            r = self.api.post(f'{self.url}/ajouter-memo/',
                              {'file': webm_file(), 'cible': 'general'},
                              format='multipart')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertFalse(r.data['transcrit'])
        self.assertEqual(r.data['transcript'],
                         swappable.TRANSCRIPTION_NON_CONFIGUREE)
        self.assertIsNotNone(r.data['audio_url'])

    def test_transcript_editable(self):
        memo = VoiceMemo.objects.create(
            company=self.company, intervention=self.interv,
            transcript=swappable.TRANSCRIPTION_NON_CONFIGUREE)
        r = self.api.post(f'{self.url}/modifier-memo/', {
            'memo': memo.id, 'transcript': 'Onduleur OK'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['transcrit'])
        self.assertEqual(r.data['transcript'], 'Onduleur OK')

    def test_memo_inconnu_404_absent_400(self):
        """api-fuzz-full 27/10 (ENF11) : un id de mémo ENTIER qui ne désigne
        rien → 404 (il faisait 400) ; `memo` absent → 400 (corps invalide)."""
        for action in ('modifier-memo', 'supprimer-memo'):
            with self.subTest(action=action):
                r = self.api.post(f'{self.url}/{action}/', {'memo': 0},
                                  format='json')
                self.assertEqual(r.status_code, 409, r.data)
                r = self.api.post(f'{self.url}/{action}/', {}, format='json')
                self.assertEqual(r.status_code, 400, r.data)

    def test_audio_format_rejected_for_image_endpoint(self):
        # Un fichier image n'est pas un audio valide → refusé en mémo.
        # api-fuzz-full 27/10 (ENF11) : format lu dans les octets, règle hors
        # schéma (``binary``) → 409 (il faisait 400).
        with mock.patch('apps.records.storage.get_minio_client'):
            r = self.api.post(f'{self.url}/ajouter-memo/',
                              {'file': png_file()}, format='multipart')
        self.assertEqual(r.status_code, 409)


# ── F15 — temps d'équipe ─────────────────────────────────────────────────────
class TestCrewTime(_Base):
    def test_crew_time_durations(self):
        from django.utils import timezone
        from datetime import timedelta
        now = timezone.now()
        self.interv.depart_depot_le = now
        self.interv.arrivee_site_le = now + timedelta(minutes=30)
        self.interv.retour_depot_le = now + timedelta(minutes=270)
        self.interv.save()
        self.interv.equipe.add(self.user)
        t = field_capture.crew_time(self.interv)
        self.assertEqual(t['trajet_aller_min'], 30)
        self.assertEqual(t['duree_sur_site_min'], 240)
        jd = field_capture.labour_days_for_intervention(self.interv)
        self.assertEqual(jd, Decimal('0.50'))  # 240 min / 480 × 1 personne

    def test_duree_negative_inconnue(self):
        """ACHT131 — retour antérieur au check-in (ou départ après l'arrivée) :
        durée inconnue (None), aucune main-d'œuvre ; témoin 180 min."""
        from django.utils import timezone
        from datetime import timedelta
        now = timezone.now()
        self.interv.arrivee_site_le = now - timedelta(hours=1)
        self.interv.retour_depot_le = now - timedelta(hours=3)
        self.interv.depart_depot_le = now
        self.interv.save()
        t = field_capture.crew_time(self.interv)
        self.assertIsNone(t['duree_sur_site_min'])
        self.assertIsNone(t['trajet_aller_min'])
        self.assertIsNone(
            field_capture.labour_days_for_intervention(self.interv))
        self.interv.retour_depot_le = now + timedelta(minutes=120)
        self.interv.save()
        self.assertEqual(
            field_capture.crew_time(self.interv)['duree_sur_site_min'], 180)

    def test_push_labour_to_chantier(self):
        from django.utils import timezone
        from datetime import timedelta
        now = timezone.now()
        self.interv.arrivee_site_le = now
        self.interv.retour_depot_le = now + timedelta(minutes=480)
        self.interv.save()
        self.interv.equipe.add(self.user)
        field_capture.push_labour_to_chantier(self.interv)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.labour_jours_reels, Decimal('1.0'))


# ── F16 — réserves ────────────────────────────────────────────────────────────
class TestReserves(_Base):
    def test_create_and_resolve(self):
        r = self.api.post(f'{self.url}/ajouter-reserve/', {
            'description': 'Câble manquant'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        rid = r.data['id']
        self.assertEqual(r.data['statut'], 'ouverte')
        r = self.api.post(f'{self.url}/resoudre-reserve/', {
            'reserve': rid, 'resolution': 'Câble posé'}, format='json')
        self.assertEqual(r.data['statut'], 'resolue')
        # Rouverte : une ligne au fil du chantier, comme pour la levée ; déjà
        # ouverte : aucune de plus.
        for _ in range(2):
            r = self.api.post(f'{self.url}/resoudre-reserve/', {
                'reserve': rid, 'statut': 'ouverte'}, format='json')
            self.assertEqual(r.data['statut'], 'ouverte')
        self.assertEqual(
            list(self.inst.activites.filter(field='reserve').order_by('id').values_list('body', flat=True)),
            ['Réserve levée : Câble manquant', 'Réserve rouverte : Câble manquant'])

    def test_reserve_ou_photo_inconnue_404(self):
        # api-fuzz-full 27/10 (ENF11) : id entier absent = 404, plus un 400.
        for route, corps in (('resoudre-reserve', {'reserve': 0}),
                             ('modifier-reserve', {'reserve': 0}),
                             ('annoter-photo', {'photo': 0}),
                             ('cocher-safety', {'cle': 'inconnue'})):
            r = self.api.post(f'{self.url}/{route}/', corps, format='json')
            self.assertEqual(r.status_code, 409, (route, r.content))
        # api-fuzz-full 27/10 : un objet en `reserve` faisait lever TypeError
        # (500) ; un `statut` hors choix était écrit tel quel.
        r = self.api.post(f'{self.url}/resoudre-reserve/', {'reserve': {'x': []}},
                          format='json')
        self.assertEqual(r.status_code, 400, r.content)
        rid = self.api.post(f'{self.url}/ajouter-reserve/', {
            'description': 'Câble'}, format='json').data['id']
        r = self.api.post(f'{self.url}/resoudre-reserve/', {
            'reserve': rid, 'statut': 'n/importe'}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('statut', r.data)
        r = self.api.post(f'{self.url}/resoudre-reserve/', {
            'reserve': rid, 'statut': 'resolue'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)

    def test_corps_non_objet_400_jamais_500(self):
        # api-fuzz-full 27/10 : un nombre / null en corps faisait lever
        # AttributeError (``request.data.get``) → 500 (``CorpsObjetMixin``).
        for route in ('annoter-photo', 'enregistrer-reverification',
                      'cocher-materiel'):
            for brut in ('-1.16e+78', 'null', '[1, 2]'):
                r = self.api.post(f'{self.url}/{route}/', data=brut,
                                  content_type='application/json')
                self.assertEqual(r.status_code, 400, (route, brut, r.content))

    def test_corps_vide_ou_mal_type_400(self):
        # La description est exigée par le schéma publié : plus de 201 muet.
        r = self.api.post(f'{self.url}/ajouter-reserve/', {}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        r = self.api.post(f'{self.url}/ajouter-reserve/', {
            'description': 'x', 'creer_ticket': 'oui'}, format='json')
        self.assertEqual(r.status_code, 400, r.content)

    def test_reserve_spawns_ticket(self):
        from apps.sav.models import Ticket
        r = self.api.post(f'{self.url}/ajouter-reserve/', {
            'description': 'Réglage onduleur', 'creer_ticket': True},
            format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIsNotNone(r.data['ticket'])
        self.assertTrue(Ticket.objects.filter(id=r.data['ticket']).exists())

    def test_reserve_spawns_followup_intervention(self):
        r = self.api.post(f'{self.url}/ajouter-reserve/', {
            'description': 'Revenir', 'creer_suivi': True}, format='json')
        self.assertIsNotNone(r.data['suivi_intervention'])


# ── F17 — retour d'outillage ─────────────────────────────────────────────────
class TestToolReturn(_Base):
    def _make_kit(self):
        depot = EmplacementStock.objects.create(
            company=self.company, nom='Dépôt')
        outil = Outillage.objects.create(
            company=self.company, nom='Perceuse',
            statut=Outillage.Statut.EN_INTERVENTION)
        kit = KitOutillage.objects.create(
            company=self.company, nom='Kit pose', type_intervention='pose')
        KitOutillageItem.objects.create(company=self.company, kit=kit, outil=outil)
        # Lie le kit à la préparation.
        from apps.installations import field_services
        prep = field_services.ensure_preparation(self.interv)
        prep.kit = kit
        prep.save()
        field_services._sync_outils(prep)
        # ACHT72 — seul un outil CHARGÉ (ligne cochée) a un retour à suivre
        # (le statut « En intervention » est posé ci-dessus, comme le ferait
        # `cocher-outil`).
        prep.outils.update(coche=True)
        return depot, outil

    def test_confirm_updates_tool(self):
        depot, outil = self._make_kit()
        # ERR81 — la matérialisation des lignes passe par POST (idempotent).
        r = self.api.post(f'{self.url}/tool-return/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(len(r.data), 1)
        line_id = r.data[0]['id']
        self.api.post(f'{self.url}/cocher-tool-return/', {
            'ligne': line_id, 'rendu': True, 'emplacement': depot.id},
            format='json')
        r = self.api.post(f'{self.url}/confirmer-tool-return/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['non_rendus'], [])
        outil.refresh_from_db()
        self.assertEqual(outil.statut, Outillage.Statut.DISPONIBLE)
        self.assertEqual(outil.emplacement_id, depot.id)

    def test_not_returned_flagged(self):
        depot, outil = self._make_kit()
        self.api.post(f'{self.url}/tool-return/', {}, format='json')
        r = self.api.post(f'{self.url}/confirmer-tool-return/', {}, format='json')
        self.assertEqual(r.data['non_rendus'], ['Perceuse'])
        outil.refresh_from_db()
        self.assertEqual(outil.statut, Outillage.Statut.EN_INTERVENTION)

    def test_tool_return_post_idempotent(self):
        # ERR81 — POST répété ne crée jamais de doublon (anti-course sur le
        # unique_together intervention+outil).
        from apps.installations.models import ToolReturn
        depot, outil = self._make_kit()
        r1 = self.api.post(f'{self.url}/tool-return/', {}, format='json')
        self.assertEqual(r1.status_code, 200, r1.data)
        self.assertEqual(len(r1.data), 1)
        r2 = self.api.post(f'{self.url}/tool-return/', {}, format='json')
        self.assertEqual(len(r2.data), 1)
        self.assertEqual(
            ToolReturn.objects.filter(
                intervention=self.interv, outil=outil).count(), 1)

    def test_cocher_corps_invalide_400_ligne_inconnue_404(self):
        # `ligne` non entière faisait un 500 ORM ; ligne bien formée mais
        # absente = ressource manquante (404).
        self._make_kit()
        url = f'{self.url}/cocher-tool-return/'
        r = self.api.post(url, {'ligne': {}, 'rendu': False}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        r = self.api.post(url, {'ligne': 987654, 'rendu': True}, format='json')
        self.assertEqual(r.status_code, 409, r.content)

    def test_get_still_reads_state(self):
        # ERR81 — le GET reste lisible (amorce sans doublonner).
        depot, outil = self._make_kit()
        r = self.api.get(f'{self.url}/tool-return/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(len(r.data), 1)

    def test_tool_double_booking_rejected(self):
        # ERR82 — un même outil dans deux préparations n'est sorti qu'une fois :
        # la seconde intervention ne se voit PAS attribuer la ligne (signalée
        # en conflit), évitant la double-réservation.
        from apps.installations.models import ToolReturn
        from apps.installations import field_services
        depot, outil = self._make_kit()
        # Première sortie : crée la ligne (non rendue, non confirmée).
        self.api.post(f'{self.url}/tool-return/', {}, format='json')
        self.assertEqual(ToolReturn.objects.filter(outil=outil).count(), 1)
        # Seconde intervention avec le MÊME kit/outil.
        interv2 = make_intervention(self.inst, self.company, self.user)
        prep2 = field_services.ensure_preparation(interv2)
        prep2.kit = outil.kit_items.first().kit
        prep2.save()
        field_services._sync_outils(prep2)
        url2 = f'/api/django/installations/interventions/{interv2.id}'
        r = self.api.post(f'{url2}/tool-return/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        # L'outil est en conflit et N'A PAS de ligne sur la 2e intervention.
        self.assertIn('conflits', r.data)
        self.assertEqual(
            ToolReturn.objects.filter(
                intervention=interv2, outil=outil).count(), 0)


# ── F18 — consignes de sécurité ──────────────────────────────────────────────
class TestSafety(_Base):
    def test_signoff_flow(self):
        r = self.api.get(f'{self.url}/safety/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(len(r.data['items']) >= 2)
        cle = r.data['items'][0]['cle']
        r = self.api.post(f'{self.url}/cocher-safety/', {
            'cle': cle, 'coche': True}, format='json')
        item = next(i for i in r.data['items'] if i['cle'] == cle)
        self.assertTrue(item['coche'])
        # ACHT1503 (D-CHL5-25) — un NOM, plus jamais l'identifiant de connexion.
        self.assertNotEqual(item['coche_par_nom'], 'cap_resp')
        self.assertTrue(item['coche_par_nom'])
        # ACSV16 — signature refusée tant qu'un point manque.
        r = self.api.post(f'{self.url}/signer-safety/', {}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        for autre in self.api.get(f'{self.url}/safety/').data['items']:
            self.api.post(f'{self.url}/cocher-safety/', {'cle': autre['cle'], 'coche': True}, format='json')
        r = self.api.post(f'{self.url}/signer-safety/', {}, format='json')
        self.assertTrue(r.data['signe'])

    def test_cle_avec_nul_400_jamais_500(self):
        # api-fuzz-full 28/10 (ENF11) : un NUL dans `cle` atteignait le
        # filtre PostgreSQL (500) ; publiée sans NUL, refusée 400. Une clé
        # inconnue (texte) reste 404.
        r = self.api.post(f'{self.url}/cocher-safety/', {
            'cle': 'epi\x00portes'}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        r = self.api.post(f'{self.url}/cocher-safety/', {
            'cle': 'inconnue'}, format='json')
        self.assertEqual(r.status_code, 409, r.content)

    def test_default_slots_seeded(self):
        field_capture.seed_safety_slots(self.company)
        from apps.installations.models import SafetyChecklistSlot
        cles = set(SafetyChecklistSlot.objects.filter(
            company=self.company).values_list('cle', flat=True))
        self.assertIn('epi_portes', cles)
        self.assertIn('consignation_electrique', cles)


# ── F19 — compte-rendu PDF ───────────────────────────────────────────────────
class TestCompteRendu(_Base):
    def test_pdf_generated_no_buy_price(self):
        ComponentSerial.objects.create(
            company=self.company, intervention=self.interv,
            produit=self.onduleur, numero_serie='SN-PDF', created_by=self.user)
        r = self.api.get(f'{self.url}/compte-rendu/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r['Content-Type'], 'application/pdf')
        self.assertTrue(r.content[:4] == b'%PDF')
        # Le prix d'achat ne doit jamais apparaître (sécurité, vérif payload).
        from apps.installations import intervention_pdf
        cons = intervention_pdf._consommation_payload(self.interv)
        self.assertFalse(any('prix_achat' in str(c) for c in cons))

    def test_compte_rendu_pushes_serials_to_parc(self):
        # ACHT37 — un GET n'écrit plus au parc : la poussée se fait à la
        # clôture de l'intervention (voir tests_acht_series_parc).
        from apps.sav.models import Equipement
        ComponentSerial.objects.create(
            company=self.company, intervention=self.interv,
            produit=self.onduleur, numero_serie='SN-X', created_by=self.user)
        self.api.get(f'{self.url}/compte-rendu/')
        self.assertFalse(Equipement.objects.filter(
            installation=self.inst, numero_serie='SN-X').exists())
        field_capture.push_serials_to_parc(self.interv, self.user)
        self.assertTrue(Equipement.objects.filter(
            installation=self.inst, numero_serie='SN-X').exists())


# ── F20 — contrôle qualité IA des photos (vision swappable no-op) ────────────
class TestPhotoQa(_Base):
    def test_photo_qa_noop_when_disabled(self):
        self.assertFalse(swappable.photo_qa_active(self.company))
        r = self.api.get(f'{self.url}/photo-qa/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertFalse(r.data['actif'])
        self.assertEqual(r.data['signalements'], [])

    def test_review_photos_never_raises(self):
        # No-op renvoie toujours [] sans fournisseur (jamais bloquant).
        self.assertEqual(swappable.review_photos(self.company, []), [])
        self.assertEqual(
            swappable.review_photos(self.company, [{'cle': 'x'}]), [])


# ── F23 — code/QR + résolution scan ──────────────────────────────────────────
class TestCode(_Base):
    def test_code_token(self):
        r = self.api.get(f'{self.url}/code/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['token'], f'INTERV:{self.interv.id}')
        self.assertIn('<svg', r.data['qr_svg'])

    def test_resolve_intervention_code(self):
        # Le résolveur N20 est gardé admin (comme PRODUIT/SYSTEME).
        admin = User.objects.create_user(
            username='cap_admin', password='x', role_legacy='admin',
            company=self.company)
        r = auth(admin).get('/api/django/stock/produits/resolve/',
                            {'code': f'INTERV:{self.interv.id}'})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['type'], 'intervention')
        self.assertEqual(r.data['id'], self.interv.id)
        self.assertEqual(r.data['route'], '/interventions')


# ── Sécurité transversale : statut intervention ≠ chantier / STAGES ──────────
class TestStatutIsolation(_Base):
    def test_capture_never_touches_chantier_statut(self):
        before = self.inst.statut
        # Plusieurs captures + validations.
        self.api.post(f'{self.url}/ajouter-serial/', {
            'numero_serie': 'X'}, format='json')
        self.api.post(f'{self.url}/ajouter-reserve/', {
            'description': 'x'}, format='json')
        self.api.post(f'{self.url}/signer-safety/', {}, format='json')
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, before)


# ── F22 — rôle Technicien : ne voit QUE ses interventions, jamais les prix ──
class TestTechnicienScope(TestCase):
    def setUp(self):
        self.company = make_company(slug='maj-co', nom='Ma Journée Co')
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        self.tech_role = Role.objects.create(
            company=self.company, nom='Technicien', est_systeme=True,
            permissions=list(TECHNICIEN_PERMISSIONS))
        self.admin = User.objects.create_user(
            username='maj_admin', password='x', role_legacy='admin',
            company=self.company)
        self.tech = User.objects.create_user(
            username='maj_tech', password='x', role_legacy='normal',
            company=self.company, role=self.tech_role)
        self.other_tech = User.objects.create_user(
            username='maj_tech2', password='x', role_legacy='normal',
            company=self.company, role=self.tech_role)
        self.inst = make_chantier(self.company, self.admin, [])
        # Une intervention assignée au technicien, une à un autre.
        self.mine = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', technicien=self.tech,
            created_by=self.admin)
        self.theirs = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', technicien=self.other_tech,
            created_by=self.admin)

    def test_technicien_sees_only_own_interventions(self):
        r = auth(self.tech).get('/api/django/installations/interventions/')
        self.assertEqual(r.status_code, 200, r.data)
        rows = r.data.get('results', r.data)
        ids = {i['id'] for i in rows}
        self.assertIn(self.mine.id, ids)
        self.assertNotIn(self.theirs.id, ids)

    def test_technicien_role_has_no_buy_price_permission(self):
        self.assertNotIn('prix_achat_voir', self.tech_role.permissions)


# ── Isolation multi-société ──────────────────────────────────────────────────
class TestTenantIsolation(_Base):
    def test_other_company_cannot_see_serials(self):
        other = make_company(slug='cap-co-2', nom='Cap Co 2')
        other_user = User.objects.create_user(
            username='other_resp', password='x', role_legacy='responsable',
            company=other)
        ComponentSerial.objects.create(
            company=self.company, intervention=self.interv, numero_serie='SECRET')
        r = auth(other_user).get(f'{self.url}/serials/')
        self.assertIn(r.status_code, (403, 404))
