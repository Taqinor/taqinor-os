"""ACHT1003 — ``GET chantiers/{id}/fil/`` : le fil daté du chantier, du plus
récent au plus ancien ; sans les montants de vente aucune entrée ``paiement`` ;
nombre de requêtes constant ; 404 hors société.

Run :
    python manage.py test apps.installations.tests_fil_chantier -v2
"""
import itertools
import json
from datetime import date
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.installations.models import Installation, InstallationActivity
from apps.installations.services import create_installation_from_devis
from apps.roles.models import Role
from apps.ventes.models import Devis

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers/'
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantier_fil.json').read_text(encoding='utf-8'))
PAIEMENT = {'id': 7, 'facture_id': 70, 'date_paiement': date(2026, 12, 7),
            'montant': Decimal('18600'), 'mode': 'virement',
            'mode_libelle': 'Virement', 'reference': ''}


def _auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _company():
    from authentication.models import Company
    n = next(_seq)
    return Company.objects.create(slug=f'acht1003-{n}', nom=f'ACHT1003 {n}')


def _avec_un_acompte():
    """Une facture émise réglée, lue par les deux selectors ventes du fil."""
    facture = SimpleNamespace(id=70, reference='FAC-202612-0031')
    return (mock.patch('apps.installations.fil_chantier.factures_de_la_vente',
                       return_value=[facture]),
            mock.patch('apps.installations.fil_chantier.paiements_des_factures',
                       return_value=[PAIEMENT]))


class PhrasesDuFilTests(SimpleTestCase):
    """ACHT1982 — un seul point final, et le compte de l'écran Matériel."""

    def test_un_motif_fini_par_un_point_n_en_a_pas_deux(self):
        from apps.installations import annulation_intervention
        interv = SimpleNamespace(annulee=False, statut='a_preparer', installation_id=None)
        for motif in ('Client absent', 'Client absent.'):
            with self.subTest(motif=motif), mock.patch.object(
                    annulation_intervention, 'annuler_intervention') as annule:
                annulation_intervention.annuler_intervention_motivee(interv, None, motif)
                self.assertEqual(annule.call_args.args[3],
                                 'Intervention annulée — motif : Client absent.')

    def test_le_changement_de_client_va_de_l_un_a_l_autre(self):
        """D-CHL5-87 — il n'était qu'au Journal général. ROUGE si `client`
        n'est pas un champ suivi de l'historique du chantier."""
        from apps.installations import activity
        a = Client(pk=1, prenom='Karim', nom='Alami')
        b = Client(pk=2, nom='Sara')
        avant, apres = Installation(pk=9, client=a), Installation(pk=9, client=b)
        with mock.patch.object(InstallationActivity.objects, 'create') as ecrit:
            activity.log_changes(avant, apres, None)
            activity.log_changes(apres, apres, None)  # rien n'a changé : rien
            # Le client inchangé n'est pas relu en base (SimpleTestCase le refuserait).
            activity.log_changes(Installation(client_id=3), Installation(client_id=3), None)
        ligne = ecrit.call_args.kwargs
        self.assertEqual(ecrit.call_count, 1)
        self.assertEqual((ligne['field_label'], ligne['old_value'], ligne['new_value']),
                         ('Client', 'Karim Alami', 'Sara'))

    def test_sorties_du_fil_et_ecran_materiel_disent_le_meme_compte(self):
        from django.utils import timezone

        from apps.installations import carte_chantier, fil_chantier
        produits = {pk: SimpleNamespace(pk=pk, nom=nom, role_devis=role, categorie=None)
                    for pk, nom, role in ((1, 'Panneau 550 W', ''), (2, 'Onduleur 5 kW', ''),
                                          (3, 'Transport', 'transport'))}
        chantier = Installation(pk=7, company_id=1, statut='installe', bom=[])
        # Le produit 1 soldé en deux fois reste UN article, comme à l'écran.
        soldes = [SimpleNamespace(id=i, new_value=f'{pid}:1', old_value='DEV-1', body='',
                                  created_at=timezone.now(), user_id=None, user=None,
                                  field='reservation_soldee_vente', kind='note')
                  for i, pid in enumerate((1, 2, 3, 1), 1)]
        activites = mock.Mock()
        activites.select_related.return_value.order_by.return_value = soldes
        with mock.patch.object(carte_chantier, '_quantites', return_value={1: 1, 2: 1, 3: 1}), \
                mock.patch('apps.installations.materiel_chantiers._produits',
                           return_value=produits), \
                mock.patch.object(carte_chantier, '_lectures_groupees',
                                  return_value=({1: 0, 2: 0}, [], {}, {}, {})):
            total = carte_chantier.comptes_materiel([chantier])[7]['total']
            titres = [e['titre'] for e in fil_chantier._journal(
                mock.Mock(wraps=chantier, activites=activites, company_id=1, bom=[]))]
        self.assertEqual(total, 2)
        self.assertEqual(titres, [f'Matériel sorti du stock : {total} lignes'])


class FilChantierTests(TestCase):
    def setUp(self):
        self.company = _company()
        call_command('init_roles', verbosity=0)
        self.directeur = self._user('Directeur')
        self.commercial = self._user('Commercial')
        self.technicien = self._user('Technicien')
        n = next(_seq)
        client = Client.objects.create(
            company=self.company, nom='Bennani', prenom='Youssef',
            email=f'acht1003-{n}@example.invalid')
        lead = Lead.objects.create(
            company=self.company, nom='Bennani', prenom='Youssef', stage='SIGNED')
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-1003-{n}', client=client,
            lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
            created_by=self.commercial)
        self.inst, _ = create_installation_from_devis(devis, self.directeur, self.company)
        self.inst.technicien_responsable = self.technicien
        self.inst.save(update_fields=['technicien_responsable'])
        self._noter('Toit en tuiles, accès par l\'escalier extérieur')

    def _user(self, nom):
        return User.objects.create_user(
            username=f'acht1003-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=nom))

    def _noter(self, texte):
        InstallationActivity.objects.create(
            company=self.company, installation=self.inst, user=self.directeur,
            kind=InstallationActivity.Kind.NOTE, body=texte)

    def _fil(self, user, **params):
        return _auth(user).get(f'{BASE}{self.inst.id}/fil/', params)

    def _genres(self, r):
        return [e['genre'] for e in r.data['entrees']]

    def test_commercial_refuse_lecture_restreinte_a_l_etat(self):
        # ACHT1427 — Décision fondateur 19/12/2026 : le Commercial lit l'état
        # du chantier seulement ; le fil (paiements, notes) lui est refusé.
        from apps.installations.permissions import PHRASE_VUE_ETAT
        r = self._fil(self.commercial)
        self.assertEqual(r.status_code, 403)
        self.assertEqual(str(r.data['detail']), PHRASE_VUE_ETAT)

    def test_directeur_voit_le_paiement_et_suit_le_contrat(self):
        a, b = _avec_un_acompte()
        with a, b:
            r = self._fil(self.directeur)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data), set(CONTRAT['exemple']))
        self.assertEqual(set(r.data['compteurs']), set(CONTRAT['exemple']['compteurs']))
        for entree in r.data['entrees']:
            self.assertEqual(set(entree), set(CONTRAT['exemple']['entrees'][0]))
        self.assertIn('paiement', self._genres(r))
        paiement = next(e for e in r.data['entrees'] if e['genre'] == 'paiement')
        self.assertEqual(paiement['lien'], 'FAC-202612-0031')
        self.assertEqual(paiement['titre'], 'Paiement reçu : 18 600 DH')  # rejeu 2 : lu, jamais « 18600.00 »
        dates = [e['date_heure'] for e in r.data['entrees']]
        self.assertEqual(dates, sorted(dates, reverse=True))  # plus récent d'abord

    def test_auteur_sans_prenom_dit_son_nom_jamais_son_identifiant(self):
        """ACHT1430 (rejeu R1) — « demo_admin » n'est jamais servi : nom
        complet, à défaut le courriel, à défaut un libellé neutre unique."""
        from apps.installations.nom_client import PERSONNE_SANS_NOM, nom_personne
        sans = self._user('Directeur')
        sans.email = 'sans.prenom@example.invalid'
        sans.save(update_fields=['email'])
        InstallationActivity.objects.create(
            company=self.company, installation=self.inst, user=sans,
            kind=InstallationActivity.Kind.NOTE, body='Passage ce matin')
        self.directeur.first_name, self.directeur.last_name = 'Reda', 'Kasri'
        self.directeur.save(update_fields=['first_name', 'last_name'])
        r = self._fil(self.directeur)
        auteurs = {e['auteur'] for e in r.data['entrees']}
        self.assertIn('sans.prenom@example.invalid', auteurs)
        self.assertIn('Reda Kasri', auteurs)
        self.assertNotIn(sans.username, auteurs)
        sans.email = ''
        self.assertEqual(nom_personne(sans), PERSONNE_SANS_NOM)
        self.assertIsNone(nom_personne(None))

    def test_rejeu2_r1_auteur_dit_une_fois_et_checklist_par_nom_personne(self):
        """Rejeu 2 R1 — la création dit déjà « par … » : pas de second auteur ;
        l'étape de check-list sert ``nom_personne`` (jamais l'identifiant)."""
        from apps.installations.nom_client import NomPersonneLu
        from apps.installations.serializers import ChantierChecklistItemSerializer
        r = self._fil(self.directeur)
        creation = next(e for e in r.data['entrees'] if e['genre'] == 'creation')
        self.assertIn(f'par {self.directeur.username}', creation['detail'])
        self.assertIsNone(creation['auteur'])
        note = next(e for e in r.data['entrees'] if e['genre'] == 'note')
        self.assertIsNotNone(note['auteur'])  # une note garde son auteur
        champ = ChantierChecklistItemSerializer().fields['fait_par_nom']
        self.assertIsInstance(champ, NomPersonneLu)
        self.technicien.first_name, self.technicien.last_name = 'Hamza', 'Chef'
        self.assertEqual(champ.to_representation(self.technicien), 'Hamza Chef')

    def _nommer_le_technicien(self):
        self.technicien.first_name, self.technicien.last_name = 'Hamza', 'Chef'
        self.technicien.username = 'compte.interne'  # introuvable ailleurs dans les réponses
        self.technicien.save(update_fields=['first_name', 'last_name', 'username'])

    def test_acht1503_les_quinze_champs_nom_servent_le_nom_de_la_personne(self):
        """ACHT1503 (D-CHL5-25) — chaque champ ``*_nom`` d'une personne sert
        prénom et nom, à défaut le courriel : jamais l'identifiant."""
        from apps.installations import serializers as s
        self._nommer_le_technicien()
        for classe, cle in (
                (s.InterventionPreparationSerializer, 'confirme_par_nom'),
                (s.MaterielConsommationSerializer, 'valide_par_nom'),
                (s.VoiceMemoSerializer, 'created_by_nom'),
                (s.ReserveSerializer, 'assignee_nom'),
                (s.SafetyCheckItemSerializer, 'coche_par_nom'),
                (s.SafetySignoffSerializer, 'signe_par_nom'),
                (s.ProjetSerializer, 'responsable_nom'),
                (s.ProjetTacheSerializer, 'assigne_nom'),
                (s.EtapeApprobationAchatSerializer, 'approbateur_nom'),
                (s.OrdreAssemblageSerializer, 'responsable_nom'),
                (s.EtapeOrdreSerializer, 'fait_par_nom'),
                (s.LotPrelevementSerializer, 'operateur_nom'),
                (s.GpsConsentRecordSerializer, 'technicien_nom'),
                (s.PositionTechnicienSerializer, 'technicien_nom'),
                (s.GeofenceAlertSerializer, 'technicien_nom')):
            with self.subTest(champ=f'{classe.__name__}.{cle}'):
                champ = classe().fields[cle]
                # L'objet lu porte la personne sous la relation du champ.
                objet = SimpleNamespace(**{champ.source: self.technicien})
                self.assertEqual(
                    champ.to_representation(champ.get_attribute(objet)), 'Hamza Chef')
                self.assertNotEqual(
                    champ.to_representation(self.commercial), self.commercial.username)

    def test_acht1503_les_lecteurs_nomment_la_personne_jamais_l_identifiant(self):
        """ACHT1503 — planning, charge, conflits, alertes GPS, synthèse,
        assistant, photos, calendrier, Gantt et bon d'assemblage : chacun est
        exécuté et dit « Hamza Chef », jamais l'identifiant du compte."""
        from django.contrib.contenttypes.models import ContentType

        from apps.installations import (
            activity_kitting, assembly_pdf, gps_tracking_service, planification_lot,
            selectors, selectors_assistant, synthese_chantiers,
        )
        from apps.installations.models import Intervention, Kit, OrdreAssemblage
        from apps.records.models import Attachment
        from apps.stock.models import EmplacementStock
        self._nommer_le_technicien()
        lundi = date(2026, 12, 21)
        camion = EmplacementStock.objects.create(company=self.company, nom='Camionnette A')
        poses = [Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose',
            technicien=self.technicien, date_prevue=lundi, camionnette=camion,
            created_by=self.directeur) for _ in range(2)]
        Attachment.objects.create(
            company=self.company, content_type=ContentType.objects.get_for_model(Intervention),
            object_id=poses[0].pk, file_key='k/1503', filename='p.jpg', mime='image/jpeg',
            uploaded_by=self.technicien)
        ordre = OrdreAssemblage.objects.create(
            company=self.company, reference='ASM-1503', responsable=self.technicien,
            kit=Kit.objects.create(company=self.company, nom='Coffret'))
        activity_kitting.log_creation(ordre, self.technicien)
        api = _auth(self.directeur)

        def lire(chemin, **params):
            r = api.get(f'/api/django/installations/{chemin}', params)
            self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
            return r.data

        def propositions():
            ctx = planification_lot.contexte_planification(
                self.company, [self.technicien], lundi, 1)
            return planification_lot.propositions_chantier(self.inst, ctx, lundi, 1, 3)

        def alerte_gps():
            with mock.patch.object(gps_tracking_service, '_notifier_responsables') as notifier:
                gps_tracking_service._notifier_sortie_perimetre(SimpleNamespace(
                    intervention=poses[0], technicien=self.technicien,
                    distance_site_km=4, rayon_attendu_km=1))
            return notifier.call_args.args[1:]

        def bon_d_assemblage():
            with mock.patch.object(assembly_pdf, '_render_html', return_value='') as rendu, \
                    mock.patch.object(assembly_pdf, '_html_to_pdf', return_value=b''):
                assembly_pdf.bon_assemblage_pdf(ordre)
            return rendu.call_args.args[1]['responsable']

        lecteurs = {
            'charge': lambda: selectors.plan_de_charge_equipes(self.company, lundi, lundi),
            'nivellement': lambda: selectors.nivellement_charge(
                self.company, lundi, lundi)['surcharges'],
            'conflits': lambda: selectors.conflits_affectation(self.company, lundi, lundi),
            'camionnettes': lambda: selectors.planning_camionnettes(self.company, lundi, lundi),
            'créneaux': propositions,
            'alerte GPS': alerte_gps,
            'synthèse': lambda: synthese_chantiers._nom_technicien(self.technicien),
            'assistant': lambda: selectors_assistant._nom(self.technicien),
            'photos': lambda: lire(f'interventions/{poses[0].pk}/photos/'),
            'calendrier': lambda: [
                ligne['technicien'] for ligne in lire('interventions/calendrier/')],
            'Gantt': lambda: lire('chantiers/gantt/'),
            "journal d'assemblage": lambda: list(
                ordre.activites.values_list('body', flat=True)),
            "bon d'assemblage": bon_d_assemblage,
        }
        for nom, lecteur in lecteurs.items():
            with self.subTest(lecteur=nom):
                texte = json.dumps(lecteur(), default=str, ensure_ascii=False)
                self.assertIn('Hamza Chef', texte)
                self.assertNotIn(self.technicien.username, texte)

    def test_entree_photo_sert_quatre_vignettes_et_le_compte_entier(self):
        """ACHT1413 — 9 photos du jour : le titre dit 9, quatre vignettes."""
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Attachment
        ct = ContentType.objects.get_for_model(self.inst)
        for n in range(9):
            Attachment.objects.create(
                company=self.company, content_type=ct, object_id=self.inst.id,
                file_key=f'k/1413-{n}', filename=f'p{n}.jpg', mime='image/jpeg',
                uploaded_by=self.directeur)
        r = self._fil(self.technicien)
        self.assertEqual(r.status_code, 200, r.data)
        photo = next(e for e in r.data['entrees'] if e['genre'] == 'photo')
        self.assertEqual(photo['titre'], '9 photos ajoutées')
        self.assertEqual(len(photo['vignettes']), 4)
        for v in photo['vignettes']:
            self.assertEqual(
                v['url'], f"/api/django/records/attachments/{v['id']}/download/")
        autre = next(e for e in r.data['entrees'] if e['genre'] == 'note')
        self.assertIsNone(autre['vignettes'])
        self.assertEqual(r.data['compteurs']['photos'], 9)

    def test_n2_le_compteur_photos_compte_celles_de_la_galerie(self):
        """Tour 5, N-2 — ROUGE sans la correction : « Photos 0 » au-dessus de
        trois photos. Celles que la galerie montre (choisies pour le client,
        jointes à l'intervention) s'ajoutent à celles jointes au chantier."""
        from django.contrib.contenttypes.models import ContentType
        from apps.installations.models import Intervention, PhotoClient
        from apps.records.models import Attachment
        pose = Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose',
            technicien=self.technicien)

        def joindre(objet, cle):
            return Attachment.objects.create(
                company=self.company, object_id=objet.pk,
                content_type=ContentType.objects.get_for_model(objet),
                file_key=f'k/{cle}', filename=f'{cle}.jpg', mime='image/jpeg',
                uploaded_by=self.technicien)
        for n in range(3):
            PhotoClient.objects.create(
                company=self.company, installation=self.inst, intervention=pose,
                attachment=joindre(pose, f'n2-{n}'), choisie_par=self.technicien,
                token=f'n2-{self.inst.pk}-{n}')
        galerie = _auth(self.directeur).get(f'{BASE}{self.inst.pk}/photos-client/')
        self.assertEqual(galerie.status_code, 200)
        self.assertEqual(len(galerie.json()['photos']), 3)
        self.assertEqual(self._fil(self.directeur).data['compteurs']['photos'], 3)
        joindre(self.inst, 'n2-chantier')
        self.assertEqual(self._fil(self.directeur).data['compteurs']['photos'], 4)

    def test_compteur_photos_images_du_chantier_et_de_ses_interventions(self):
        """Lot 4 — ROUGE sans la correction : une photo prise en intervention et
        non proposée au client n'était pas comptée. Mutants : le son d'un mémo,
        un PDF, un autre chantier ou une autre société comptés ⇒ échec."""
        from django.contrib.contenttypes.models import ContentType
        from apps.installations.models import Intervention
        from apps.records.models import Attachment

        def pose(inst):
            return Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                technicien=self.technicien)

        def joindre(objet, cle, mime='image/jpeg', company=None):
            Attachment.objects.create(
                company=company or self.company, object_id=objet.pk,
                content_type=ContentType.objects.get_for_model(objet),
                file_key=f'k/l4-{cle}', filename=cle, mime=mime,
                uploaded_by=self.technicien)
        une, deux = pose(self.inst), pose(self.inst)
        voisin = Installation.objects.create(
            company=self.company, reference='CH-L4-VOISIN', client=self.inst.client)
        joindre(une, 'a.jpg')
        joindre(deux, 'b.png', 'image/png')
        joindre(self.inst, 'c.jpg')
        joindre(une, 'memo.webm', 'audio/webm')
        joindre(une, 'plan.pdf', 'application/pdf')
        joindre(pose(voisin), 'd.jpg')
        joindre(une, 'e.jpg', company=_company())
        compteurs = self._fil(self.directeur).data['compteurs']
        self.assertEqual((compteurs['photos'], compteurs['documents']), (3, 1))  # le devis signé

    def _solde(self, ref, produit, qte, body, user=None):
        return InstallationActivity.objects.create(
            company=self.company, installation=self.inst, user=user or self.directeur,
            kind=InstallationActivity.Kind.NOTE, field='reservation_soldee_vente',
            old_value=ref, new_value=f'{produit}:{qte}', body=body)

    def test_acht1505_sorties_par_la_vente_regroupees_par_jour_et_par_cause(self):
        """Six lignes de magasinier → une ligne lisible ; le journal
        enregistré garde ses six lignes."""
        lignes = [self._solde('DEV-L5-01', p, 1, f'Réservation SKU-{p} soldée par DEV-L5-01 '
                              '(1 déjà sorti(s) par la vente).') for p in range(1, 7)]
        self._solde('DEV-L5-02', 9, 2, 'Réservation SKU-9 soldée par DEV-L5-02 '
                    '(2 déjà sorti(s) par la vente, reste 3 réservé(s)).')
        self._solde('DEV-L5-01', 1, -1, 'Réservation rouverte : SKU-1')
        r = self._fil(self.directeur)
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        sorties = {e['id']: e for e in r.data['entrees'] if e['id'].startswith('sortie-')}
        self.assertEqual(len(sorties), 3)
        une = sorties[f'sortie-{lignes[-1].id}']
        self.assertEqual(une['genre'], 'materiel')
        self.assertEqual(une['titre'], 'Matériel sorti du stock : 6 lignes')
        self.assertEqual(une['detail'], 'Sortie faite par la vente DEV-L5-01 : '
                         "rien d'autre à sortir du stock pour ces articles")
        textes = ' | '.join(f"{e['titre']} {e['detail']}" for e in r.data['entrees'])
        self.assertNotIn('soldée', textes)
        self.assertIn('Matériel sorti du stock : 1 ligne ', textes)
        self.assertIn('le reste est encore réservé', textes)
        self.assertIn('Matériel rendu au stock : 1 ligne ', textes)
        self.assertEqual(self.inst.activites.filter(
            field='reservation_soldee_vente').count(), 8)

    def test_acht1982_le_fil_et_l_ecran_materiel_disent_le_meme_compte(self):
        """Une prestation soldée par la vente n'est pas du matériel sorti."""
        from apps.installations.carte_chantier import comptes_materiel
        from apps.stock.models import Produit
        n = next(_seq)
        produits = [Produit.objects.create(
            company=self.company, nom=nom, sku=f'ACHT1982-{n}-{i}', role_devis=role,
            prix_vente=Decimal('10'), quantite_stock=0)
            for i, (nom, role) in enumerate((('Panneau 550 W', ''), ('Onduleur 5 kW', ''),
                                             ('Transport', 'transport')))]
        self.inst.bom = [{'produit_id': p.id, 'designation': p.nom, 'quantite': 1} for p in produits]
        self.inst.save(update_fields=['bom'])
        for p in produits:
            self._solde('DEV-L5-01', p.id, 1, f'Réservation {p.sku} soldée par DEV-L5-01 '
                        '(1 déjà sorti(s) par la vente).')
        total = comptes_materiel([self.inst])[self.inst.pk]['total']
        self.assertEqual(total, 2)
        self.assertEqual([e['titre'] for e in self._fil(self.directeur).data['entrees']
                          if e['id'].startswith('sortie-')],
                         [f'Matériel sorti du stock : {total} lignes'])

    def test_technicien_sans_entree_paiement(self):
        a, b = _avec_un_acompte()
        with a, b:
            r = self._fil(self.technicien)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data), set(CONTRAT['exemple_technicien']))
        self.assertNotIn('paiement', self._genres(r))
        self.assertIn('note', self._genres(r))
        self.assertNotIn('18600', json.dumps(r.data, default=str))

    def test_aucun_message_client_sans_source(self):
        r = self._fil(self.directeur)
        self.assertNotIn('message_client', self._genres(r))

    def test_compteurs_non_mesures(self):
        # D-CHL5-47 — le devis accepté est au bureau, jamais sur la page du
        # client ; un chantier annulé n'en liste aucun.
        vide = CONTRAT['exemple_vide']['compteurs']
        api = _auth(self.directeur)
        self.assertEqual(api.get(f'{BASE}{self.inst.id}/suivi-client/').data['documents'], [])
        vente = api.get(f'{BASE}{self.inst.id}/documents-vente/').data
        self.assertEqual([d['libelle'] for d in vente['documents']], ['Devis accepté'])
        r = self._fil(self.directeur)
        self.assertEqual(r.data['compteurs'], {**vide, 'documents': len(vente['documents'])})
        Installation.objects.filter(pk=self.inst.pk).update(annule=True)
        self.assertEqual(self._fil(self.directeur).data['compteurs'], vide)
        self.assertEqual(r.data['page'], 1)
        self.assertEqual(r.data['suite'], 0)

    def test_nombre_de_requetes_constant(self):
        client = _auth(self.directeur)
        url = f'{BASE}{self.inst.id}/fil/'
        client.get(url)
        with CaptureQueriesContext(connection) as peu:
            client.get(url)
        for i in range(15):
            self._noter(f'note {i}')
        with CaptureQueriesContext(connection) as beaucoup:
            client.get(url)
        self.assertEqual(len(beaucoup), len(peu))

    def test_pagination_et_suite(self):
        for i in range(25):
            self._noter(f'note {i}')
        r = self._fil(self.directeur)
        total = len(r.data['entrees']) + r.data['suite']
        self.assertEqual(len(r.data['entrees']), 20)
        r2 = self._fil(self.directeur, page=2)
        self.assertEqual(r2.data['page'], 2)
        self.assertEqual(len(r2.data['entrees']) + r2.data['suite'], total - 20)
        self.assertEqual(self._fil(self.directeur, page='x').status_code, 400)

    def test_autre_societe_404(self):
        autre = _company()
        call_command('init_roles', verbosity=0)
        intrus = User.objects.create_user(
            username=f'acht1003-x-{next(_seq)}', password='x', company=autre,
            role=Role.objects.get(company=autre, nom='Directeur'))
        self.assertEqual(self._fil(intrus).status_code, 404)

    def test_technicien_affecte_par_intervention_lit_le_detail(self):
        """CRITIQUE I3 — le technicien affecté par une intervention lit la fiche
        (200) : il lit aussi son fil et son suivi client ; l'argent lui reste un
        refus simple (403), pas un 404. Un technicien non affecté : 404."""
        from apps.installations.models import Intervention
        from apps.installations.argent_chantier import MESSAGE_REFUS
        affecte = self._user('Technicien')
        etranger = self._user('Technicien')
        Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose',
            date_prevue=date(2026, 12, 21), technicien=affecte)
        api = _auth(affecte)
        self.assertEqual(api.get(f'{BASE}{self.inst.id}/').status_code, 200)
        r = self._fil(affecte)
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        self.assertNotIn('paiement', self._genres(r))
        self.assertEqual(api.get(f'{BASE}{self.inst.id}/suivi-client/').status_code, 200)
        argent = api.get(f'{BASE}{self.inst.id}/argent/')
        self.assertEqual(argent.status_code, 403)
        self.assertEqual(str(argent.data['detail']), MESSAGE_REFUS)
        self.assertEqual(self._fil(etranger).status_code, 404)

    def test_page_non_ascii_refusee_en_clair(self):
        """CRITIQUE (facultatif) — ``'²'.isdigit()`` est vrai mais ``int('²')``
        lève : 400 en clair, jamais 500."""
        for page in ('²', '٣', '0', '-1'):
            self.assertEqual(self._fil(self.directeur, page=page).status_code, 400, page)

    def test_pastille_materiel_meme_compte_que_l_ecran_materiel(self):
        """La pastille du fil et l'écran Matériel lisent LA même source. ROUGE
        sans la correction : la pastille comptait les lignes du bon fournisseur
        (ici 1 / 1) quand l'écran disait 1 / 2."""
        from django.utils.timezone import localdate

        from apps.stock.models import (
            BonCommandeFournisseur, Fournisseur, LigneBonCommandeFournisseur,
            Produit,
        )
        four = Fournisseur.objects.create(company=self.company, nom='Atlas Elec')
        coffret, cable = [Produit.objects.create(
            company=self.company, nom=nom, sku=f'FIL-{next(_seq)}',
            prix_vente=Decimal('10'), prix_achat=Decimal('5'), quantite_stock=stock)
            for nom, stock in (('Coffret AC', 0), ('Câble 6', 100))]
        self.inst.bom = [
            {'produit_id': coffret.id, 'designation': 'Coffret', 'quantite': 1.0},
            {'produit_id': cable.id, 'designation': 'Câble', 'quantite': 10.0}]
        self.inst.save(update_fields=['bom'])
        bon = BonCommandeFournisseur.objects.create(
            company=self.company, reference=f'BCF-FIL-{next(_seq)}', fournisseur=four,
            statut=BonCommandeFournisseur.Statut.BROUILLON,
            chantier_origine=self.inst)
        LigneBonCommandeFournisseur.objects.create(
            bon_commande=bon, produit=coffret, quantite=1, quantite_recue=1,
            prix_achat_unitaire=Decimal('5'))
        ecran = _auth(self.directeur).get(f'{BASE}materiel/')
        self.assertEqual(ecran.status_code, 200, ecran.data)
        ligne = next(c for c in ecran.data['chantiers']
                     if c['installation_id'] == self.inst.id)
        self.assertEqual((ligne['articles_ok'], ligne['articles_total']), (1, 2))
        # Un bon sans date de commande a sa ligne : au brouillon, puis parti à sa date d'envoi.

        def du_bon():
            return next((e['titre'], e['date_heure'][:10]) for e in self._fil(self.directeur).data['entrees']
                        if e['id'] == f'mat-{bon.id}')
        self.assertEqual(du_bon(), ('Commande en préparation (brouillon) : 1 ligne',
                                    localdate(bon.date_creation).isoformat()))
        BonCommandeFournisseur.objects.filter(pk=bon.pk).update(
            statut=BonCommandeFournisseur.Statut.ENVOYE, date_envoi='2026-10-26')
        self.assertEqual(du_bon(), ('Matériel commandé : 1 ligne', '2026-10-26'))
        fil = self._fil(self.directeur)
        self.assertEqual(fil.data['compteurs']['materiel'],
                         {'recu': ligne['articles_ok'], 'total': ligne['articles_total']})
