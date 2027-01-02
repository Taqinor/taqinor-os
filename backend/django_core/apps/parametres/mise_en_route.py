"""Première mise en route d'une société : les huit étapes montrées au Directeur
sur l'accueil des réglages (décision du fondateur, 02/01/2027).

Une étape est faite quand ses champs sont REMPLIS, ou quand le Directeur la
CONFIRME d'un clic. Une mention que la loi exige ne se passe pas en silence :
l'étape reste affichée « à compléter » tant qu'elle manque. La liste est finie
quand les étapes 1 à 6 sont faites ; les étapes 7 et 8 informent et ne la
retiennent jamais. Rien ici ne bloque un envoi.

La confirmation est une ligne du journal des réglages (qui, quand), jamais
purgée (``retention``) : aucune colonne de plus.
"""
import re
import unicodedata

from core.conflit_etat import ConflitEtat

SECTION = 'mise_en_route'
A_FAIRE, A_COMPLETER, REMPLIE, CONFIRMEE, A_SAVOIR = (
    'a_faire', 'a_completer', 'remplie', 'confirmee', 'a_savoir')

#: Ce qui ne se passe pas en silence : ICE, IF, RC, patente, forme et capital
#: (D-PP-51), et le nom et l'adresse de la société (siège).
_EXIGEES = {'nom', 'adresse', 'ice', 'identifiant_fiscal', 'rc', 'patente',
            'forme_juridique', 'capital_social'}
#: Les seules formes sans capital à imprimer. Toute autre forme, si mal écrite
#: soit-elle (« S. à r.l. »), doit dire le sien.
_SANS_CAPITAL = re.compile(
    r'\bAUTO ?ENTREPRENEU|PERSONNE PHYSIQUE|(ENTREPRISE|AFFAIRE) INDIVIDUELLE'
    r'|ENTREPRENEUR INDIVIDUEL|PROFESSION LIBERALE|\bASSOCIATION\b'
    r'|\b(GIE|FONDATION)\b|GROUPEMENT D INTERET ECONOMIQUE')
#: Écrits pour passer l'étape : ils ne disent rien.
_SANS_REPONSE = {'N A', 'NA', 'A COMPLETER', 'A RENSEIGNER', 'A REMPLIR'}

#: (clé, titre, où c'est imprimé, [(champ du profil, libellé, champ à l'écran)]).
_ETAPES_A_REMPLIR = (
    ('identite', 'Identité', 'Sur vos devis et factures.', (
        ('nom', 'nom', 'pe-nom'), ('adresse', 'adresse', 'pe-adresse'),
        ('telephone', 'téléphone', 'pe-telephone'),
        ('email', 'e-mail', 'pe-email'))),
    ('mentions', 'Mentions légales', 'Sur vos devis et factures.', (
        ('ice', 'ICE', 'pe-ice'), ('identifiant_fiscal', 'IF', 'pe-if'),
        ('rc', 'RC', 'pe-rc'), ('patente', 'patente', 'pe-patente'),
        ('forme_juridique', 'forme juridique', 'pe-forme_juridique'),
        ('capital_social', 'capital', 'pe-capital_social'))),
    ('logo', 'Logo', 'Sur vos devis et factures.', (
        ('logo_key', 'logo', 'pe-logo'),)),
    ('rib', 'RIB', 'Sur vos factures, jamais sur le devis.', (
        ('rib', 'RIB', 'pe-rib'), ('banque', 'banque', 'pe-banque'))),
)
_TITRES = {cle: titre for cle, titre, _ou, _champs in _ETAPES_A_REMPLIR} | {
    'tva': 'TVA', 'numerotation': 'Numérotation'}


def _nombre(valeur):
    return f'{valeur:f}'.rstrip('0').rstrip('.').replace('.', ',')


def _mots(valeur):
    """Les lettres et chiffres de ``valeur``, sans accent, en majuscules : vide
    pour un tiret, un point ou un caractère invisible."""
    nu = ''.join(c for c in unicodedata.normalize('NFKD', str(valeur or ''))
                 if unicodedata.category(c) not in ('Cf', 'Mn'))
    return ' '.join(re.findall(r'[^\W_]+', nu)).upper()


def _vide(profil, champ):
    """Le champ manque-t-il ? Le capital ne manque pas à qui n'en a pas."""
    mots = _mots(getattr(profil, champ, ''))
    if mots and mots not in _SANS_REPONSE:
        return False
    return champ != 'capital_social' or not _SANS_CAPITAL.search(
        _mots(profil.forme_juridique))


def _passer(etape, profil):
    """« Continuer sans » : l'étape est confirmée, ou reste « à compléter » si
    une mention exigée par la loi manque."""
    champs = next((e[3] for e in _ETAPES_A_REMPLIR if e[0] == etape['cle']), ())
    exigees = [(libelle, ecran) for champ, libelle, ecran in champs
               if champ in _EXIGEES and _vide(profil, champ)]
    etape.update(confirmer='', statut=A_COMPLETER if exigees else CONFIRMEE)
    if exigees:
        noms = ', '.join(nom for nom, _ecran in exigees)
        etape.update(detail=f'Il manque : {noms}.', champ=exigees[0][1],
                     imprime='Obligatoire sur vos factures.')


def _etape_a_remplir(profil, cle, titre, ou, champs):
    vides = [(libelle, ecran) for champ, libelle, ecran in champs
             if _vide(profil, champ)]
    detail = f"Il manque : {', '.join(nom for nom, _e in vides)}." if vides else ou
    return {
        'cle': cle, 'titre': titre, 'detail': detail,
        'imprime': ou if vides else '',
        'statut': A_FAIRE if vides else REMPLIE,
        'confirmer': 'Continuer sans' if vides else '',
        'onglet': 'societe', 'champ': (vides or [('', champs[0][2])])[0][1],
    }


def _etape_tva(profil):
    standard, panneaux = profil.tva_standard, profil.tva_panneaux
    change = (standard, panneaux) != (20, 10)
    return {
        'cle': 'tva', 'titre': 'TVA', 'imprime': '',
        'detail': (f'{_nombre(standard)} % en général, '
                   f'{_nombre(panneaux)} % sur les panneaux.'),
        'statut': REMPLIE if change else A_FAIRE,
        'confirmer': '' if change else "C'est bon",
        'onglet': 'devis', 'champ': 'pe-tva-standard',
    }


def _etape_numerotation(company):
    from apps.ventes.utils.company_settings import (
        DEFAULT_PREFIXES, numbering_config,
    )
    config = {cle: numbering_config(company, cle) for cle in DEFAULT_PREFIXES}
    change = any(c != {'prefix': DEFAULT_PREFIXES[cle], 'padding': 4,
                       'period': 'monthly'} for cle, c in config.items())
    return {
        'cle': 'numerotation', 'titre': 'Numérotation', 'imprime': '',
        'detail': (f"Vos devis commencent par {config['devis']['prefix']}, "
                   f"vos factures par {config['facture']['prefix']}."),
        'statut': REMPLIE if change else A_FAIRE,
        'confirmer': '' if change else "C'est bon",
        'onglet': 'devis', 'champ': 'pe-prefixe-devis',
    }


def _etapes_a_savoir():
    from .envois_clients import email_branche
    branche = email_branche()
    return [
        {'cle': 'textes', 'titre': 'Textes', 'imprime': '',
         'detail': ('Vos messages WhatsApp et vos e-mails sont déjà écrits. '
                    'Relisez-les quand vous voulez.'),
         'statut': A_SAVOIR, 'confirmer': '',
         'onglet': 'messages', 'champ': ''},
        {'cle': 'envoi_emails', 'titre': 'Envoi des e-mails', 'imprime': '',
         'detail': ("Le compte d'envoi est branché." if branche else
                    "Le compte d'envoi n'est pas branché : aucun e-mail ne part."),
         'statut': REMPLIE if branche else A_SAVOIR, 'confirmer': '',
         'onglet': 'email', 'champ': ''},
    ]


def etapes(company):
    """``{'terminee', 'etapes'}`` pour CETTE société, dans l'ordre affiché."""
    from .models import CompanyProfile, SettingsAuditLog
    profil = CompanyProfile.lire(company)
    lignes = {e[0]: _etape_a_remplir(profil, *e) for e in _ETAPES_A_REMPLIR}
    a_regler = [lignes['identite'], lignes['mentions'], lignes['logo'],
                _etape_tva(profil), lignes['rib'], _etape_numerotation(company)]
    confirmees = set(SettingsAuditLog.objects.filter(
        company=company, section=SECTION).values_list('field', flat=True))
    for etape in a_regler:
        if etape['statut'] == A_FAIRE and etape['cle'] in confirmees:
            _passer(etape, profil)
    toutes = a_regler + _etapes_a_savoir()
    for numero, etape in enumerate(toutes, start=1):
        etape['numero'] = numero
    return {'terminee': all(e['statut'] not in (A_FAIRE, A_COMPLETER)
                            for e in a_regler),
            'etapes': toutes}


def confirmer(company, user, cle):
    """Le Directeur tient l'étape pour réglée. Rejouer ne réécrit rien."""
    from .models import SettingsAuditLog
    if not isinstance(cle, str) or cle not in _TITRES:
        raise ConflitEtat('Cette étape ne se confirme pas.')
    if not SettingsAuditLog.objects.filter(
            company=company, section=SECTION, field=cle).exists():
        SettingsAuditLog.log_change(
            company=company, user=user, section=SECTION, field=cle,
            field_label=_TITRES[cle], old='', new='Confirmé')
    return etapes(company)
