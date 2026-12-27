"""ACHT1340 / ACHT1360 — « Ma journée » : compteurs par arrêt, ``bilan_du_jour``
et ``demain`` de ``GET interventions/ma-tournee/``.

Nouveau fichier car : module neuf ``journee_terrain.py``.

Run :
    python manage.py test apps.installations.tests_journee_terrain -v2
"""
import itertools
import json
from datetime import datetime, timedelta, timezone as dt_timezone
from pathlib import Path

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from django.utils.timezone import localdate
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import (
    ChantierChecklistItem, ComponentSerial, Equipe, Installation, Intervention,
    InterventionPreparation, PreparationMaterielLigne, ShotListSlot,
)
from apps.records.models import Attachment

User = get_user_model()
_seq = itertools.count(1)
URL = '/api/django/installations/interventions/ma-tournee/'
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'ma_tournee_journee.json').read_text(encoding='utf-8'))
MOTS_DE_PRIX = ('prix', 'tarif', 'montant', 'marge', 'cout', 'achat', 'ttc',
                'budget', 'valeur')
CLES_ARRET = ('jour_chantier', 'photos_demandees', 'checklist', 'series', 'bilan_du_jour')


def _cles(valeur):
    """Toutes les clés d'une réponse, à toute profondeur."""
    if isinstance(valeur, dict):
        for cle, sous in valeur.items():
            yield cle
            yield from _cles(sous)
    elif isinstance(valeur, list):
        for sous in valeur:
            yield from _cles(sous)


class JourneeTerrainTests(TestCase):
    def setUp(self):
        from authentication.models import Company
        n = next(_seq)
        self.company = Company.objects.create(slug=f'jt-co-{n}', nom=f'JT {n}')
        self.user = User.objects.create_user(
            username=f'jt-{n}', password='x', company=self.company,
            role_legacy='technicien')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.jour = localdate()
        ShotListSlot.objects.create(
            company=self.company, cle='avant', libelle='Avant', phase='avant',
            obligatoire=True, ordre=0)
        ShotListSlot.objects.create(
            company=self.company, cle='apres', libelle='Après', phase='apres',
            obligatoire=True, ordre=1)
        self.inst = self._chantier('JT-1')

    def _chantier(self, ref):
        return Installation.objects.create(
            company=self.company, reference=ref,
            statut=Installation.Statut.EN_COURS)

    def _iv(self, inst=None, jour=None, **kw):
        return Intervention.objects.create(
            company=self.company, installation=inst or self.inst,
            statut=Intervention.Statut.PRETE, date_prevue=jour or self.jour,
            **{'type_intervention': Intervention.Type.POSE,
               'technicien': self.user, **kw})

    def _photo(self, cible, nom='x.jpg', mime='image/jpeg'):
        Attachment.objects.create(
            company=self.company,
            content_type=ContentType.objects.get_for_model(type(cible)),
            object_id=cible.pk, file_key=f'k/{next(_seq)}', filename=nom,
            mime=mime)

    def _lire(self, jour=None):
        r = self.api.get(URL, {'date': str(jour or self.jour)})
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        return r.data

    # ── contrat ──────────────────────────────────────────────────────────
    def test_la_reponse_suit_le_contrat_sans_cle_retiree(self):
        self._iv()
        data = self._lire()
        exemple = CONTRAT['exemple']
        self.assertEqual(set(data), {'date', 'stops', 'demain', 'fuseau', 'journee_terminee_le'})
        self.assertIsNone(data['journee_terminee_le'])
        self.assertEqual(data['fuseau'], 'Africa/Casablanca')
        stop = data['stops'][0]
        for cle in exemple['stops'][0]:  # clés du contrat, dont les 4 neuves
            self.assertIn(cle, stop)
        for cle in ('id', 'statut', 'installation', 'technicien', 'date_prevue',
                    'itineraire_url', 'site_lat', 'site_lng', 'crew_time'):
            self.assertIn(cle, stop)  # forme d'avant : aucune clé retirée
        self.assertEqual(set(stop['bilan_du_jour']),
                         set(exemple['stops'][0]['bilan_du_jour']))
        self.assertEqual(set(stop['series']),
                         set(exemple['stops'][0]['series']))

    def test_demande_de_materiel_envoyee_relue_sur_l_arret(self):
        """Envoyée depuis « Ma journée », elle se relit au rechargement ; celle
        d'un collègue, un brouillon ou une demande décidée ne s'y lit pas."""
        from apps.installations.models import DemandeAchat, DemandeAchatLigne
        autre = User.objects.create_user(
            username=f'jt-autre-{next(_seq)}', password='x', company=self.company,
            role_legacy='technicien')

        def demander(designation, quantite, auteur=self.user, statut='soumise'):
            n = next(_seq)
            da = DemandeAchat.objects.create(
                company=self.company, reference=f'DA-JT-{n}', objet='Besoin non prévu',
                chantier=self.inst, created_by=auteur, statut=statut)
            DemandeAchatLigne.objects.create(
                demande=da, designation=designation, quantite=quantite)
            return da

        self._iv()
        lue = lambda: self._lire()['stops'][0]['demande_materiel']  # noqa: E731
        demander('Câble du collègue', 5, auteur=autre)
        demander('Brouillon', 1, statut='brouillon')
        self.assertIsNone(lue())
        da = demander('Crochet de toit', 3)
        self.assertEqual(lue(), CONTRAT['exemple_demande_materiel'])
        demander('Connecteur MC4', 1)
        self.assertEqual(lue(), {'designation': 'Connecteur MC4', 'quantite': 1, 'autres': 1})
        DemandeAchat.objects.filter(company=self.company).exclude(pk=da.pk).update(statut='refusee')
        self.assertEqual(lue()['designation'], 'Crochet de toit')

    # ── état servi par arrêt : la journée finie, sans recalcul à l'écran ───
    def test_le_refus_de_terminee_est_servi_apres_le_retour_avec_sa_partie(self):
        """B4-02 — la vraie raison du serveur, avec la partie qui la lève."""
        iv = self._iv()  # photos obligatoires « avant » et « après » absentes
        self.assertNotIn('refus_terminee', self._lire()['stops'][0])  # retour pas noté
        Intervention.objects.filter(pk=iv.pk).update(retour_depot_le=self._a(17))
        refus = self._lire()['stops'][0]['refus_terminee']
        self.assertEqual(refus['partie'], 'photos')
        self.assertIn('Photos obligatoires manquantes', refus['motif'])
        self._photo(iv, 'slot:avant|a.jpg')
        self._photo(iv, 'slot:apres|b.jpg')
        self.assertEqual(self._lire()['stops'][0]['refus_terminee'],
                         {'motif': None, 'partie': None})
        Intervention.objects.filter(pk=iv.pk).update(
            statut=Intervention.Statut.A_PREPARER)
        refus = self._lire()['stops'][0]['refus_terminee']
        self.assertEqual(refus['partie'], 'prep')
        self.assertIn('Tout est chargé', refus['motif'])

    def _a(self, heure, minute=0, jours=0):
        midi = timezone.localtime().replace(hour=12, minute=0, second=0, microsecond=0)
        return midi.replace(hour=heure, minute=minute) - timedelta(days=jours)

    def _fins(self):
        return {s['id']: (s['journee_terminee_le'], s['suivi_arrete_le']) for s in self._lire()['stops']}

    def test_retour_note_avant_l_arrivee_la_journee_de_l_arret_est_finie(self):
        """Horloges décalées : retour 02:37, arrivée 08:12 — le serveur refusait
        déjà toute position ; l'arrêt le dit. Finir l'un ne ferme pas l'autre."""
        fin = self._a(2, 37)
        a = self._iv(depart_depot_le=self._a(7, 30), arrivee_site_le=self._a(8, 12), retour_depot_le=fin)
        b = self._iv(inst=self._chantier('JT-2'))
        self.assertEqual(self._fins(), {a.pk: (fin.isoformat(),) * 2, b.pk: (None, fin.isoformat())})
        # Nouveau départ, sur l'arrêt pas encore revenu : son suivi repart, l'autre reste fini.
        Intervention.objects.filter(pk=b.pk).update(depart_depot_le=self._a(9))
        fins = self._fins()
        self.assertEqual(fins[b.pk], (None, None))
        self.assertEqual(fins[a.pk][0], fin.isoformat())

    def test_arret_reporte_apres_un_retour_de_la_veille_est_ouvert(self):
        iv = self._iv(depart_depot_le=self._a(7, 30, 1), arrivee_site_le=self._a(8, 12, 1),
                      retour_depot_le=self._a(17, 0, 1))
        self.assertEqual(self._fins(), {iv.pk: (None, None)})

    def test_le_bureau_dit_le_meme_etat_que_le_telephone(self):
        """« Aujourd'hui » lisait l'ordre des heures : « sur site depuis 08:12 »
        après une journée terminée (retour noté 02:37)."""
        from apps.installations.synthese_chantiers import _journee

        def etat(**heures):
            j = _journee([Intervention(date_prevue=self.jour, statut='sur_site', **heures)], timezone.localtime())
            return j['statut'], j['etat_libelle']
        sorties = {'depart_depot_le': self._a(7, 30), 'arrivee_site_le': self._a(8, 12)}
        self.assertEqual(etat(**sorties), ('sur_site', 'sur site depuis 08:12'))
        self.assertEqual(etat(**sorties, retour_depot_le=self._a(2, 37)), ('rentre', 'rentrée à 02:37'))
        # Reportée après le retour de la veille : ouverte de nouveau, un nouveau départ la remet en route.
        self.assertEqual(etat(**sorties, retour_depot_le=self._a(17, 0, 1)), ('sur_site', 'sur site depuis 08:12'))
        veille = {'depart_depot_le': self._a(7, 30, 1), 'arrivee_site_le': self._a(8, 12, 1),
                  'retour_depot_le': self._a(17, 0, 1)}
        self.assertEqual(etat(**veille), ('dispo', None))

    # ── ACHT1516 — « Appeler le client », derrière la règle de contact ────
    def _avec_contact(self, **lead_kw):
        from apps.crm.models import Lead
        lead = Lead.objects.create(company=self.company, nom='Atlas', **lead_kw)
        Installation.objects.filter(pk=self.inst.pk).update(
            lead=lead, contact_site_nom='M. Atlas', contact_site_telephone='0612345678')
        self._iv()
        return self._lire()['stops'][0]

    def test_contact_du_site_servi_pour_appeler_le_client(self):
        stop = self._avec_contact()
        self.assertEqual(stop['contact_site'], CONTRAT['exemple']['stops'][0]['contact_site'])
        self.assertEqual(stop['contact_site_telephone'], '0612345678')

    def test_contact_refuse_aucun_numero_par_aucune_cle(self):
        """Mutant : servir le numéro malgré ``ne_plus_contacter`` ⇒ échec."""
        stop = self._avec_contact(ne_plus_contacter=True)
        self.assertEqual(stop['contact_site'], CONTRAT['exemple_contact_refuse'])
        self.assertIsNone(stop['contact_site_telephone'])
        self.assertIsNone(stop['contact_site_nom'])
        self.assertNotIn('0612345678', json.dumps(stop, default=str))

    def test_contact_refuse_aucun_numero_sur_la_liste_ni_la_fiche_d_intervention(self):
        """ACHT1516 — UNE règle (``telephone_servi_au_terrain``) pour tout
        lecteur hors Ma journée : ``GET interventions/``, ``GET
        interventions/<id>/``, l'en-tête de la fiche et le compte rendu
        imprimé. Client opposé : rien au Technicien ; le bureau ne garde que
        le champ qu'il saisit (ACHT1923) ; client joignable : le numéro sort."""
        from django.core.management import call_command

        from apps.installations.entete_chantier import client_site
        from apps.installations.intervention_pdf import _telephone_imprime
        from apps.installations.journee_terrain import telephone_servi_au_terrain
        from apps.roles.models import Role
        call_command('init_roles', verbosity=0)
        self.user.role = Role.objects.get(company=self.company, nom='Technicien')
        self.user.save(update_fields=['role'])
        bureau = User.objects.create_user(
            username=f'jt-bureau-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom='Directeur'))
        base = URL.replace('ma-tournee/', '')
        stop = self._avec_contact()
        for url in (base, f"{base}{stop['id']}/"):
            r = self.api.get(url)
            self.assertEqual(r.status_code, 200, url)
            self.assertIn('0612345678', json.dumps(r.data, default=str), url)
        inst = Installation.objects.select_related('lead', 'client').get(pk=self.inst.pk)
        type(inst.lead).objects.filter(pk=inst.lead_id).update(ne_plus_contacter=True)
        for url in (base, f"{base}{stop['id']}/"):
            r = self.api.get(url)
            self.assertEqual(r.status_code, 200, url)
            self.assertNotIn('0612345678', json.dumps(r.data, default=str), url)
        inst = Installation.objects.select_related('lead', 'client').get(pk=self.inst.pk)
        self.assertIsNone(telephone_servi_au_terrain(inst, self.user, '0612345678'))
        self.assertEqual(telephone_servi_au_terrain(inst, bureau, '0612345678'), '0612345678')
        for compte in (self.user, bureau):
            self.assertIsNone(client_site(inst, compte)['telephone'])
        self.assertEqual(_telephone_imprime(inst, '0612345678'), '')
        # Critique tour 4 — la fiche du chantier (détail et liste) ne sert pas
        # non plus ce numéro au terrain ; le bureau, lui, le garde.
        fiche = f'/api/django/installations/chantiers/{inst.pk}/'
        from types import SimpleNamespace

        from .serializers import InstallationSerializer
        servi = InstallationSerializer(
            inst, context={'request': SimpleNamespace(user=self.user)}).to_representation(inst)
        self.assertIsNone(servi['contact_site_telephone'])
        self.api.force_authenticate(bureau)
        self.assertEqual(self.api.get(fiche).data['contact_site_telephone'], '0612345678')

    def test_contact_refuse_aucun_numero_sur_le_rapport_de_production(self):
        """ACHT1516 — le rapport de production, ouvert à tout lecteur du
        module, passe par la même règle. Client opposé : aucun numéro, le reste
        du document inchangé. Mutant : imprimer ``client.telephone`` brut ⇒
        échec."""
        from unittest import mock

        from apps.crm.models import Client, Lead
        from apps.installations.energy_report import render_energy_report_pdf
        lead = Lead.objects.create(company=self.company, nom='Atlas')
        client = Client.objects.create(
            company=self.company, nom='Atlas', telephone='0661000000')
        Installation.objects.filter(pk=self.inst.pk).update(
            lead=lead, client=client, puissance_installee_kwc='5.50',
            contact_site_nom='M. Atlas', contact_site_telephone='0612345678')

        def rapport():
            inst = Installation.objects.get(pk=self.inst.pk)
            with mock.patch('apps.ventes.utils.pdf._html_to_pdf', side_effect=lambda html: html):
                return render_energy_report_pdf(inst, {})
        joignable = rapport()
        self.assertIn('0661000000', joignable)
        Lead.objects.filter(pk=lead.pk).update(ne_plus_contacter=True)
        oppose = rapport()
        for numero in ('0661000000', '0612345678'):
            self.assertNotIn(numero, oppose)
        self.assertEqual(oppose, joignable.replace('<br>0661000000', ''))

    def test_sans_contact_null_et_nom_seul_sans_appel(self):
        self._iv()
        self.assertIsNone(self._lire()['stops'][0]['contact_site'])
        Installation.objects.filter(pk=self.inst.pk).update(contact_site_nom='Gardien')
        self.assertEqual(self._lire()['stops'][0]['contact_site'], {
            'nom': 'Gardien', 'telephone': None, 'peut_appeler': False, 'motif': None})

    def test_client_nom_prenom_puis_nom(self):
        """ACHT1445 — « Omar Tazi », jamais « Tazi Omar » ; sans prénom, le
        seul nom, sans espace parasite."""
        from apps.crm.models import Client
        client = Client.objects.create(
            company=self.company, nom='Tazi', prenom='Omar',
            email=f'jt-{next(_seq)}@example.invalid')
        Installation.objects.filter(pk=self.inst.pk).update(client=client)
        self._iv()
        self.assertEqual(self._lire()['stops'][0]['client_nom'], 'Omar Tazi')
        Client.objects.filter(pk=client.pk).update(prenom='')
        self.assertEqual(self._lire()['stops'][0]['client_nom'], 'Tazi')

    def test_aucune_cle_de_prix_dans_la_reponse_entiere(self):
        iv = self._iv()
        veille = self._iv(jour=self.jour + timedelta(days=1))
        prep = InterventionPreparation.objects.create(
            company=self.company, intervention=veille)
        PreparationMaterielLigne.objects.create(
            company=self.company, preparation=prep, designation='Rail',
            quantite_requise=4)
        self._photo(iv)
        data = self._lire()
        self.assertIsNotNone(data['demain'])
        for cle in _cles(data):
            for mot in MOTS_DE_PRIX:
                self.assertNotIn(mot, cle.lower(), cle)

    # ── compteurs ────────────────────────────────────────────────────────
    def test_compteurs_justes_et_photos_d_un_autre_chantier_ignorees(self):
        iv = self._iv()
        autre = self._iv(inst=self._chantier('JT-2'))
        self._photo(iv, 'slot:avant|a.jpg')
        self._photo(iv, 'b.jpg')
        for _ in range(5):  # le mutant : compter les photos d'ailleurs
            self._photo(autre, 'slot:apres|c.jpg')
        ChantierChecklistItem.objects.create(
            company=self.company, installation=self.inst, cle='a',
            libelle='A', fait=True)
        ChantierChecklistItem.objects.create(
            company=self.company, installation=self.inst, cle='b',
            libelle='B', fait=False)
        for n in ('S1', 's1', 'S2'):  # 's1' = doublon de 'S1'
            ComponentSerial.objects.create(
                company=self.company, intervention=iv, numero_serie=n)
        ComponentSerial.objects.create(
            company=self.company, intervention=iv, numero_serie='')
        ComponentSerial.objects.create(
            company=self.company, intervention=autre, numero_serie='Z9')
        stop = next(s for s in self._lire()['stops'] if s['id'] == iv.pk)
        self.assertEqual(stop['photos_demandees'], {'faits': 1, 'total': 2})
        self.assertEqual(stop['checklist'], {'faits': 1, 'total': 2})
        self.assertEqual(stop['series']['faits'], 2)
        self.assertEqual(stop['series']['jour'], 3)
        self.assertIsNone(stop['series']['total'])
        bilan = stop['bilan_du_jour']
        self.assertEqual(bilan['photos'], 2)
        self.assertEqual(bilan['checklist'], {'faits': 1, 'total': 2})
        self.assertEqual((bilan['series_jour'], bilan['series_total']), (3, 2))
        self.assertIsNone(bilan['panneaux_poses'])

    def test_les_sons_des_memos_ne_comptent_pas_comme_photos(self):
        """RF2-3 : 2 images et 2 sons joints -> « 2 photos », en Fin de journée
        comme sur « Aujourd'hui » (même ``bilan_du_jour.photos``)."""
        iv = self._iv()
        self._photo(iv, 'slot:avant|a.jpg')
        self._photo(iv, 'b.png', mime='image/png')
        self._photo(iv, 'memo-1.wav', mime='audio/wav')
        self._photo(iv, 'memo-2.webm', mime='audio/webm')
        stop = next(s for s in self._lire()['stops'] if s['id'] == iv.pk)
        self.assertEqual(stop['bilan_du_jour']['photos'], 2)
        self.assertEqual(stop['photos_demandees'], {'faits': 1, 'total': 2})

    def test_checklist_du_jour_distincte_de_celle_du_chantier(self):
        """ACHT1416 : 5 points faits hier + 2 aujourd'hui sur 9 -> 2 le jour,
        7 pour le chantier ; la clé ``checklist`` garde son sens."""
        from django.utils import timezone
        iv = self._iv()
        maintenant = timezone.now()
        for n in range(9):
            ChantierChecklistItem.objects.create(
                company=self.company, installation=self.inst, cle=f'k{n}',
                libelle=f'K{n}', fait=n < 7,
                fait_le=(maintenant if n < 2 else maintenant - timedelta(days=1)
                         ) if n < 7 else None)
        stop = next(s for s in self._lire()['stops'] if s['id'] == iv.pk)
        bilan = stop['bilan_du_jour']
        self.assertEqual(stop['checklist'], {'faits': 7, 'total': 9})
        self.assertEqual(bilan['checklist'], {'faits': 7, 'total': 9})
        self.assertEqual(bilan['checklist_jour'], {'faits': 2, 'total': 9})

    def _nomenclature(self, inst, lignes):
        from apps.stock.models import Categorie, Produit
        bom = []
        for nom, type_eq, qte in lignes:
            cat, _ = Categorie.objects.get_or_create(
                company=self.company, nom=f'Cat {type_eq}',
                defaults={'type_equipement': type_eq})
            p = Produit.objects.create(
                company=self.company, nom=nom, sku=f'S-{next(_seq)}',
                categorie=cat, prix_vente=100)  # prix_vente : NOT NULL en base
            bom.append({'produit_id': p.pk, 'designation': nom,
                        'quantite': qte})
        inst.bom = bom
        inst.save(update_fields=['bom'])

    def test_total_des_series_attendues_par_arret_comme_l_endpoint(self):
        """ACHT1414 — 12 panneaux + 1 onduleur attendus (la structure ne porte
        pas de série) : même chiffre que ``serials-attendus``, null sans
        nomenclature."""
        from apps.installations.selectors import serials_attendus_intervention
        iv = self._iv()
        self._nomenclature(self.inst, [
            ('Panneau', 'panneau', 12), ('Onduleur', 'onduleur', 1),
            ('Rail', 'structure', 30)])
        sans = self._iv(inst=self._chantier('JT-vide'))
        stops = {s['id']: s for s in self._lire()['stops']}
        self.assertEqual(stops[iv.pk]['series']['total'], 13)
        self.assertEqual(stops[iv.pk]['series']['total'],
                         serials_attendus_intervention(iv)['nb_attendus'])
        self.assertIsNone(stops[sans.pk]['series']['total'])
        self.assertIsNone(stops[sans.pk]['bilan_du_jour']['panneaux_poses'])

    def test_series_relevees_le_compte_de_la_capture_et_de_la_fiche(self):
        """Le parc compte, un numéro repris au parc ne compte qu'une fois, une
        pièce sans numéro attendu (rail) ne compte pas, et un article ne
        dépasse pas son attendu : 2 panneaux + 1 onduleur sur 3."""
        from apps.installations.entete_chantier import series_chantier
        from apps.installations.selectors import serials_attendus_intervention
        from apps.sav.models import Equipement
        iv = self._iv()
        self._nomenclature(self.inst, [
            ('Panneau', 'panneau', 2), ('Onduleur', 'onduleur', 1), ('Rail', 'structure', 30)])
        panneau, onduleur, rail = [x['produit_id'] for x in self.inst.bom]
        for produit_id, numero, nom in ((panneau, 'P1', ''), (panneau, 'P2', ''), (panneau, 'P3', ''),
                                        (rail, 'R1', ''), (None, 'O1', 'onduleur')):
            ComponentSerial.objects.create(
                company=self.company, intervention=iv, produit_id=produit_id,
                designation=nom, numero_serie=numero)
        for produit_id, numero in ((onduleur, 'o1'), (panneau, 'P4')):
            Equipement.objects.create(
                company=self.company, installation=self.inst,
                produit_id=produit_id, numero_serie=numero)
        series = next(s for s in self._lire()['stops'] if s['id'] == iv.pk)['series']
        self.assertEqual((series['faits'], series['total']), (3, 3))
        capture = serials_attendus_intervention(iv)
        self.assertEqual((capture['nb_releves'], capture['nb_attendus']), (3, 3))
        directeur = User.objects.create_user(
            username=f'jt-d-{next(_seq)}', password='x', company=self.company, role_legacy='admin')
        fiche = series_chantier(self.inst, directeur)
        self.assertEqual((fiche['nb_releves'], fiche['nb_attendus']), (3, 3))

    # ── ACHT1517 — bilan du soir : panneaux posés, chantier nettoyé ───────
    def test_panneaux_poses_series_de_panneaux_de_cet_arret_seulement(self):
        from apps.stock.models import Produit
        iv = self._iv()
        hier = self._iv(jour=localdate() - timedelta(days=1))
        self._nomenclature(self.inst, [('Panneau 585', 'panneau', 4),
                                       ('Onduleur 5k', 'onduleur', 1)])
        panneau = Produit.objects.get(company=self.company, nom='Panneau 585')
        onduleur = Produit.objects.get(company=self.company, nom='Onduleur 5k')
        for n in ('P1', 'p1', 'P2'):  # 'p1' = doublon de 'P1'
            ComponentSerial.objects.create(
                company=self.company, intervention=iv, produit=panneau,
                numero_serie=n)
        ComponentSerial.objects.create(  # un onduleur n'est pas un panneau
            company=self.company, intervention=iv, produit=onduleur,
            numero_serie='OND1')
        ComponentSerial.objects.create(  # série sans produit : type inconnu
            company=self.company, intervention=iv, numero_serie='X1')
        ComponentSerial.objects.create(  # posé la veille : pas ce soir
            company=self.company, intervention=hier, produit=panneau,
            numero_serie='P9')
        stop = next(s for s in self._lire()['stops'] if s['id'] == iv.pk)
        self.assertEqual(stop['bilan_du_jour']['panneaux_poses'], 2)

    def test_chantier_nettoye_seulement_par_la_photo_de_ce_creneau(self):
        iv = self._iv()
        autre = self._iv(inst=self._chantier('JT-N'))
        self._photo(iv, 'slot:toiture_apres|a.jpg')
        self._photo(autre, 'slot:chantier_nettoye|ailleurs.jpg')
        stop = next(s for s in self._lire()['stops'] if s['id'] == iv.pk)
        self.assertIs(stop['bilan_du_jour']['chantier_nettoye'], False)
        self._photo(iv, 'slot:chantier_nettoye|propre.jpg')
        stop = next(s for s in self._lire()['stops'] if s['id'] == iv.pk)
        self.assertIs(stop['bilan_du_jour']['chantier_nettoye'], True)

    # ── ACHT1529 — clés de droit des gestes du bureau ────────────────────
    def test_cles_de_droit_servies_sur_chaque_arret(self):
        self._iv()
        stop = self._lire()['stops'][0]
        for cle in ('peut_valider', 'peut_annuler', 'peut_redater'):
            self.assertIsInstance(stop[cle], bool, cle)

    # ── ACHT1903 — photos proposées pour le client ───────────────────────
    def test_photos_client_comptees_par_arret(self):
        from apps.installations.models import PhotoClient
        iv = self._iv()
        autre = self._iv(inst=self._chantier('JT-P'))
        stop = next(s for s in self._lire()['stops'] if s['id'] == iv.pk)
        self.assertEqual(stop['photos_client'], {'choisies': 0, 'acceptees': 0, 'max': 3})
        for cible, etat in ((iv, 'choisie'), (iv, 'acceptee'), (iv, 'retiree'), (autre, 'choisie')):
            self._photo(cible, f'p{next(_seq)}.jpg')
            PhotoClient.objects.create(
                company=self.company, installation=cible.installation, intervention=cible,
                attachment=Attachment.objects.order_by('-id').first(), etat=etat,
                token=f'jeton-{next(_seq)}')
        stop = next(s for s in self._lire()['stops'] if s['id'] == iv.pk)
        self.assertEqual(stop['photos_client'], {'choisies': 1, 'acceptees': 1, 'max': 3})

    def test_cable_archive_hors_parc_jamais_compte(self):
        """Critique C3 — un câble ARCHIVÉ (type hors parc) ne porte pas de
        série : 12 panneaux seulement, le chiffre de ``serials-attendus``."""
        from apps.installations.selectors import serials_attendus_intervention
        from apps.stock.models import Produit
        iv = self._iv()
        self._nomenclature(self.inst, [
            ('Panneau', 'panneau', 12), ('Câble', 'cable', 40)])
        Produit.objects.filter(
            pk=self.inst.bom[1]['produit_id']).update(is_archived=True)
        stop = {s['id']: s for s in self._lire()['stops']}[iv.pk]
        self.assertEqual(stop['series']['total'], 12)
        self.assertEqual(stop['series']['total'],
                         serials_attendus_intervention(iv)['nb_attendus'])

    def test_requetes_du_total_independantes_du_nombre_d_arrets(self):
        """ACHT1414 — les lectures de produits du total ne dépendent pas du
        nombre d'arrêts (une seule : produits et type de leur catégorie)."""
        def requetes_produits():
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(self.api.get(URL, {'date': str(self.jour)}
                                              ).status_code, 200)
            return sum(1 for q in ctx.captured_queries
                       if 'stock_produit' in q['sql'])
        self._iv()
        self._nomenclature(self.inst, [('Panneau', 'panneau', 4)])
        requetes_produits()
        avec_1 = requetes_produits()
        for k in range(5):
            inst = self._chantier(f'JT-t{k}')
            self._nomenclature(inst, [(f'Pan{k}', 'panneau', 2)])
            self._iv(inst=inst)
        self.assertEqual(requetes_produits(), avec_1)

    def test_sans_source_le_compteur_est_null_jamais_zero(self):
        ShotListSlot.objects.filter(company=self.company).delete()
        self._iv()
        stop = self._lire()['stops'][0]
        self.assertIsNone(stop['photos_demandees'])
        self.assertIsNone(stop['checklist'])
        self.assertIsNone(stop['bilan_du_jour']['checklist'])
        self.assertIsNone(stop['bilan_du_jour']['checklist_jour'])
        self.assertIsNone(stop['bilan_du_jour']['panneaux_poses'])

    def test_duree_sur_site_null_sans_arrivee_declaree(self):
        iv = self._iv(
            depart_gps_lat='33.5', depart_gps_lng='-7.5',
            arrivee_gps_lat='33.6', arrivee_gps_lng='-7.4')  # GPS seul
        stop = self._lire()['stops'][0]
        self.assertIsNone(stop['bilan_du_jour']['duree_sur_site_min'])
        arrivee = timezone.now() - timedelta(hours=8, minutes=10)
        Intervention.objects.filter(pk=iv.pk).update(
            arrivee_site_le=arrivee, retour_depot_le=arrivee + timedelta(
                hours=8, minutes=10))
        stop = self._lire()['stops'][0]
        self.assertEqual(stop['bilan_du_jour']['duree_sur_site_min'], 490)

    def test_duree_sur_site_des_l_arrivee_sans_retour_declare(self):
        """Tour 2 — arrivée d'aujourd'hui, retour pas encore déclaré : la durée
        court depuis l'arrivée (calculée par ``_duree_sur_site``)."""
        from apps.installations.journee_terrain import _duree_sur_site
        iv = self._iv()
        # Heure fixe : « il y a 45 minutes » lu à l'horloge était HIER quand le
        # test tournait juste après minuit (« None != 45 »).
        maintenant = datetime(2026, 12, 24, 15, 0, tzinfo=dt_timezone.utc)
        iv.arrivee_site_le, iv.retour_depot_le = maintenant - timedelta(minutes=45), None
        self.assertEqual(_duree_sur_site(iv, maintenant), 45)
        # 23 h 30 au Maroc (GMT) : toujours le jour même ; passé minuit, plus.
        soir = datetime(2026, 12, 24, 23, 30, tzinfo=dt_timezone.utc)
        iv.arrivee_site_le = soir - timedelta(minutes=45)
        self.assertEqual(_duree_sur_site(iv, soir), 45)
        self.assertIsNone(_duree_sur_site(iv, soir + timedelta(minutes=45)))
        iv.arrivee_site_le = maintenant - timedelta(days=2)  # arrivée d'un autre jour
        self.assertIsNone(_duree_sur_site(iv, maintenant))
        iv.arrivee_site_le = None
        self.assertIsNone(_duree_sur_site(iv, maintenant))

    def test_demain_dit_tous_les_chantiers_du_lendemain(self):
        """Deux poses le lendemain : l'écran filtrait le « à charger » du
        Matériel sur le seul premier chantier et disait « Rien » pour l'autre.
        ``installations`` les porte tous, dans l'ordre, sans doublon."""
        lendemain = self.jour + timedelta(days=1)
        autre = self._chantier('JT-2')
        self._iv(jour=lendemain)
        self._iv(inst=autre, jour=lendemain)
        self._iv(inst=autre, jour=lendemain,
                 type_intervention=Intervention.Type.MISE_EN_SERVICE)
        demain = self._lire()['demain']
        self.assertEqual(demain['installation'], self.inst.pk)
        self.assertEqual(demain['installations'], [self.inst.pk, autre.pk])

    def test_demain_chantier_et_a_charger(self):
        self.assertIsNone(self._lire()['demain'])  # rien demain
        veille = self._iv(jour=self.jour + timedelta(days=1))
        self.assertIsNone(self._lire()['demain']['a_charger'])  # pas de prépa
        prep = InterventionPreparation.objects.create(
            company=self.company, intervention=veille)
        from apps.stock.models import Produit
        cable = Produit.objects.create(
            company=self.company, nom='Câble 6 mm²', sku=f'JT-CAB-{next(_seq)}',
            prix_vente='9', unite_stock='m')
        for nom, qte, charge, produit in (
                ('Panneau', 60, False, None), ('Câble 6 mm²', 30, False, cable),
                ('Vis', 9, True, None)):
            PreparationMaterielLigne.objects.create(
                company=self.company, preparation=prep, designation=nom,
                quantite_requise=qte, charge=charge, produit=produit)
        demain = self._lire()['demain']
        # ACHT1951 — sans heure réglée : null ; réglée : la même pour toute la
        # société, jamais celle d'une autre.
        self.assertIsNone(demain['heure_depart_depot'])
        from authentication.models import Company
        from apps.parametres.models import CompanyProfile
        autre = Company.objects.create(slug='jt-depot-autre', nom='Autre')
        for societe, heure in ((autre, '05:15'), (self.company, '07:30')):
            CompanyProfile.objects.update_or_create(
                company=societe, defaults={'heure_depart_depot': heure})
            self.assertEqual(self._lire()['demain']['heure_depart_depot'],
                             '07:30' if societe == self.company else None)
        self.assertEqual(demain['installation'], self.inst.pk)
        self.assertEqual(demain['date'], str(self.jour + timedelta(days=1)))
        self.assertEqual(demain['a_charger'], [
            {'designation': 'Câble 6 mm²', 'quantite': 30, 'unite': 'm'}])
        self.assertEqual(demain['a_charger_source'], 'preparation')

    def test_jour_chantier_rang_parmi_les_jours_de_pose(self):
        """ACHT1342 — n = rang du jour parmi les jours de pose distincts du
        chantier (annulée ignorée), total = leur nombre ; hors pose = null."""
        un = timedelta(days=1)
        self._iv(jour=self.jour - un)
        self._iv(jour=self.jour - un)  # même date : un seul jour
        self._iv()
        self._iv(jour=self.jour + un)
        self._iv(jour=self.jour + 2 * un, annulee=True)
        self._iv(jour=self.jour - 5 * un, type_intervention='controle')
        data = self._lire()
        self.assertEqual(data['stops'][0]['jour_chantier'], {'n': 2, 'total': 3})
        self.assertEqual(data['demain']['jour_chantier'], {'n': 3, 'total': 3})

    def test_jour_chantier_servi_a_la_fiche_meme_valeur_que_ma_journee(self):
        """ACHT1518 — ``GET interventions/<id>/`` : la valeur de l'arrêt."""
        un = timedelta(days=1)
        self._iv(jour=self.jour - un)
        iv = self._iv()
        self._iv(jour=self.jour + un)
        controle = self._iv(jour=self.jour, type_intervention='controle')
        base = '/api/django/installations/interventions/'
        r = self.api.get(f'{base}{iv.pk}/')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        self.assertEqual(r.data['jour_chantier'], {'n': 2, 'total': 3})
        arret = next(s for s in self._lire()['stops'] if s['id'] == iv.pk)
        self.assertEqual(r.data['jour_chantier'], arret['jour_chantier'])
        for cle in ('id', 'statut', 'installation', 'technicien', 'date_prevue'):
            self.assertIn(cle, r.data)  # la fiche d'avant, aucune clé retirée
        r = self.api.get(f'{base}{controle.pk}/')
        self.assertIsNone(r.data['jour_chantier'])  # hors pose

    def test_jour_chantier_regle_unique_duree_prevue_et_jour_sans_pose(self):
        """Critique C4 — même scénario que planning et « Aujourd'hui » : pose
        prévue sur 3 jours dès J-2, poses J-2 et J (J-1 sans pose) → 2 sur 3."""
        Installation.objects.filter(pk=self.inst.pk).update(
            duree_pose_jours=3, date_pose_prevue=self.jour - timedelta(days=2))
        self._iv(jour=self.jour - timedelta(days=2))
        self._iv()
        self.assertEqual(self._lire()['stops'][0]['jour_chantier'], {'n': 2, 'total': 3})

    def test_jour_chantier_null_hors_pose(self):
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.CONTROLE,
            statut=Intervention.Statut.PRETE, technicien=self.user,
            date_prevue=self.jour)
        self.assertIsNone(self._lire()['stops'][0]['jour_chantier'])

    def test_requetes_jour_chantier_independantes_du_nombre_d_arrets(self):
        def mesurer():
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(self.api.get(URL, {'date': str(self.jour)}
                                              ).status_code, 200)
            return sum(1 for q in ctx.captured_queries
                       if 'installations_intervention' in q['sql']
                       and "'pose'" in q['sql'].replace('"', "'")
                       and 'date_prevue' in q['sql'])
        self._iv()
        avec_1 = mesurer()
        for _ in range(5):
            self._iv(inst=self._chantier(f'JT-j{next(_seq)}'))
        self.assertEqual(mesurer(), avec_1)

    def test_demain_sortie_confiee_a_l_equipe_seule(self):
        """ACHT1926 — aucun technicien désigné : la sortie de mon équipe est
        quand même ma journée de demain ; celle d'une autre équipe, non."""
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Atlas')
        iv = self._iv(jour=self.jour + timedelta(days=1), technicien=None, equipe_ref=equipe)
        self.assertIsNone(self._lire()['demain'])
        equipe.membres.add(self.user)
        self.assertEqual(self._lire()['demain']['installation'], iv.installation_id)

    def test_demain_d_un_autre_technicien_absent(self):
        autre = User.objects.create_user(
            username=f'jt-x-{next(_seq)}', password='x', company=self.company,
            role_legacy='technicien')
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE,
            statut=Intervention.Statut.PRETE, technicien=autre,
            date_prevue=self.jour + timedelta(days=1))
        self.assertIsNone(self._lire()['demain'])

    def test_requetes_des_compteurs_independantes_du_nombre_d_arrets(self):
        """Une requête par source (checklist, séries), quel que soit le nombre
        d'arrêts. (Les pièces jointes par arrêt de la garde F8 existent déjà :
        AUD324 ne mesure pas cette table, ce test non plus.)"""
        tables = (ChantierChecklistItem._meta.db_table,
                  ComponentSerial._meta.db_table)

        def mesurer():
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(self.api.get(URL, {'date': str(self.jour)}
                                              ).status_code, 200)
            sqls = [q['sql'] for q in ctx.captured_queries]
            return [sum(1 for q in sqls if t in q) for t in tables]
        self._iv()
        mesurer()
        avec_1 = mesurer()
        for _ in range(6):
            iv = self._iv(inst=self._chantier(f'JT-n{next(_seq)}'))
            ComponentSerial.objects.create(
                company=self.company, intervention=iv, numero_serie='Q')
        self.assertEqual(mesurer(), avec_1)
        self.assertEqual(avec_1, [1, 1])


def _contrat(nom):
    return json.loads((Path(__file__).resolve().parent / 'contract_samples'
                       / nom).read_text(encoding='utf-8'))


class ContratLot3FormeTests(SimpleTestCase):
    """Lot 3 — forme des contrats écrits AVANT le code (ACHT1516, ACHT1517,
    ACHT1903) : les écrans lisent ces exemples."""

    def test_arret_cles_du_lot_3(self):
        plein, vide = (CONTRAT[c]['stops'][0] for c in ('exemple', 'exemple_sans_donnee'))
        cles_contact = {'nom', 'telephone', 'peut_appeler', 'motif'}
        self.assertEqual(set(plein['contact_site']), cles_contact)
        self.assertEqual(set(CONTRAT['exemple_contact_refuse']), cles_contact)
        self.assertIsNone(CONTRAT['exemple_contact_refuse']['telephone'])
        self.assertIs(CONTRAT['exemple_contact_refuse']['peut_appeler'], False)
        self.assertIsNone(vide['contact_site'])
        for arret in (plein, vide):
            self.assertEqual(set(arret['photos_client']), {'choisies', 'acceptees', 'max'})
            self.assertEqual(arret['photos_client']['max'], 3)
            self.assertIsInstance(arret['bilan_du_jour']['chantier_nettoye'], bool)
        self.assertIsNone(vide['bilan_du_jour']['panneaux_poses'])
        self.assertIsInstance(plein['bilan_du_jour']['panneaux_poses'], int)

    def test_a_charger_demain_dit_l_unite(self):
        """ACHT1926 — « 30 m » de câble, « 60 u » de panneaux."""
        from apps.installations.journee_terrain import ligne_a_charger
        panneau = ('Panneau', 60, 'u', 1)
        self.assertEqual([ligne_a_charger(x) for x in (('Câble', 30, 'm', 2), panneau)], [
            {'designation': 'Câble', 'quantite': 30, 'unite': 'm'},
            {'designation': 'Panneau', 'quantite': 60, 'unite': 'u'}])
        for ligne in CONTRAT['exemple']['demain']['a_charger']:
            self.assertEqual(set(ligne), set(ligne_a_charger(panneau)))

    def test_arret_ecritures_memes_cles_que_le_serveur(self):
        from apps.installations.ecritures_ouvertes import DE_L_INTERVENTION
        attendues = {*DE_L_INTERVENTION, 'position', 'chantier_noter', 'chantier_cocher_checklist'}
        for cas in ('exemple', 'exemple_sans_donnee'):
            self.assertEqual(set(CONTRAT[cas]['stops'][0]['ecritures']), attendues)

    def test_aucune_cle_de_prix_dans_les_contrats_du_terrain(self):
        for nom in ('ma_tournee_journee.json', 'intervention_photos_client.json'):
            for cle in _cles(_contrat(nom)):
                for mot in MOTS_DE_PRIX:
                    self.assertNotIn(mot, cle.lower(), (nom, cle))

    def test_photos_client_forme(self):
        contrat = _contrat('intervention_photos_client.json')
        self.assertEqual(set(contrat['exemple']), {'intervention', 'max', 'peut_choisir', 'photos'})
        self.assertEqual(contrat['exemple']['max'], 3)
        for photo in contrat['exemple']['photos']:
            self.assertEqual(set(photo), {'id', 'url', 'creneau', 'etat'})
            self.assertIn(photo['etat'], (None, 'choisie', 'acceptee', 'retiree'))
        self.assertLessEqual(len(contrat['exemple_requete_choisir']['photos']), 3)
        self.assertEqual(set(contrat['exemple_bureau']), {'installation', 'peut_relire', 'photos'})
        self.assertEqual(set(contrat['exemple_bureau']['photos'][0]), {
            'id', 'intervention', 'jour', 'etat', 'url', 'choisie_par', 'choisie_le',
            'relue_par', 'relue_le'})
        self.assertEqual(set(contrat['exemple_requete_relire']), {'decision'})
