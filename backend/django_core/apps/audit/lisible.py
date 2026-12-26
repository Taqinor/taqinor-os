"""Ce qu'une ligne du Journal montre d'un champ modifié : un nom français, une
date et une heure du Maroc, « oui » / « non », le libellé d'un choix. Le contenu
d'un champ structuré (JSON) ne se lit pas : la ligne dit qu'il a changé. Lecture
seule : la ligne enregistrée ne change pas."""
import datetime
import re
from zoneinfo import ZoneInfo

from django.core.exceptions import FieldDoesNotExist
from django.utils.dateparse import parse_date, parse_datetime

CASABLANCA = ZoneInfo('Africa/Casablanca')

#: Les champs dont le modèle ne donne pas de nom français.
NOMS = {
    'accepte_par_nom': 'Accepté par',
    'canal': 'Canal',
    'clauses_appliquees': 'Clauses du devis',
    'conception_source': 'Origine de la conception',
    'courbe_pompe': 'Courbe de la pompe',
    'created_by': 'Créé par',
    'custom_data': 'Champs personnalisés',
    'date_acceptation': "Date d'acceptation",
    'date_creation': 'Date de création',
    'date_echeance': "Date d'échéance",
    'date_emission': "Date d'émission",
    'date_envoi': "Date d'envoi",
    'date_livraison_prevue': 'Livraison prévue le',
    'date_livraison_reelle': 'Livré le',
    'date_mise_en_service': 'Mise en service le',
    'date_pose_fin_prevue': 'Fin de pose prévue le',
    'date_pose_prevue': 'Pose prévue le',
    'date_pose_reelle': 'Posé le',
    'date_prevue': 'Date prévue',
    'date_realisee': 'Réalisée le',
    'date_refus': 'Date de refus',
    'date_signature': 'Date de signature',
    'date_validite': 'Date de validité',
    'doc_numbering': 'Numérotation des documents',
    'doc_prefixes': 'Préfixes des documents',
    'echeancier': 'Échéancier',
    'electrical_design': 'Conception électrique',
    'electrical_design_hash': 'Empreinte de la conception électrique',
    'etude_params': "Paramètres de l'étude",
    'fichier_pdf': 'Fichier PDF',
    'identite_acheteur': "Identité de l'acheteur",
    'identite_vendeur': 'Identité du vendeur',
    'is_active': 'Version en vigueur',
    'is_archived': 'Archivé',
    'layout_hash': 'Empreinte du calepinage',
    'mode_installation': "Mode d'installation",
    'mode_paiement': 'Mode de paiement',
    'montant_ht': 'Montant HT',
    'montant_ttc': 'Montant TTC',
    'montant_tva': 'Montant TVA',
    'motif_annulation': "Motif d'annulation",
    'motif_refus': 'Motif du refus',
    'note': 'Note',
    'offres_tailles_config': 'Offres de tailles',
    'option_acceptee': 'Option acceptée',
    'overrides': 'Valeurs saisies à la main',
    'payment_terms': 'Conditions de paiement',
    'pdf_render_meta': 'Rendu du PDF',
    'prix_vente': 'Prix de vente',
    'prochaine_relance': 'Prochaine relance',
    'quantite_stock': 'Quantité en stock',
    'reference': 'Référence',
    'regles_calcul': 'Règles de calcul',
    'relance_date': 'Date de relance',
    'remise_approuvee': 'Remise approuvée',
    'remise_approuvee_par': 'Remise approuvée par',
    'remise_approuvee_pct': 'Remise approuvée (%)',
    'remise_globale': 'Remise globale (%)',
    'roof_image': 'Image de la toiture',
    'roof_layout': 'Calepinage de la toiture',
    'superseded_by': 'Remplacé par',
    'taux_tva': 'Taux de TVA (%)',
    'technicien_responsable': 'Technicien responsable',
    'telephone': 'Téléphone',
    'total_affiche_empreinte': 'Empreinte du total affiché',
    'total_affiche_range': 'Total affiché enregistré',
    'updated_by': 'Modifié par',
    'version_parent': 'Version précédente',
}

_VIDE = (None, '', 'None', '{}', '[]')
_STRUCTURE = re.compile(r"\s*(\{['\"]|\[[\[{'\"])")
_ISO = re.compile(r'\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}.*)?')


def _champ(modele, nom):
    try:
        return modele._meta.get_field(nom)
    except (AttributeError, FieldDoesNotExist):  # modèle ou champ disparu
        return None


def nom_du_champ(modele, nom):
    """Le nom à montrer ; le nom technique, sans tirets bas, en dernier recours."""
    if nom in NOMS:
        return NOMS[nom]
    champ = _champ(modele, nom)
    dit = str(getattr(champ, 'verbose_name', '') or nom or '').replace('_', ' ')
    return dit[:1].upper() + dit[1:]


def est_structure(modele, nom, *valeurs):
    """Le champ porte-t-il un contenu structuré (JSON) ?"""
    champ = _champ(modele, nom)
    if champ is not None and champ.get_internal_type() == 'JSONField':
        return True
    return any(isinstance(v, (dict, list)) or _STRUCTURE.match(str(v or ''))
               for v in valeurs)


def geste_sur_structure(ancien, nouveau):
    """« renseigné », « vidé » ou « modifié »."""
    if ancien in _VIDE and nouveau not in _VIDE:
        return 'renseigné'
    return 'vidé' if nouveau in _VIDE else 'modifié'


def _date_lisible(texte):
    if not _ISO.fullmatch(texte):
        return None
    try:
        moment, jour = parse_datetime(texte), parse_date(texte)
    except ValueError:  # 2026-02-31 : une saisie, pas une date
        return None
    if jour is None and moment is not None:
        if moment.tzinfo is None:
            moment = moment.replace(tzinfo=datetime.timezone.utc)
        return f'{moment.astimezone(CASABLANCA):%d/%m/%Y à %H:%M}'
    return f'{jour:%d/%m/%Y}' if jour else None


def valeur_lisible(modele, nom, valeur):
    """La valeur telle qu'elle se dit ; « — » quand elle est vide."""
    if valeur in (None, '', 'None'):
        return '—'
    texte = str(valeur)
    champ = _champ(modele, nom)
    choix = {str(cle): str(dit) for cle, dit in getattr(champ, 'flatchoices', None) or ()}
    if texte in choix:
        return choix[texte]
    if texte in ('True', 'False'):
        return 'oui' if texte == 'True' else 'non'
    return _date_lisible(texte) or texte
