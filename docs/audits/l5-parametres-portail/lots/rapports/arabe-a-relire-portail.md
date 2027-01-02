# Arabe du portail client : phrases à relire

375 phrases, rangées par page. Écrites par Claude, relues par personne. Le fondateur les relit lui-même (02/01/2027).

**Comment faire.** Colonne « Correction » : le nouveau texte, ou rien si la phrase va bien. Pour une phrase avec un nom, une date ou un
nombre, corriger l'exemple suffit. Les captures sont dans `captures-arabe/`. Pour voir une page en vrai : ajouter `?langue=ar` à la fin d'un lien.

**À trancher une fois pour tout** : vouvoyer au pluriel (أنتم) ; les mois à l'usage marocain (غشت، شتنبر، نونبر، دجنبر) ; les chiffres 1 2 3 ;
« عرض السعر » pour devis, « التركيب » pour la pose et pour l'installation, « الورشة » pour chantier, « التسليم » pour réception, « الزبون » pour client.

**Rien ne s'allume avant son retour**, sauf les deux premières parties, déjà en ligne avant cette règle. Au retour, les corrections se
reportent dans `frontend/src/features/lien/arabe.js` (pages), `frontend/src/features/portail/langue.js` (invitation et menu) et
`backend/django_core/apps/portail/messages_arabe.py` (messages), puis `ARABE_RELU` passe à vrai aux deux endroits, ensemble.
Les pages de partage, de dépôt et de signature ont leur propre liste : `arabe-a-relire-documents.md`.

## Page d'invitation (17)

**À relire en premier : les clients la voient déjà.** Elle tutoie ; toutes les autres pages vouvoient (أنتم) : à accorder ?

| Français | Arabe | Où | Correction |
|---|---|---|---|
| Rejoindre l’espace client | <span dir="rtl">الانضمام إلى فضاء الزبون</span> | choisir son mot de passe ([86-invitation](captures-arabe/86-invitation.jpg)) | |
| Choisissez le mot de passe de votre compte. | <span dir="rtl">اختر كلمة المرور لحسابك.</span> | choisir son mot de passe ([86-invitation](captures-arabe/86-invitation.jpg)) | |
| Mot de passe | <span dir="rtl">كلمة المرور</span> | choisir son mot de passe ([86-invitation](captures-arabe/86-invitation.jpg)) | |
| Confirmez le mot de passe | <span dir="rtl">تأكيد كلمة المرور</span> | choisir son mot de passe ([86-invitation](captures-arabe/86-invitation.jpg)) | |
| Créer mon compte | <span dir="rtl">إنشاء حسابي</span> | choisir son mot de passe ([86-invitation](captures-arabe/86-invitation.jpg)) | |
| Les deux mots de passe ne correspondent pas. | <span dir="rtl">كلمتا المرور غير متطابقتين.</span> | les deux mots de passe diffèrent ([87-invitation-differents](captures-arabe/87-invitation-differents.jpg)) | |
| L’invitation n’a pas pu être acceptée. | <span dir="rtl">تعذر قبول الدعوة.</span> | compte non créé ([88-invitation-echec](captures-arabe/88-invitation-echec.jpg)) | |
| Compte créé — vous pouvez maintenant vous connecter. | <span dir="rtl">تم إنشاء الحساب. يمكنك الآن تسجيل الدخول.</span> | compte créé ([89-invitation-compte-cree](captures-arabe/89-invitation-compte-cree.jpg)) | |
| Se connecter | <span dir="rtl">تسجيل الدخول</span> | compte créé ([89-invitation-compte-cree](captures-arabe/89-invitation-compte-cree.jpg)) | |
| Votre identifiant : | <span dir="rtl">اسم المستخدم الخاص بك:</span> | compte créé ([89-invitation-compte-cree](captures-arabe/89-invitation-compte-cree.jpg)) | |
| Ce lien d’invitation n’est plus valable : il a expiré, a déjà servi ou a été retiré. | <span dir="rtl">رابط الدعوة لم يعد صالحًا: انتهت مدته أو سبق استعماله أو تم سحبه.</span> | invitation expirée ([90-invitation-expiree](captures-arabe/90-invitation-expiree.jpg)) | |
| Demandez une nouvelle invitation à la personne qui vous a invité. | <span dir="rtl">اطلب دعوة جديدة من الشخص الذي دعاك.</span> | invitation expirée ([90-invitation-expiree](captures-arabe/90-invitation-expiree.jpg)) | |
| Vous avez déjà créé votre compte ? Connectez-vous. | <span dir="rtl">هل سبق أن أنشأت حسابك؟ سجّل الدخول.</span> | invitation expirée ([90-invitation-expiree](captures-arabe/90-invitation-expiree.jpg)) | |
| Ce lien d’invitation est incomplet. Ouvrez-le depuis l’e-mail reçu. | <span dir="rtl">رابط الدعوة غير كامل. افتحه من البريد الإلكتروني الذي توصلت به.</span> | lien incomplet ([91-invitation-incomplete](captures-arabe/91-invitation-incomplete.jpg)) | |
| La vérification n’a pas abouti. Votre connexion est peut-être coupée. | <span dir="rtl">تعذر التحقق. ربما انقطع الاتصال بالإنترنت.</span> | vérification impossible ([92-invitation-panne](captures-arabe/92-invitation-panne.jpg)) | |
| Réessayer | <span dir="rtl">إعادة المحاولة</span> | vérification impossible ([92-invitation-panne](captures-arabe/92-invitation-panne.jpg)) | |
| Vérification de votre invitation… | <span dir="rtl">جارٍ التحقق من دعوتك…</span> | vérification en cours ([93-invitation-verification](captures-arabe/93-invitation-verification.jpg)) | |

## Menu de l'espace avec compte (15)

**Déjà visible aussi** (bouton « AR »). Seul le menu est traduit, et pas en entier : Chantiers, Documents, SAV, Équipe, Contrats,
Consommation, Mes données et le contenu des pages restent en français. « Client » s'y dit العميل, et الزبون partout ailleurs : lequel garder ?

| Français | Arabe | Où | Correction |
|---|---|---|---|
| Espace client | <span dir="rtl">فضاء العميل</span> | titre ([menu-espace-client](captures-arabe/menu-espace-client.jpg)) | |
| Se déconnecter | <span dir="rtl">تسجيل الخروج</span> | bouton ([menu-espace-client](captures-arabe/menu-espace-client.jpg)) | |
| Mon mot de passe | <span dir="rtl">كلمة المرور</span> | bouton ([menu-espace-client](captures-arabe/menu-espace-client.jpg)) | |
| Tableau de bord | <span dir="rtl">لوحة التحكم</span> | menu ([menu-espace-client](captures-arabe/menu-espace-client.jpg)) | |
| Devis | <span dir="rtl">عروض الأسعار</span> | menu ([menu-espace-client](captures-arabe/menu-espace-client.jpg)) | |
| Commandes & Factures | <span dir="rtl">الطلبات والفواتير</span> | menu ([menu-espace-client](captures-arabe/menu-espace-client.jpg)) | |
| Livraisons | <span dir="rtl">التسليمات</span> | menu ([menu-espace-client](captures-arabe/menu-espace-client.jpg)) | |
| Langue | <span dir="rtl">اللغة</span> | lu par le lecteur d’écran seulement ([menu-espace-client](captures-arabe/menu-espace-client.jpg)) | |
| Navigation du portail | <span dir="rtl">تصفح البوابة</span> | lu par le lecteur d’écran seulement ([menu-espace-client](captures-arabe/menu-espace-client.jpg)) | |
| Aller au contenu | <span dir="rtl">الانتقال إلى المحتوى</span> | lu par le lecteur d’écran seulement ([menu-espace-client](captures-arabe/menu-espace-client.jpg)) | |
| Espace partenaire | <span dir="rtl">فضاء الشريك</span> | menu du partenaire, sans capture | |
| Mes affaires | <span dir="rtl">صفقاتي</span> | menu du partenaire, sans capture | |
| Mes commissions | <span dir="rtl">عمولاتي</span> | menu du partenaire, sans capture | |
| Espace fournisseur | <span dir="rtl">فضاء المورّد</span> | menu du fournisseur, sans capture | |
| Mes commandes | <span dir="rtl">طلبياتي</span> | menu du fournisseur, sans capture | |

## Lien expiré et pannes de connexion (20)

| Français | Arabe | Où | Correction |
|---|---|---|---|
| Suivi de votre intervention | <span dir="rtl">متابعة التدخل لديكم</span> | lien de suivi expiré ([77-lien-expire](captures-arabe/77-lien-expire.jpg)) | |
| Lien expiré | <span dir="rtl">رابط منتهي الصلاحية</span> | lien de suivi expiré, lu par le lecteur d’écran seulement ([77-lien-expire](captures-arabe/77-lien-expire.jpg)) | |
| Ce lien n'est plus valide | <span dir="rtl">هذا الرابط لم يعد صالحًا</span> | lien de suivi expiré ([77-lien-expire](captures-arabe/77-lien-expire.jpg)) | |
| Il est trop ancien ou incomplet. Votre dossier, lui, ne change pas. | <span dir="rtl">الرابط قديم جدًا أو غير كامل. أما ملفكم فلم يتغير.</span> | lien de suivi expiré ([77-lien-expire](captures-arabe/77-lien-expire.jpg)) | |
| Demander un nouveau lien | <span dir="rtl">طلب رابط جديد</span> | lien de suivi expiré ([77-lien-expire](captures-arabe/77-lien-expire.jpg)) | |
| Si votre dossier est reconnu, la personne qui le suit reçoit la demande et vous renvoie un lien. | <span dir="rtl">إذا تم التعرف على ملفكم، فسيتوصل الشخص المكلف به بالطلب ويرسل إليكم رابطًا.</span> | lien de suivi expiré ([77-lien-expire](captures-arabe/77-lien-expire.jpg)) | |
| Le nouveau lien part au numéro déjà noté dans votre dossier. Aucun numéro ne vous est demandé ici. | <span dir="rtl">يُرسل الرابط الجديد إلى الرقم المسجل في ملفكم. لا يُطلب منكم أي رقم هنا.</span> | lien de suivi expiré ([77-lien-expire](captures-arabe/77-lien-expire.jpg)) | |
| Vous pouvez aussi répondre au message qui vous a apporté ce lien. | <span dir="rtl">يمكنكم أيضًا الرد على الرسالة التي وصلكم فيها هذا الرابط.</span> | lien de suivi expiré ([77-lien-expire](captures-arabe/77-lien-expire.jpg)) | |
| Merci | <span dir="rtl">شكرًا</span> | nouveau lien demandé ([78-lien-demande](captures-arabe/78-lien-demande.jpg)) | |
| Si ce lien est reconnu, la personne qui suit votre dossier est prévenue et vous renvoie un lien. | <span dir="rtl">إذا تم التعرف على هذا الرابط، فسيتم إشعار الشخص المكلف بملفكم ليرسل إليكم رابطًا جديدًا.</span> | nouveau lien demandé ([78-lien-demande](captures-arabe/78-lien-demande.jpg)) | |
| Un lien plus récent vous a peut-être déjà été envoyé : regardez vos derniers messages. | <span dir="rtl">ربما أُرسل إليكم رابط أحدث: راجعوا رسائلكم الأخيرة.</span> | nouveau lien demandé ([78-lien-demande](captures-arabe/78-lien-demande.jpg)) | |
| Votre demande n'est pas partie. Réessayez dans un instant. | <span dir="rtl">لم يُرسل طلبكم. أعيدوا المحاولة بعد لحظات.</span> | nouveau lien, demande non partie ([79-lien-demande-echec](captures-arabe/79-lien-demande-echec.jpg)) | |
| Souci passager | <span dir="rtl">مشكل عابر</span> | page de suivi, panne chez nous, lu par le lecteur d’écran seulement ([81-suivi-panne](captures-arabe/81-suivi-panne.jpg)) | |
| Un souci de notre côté | <span dir="rtl">حدث خلل من جانبنا</span> | page de suivi, panne chez nous ([81-suivi-panne](captures-arabe/81-suivi-panne.jpg)) | |
| La page n'a pas pu se charger | <span dir="rtl">تعذر تحميل الصفحة</span> | page de suivi, sans connexion ([82-suivi-hors-ligne](captures-arabe/82-suivi-hors-ligne.jpg)) | |
| Vérifiez votre connexion internet, puis réessayez. | <span dir="rtl">تحققوا من اتصالكم بالإنترنت ثم أعيدوا المحاولة.</span> | page de suivi, sans connexion ([82-suivi-hors-ligne](captures-arabe/82-suivi-hors-ligne.jpg)) | |
| Votre lien reste valable. Réessayez dans un instant. | <span dir="rtl">رابطكم ما زال صالحًا. أعيدوا المحاولة بعد لحظات.</span> | « Votre dossier », panne chez nous ([83-dossier-panne](captures-arabe/83-dossier-panne.jpg)) | |
| Votre lien reste valable. | <span dir="rtl">رابطكم ما زال صالحًا.</span> | « Votre dossier », sans connexion ([84-dossier-hors-ligne](captures-arabe/84-dossier-hors-ligne.jpg)) | |
| Chargement… | <span dir="rtl">جارٍ التحميل…</span> | page de suivi, chargement ([85-chargement](captures-arabe/85-chargement.jpg)) | |
| Chargement | <span dir="rtl">جارٍ التحميل</span> | page de suivi, chargement, lu par le lecteur d’écran seulement ([85-chargement](captures-arabe/85-chargement.jpg)) | |

## Suivi du chantier (143)

| Français | Arabe | Où | Correction |
|---|---|---|---|
| Ouvrir | <span dir="rtl">فتح</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| fait | <span dir="rtl">تم</span> | avant la pose, date à confirmer, lu par le lecteur d’écran seulement ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| en cours | <span dir="rtl">جارٍ</span> | avant la pose, date à confirmer, lu par le lecteur d’écran seulement ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| à venir | <span dir="rtl">لاحقًا</span> | avant la pose, date à confirmer, lu par le lecteur d’écran seulement ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Votre prochaine étape | <span dir="rtl">مرحلتكم التالية</span> | avant la pose, date à confirmer, lu par le lecteur d’écran seulement ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Les étapes de votre installation | <span dir="rtl">مراحل تركيبكم</span> | avant la pose, date à confirmer, lu par le lecteur d’écran seulement ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Nouvelles et documents | <span dir="rtl">المستجدات والوثائق</span> | avant la pose, date à confirmer, lu par le lecteur d’écran seulement ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Votre installation solaire | <span dir="rtl">تركيبكم الشمسي</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Bonjour | <span dir="rtl">مرحبًا</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Les étapes | <span dir="rtl">المراحل</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Vous êtes ici | <span dir="rtl">أنتم هنا</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Devis signé | <span dir="rtl">توقيع عرض السعر</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Matériel commandé | <span dir="rtl">طلب المعدات</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Pose planifiée | <span dir="rtl">برمجة التركيب</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Pose | <span dir="rtl">التركيب</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Mise en service | <span dir="rtl">التشغيل</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Réception avec vous | <span dir="rtl">التسليم بحضوركم</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Dossier complet et garanties | <span dir="rtl">اكتمال الملف والضمانات</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Raccordement | <span dir="rtl">الربط بالشبكة</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Dossier réseau (loi 82-21) | <span dir="rtl">ملف الربط بالشبكة (القانون 82-21)</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Dernières nouvelles | <span dir="rtl">آخر المستجدات</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Votre devis est signé. | <span dir="rtl">تم توقيع عرض السعر.</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Votre matériel est commandé. | <span dir="rtl">تم طلب المعدات.</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Photo de votre chantier | <span dir="rtl">صورة من ورشتكم</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Vos documents | <span dir="rtl">وثائقكم</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Compte rendu d'intervention | <span dir="rtl">تقرير التدخل</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Garantie de pose | <span dir="rtl">ضمان التركيب</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Garantie d'étanchéité | <span dir="rtl">ضمان العزل ضد تسرب الماء</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| votre conseillère | <span dir="rtl">مستشارتكم</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Appeler | <span dir="rtl">اتصال</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Confirmer la pose | <span dir="rtl">تأكيد موعد التركيب</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Proposer une autre date | <span dir="rtl">اقتراح تاريخ آخر</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Bonjour M. Bennani | <span dir="rtl">مرحبًا ⁨M. Bennani⁩</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Votre pose est prévue mercredi 23 décembre | <span dir="rtl">التركيب مقرر يوم الأربعاء 23 دجنبر</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| mercredi 23 décembre | <span dir="rtl">الأربعاء 23 دجنبر</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| L'équipe de Hamza arrive entre 8 h et 9 h. | <span dir="rtl">يصل فريق ⁨Hamza⁩ بين 8:00 و9:00.</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Trois personnes, pendant deux jours. | <span dir="rtl">3 أشخاص، لمدة يومين.</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Raccordement prévu lundi 28 décembre. | <span dir="rtl">الربط بالشبكة: مقرر الاثنين 28 دجنبر.</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Prochaine nouvelle le mercredi 16 décembre. | <span dir="rtl">الخبر القادم يوم الأربعاء 16 دجنبر.</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| du 23 déc. | <span dir="rtl">ليوم 23 دجنبر</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| étape 3 sur 7 | <span dir="rtl">المرحلة 3 من 7</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| 1er déc. | <span dir="rtl">1 دجنبر</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| déposé le lundi 28 décembre. En attente de la réponse de l'organisme (ONEE). | <span dir="rtl">تم إيداعه يوم الاثنين 28 دجنبر. في انتظار جواب الجهة المختصة (⁨ONEE⁩).</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Voir la photo du samedi 5 décembre | <span dir="rtl">عرض الصورة ليوم السبت 5 دجنبر</span> | avant la pose, date à confirmer, lu par le lecteur d’écran seulement ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Garantie de pose : 2 ans · Garantie d'étanchéité : 10 ans | <span dir="rtl">ضمان التركيب: سنتان · ضمان العزل ضد تسرب الماء: 10 سنوات</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Salma, | <span dir="rtl">⁨Salma⁩،</span> | avant la pose, date à confirmer ([01-pose-a-confirmer](captures-arabe/01-pose-a-confirmer.jpg)) | |
| Annuler | <span dir="rtl">إلغاء</span> | avant la pose, « Proposer une autre date » ([02-proposer-une-date](captures-arabe/02-proposer-une-date.jpg)) | |
| Aucun document à consulter pour le moment. | <span dir="rtl">لا توجد وثائق للاطلاع عليها حاليًا.</span> | avant la pose, « Proposer une autre date » ([02-proposer-une-date](captures-arabe/02-proposer-une-date.jpg)) | |
| Quel jour vous conviendrait pour la pose ? | <span dir="rtl">ما اليوم الذي يناسبكم للتركيب؟</span> | avant la pose, « Proposer une autre date » ([02-proposer-une-date](captures-arabe/02-proposer-une-date.jpg)) | |
| Envoyer cette date | <span dir="rtl">إرسال هذا التاريخ</span> | avant la pose, « Proposer une autre date » ([02-proposer-une-date](captures-arabe/02-proposer-une-date.jpg)) | |
| Choisissez le jour qui vous conviendrait. | <span dir="rtl">اختاروا اليوم الذي يناسبكم.</span> | avant la pose, « Proposer une autre date » ([02-proposer-une-date](captures-arabe/02-proposer-une-date.jpg)) | |
| Choisissez un jour différent de la date prévue. | <span dir="rtl">اختاروا يومًا غير التاريخ المقرر.</span> | la date proposée est la même ([03-meme-date](captures-arabe/03-meme-date.jpg)) | |
| Aucune réponse reçue. Vérifiez votre connexion internet, puis réessayez. | <span dir="rtl">لم نتلق أي رد. تحققوا من اتصالكم بالإنترنت ثم أعيدوا المحاولة.</span> | réponse à la date, sans connexion ([04-reponse-sans-reseau](captures-arabe/04-reponse-sans-reseau.jpg)) | |
| Un souci de notre côté, réessayez dans un instant. | <span dir="rtl">حدث خلل من جانبنا، أعيدوا المحاولة بعد لحظات.</span> | réponse à la date, panne chez nous ([05-reponse-panne](captures-arabe/05-reponse-panne.jpg)) | |
| Ce lien n'est plus valide. Répondez au message qui vous l'a transmis pour en recevoir un nouveau. | <span dir="rtl">هذا الرابط لم يعد صالحًا. ردوا على الرسالة التي وصلكم فيها لتتوصلوا برابط جديد.</span> | réponse à la date, lien expiré entre-temps ([06-reponse-lien-mort](captures-arabe/06-reponse-lien-mort.jpg)) | |
| Trop d'essais à la suite. Réessayez dans une minute. | <span dir="rtl">محاولات كثيرة متتالية. أعيدوا المحاولة بعد دقيقة.</span> | réponse à la date, trop d’essais ([07-reponse-trop](captures-arabe/07-reponse-trop.jpg)) | |
| Cette date n'est plus à confirmer. Rechargez la page. | <span dir="rtl">لم يعد هذا التاريخ بحاجة إلى تأكيد. أعيدوا تحميل الصفحة.</span> | réponse à la date, date déjà changée ([08-reponse-plus-a-confirmer](captures-arabe/08-reponse-plus-a-confirmer.jpg)) | |
| Votre réponse n'a pas pu être enregistrée. Rechargez la page et réessayez. | <span dir="rtl">تعذر تسجيل جوابكم. أعيدوا تحميل الصفحة ثم حاولوا من جديد.</span> | réponse à la date, refus sans raison ([09-reponse-refusee](captures-arabe/09-reponse-refusee.jpg)) | |
| Vous avez confirmé la pose du mercredi 23 décembre. Merci. | <span dir="rtl">لقد أكدتم موعد التركيب يوم الأربعاء 23 دجنبر. شكرًا.</span> | date de pose confirmée par le client ([10-date-confirmee](captures-arabe/10-date-confirmee.jpg)) | |
| L'équipe est attendue ce matin. | <span dir="rtl">الفريق منتظر هذا الصباح.</span> | passage sans nom, l'heure prévue est passée ([100-passage-attendu](captures-arabe/100-passage-attendu.jpg)) | |
| Arrivée prévue lundi 28 décembre, entre 8 h et 9 h. | <span dir="rtl">الوصول مقرر يوم الاثنين 28 دجنبر بين 8:00 و9:00.</span> | passage sans nom, avec une heure ([101-passage-prevu](captures-arabe/101-passage-prevu.jpg)) | |
| Date de votre pose : mercredi 23 décembre. | <span dir="rtl">تاريخ التركيب: الأربعاء 23 دجنبر.</span> | pose en cours, jour non commencé ([102-pose-en-cours-date](captures-arabe/102-pose-en-cours-date.jpg)) | |
| La pose du mercredi 23 décembre : confirmée avec vous par téléphone. | <span dir="rtl">موعد التركيب يوم الأربعاء 23 دجنبر: تم تأكيده معكم هاتفيًا.</span> | date de pose confirmée par téléphone ([11-date-confirmee-telephone](captures-arabe/11-date-confirmee-telephone.jpg)) | |
| Garder la pose | <span dir="rtl">الإبقاء على موعد التركيب</span> | le client a proposé une autre date ([12-autre-date-proposee](captures-arabe/12-autre-date-proposee.jpg)) | |
| Vous avez proposé lundi 28 décembre. Votre demande est transmise à la personne qui suit votre dossier. Tant qu'une nouvelle date n'est pas fixée avec vous, la pose reste prévue mercredi 23 décembre. | <span dir="rtl">لقد اقترحتم يوم الاثنين 28 دجنبر. تم إبلاغ الشخص المكلف بملفكم بطلبكم. ما دام لم يُحدد تاريخ جديد معكم، يبقى التركيب مقررًا يوم الأربعاء 23 دجنبر.</span> | le client a proposé une autre date ([12-autre-date-proposee](captures-arabe/12-autre-date-proposee.jpg)) | |
| Votre devis est signé | <span dir="rtl">تم توقيع عرض السعر</span> | devis signé, pose pas encore datée ([13-devis-signe](captures-arabe/13-devis-signe.jpg)) | |
| Date de votre pose : à fixer avec vous. | <span dir="rtl">تاريخ التركيب: يُحدد معكم.</span> | devis signé, pose pas encore datée ([13-devis-signe](captures-arabe/13-devis-signe.jpg)) | |
| Étape suivante : Matériel commandé. | <span dir="rtl">المرحلة التالية: طلب المعدات.</span> | devis signé, pose pas encore datée ([13-devis-signe](captures-arabe/13-devis-signe.jpg)) | |
| Prochaine nouvelle le lundi 4 janvier. | <span dir="rtl">الخبر القادم يوم الاثنين 4 يناير.</span> | devis signé, pose pas encore datée ([13-devis-signe](captures-arabe/13-devis-signe.jpg)) | |
| Votre devis est accepté | <span dir="rtl">تم قبول عرض السعر</span> | devis accepté sans signature ([14-devis-accepte](captures-arabe/14-devis-accepte.jpg)) | |
| Devis accepté | <span dir="rtl">قبول عرض السعر</span> | devis accepté sans signature ([14-devis-accepte](captures-arabe/14-devis-accepte.jpg)) | |
| Votre devis est accepté. | <span dir="rtl">تم قبول عرض السعر.</span> | devis accepté sans signature ([14-devis-accepte](captures-arabe/14-devis-accepte.jpg)) | |
| L'équipe de Hamza s'occupe de votre pose. | <span dir="rtl">فريق ⁨Hamza⁩ مكلف بالتركيب.</span> | devis accepté sans signature ([14-devis-accepte](captures-arabe/14-devis-accepte.jpg)) | |
| Trois personnes. | <span dir="rtl">3 أشخاص.</span> | devis accepté sans signature ([14-devis-accepte](captures-arabe/14-devis-accepte.jpg)) | |
| Votre matériel est commandé | <span dir="rtl">تم طلب المعدات</span> | matériel commandé ([15-materiel-commande](captures-arabe/15-materiel-commande.jpg)) | |
| votre conseiller | <span dir="rtl">مستشاركم</span> | matériel commandé ([15-materiel-commande](captures-arabe/15-materiel-commande.jpg)) | |
| Étape suivante : Pose planifiée. | <span dir="rtl">المرحلة التالية: برمجة التركيب.</span> | matériel commandé ([15-materiel-commande](captures-arabe/15-materiel-commande.jpg)) | |
| Votre matériel est reçu | <span dir="rtl">وصلت المعدات</span> | matériel reçu ([16-materiel-recu](captures-arabe/16-materiel-recu.jpg)) | |
| Votre pose est planifiée | <span dir="rtl">تمت برمجة التركيب</span> | matériel reçu ([16-materiel-recu](captures-arabe/16-materiel-recu.jpg)) | |
| Votre matériel est reçu. | <span dir="rtl">وصلت المعدات.</span> | matériel reçu ([16-materiel-recu](captures-arabe/16-materiel-recu.jpg)) | |
| votre installateur | <span dir="rtl">شركة التركيب</span> | matériel reçu ([16-materiel-recu](captures-arabe/16-materiel-recu.jpg)) | |
| reçu le 4 déc. | <span dir="rtl">وصلت يوم 4 دجنبر</span> | matériel reçu ([16-materiel-recu](captures-arabe/16-materiel-recu.jpg)) | |
| La nouvelle date est à fixer avec vous. | <span dir="rtl">يُحدد التاريخ الجديد معكم.</span> | date de pose passée, raison dite ([17-date-passee](captures-arabe/17-date-passee.jpg)) | |
| La pose n'a pas pu commencer à cette date. | <span dir="rtl">تعذر بدء التركيب في هذا التاريخ.</span> | date de pose passée, raison dite ([17-date-passee](captures-arabe/17-date-passee.jpg)) | |
| Votre pose était prévue mercredi 23 décembre | <span dir="rtl">كان التركيب مقررًا يوم الأربعاء 23 دجنبر</span> | date de pose passée, raison dite ([17-date-passee](captures-arabe/17-date-passee.jpg)) | |
| Notre équipe n'était pas disponible à cette date. | <span dir="rtl">لم يكن فريقنا متاحًا في هذا التاريخ.</span> | date de pose passée, équipe non disponible ([18-date-passee-equipe](captures-arabe/18-date-passee-equipe.jpg)) | |
| Notre équipe s'occupe de votre pose. | <span dir="rtl">فريقنا مكلف بالتركيب.</span> | avant la pose, sans heure précise ([21-pose-sans-heure](captures-arabe/21-pose-sans-heure.jpg)) | |
| 11 personnes, pendant 12 jours. | <span dir="rtl">11 شخصًا، لمدة 12 يومًا.</span> | avant la pose, sans heure précise ([21-pose-sans-heure](captures-arabe/21-pose-sans-heure.jpg)) | |
| Une personne, pendant trois jours. | <span dir="rtl">شخص واحد، لمدة 3 أيام.</span> | avant la pose, sans heure précise, chef nommé ([22-pose-sans-heure-chef](captures-arabe/22-pose-sans-heure-chef.jpg)) | |
| Raccordement : arrivée prévue lundi 28 décembre, à partir de 9 h. | <span dir="rtl">الربط بالشبكة: الوصول مقرر يوم الاثنين 28 دجنبر ابتداءً من 9:00.</span> | avant la pose, sans heure précise, chef nommé ([22-pose-sans-heure-chef](captures-arabe/22-pose-sans-heure-chef.jpg)) | |
| une journée | <span dir="rtl">يوم واحد</span> | avant la pose, heure de début seule ([23-pose-a-partir-de](captures-arabe/23-pose-a-partir-de.jpg)) | |
| Notre équipe arrive à partir de 8 h. | <span dir="rtl">يصل فريقنا ابتداءً من 8:00.</span> | avant la pose, heure de début seule ([23-pose-a-partir-de](captures-arabe/23-pose-a-partir-de.jpg)) | |
| Pendant une journée. | <span dir="rtl">لمدة يوم واحد.</span> | avant la pose, heure de début seule ([23-pose-a-partir-de](captures-arabe/23-pose-a-partir-de.jpg)) | |
| Votre équipe arrive, dans environ 20 minutes | <span dir="rtl">فريقكم سيصل بعد حوالي 20 دقيقة</span> | l'équipe est en route, avec l'heure d'arrivée ([24-equipe-en-route](captures-arabe/24-equipe-en-route.jpg)) | |
| Votre équipe est à environ 12 km. | <span dir="rtl">فريقكم على بعد حوالي 12 كم.</span> | l'équipe est en route, avec l'heure d'arrivée ([24-equipe-en-route](captures-arabe/24-equipe-en-route.jpg)) | |
| Votre équipe est en route | <span dir="rtl">فريقكم في الطريق إليكم</span> | l'équipe est en route ([25-equipe-en-route-simple](captures-arabe/25-equipe-en-route-simple.jpg)) | |
| Arrivée estimée dans environ 45 minutes. | <span dir="rtl">الوصول المتوقع بعد حوالي 45 دقيقة.</span> | arrivée estimée avant le départ ([26-arrivee-estimee](captures-arabe/26-arrivee-estimee.jpg)) | |
| aujourd'hui | <span dir="rtl">اليوم</span> | l'équipe est sur place, pose commencée ([27-equipe-sur-place](captures-arabe/27-equipe-sur-place.jpg)) | |
| ce matin | <span dir="rtl">هذا الصباح</span> | l'équipe est sur place, pose commencée ([27-equipe-sur-place](captures-arabe/27-equipe-sur-place.jpg)) | |
| Votre pose est en cours | <span dir="rtl">التركيب جارٍ</span> | l'équipe est sur place, pose commencée ([27-equipe-sur-place](captures-arabe/27-equipe-sur-place.jpg)) | |
| Votre équipe est sur place aujourd'hui. | <span dir="rtl">فريقكم موجود لديكم اليوم.</span> | l'équipe est sur place, pose commencée ([27-equipe-sur-place](captures-arabe/27-equipe-sur-place.jpg)) | |
| Aujourd'hui, jour 1 sur 2. | <span dir="rtl">اليوم 1 من أصل 2.</span> | l'équipe est sur place, pose commencée ([27-equipe-sur-place](captures-arabe/27-equipe-sur-place.jpg)) | |
| Pose commencée mercredi 23 décembre. | <span dir="rtl">بدأ التركيب يوم الأربعاء 23 دجنبر.</span> | l'équipe est sur place, pose commencée ([27-equipe-sur-place](captures-arabe/27-equipe-sur-place.jpg)) | |
| Votre équipe revient jeudi 24 décembre, dernier jour prévu de la pose. | <span dir="rtl">يعود فريقكم يوم الخميس 24 دجنبر، وهو آخر يوم مقرر للتركيب.</span> | l'équipe est sur place, pose commencée ([27-equipe-sur-place](captures-arabe/27-equipe-sur-place.jpg)) | |
| L'équipe de Hamza est attendue ce matin. | <span dir="rtl">فريق ⁨Hamza⁩ منتظر هذا الصباح.</span> | l'équipe est sur place, pose commencée ([27-equipe-sur-place](captures-arabe/27-equipe-sur-place.jpg)) | |
| Votre équipe revient lundi 28 décembre. | <span dir="rtl">يعود فريقكم يوم الاثنين 28 دجنبر.</span> | pose commencée, l'équipe revient ([28-pose-interrompue](captures-arabe/28-pose-interrompue.jpg)) | |
| Fin de la pose prévue mercredi 30 décembre. | <span dir="rtl">نهاية التركيب مقررة يوم الأربعاء 30 دجنبر.</span> | pose commencée, l'équipe revient ([28-pose-interrompue](captures-arabe/28-pose-interrompue.jpg)) | |
| La pose a commencé. | <span dir="rtl">بدأ التركيب.</span> | mise en service à venir ([29-mise-en-service-prevue](captures-arabe/29-mise-en-service-prevue.jpg)) | |
| Votre installation : Mise en service | <span dir="rtl">تركيبكم: التشغيل</span> | mise en service à venir ([29-mise-en-service-prevue](captures-arabe/29-mise-en-service-prevue.jpg)) | |
| Mise en service : lundi 28 décembre. | <span dir="rtl">التشغيل: الاثنين 28 دجنبر.</span> | mise en service à venir ([29-mise-en-service-prevue](captures-arabe/29-mise-en-service-prevue.jpg)) | |
| Étape suivante : Réception avec vous. | <span dir="rtl">المرحلة التالية: التسليم بحضوركم.</span> | mise en service à venir ([29-mise-en-service-prevue](captures-arabe/29-mise-en-service-prevue.jpg)) | |
| Raccordement : arrivée prévue lundi 28 décembre, entre 9 h et 10 h. | <span dir="rtl">الربط بالشبكة: الوصول مقرر يوم الاثنين 28 دجنبر بين 9:00 و10:00.</span> | le matin du raccordement ([30-raccordement-ce-matin](captures-arabe/30-raccordement-ce-matin.jpg)) | |
| Dépannage | <span dir="rtl">إصلاح العطل</span> | mise en service, date passée ([31-mise-en-service-passee](captures-arabe/31-mise-en-service-passee.jpg)) | |
| Dépannage prévu mercredi 6 janvier. | <span dir="rtl">إصلاح العطل: مقرر الأربعاء 6 يناير.</span> | mise en service, date passée ([31-mise-en-service-passee](captures-arabe/31-mise-en-service-passee.jpg)) | |
| Contrôle | <span dir="rtl">المراقبة</span> | réception à venir, contrôle prévu ([32-reception](captures-arabe/32-reception.jpg)) | |
| Votre installation est mise en service. | <span dir="rtl">تم تشغيل تركيبكم.</span> | réception à venir, contrôle prévu ([32-reception](captures-arabe/32-reception.jpg)) | |
| Votre installation : Réception avec vous | <span dir="rtl">تركيبكم: التسليم بحضوركم</span> | réception à venir, contrôle prévu ([32-reception](captures-arabe/32-reception.jpg)) | |
| Étape suivante : Dossier complet et garanties. | <span dir="rtl">المرحلة التالية: اكتمال الملف والضمانات.</span> | réception à venir, contrôle prévu ([32-reception](captures-arabe/32-reception.jpg)) | |
| Contrôle : arrivée prévue mercredi 6 janvier, entre 14 h et 15 h. | <span dir="rtl">المراقبة: الوصول مقرر يوم الأربعاء 6 يناير بين 14:00 و15:00.</span> | réception à venir, contrôle prévu ([32-reception](captures-arabe/32-reception.jpg)) | |
| déposé le mardi 1er décembre. Un complément est demandé (ONEE). | <span dir="rtl">تم إيداعه يوم الثلاثاء 1 دجنبر. طُلبت وثائق إضافية (⁨ONEE⁩).</span> | réception à venir, contrôle prévu ([32-reception](captures-arabe/32-reception.jpg)) | |
| Toutes les étapes sont faites. | <span dir="rtl">تمت جميع المراحل.</span> | toutes les étapes faites ([33-dossier-complet](captures-arabe/33-dossier-complet.jpg)) | |
| Passage | <span dir="rtl">الزيارة</span> | toutes les étapes faites ([33-dossier-complet](captures-arabe/33-dossier-complet.jpg)) | |
| La réception est faite avec vous. | <span dir="rtl">تم التسليم بحضوركم.</span> | toutes les étapes faites ([33-dossier-complet](captures-arabe/33-dossier-complet.jpg)) | |
| Votre dossier est complet. | <span dir="rtl">اكتمل ملفكم.</span> | toutes les étapes faites ([33-dossier-complet](captures-arabe/33-dossier-complet.jpg)) | |
| La visite technique est faite. | <span dir="rtl">تمت الزيارة التقنية.</span> | toutes les étapes faites ([33-dossier-complet](captures-arabe/33-dossier-complet.jpg)) | |
| Votre installation : Dossier complet et garanties | <span dir="rtl">تركيبكم: اكتمال الملف والضمانات</span> | toutes les étapes faites ([33-dossier-complet](captures-arabe/33-dossier-complet.jpg)) | |
| Passage prévu mardi 12 janvier. | <span dir="rtl">الزيارة: مقرر الثلاثاء 12 يناير.</span> | toutes les étapes faites ([33-dossier-complet](captures-arabe/33-dossier-complet.jpg)) | |
| accepté le lundi 4 janvier (ONEE), déposé le mardi 1er décembre. | <span dir="rtl">تم قبوله يوم الاثنين 4 يناير (⁨ONEE⁩)، بعد إيداعه يوم الثلاثاء 1 دجنبر.</span> | toutes les étapes faites ([33-dossier-complet](captures-arabe/33-dossier-complet.jpg)) | |
| Garantie de pose : 18 mois · Garantie d'étanchéité : 10 ans | <span dir="rtl">ضمان التركيب: 18 شهرًا · ضمان العزل ضد تسرب الماء: 10 سنوات</span> | toutes les étapes faites ([33-dossier-complet](captures-arabe/33-dossier-complet.jpg)) | |
| Fermer | <span dir="rtl">إغلاق</span> | une photo du chantier ouverte en grand ([34-photo-en-grand](captures-arabe/34-photo-en-grand.jpg)) | |
| Fermer la photo | <span dir="rtl">إغلاق الصورة</span> | une photo du chantier ouverte en grand, lu par le lecteur d’écran seulement ([34-photo-en-grand](captures-arabe/34-photo-en-grand.jpg)) | |
| Photo de votre chantier, samedi 5 décembre | <span dir="rtl">صورة من ورشتكم، السبت 5 دجنبر</span> | une photo du chantier ouverte en grand ([34-photo-en-grand](captures-arabe/34-photo-en-grand.jpg)) | |
| Matériel reçu | <span dir="rtl">وصول المعدات</span> | plusieurs photos du même jour, contact sans titre ([94-plusieurs-photos](captures-arabe/94-plusieurs-photos.jpg)) | |
| Photos de votre chantier | <span dir="rtl">صور من ورشتكم</span> | plusieurs photos du même jour, contact sans titre ([94-plusieurs-photos](captures-arabe/94-plusieurs-photos.jpg)) | |
| votre contact | <span dir="rtl">المكلف بملفكم</span> | plusieurs photos du même jour, contact sans titre ([94-plusieurs-photos](captures-arabe/94-plusieurs-photos.jpg)) | |
| Voir la photo 1 du samedi 5 décembre | <span dir="rtl">عرض الصورة 1 ليوم السبت 5 دجنبر</span> | plusieurs photos du même jour, contact sans titre, lu par le lecteur d’écran seulement ([94-plusieurs-photos](captures-arabe/94-plusieurs-photos.jpg)) | |
| cet après-midi | <span dir="rtl">بعد ظهر اليوم</span> | l'après-midi de la pose, sans prénom de chef ([95-pose-apres-midi](captures-arabe/95-pose-apres-midi.jpg)) | |
| Notre équipe est attendue cet après-midi. | <span dir="rtl">فريقنا منتظر بعد ظهر اليوم.</span> | l'après-midi de la pose, sans prénom de chef ([95-pose-apres-midi](captures-arabe/95-pose-apres-midi.jpg)) | |
| Re-vérification IEC 62446-2 | <span dir="rtl">إعادة الفحص</span> | nouvelle vérification prévue, avec une heure ([96-verification-prevue](captures-arabe/96-verification-prevue.jpg)) | |
| Re-vérification IEC 62446-2 : arrivée prévue mardi 12 janvier, à partir de 14 h. | <span dir="rtl">إعادة الفحص: الوصول مقرر يوم الثلاثاء 12 يناير ابتداءً من 14:00.</span> | nouvelle vérification prévue, avec une heure ([96-verification-prevue](captures-arabe/96-verification-prevue.jpg)) | |
| Raccordement : l'équipe est attendue ce matin. | <span dir="rtl">الربط بالشبكة: الفريق منتظر هذا الصباح.</span> | le matin du raccordement, l'heure prévue est passée ([99-raccordement-attendu](captures-arabe/99-raccordement-attendu.jpg)) | |
| La date de votre pose : confirmée avec vous par téléphone. | <span dir="rtl">تاريخ التركيب: تم تأكيده معكم هاتفيًا.</span> | cas rare, sans capture | |
| Vous avez confirmé la date de votre pose. Merci. | <span dir="rtl">لقد أكدتم تاريخ التركيب. شكرًا.</span> | cas rare, sans capture | |

## Panne signalée et suivi de la demande (39)

| Français | Arabe | Où | Correction |
|---|---|---|---|
| Un problème avec votre installation | <span dir="rtl">مشكلة في تركيبكم</span> | page de suivi, « Signaler un problème », lu par le lecteur d’écran seulement ([35-panne-bouton](captures-arabe/35-panne-bouton.jpg)) | |
| Un problème avec votre installation ? | <span dir="rtl">هل لديكم مشكلة في التركيب؟</span> | page de suivi, « Signaler un problème » ([35-panne-bouton](captures-arabe/35-panne-bouton.jpg)) | |
| Signaler un problème | <span dir="rtl">الإبلاغ عن مشكلة</span> | page de suivi, « Signaler un problème » ([35-panne-bouton](captures-arabe/35-panne-bouton.jpg)) | |
| Envoyer | <span dir="rtl">إرسال</span> | formulaire de panne, rien écrit ([36-panne-formulaire](captures-arabe/36-panne-formulaire.jpg)) | |
| Que se passe-t-il ? | <span dir="rtl">ماذا يحدث؟</span> | formulaire de panne, rien écrit ([36-panne-formulaire](captures-arabe/36-panne-formulaire.jpg)) | |
| Une photo (facultatif) | <span dir="rtl">صورة (اختياري)</span> | formulaire de panne, rien écrit ([36-panne-formulaire](captures-arabe/36-panne-formulaire.jpg)) | |
| Écrivez quelques mots. | <span dir="rtl">اكتبوا بضع كلمات.</span> | formulaire de panne, rien écrit ([36-panne-formulaire](captures-arabe/36-panne-formulaire.jpg)) | |
| Réessayer | <span dir="rtl">إعادة المحاولة</span> | formulaire de panne, sans connexion ([37-panne-sans-reponse](captures-arabe/37-panne-sans-reponse.jpg)) | |
| Aucune réponse : nous ne savons pas si votre envoi est arrivé. Réessayez, il ne comptera qu'une fois. | <span dir="rtl">لم نتلق أي رد: لا نعرف هل وصل إرسالكم. أعيدوا المحاولة، ولن يُحتسب إلا مرة واحدة.</span> | formulaire de panne, sans connexion ([37-panne-sans-reponse](captures-arabe/37-panne-sans-reponse.jpg)) | |
| Votre demande est enregistrée. Suivez-la et répondez-nous ici : | <span dir="rtl">تم تسجيل طلبكم. تابعوه وأجيبونا هنا:</span> | panne enregistrée ([38-panne-envoyee](captures-arabe/38-panne-envoyee.jpg)) | |
| Nouveau | <span dir="rtl">جديد</span> | panne enregistrée ([38-panne-envoyee](captures-arabe/38-panne-envoyee.jpg)) | |
| Envoi… | <span dir="rtl">جارٍ الإرسال…</span> | formulaire de panne, envoi en cours ([39-panne-envoi-en-cours](captures-arabe/39-panne-envoi-en-cours.jpg)) | |
| (Photo jointe) | <span dir="rtl">(مرفقة بصورة)</span> | page de la demande, en cours ([40-demande-en-cours](captures-arabe/40-demande-en-cours.jpg)) | |
| Suivi de votre ticket | <span dir="rtl">متابعة طلبكم</span> | page de la demande, en cours ([40-demande-en-cours](captures-arabe/40-demande-en-cours.jpg)) | |
| Référence | <span dir="rtl">المرجع</span> | page de la demande, en cours ([40-demande-en-cours](captures-arabe/40-demande-en-cours.jpg)) | |
| Statut | <span dir="rtl">الحالة</span> | page de la demande, en cours ([40-demande-en-cours](captures-arabe/40-demande-en-cours.jpg)) | |
| En cours | <span dir="rtl">قيد المعالجة</span> | page de la demande, en cours ([40-demande-en-cours](captures-arabe/40-demande-en-cours.jpg)) | |
| Dernière mise à jour | <span dir="rtl">آخر تحديث</span> | page de la demande, en cours ([40-demande-en-cours](captures-arabe/40-demande-en-cours.jpg)) | |
| Messages | <span dir="rtl">الرسائل</span> | page de la demande, en cours, lu par le lecteur d’écran seulement ([40-demande-en-cours](captures-arabe/40-demande-en-cours.jpg)) | |
| Vous | <span dir="rtl">أنتم</span> | page de la demande, en cours ([40-demande-en-cours](captures-arabe/40-demande-en-cours.jpg)) | |
| Notre équipe | <span dir="rtl">فريقنا</span> | page de la demande, en cours ([40-demande-en-cours](captures-arabe/40-demande-en-cours.jpg)) | |
| Votre message | <span dir="rtl">رسالتكم</span> | page de la demande, en cours ([40-demande-en-cours](captures-arabe/40-demande-en-cours.jpg)) | |
| Planifié | <span dir="rtl">مبرمج</span> | page de la demande, planifiée ([41-demande-planifiee](captures-arabe/41-demande-planifiee.jpg)) | |
| Résolu | <span dir="rtl">تم الحل</span> | page de la demande, résolue, avis demandé ([42-demande-resolue](captures-arabe/42-demande-resolue.jpg)) | |
| Votre ticket est résolu. Êtes-vous satisfait(e) ? | <span dir="rtl">تم حل طلبكم. هل أنتم راضون؟</span> | page de la demande, résolue, avis demandé ([42-demande-resolue](captures-arabe/42-demande-resolue.jpg)) | |
| Note de satisfaction | <span dir="rtl">درجة الرضا</span> | page de la demande, résolue, avis demandé, lu par le lecteur d’écran seulement ([42-demande-resolue](captures-arabe/42-demande-resolue.jpg)) | |
| Rapidité | <span dir="rtl">السرعة</span> | page de la demande, résolue, avis demandé ([42-demande-resolue](captures-arabe/42-demande-resolue.jpg)) | |
| Courtoisie | <span dir="rtl">حسن التعامل</span> | page de la demande, résolue, avis demandé ([42-demande-resolue](captures-arabe/42-demande-resolue.jpg)) | |
| Résolution | <span dir="rtl">حل المشكلة</span> | page de la demande, résolue, avis demandé ([42-demande-resolue](captures-arabe/42-demande-resolue.jpg)) | |
| optionnel | <span dir="rtl">اختياري</span> | page de la demande, résolue, avis demandé ([42-demande-resolue](captures-arabe/42-demande-resolue.jpg)) | |
| Commentaire (optionnel) | <span dir="rtl">تعليق (اختياري)</span> | page de la demande, résolue, avis demandé ([42-demande-resolue](captures-arabe/42-demande-resolue.jpg)) | |
| Envoyer ma réponse | <span dir="rtl">إرسال جوابي</span> | page de la demande, résolue, avis demandé ([42-demande-resolue](captures-arabe/42-demande-resolue.jpg)) | |
| 1 étoile | <span dir="rtl">1 من 5</span> | page de la demande, résolue, avis demandé, lu par le lecteur d’écran seulement ([42-demande-resolue](captures-arabe/42-demande-resolue.jpg)) | |
| Clôturé | <span dir="rtl">مغلق</span> | avis non enregistré ([43-demande-avis-refuse](captures-arabe/43-demande-avis-refuse.jpg)) | |
| Impossible d'enregistrer votre réponse. | <span dir="rtl">تعذر تسجيل جوابكم.</span> | avis non enregistré ([43-demande-avis-refuse](captures-arabe/43-demande-avis-refuse.jpg)) | |
| Merci pour votre retour ! | <span dir="rtl">شكرًا على رأيكم!</span> | avis enregistré ([44-demande-merci](captures-arabe/44-demande-merci.jpg)) | |
| Annulé | <span dir="rtl">ملغى</span> | page de la demande, annulée ([45-demande-annulee](captures-arabe/45-demande-annulee.jpg)) | |
| Fusionné dans SAV-2026-10-0042 | <span dir="rtl">تم دمجه في ⁨SAV-2026-10-0042⁩</span> | page de la demande, réunie avec une autre ([46-demande-fusionnee](captures-arabe/46-demande-fusionnee.jpg)) | |
| Votre lien de suivi reste valable. | <span dir="rtl">رابط المتابعة ما زال صالحًا.</span> | page de la demande, panne chez nous ([48-demande-panne](captures-arabe/48-demande-panne.jpg)) | |

## Votre dossier (103)

| Français | Arabe | Où | Correction |
|---|---|---|---|
| Votre dossier | <span dir="rtl">ملفكم</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Ce lien vous est réservé : ne le transmettez pas. | <span dir="rtl">هذا الرابط خاص بكم: لا تشاركوه مع أحد.</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| À faire de votre côté | <span dir="rtl">المطلوب منكم</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Suivre ou signaler une panne | <span dir="rtl">تتبع التركيب أو الإبلاغ عن عطل</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Votre installation | <span dir="rtl">تركيبكم</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Votre devis | <span dir="rtl">عرض السعر</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| À régler | <span dir="rtl">للأداء</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Lire et signer | <span dir="rtl">قراءة وتوقيع</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Demander une modification | <span dir="rtl">طلب تعديل</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Refuser | <span dir="rtl">رفض</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Vos factures | <span dir="rtl">فواتيركم</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Payée | <span dir="rtl">مؤداة</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Total | <span dir="rtl">المجموع</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Reste à payer | <span dir="rtl">الباقي للأداء</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Payer par virement | <span dir="rtl">الأداء بتحويل بنكي</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Ouvrir le PDF | <span dir="rtl">فتح ملف PDF</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| virement | <span dir="rtl">تحويل بنكي</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| chèque | <span dir="rtl">شيك</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| J'ai effectué le virement | <span dir="rtl">لقد أجريت التحويل</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Vos garanties | <span dir="rtl">ضماناتكم</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Lire et signer le devis DEV-2026-12-0012 | <span dir="rtl">قراءة وتوقيع عرض السعر ⁨DEV-2026-12-0012⁩</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Régler la facture FAC-2026-12-0041 | <span dir="rtl">أداء الفاتورة ⁨FAC-2026-12-0041⁩</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| 34 000,00 MAD, avant le 10/01/2027 | <span dir="rtl">⁨34 000,00 MAD⁩، قبل ⁨10/01/2027⁩</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Du 10/12/2026, à régler avant le 10/01/2027 | <span dir="rtl">بتاريخ ⁨10/12/2026⁩، للأداء قبل ⁨10/01/2027⁩</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Reçu le 12/12/2026 (virement) | <span dir="rtl">تم التوصل به يوم ⁨12/12/2026⁩ (تحويل بنكي)</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| de la facture FAC-2026-12-0041 | <span dir="rtl">للفاتورة ⁨FAC-2026-12-0041⁩</span> | la page entière, lu par le lecteur d’écran seulement ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Du 02/11/2026 | <span dir="rtl">بتاريخ ⁨02/11/2026⁩</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Reçu le 05/11/2026 (chèque) | <span dir="rtl">تم التوصل به يوم ⁨05/11/2026⁩ (شيك)</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Devis signé DEV-2026-10-000920/10/2026 | <span dir="rtl">عرض السعر الموقع ⁨DEV-2026-10-000920/10/2026⁩</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Devis signé DEV-2026-10-0009 | <span dir="rtl">عرض السعر الموقع ⁨DEV-2026-10-0009⁩</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Reçu de paiement, facture FAC-2026-12-004112/12/2026 | <span dir="rtl">وصل أداء، الفاتورة ⁨FAC-2026-12-004112/12/2026⁩</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Reçu de paiement, facture FAC-2026-12-0041 | <span dir="rtl">وصل أداء، الفاتورة ⁨FAC-2026-12-0041⁩</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Garantie de pose : 2 ans | <span dir="rtl">ضمان التركيب: سنتان</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Il reste ouvert jusqu'au 01/02/2027. | <span dir="rtl">يبقى مفتوحًا إلى غاية ⁨01/02/2027⁩.</span> | la page entière ([49-dossier](captures-arabe/49-dossier.jpg)) | |
| Rien pour le moment. Vous n'avez aucune action à faire. | <span dir="rtl">لا شيء حاليًا. ليس مطلوبًا منكم أي إجراء.</span> | rien à faire, rien à lire ([50-dossier-sans-action](captures-arabe/50-dossier-sans-action.jpg)) | |
| Suivre votre chantier | <span dir="rtl">تتبع ورشتكم</span> | rien à faire, rien à lire ([50-dossier-sans-action](captures-arabe/50-dossier-sans-action.jpg)) | |
| Aucune facture pour le moment. | <span dir="rtl">لا توجد فواتير حاليًا.</span> | rien à faire, rien à lire ([50-dossier-sans-action](captures-arabe/50-dossier-sans-action.jpg)) | |
| Aucun document pour le moment. | <span dir="rtl">لا توجد وثائق حاليًا.</span> | rien à faire, rien à lire ([50-dossier-sans-action](captures-arabe/50-dossier-sans-action.jpg)) | |
| Vos devis | <span dir="rtl">عروض الأسعار</span> | plusieurs chantiers et devis ([51-dossier-plusieurs-chantiers](captures-arabe/51-dossier-plusieurs-chantiers.jpg)) | |
| Lire le devis | <span dir="rtl">قراءة العرض</span> | plusieurs chantiers et devis ([51-dossier-plusieurs-chantiers](captures-arabe/51-dossier-plusieurs-chantiers.jpg)) | |
| Reçu de paiement, avance | <span dir="rtl">وصل أداء، تسبيق</span> | plusieurs chantiers et devis ([51-dossier-plusieurs-chantiers](captures-arabe/51-dossier-plusieurs-chantiers.jpg)) | |
| Chantier Casablanca | <span dir="rtl">الورشة ⁨Casablanca⁩</span> | plusieurs chantiers et devis ([51-dossier-plusieurs-chantiers](captures-arabe/51-dossier-plusieurs-chantiers.jpg)) | |
| Chantier Rabat | <span dir="rtl">الورشة ⁨Rabat⁩</span> | plusieurs chantiers et devis ([51-dossier-plusieurs-chantiers](captures-arabe/51-dossier-plusieurs-chantiers.jpg)) | |
| Garantie d'étanchéité : 10 ans | <span dir="rtl">ضمان العزل ضد تسرب الماء: 10 سنوات</span> | plusieurs chantiers et devis ([51-dossier-plusieurs-chantiers](captures-arabe/51-dossier-plusieurs-chantiers.jpg)) | |
| Pour le lire, demandez-nous son lien. | <span dir="rtl">لقراءته، اطلبوا منا رابطه.</span> | devis dont le lien est à demander ([52-devis-sans-lien](captures-arabe/52-devis-sans-lien.jpg)) | |
| Le devis DEV-2026-12-0012 est prêt à signer : demandez-nous son lien. | <span dir="rtl">عرض السعر ⁨DEV-2026-12-0012⁩ جاهز للتوقيع: اطلبوا منا رابطه.</span> | devis dont le lien est à demander ([52-devis-sans-lien](captures-arabe/52-devis-sans-lien.jpg)) | |
| Demander votre visite gratuite | <span dir="rtl">طلب زيارتكم المجانية</span> | devis, visite technique à demander ([53-visite-a-demander](captures-arabe/53-visite-a-demander.jpg)) | |
| La signature se fait sur le devis final, après une visite technique gratuite. | <span dir="rtl">يتم التوقيع على عرض السعر النهائي، بعد زيارة تقنية مجانية.</span> | devis, visite technique à demander ([53-visite-a-demander](captures-arabe/53-visite-a-demander.jpg)) | |
| Avant la signature de votre devis DEV-2026-12-0012. | <span dir="rtl">قبل توقيع عرض السعر ⁨DEV-2026-12-0012⁩.</span> | devis, visite technique à demander ([53-visite-a-demander](captures-arabe/53-visite-a-demander.jpg)) | |
| Visite technique demandée : nous vous contactons pour fixer le jour. | <span dir="rtl">تم طلب الزيارة التقنية: سنتصل بكم لتحديد اليوم.</span> | devis, visite technique demandée ([54-visite-demandee](captures-arabe/54-visite-demandee.jpg)) | |
| Visite technique prévue le 12/01/2027 à 09:30. | <span dir="rtl">الزيارة التقنية مقررة يوم ⁨12/01/2027⁩ على الساعة ⁨09:30⁩.</span> | devis, visite technique planifiée ([55-visite-planifiee](captures-arabe/55-visite-planifiee.jpg)) | |
| Visite technique faite : votre devis final est en préparation. | <span dir="rtl">تمت الزيارة التقنية: عرض السعر النهائي قيد الإعداد.</span> | devis, visite technique faite ([56-visite-faite](captures-arabe/56-visite-faite.jpg)) | |
| Ce devis a expiré. Demandez une modification pour en recevoir un à jour. | <span dir="rtl">انتهت صلاحية هذا العرض. اطلبوا تعديلًا لتتوصلوا بعرض محدّث.</span> | devis expiré ([57-devis-expire](captures-arabe/57-devis-expire.jpg)) | |
| Que voulez-vous changer ? | <span dir="rtl">ماذا تريدون أن تغيروا؟</span> | « Demander une modification », rien écrit ([58-devis-modifier](captures-arabe/58-devis-modifier.jpg)) | |
| Envoyer ma demande | <span dir="rtl">إرسال طلبي</span> | « Demander une modification », rien écrit ([58-devis-modifier](captures-arabe/58-devis-modifier.jpg)) | |
| Dites-nous ce que vous voulez changer. | <span dir="rtl">أخبرونا بما تريدون تغييره.</span> | « Demander une modification », rien écrit ([58-devis-modifier](captures-arabe/58-devis-modifier.jpg)) | |
| Pourquoi refusez-vous ce devis ? | <span dir="rtl">لماذا ترفضون هذا العرض؟</span> | « Refuser », aucune raison choisie ([59-devis-refuser](captures-arabe/59-devis-refuser.jpg)) | |
| Le prix | <span dir="rtl">الثمن</span> | « Refuser », aucune raison choisie ([59-devis-refuser](captures-arabe/59-devis-refuser.jpg)) | |
| J'ai besoin de plus de temps | <span dir="rtl">أحتاج إلى مزيد من الوقت</span> | « Refuser », aucune raison choisie ([59-devis-refuser](captures-arabe/59-devis-refuser.jpg)) | |
| J'ai choisi une autre offre | <span dir="rtl">اخترت عرضًا آخر</span> | « Refuser », aucune raison choisie ([59-devis-refuser](captures-arabe/59-devis-refuser.jpg)) | |
| Mon projet est reporté | <span dir="rtl">تم تأجيل مشروعي</span> | « Refuser », aucune raison choisie ([59-devis-refuser](captures-arabe/59-devis-refuser.jpg)) | |
| Une autre raison | <span dir="rtl">سبب آخر</span> | « Refuser », aucune raison choisie ([59-devis-refuser](captures-arabe/59-devis-refuser.jpg)) | |
| Un mot de plus (facultatif) | <span dir="rtl">إضافة (اختياري)</span> | « Refuser », aucune raison choisie ([59-devis-refuser](captures-arabe/59-devis-refuser.jpg)) | |
| Refuser ce devis | <span dir="rtl">رفض هذا العرض</span> | « Refuser », aucune raison choisie ([59-devis-refuser](captures-arabe/59-devis-refuser.jpg)) | |
| Choisissez une raison. | <span dir="rtl">اختاروا سببًا.</span> | « Refuser », aucune raison choisie ([59-devis-refuser](captures-arabe/59-devis-refuser.jpg)) | |
| Dites-nous pourquoi | <span dir="rtl">أخبرونا عن السبب</span> | « Refuser », autre raison sans texte ([60-devis-refuser-autre](captures-arabe/60-devis-refuser-autre.jpg)) | |
| Dites-nous pourquoi en quelques mots. | <span dir="rtl">أخبرونا عن السبب في بضع كلمات.</span> | « Refuser », autre raison sans texte ([60-devis-refuser-autre](captures-arabe/60-devis-refuser-autre.jpg)) | |
| Votre réponse nous est déjà parvenue. | <span dir="rtl">سبق أن توصلنا بجوابكم.</span> | réponse à un devis déjà donnée ([61-devis-deja-repondu](captures-arabe/61-devis-deja-repondu.jpg)) | |
| Ce devis n'attend plus de réponse. | <span dir="rtl">لم يعد هذا العرض ينتظر جوابًا.</span> | le devis n'attend plus de réponse ([62-devis-plus-de-reponse](captures-arabe/62-devis-plus-de-reponse.jpg)) | |
| Votre réponse n'est pas partie. Réessayez, ou contactez-nous. | <span dir="rtl">لم يُرسل جوابكم. أعيدوا المحاولة أو اتصلوا بنا.</span> | réponse à un devis non partie ([63-devis-reponse-echec](captures-arabe/63-devis-reponse-echec.jpg)) | |
| Vous avez demandé une modification le 15/12/2026. Notre équipe l'a reçu. | <span dir="rtl">طلبتم تعديلًا يوم ⁨15/12/2026⁩. توصل به فريقنا.</span> | modification demandée ([64-devis-modification-demandee](captures-arabe/64-devis-modification-demandee.jpg)) | |
| Vous avez refusé ce devis le 15/12/2026. Notre équipe l'a reçu. | <span dir="rtl">رفضتم هذا العرض يوم ⁨15/12/2026⁩. توصل فريقنا بجوابكم.</span> | devis refusé par le client ([65-devis-refuse](captures-arabe/65-devis-refuse.jpg)) | |
| Montant à virer : | <span dir="rtl">المبلغ المطلوب تحويله:</span> | « Payer par virement », montant copié ([66-payer](captures-arabe/66-payer.jpg)) | |
| À l'ordre de | <span dir="rtl">لفائدة</span> | « Payer par virement », montant copié ([66-payer](captures-arabe/66-payer.jpg)) | |
| Copier | <span dir="rtl">نسخ</span> | « Payer par virement », montant copié ([66-payer](captures-arabe/66-payer.jpg)) | |
| Copié | <span dir="rtl">تم النسخ</span> | « Payer par virement », montant copié ([66-payer](captures-arabe/66-payer.jpg)) | |
| RIB : | <span dir="rtl">رقم الحساب البنكي (RIB):</span> | « Payer par virement », montant copié ([66-payer](captures-arabe/66-payer.jpg)) | |
| Référence à écrire sur le virement : | <span dir="rtl">المرجع الواجب كتابته على التحويل:</span> | « Payer par virement », montant copié ([66-payer](captures-arabe/66-payer.jpg)) | |
| Copie impossible | <span dir="rtl">تعذر النسخ</span> | « Payer par virement », copie impossible ([67-payer-copie-impossible](captures-arabe/67-payer-copie-impossible.jpg)) | |
| Contactez-nous pour recevoir les coordonnées bancaires. | <span dir="rtl">اتصلوا بنا للحصول على المعلومات البنكية.</span> | « Payer par virement », coordonnées bancaires absentes ([68-payer-sans-rib](captures-arabe/68-payer-sans-rib.jpg)) | |
| Date du virement | <span dir="rtl">تاريخ التحويل</span> | « J’ai effectué le virement » ([69-virement-formulaire](captures-arabe/69-virement-formulaire.jpg)) | |
| Montant viré (MAD) | <span dir="rtl">المبلغ المحوَّل (بالدرهم)</span> | « J’ai effectué le virement » ([69-virement-formulaire](captures-arabe/69-virement-formulaire.jpg)) | |
| Photo ou PDF du reçu (facultatif) | <span dir="rtl">صورة أو ملف PDF للوصل (اختياري)</span> | « J’ai effectué le virement » ([69-virement-formulaire](captures-arabe/69-virement-formulaire.jpg)) | |
| Prévenir le bureau | <span dir="rtl">إخبار المكتب</span> | « J’ai effectué le virement » ([69-virement-formulaire](captures-arabe/69-virement-formulaire.jpg)) | |
| Vérifiez la date du virement. | <span dir="rtl">تحققوا من تاريخ التحويل.</span> | « J’ai effectué le virement », date non lisible ([70-virement-refus-date](captures-arabe/70-virement-refus-date.jpg)) | |
| Ce jour n'est pas encore passé : indiquez la date du virement. | <span dir="rtl">لم يحن هذا اليوم بعد: أدخلوا تاريخ التحويل.</span> | « J’ai effectué le virement », date pas encore passée ([71-virement-refus-futur](captures-arabe/71-virement-refus-futur.jpg)) | |
| Votre annonce n'est pas partie. Réessayez, ou contactez-nous. | <span dir="rtl">لم يُرسل إشعاركم. أعيدوا المحاولة أو اتصلوا بنا.</span> | « J’ai effectué le virement », annonce non partie ([72-virement-refus-echec](captures-arabe/72-virement-refus-echec.jpg)) | |
| Vous avez déjà annoncé un virement pour cette facture : nous le vérifions. Pour le corriger, rechargez la page. | <span dir="rtl">سبق أن أخبرتمونا بتحويل لهذه الفاتورة: نحن نتحقق منه. لتصحيحه أعيدوا تحميل الصفحة.</span> | « J’ai effectué le virement », virement déjà annoncé ([73-virement-refus-double](captures-arabe/73-virement-refus-double.jpg)) | |
| Virement | <span dir="rtl">تحويل بنكي</span> | virement annoncé, en vérification ([74-virement-annonce](captures-arabe/74-virement-annonce.jpg)) | |
| Virement en vérification | <span dir="rtl">التحويل قيد التحقق</span> | virement annoncé, en vérification ([74-virement-annonce](captures-arabe/74-virement-annonce.jpg)) | |
| Corriger mon annonce | <span dir="rtl">تصحيح إشعاري</span> | virement annoncé, en vérification ([74-virement-annonce](captures-arabe/74-virement-annonce.jpg)) | |
| Vous avez annoncé 34 000,00 MAD virés le 15/12/2026, avec votre reçu. La facture reste due jusqu'à ce que nous ayons vu l'argent sur notre compte. | <span dir="rtl">أخبرتمونا بتحويل ⁨34 000,00 MAD⁩ يوم ⁨15/12/2026⁩، مع الوصل. تبقى الفاتورة مستحقة إلى أن نتحقق من وصول المبلغ إلى حسابنا.</span> | virement annoncé, en vérification ([74-virement-annonce](captures-arabe/74-virement-annonce.jpg)) | |
| Envoyer la correction | <span dir="rtl">إرسال التصحيح</span> | « Corriger mon annonce », annonce déjà vérifiée ([75-virement-corriger](captures-arabe/75-virement-corriger.jpg)) | |
| Autre photo ou PDF du reçu (facultatif : le premier est gardé) | <span dir="rtl">صورة أخرى أو ملف PDF للوصل (اختياري: نحتفظ بالأول)</span> | « Corriger mon annonce », annonce déjà vérifiée ([75-virement-corriger](captures-arabe/75-virement-corriger.jpg)) | |
| Nous avons déjà vérifié votre annonce : elle ne se corrige plus. Rechargez la page, ou contactez-nous. | <span dir="rtl">لقد تحققنا من إشعاركم: لم يعد تصحيحه ممكنًا. أعيدوا تحميل الصفحة أو اتصلوا بنا.</span> | « Corriger mon annonce », annonce déjà vérifiée ([75-virement-corriger](captures-arabe/75-virement-corriger.jpg)) | |
| Émise | <span dir="rtl">صادرة</span> | factures en retard, annulée, réglées ([76-facture-en-retard](captures-arabe/76-facture-en-retard.jpg)) | |
| En retard | <span dir="rtl">متأخرة</span> | factures en retard, annulée, réglées ([76-facture-en-retard](captures-arabe/76-facture-en-retard.jpg)) | |
| Annulée | <span dir="rtl">ملغاة</span> | factures en retard, annulée, réglées ([76-facture-en-retard](captures-arabe/76-facture-en-retard.jpg)) | |
| espèces | <span dir="rtl">نقدًا</span> | factures en retard, annulée, réglées ([76-facture-en-retard](captures-arabe/76-facture-en-retard.jpg)) | |
| carte | <span dir="rtl">بطاقة بنكية</span> | factures en retard, annulée, réglées ([76-facture-en-retard](captures-arabe/76-facture-en-retard.jpg)) | |
| Reçu le 05/11/2026 (espèces) | <span dir="rtl">تم التوصل به يوم ⁨05/11/2026⁩ (نقدًا)</span> | factures en retard, annulée, réglées ([76-facture-en-retard](captures-arabe/76-facture-en-retard.jpg)) | |
| Reçu le 06/11/2026 (carte) | <span dir="rtl">تم التوصل به يوم ⁨06/11/2026⁩ (بطاقة بنكية)</span> | factures en retard, annulée, réglées ([76-facture-en-retard](captures-arabe/76-facture-en-retard.jpg)) | |
| Lien invalide ou expiré. | <span dir="rtl">رابط غير صالح أو منتهي الصلاحية.</span> | réponse à un devis, lien fermé entre-temps ([97-dossier-lien-ferme](captures-arabe/97-dossier-lien-ferme.jpg)) | |

## Jours, mois et nombres (25)

| Français | Arabe | Où | Correction |
|---|---|---|---|
| dimanche | <span dir="rtl">الأحد</span> | dans toutes les dates | |
| lundi | <span dir="rtl">الاثنين</span> | dans toutes les dates | |
| mardi | <span dir="rtl">الثلاثاء</span> | dans toutes les dates | |
| mercredi | <span dir="rtl">الأربعاء</span> | dans toutes les dates | |
| jeudi | <span dir="rtl">الخميس</span> | dans toutes les dates | |
| vendredi | <span dir="rtl">الجمعة</span> | dans toutes les dates | |
| samedi | <span dir="rtl">السبت</span> | dans toutes les dates | |
| janvier | <span dir="rtl">يناير</span> | dans toutes les dates | |
| février | <span dir="rtl">فبراير</span> | dans toutes les dates | |
| mars | <span dir="rtl">مارس</span> | dans toutes les dates | |
| avril | <span dir="rtl">أبريل</span> | dans toutes les dates | |
| mai | <span dir="rtl">ماي</span> | dans toutes les dates | |
| juin | <span dir="rtl">يونيو</span> | dans toutes les dates | |
| juillet | <span dir="rtl">يوليوز</span> | dans toutes les dates | |
| août | <span dir="rtl">غشت</span> | dans toutes les dates | |
| septembre | <span dir="rtl">شتنبر</span> | dans toutes les dates | |
| octobre | <span dir="rtl">أكتوبر</span> | dans toutes les dates | |
| novembre | <span dir="rtl">نونبر</span> | dans toutes les dates | |
| décembre | <span dir="rtl">دجنبر</span> | dans toutes les dates | |
| 1 jour, 2 jours, 3 jours, 12 jours | <span dir="rtl">يوم واحد، يومين، 3 أيام، 12 يومًا</span> | durées, équipe et heures | |
| 1 mois, 2 mois, 3 mois, 18 mois | <span dir="rtl">شهر واحد، شهران، 3 أشهر، 18 شهرًا</span> | durées, équipe et heures | |
| 1 an, 2 ans, 10 ans, 15 ans | <span dir="rtl">سنة واحدة، سنتان، 10 سنوات، 15 سنة</span> | durées, équipe et heures | |
| 1 personne, 2 personnes, 3 personnes, 11 personnes | <span dir="rtl">شخص واحد، شخصان، 3 أشخاص، 11 شخصًا</span> | durées, équipe et heures | |
| entre 8 h et 9 h 30 | <span dir="rtl">بين 8:00 و9:30</span> | durées, équipe et heures | |
| à partir de 8 h | <span dir="rtl">ابتداءً من 8:00</span> | durées, équipe et heures | |

## Messages envoyés au client : e-mail et WhatsApp (13)

Éteints. Une fois allumés, ils partent en arabe aux seuls clients dont la fiche a été mise en arabe par une personne. Un client venu
d'un lead « Darija » reçoit le français, et a le bouton sur la page.

| Français | Arabe | Où | Correction |
|---|---|---|---|
| Bonjour Nadia Alaoui, voici votre dossier : vos devis, vos factures et vos documents. Il s'ouvre sans mot de passe : (adresse) | <span dir="rtl">مرحبًا ⁨Nadia Alaoui⁩، إليكم ملفكم: عروض الأسعار والفواتير والوثائق. يُفتح دون كلمة مرور: (adresse)</span> | WhatsApp, lien « Votre dossier » | |
| Bonjour Nadia Alaoui, voici votre page de suivi pour votre installation solaire : (adresse) | <span dir="rtl">مرحبًا ⁨Nadia Alaoui⁩، إليكم صفحة تتبع تركيب نظامكم الشمسي: (adresse)</span> | WhatsApp, lien de suivi du chantier | |
| Votre accès à l'espace client Soleil Atlas (objet) | <span dir="rtl">حسابكم في فضاء الزبون: ⁨Soleil Atlas⁩</span> | e-mail, identifiants du compte | |
| Votre accès à l'espace client de Soleil Atlas est ouvert. | <span dir="rtl">تم فتح حسابكم في فضاء الزبون لدى ⁨Soleil Atlas⁩.</span> | e-mail, identifiants du compte | |
| Connectez-vous ici : (adresse) | <span dir="rtl">سجلوا الدخول من هنا: (adresse)</span> | e-mail, identifiants du compte | |
| Identifiant : … | <span dir="rtl">اسم المستخدم: …</span> | e-mail, identifiants du compte | |
| Mot de passe temporaire : … | <span dir="rtl">كلمة المرور المؤقتة: …</span> | e-mail, identifiants du compte | |
| Il vous sera demandé de le changer à la première connexion. | <span dir="rtl">سيُطلب منكم تغييرها عند أول دخول.</span> | e-mail, identifiants du compte | |
| Invitation à l'espace client Soleil Atlas (objet) | <span dir="rtl">دعوة إلى فضاء الزبون: ⁨Soleil Atlas⁩</span> | e-mail, invitation d'un collègue | |
| Un accès à l'espace client de Nadia Alaoui chez Soleil Atlas vous est ouvert. | <span dir="rtl">تمت دعوتكم إلى فضاء الزبون الخاص بـ ⁨Nadia Alaoui⁩ لدى ⁨Soleil Atlas⁩.</span> | e-mail, invitation d'un collègue | |
| Ouvrez ce lien pour choisir votre mot de passe : | <span dir="rtl">افتحوا هذا الرابط لاختيار كلمة المرور:</span> | e-mail, invitation d'un collègue | |
| Ce lien expire le 09/01/2027 à 10:00. | <span dir="rtl">ينتهي هذا الرابط يوم ⁨09/01/2027⁩ على الساعة ⁨10:00⁩.</span> | e-mail, invitation d'un collègue | |
| Pour revenir plus tard, avec cette adresse e-mail : (adresse) | <span dir="rtl">للعودة لاحقًا، بعنوان البريد الإلكتروني هذا: (adresse)</span> | e-mail, invitation d'un collègue | |
