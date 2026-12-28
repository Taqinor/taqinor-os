# -*- coding: utf-8 -*-
"""ACAL187 (D-ACAL-12, C-ACAL-007) — Dupliquer un calepinage OUVERT exige une
cible (autre lead ou client) ; la copie se journalise (création +
provenance).

HTTP réel (POST dupliquer/, GET détail, GET chatter), base réelle.
"""
from __future__ import annotations

from apps.calepinage.models import Calepinage
from apps.calepinage.services.archivage import archiver
from apps.calepinage.services.modeles import marquer_modele
from apps.calepinage.services.variantes import MESSAGE_SOURCE_OUVERTE
from apps.crm.models import Lead

from .test_api_liste import BaseApiCalepinage, url_detail

LAYOUT = {'zones': [{'id': 'z1', 'label': 'Pan Sud',
                     'vertices': [[0, 0], [10, 0], [10, 6]],
                     'geometry': {'count': 10, 'azimuthDeg': 180,
                                  'tiltDeg': 15}}]}


def _url(pk, suffixe=''):
    return f'{url_detail(pk)}{suffixe}'


class DupliquerCible(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        self.source = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Villa Anfa',
            roof_layout=LAYOUT)

    def _dupliquer(self, source, corps=None, api=None):
        return (api or self.api).post(_url(source.pk, 'dupliquer/'),
                                      corps or {}, format='json')

    def test_unicite_relue_sous_le_verrou_du_lead_cible(self):
        """Lot 2 critique #11 — la relecture « un seul ouvert » et la
        création se font SOUS ``_verrou_creation`` (société, lead cible)."""
        import contextlib
        from unittest import mock

        from apps.calepinage.services import creation, variantes

        journal = []
        refuser = variantes._refuser_second_ouvert

        @contextlib.contextmanager
        def verrou(company_id, lead_id):
            journal.append(('verrou', company_id, lead_id))
            yield True
            journal.append(('libere',))

        def refuser_espion(*args, **kwargs):
            journal.append(('unicite',))
            return refuser(*args, **kwargs)

        cible = Lead.objects.create(company=self.company, nom='Cible verrou')
        with mock.patch.object(creation, '_verrou_creation', verrou), \
                mock.patch.object(variantes, '_refuser_second_ouvert',
                                  refuser_espion):
            reponse = self._dupliquer(self.source, {'lead': cible.pk})
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual(journal, [('verrou', self.company.pk, cible.pk),
                                   ('unicite',), ('libere',)])

    def test_couple_lead_client_incoherent_refuse_comme_le_modele(self):
        """Lot 2 critique #13 — UNE règle (depuis-modele / Dupliquer) : un
        client explicite qui n'est pas celui du lead → 400 ``client``."""
        from apps.calepinage.services.variantes import (
            MESSAGE_CLIENT_PAS_CELUI_DU_LEAD)
        from apps.crm.models import Client

        a = Client.objects.create(company=self.company, nom='Client A')
        b = Client.objects.create(company=self.company, nom='Client B')
        cible = Lead.objects.create(company=self.company, nom='Avec client',
                                    client=a)
        avant = Calepinage.objects.count()
        reponse = self._dupliquer(self.source, {'lead': cible.pk,
                                                'client': b.pk})
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertEqual(reponse.data,
                         {'client': MESSAGE_CLIENT_PAS_CELUI_DU_LEAD})
        self.assertEqual(Calepinage.objects.count(), avant)

    def test_dupliquer_sans_cible_sur_source_ouverte_409(self):
        avant = Calepinage.objects.count()
        reponse = self._dupliquer(self.source)
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data, {'lead': MESSAGE_SOURCE_OUVERTE})
        self.assertEqual(Calepinage.objects.count(), avant)

    def test_dupliquer_vers_un_autre_lead_cree_et_journalise(self):
        cible = Lead.objects.create(company=self.company, nom='Toiture Oasis',
                                    client=self.client_a)
        reponse = self._dupliquer(self.source, {'lead': cible.pk})
        self.assertEqual(reponse.status_code, 201, reponse.data)
        copie_id = reponse.data['calepinage']
        detail = self.api.get(_url(copie_id))
        self.assertEqual(detail.status_code, 200, detail.data)
        self.assertEqual(detail.data['lead']['id'], cible.pk)
        self.assertEqual(detail.data['client']['id'], self.client_a.pk)
        chatter = self.api.get(_url(copie_id, 'chatter/historique/'))
        self.assertEqual(chatter.status_code, 200, chatter.data)
        corps = [entree.get('body') or '' for entree in chatter.data]
        self.assertTrue(any(str(entree.get('kind') or '').upper()
                            == 'CREATION' for entree in chatter.data),
                        chatter.data)
        # ACON11 (D-ACAL-15) : vers un autre site, le journal nomme aussi ce
        # qui n'est pas recopié.
        self.assertIn(f'Dupliqué depuis #{self.source.pk} (« Villa Anfa ») — '
                      'consommation, production et fond de plan non recopiés',
                      corps)
        # La source est inchangée.
        self.source.refresh_from_db()
        self.assertEqual(self.source.lead_id, self.lead.pk)

    def test_cible_deja_ouverte_409_nomme_l_existant(self):
        existant = Calepinage.objects.create(
            company=self.company, lead_id=self.lead_2.pk, titre='Maârif')
        reponse = self._dupliquer(self.source, {'lead': self.lead_2.pk})
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data['calepinage_existant'], existant.pk)

    def test_la_copie_au_meme_endroit_garde_la_regle_de_ses_chaines(self):
        """D-ACAL-414 (suite) — un dossier d'avant la règle de la pose réelle se copie avec ses chaînes ; vers un
        autre site, c'est une conception neuve."""
        marquer_modele(self.source, user=self.user)
        Calepinage.objects.filter(pk=self.source.pk).update(chaines_a_la_pose=None)
        cible = Lead.objects.create(company=self.company, nom='Autre toit')
        meme, autre = self._dupliquer(self.source), self._dupliquer(self.source, {'lead': cible.pk})
        self.assertEqual([Calepinage.objects.get(pk=r.data['calepinage']).chaines_a_la_pose for r in (meme, autre)],
                         [None, True])

    def test_modele_se_duplique_sans_cible(self):
        marquer_modele(self.source, user=self.user)
        reponse = self._dupliquer(self.source)
        self.assertEqual(reponse.status_code, 201, reponse.data)

    def test_source_archivee_se_duplique_sans_cible(self):
        # Un archivé garde ses routes de détail (ACAL119 : jamais 404) et
        # « Dupliquer » y est admis (crée une copie, la source n'est pas
        # écrite) : la route le duplique sans cible, sur le lead source.
        archiver(self.source, user=self.user)
        reponse = self._dupliquer(self.source)
        self.assertEqual(reponse.status_code, 201, reponse.data)
        copie = Calepinage.objects.get(pk=reponse.data['calepinage'])
        self.assertEqual(copie.lead_id, self.lead.pk)

    def test_cible_d_une_autre_societe_introuvable(self):
        etranger = Lead.objects.create(company=self.autre, nom='Ailleurs')
        avant = Calepinage.objects.count()
        reponse = self._dupliquer(self.source, {'lead': etranger.pk})
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertIn('lead', reponse.data)
        self.assertIn('introuvable', str(reponse.data['lead']))
        self.assertEqual(Calepinage.objects.count(), avant)

    def test_corps_multipart_refuse_415(self):
        # fuzz CI #997 (2) : « True » en formulaire est une chaîne, pas le
        # booléen publié — le corps est JSON seul, rien n'est copié.
        avant = Calepinage.objects.count()
        reponse = self.api.post(_url(self.source.pk, 'dupliquer/'),
                                {'avec_variantes': 'True', 'titre': ''},
                                format='multipart')
        self.assertEqual(reponse.status_code, 415, reponse.content)
        self.assertEqual(Calepinage.objects.count(), avant)

    def test_titre_trop_long_ou_nul_refuse_400(self):
        # fuzz CI #997 (2) : un titre de 201 caractères cassait à l'INSERT
        # (500) ; le schéma publie désormais la borne de la colonne.
        avant = Calepinage.objects.count()
        for titre in ('x' * 201, 'a\x00b'):
            reponse = self._dupliquer(self.source, {'titre': titre})
            self.assertEqual(reponse.status_code, 400, reponse.data)
            self.assertIn('titre', reponse.data)
        self.assertEqual(Calepinage.objects.count(), avant)
        # ACAL187 : la source est le calepinage OUVERT du lead — la copie
        # exige une cible (autre lead), sinon 409 MESSAGE_SOURCE_OUVERTE.
        cible = Lead.objects.create(company=self.company, nom='Titre 200')
        reponse = self._dupliquer(self.source, {'titre': 'x' * 200, 'lead': cible.pk})
        self.assertEqual(reponse.status_code, 201, reponse.data)

    def test_corps_non_objet_refuse_400_sans_copie(self):
        # CI #997 api-fuzz (3) : le schéma publie un OBJET — un tableau, un
        # texte, un nombre ou ``null`` était lu « corps vide » et la copie
        # créée (201).
        avant = Calepinage.objects.count()
        url = _url(self.source.pk, 'dupliquer/')
        reponses = [self.api.post(url, corps, format='json')
                    for corps in ([None, None], 'texte', 5)]
        reponses.append(self.api.generic('POST', url, 'null',
                                         content_type='application/json'))
        for reponse in reponses:
            self.assertEqual(reponse.status_code, 400, reponse.content)
            self.assertIn('detail', reponse.data)
        self.assertEqual(Calepinage.objects.count(), avant)

    def test_refus_de_forme_en_clair_sans_nom_de_champ(self):
        """Lot 22 (refus en clair) — la phrase servie dit le champ en mots de
        l'écran (« Reprendre les variantes »), jamais ``avec_variantes`` ni
        « None » ; la CLÉ du corps, elle, reste celle que l'écran lit."""
        avant = Calepinage.objects.count()
        url = _url(self.source.pk, 'dupliquer/')
        non_objet = self.api.post(url, [1, 2], format='json')
        self.assertEqual(non_objet.status_code, 400, non_objet.content)
        mauvais_type = self.api.post(url, {'avec_variantes': 'oui'},
                                     format='json')
        self.assertEqual(mauvais_type.status_code, 400, mauvais_type.content)
        self.assertIn('avec_variantes', mauvais_type.data)
        self.assertIn('Reprendre les variantes',
                      mauvais_type.data['avec_variantes'])
        for texte in (non_objet.data['detail'],
                      mauvais_type.data['avec_variantes']):
            with self.subTest(texte=texte):
                self.assertNotRegex(texte, r'[a-z]+_[a-z_]+')
                self.assertNotRegex(texte, r'\bNone\b|\bnull\b')
        self.assertEqual(Calepinage.objects.count(), avant)
