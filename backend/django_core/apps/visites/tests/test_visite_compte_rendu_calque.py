"""Campagne L5 visites, vague 2 — AVIS60 (compte rendu sans aucun montant) et
AVIS61 (calque avant / après = photo de la visite PRÉCÉDENTE du lead).

Nouveau fichier car : le module de test existant du compte rendu et de
l'agrégat (``test_visite_terrain.py``) dépasse 2 000 lignes et ne grossit plus.
"""
import datetime
import re
from decimal import Decimal

from django.contrib.contenttypes.models import ContentType
from django.test import tag

from apps.crm.models import Client, Lead
from apps.records.models import Attachment
from apps.ventes.models import Devis, LigneDevis
from apps.visites import selectors
from apps.visites.models import VisiteMedia, VisiteTerrain
from apps.visites.tests.test_visite_terrain import (MESURES_COMPLETES,
                                                    VisiteTerrainBase)

#: Tout ce qui ressemble à un montant ou à un prix dans un document client.
MONTANT = re.compile(
    r'\d[\d\s.,\']*\s*(?:DHS?|MAD|dirhams?|EUR|euros?)\b'
    r'|€|(?:DHS?|MAD)\s*\d', re.IGNORECASE)
INTERDITS = re.compile(r'prix|\btotal\b|\bHT\b|\bTTC\b', re.IGNORECASE)


class CompteRenduSansMontantTests(VisiteTerrainBase):
    """AVIS60 (D-VIS-4) — quel que soit le contenu du devis du lead et ce que
    le terrain a tapé, le compte rendu ne porte AUCUN montant."""

    def _visite_chargee(self):
        visite_id = self.creer_visite()
        toiture = dict(MESURES_COMPLETES['toiture'],
                       obstacles_notes='Antenne à déplacer, devis voisin '
                                       '12 000 DH, kit 300€')
        resp = self.api.patch(
            f'/api/django/visites/visites/{visite_id}/mesures/',
            {'categorie': 'toiture', 'valeurs': toiture}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        VisiteTerrain.objects.filter(pk=visite_id).update(
            qualification={'temperature': 'chaud', 'devis': 'a_modifier',
                           'devis_details': 'Baisser à 45 000 DH TTC, '
                                            'prix_achat 31 000 MAD',
                           'frein': 'prix', 'decideur': 'seul',
                           'conseil_closing': 'Total 52 000 dirhams.'})
        # Un devis chiffré au lead, avec un prix d'achat : rien n'en sort.
        client = Client.objects.create(company=self.company, nom='Bennani')
        devis = Devis.objects.create(
            company=self.company, reference='DEV-AVIS60-0001', client=client,
            lead=self.lead, statut=Devis.Statut.ENVOYE,
            taux_tva=Decimal('20.00'))
        LigneDevis.objects.create(
            devis=devis, designation='Panneau 715 W bifacial',
            quantite=Decimal('12'), prix_unitaire=Decimal('1562.50'))
        LigneDevis.objects.create(
            devis=devis, designation='Onduleur hybride 8 kW',
            quantite=Decimal('1'), prix_unitaire=Decimal('18750.00'))
        return VisiteTerrain.objects.get(pk=visite_id)

    def _verifier_texte(self, texte):
        self.assertNotRegex(texte, MONTANT)
        self.assertNotRegex(texte, INTERDITS)
        for fuite in ('DEV-AVIS60-0001', '1562', '1 562', '18750', '18 750',
                      '45 000', '31 000', '52 000', '12 000',
                      'Panneau 715 W', 'Onduleur hybride'):
            self.assertNotIn(fuite, texte)

    def test_html_sans_montant_meme_tape_dans_un_champ_libre(self):
        from apps.visites.compte_rendu import MONTANT_RETIRE, html_compte_rendu

        html = html_compte_rendu(self._visite_chargee())
        texte = re.sub(r'data:[^"]+', '', html)  # images retirées
        self._verifier_texte(texte)
        # La remarque reste lisible, seul le montant en est retiré.
        self.assertIn('Antenne à déplacer, devis voisin', html)
        self.assertIn(MONTANT_RETIRE, html)
        self.assertIn('Devis à modifier', html)

    @tag('pdf')
    def test_pdf_rendu_sans_montant(self):
        """Le vrai PDF (WeasyPrint), relu par PyMuPDF — palier ``pdf``."""
        import fitz  # PyMuPDF

        from apps.visites.compte_rendu import pdf_compte_rendu

        octets = pdf_compte_rendu(self._visite_chargee())
        self.assertTrue(octets.startswith(b'%PDF'))
        with fitz.open(stream=octets, filetype='pdf') as document:
            texte = '\n'.join(page.get_text() for page in document)
        self.assertIn('Compte rendu de visite technique', texte)
        self._verifier_texte(texte)

    def test_filtre_des_montants(self):
        from apps.visites.compte_rendu import MONTANT_RETIRE, _sans_montant

        for brut in ('45 000 DH', '1.200,50 MAD', '300€', '€ 300',
                     'MAD 9000', '800dh', '2 euros', '45 000 Dhs'):
            with self.subTest(brut=brut):
                self.assertEqual(_sans_montant(brut), MONTANT_RETIRE)
        for garde in ('12.5', 'Madrid 12', 'toit 3 pans', 'pente 15°'):
            with self.subTest(garde=garde):
                self.assertEqual(_sans_montant(garde), garde)


class PhotoPrecedenteTests(VisiteTerrainBase):
    """AVIS61 (AVIS24 corrigée) — ``photo_precedente`` d'un emplacement = sa
    photo à la visite PRÉCÉDENTE du lead (terminée ou validée), sinon ``None``."""

    SLOT = 'toiture_vue_generale'

    def _visite(self, statut, lead=None):
        return VisiteTerrain.objects.create(
            company=self.company, lead=lead or self.lead, statut=statut)

    def _photo(self, visite, slot_code, a_refaire=False):
        piece = Attachment.objects.create(
            company=visite.company,
            content_type=ContentType.objects.get_for_model(Lead),
            object_id=visite.lead_id,
            file_key=f'visites/{visite.pk}-{slot_code}.png',
            filename=f'{slot_code}.png', size=1, mime='image/png')
        VisiteMedia.objects.create(
            company=visite.company, visite=visite, attachment=piece,
            slot_code=slot_code, a_refaire=a_refaire)
        return piece

    @staticmethod
    def _slots(visite):
        agregat = selectors.contexte_visite_terrain(visite)
        return {slot['code']: slot for bloc in agregat['checklist']
                for slot in bloc['slots']}

    def test_meme_emplacement_de_la_visite_precedente(self):
        avant = self._visite(VisiteTerrain.Statut.TERMINEE)
        retenue = self._photo(avant, self.SLOT)
        self._photo(avant, self.SLOT, a_refaire=True)  # jamais une référence
        courante = self._visite(VisiteTerrain.Statut.EN_COURS)
        actuelle = self._photo(courante, self.SLOT)

        slots = self._slots(courante)
        precedente = slots[self.SLOT]['photo_precedente']
        media_retenu = VisiteMedia.objects.get(attachment=retenue)
        # Servie par la route de la visite COURANTE (AVIS302) : son lecteur
        # lit le calque même si la précédente était assignée à un autre.
        self.assertEqual(
            precedente['url'],
            f'/api/django/visites/visites/{courante.id}/photos/'
            f'{media_retenu.id}/fichier/?taille=vignette')
        self.assertEqual(precedente['visite_id'], avant.id)
        # Jamais la photo de la visite en cours.
        media_actuel = VisiteMedia.objects.get(attachment=actuelle)
        self.assertNotEqual(media_actuel.id, media_retenu.id)
        # Un emplacement non photographié à la visite précédente : rien.
        self.assertIsNone(slots['tableau_ouvert']['photo_precedente'])

    def test_aucune_visite_precedente_aucun_calque(self):
        courante = self._visite(VisiteTerrain.Statut.EN_COURS)
        self._photo(courante, self.SLOT)
        self.assertIsNone(self._slots(courante)[self.SLOT]['photo_precedente'])

    def test_seules_comptent_les_visites_terminees_ou_validees_anterieures(self):
        for statut in (VisiteTerrain.Statut.BROUILLON,
                       VisiteTerrain.Statut.ANNULEE,
                       VisiteTerrain.Statut.A_REFAIRE):
            self._photo(self._visite(statut), self.SLOT)
        autre_lead = Lead.objects.create(company=self.company, nom='Autre')
        self._photo(self._visite(VisiteTerrain.Statut.VALIDEE, autre_lead),
                    self.SLOT)
        courante = self._visite(VisiteTerrain.Statut.EN_COURS)
        # Une visite POSTÉRIEURE n'est pas « précédente ».
        self._photo(self._visite(VisiteTerrain.Statut.VALIDEE), self.SLOT)
        self.assertIsNone(self._slots(courante)[self.SLOT]['photo_precedente'])

    def test_la_plus_recente_des_visites_precedentes(self):
        self._photo(self._visite(VisiteTerrain.Statut.VALIDEE), self.SLOT)
        recente = self._visite(VisiteTerrain.Statut.TERMINEE)
        attendue = self._photo(recente, self.SLOT)
        courante = self._visite(VisiteTerrain.Statut.EN_COURS)
        precedente = self._slots(courante)[self.SLOT]['photo_precedente']
        self.assertEqual(precedente['visite_id'], recente.id)
        media_attendu = VisiteMedia.objects.get(attachment=attendue)
        self.assertIn(f'/photos/{media_attendu.id}/fichier/', precedente['url'])


class ChampsServisTests(VisiteTerrainBase):
    """AVIS53 (correction T3) — chaque bloc de ``checklist`` sert ``champs``
    = ``[{code, libelle}]`` des mesures déclarées, dans l'ordre de
    ``visite_checklist.categories(...)[i]['mesures']`` (l'écran lit ce libellé
    au lieu d'un libellé local) ; aucune borne plausible inventée."""

    def test_champs_servis_dans_l_ordre_declare(self):
        from apps.visites import visite_checklist
        visite = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead,
            statut=VisiteTerrain.Statut.EN_COURS)
        blocs = selectors.contexte_visite_terrain(visite)['checklist']
        declares = visite_checklist.categories('toiture')
        self.assertEqual([b['categorie'] for b in blocs],
                         [c['categorie'] for c in declares])
        for bloc, cat in zip(blocs, declares):
            with self.subTest(categorie=bloc['categorie']):
                self.assertEqual(
                    bloc['champs'],
                    [{'code': m['code'], 'libelle': m['libelle']}
                     for m in cat['mesures']])
        toiture = next(b for b in blocs if b['categorie'] == 'toiture')
        libelles = {c['code']: c['libelle'] for c in toiture['champs']}
        self.assertEqual(libelles['pente_deg'], 'Pente du toit (°)')


class NumeroWhatsappMessagesTests(VisiteTerrainBase):
    """AVIS56 (correction T3) — la règle SERVEUR du lien wa.me des messages de
    visite : normalisation E.164 de ``apps.ventes.utils.phone`` (un numéro
    marocain, ou un étranger à indicatif EXPLICITE « + » / « 00 »). Un numéro
    étranger tapé SANS indicatif explicite (« 33612345678 ») n'est pas un
    lien : le dialogue dit « aucun numéro exploitable » alors que
    ``lib/contactLinks.js::waHref`` (client) l'accepte — voir le rapport."""

    def _lien(self, whatsapp, telephone=''):
        from apps.visites import services
        self.lead.whatsapp, self.lead.telephone = whatsapp, telephone
        self.lead.save(update_fields=['whatsapp', 'telephone'])
        visite = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead,
            date_prevue=datetime.date(2026, 12, 10))
        return services.messages_client(visite, self.commercial)[0]['wa_url_fr']

    def test_etranger_sans_indicatif_explicite_pas_de_lien(self):
        self.assertIsNone(self._lien('33612345678'))
        self.assertIsNone(self._lien('12025550123'))

    def test_les_numeros_normalisables_ont_un_lien(self):
        for brut, attendu in (('0661234567', '212661234567'),
                              ('+33612345678', '33612345678'),
                              ('0033612345678', '33612345678')):
            with self.subTest(brut=brut):
                self.assertTrue(self._lien(brut).startswith(
                    f'https://wa.me/{attendu}?text='))

    def test_rappel_demain_la_veille_seulement_perime_apres_la_date(self):
        """Finale L5 (D1) — « demain » la veille, « aujourd'hui » le jour même,
        ni l'un ni l'autre avant ; date passée : confirmation et rappel
        périmés, « en route » et compte rendu jamais."""
        from django.utils import timezone

        from apps.visites import services
        visite = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead,
            heure_debut=datetime.time(9, 30))

        def servis(ecart):
            visite.date_prevue = (timezone.localdate()
                                  + datetime.timedelta(days=ecart))
            return {m['type']: m
                    for m in services.messages_client(visite, self.commercial)}

        veille = servis(1)['rappel_veille']
        self.assertIn('prévue demain, ', veille['corps_fr'])
        self.assertIn('غدا', veille['corps_darija'])
        self.assertFalse(veille['perime'])
        jour_meme = servis(0)['rappel_veille']
        self.assertIn("prévue aujourd'hui, ", jour_meme['corps_fr'])
        self.assertNotIn('demain', jour_meme['corps_fr'])
        avant = servis(5)['rappel_veille']
        self.assertNotIn('demain', avant['corps_fr'])
        self.assertNotIn('[[quand]]', avant['corps_fr'])
        self.assertNotIn('غدا', avant['corps_darija'])
        passee = servis(-6)
        self.assertNotIn('demain', passee['rappel_veille']['corps_fr'])
        self.assertTrue(passee['rappel_veille']['perime'])
        self.assertTrue(passee['confirmation']['perime'])
        self.assertFalse(passee['en_route']['perime'])
        self.assertFalse(passee['compte_rendu']['perime'])
