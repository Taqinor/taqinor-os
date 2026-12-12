"""CADV140 (12/12/2026, « visite d'abord ») — les lignes `MessageTemplate` encore
au texte d'AVANT reçoivent les nouveaux textes par défaut de J1, J2, J7 et J14
(CADV139 : proposer la visite technique gratuite, sans engagement).

Une ligne n'existe que si la société a enregistré un message (l'écran pré-remplit
le défaut) : elle peut porter EXACTEMENT l'ancien défaut sans avoir été
personnalisée, et le moteur la lirait comme un texte « maison » que le nouveau
défaut n'atteindrait jamais. Chaque texte ci-dessous est l'ancien défaut GELÉ en
littéral (jamais importé : le module des défauts continue de bouger), suivi de
l'endroit où la phrase de visite s'insère. Une ligne n'est réécrite que si son
champ vaut EXACTEMENT l'ancien texte ; un texte retouché par la société, ou un
champ vide (défaut du code), n'est jamais touché. Idempotente : la 2e application
ne retrouve plus d'ancien texte. Réversible : une ligne égale au nouveau texte
retrouve l'ancien.
"""
from django.db import migrations

#: ``(clé, champ) -> (ancien texte, fragment qui précède l'ajout, ajout)``.
_TEXTES = {
    ('j1_pdf', 'corps_fr'): (
        "Bonjour {civilite} {prenom}, j'espère que vous allez bien. Je vous ai envoyé"
        " votre proposition solaire — est-ce que le PDF s'ouvre bien de votre côté ? "
        "Prenez le temps de la regarder tranquillement, et dites-moi ce qui vous a le"
        " plus parlé. Je suis là pour la moindre question. Répondez STOP et je "
        "n'insiste plus.",
        " là pour la moindre question. ",
        "Si vous le souhaitez, vous pouvez demander une visite technique gratuite, "
        "sans engagement, depuis votre devis : {lien}. "),
    ('j1_pdf', 'corps_darija'): (
        "السلام عليكم {civilite} {prenom}، كنتمنى تكونو بخير. صيفطت ليكم العرض ديال "
        "الطاقة الشمسية ديالكم — واش كيحل عندكم مزيان الـ PDF؟ خدو الوقت باش تشوفوه "
        "بشوية، وقولوا ليا شنو اللي عجبكم بزاف. أنا هنا لأي سؤال. جاوبو STOP وما "
        "نلحوش عليكم.",
        "عجبكم بزاف. أنا هنا لأي سؤال. ",
        "وإلا بغيتو، تقدرو تطلبو زيارة تقنية بلا فلوس، ما كتلزمكم بوالو، من العرض "
        "ديالكم: {lien}. "),
    ('appel_suivi_j2', 'corps_fr'): (
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je vous appelle au "
        "sujet de la proposition solaire que je vous ai envoyée : avez-vous pu la "
        "regarder ? Dites-moi ce qui vous paraît clair et ce qui mérite une "
        "explication.",
        "ce qui mérite une explication.",
        " Si vous le souhaitez, je peux aussi organiser une visite technique "
        "gratuite, sans engagement."),
    ('appel_suivi_j2', 'corps_darija'): (
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. كنعيط ليكم بخصوص"
        " العرض ديال الطاقة الشمسية اللي صيفطت ليكم: واش قدرتو تشوفوه؟ قولوا ليا شنو "
        "اللي واضح ليكم وشنو اللي خاصو شرح.",
        " واضح ليكم وشنو اللي خاصو شرح.",
        " وإلا بغيتو، نقدر ننظم ليكم زيارة تقنية بلا فلوس، ما كتلزمكم بوالو."),
    ('appel_suivi_j7', 'corps_fr'): (
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je reviens vers vous "
        "au sujet de votre proposition solaire : qu'est-ce qui reste à éclaircir "
        "avant de décider ? Si un point vous freine, le budget, la pose ou le "
        "calendrier, on le regarde ensemble.",
        "drier, on le regarde ensemble.",
        " Je peux aussi organiser une visite technique gratuite, sans engagement, "
        "quand cela vous arrange."),
    ('appel_suivi_j7', 'corps_darija'): (
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. كنرجع ليكم بخصوص"
        " العرض ديال الطاقة الشمسية ديالكم: شنو باقي خاصو يتوضح قبل ما تقررو؟ إلا "
        "كانت شي نقطة مخلياكم مترددين، الميزانية، التركيب ولا الوقت، نشوفوها مع "
        "بعضياتنا.",
        "لا الوقت، نشوفوها مع بعضياتنا.",
        " ونقدر نبرمج ليكم زيارة تقنية بلا فلوس، ما كتلزمكم بوالو، ف الوقت اللي "
        "يناسبكم."),
    ('appel_suivi_j11', 'corps_fr'): (
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je fais le point avec"
        " vous sur votre proposition solaire : où en est votre réflexion ? S'il vous "
        "faut plus de temps ou d'autres informations, dites-le-moi simplement.",
        ": où en est votre réflexion ? ",
        "Avant de décider, je peux organiser une visite technique gratuite, sans "
        "engagement, pour confirmer les points techniques chez vous. "),
    ('appel_suivi_j11', 'corps_darija'): (
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. بغيت نديرو "
        "النقطة معاكم على العرض ديال الطاقة الشمسية ديالكم: فين وصلتو ف التفكير؟ إلا "
        "خاصكم شي وقت زايد ولا شي معلومات أخرى، غير قولوها ليا بلا حرج.",
        " ديالكم: فين وصلتو ف التفكير؟ ",
        "قبل ما تقررو، نقدر نبرمج ليكم زيارة تقنية بلا فلوس، ما كتلزمكم بوالو، باش "
        "نأكدو النقط التقنية عندكم. "),
}


def _paires():
    for (cle, champ), (ancien, avant, ajout) in _TEXTES.items():
        yield cle, champ, ancien, ancien.replace(avant, avant + ajout, 1)


def _remplacer(apps, de_l_ancien):
    Message = apps.get_model('parametres', 'MessageTemplate')
    for cle, champ, ancien, nouveau in _paires():
        de, vers = (ancien, nouveau) if de_l_ancien else (nouveau, ancien)
        # Ligne par ligne (comme 0146) : jamais un UPDATE global non borné.
        for ligne in Message.objects.filter(cle=cle, **{champ: de}).iterator():
            setattr(ligne, champ, vers)
            ligne.save(update_fields=[champ])


def vers_visite(apps, schema_editor):
    _remplacer(apps, True)


def vers_ancien(apps, schema_editor):
    _remplacer(apps, False)


class Migration(migrations.Migration):

    dependencies = [
        ('parametres', '0149_inclinaison_defaut_20'),
    ]

    operations = [
        migrations.RunPython(vers_visite, vers_ancien),
    ]
