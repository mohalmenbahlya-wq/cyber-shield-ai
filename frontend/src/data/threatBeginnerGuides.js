/**
 * Bilingual Threat Type Labels & Beginner-Friendly Educational Guides
 * Strictly separated from official source facts in the UI so users clearly see
 * what comes directly from the authoritative feed vs. what is simplified education.
 */

export const THREAT_TYPE_BILINGUAL = {
  'OS Command Injection': { en: 'OS Command Injection', ar: 'حقن أوامر نظام التشغيل' },
  'SQL Injection': { en: 'SQL Injection', ar: 'حقن قواعد البيانات (SQL)' },
  'Remote Code Execution': { en: 'Remote Code Execution', ar: 'تنفيذ شيفرة برمجية عن بُعد' },
  'Authentication Bypass': { en: 'Authentication Bypass', ar: 'تجاوز المصادقة وتسجيل الدخول' },
  'Privilege Escalation': { en: 'Privilege Escalation', ar: 'تصعيد الصلاحيات' },
  'Path Traversal': { en: 'Path Traversal', ar: 'تجاوز المسارات والوصول لملفات النظام' },
  'Cross-Site Scripting (XSS)': { en: 'Cross-Site Scripting (XSS)', ar: 'حقن شيفرات في المتصفح (XSS)' },
  'Server-Side Request Forgery (SSRF)': { en: 'Server-Side Request Forgery (SSRF)', ar: 'تزوير طلبات الخادم (SSRF)' },
  Ransomware: { en: 'Ransomware', ar: 'برمجيات الفدية' },
  Phishing: { en: 'Phishing', ar: 'التصيد الإلكتروني' },
  Malware: { en: 'Malware', ar: 'برمجيات خبيثة' },
  'Brute Force': { en: 'Brute Force', ar: 'هجوم تخمين كلمات المرور' },
  'Brute Force / Scanning': { en: 'Brute Force', ar: 'هجوم تخمين كلمات المرور' },
  'Data Breach': { en: 'Data Breach', ar: 'تسريب البيانات' },
  DDoS: { en: 'DDoS', ar: 'هجوم حجب الخدمة الموزّع (DDoS)' },
  'APT / Intrusion': { en: 'APT / Intrusion', ar: 'تسلل متقدم ومستمر (APT)' },
  'Malicious IP': { en: 'Malicious IP', ar: 'عنوان إنترنت مشبوه أو ضار' },
  'Exploited Vulnerability': { en: 'Exploited Vulnerability', ar: 'ثغرة أمنية مستغلّة فعلياً' },
  'Suspicious Activity': { en: 'Suspicious Activity', ar: 'نشاط مشبوه' }
};

export function getThreatTypeDisplay(threatType, serverAr = null) {
  const key = String(threatType || '').trim();
  const known = THREAT_TYPE_BILINGUAL[key];
  if (known) return known;
  return {
    en: key || 'Not Available',
    ar: serverAr || 'غير متوفر'
  };
}

export function isValidOfficialRecordUrl(url) {
  try {
    const parsed = new URL(String(url || '').trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (!parsed.pathname || parsed.pathname === '/' || parsed.pathname.trim() === '') return false;
    return true;
  } catch {
    return false;
  }
}

const BEGINNER_GUIDES = {
  'OS Command Injection': {
    ar: {
      whatIsIt:
        'خلل أمني في تطبيق أو خادم يسمح للمهاجم بإدخال أوامر إضافية مخفية ليقوم نظام التشغيل بتنفيذها كما لو كان صاحب الجهاز نفسه يأمره بها.',
      howItWorks:
        'عندما يستقبل النظام نصاً من المستخدم (مثل اسم ملف أو حقل بحث) ويمرّره مباشرة إلى نظام التشغيل دون تنظيفه، يستغل المهاجم ذلك ويدسّ أمراً خبيثاً داخل النص.',
      potentialHarm:
        'قد يستطيع المهاجم قراءة ملفات سرية، تعطيل الخدمة، تثبيت برمجيات خبيثة، أو السيطرة الكاملة على الخادم المستهدف.',
      realLifeExample:
        'تخيّل موظف استقبال يكتب أي جملة تقولها له على ورقة ويرسلها مباشرةً للمدير لتنفيذها دون تدقيق؛ فيكتب شخص عبارة عادية ثم يضيف بجانبها «افتح الخزنة» فينفذها النظام.',
      howToProtect: [
        'تحديث البرنامج أو الجهاز المصاب فوراً بآخر ترقيع أمني من الشركة المصنّعة.',
        'على المطورين عدم تمرير مدخلات المستخدم مباشرةً إلى أوامر النظام والتحقق الصارم منها.',
        'تقييد صلاحيات تشغيل التطبيقات بحيث لا تعمل بصلاحيات المدير الكاملة.'
      ],
      whoIsAffected:
        'المؤسسات والشركات التي تشغّل خوادم أو أنظمة شبكات أو أجهزة راوتر مصابة بهذه الثغرة، وقد تتأثر بيانات مستخدمي تلك الخدمات.'
    },
    en: {
      whatIsIt:
        'A security flaw that allows an attacker to slip hidden operating-system commands into a program so the server runs them automatically.',
      howItWorks:
        'When an application passes user input directly to the underlying operating system without proper validation, an attacker can append malicious commands.',
      potentialHarm:
        'Attackers may steal sensitive files, disrupt services, install malware, or take full control of the affected server.',
      realLifeExample:
        'Like a clerk who forwards every written request straight to a vault manager without checking it—someone writes a normal request plus "unlock the vault" on the same slip.',
      howToProtect: [
        'Install the vendor security update immediately on affected systems.',
        'Developers should avoid raw shell commands and strictly validate all inputs.',
        'Run services with minimal (least-privilege) operating system permissions.'
      ],
      whoIsAffected:
        'Organizations running vulnerable web servers, appliances, or enterprise software—and potentially users whose data resides on those systems.'
    }
  },
  'SQL Injection': {
    ar: {
      whatIsIt:
        'ثغرة تسمح للمهاجم بالتلاعب بالاستعلامات المرسلة إلى قاعدة البيانات عبر حقول الإدخال مثل مربع تسجيل الدخول أو البحث.',
      howItWorks:
        'يدخل المهاجم رموزاً وأوامر قواعد بيانات خاصة داخل حقل عادي، فيتعامل معها الموقع كأمر حقيقي لقاعدة البيانات بدلاً من كونها نصاً عادياً.',
      potentialHarm:
        'تسريب بيانات المستخدمين وكلمات المرور، تعديل السجلات أو حذفها، أو الدخول لحسابات دون معرفة كلمة السر.',
      realLifeExample:
        'مثل شخص يكتب في استمارة مكتبة عبارة تخدع الموظف ليعطيه كل ملفات المشتركين بدلاً من كتاب واحد فقط.',
      howToProtect: [
        'تحديث الموقع والنظام المستخدم فور صدور التحديث الأمني.',
        'استخدام الاستعلامات المُعدّة مسبقاً (Prepared Statements) في البرمجة.',
        'الاحتفاظ بنسخ احتياطية مشفّرة ومنفصلة لقواعد البيانات.'
      ],
      whoIsAffected:
        'أصحاب المواقع الإلكترونية وقواعد البيانات، وكل مستخدم مسجّل في موقع لم يحدّث نظامه.'
    },
    en: {
      whatIsIt:
        'A flaw that lets attackers manipulate database queries through ordinary form inputs such as login or search boxes.',
      howItWorks:
        'Special database characters entered into a text field trick the server into running unintended database commands.',
      potentialHarm:
        'Exposed user records, stolen credentials, altered or deleted data, or unauthorized login bypass.',
      realLifeExample:
        'Like writing a trick phrase on a library slip that convinces the clerk to hand over every member’s private folder.',
      howToProtect: [
        'Apply vendor patches immediately.',
        'Use parameterized queries (Prepared Statements) instead of concatenating SQL text.',
        'Keep encrypted offline backups of critical databases.'
      ],
      whoIsAffected:
        'Website owners, database administrators, and users registered on unpatched sites.'
    }
  },
  'Remote Code Execution': {
    ar: {
      whatIsIt:
        'ثغرة خطيرة تتيح للمهاجم تشغيل برامج أو أوامر من اختياره على جهاز أو خادم آخر عبر الإنترنت دون وجوده فعلياً قرب الجهاز.',
      howItWorks:
        'يرسل المهاجم ملفاً أو طلباً مصمماً بطريقة خاصة إلى البرنامج المصاب، فيعجز البرنامج عن التعامل معه بأمان وينفّذ شيفرة المهاجم.',
      potentialHarm:
        'السيطرة الكاملة على الجهاز أو الخادم، سرقة البيانات، زرع برامج فدية أو تجسس، أو استخدام الجهاز لمهاجمة آخرين.',
      realLifeExample:
        'كأن يصلك ظرف بريدي عادي، وبمجرد فتحه يتحول إلى جهاز تحكم عن بُعد يسمح لغريب بتغيير أقفال منزلك.',
      howToProtect: [
        'تطبيق التحديث الأمني الرسمي فوراً دون تأجيل.',
        'إغلاق المنافذ والخدمات غير الضرورية المتصلة بالإنترنت مباشرة.',
        'تفعيل جدار الحماية ومراقبة أي نشاط غير معتاد على الخادم.'
      ],
      whoIsAffected:
        'الشركات والجامعات والجهات التي تستخدم البرنامج المصاب، وكذلك الأفراد إذا كانت الثغرة في متصفح أو تطبيق هاتف.'
    },
    en: {
      whatIsIt:
        'A critical flaw allowing an attacker to run their own code on another computer or server remotely over the internet.',
      howItWorks:
        'The attacker sends a specially crafted request or file that causes vulnerable software to execute hidden instructions.',
      potentialHarm:
        'Full system takeover, stolen data, ransomware deployment, or pivoting into internal networks.',
      realLifeExample:
        'Like opening a normal envelope that secretly installs a remote control over every lock in your house.',
      howToProtect: [
        'Apply vendor security patches urgently.',
        'Reduce internet-exposed services and restrict network access.',
        'Use firewalls and monitor systems for unexpected processes.'
      ],
      whoIsAffected:
        'Organizations running vulnerable software/servers, and individuals when browsers or apps are affected.'
    }
  },
  'Authentication Bypass': {
    ar: {
      whatIsIt:
        'ثغرة تسمح لشخص غير مصرّح له بالدخول إلى حساب أو لوحة تحكم دون إدخال كلمة مرور صحيحة أو دون إتمام التحقق.',
      howItWorks:
        'يستغل المهاجم خطأً في طريقة تحقق النظام من هوية المستخدم، فيقفز فوق شاشة تسجيل الدخول مباشرة إلى داخل النظام.',
      potentialHarm:
        'الوصول إلى لوحات الإدارة، سرقة المعلومات الخاصة، تغيير الإعدادات، أو إنشاء حسابات خفية للمهاجم.',
      realLifeExample:
        'مثل باب خلفي في مبنى مُؤمَّن تُرك مفتوحاً بالخطأ، فيدخل الشخص مباشرة دون المرور بحارس الأمن.',
      howToProtect: [
        'تحديث النظام المصاب فوراً وتفعيل المصادقة الثنائية (2FA).',
        'تقييد الوصول للوحات الإدارة عبر شبكة خاصة (VPN) أو عناوين IP محددة.',
        'مراجعة سجلات الدخول للتأكد من عدم وجود عمليات دخول غير مألوفة.'
      ],
      whoIsAffected:
        'مديرو الأنظمة والمواقع، والمؤسسات التي تعتمد على الجهاز أو التطبيق المصاب لإدارة حساباتها.'
    },
    en: {
      whatIsIt:
        'A flaw enabling an unauthorized person to enter an account or admin panel without valid credentials.',
      howItWorks:
        'The attacker exploits flawed login verification logic to skip authentication checks completely.',
      potentialHarm:
        'Unauthorized admin access, data theft, configuration tampering, or persistent backdoor accounts.',
      realLifeExample:
        'Like a locked front entrance whose back service door was accidentally left unlatched.',
      howToProtect: [
        'Patch affected systems immediately and enable Multi-Factor Authentication (MFA).',
        'Restrict admin panels behind VPNs or trusted IP allowlists.',
        'Audit login logs for suspicious unauthorized sessions.'
      ],
      whoIsAffected:
        'System administrators, enterprises, and users relying on the affected service.'
    }
  },
  'Privilege Escalation': {
    ar: {
      whatIsIt:
        'ثغرة تسمح لمستخدم يملك صلاحيات محدودة جداً برفع صلاحياته ليصبح بمستوى المدير الكامل للنظام.',
      howItWorks:
        'يستغل المهاجم خطأً في إدارة الصلاحيات داخل النظام ليتجاوز القيود المفروضة على حسابه العادي.',
      potentialHarm:
        'تعديل إعدادات الحماية، تعطيل برامج مكافحة الفيروسات، والوصول لجميع ملفات المستخدمين الآخرين.',
      realLifeExample:
        'كأن يحصل زائر يحمل بطاقة «ضيف» على مفتاح المدير العام ويفتح به جميع الغرف المحظورة.',
      howToProtect: [
        'تحديث نظام التشغيل والتطبيقات باستمرار.',
        'منح كل مستخدم أقل صلاحيات يحتاجها لعمله فقط.',
        'مراقبة تغييرات الحسابات الإدارية وتفعيل التنبيهات.'
      ],
      whoIsAffected:
        'أجهزة الحاسوب المشتركة، الخوادم المؤسسية، ومستخدمو الأنظمة غير المحدّثة.'
    },
    en: {
      whatIsIt:
        'A flaw allowing a limited-access user or program to elevate itself to full administrator control.',
      howItWorks:
        'The attacker exploits weak permission boundaries to perform restricted administrative actions.',
      potentialHarm:
        'Disabling security controls, accessing other users’ files, and installing persistent malware.',
      realLifeExample:
        'Like a guest badge holder tricking an office system into granting master-key access.',
      howToProtect: [
        'Keep operating systems and software patched.',
        'Enforce the principle of least privilege for all accounts.',
        'Monitor for unexpected changes to admin groups.'
      ],
      whoIsAffected:
        'Shared computers, enterprise servers, and unpatched endpoints.'
    }
  },
  'Path Traversal': {
    ar: {
      whatIsIt:
        'ثغرة تتيح للمهاجم الخروج من المجلد المسموح له وقراءة أو تحميل ملفات حساسة أخرى مخزّنة على الخادم.',
      howItWorks:
        'يكتب المهاجم رموز تنقّل بين المجلدات (مثل الرجوع للخلف) داخل اسم الملف المطلوب للوصول لملفات النظام المخفية.',
      potentialHarm:
        'كشف ملفات الإعدادات وكلمات المرور ومفاتيح التشفير، أو استبدال ملفات مهمة في الخادم.',
      realLifeExample:
        'مثل شخص يُسمح له بدخول غرفة الاستقبال فقط، لكنه يستخدم ممراً غير مغلق للدخول إلى غرفة الأرشيف السري.',
      howToProtect: [
        'تطبيق التحديث الرسمي للبرنامج المصاب.',
        'منع قبول مسارات ملفات عشوائية من المستخدم والتحقق من أسماء الملفات.',
        'عزل ملفات الموقع العامة عن ملفات النظام الحساسة.'
      ],
      whoIsAffected:
        'مواقع الويب، خوادم الملفات، والأنظمة التي تسمح بتنزيل أو رفع الملفات.'
    },
    en: {
      whatIsIt:
        'A flaw that allows an attacker to step outside permitted folders and access restricted files on a server.',
      howItWorks:
        'By inserting directory navigation characters into a file path request, the attacker reaches sensitive system files.',
      potentialHarm:
        'Exposure of configuration files, credentials, or private keys—and sometimes arbitrary file overwrite.',
      realLifeExample:
        'Like a visitor permitted only in the lobby slipping through an unlocked hallway into the private archive room.',
      howToProtect: [
        'Update affected software immediately.',
        'Strictly validate and normalize file names on the server.',
        'Isolate public web folders from sensitive system files.'
      ],
      whoIsAffected:
        'Web servers, file-sharing platforms, and enterprise appliances.'
    }
  },
  'Cross-Site Scripting (XSS)': {
    ar: {
      whatIsIt:
        'ثغرة تتيح للمهاجم زرع كود خبيث داخل صفحة موقع موثوق بحيث يعمل هذا الكود تلقائياً داخل متصفح الزائر.',
      howItWorks:
        'يعرض الموقع نصاً كتبه مهاجم (مثل تعليق أو رابط) دون تنظيفه، فيظن متصفح الضحية أنه جزء أصلي من الموقع وينفّذه.',
      potentialHarm:
        'سرقة جلسة تسجيل الدخول، توجيه الزائر إلى صفحة مزيفة، أو تنفيذ إجراءات باسم المستخدم دون علمه.',
      realLifeExample:
        'كأن يلصق محتال إعلاناً مزيفاً داخل لوحة إعلانات رسمية في البنك، فيصدّقه الزوار لأنهم يثقون بالبنك.',
      howToProtect: [
        'تحديث التطبيق والمتصفح باستمرار.',
        'عدم النقر على الروابط الغريبة والطويلة المرسلة من مصادر مجهولة.',
        'على المطورين ترميز المخرجات وتفعيل ترويسة Content-Security-Policy.'
      ],
      whoIsAffected:
        'زوار ومستخدمو المواقع المصابة، وخاصة الحسابات المسجّلة في تلك المواقع.'
    },
    en: {
      whatIsIt:
        'A flaw letting an attacker inject malicious scripts into a trusted webpage so they run in a visitor’s browser.',
      howItWorks:
        'Untrusted user input is displayed on a page without sanitization, causing the browser to execute it.',
      potentialHarm:
        'Session hijacking, redirection to fake login pages, or unauthorized actions performed as the victim.',
      realLifeExample:
        'Like a scammer slipping a fake notice onto a bank’s official bulletin board so customers trust it.',
      howToProtect: [
        'Keep browsers and web platforms updated.',
        'Avoid clicking suspicious links sent by unknown parties.',
        'Developers should sanitize/encode output and enforce Content-Security-Policy.'
      ],
      whoIsAffected:
        'Everyday visitors and logged-in users of affected websites.'
    }
  },
  'Server-Side Request Forgery (SSRF)': {
    ar: {
      whatIsIt:
        'ثغرة تخدع الخادم ليجري اتصالات داخلية نيابةً عن المهاجم نحو أنظمة خاصة لا يمكن الوصول إليها من الإنترنت.',
      howItWorks:
        'يعطي المهاجم للخادم رابطاً يشير إلى عنوان داخلي، فيتصل الخادم به ويعيد بيانات داخلية حساسة.',
      potentialHarm:
        'كشف خدمات الشبكة الداخلية أو سرقة بيانات السحابة والمفاتيح الداخلية.',
      realLifeExample:
        'كأن تطلب من موظف داخل شركة أن يقرأ لك ورقة سرية من مكتب لا يُسمح لك بدخوله ثم يخبرك بمحتواها.',
      howToProtect: [
        'تحديث البرنامج المصاب وحظر الاتصال بعناوين الشبكة الداخلية من طلبات المستخدمين.',
        'تقييد اتصالات الخادم الصادرة بقائمة عناوين موثوقة فقط.'
      ],
      whoIsAffected:
        'الخوادم السحابية والمنصات التي تجلب روابط أو ملفات من الإنترنت.'
    },
    en: {
      whatIsIt:
        'A flaw tricking a server into making internal network requests on behalf of an attacker.',
      howItWorks:
        'The attacker supplies an internal address where a public URL is expected, reaching private services behind the firewall.',
      potentialHarm:
        'Internal service discovery, cloud metadata exposure, or lateral movement inside private networks.',
      realLifeExample:
        'Like asking an insider employee to peek into a restricted office and read private notes back to you.',
      howToProtect: [
        'Patch affected services and block private/loopback IP ranges on outbound fetches.',
        'Restrict server egress traffic to trusted destinations.'
      ],
      whoIsAffected:
        'Cloud-hosted services and apps that fetch external URLs or webhooks.'
    }
  },
  Phishing: {
    ar: {
      whatIsIt:
        'محاولة احتيال رقمي لخداع المستخدم وإقناعه بتسليم كلمات مروره أو بيانات بطاقته المصرفية عبر رسائل أو مواقع مزيفة.',
      howItWorks:
        'يرسل المهاجم رسالة تبدو رسمية (باسم مصرف أو شركة أو جامعة) تحتوي على رابط لصفحة تقليد مطابقة للأصل لسرقة بياناتك عند كتابتها.',
      potentialHarm:
        'سرقة الحسابات الشخصية أو المصرفية، خسائر مالية، انتحال الهوية، أو اختراق حسابات العمل.',
      realLifeExample:
        'مثل رسالة نصية تخبرك أن حسابك البنكي سيتوقف اليوم وتطلب إدخال رقمك السري عبر رابط مزيف يشبه موقع البنك.',
      howToProtect: [
        'تأكد دائماً من عنوان الموقع في شريط المتصفح قبل إدخال أي كلمة مرور.',
        'لا تضغط على الروابط المستعجلة أو المشبوهة، وافحصها أولاً بأداة «محلل روابط التصيد».',
        'فعّل التحقق بخطوتين (2FA) واستخدم كلمة مرور مختلفة لكل حساب.'
      ],
      whoIsAffected:
        'أي مستخدم للإنترنت أو الهاتف، سواء أفراداً أو طلاباً أو موظفي شركات ومؤسسات.'
    },
    en: {
      whatIsIt:
        'A social-engineering scam designed to trick people into revealing passwords, banking details, or private codes.',
      howItWorks:
        'Attackers send convincing fake emails, SMS, or links mimicking trusted brands to capture credentials on lookalike pages.',
      potentialHarm:
        'Account takeover, financial fraud, identity theft, or unauthorized access to workplace systems.',
      realLifeExample:
        'Like an urgent text claiming your bank account will close unless you sign in through a lookalike link.',
      howToProtect: [
        'Always verify the exact website address before entering credentials.',
        'Never rush on urgent links—inspect suspicious URLs with the Phishing URL Analyzer first.',
        'Enable Two-Factor Authentication (2FA) and use unique passwords.'
      ],
      whoIsAffected:
        'Everyday internet users, students, employees, and organizations.'
    }
  },
  Malware: {
    ar: {
      whatIsIt:
        'برامج أو تطبيقات ضارة صُمّمت للتسلل إلى الهاتف أو الحاسوب بغرض التجسس أو السرقة أو التخريب دون علم صاحب الجهاز.',
      howItWorks:
        'تصل عادةً عبر تحميل تطبيقات من خارج المتجر الرسمي، أو فتح مرفقات مشبوهة، أو استغلال برامج قديمة غير محدّثة.',
      potentialHarm:
        'سرقة الصور والرسائل وكلمات المرور، بطء الجهاز، تتبع الموقع، أو التحكم بالجهاز عن بُعد.',
      realLifeExample:
        'مثل تحميل تطبيق «تعديل صور مجاني» من رابط عشوائي، فيعمل بالخفاء لقراءة رسائلك دون أن تشعر.',
      howToProtect: [
        'لا تثبّت تطبيقات إلا من المتاجر الرسمية (Google Play / App Store).',
        'حدّث نظام التشغيل وبرامجك دائماً وتجنّب فتح المرفقات من مجهولين.',
        'راجع صلاحيات التطبيقات باستمرار وافحص الملفات المشبوهة قبل فتحها.'
      ],
      whoIsAffected:
        'مستخدمو الهواتف الذكية والحواسيب الشخصية والشبكات المؤسسية.'
    },
    en: {
      whatIsIt:
        'Harmful software designed to secretly infect a phone or computer to steal data, spy on users, or damage systems.',
      howItWorks:
        'Typically spreads through untrusted downloads, sideloaded apps, malicious attachments, or unpatched software.',
      potentialHarm:
        'Stolen passwords and messages, covert tracking, degraded performance, or remote device control.',
      realLifeExample:
        'Like installing a free utility app from an unofficial site that silently reads your private messages in the background.',
      howToProtect: [
        'Install apps only from official stores (Google Play / App Store).',
        'Keep operating systems updated and avoid unknown file attachments.',
        'Audit app permissions regularly and verify suspicious file hashes.'
      ],
      whoIsAffected:
        'Smartphone users, personal computer owners, and enterprise networks.'
    }
  },
  Ransomware: {
    ar: {
      whatIsIt:
        'نوع خطير من البرمجيات الخبيثة يقوم بتشفير وقفل ملفات الجهاز أو المؤسسة، ثم يطالب بدفع فدية مالية مقابل فك القفل.',
      howItWorks:
        'يدخل عبر رابط تصيد أو ثغرة غير محدّثة، ثم يبدأ بتشفير المستندات والصور وقواعد البيانات بسرعة ليمنع الوصول إليها.',
      potentialHarm:
        'فقدان الملفات المهمة، توقف عمل المؤسسات والأنظمة، واحتمال تسريب البيانات الخاصة للضغط على الضحية.',
      realLifeExample:
        'كأن يدخل سارق إلى مكتبك ويضع كل ملفاتك داخل خزنة مقفلة بكلمة سر لا يعرفها إلا هو، ثم يطلب مالاً لفتحها.',
      howToProtect: [
        'احتفظ بنسخ احتياطية دورية لملفاتك المهمة على قرص خارجي منفصل عن الإنترنت.',
        'حدّث الأنظمة والبرامج فوراً لإغلاق الثغرات المستغلّة.',
        'لا تفتح مرفقات أو روابط غير موثوقة وفعّل حماية مكافحة الفيروسات.'
      ],
      whoIsAffected:
        'الأفراد، الجامعات، المستشفيات، الشركات، والجهات التي تمتلك بيانات حيوية.'
    },
    en: {
      whatIsIt:
        'A severe type of malware that locks and encrypts files, demanding ransom payment to restore access.',
      howItWorks:
        'Enters via phishing attachments or unpatched vulnerabilities, then rapidly encrypts documents and databases.',
      potentialHarm:
        'Loss of critical files, operational downtime, financial extortion, and potential data leaks.',
      realLifeExample:
        'Like an intruder locking all your office records inside a safe only they have the code to, then demanding payment.',
      howToProtect: [
        'Maintain regular offline backups of important files.',
        'Apply urgent security updates promptly.',
        'Avoid untrusted attachments and maintain endpoint security controls.'
      ],
      whoIsAffected:
        'Individuals, universities, hospitals, businesses, and public institutions.'
    }
  },
  'Brute Force': {
    ar: {
      whatIsIt:
        'هجوم يجرّب فيه المهاجم آلاف كلمات المرور تلقائياً وبسرعة عالية حتى يصيب كلمة المرور الصحيحة ويدخل الحساب.',
      howItWorks:
        'تستخدم برامج آلية قوائم بكلمات المرور الشائعة والمسرّبة وتجرّبها بشكل متواصل على شاشات تسجيل الدخول.',
      potentialHarm:
        'اختراق الحسابات ذات كلمات المرور الضعيفة أو المكررة، والوصول إلى البريد أو الخوادم.',
      realLifeExample:
        'مثل شخص يقف أمام قفل أرقام ويجرّب كل التركيبات السهلة مثل 1234 و0000 وتاريخ ميلادك حتى يفتحه.',
      howToProtect: [
        'استخدم كلمات مرور طويلة وفريدة (12 حرفاً فأكثر) ولا تكررها بين الحسابات.',
        'فعّل التحقق بخطوتين (2FA) حتى لا تنفع كلمة المرور وحدها.',
        'تفعيل قفل المحاولات المتكررة (Rate Limiting) على الخوادم ولوحات الدخول.'
      ],
      whoIsAffected:
        'أي مستخدم يضع كلمة مرور قصيرة أو شائعة، والجهات التي تترك خوادم الدخول مفتوحة للإنترنت.'
    },
    en: {
      whatIsIt:
        'An automated attack that rapidly guesses thousands of passwords until it finds the right one.',
      howItWorks:
        'Bots test huge lists of common or previously leaked passwords against login screens.',
      potentialHarm:
        'Compromised accounts with weak or reused passwords and unauthorized server access.',
      realLifeExample:
        'Like someone trying every common combination—1234, 0000, birthdays—on a padlock until it clicks open.',
      howToProtect: [
        'Use long, unique passwords (12+ characters) for every account.',
        'Enable Two-Factor Authentication (2FA).',
        'Enforce login rate limiting and account lockout policies on servers.'
      ],
      whoIsAffected:
        'Users with weak/reused passwords and internet-exposed login portals.'
    }
  },
  'Data Breach': {
    ar: {
      whatIsIt:
        'حادثة يتم فيها كشف أو سرقة معلومات حساسة (مثل أسماء المستخدمين، البريد، كلمات المرور، أو سجلات خاصة) بشكل غير مصرّح به.',
      howItWorks:
        'يحدث بسبب اختراق خادم، ثغرة في قاعدة بيانات، خطأ في إعدادات التخزين، أو سرقة بيانات دخول موظف.',
      potentialHarm:
        'استغلال البيانات المسرّبة في محاولات تصيد موجهة، ابتزاز، أو تجربة نفس كلمات المرور على حسابات أخرى.',
      realLifeExample:
        'مثل تسريب دفتر عناوين وهواتف وأرقام سرية من مؤسسة ما ووقوعه بيد محتالين.',
      howToProtect: [
        'غيّر كلمة مرورك فوراً في أي خدمة تتعرض لتسريب، وتأكد من عدم تكرارها في مواقع أخرى.',
        'افحص كلمات مرورك بأداة «مختبر أمان كلمات المرور» للتحقق من التسريبات بأمان.',
        'فعّل تنبيهات الدخول والتحقق بخطوتين.'
      ],
      whoIsAffected:
        'عملاء ومستخدمو الجهات التي تعرضت للتسريب، والمؤسسات المالكة للبيانات.'
    },
    en: {
      whatIsIt:
        'An incident where private or sensitive information is exposed or stolen without authorization.',
      howItWorks:
        'Occurs via compromised servers, misconfigured cloud storage, database flaws, or stolen staff credentials.',
      potentialHarm:
        'Targeted phishing scams, identity theft, and credential-stuffing attacks across other accounts.',
      realLifeExample:
        'Like a company’s confidential customer ledger being copied and handed to scammers.',
      howToProtect: [
        'Change passwords immediately on affected services and never reuse them.',
        'Check password exposure safely with the Password Security Lab (k-Anonymity).',
        'Enable login alerts and Two-Factor Authentication.'
      ],
      whoIsAffected:
        'Registered users, customers, and organizations storing personal data.'
    }
  },
  'Malicious IP': {
    ar: {
      whatIsIt:
        'عنوان إنترنت (IP) أبلغت عنه عدة أنظمة أمنية عالمية بسبب صدور نشاط مشبوه أو ضار منه (مثل فحص عشوائي أو محاولات اختراق).',
      howItWorks:
        'غالباً ما يكون هذا العنوان خادماً مخترقاً أو جهازاً مصاباً ببرمجية خبيثة يُستغل لإرسال طلبات مؤذية عبر الإنترنت — ووجود العنوان ضمن دولة معينة يعني موقعه الشبكي فقط ولا يعني أن الهجوم يستهدف تلك الدولة.',
      potentialHarm:
        'قد يتسبب بمحاولات دخول غير مصرّح بها أو إرسال رسائل مزعجة أو استكشاف الثغرات في المواقع والخوادم.',
      realLifeExample:
        'مثل رقم هاتف أبلغ عنه عشرات الأشخاص بأنه يُجري مكالمات احتيالية متكررة، فتضعه شركات الاتصالات في قائمة الحذر.',
      howToProtect: [
        'على مديري الشبكات مراجعة السجلات وحظر العناوين المتكررة الإبلاغ عند رصد نشاط مؤذٍ منها.',
        'تأمين الأجهزة والراوترات وتحديثها حتى لا تُستغل كجزء من شبكات ضارة.',
        'تفعيل جدار الحماية ومراقبة محاولات الدخول الفاشلة.'
      ],
      whoIsAffected:
        'مديرو الخوادم والشبكات، كما قد يكون صاحب الجهاز الذي يحمل هذا العنوان نفسه ضحية لاختراق دون علمه.'
    },
    en: {
      whatIsIt:
        'An internet address (IP) reported by multiple security sensors for emitting abusive or suspicious traffic.',
      howItWorks:
        'Often represents a compromised server or infected device sending automated scans or attack traffic. Its country indicates network origin only—not the target.',
      potentialHarm:
        'Automated login attempts, spam, port scanning, or probing for vulnerable services.',
      realLifeExample:
        'Like a phone number flagged by dozens of people for repeated scam calls, prompting caution or blocking.',
      howToProtect: [
        'Network admins should review logs and block persistently abusive IPs if observed attacking their infrastructure.',
        'Keep routers and devices patched so they cannot be hijacked into botnets.',
        'Maintain firewalls and monitor failed login bursts.'
      ],
      whoIsAffected:
        'Server and network operators—and sometimes the IP owner whose own device was compromised.'
    }
  },
  DDoS: {
    ar: {
      whatIsIt:
        'هجوم يغرق موقعاً أو خادماً بملايين الطلبات الوهمية في نفس اللحظة حتى يبطؤ بشدة أو يتوقف عن العمل.',
      howItWorks:
        'يستخدم المهاجم آلاف الأجهزة المصابة حول العالم لترسل طلبات متزامنة للهدف فيعجز عن خدمة الزوار الحقيقيين.',
      potentialHarm:
        'توقف المواقع والخدمات الرقمية مؤقتاً وتعطيل الأعمال، لكنه عادةً لا يسرق البيانات بمفرده.',
      realLifeExample:
        'كأن يتجمهر آلاف الأشخاص عمداً عند باب متجر صغير فيمنعون الزبائن الحقيقيين من الدخول.',
      howToProtect: [
        'استخدام خدمات الحماية وتوزيع الحمل (مثل Cloudflare أو جدران الحماية السحابية).',
        'تحديد معدل الطلبات (Rate Limiting) على واجهات الخادم.',
        'تأمين أجهزة الشبكة المنزلية والمؤسسية حتى لا تُستغل في مثل هذه الهجمات.'
      ],
      whoIsAffected:
        'المواقع الخدمية، المنصات التعليمية، المصارف، والشركات المعتمدة على الإنترنت.'
    },
    en: {
      whatIsIt:
        'An attack that floods a website or server with massive fake traffic so genuine visitors cannot use it.',
      howItWorks:
        'Thousands of hijacked devices send simultaneous requests to overwhelm the target’s bandwidth or resources.',
      potentialHarm:
        'Temporary service outages and slowdowns (typically availability impact rather than direct data theft).',
      realLifeExample:
        'Like thousands of people intentionally crowding a small shop entrance so real customers cannot enter.',
      howToProtect: [
        'Use DDoS mitigation and CDN protection layers.',
        'Apply server-side rate limiting and traffic filtering.',
        'Secure connected devices so they cannot be enlisted in botnets.'
      ],
      whoIsAffected:
        'Online services, universities, financial portals, and public websites.'
    }
  },
  'APT / Intrusion': {
    ar: {
      whatIsIt:
        'تسلل إلكتروني منظم ومستمر يستهدف جهات محددة بهدوء بهدف التجسس أو جمع المعلومات لفترة طويلة.',
      howItWorks:
        'تبدأ العملية عادةً برسالة تصيد مدروسة أو استغلال ثغرة غير محدّثة، ثم يحاول المهاجم البقاء متخفياً داخل الشبكة.',
      potentialHarm:
        'سرقة مستندات حساسة، مراقبة الاتصالات الداخلية، أو تعطيل الأنظمة الحيوية.',
      realLifeExample:
        'مثل متسلل يدخل مؤسسة بهوية مزيفة ويبقى يراقب المكاتب بهدوء لفترة طويلة دون إثارة ضجة.',
      howToProtect: [
        'تحديث جميع الأنظمة وتطبيق المصادقة الثنائية في كل الحسابات.',
        'توعية الموظفين بعدم فتح الروابط والمرفقات المجهولة.',
        'مراقبة الشبكة وسجلات الدخول بشكل مستمر لاكتشاف أي نشاط غريب مبكراً.'
      ],
      whoIsAffected:
        'المؤسسات الحكومية، قطاعات الطاقة والاتصالات، الجامعات، والشركات الكبرى.'
    },
    en: {
      whatIsIt:
        'A stealthy, organized intrusion aimed at maintaining long-term unauthorized access to collect sensitive data.',
      howItWorks:
        'Usually starts with targeted spear-phishing or an unpatched flaw, followed by quiet persistence inside a network.',
      potentialHarm:
        'Theft of sensitive documents, espionage, or disruption of critical operations.',
      realLifeExample:
        'Like an intruder entering a facility with a forged badge and silently observing offices over months.',
      howToProtect: [
        'Patch systems promptly and enforce MFA everywhere.',
        'Train staff to spot targeted phishing lures.',
        'Monitor logs and network behavior continuously for early anomalies.'
      ],
      whoIsAffected:
        'Government agencies, energy/telecom infrastructure, universities, and large enterprises.'
    }
  },
  'Exploited Vulnerability': {
    ar: {
      whatIsIt:
        'ثغرة أو نقطة ضعف أمنية حقيقية في برنامج أو جهاز، وتأكد رسمياً أن مهاجمين يستغلونها فعلياً على الإنترنت.',
      howItWorks:
        'يكتشف المهاجمون خطأً برمجياً في منتج معين ويبادرون لاستغلاله قبل أن يقوم أصحاب الأجهزة بتثبيت التحديث الأمني.',
      potentialHarm:
        'قد يؤدي استغلال الثغرة إلى اختراق الجهاز أو الخادم المصاب أو سرقة بياناته أو تعطيل عمله.',
      realLifeExample:
        'مثل عيب مصنعي في قفل باب أعلنت الشركة عنه وأصدرت بديلاً مجانياً له، لكن اللصوص يستغلون الأبواب التي لم تُبدَّل أقفالها بعد.',
      howToProtect: [
        'تثبيت التحديث الرسمي الصادر من الشركة المصنّعة بأسرع وقت ممكن.',
        'التحقق مما إذا كنت أنت أو مؤسستك تستخدمون المنتج المذكور في التقرير.',
        'تفعيل التحديثات التلقائية ومراقبة النشرات الأمنية الرسمية.'
      ],
      whoIsAffected:
        'الجهات والأفراد الذين يستخدمون الإصدارات القديمة غير المحدّثة من البرنامج أو الجهاز المذكور في التحذير.'
    },
    en: {
      whatIsIt:
        'A confirmed software or hardware security weakness that attackers are actively exploiting in the wild.',
      howItWorks:
        'Attackers target known flaws in unpatched installations before owners apply vendor security fixes.',
      potentialHarm:
        'System compromise, unauthorized data access, or service disruption on unpatched devices.',
      realLifeExample:
        'Like a recalled door lock with a known flaw—burglars target homes that have not installed the free replacement yet.',
      howToProtect: [
        'Apply the official vendor security patch as soon as possible.',
        'Verify whether your devices or organization use the affected product.',
        'Enable automatic security updates where feasible.'
      ],
      whoIsAffected:
        'Organizations and individuals running unpatched versions of the named product.'
    }
  },
  'Suspicious Activity': {
    ar: {
      whatIsIt:
        'نشاط رقمي غير معتاد رصدته مصادر استخبارات التهديدات وقد يشير إلى محاولة استكشاف أو استهداف مبكر.',
      howItWorks:
        'تجمع المصادر الأمنية إشارات متكررة (مثل عناوين أو نطاقات أو سلوك مشبوه) وتنشرها للتحقق والوقاية المبكرة.',
      potentialHarm:
        'قد يكون مقدّمة لمحاولة اختراق أو تصيد إذا لم يُفحص ويُتعامل معه بحذر.',
      realLifeExample:
        'مثل ملاحظة شخص غريب يمر ويفحص نوافذ مبنى عدة مرات — قد لا يكون اقتحاماً مؤكداً بعد، لكنه يستدعي الانتباه.',
      howToProtect: [
        'تجنّب التفاعل مع المؤشرات أو الروابط المشبوهة المذكورة.',
        'مراجعة سجلات الأمان وتحديث برامج الحماية.',
        'متابعة المصدر الرسمي للتأكد من أي مستجدات مؤكدة.'
      ],
      whoIsAffected:
        'فرق تقنية المعلومات والمستخدمون الذين قد يصادفون هذه المؤشرات في شبكاتهم.'
    },
    en: {
      whatIsIt:
        'Unusual digital behavior flagged by threat intelligence sources that warrants caution and verification.',
      howItWorks:
        'Security feeds record repeated anomalous signals (IPs, domains, or probing) to provide early warning.',
      potentialHarm:
        'Can precede active intrusion or phishing attempts if ignored.',
      realLifeExample:
        'Like noticing someone repeatedly checking doors around a building—not a confirmed break-in, but a clear reason to stay alert.',
      howToProtect: [
        'Avoid interacting with flagged links or indicators.',
        'Review security logs and keep defenses updated.',
        'Monitor the official reference for confirmed updates.'
      ],
      whoIsAffected:
        'IT teams and users who encounter the flagged indicators.'
    }
  }
};

export function getBeginnerThreatGuide(threatType, lang = 'ar') {
  const key = String(threatType || '').trim();
  const normalized = key === 'Brute Force / Scanning' ? 'Brute Force' : key;
  const entry = BEGINNER_GUIDES[normalized] || BEGINNER_GUIDES['Suspicious Activity'];
  return lang === 'ar' ? entry.ar : entry.en;
}
