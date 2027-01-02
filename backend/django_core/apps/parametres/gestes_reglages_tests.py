"""TP-07/TP-16 — catalogue des GESTES d'écriture des réglages.

Chaque route d'écriture RÉELLE (énumérée depuis les ``urls.py``, jamais une
liste à la main) a ici un geste valide : il prépare la donnée, puis donne
l'adresse et le corps qui la changent vraiment. Deux tests s'en servent :

* TP-16 (``tests_apar5_…``) : sans ``parametres_modifier`` le geste répond 403
  et rien ne bouge ; avec le droit il passe ;
* TP-07 (``tests_journal_reglages``) : le geste laisse une trace.

Une route nouvelle sans geste est NOMMÉE dans l'échec des deux tests. Ce module
ne contient aucun test."""
from contextlib import contextmanager
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone

from apps.parametres.models import CompanyProfile
from apps.parametres.models_email import EmailTemplate
from apps.parametres.models_payment_terms import ConditionPaiement
from apps.parametres.models_realisations import Realisation
from apps.parametres.models_relance import CadenceRelanceEtape, CanalRelance
from apps.parametres.models_statuses import StatutConfig
from apps.parametres.models_taxes import TauxTVA
from apps.parametres.models_translations import TranslationOverride
from apps.parametres.models_units import UniteMesure
from apps.parametres.statuses_defaults import default_statuses
from apps.ventes.models import FollowupLevel

#: Identifiant fictif posé par ``_routes_ecriture`` à la place de ``<pk>``.
PK = '999999'
_STATUT = default_statuses('chantier')[0][0]

#: route de liste → (modèle, corps complet, correction d'un champ).
REGLAGES_EN_LISTE = {
    'statuts/': (StatutConfig, {
        'domaine': 'chantier', 'cle': _STATUT, 'libelle': 'Essai'},
        {'libelle': 'Essai corrigé'}),
    'email-templates/': (EmailTemplate, {
        'cle': 'envoi_devis', 'sujet': 'Devis {reference}',
        'corps': 'Bonjour'}, {'corps': 'Bonsoir'}),
    'traductions/': (TranslationOverride, {
        'locale': 'en', 'key': 'essai.tp07', 'value': 'Trial'},
        {'value': 'Test'}),
    'taux-tva/': (TauxTVA, {
        'code': 'ESSAI', 'libelle': 'Taux essai', 'taux': '7.00'},
        {'libelle': 'Taux corrigé'}),
    'conditions-paiement/': (ConditionPaiement, {
        'libelle': 'Essai 45 jours', 'delai_jours': 45},
        {'delai_jours': 50}),
    'unites-mesure/': (UniteMesure, {
        'code': 'essai', 'libelle': 'Essai'}, {'libelle': 'Essai corrigé'}),
    'cadence-relance/': (CadenceRelanceEtape, {
        'ordre': 90, 'delai_jours': 3, 'canal': CanalRelance.values[0],
        'libelle': 'Essai'}, {'delai_jours': 5}),
    'realisations/': (Realisation, {
        'titre': 'Essai', 'ville': 'Rabat',
        'url_page': 'https://example.invalid/realisations/essai/'},
        {'titre': 'Essai corrigé'}),
    'niveaux-relance/': (FollowupLevel, {
        'ordre': 1, 'nom': 'Essai', 'delai_jours': 7},
        {'delai_jours': 10}),
}


def _profil(company, **valeurs):
    profil = CompanyProfile.get(company=company)
    for champ, valeur in valeurs.items():
        setattr(profil, champ, valeur)
    profil.save()


def _image(_company):
    return {'file': SimpleUploadedFile(
        'logo.png', b'\x89PNG\r\n\x1a\n' + b'0' * 32,
        content_type='image/png')}


def _essai_email(company):
    """L'essai part à l'adresse du compte : elle est posée ici."""
    get_user_model().objects.filter(company=company).update(email='moi@atlas.ma')
    return {'cle': 'envoi_devis', 'sujet': 'Essai', 'corps': 'Bonjour'}


def _fetes(_company):
    annee = timezone.localdate().year + 1
    return {'annee': annee, 'dates': {
        'aid_el_fitr': f'{annee}-03-09', 'aid_el_adha': f'{annee}-05-16',
        '1er_moharram': f'{annee}-06-06', 'aid_el_mawlid': f'{annee}-08-15'}}


#: (méthode, route) → corps, ou fonction(company) qui prépare et le renvoie.
GESTES_DIRECTS = {
    **{(m, 'update/'): {'delai_installation': '3 semaines'}
       for m in ('patch', 'put')},
    **{(m, 'document-templates/update/'): {'bpa_mention': 'Essai'}
       for m in ('patch', 'put')},
    **{(m, 'tarification/update/'): {'inclinaison_defaut_deg': 25}
       for m in ('patch', 'put')},
    ('patch', 'envois-clients/'): {'cle': 'livraison', 'actif': False},
    ('post', 'mise-en-route/'): {'etape': 'tva'},
    ('post', 'upload-logo/'): _image,
    ('post', 'upload-signature/'): _image,
    ('delete', 'delete-logo/'):
        lambda c: _profil(c, logo_key='essai/logo.png'),
    ('delete', 'delete-signature/'):
        lambda c: _profil(c, signature_key='essai/signature.png'),
    ('put', 'messages/'): {'cle': 'facture', 'corps_fr': 'Essai {lien}'},
    ('post', 'audit/purge/'): lambda c: _profil(c, audit_retention_days=400),
    ('post', 'config-import/'): {'statuts': [
        {'domaine': 'chantier', 'cle': _STATUT, 'libelle': 'Essai'}]},
    ('put', 'statuts/bulk/'): {'domaine': 'chantier', 'statuts': [
        {'cle': _STATUT, 'libelle': 'Essai'}]},
    ('put', 'email-templates/bulk/'): {'templates': [
        {'cle': 'envoi_devis', 'sujet': 'Essai', 'corps': 'Bonjour'}]},
    ('post', 'email-templates/apercu/'): {
        'cle': 'envoi_devis', 'sujet': 'Essai', 'corps': 'Bonjour'},
    ('post', 'email-templates/essai/'): _essai_email,
    ('put', 'traductions/bulk/'): {'items': [
        {'locale': 'en', 'key': 'essai.tp07', 'value': 'Trial'}]},
    ('post', 'onboarding-localisation/'): {
        'pays': 'FR', 'fuseau_horaire': 'Europe/Paris'},
    ('post', 'fetes-mobiles/enregistrer/'): _fetes,
    ('post', 'niveaux-relance/seed-defaults/'): None,
}
_ENVOIS_DE_FICHIER = ('upload-logo/', 'upload-signature/')


def geste(company, methode, route):
    """``(route concrète, corps, format)`` du geste, donnée préparée ; ``None``
    si la route n'a pas de geste au catalogue."""
    if (methode, route) in GESTES_DIRECTS:
        corps = GESTES_DIRECTS[methode, route]
        if callable(corps):
            corps = corps(company)
        return route, corps, (
            'multipart' if route in _ENVOIS_DE_FICHIER else 'json')
    liste = route[:-len(f'{PK}/')] if route.endswith(f'/{PK}/') else route
    if liste not in REGLAGES_EN_LISTE:
        return None
    modele, complet, correction = REGLAGES_EN_LISTE[liste]
    if liste == route:
        return (route, complet, 'json') if methode == 'post' else None
    obj = modele.objects.create(company=company, **complet)
    corps = {'patch': correction, 'put': {**complet, **correction},
             'delete': None}[methode]
    return f'{liste}{obj.pk}/', corps, 'json'


def jouer(api, base, company, methode, route):
    """Joue le geste avec ``api`` ; ``None`` s'il n'est pas au catalogue."""
    trouve = geste(company, methode, route)
    if trouve is None:
        return None
    concrete, corps, forme = trouve
    return getattr(api, methode)(base + concrete, corps, format=forme)


@contextmanager
def sans_stockage_de_fichiers():
    """Le stockage des images et l'envoi d'e-mails n'existent pas dans les tests
    (le lanceur Django garde les messages en mémoire)."""
    with mock.patch('apps.parametres.views_uploads.get_minio_client'), \
            mock.patch('apps.parametres.views_uploads.ensure_uploads_bucket'), \
            mock.patch('apps.ventes.email_service.is_email_configured',
                       return_value=True):
        yield
