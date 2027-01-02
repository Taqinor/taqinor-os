"""Question N (fondateur, 02/01/2027) — les messages en arabe du client réglé en arabe.

Construits et ÉTEINTS : ``ARABE_RELU`` s'allume avec celui des pages par lien
(``frontend/src/features/lien/langueLien.js``), une fois les phrases relues par une
personne arabophone ; un test échoue si l'un est allumé sans l'autre. Un message arabe
ouvre la page en arabe (``?langue=ar``)."""
from django.utils import timezone

ARABE_RELU = False


def en_arabe(client):
    """L'arabe est allumé et la fiche du client est réglée en arabe PAR UNE PERSONNE. Un lead
    « Darija » règle aussi sa fiche en arabe, tout seul, à la création du client : ce client-là
    lit le français et garde le bouton (fondateur, 02/01/2027)."""
    return (ARABE_RELU and getattr(client, 'langue_document', None) == 'ar'
            and not client.leads.filter(langue_preferee='darija').exists())


def _isole(texte):
    # Un nom en lettres latines garde son sens de lecture dans la phrase arabe.
    return f'\u2068{texte}\u2069'


def _bonjour(nom):
    return f'مرحبًا {_isole(nom)}،' if nom else 'مرحبًا،'


def page_en_arabe(url):
    return f'{url}?langue=ar'


def message_lien_dossier(nom, url):
    return (f'{_bonjour(nom)} إليكم ملفكم: عروض الأسعار والفواتير والوثائق. '
            f'يُفتح دون كلمة مرور: {page_en_arabe(url)}')


def message_lien_suivi(nom, url):
    return f'{_bonjour(nom)} إليكم صفحة تتبع تركيب نظامكم الشمسي: {page_en_arabe(url)}'


def sujet_identifiants(societe):
    return f'حسابكم في فضاء الزبون: {_isole(societe)}'


def corps_identifiants(nom, societe, adresse, identifiant, mot_de_passe):
    ou_entrer = f'سجلوا الدخول من هنا: {adresse}\n' if adresse else ''
    return (
        f'{_bonjour(nom)}\n\n'
        f'تم فتح حسابكم في فضاء الزبون لدى {_isole(societe)}.\n\n'
        f'{ou_entrer}'
        f'اسم المستخدم: {identifiant}\n'
        f'كلمة المرور المؤقتة: {mot_de_passe}\n\n'
        f'سيُطلب منكم تغييرها عند أول دخول.\n')


def sujet_invitation(societe):
    return f'دعوة إلى فضاء الزبون: {_isole(societe)}'


def corps_invitation(nom, societe, lien, connexion, expire_le):
    espace = (f'فضاء الزبون الخاص بـ {_isole(nom)} لدى {_isole(societe)}' if nom
              else f'فضاء الزبون لدى {_isole(societe)}')
    fin = timezone.localtime(expire_le)
    return (
        f'مرحبًا،\n\n'
        f'تمت دعوتكم إلى {espace}.\n\n'
        f'افتحوا هذا الرابط لاختيار كلمة المرور:\n{lien}\n\n'
        f'ينتهي هذا الرابط يوم {_isole(f"{fin:%d/%m/%Y}")} على الساعة {_isole(f"{fin:%H:%M}")}.\n\n'
        f'للعودة لاحقًا، بعنوان البريد الإلكتروني هذا: {connexion}\n')
