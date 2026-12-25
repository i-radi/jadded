# جَدِّد — قائمة فحص الطلوع للإنتاج (Production Go-Live Checklist)

- **التاريخ:** 25 ديسمبر 2026 — محدّثة بعد Sprint 9.
- **لمن:** `@i-radi` — تمشي عليها بند بند قبل ما تعلن عن التطبيق.
- **التفاصيل الكاملة لكل بند:** [التقرير الشامل للتكاملات](./integrations-master-report-ar.md) (رقم القسم مذكور جنب كل بند)، و[تكاملات Sprint 8](./sprint-8-integrations.md) و[تكاملات Sprint 9](./sprint-9-integrations.md).
- **نشر الموبايل على المتاجر:** [دليل النشر على Google Play و Apple](./store-publishing-guide-ar.md).
- **قاعدة:** ممنوع كتابة أي مفتاح أو كلمة سر حقيقية في هذا الملف أو في git.

**إزاي تستخدمها:** كل بند فيه «إيه المطلوب» و«إزاي أتأكد». ما تعلّمش ✅ إلا لما اختبار التأكد ينجح فعلاً على رابط الإنتاج — مش لما تضبط القيمة بس.

**نموذج الإطلاق المعتمد:** مجاني بالكامل بحدود، بدون باقات مدفوعة ولا دفع. لذلك بنود الدفع كلها في المرحلة (هـ) المؤجلة.

| الرمز | المعنى |
| :-: | :--- |
| 🔴 | مانع إطلاق — ما ينفعش تطلع من غيره |
| 🟠 | لازم قبل الإعلانات المدفوعة أو قبل المتاجر |
| 🟢 | مؤجل — بعد الإطلاق |
| 🛠️ | لسه محتاج كود |

---

## المرحلة (أ) — الحسابات اللي لازم تفتحها

| # | الحساب | الرابط | التكلفة | الأولوية | تم؟ |
| :-: | :--- | :--- | :--- | :-: | :-: |
| أ1 | Google Cloud (مشروع عليه فوترة) | <https://console.cloud.google.com> | مجاني ضمن الحدود | 🔴 | ☐ |
| أ2 | Neon (قاعدة البيانات) | <https://console.neon.tech> | مجاني | 🔴 | ☐ |
| أ3 | Cloudflare (تخزين R2 + DNS) | <https://dash.cloudflare.com> | مجاني | 🔴 | ☐ |
| أ4 | Resend (البريد) | <https://resend.com> | مجاني حتى 3,000 رسالة/شهر | 🔴 | ☐ |
| أ5 | دومين خاص (موصى به بقوة) | أي مسجّل دومينات | سنوي | 🟠 | ☐ |
| أ6 | Expo | <https://expo.dev> | مجاني | 🟠 | ☐ |
| أ7 | Google Play Console | <https://play.google.com/console> | 25$ مرة واحدة | 🟠 | ☐ |
| أ8 | Apple Developer Program | <https://developer.apple.com/programs/> | 99$ سنوياً | 🟠 | ☐ |
| أ9 | Firebase (إشعارات أندرويد) | <https://console.firebase.google.com> | مجاني | 🟠 | ☐ |
| أ10 | Meta Business (Pixel + صفحة + إعلانات) | <https://business.facebook.com> | مجاني | 🟠 | ☐ |
| أ11 | Google Analytics 4 | <https://analytics.google.com> | مجاني | 🟠 | ☐ |
| أ12 | Microsoft Clarity | <https://clarity.microsoft.com> | مجاني | 🟠 | ☐ |
| أ13 | Sentry (تتبع الأخطاء) | <https://sentry.io> | مجاني | 🟠 | ☐ |
| أ14 | Paymob (أو Kashier لو ما نفعش) | <https://accept.paymob.com> | عمولة على العمليات | 🟢 | ☐ |
| أ15 | Meta WhatsApp Business (OTP) | <https://developers.facebook.com/apps> | بالرسالة | 🟢 | ☐ |

---

## المرحلة (ب) — الأساس: السيرفر وقاعدة البيانات 🔴

> ⚠️ **قبل ما تعمل Merge لـ Sprint 8 على `Production`:** خلّص البندين **1-ب** و**3-ب**. من غيرهم النشر هيفشل أو الـ API الجديد مش هيقوم.

### 1. قاعدة البيانات Neon *(التقرير: 4.1)*
- ☐ أنشأت المشروع وقاعدة البيانات `jadded`.
- ☐ نسخت رابط **Pooled** ورابط **Direct**.
- ☐ أنشأت السرّين `DATABASE_URL` و`DIRECT_DATABASE_URL` في Secret Manager.
- ☐ فعّلت النسخ الاحتياطي / الاستعادة لنقطة زمنية ودوّنت مدة الاحتفاظ.
- **التأكد:** `https://<api-host>/health/ready` يرجع سليم، و`select count(*) from schema_migrations;` يعرض كل الترحيلات.

### 1-ب. تجربة الترحيلات `0011`–`0020` على فرع Neon *(Sprint 8 — القسم 2)*
> الترحيلات دي **ما اتطبقتش أبداً** على PostgreSQL حقيقي. و`0013` بيمسح جدولين تجريبيين (`products` و`items`).
- ☐ أنشأت Branch في Neon من قاعدة الإنتاج (أو فاضي لو الإنتاج لسه ما اتعملش).
- ☐ شغّلت الـ API محلياً على الفرع بعد ضبط `ConnectionStrings__Database` و`ConnectionStrings__DirectDatabase` على روابط الفرع (الاتنين، وإلا هيستخدم القاعدة المحلية).
- ☐ اللوج عرض `Applied SQL migration` لكل ملف بالترتيب من غير خطأ.
- ☐ شغّلته مرة تانية وما طبّقش حاجة جديدة.
- ☐ اتأكدت إن الاستعادة لنقطة زمنية متاحة، ومسحت الفرع والمتغيرين بعد التجربة.
- **التأكد:** `select name from schema_migrations order by name;` يعرض `0011` لحد `0020`.

### 2. مفتاح التوقيع ومفتاح التشفير *(4.2)*
- ☐ ولّدت قيمتين عشوائيتين جديدتين (مش قيم التطوير).
- ☐ خزّنتهم في السرّين `AUTH_SIGNING_KEY` و`SECRETS_ENCRYPTION_KEY`.
- ☐ احتفظت بنسخة في مدير كلمات سر (ضياع `SECRETS_ENCRYPTION_KEY` = ضياع أي قيمة مشفّرة).
- **التأكد:** الـ API بيشتغل في وضع Production من غير خطأ عند التشغيل.

### 3. Google Cloud Run والنشر التلقائي *(4.3)*
- ☐ فعّلت الواجهات: Cloud Run، Cloud Build، Artifact Registry، Secret Manager، IAM Credentials.
- ☐ أنشأت حساب خدمة النشر بالأدوار المطلوبة.
- ☐ أنشأت Workload Identity Pool ومزوّد GitHub مقيّد بالمستودع.
- ☐ أضفت في GitHub Secrets: `GCP_PROJECT_ID`، `GCP_WORKLOAD_IDENTITY_PROVIDER`، `GCP_SERVICE_ACCOUNT`.
- ☐ أضفت في GitHub Variables: `GCP_REGION` (اختار منطقة قريبة من مصر).
- ☐ أنشأت بيئة `production` في GitHub وجعلت نفسي مراجعاً إلزامياً.
- ☐ حساب تشغيل Cloud Run له دور **Secret Manager Secret Accessor** على كل الأسرار.
- **التأكد:** بعد Push على `Production` والموافقة، اللوج بيطبع `Deployed Backend API URL`. ⚠️ العلامة الخضراء لوحدها مش دليل — لو القيم ناقصة الـ workflow بينجح من غير ما ينشر.

### 3-ب. أسرار Sprint 8 والوظائف المجدولة *(Sprint 8 — القسم 1)*
- ☐ فعّلت الواجهتين `secretmanager.googleapis.com` و`cloudscheduler.googleapis.com`.
- ☐ أنشأت السر `JOBS_TRIGGER_SECRET` (32 حرف على الأقل، من غير مسافات ولا فواصل ولا سطر جديد). من Git Bash أو Cloud Shell، **مش PowerShell**:

```bash
openssl rand -hex 32 | tr -d '\n' | gcloud secrets create JOBS_TRIGGER_SECRET --data-file=- --project=<PROJECT_ID>
```

- ☐ حساب تشغيل Cloud Run له `roles/secretmanager.secretAccessor` على السر (وعلى `BOOTSTRAP_ADMIN_PASSWORD`).
- ☐ حساب خدمة النشر له `roles/secretmanager.secretAccessor` على `JOBS_TRIGGER_SECRET`، و`roles/cloudscheduler.admin` على المشروع.
- ☐ لو Cloud Scheduler مش متاح في منطقة Cloud Run، ضبطت متغير GitHub `GCP_SCHEDULER_REGION`.
- **التأكد بعد أول نشر:** مفيش تحذير «Cloud Scheduler job not configured» في اللوج، و`gcloud scheduler jobs run jadded-api-scheduled-jobs --location=<REGION>` بينجح. ⚠️ لو الصلاحيات ناقصة النشر يطلع أخضر والجوب مش بيتعمل؛ اعمله يدوي:

```bash
gcloud scheduler jobs create http jadded-api-scheduled-jobs \
  --project=<PROJECT_ID> --location=<REGION> \
  --schedule='0 * * * *' --time-zone=Africa/Cairo \
  --uri=https://<api-host>/api/internal/jobs/run --http-method=POST \
  --attempt-deadline=300s \
  --headers=X-Jobs-Secret=<VALUE_OF_JOBS_TRIGGER_SECRET>
```

### 4. حساب الأدمن الأول *(4.4)*
- ☐ أضفت `BOOTSTRAP_ADMIN_EMAIL` و`BOOTSTRAP_ADMIN_FULLNAME` في GitHub (Variables أو Secrets).
- ☐ أنشأت السر `BOOTSTRAP_ADMIN_PASSWORD` في **Secret Manager** (لازم طالما الإيميل مضبوط، وإلا النشر يفشل). كلمة السر طويلة وفريدة.
- ☐ **مسحت** سر GitHub القديم `BOOTSTRAP_ADMIN_PASSWORD` (مبقاش مستخدم).
- ☐ لو نشرت قبل كده وكلمة السر كانت متغير بيئة: غيّرتها من التطبيق ومسحت الـ Revisions القديمة.
- **التأكد:** دخلت من `/login` وفتحت `/admin`.

### 5. تخزين الصور R2 *(4.5)*
- ☐ أنشأت الـ Bucket.
- ☐ أنشأت API Token بصلاحية قراءة وكتابة على هذا الـ Bucket فقط.
- ☐ أنشأت الأسرار `R2_ACCOUNT_ID`، `R2_ACCESS_KEY_ID`، `R2_SECRET_ACCESS_KEY`.
- ☐ أضفتهم إلى `CLOUDRUN_API_SECRETS` **مع تكرار الأربعة الافتراضية** (ضبط المتغير بيستبدل القائمة كلها).
- ☐ أضفت `FileStorage__R2__Bucket` إلى `CLOUDRUN_API_ENV_VARS`.
- **التأكد:** نشرت إعلان بـ 3 صور على الإنتاج والصور ظهرت. ⚠️ من غير R2 النشر يبان سليم لحد أول صورة تترفع.

### 6. البريد *(4.6)*
- ☐ وثّقت دومين الإرسال (SPF + DKIM).
- ☐ أنشأت مفتاح API وخزّنته في السر `RESEND_API_KEY` وأضفته إلى `CLOUDRUN_API_SECRETS`.
- ☐ أضفت `Email__Provider=resend` و`Email__From` و`Email__TeamInbox`.
- **التأكد:** سجّلت حساب جديد بإيميل والكود وصل خلال دقيقة ومش في الـ Spam. ⚠️ من غيره محدش يقدر يكمّل تسجيل بإيميل وباسورد.

### 7. الروابط العامة *(4.8)*
- ☐ حدّدت عنوان الويب النهائي (دومين خاص أو رابط Cloud Run).
- ☐ أضفت متغير GitHub `SITE_URL` (Variable مش Secret، https من غير مسار). الـ workflow بيمرّره للويب كـ `SITE_URL` وللـ API كـ `PublicWeb__BaseUrl`.
- ☐ لو ما ضبطتهوش: ⚠️ روابط الإيميلات هتشاور على `https://jadded.eg` الافتراضي.
- ☐ مصدر CORS على عنوان الويب (تلقائي من `SITE_URL`، البند 8-ب).
- **التأكد:** شاركت إعلان على واتساب: المعاينة فيها الصورة والعنوان والسعر، واللينك بيفتح الإنتاج.

### 8. إعدادات لازم تتأكد إنها مقفولة
- ☐ `NEXT_PUBLIC_DEMO_MODE` قيمته `false` أو مش مضبوط. ⚠️ لو `true` أي حد يدخل بأي باسورد و`admin@jadded.eg` ياخد صلاحية أدمن.
- ☐ `TestTools__Enabled` مش مضبوط على الإنتاج.
- ☐ مفيش أي قيمة من `appsettings.Development.json` مستخدمة على الإنتاج.

### 8-ب. موانع النشر الخاصة بـ Sprint 9 *([Sprint 9 — القسم 1](./sprint-9-integrations.md))* 🔴
> ⚠️ **خلّص البنود دي قبل الـ Merge لـ `Production`.** والـ API والويب والموبايل **لازم يتنشروا مع بعض**: التسجيل بقى بيشترط نسخة الشروط المقبولة، فأي ويب أو تطبيق قديم مش هيعرف يسجّل حساب.

- ☐ متغير GitHub `SITE_URL` مضبوط (https من غير مسار ولا `/` في الآخر). منه الـ workflow بيضبط `Cors__AllowedOrigins__0`؛ والـ API **مش هيقوم** في Production من غير مصدر https. (`CORS_EXTRA_ORIGINS` اختياري لعناوين إضافية زي `www`.)
- ☐ لو `CLOUDRUN_API_ENV_VARS` فيه `Cors__AllowedOrigins`، اتأكدت إنه صح — لأنه بيلغي القيمة التلقائية.
- ☐ أنشأت السر `BFF_CLIENT_IP_SECRET` (من Git Bash أو Cloud Shell) وحساب تشغيل **الـ API وحساب تشغيل الويب** ليهم `roles/secretmanager.secretAccessor` عليه، وحساب النشر يقدر يشوفه:

```bash
openssl rand -hex 32 | tr -d '\n' | gcloud secrets create BFF_CLIENT_IP_SECRET --data-file=- --project=<PROJECT_ID>
```

- ☐ أنشأت Bucket **خاص** في R2 (من غير وصول عام ولا دومين)، مختلف عن العام، والـ Token له قراءة وكتابة على الاثنين، وأضفت `FileStorage__R2__PrivateBucket=<name>` في `CLOUDRUN_API_ENV_VARS`. من غيره التطبيق بيشتغل لكن رفع إثبات الدفع والفيديو بيترفض بـ `503 PRIVATE_STORAGE_UNCONFIGURED`.
- ☐ (للفيديو) متغير GitHub `MEDIA_PRIVATE_ORIGINS` = `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` (`production-cd.yml` بيمرره للويب؛ من غيره النشر بيدي تحذير بس والمتصفح يسمح بفيديو من أي مصدر https).
- ☐ (موصى به) `MEDIA_PUBLIC_ORIGINS` = عنوان الصور العام.
- **التأكد:** النشر من غير خطأ «No CORS origin» ولا تحذير «Client IP forwarding is off»، وقدرت تسجّل حساب جديد من الموقع، ومفيش خطأ «No private bucket» في اللوج.

### 8-ج. الترحيلات `0021`–`0027` 🔴
> ما اتجربتش على بيانات حقيقية. **الـ CI، وبالتالي أول تشغيل للترحيلات على PostgreSQL حقيقي، بيحصل لما تفتح الـ Pull Request — مش بمجرد Push لفرع الميزة.** (`ci.yml` بيشتغل كمان على Push لـ `QA`/`Staging` أو تشغيل يدوي.)

| الملف | بيعمل إيه | بيغيّر بيانات؟ |
| :--- | :--- | :--- |
| `0021` | رقم موبايل واحد لكل حساب، عدّاد محاولات الدخول، طابور مسح الملفات، روابط إثبات خاصة | ⚠️ **نعم**: يوحّد صيغة الأرقام، و**يمسح الرقم المكرر من كل الحسابات ما عدا واحد**، ويمسح بيانات الحملة وملفات الحسابات المحذوفة |
| `0022` | جدول الحظر وإعدادات أقل إصدار | ⚠️ **نعم**: يفضّي الإيميل المتبقي للحسابات المحذوفة |
| `0023` | سجل كشف الأرقام، تاريخ أول نشر، فهارس التدقيق | يملأ `first_published_at` من تاريخ الموافقة |
| `0024` | تسجيل قبول الشروط، توسيع الاسم لـ 160 | لا |
| `0025` | أعمدة الصور المصغّرة وتحويل الروابط القديمة | الوظيفة المجدولة تولّد المصغّرات (50 صورة كل مرة) |
| `0026` | البحث العربي (`pg_trgm`) وعدّ المشاهدات | ⚠️ يملأ نص البحث لكل الإعلانات |
| `0027` | الفيديو | يفعّل الفيديو لفئات الأجهزة الكهربائية |

- ☐ جربت كل الترحيلات على فرع Neon (نفس خطوات 1-ب، ومن غير مفاتيح التخزين والبريد الحقيقية).
- ☐ الـ CI أخضر على الـ Pull Request.
- ☐ أخذت **فرع Neon احتياطي قبل النشر مباشرة** (مدة الاستعادة في الخطة المجانية قصيرة جداً).
- ☐ على الفرع: `select cardinality(show_trgm('غسالة'));` أكبر من صفر.
- ☐ بعد النشر: `select target, old_value from public.audit_log where action = 'PHONE_CLEARED_DUPLICATE';` وتواصلت مع البائعين دول (المشترين مش هيقدروا يكشفوا رقمهم لحد ما يضيفوه تاني).

---

## المرحلة (ج) — تجربة المستخدم الأساسية 🔴

### 9. الدخول بجوجل *(4.7)*
- ☐ ضبطت شاشة الموافقة (OAuth consent screen) ونشرتها.
- ☐ أنشأت 3 Client IDs: Web، Android، iOS.
- ☐ API: `OAuth__Google__ClientIds__0` (Web) و`__1` (iOS).
- ☐ الويب: المتغير `NEXT_PUBLIC_GOOGLE_CLIENT_ID` في GitHub Variables.
- ☐ الموبايل (EAS): `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`، `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`، `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME`.
- **التأكد:** زر جوجل ظاهر في `/login` والدخول بيعمل حساب.

### 10. بنود Sprint 8 (الكود اتسلّم — محتاجة تأكيد على الإنتاج)
| # | البند | القصة | التأكد | تم؟ |
| :-: | :--- | :--- | :--- | :-: |
| 10.1 | «نسيت كلمة السر» شغالة | `STORY-047` | طلبت إعادة تعيين، الكود وصل (صالح 10 دقايق) ودخلت بالباسورد الجديد | ☐ |
| 10.2 | الوظائف المجدولة شغالة (Cloud Scheduler) | `STORY-048` | آخر محاولة للجوب في Cloud Scheduler ناجحة. (`/health/jobs` بيعرض الأخطاء بس، مش وقت آخر تشغيل) | ☐ |
| 10.3 | تجديد الإعلان المنتهي | `STORY-048` | جددت إعلان منتهي ورجع ظهر | ☐ |
| 10.4 | إشعار «إعلانك اتنشر» | `STORY-049` | وصلني إيميل بلغتي ولينكه بيفتح موقعي، وإشعار على النسخة الجديدة | ☐ |
| 10.5 | حذف الـ Endpoints والشاشات التجريبية | `STORY-050` | `/api/products` بيرجع 404 | ☐ |
| 10.6 | قائمة الموبايل في الويب + ضغط الصور | `STORY-051` | رفعت صورة من كاميرا الموبايل ونجحت | ☐ |
| 10.7 | أحياء برج العرب | `STORY-046` | الأحياء ظاهرة، و**صححت إحداثياتها** (تقريبية) من `/admin/geo` | ☐ |
| 10.8 | وضع الإطلاق المجاني | `STORY-055` | صفحة الباقات مخفية، حد الفرد 5 والتاجر 3، وبادج «تاجر» ظاهر | ☐ |
| 10.9 | أدوات الأدمن | `STORY-052` | جربت حد إعلانات خاص لمستخدم، وإزالة إعلان، وفك حظر | ☐ |

> **لم يتم التحقق حتى الآن:** ولا حاجة اتجربت على جهاز حقيقي أو متصفح حقيقي أو PostgreSQL حقيقي أو GCP حقيقي أو حسابات تتبع حقيقية. اعتبر اختباراتك هنا أول تشغيل فعلي.

### 11. الاختبار الشخصي الكامل (من موبايل حقيقي على رابط الإنتاج)
- ☐ سجّلت بجوجل.
- ☐ سجّلت بإيميل وباسورد ووصلني الكود.
- ☐ نشرت إعلان بـ 3 صور من الكاميرا.
- ☐ وافقت عليه كأدمن ووصل إشعار للبائع.
- ☐ فتحت الإعلان من حساب تاني وكشفت الرقم وفتح واتساب.
- ☐ حطيته في المفضلة وشاركته على واتساب.
- ☐ بلّغت عنه من حساب ثالث.
- ☐ علّمته «تم البيع».
- ☐ غيّرت اللغة لإنجليزي ورجعت عربي.
- ☐ حذفت حساب تجريبي من `/account`.

---

## المرحلة (د) — قبل الإعلانات المدفوعة وقبل المتاجر 🟠

### 12. القياس *(6.1 — Sprint 8 القسم 3)*
- ☐ أنشأت GA4 و Meta Pixel و Clarity (راجع الخطوات على وثائق المزوّد الحالية).
- ☐ ضبطت في **GitHub Variables**: `NEXT_PUBLIC_GA_MEASUREMENT_ID`، `NEXT_PUBLIC_META_PIXEL_ID`، `NEXT_PUBLIC_CLARITY_PROJECT_ID` (اختيارية، وبتتقرأ وقت البناء فأعد نشر الويب بعدها).
- ☐ في GA4: **قفلت** خيار «Page changes based on browser history events» من إعدادات Enhanced Measurement.
- ☐ في Meta: الـ Automatic Advanced Matching **مقفول**.
- ☐ في Clarity: راجعت إعداد الـ Masking واخترت الأشد.
- ☐ وثّقت الدومين في Meta (محتاج دومين خاص).
- ☐ لينك الإعلان بالشكل ده:

```text
https://<web-host>/?utm_source=facebook&utm_medium=paid_social&utm_campaign=borg_el_arab_residents&utm_content=video_ar_01
```

- **التأكد:** قبل «موافق» مفيش أي طلبات لجوجل أو Meta أو Clarity؛ بعدها Meta Pixel Helper بيعرض `PageView` و`CompleteRegistration`؛ مفيش تتبع على `/admin` و`/account`؛ والحساب الجديد ظاهر بمصدر الحملة في `/admin/users`.

### 13. المراقبة *([Sprint 9 — الأقسام 3 و4](./sprint-9-integrations.md))*
- ☐ فعّلت `monitoring.googleapis.com` وأعطيت حساب النشر `roles/monitoring.editor`.
- ☐ متغير GitHub `ALERT_EMAIL` مضبوط (من غيره الفحوص بتتعمل ومحدش بيتبلّغ). `UPTIME_READY_PERIOD_MINUTES` اختياري (الافتراضي 5).
- ☐ بعد النشر ظهرت الفحوص الأربعة، وجربت واحد فاشل ووصلني الإيميل.
- ☐ بعد أسبوع راجعت استهلاك Neon (فحوص قاعدة البيانات ممكن تمنعه ينام).
- ☐ Sentry: `SENTRY_DSN_API`، `NEXT_PUBLIC_SENTRY_DSN`، `SENTRY_DSN_WEB` (اختياري)، ولخرائط المصدر `SENTRY_ORG`، `SENTRY_PROJECT` والسر `SENTRY_AUTH_TOKEN`. وفي EAS: `EXPO_PUBLIC_SENTRY_DSN` و`SENTRY_ORG`/`SENTRY_PROJECT`/`SENTRY_AUTH_TOKEN`.
- ☐ جربت خطأ من كل تطبيق، ومفيش فيه رقم ولا إيميل ولا توكن.
- ☐ اختبار الدخان (Actions ← Smoke test): `SMOKE_API_URL`، `SMOKE_ADMIN_EMAIL`، `SMOKE_ADMIN_PASSWORD`، `SMOKE_SELLER_EMAIL`، `SMOKE_SELLER_PASSWORD`، `PRODUCTION_API_URL`، وعلّمت `allow_production`. النتيجة «Smoke test passed».
- ☐ جرّبت استعادة نسخة من Neon مرة واحدة وكتبتها في [`neon-backup-restore.md`](../../../docs/playbook/neon-backup-restore.md).

### 14. الأمان *(اتنفذت في Sprint 9 — للتأكد)*
- ☐ رؤوس الأمان (HSTS، CSP…) موجودة، ومفيش أخطاء CSP في Console المتصفح.
- ☐ صورة إثبات الدفع من غير تسجيل دخول ترجع `401`، ومن حساب تاني `403`.
- ☐ كلمة سر الأدمن الأول في Secret Manager مش متغير بيئة.
- ☐ رقم الموبايل ما يتكررش بين حسابين.
- ☐ بعد 5 محاولات دخول غلط بيطلب الانتظار.

### 15. الصفحات القانونية 🔴 قبل المتاجر
> ⚠️ الصفحات **مسودة وعليها شريط تنبيه ولم يراجعها محامٍ**.
- ☐ متغيرا GitHub `NEXT_PUBLIC_SUPPORT_EMAIL` و`NEXT_PUBLIC_SUPPORT_WHATSAPP` (وقت البناء، وبيختفوا لو فاضيين).
- ☐ سلّمت اسم الكيان القانوني وعنوانه ومزوّد البريد المستخدم — دي **تعديل كود** في `Web/src/content/legal/meta.ts`.
- ☐ محامٍ راجع النص وقائمة المزوّدين ومدد الاحتفاظ، وبعدها `LEGAL_IS_DRAFT = false`.
- ☐ الصفحات الثمانية (`/terms`، `/privacy`، `/safety`، `/prohibited-items`، `/contact`، `/about`، `/faq`، `/delete-account`) بتفتح عربي وإنجليزي من غير دخول.

### 16. الموبايل *(5.3، 5.5)*
- ☐ `EXPO_TOKEN` في GitHub Secrets.
- ☐ `EXPO_PUBLIC_API_URL` و`EXPO_PUBLIC_WEB_URL` (https) مضبوطين لبيئة `production` على expo.dev. ⚠️ من غيرهم بناء `production` بيفشل.
- ☐ عملت **بناء متجر جديد** (فيه `expo-image`، `expo-image-manipulator`، Sentry، `react-native-compressor`، `expo-video`)، وجربت الصور والفيديو على جهاز حقيقي.
- ☐ متغيرات روابط التطبيق في GitHub: `APPLE_TEAM_ID`، `IOS_BUNDLE_ID`، `ANDROID_PACKAGE_NAME`، `ANDROID_CERT_SHA256`، والملفين تحت `/.well-known` بيرجعوا JSON.
- ☐ مفتاح Apple: `OAuth__Apple__TeamId`، `OAuth__Apple__KeyId`، والسر `OAuth__Apple__PrivateKey`.
- ☐ من `/admin/plans`: أقل إصدار ورابط المتجر لكل منصة (فاضي = محدش يتمنع).
- ☐ `google-services.json` مرفوع كسر ملف باسم `GOOGLE_SERVICES_JSON`.
- ☐ مفتاح FCM V1 مرفوع في EAS Credentials.
- ☐ Sign in with Apple مفعّل على App ID، و`OAuth__Apple__ClientIds__0` مضبوط.
- ☐ نسخة الإنتاج المثبتة بتكلم API الإنتاج وزر جوجل ظاهر.
- ☐ إشعار تجريبي وصل على جهاز حقيقي.
- ☐ خلصت خطوات [دليل النشر على المتاجر](./store-publishing-guide-ar.md).

### 17. لوحة الأدمن جاهزة للتشغيل
- ☐ من `/admin`: راجعت مؤشرات اللوحة وإعدادات الإيميل التجميعي (مفعّل؛ 12 ساعة للإعلانات والبلاغات، 6 لإثباتات الدفع، و6 بين الرسائل).
- ☐ من `/admin/categories` و`/admin/plans`: الفئات المسموح فيها الفيديو وحدّي المدة (30 ث) والحجم (25 ميجا). ملف الفيديو المحذوف بيتحفظ 30 يوم لو على الإعلان بلاغ مفتوح.
- ☐ راجعت من `/admin/plans` ← «وضع الإطلاق المجاني»: الباقات المدفوعة مقفولة، حد الأفراد 5، حد التجار 3، المدة 30 يوم، وقررت «أفراد فقط» الافتراضي.
- ☐ صححت إحداثيات أحياء برج العرب التسعة من `/admin/geo`.
- ☐ راجعت الحد الأدنى للسعر لكل فئة.
- ☐ `Moderation.AutoHideReportThreshold` بالقيمة المناسبة (الافتراضي 3).
- ☐ محافظة الإسكندرية وأحياء برج العرب مفعّلة.
- ☐ حددت ميعادين ثابتين يومياً لمراجعة الإعلانات.

---

## المرحلة (هـ) — مؤجل: الدفع وواتساب 🟢

> مش مطلوب للإطلاق المجاني. يتفتح بعد ما السوق يثبت (شروط الفتح في خطة التسويق، قسم 16.3).

### 18. بوابة دفع واحدة *(5.1)* 🛠️ `STORY-069`
- ☐ حاولت تفتح حساب تاجر على **Paymob**. لو اتقبل ← كمّل عليه. لو ما نفعش ← **Kashier**.
- ☐ القرار النهائي اتسجّل هنا: البوابة المعتمدة = ____________
- ☐ البوابة التانية وكل المحوّلات غير المستخدمة اتشالت من الكود والإعدادات.
- ☐ كل مفاتيح البوابة المعتمدة مضبوطة (Paymob محتاج الأربعة: `SecretKey`، `PublicKey`، `HmacSecret`، `IntegrationId`).
- ☐ سجّلت رابط الـ Webhook في لوحة البوابة: `https://<api-host>/api/webhooks/payments/paymob` (أو `/kashier`).
- **التأكد (في وضع الاختبار قبل التشغيل الفعلي):** دفعة ناجحة فعّلت التمييز؛ إعادة إرسال نفس الـ Callback ما عملتش حاجة؛ توقيع غلط رجّع `401`.

### 19. الدفع اليدوي (InstaPay / فودافون كاش) *(4.9)*
- ☐ قررت: هيتفعّل مع فتح الدفع ولا لأ.
- ☐ لو آه: البيانات مدخلة في `/admin/payments`.

### 20. WhatsApp OTP *(5.2)*
- ☐ قالب `jadded_otp` معتمد من Meta.
- ☐ `Whatsapp__AccessToken` و`Whatsapp__PhoneNumberId` مضبوطين.
- ☐ ⚠️ ما تفعّلش `Auth.RequireWhatsAppOtpOnFirstListing` قبل اعتماد القالب — هيوقف كل البائعين.

---

## المرحلة (و) — يوم الإطلاق

- ☐ كل بنود 🔴 عليها ✅.
- ☐ Search Console: أضفت الموقع وأرسلت `https://<web-host>/sitemap.xml`، و`/robots.txt` بيعرض دوميني (العربي فقط بيتأرشف).
- ☐ فيه 50 إعلان حقيقي على الأقل، منهم 30 من أفراد.
- ☐ حصة إعلانات التجار ≤ 40%.
- ☐ رقم واتساب الدعم شغال ومكتوب في صفحة «اتصل بنا».
- ☐ صفحة فيسبوك وإنستجرام جاهزين وعليهم اللينك.
- ☐ حد الإنفاق في حساب إعلانات Meta مضبوط على 5,000 ج.
- ☐ عارف هتعمل إيه لو السيرفر وقع: مين يتبلّغ، وإزاي ترجع لنسخة سابقة من Cloud Run (Revisions ← Manage traffic).

---

## ملحق — أسماء المتغيرات في مكان واحد

| المكان | الأسماء |
| :--- | :--- |
| **Secret Manager** | `DATABASE_URL`, `DIRECT_DATABASE_URL`, `AUTH_SIGNING_KEY`, `SECRETS_ENCRYPTION_KEY`, `JOBS_TRIGGER_SECRET`, `BOOTSTRAP_ADMIN_PASSWORD`, `BFF_CLIENT_IP_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `RESEND_API_KEY`، ومفتاح Apple الخاص (الاسم من اختيارك) |
| **GitHub Secrets** | `GCP_PROJECT_ID`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `EXPO_TOKEN`, `SENTRY_AUTH_TOKEN`، و`SMOKE_ADMIN_EMAIL`, `SMOKE_ADMIN_PASSWORD`, `SMOKE_SELLER_EMAIL`, `SMOKE_SELLER_PASSWORD`, `SMOKE_DATABASE_URL` (داخل الـ Environment) |
| **GitHub Variables** | `SITE_URL`, `GCP_REGION`, `GCP_SCHEDULER_REGION`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_FULLNAME` (أو Secrets)، `CLOUDRUN_API_SECRETS`, `CLOUDRUN_API_ENV_VARS`, `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_CLARITY_PROJECT_ID` |
| **GitHub Variables (Sprint 9)** | `CORS_EXTRA_ORIGINS`, `MEDIA_PUBLIC_ORIGINS`, `MEDIA_PRIVATE_ORIGINS`, `SENTRY_DSN_API`, `SENTRY_DSN_WEB`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_WHATSAPP`, `ALERT_EMAIL`, `UPTIME_READY_PERIOD_MINUTES`, `APPLE_TEAM_ID`, `IOS_BUNDLE_ID`, `ANDROID_PACKAGE_NAME`, `ANDROID_CERT_SHA256`, `SMOKE_API_URL`, `SMOKE_WEB_URL`, `SMOKE_EMAIL_DOMAIN`, `PRODUCTION_API_URL` |
| **داخل `CLOUDRUN_API_ENV_VARS`** | `PublicWeb__BaseUrl`, `Email__Provider`, `Email__From`, `Email__TeamInbox`, `FileStorage__R2__Bucket`, `OAuth__Google__ClientIds__0`, `OAuth__Google__ClientIds__1`, `OAuth__Apple__ClientIds__0`, `Cors__AllowedOrigins__0`, `FileStorage__R2__PrivateBucket`, `FileStorage__PublicBaseUrl`, `OAuth__Apple__TeamId`, `OAuth__Apple__KeyId` |
| **خدمة الويب على Cloud Run** | `SITE_URL` (الـ workflow بيضبطه من متغير GitHub) |
| **EAS (بيئة production)** | `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WEB_URL`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME`، `EXPO_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`، وسر الملف `GOOGLE_SERVICES_JSON` |
