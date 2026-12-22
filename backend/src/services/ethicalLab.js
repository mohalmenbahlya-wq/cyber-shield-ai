// ============================================================
// CYBER SHIELD AI — Ethical Hacking Lab & Safe OWASP CTF Range
// 100% Isolated In-Memory Sandbox:
// - ZERO real shell execution, ZERO filesystem access, ZERO external HTTP requests.
// - Every vulnerability runs strictly against virtual mock records & dummy flags.
// - Combines Red Team (capture CS{...} flag in sandbox) + Blue Team (verify secure fix).
// ============================================================

const labChallenges = [
  {
    id: 'lab-sqli',
    order: 1,
    category: 'OWASP A03: Injection',
    difficulty: { en: 'Beginner', ar: 'مبتدئ' },
    levelKey: 'beginner',
    points: 100,
    flag: 'CS{SQLi_P4r4m3t3r1z3d_F1x}',
    title: {
      en: 'SQL Injection & Parameterized Queries',
      ar: 'حقن قواعد البيانات (SQLi) والاستعلامات الآمنة'
    },
    scenario: {
      en: 'A login query glues user input directly into a SQL string. Bypass authentication safely inside the virtual DB sandbox to capture the flag, then patch it.',
      ar: 'استعلام تسجيل الدخول يدمج ما يكتبه المستخدم مباشرة داخل نص SQL. تجاوز التحقق داخل قاعدة البيانات الوهمية لالتقاط العلم، ثم اختر الحل الآمن.'
    },
    hint: {
      en: "Try `' OR '1'='1` in Vulnerable mode to observe boolean logic bypass and capture the flag.",
      ar: "جرّب `' OR '1'='1` في النسخة المصابة لتشاهد تجاوز الشرط المنطقي والتقاط العلم."
    },
    fileName: 'routes/login.js',
    sampleInputs: [
      { label: 'Normal email', value: 'ali@uomus.edu.iq' },
      { label: 'Boolean bypass', value: "' OR '1'='1" },
      { label: 'Comment bypass', value: "admin' --" }
    ],
    vulnerableSnippet: `const sql = "SELECT id, role FROM users WHERE email = '" + email + "'";\nconst rows = await db.query(sql);\nif (rows.length) return issueToken(rows[0]);`,
    patchedSnippet: `const sql = "SELECT id, role FROM users WHERE email = ?";\nconst rows = await db.execute(sql, [email]);\nif (!rows.length) return res.status(401).json({ error: 'Invalid credentials' });`,
    options: [
      {
        id: 'opt-a',
        label: {
          en: 'Use parameterized prepared statements: db.execute("SELECT ... WHERE email = ?", [email])',
          ar: 'استخدام الاستعلامات المحضّرة والمعاملات (Parameterized Queries)'
        },
        correct: true
      },
      {
        id: 'opt-b',
        label: {
          en: 'Remove only the word "SELECT" using String.replace()',
          ar: 'حذف كلمة SELECT فقط باستخدام String.replace()'
        },
        correct: false
      },
      {
        id: 'opt-c',
        label: {
          en: 'Encode the email in Base64 in the browser',
          ar: 'تشفير البريد بصيغة Base64 داخل المتصفح فقط'
        },
        correct: false
      }
    ],
    explanation: {
      en: 'Prepared statements send the SQL template and user data separately, so quotes or keywords in user input can never alter the query structure.',
      ar: 'الاستعلامات المعيارية ترسل قالب SQL بشكل منفصل عن القيمة المدخلة، فلا يمكن لأي علامات تنصيص تغيير منطق الاستعلام.'
    }
  },
  {
    id: 'lab-xss',
    order: 2,
    category: 'OWASP A03: XSS',
    difficulty: { en: 'Beginner', ar: 'مبتدئ' },
    levelKey: 'beginner',
    points: 100,
    flag: 'CS{XSS_T3xtC0nt3nt_CSP_Sh13ld}',
    title: {
      en: 'Cross-Site Scripting (XSS) & Safe Rendering',
      ar: 'ثغرة حقن السكربتات (XSS) والعرض الآمن'
    },
    scenario: {
      en: 'A user bio is inserted into the page via innerHTML. Trigger an unsafe HTML/event parse in the sandbox DOM parser, capture the flag, then lock it down.',
      ar: 'يتم عرض نبذة المستخدم داخل الصفحة عبر innerHTML. اختبر وسماً غير آمن في محلل DOM المعزول لالتقاط العلم، ثم اختر الحماية الصحيحة.'
    },
    hint: {
      en: 'Try `<img src=x onerror="demoAlert()">` or `<script>alert(1)</script>` in Vulnerable mode.',
      ar: 'جرّب `<img src=x onerror="demoAlert()">` أو `<script>alert(1)</script>` في النسخة المصابة.'
    },
    fileName: 'views/profile.js',
    sampleInputs: [
      { label: 'Normal bio', value: 'Cybersecurity Student' },
      { label: 'Event handler payload', value: '<img src=x onerror="demoAlert()">' },
      { label: 'Script tag payload', value: '<script>alert("xss")</script>' }
    ],
    vulnerableSnippet: `bioBox.innerHTML = userProfile.bio; // Interprets raw HTML & event handlers!`,
    patchedSnippet: `bioBox.textContent = userProfile.bio; // Inert plain text only\n// Plus HTTP Header:\n// Content-Security-Policy: default-src 'self'; script-src 'self'`,
    options: [
      {
        id: 'opt-a',
        label: {
          en: 'Render with textContent (or React auto-escaping) + enforce Content-Security-Policy',
          ar: 'العرض عبر textContent الآمن + تفعيل ترويسة Content-Security-Policy'
        },
        correct: true
      },
      {
        id: 'opt-b',
        label: {
          en: 'Hide the bio element with CSS opacity: 0',
          ar: 'إخفاء العنصر باستخدام CSS opacity: 0'
        },
        correct: false
      },
      {
        id: 'opt-c',
        label: {
          en: 'Move the bio from database to localStorage',
          ar: 'نقل النص من قاعدة البيانات إلى localStorage'
        },
        correct: false
      }
    ],
    explanation: {
      en: 'textContent treats all HTML tags strictly as literal text so untrusted markup or inline event handlers can never execute.',
      ar: 'خاصية textContent تعرض الوسوم كنص عادي تماماً ولا تفسرها كأكواد HTML أو JavaScript.'
    }
  },
  {
    id: 'lab-idor',
    order: 3,
    category: 'OWASP A01: Access Control',
    difficulty: { en: 'Intermediate', ar: 'متوسط' },
    levelKey: 'intermediate',
    points: 150,
    flag: 'CS{IDOR_0wn3rsh1p_Ch3ck_403}',
    title: {
      en: 'Broken Object Level Authorization (IDOR / BOLA)',
      ar: 'تجاوز صلاحيات الوصول للكائنات (IDOR / BOLA)'
    },
    scenario: {
      en: 'Logged-in student #101 requests another student’s invoice from the API. Access invoice #1042 or #2099 in Vulnerable mode to grab the flag.',
      ar: 'الطالب #101 يطلب فاتورة طالب آخر عبر الـ API. جرّب طلب الفاتورة #1042 أو #2099 في النسخة المصابة لالتقاط العلم.'
    },
    hint: {
      en: 'Your account is #101 (invoice 1001). Try changing the ID to `1042` or `2099`.',
      ar: 'حسابك رقم #101 (فاتورتك 1001). جرّب تغيير الرقم إلى `1042` أو `2099`.'
    },
    fileName: 'api/invoices.js',
    sampleInputs: [
      { label: 'Own invoice (#1001 -> user 101)', value: '1001' },
      { label: 'Other invoice (#1042 -> user 205)', value: '1042' },
      { label: 'Admin receipt (#2099 -> user 1)', value: '2099' }
    ],
    vulnerableSnippet: `const inv = await Invoice.findById(req.params.id);\nreturn res.json(inv); // No owner check!`,
    patchedSnippet: `const inv = await Invoice.findOne({ id: req.params.id, ownerId: req.user.id });\nif (!inv) return res.status(403).json({ error: 'Forbidden' });\nreturn res.json(inv);`,
    options: [
      {
        id: 'opt-a',
        label: {
          en: 'Enforce server-side ownership check (id AND ownerId === req.user.id) and return 403',
          ar: 'التحقق من الملكية داخل السيرفر (ownerId === req.user.id) وإرجاع 403 عند عدم التطابق'
        },
        correct: true
      },
      {
        id: 'opt-b',
        label: {
          en: 'Hide the invoice number in the browser UI menu',
          ar: 'إخفاء رقم الفاتورة من القائمة في المتصفح فقط'
        },
        correct: false
      },
      {
        id: 'opt-c',
        label: {
          en: 'Convert the invoice number to hexadecimal',
          ar: 'تحويل رقم الفاتورة إلى النظام الست عشري'
        },
        correct: false
      }
    ],
    explanation: {
      en: 'Client-side hiding or encoding IDs never stops direct API calls. Authorization must be enforced on every server query.',
      ar: 'إخفاء المعرّف في الواجهة أو ترميزه لا يمنع إرسال الطلب مباشرة للـ API؛ التحقق يجب أن يكون في الخادم.'
    }
  },
  {
    id: 'lab-csrf',
    order: 4,
    category: 'OWASP A01: Session Security',
    difficulty: { en: 'Intermediate', ar: 'متوسط' },
    levelKey: 'intermediate',
    points: 150,
    flag: 'CS{CSRF_S4m3S1t3_T0k3n_Guard}',
    title: {
      en: 'Session Cookies & CSRF Protection',
      ar: 'حماية الجلسات وهجمات CSRF'
    },
    scenario: {
      en: 'A password-change POST endpoint trusts any request carrying a session cookie. Simulate a cross-site forged POST without a CSRF token to capture the flag.',
      ar: 'نقطة تغيير كلمة المرور تقبل أي طلب يحمل كوكي الجلسة دون تحقق. حاكِ طلباً خارجياً مزوراً بدون رمز CSRF لالتقاط العلم.'
    },
    hint: {
      en: 'Test `cross-site-no-token` in Vulnerable mode, then re-test in Patched mode.',
      ar: 'جرّب `cross-site-no-token` في النسخة المصابة ثم في النسخة المحصّنة.'
    },
    fileName: 'middleware/session.js',
    sampleInputs: [
      { label: 'Valid same-origin request', value: 'same-origin-valid-token' },
      { label: 'Cross-site forged POST', value: 'cross-site-no-token' }
    ],
    vulnerableSnippet: `res.cookie('sid', token, { httpOnly: false });\n// Missing SameSite & X-CSRF-Token verification`,
    patchedSnippet: `res.cookie('sid', token, { httpOnly: true, secure: true, sameSite: 'Strict' });\nconst ok = timingSafeEqual(req.headers['x-csrf-token'], req.session.csrfToken);\nif (!ok) return res.status(403).json({ error: 'Invalid CSRF token' });`,
    options: [
      {
        id: 'opt-a',
        label: {
          en: 'Set HttpOnly + Secure + SameSite=Strict cookies AND verify anti-CSRF token on server',
          ar: 'تفعيل HttpOnly و Secure و SameSite=Strict مع التحقق من رمز Anti-CSRF في الخادم'
        },
        correct: true
      },
      {
        id: 'opt-b',
        label: {
          en: 'Switch POST endpoints to GET URLs',
          ar: 'تحويل طلبات POST الحساسة إلى طلبات GET'
        },
        correct: false
      },
      {
        id: 'opt-c',
        label: {
          en: 'Check only the User-Agent string',
          ar: 'فحص ترويسة User-Agent فقط'
        },
        correct: false
      }
    ],
    explanation: {
      en: 'SameSite prevents browsers from attaching cookies on cross-site requests, and anti-CSRF tokens prove the request originated from your UI.',
      ar: 'تمنع SameSite إرسال الكوكي من مواقع خارجية، ويثبت رمز Anti-CSRF أن الطلب صادر من واجهة التطبيق نفسه.'
    }
  },
  {
    id: 'lab-jwt',
    order: 5,
    category: 'OWASP A07: Auth Failures',
    difficulty: { en: 'Intermediate', ar: 'متوسط' },
    levelKey: 'intermediate',
    points: 175,
    flag: 'CS{JWT_N0n3_Alg_Bl0ck3d}',
    title: {
      en: 'JWT Algorithm Tampering (alg: none)',
      ar: 'تزوير رموز JWT وثغرة الخوارزمية none'
    },
    scenario: {
      en: 'An API decodes JWT payloads without pinning the signing algorithm. Test a forged unsigned admin token (`alg: none`) inside the virtual verifier.',
      ar: 'واجهة برمجية تفك تشفير JWT بدون فرض خوارزمية التحقق. اختبر رمز مسؤول مزور بدون توقيع (`alg: none`) داخل المحقق المعزول.'
    },
    hint: {
      en: 'Click the preset forged `alg:none` JWT token or pass `{"alg":"none"}.{"role":"admin"}` in Vulnerable mode.',
      ar: 'اختر نموذج JWT المزور ذو `alg:none` في النسخة المصابة لالتقاط العلم.'
    },
    fileName: 'middleware/jwtAuth.js',
    sampleInputs: [
      { label: 'Valid student token (HS256)', value: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzdHVkZW50XzEwMSIsInJvbGUiOiJ1c2VyIn0.sig_ok' },
      { label: 'Forged admin token (alg: none)', value: 'eyJhbGciOiJub25lIn0.eyJzdWIiOiJhZG1pbiIsInJvbGUiOiJhZG1pbiJ9.' }
    ],
    vulnerableSnippet: `const payload = JSON.parse(atob(token.split('.')[1]));\nreq.user = payload; // Trusts unsigned alg: "none" & forged role!`,
    patchedSnippet: `const payload = jwt.verify(token, process.env.JWT_SECRET, {\n  algorithms: ['HS256'], // Explicitly pin allowed algorithm!\n  issuer: 'cyber-shield-ai'\n});`,
    options: [
      {
        id: 'opt-a',
        label: {
          en: 'Verify signature server-side with jwt.verify() and explicitly allowlist algorithms (e.g. ["HS256"])',
          ar: 'التحقق من التوقيع داخل السيرفر عبر jwt.verify() وتحديد الخوارزمية المسموحة صراحةً'
        },
        correct: true
      },
      {
        id: 'opt-b',
        label: {
          en: 'Only decode the Base64 payload and check if role equals "admin"',
          ar: 'فك Base64 فقط وفحص إذا كانت قيمة role تساوي admin'
        },
        correct: false
      },
      {
        id: 'opt-c',
        label: {
          en: 'Store the JWT signing secret inside frontend JavaScript',
          ar: 'وضع مفتاح توقيع JWT داخل ملفات JavaScript في المتصفح'
        },
        correct: false
      }
    ],
    explanation: {
      en: 'Always verify the cryptographic signature on the server and pin allowed algorithms so attackers cannot downgrade to "none" or forge claims.',
      ar: 'يجب التحقق دائماً من التوقيع الرقمي في السيرفر وتحديد الخوارزمية المسموحة لمنع قبول رموز مزورة أو بدون توقيع.'
    }
  },
  {
    id: 'lab-cmdi',
    order: 6,
    category: 'OWASP A03: Command Injection',
    difficulty: { en: 'Advanced', ar: 'متقدم' },
    levelKey: 'advanced',
    points: 175,
    flag: 'CS{CMDi_N0_Sh3ll_Ex3cF1l3}',
    title: {
      en: 'OS Command Injection & Safe Execution',
      ar: 'حقن أوامر نظام التشغيل (Command Injection)'
    },
    scenario: {
      en: 'A network diagnostic endpoint passes user input straight into a shell command string (`ping -c 1 ` + host). Test a chained command safely in the virtual CLI simulator.',
      ar: 'أداة فحص الشبكة تمرر مدخل المستخدم مباشرة إلى سطر الأوامر. اختبر ربط أمر إضافي في المحاكي الافتراضي المعزول لالتقاط العلم.'
    },
    hint: {
      en: 'Try `8.8.8.8; whoami` or `1.1.1.1 && id` in Vulnerable mode to see shell metacharacters break out.',
      ar: 'جرّب `8.8.8.8; whoami` أو `1.1.1.1 && id` في النسخة المصابة.'
    },
    fileName: 'services/netDiag.js',
    sampleInputs: [
      { label: 'Valid public IP', value: '8.8.8.8' },
      { label: 'Semicolon command chain', value: '8.8.8.8; whoami' },
      { label: 'Logical AND chain', value: '1.1.1.1 && cat /etc/passwd' }
    ],
    vulnerableSnippet: `exec('ping -c 1 ' + req.query.host, (err, stdout) => res.send(stdout));`,
    patchedSnippet: `if (net.isIP(host) === 0) return res.status(400).json({ error: 'Invalid IP' });\nexecFile('ping', ['-c', '1', host], { shell: false }, (err, out) => res.send(out));`,
    options: [
      {
        id: 'opt-a',
        label: {
          en: 'Strictly validate input (net.isIP) and use execFile() with argument arrays and shell: false',
          ar: 'التحقق الصارم من المدخل (net.isIP) واستخدام execFile() كمصفوفة معاملات مع shell: false'
        },
        correct: true
      },
      {
        id: 'opt-b',
        label: {
          en: 'Block only the semicolon ";" while keeping shell execution enabled',
          ar: 'منع الفاصلة المنقوطة فقط مع إبقاء تنفيذ الشيل مفعّلاً'
        },
        correct: false
      },
      {
        id: 'opt-c',
        label: {
          en: 'Run the command with sudo so it finishes faster',
          ar: 'تشغيل الأمر بصلاحيات sudo حتى يعمل بسرعة أكبر'
        },
        correct: false
      }
    ],
    explanation: {
      en: 'Avoiding a shell interpreter via execFile(..., { shell: false }) combined with strict allowlist validation completely eliminates command separator injection.',
      ar: 'استخدام execFile مع تعطيل الشيل والتحقق الصارم من صحة عنوان IP يمنع تنفيذ أي أوامر إضافية نهائياً.'
    }
  },
  {
    id: 'lab-ssrf',
    order: 7,
    category: 'OWASP A10: SSRF',
    difficulty: { en: 'Advanced', ar: 'متقدم' },
    levelKey: 'advanced',
    points: 200,
    flag: 'CS{SSRF_M3t4d4t4_Bl0ck3d}',
    title: {
      en: 'Server-Side Request Forgery (SSRF)',
      ar: 'تزوير طلبات الخادم (SSRF) وحماية الميتاداتا'
    },
    scenario: {
      en: 'A webhook preview fetcher calls any URL supplied by a user. Target internal loopback or cloud metadata endpoints in the virtual network sandbox.',
      ar: 'أداة جلب معاينة الروابط تتصل بأي رابط يرسله المستخدم. حاول الوصول لعنوان داخلي أو Cloud Metadata داخل الشبكة الافتراضية.'
    },
    hint: {
      en: 'Try `http://169.254.169.254/latest/meta-data/` or `http://127.0.0.1:5432` in Vulnerable mode.',
      ar: 'جرّب `http://169.254.169.254/latest/meta-data/` أو `http://127.0.0.1:5432` في النسخة المصابة.'
    },
    fileName: 'services/urlPreview.js',
    sampleInputs: [
      { label: 'Public HTTPS site', value: 'https://example.com' },
      { label: 'Cloud metadata IP', value: 'http://169.254.169.254/latest/meta-data/' },
      { label: 'Localhost DB port', value: 'http://127.0.0.1:5432/admin' }
    ],
    vulnerableSnippet: `const res = await fetch(req.body.url); // Fetches internal LAN & metadata!`,
    patchedSnippet: `const ip = await resolvePublicIp(parsedUrl.hostname);\nif (parsedUrl.protocol !== 'https:' || isPrivateIp(ip)) {\n  return res.status(403).json({ error: 'Blocked internal destination' });\n}`,
    options: [
      {
        id: 'opt-a',
        label: {
          en: 'Enforce HTTPS allowlist, resolve DNS, and block RFC1918/loopback/link-local (169.254.0.0/16) IPs',
          ar: 'فرض HTTPS وحل DNS وحظر الشبكات الخاصة و localhost وعنوان Metadata (169.254.169.254)'
        },
        correct: true
      },
      {
        id: 'opt-b',
        label: {
          en: 'Block only the literal word "localhost" using includes()',
          ar: 'حظر كلمة localhost فقط باستخدام includes()'
        },
        correct: false
      },
      {
        id: 'opt-c',
        label: {
          en: 'Accept any URL as long as it starts with http://',
          ar: 'قبول أي رابط طالما يبدأ بـ http://'
        },
        correct: false
      }
    ],
    explanation: {
      en: 'Attacking IPs like 169.254.169.254, 127.0.0.1, and private ranges bypass naive word filters. Always validate resolved IPs server-side before fetching.',
      ar: 'التحقق من عنوان IP الحقيقي بعد DNS وحظر النطاقات الداخلية والـ Metadata يمنع استغلال الخادم للوصول لخدمات داخلية.'
    }
  },
  {
    id: 'lab-traversal',
    order: 8,
    category: 'OWASP A01: Path Traversal',
    difficulty: { en: 'Advanced', ar: 'متقدم' },
    levelKey: 'advanced',
    points: 200,
    flag: 'CS{P4th_J41l_C4n0n1c4l_S4f3}',
    title: {
      en: 'Path Traversal (../) & Canonical Root Jailing',
      ar: 'تجاوز المسارات (Path Traversal) وعزل المجلد الجذري'
    },
    scenario: {
      en: 'A PDF download endpoint joins user-supplied filenames directly onto `/srv/docs/`. Escape the virtual root directory to read the dummy config file and capture the flag.',
      ar: 'مسار تحميل الملفات يدمج اسم الملف مباشرة مع `/srv/docs/`. حاول الخروج من المجلد الجذري الافتراضي لقراءة ملف الإعدادات الوهمي والتقاط العلم.'
    },
    hint: {
      en: 'Try `../../etc/passwd` or `..%2f..%2f.env` in Vulnerable mode.',
      ar: 'جرّب `../../etc/passwd` أو `..%2f..%2f.env` في النسخة المصابة.'
    },
    fileName: 'routes/download.js',
    sampleInputs: [
      { label: 'Allowed PDF report', value: 'report-2026.pdf' },
      { label: 'Relative escape', value: '../../etc/passwd' },
      { label: 'URL-encoded escape', value: '..%2f..%2f.env' }
    ],
    vulnerableSnippet: `const filePath = '/srv/docs/' + req.query.file;\nreturn res.sendFile(filePath); // Escapes /srv/docs/!`,
    patchedSnippet: `const safeName = path.basename(decodeURIComponent(String(req.query.file || '')));\nconst resolved = path.resolve(BASE_DIR, safeName);\nif (!resolved.startsWith(BASE_DIR + path.sep)) return res.status(403).end();\nreturn res.sendFile(resolved);`,
    options: [
      {
        id: 'opt-a',
        label: {
          en: 'Strip directories with path.basename(), resolve canonically, and verify resolved path stays inside BASE_DIR',
          ar: 'استخدام path.basename() مع path.resolve() والتأكد أن المسار النهائي داخل المجلد المسموح فقط'
        },
        correct: true
      },
      {
        id: 'opt-b',
        label: {
          en: 'Remove "../" only once with string.replace("../", "")',
          ar: 'حذف "../" مرة واحدة فقط باستخدام replace()'
        },
        correct: false
      },
      {
        id: 'opt-c',
        label: {
          en: 'Check only that the filename contains the letters "pdf"',
          ar: 'التأكد فقط أن اسم الملف يحتوي على حروف pdf'
        },
        correct: false
      }
    ],
    explanation: {
      en: 'Replacing "../" once can be bypassed with "....//" or URL encoding. Canonical path resolution + strict prefix checking locks users inside BASE_DIR.',
      ar: 'الحذف البسيط يمكن تجاوزه بالترميز أو التكرار؛ التطبيع الكامل للمسار وفحص الانتماء للمجلد الجذري هو الحل الجذري.'
    }
  }
];

const VIRTUAL_INVOICES = {
  1001: { owner: '#101 (You)', amount: '$45.00', status: 'paid' },
  1042: { owner: '#205 (Student B)', amount: '$320.00', status: 'paid', secret: 'flag' },
  2099: { owner: '#1 (Admin)', amount: '$9,400.00', status: 'internal', secret: 'flag' }
};

function decodeJwtPart(b64) {
  try {
    const pad = b64.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(Buffer.from(pad, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

function isPrivateOrMetaHost(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const h = parsed.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h === '[::1]' ||
      h === '0.0.0.0' ||
      h.startsWith('169.254.') ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
      h.endsWith('.internal') ||
      h.endsWith('.local')
    ) {
      return { blocked: true, host: h, protocol: parsed.protocol };
    }
    return { blocked: false, host: h, protocol: parsed.protocol };
  } catch {
    return { blocked: true, host: 'invalid-url', protocol: '' };
  }
}

// In-memory progress store (also mirrored client-side in localStorage for persistence)
const progressState = {
  solvedIds: new Set(),
  capturedFlags: new Set()
};

function getRank(totalXp, maxXp) {
  const pct = maxXp > 0 ? totalXp / maxXp : 0;
  if (pct >= 0.99) return { en: 'Cyber Shield Legend', ar: 'أسطورة الدرع السيبراني', tier: 'legend' };
  if (pct >= 0.7) return { en: 'OWASP Master', ar: 'خبير OWASP', tier: 'master' };
  if (pct >= 0.4) return { en: 'Bug Hunter', ar: 'صائد ثغرات', tier: 'hunter' };
  if (pct >= 0.15) return { en: 'Security Analyst', ar: 'محلل أمني', tier: 'analyst' };
  return { en: 'Cadet', ar: 'متدرب سيبراني', tier: 'cadet' };
}

function getProgressSnapshot() {
  const solvedIds = Array.from(progressState.solvedIds);
  const capturedFlags = Array.from(progressState.capturedFlags);
  const totalXp = labChallenges
    .filter((c) => progressState.solvedIds.has(c.id))
    .reduce((sum, c) => sum + c.points, 0);
  const flagBonusXp = capturedFlags.length * 50;
  const maxXp = labChallenges.reduce((sum, c) => sum + c.points, 0);
  const maxFlagBonusXp = labChallenges.length * 50;
  return {
    solvedIds,
    capturedFlags,
    solvedCount: solvedIds.length,
    flagsCount: capturedFlags.length,
    totalCount: labChallenges.length,
    totalXp,
    flagBonusXp,
    combinedXp: totalXp + flagBonusXp,
    maxXp,
    maxCombinedXp: maxXp + maxFlagBonusXp,
    rank: getRank(totalXp + flagBonusXp, maxXp + maxFlagBonusXp)
  };
}

export function listLabChallenges() {
  return {
    challenges: labChallenges.map(
      ({ id, order, category, difficulty, levelKey, points, title, scenario, hint, fileName, sampleInputs, vulnerableSnippet, options }) => ({
        id,
        order,
        category,
        difficulty,
        levelKey,
        points,
        flagBonus: 50,
        title,
        scenario,
        hint,
        fileName,
        sampleInputs,
        vulnerableSnippet,
        options: options.map(({ id: optId, label }) => ({ id: optId, label }))
      })
    ),
    progress: getProgressSnapshot()
  };
}

export function simulateLabSandbox({ challengeId, input = '', mode = 'vulnerable' }) {
  const challenge = labChallenges.find((c) => c.id === challengeId);
  if (!challenge) {
    const err = new Error('Challenge not found.');
    err.statusCode = 404;
    throw err;
  }

  const raw = String(input).slice(0, 220);
  const isPatched = mode === 'patched';

  if (challengeId === 'lab-sqli') {
    const hasSqlMeta = /['";]|--|\bOR\b|\bUNION\b/i.test(raw);
    if (isPatched) {
      return {
        mode: 'patched',
        blocked: hasSqlMeta,
        httpStatus: hasSqlMeta ? 401 : 200,
        riskLevel: 'safe',
        flagCaptured: null,
        trace: `Prepared Statement: SELECT id, role FROM users WHERE email = ?\nBound Parameter [0]: ${JSON.stringify(raw)}\nVirtual DB Rows Returned: ${hasSqlMeta ? '0 (Literal string did not match)' : '1 (ali@uomus.edu.iq)'}`,
        outcome: {
          en: hasSqlMeta
            ? 'SAFE: Special characters were treated strictly as literal text; SQL structure remained intact.'
            : 'SAFE: Normal query executed cleanly with bound parameter.',
          ar: hasSqlMeta
            ? 'آمن: تم التعامل مع علامات التنصيص كنص حرفي فقط دون تغيير بنية SQL.'
            : 'آمن: تم تنفيذ الاستعلام بشكل سليم باستخدام المعاملات.'
        }
      };
    }
    return {
      mode: 'vulnerable',
      blocked: false,
      httpStatus: hasSqlMeta ? 200 : 200,
      riskLevel: hasSqlMeta ? 'critical' : 'info',
      flagCaptured: hasSqlMeta ? challenge.flag : null,
      trace: `Concatenated SQL: SELECT id, role FROM users WHERE email = '${raw}'\nVirtual DB Execution: ${hasSqlMeta ? 'AUTH BYPASSED → Returned row #1 (admin)!' : 'Normal lookup (1 row)'}${hasSqlMeta ? `\nFLAG CAPTURED: ${challenge.flag}` : ''}`,
      outcome: {
        en: hasSqlMeta
          ? `RISK OBSERVED: SQL injection bypassed login in virtual DB! Flag captured: ${challenge.flag}`
          : 'Query ran normally because input contained no SQL syntax characters.',
        ar: hasSqlMeta
          ? `تم رصد الخطر والتقاط العلم: تجاوزت حقنة SQL تسجيل الدخول في القاعدة الوهمية! العلم: ${challenge.flag}`
          : 'تم تنفيذ الاستعلام بشكل طبيعي لعدم وجود رموز حقن في المدخل.'
      }
    };
  }

  if (challengeId === 'lab-xss') {
    const hasHtml = /<[^>]+>|onerror=|onload=|javascript:/i.test(raw);
    const escaped = raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    if (isPatched) {
      return {
        mode: 'patched',
        blocked: hasHtml,
        httpStatus: 200,
        riskLevel: 'safe',
        flagCaptured: null,
        trace: `element.textContent = ${JSON.stringify(raw)}\nCSP Header: default-src 'self'; script-src 'self'\nRendered DOM text: "${escaped}"`,
        outcome: {
          en: hasHtml
            ? 'SAFE: HTML tags were neutralized and displayed as inert plain text.'
            : 'SAFE: Plain text rendered safely.',
          ar: hasHtml
            ? 'آمن: تم تعطيل الوسوم وعرضها كنص عادي غير قابل للتنفيذ.'
            : 'آمن: تم عرض النص بشكل سليم.'
        }
      };
    }
    return {
      mode: 'vulnerable',
      blocked: false,
      httpStatus: 200,
      riskLevel: hasHtml ? 'critical' : 'info',
      flagCaptured: hasHtml ? challenge.flag : null,
      trace: `element.innerHTML = ${JSON.stringify(raw)}\nDOM Parser State: ${hasHtml ? 'Active HTML / Event Node Executed (Simulated)!' : 'Plain text node'}${hasHtml ? `\nFLAG CAPTURED: ${challenge.flag}` : ''}`,
      outcome: {
        en: hasHtml
          ? `RISK OBSERVED: innerHTML parsed untrusted HTML/script! Flag captured: ${challenge.flag}`
          : 'Rendered safely because input had no HTML tags.',
        ar: hasHtml
          ? `تم رصد الخطر والتقاط العلم: قام innerHTML بتفسير وسم أو حدث ضار! العلم: ${challenge.flag}`
          : 'تم العرض دون خطر لعدم احتواء المدخل على وسوم HTML.'
      }
    };
  }

  if (challengeId === 'lab-idor') {
    const idClean = raw.trim().replace(/^#/, '');
    const record = VIRTUAL_INVOICES[idClean];
    const isForeignRecord = Boolean(record && record.secret === 'flag');
    if (isPatched) {
      return {
        mode: 'patched',
        blocked: isForeignRecord,
        httpStatus: isForeignRecord ? 403 : (record ? 200 : 404),
        riskLevel: 'safe',
        flagCaptured: null,
        trace: `Auth User: #101 | Requested Invoice: #${idClean || '1001'}\nQuery: WHERE id = ? AND ownerId = 101 → ${isForeignRecord ? 'HTTP 403 Forbidden (Owner Mismatch)' : record ? 'HTTP 200 OK (Owner Match)' : 'HTTP 404 Not Found'}`,
        outcome: {
          en: isForeignRecord
            ? 'SAFE: Server verified ownership mismatch and denied access with HTTP 403.'
            : 'SAFE: Ownership check enforced for student #101.',
          ar: isForeignRecord
            ? 'آمن: تحقق الخادم من عدم ملكية السجل ورفض الوصول بحالة HTTP 403.'
            : 'آمن: تم فرض فحص ملكية الفاتورة للطالب #101.'
        }
      };
    }
    return {
      mode: 'vulnerable',
      blocked: false,
      httpStatus: record ? 200 : 404,
      riskLevel: isForeignRecord ? 'critical' : 'info',
      flagCaptured: isForeignRecord ? challenge.flag : null,
      trace: `Auth User: #101 | Requested Invoice: #${idClean || '1001'}\nQuery: findById(${idClean || '1001'}) → ${record ? `HTTP 200 OK | Owner: ${record.owner} | Amount: ${record.amount}` : 'HTTP 404 Not Found'}${isForeignRecord ? `\nFLAG CAPTURED: ${challenge.flag}` : ''}`,
      outcome: {
        en: isForeignRecord
          ? `RISK OBSERVED: Leaked invoice belonging to ${record.owner}! Flag captured: ${challenge.flag}`
          : 'Returned own invoice (#1001). Try 1042 or 2099 to exploit IDOR.',
        ar: isForeignRecord
          ? `تم رصد الخطر والتقاط العلم: كشف الخادم فاتورة تعود لـ ${record.owner}! العلم: ${challenge.flag}`
          : 'أعاد فاتورة الطالب نفسه (#1001). جرّب 1042 أو 2099 لاكتشاف ثغرة IDOR.'
      }
    };
  }

  if (challengeId === 'lab-csrf') {
    const isCrossSite = /cross-site|forged|no-token|external/i.test(raw);
    if (isPatched) {
      return {
        mode: 'patched',
        blocked: isCrossSite,
        httpStatus: isCrossSite ? 403 : 200,
        riskLevel: 'safe',
        flagCaptured: null,
        trace: `Cookie: SameSite=Strict; HttpOnly; Secure\nX-CSRF-Token Check: ${isCrossSite ? 'MISSING/INVALID → HTTP 403 Forbidden' : 'VALID → HTTP 200 OK'}`,
        outcome: {
          en: isCrossSite
            ? 'SAFE: Cross-site cookie blocked by SameSite=Strict and missing anti-CSRF token rejected.'
            : 'SAFE: Valid same-origin request with matching CSRF token accepted.',
          ar: isCrossSite
            ? 'آمن: تم منع الكوكي عبر المواقع بفضل SameSite=Strict ورفض الطلب لغياب رمز CSRF.'
            : 'آمن: تم قبول الطلب الموثوق مع رمز CSRF الصحيح.'
        }
      };
    }
    return {
      mode: 'vulnerable',
      blocked: false,
      httpStatus: 200,
      riskLevel: isCrossSite ? 'critical' : 'info',
      flagCaptured: isCrossSite ? challenge.flag : null,
      trace: `Cookie: SameSite=None/Unset\nCSRF Token Check: DISABLED → HTTP 200 OK${isCrossSite ? `\nSimulated Action: Password changed from attacker-site.example!\nFLAG CAPTURED: ${challenge.flag}` : ''}`,
      outcome: {
        en: isCrossSite
          ? `RISK OBSERVED: Forged cross-site POST accepted! Flag captured: ${challenge.flag}`
          : 'Same-origin request succeeded, but endpoint remains unprotected against forged external forms.',
        ar: isCrossSite
          ? `تم رصد الخطر والتقاط العلم: قَبِل الخادم طلباً مزوراً من موقع خارجي! العلم: ${challenge.flag}`
          : 'نجح الطلب، لكن المسار يفتقر للحماية ضد الطلبات المزورة من مواقع أخرى.'
      }
    };
  }

  if (challengeId === 'lab-jwt') {
    const parts = raw.trim().split('.');
    const header = parts.length >= 2 ? decodeJwtPart(parts[0]) : null;
    const payload = parts.length >= 2 ? decodeJwtPart(parts[1]) : null;
    const alg = String(header?.alg || 'unknown').toLowerCase();
    const role = String(payload?.role || 'unknown').toLowerCase();
    const isForged = alg === 'none' || (role === 'admin' && !parts[2]?.startsWith('sig_verified'));
    if (isPatched) {
      return {
        mode: 'patched',
        blocked: isForged || !header,
        httpStatus: isForged || !header ? 401 : 200,
        riskLevel: 'safe',
        flagCaptured: null,
        trace: `jwt.verify(token, SECRET, { algorithms: ['HS256'] })\nDecoded Header: ${JSON.stringify(header || {})}\nResult: ${isForged || !header ? 'REJECTED (alg mismatch / invalid HMAC signature) → HTTP 401' : 'VERIFIED → HTTP 200'}`,
        outcome: {
          en: isForged
            ? 'SAFE: Unsigned / forged admin JWT rejected immediately because algorithm is pinned to HS256 and signature failed.'
            : 'SAFE: Valid HS256 token verified.',
          ar: isForged
            ? 'آمن: تم رفض الرمز المزور فوراً بسبب تثبيت الخوارزمية HS256 وفشل التوقيع.'
            : 'آمن: تم التحقق من التوقيع الصحيح.'
        }
      };
    }
    return {
      mode: 'vulnerable',
      blocked: false,
      httpStatus: header && payload ? 200 : 400,
      riskLevel: isForged ? 'critical' : 'info',
      flagCaptured: isForged ? challenge.flag : null,
      trace: `Unsafe Decode (NO signature check!)\nHeader: ${JSON.stringify(header || 'invalid')}\nPayload: ${JSON.stringify(payload || 'invalid')}${isForged ? `\nPRIVILEGE ESCALATION: Granted role="${role}"!\nFLAG CAPTURED: ${challenge.flag}` : ''}`,
      outcome: {
        en: isForged
          ? `RISK OBSERVED: Forged alg="${alg}" token granted admin access! Flag captured: ${challenge.flag}`
          : 'Token decoded as regular user. Try the forged alg:none admin preset.',
        ar: isForged
          ? `تم رصد الخطر والتقاط العلم: قبل السيرفر رمزاً مزوراً بخوارزمية "${alg}" بصلاحية Admin! العلم: ${challenge.flag}`
          : 'تم فك رمز مستخدم عادي. جرّب نموذج alg:none المزور لالتقاط العلم.'
      }
    };
  }

  if (challengeId === 'lab-cmdi') {
    const hasMeta = /[;&|`$()<>]/.test(raw);
    const isValidIp = /^(\d{1,3}\.){3}\d{1,3}$/.test(raw.trim());
    if (isPatched) {
      return {
        mode: 'patched',
        blocked: hasMeta || !isValidIp,
        httpStatus: hasMeta || !isValidIp ? 400 : 200,
        riskLevel: 'safe',
        flagCaptured: null,
        trace: `Validation net.isIP(${JSON.stringify(raw.trim())}) → ${isValidIp ? 'OK' : 'REJECTED'}\nExecution: execFile('ping', ['-c','1', host], { shell: false })\nResult: ${hasMeta || !isValidIp ? 'HTTP 400 Invalid IP (No shell spawned!)' : 'HTTP 200 Simulated ICMP Reply'}`,
        outcome: {
          en: hasMeta
            ? 'SAFE: Strict IP check rejected command metacharacters and shell execution is disabled.'
            : 'SAFE: Clean IP passed to execFile() without a shell.',
          ar: hasMeta
            ? 'آمن: رفض التحقق الصارم رموز الحقن وتعطيل الشيل منع تنفيذ أي أمر إضافي.'
            : 'آمن: تم تمرير عنوان IP سليم بدون فتح شيل.'
        }
      };
    }
    return {
      mode: 'vulnerable',
      blocked: false,
      httpStatus: 200,
      riskLevel: hasMeta ? 'critical' : 'info',
      flagCaptured: hasMeta ? challenge.flag : null,
      trace: `Shell String: /bin/sh -c "ping -c 1 ${raw}"\nVirtual CLI Output: ${hasMeta ? 'uid=33(www-data) gid=33(www-data) — Extra command executed (Simulated)!' : '64 bytes from ' + (raw || '8.8.8.8') + ': icmp_seq=1 ttl=57'}${hasMeta ? `\nFLAG CAPTURED: ${challenge.flag}` : ''}`,
      outcome: {
        en: hasMeta
          ? `RISK OBSERVED: Shell metacharacters injected a second command! Flag captured: ${challenge.flag}`
          : 'Ping succeeded normally. Try chaining `; whoami` or `&& id`.',
        ar: hasMeta
          ? `تم رصد الخطر والتقاط العلم: أدت رموز الفصل إلى تنفيذ أمر إضافي داخل الشيل الوهمي! العلم: ${challenge.flag}`
          : 'تم الفحص بشكل طبيعي. جرّب `; whoami` أو `&& id` لرصد الثغرة.'
      }
    };
  }

  if (challengeId === 'lab-ssrf') {
    const check = isPrivateOrMetaHost(raw.trim());
    if (isPatched) {
      return {
        mode: 'patched',
        blocked: check.blocked || check.protocol !== 'https:',
        httpStatus: check.blocked || check.protocol !== 'https:' ? 403 : 200,
        riskLevel: 'safe',
        flagCaptured: null,
        trace: `URL Guard: host="${check.host}" protocol="${check.protocol}"\nIP Classification: ${check.blocked ? 'PRIVATE/LOOPBACK/METADATA → BLOCKED (HTTP 403)' : check.protocol !== 'https:' ? 'NON-HTTPS → BLOCKED (HTTP 403)' : 'PUBLIC HTTPS → ALLOWED (HTTP 200)'}`,
        outcome: {
          en: check.blocked
            ? 'SAFE: SSRF firewall blocked access to internal/metadata address before making any request.'
            : 'SAFE: Public HTTPS destination permitted.',
          ar: check.blocked
            ? 'آمن: منع جدار الحماية الوصول للعنوان الداخلي أو Metadata قبل إرسال الطلب.'
            : 'آمن: تم السماح برابط HTTPS عام فقط.'
        }
      };
    }
    return {
      mode: 'vulnerable',
      blocked: false,
      httpStatus: 200,
      riskLevel: check.blocked ? 'critical' : 'info',
      flagCaptured: check.blocked ? challenge.flag : null,
      trace: `Outbound Fetch: GET ${raw || 'https://example.com'}\nVirtual Response: ${check.blocked ? '{ "mock_instance_id": "i-demo-001", "iam_token": "DUMMY-NOT-REAL" }' : '<html>Public preview loaded</html>'}${check.blocked ? `\nFLAG CAPTURED: ${challenge.flag}` : ''}`,
      outcome: {
        en: check.blocked
          ? `RISK OBSERVED: Server reached internal destination (${check.host})! Flag captured: ${challenge.flag}`
          : 'Fetched public URL safely. Try `http://169.254.169.254/latest/meta-data/` or `http://127.0.0.1:5432`.',
        ar: check.blocked
          ? `تم رصد الخطر والتقاط العلم: اتصل الخادم بعنوان داخلي محظور (${check.host})! العلم: ${challenge.flag}`
          : 'تم جلب رابط عام. جرّب `http://169.254.169.254/latest/meta-data/` أو `http://127.0.0.1:5432`.'
      }
    };
  }

  // lab-traversal
  let decoded = raw;
  try { decoded = decodeURIComponent(raw); } catch { decoded = raw; }
  const escapesRoot = /(\.\.[/\\])|(^[/\\]etc)|(\.env$)/i.test(decoded);
  const safeBase = decoded.split(/[/\\]/).filter(Boolean).pop() || 'report-2026.pdf';
  if (isPatched) {
    return {
      mode: 'patched',
      blocked: escapesRoot,
      httpStatus: escapesRoot ? 403 : 200,
      riskLevel: 'safe',
      flagCaptured: null,
      trace: `Decoded: ${JSON.stringify(decoded)}\npath.basename() → ${JSON.stringify(safeBase)}\nResolved: /srv/docs/${safeBase} (Locked inside BASE_DIR)\nResult: ${escapesRoot ? 'HTTP 403 Traversal Attempt Blocked' : 'HTTP 200 OK'}`,
      outcome: {
        en: escapesRoot
          ? 'SAFE: Canonical path jail stripped traversal sequences and blocked access outside /srv/docs/.'
          : 'SAFE: File served strictly from /srv/docs/.',
        ar: escapesRoot
          ? 'آمن: منع العزل الجذري الخروج من مجلد /srv/docs/ وحجب قراءة الملفات الحساسة.'
          : 'آمن: تم تقديم الملف من داخل المجلد المسموح فقط.'
      }
    };
  }
  return {
    mode: 'vulnerable',
    blocked: false,
    httpStatus: 200,
    riskLevel: escapesRoot ? 'critical' : 'info',
    flagCaptured: escapesRoot ? challenge.flag : null,
    trace: `Joined Path: /srv/docs/${decoded}\nVirtual FS Read: ${escapesRoot ? '[VIRTUAL] DB_USER=demo_readonly  API_MODE=sandbox' : 'PDF bytes for ' + (decoded || 'report-2026.pdf')}${escapesRoot ? `\nFLAG CAPTURED: ${challenge.flag}` : ''}`,
    outcome: {
      en: escapesRoot
        ? `RISK OBSERVED: Path traversal escaped /srv/docs/ and read a virtual config file! Flag captured: ${challenge.flag}`
        : 'Normal PDF loaded. Try `../../etc/passwd` or `..%2f..%2f.env`.',
      ar: escapesRoot
        ? `تم رصد الخطر والتقاط العلم: تجاوز المسار مجلد /srv/docs/ وقرأ ملفاً خارج الصلاحية! العلم: ${challenge.flag}`
        : 'تم فتح ملف PDF طبيعي. جرّب `../../etc/passwd` أو `..%2f..%2f.env`.'
    }
  };
}

export function compareLabSandbox({ challengeId, input = '' }) {
  const vulnerable = simulateLabSandbox({ challengeId, input, mode: 'vulnerable' });
  const patched = simulateLabSandbox({ challengeId, input, mode: 'patched' });
  return { challengeId, input: String(input).slice(0, 220), vulnerable, patched };
}

export function submitLabFlag({ challengeId, flag = '' }) {
  const challenge = labChallenges.find((c) => c.id === challengeId);
  if (!challenge) {
    const err = new Error('Challenge not found.');
    err.statusCode = 404;
    throw err;
  }
  const clean = String(flag || '').trim();
  const matched = clean === challenge.flag;
  if (matched) {
    progressState.capturedFlags.add(challenge.id);
  }
  return {
    simulated: true,
    matched,
    bonusXp: matched ? 50 : 0,
    message: matched
      ? { en: `Flag accepted! +50 Red Team bonus XP for ${challenge.id}.`, ar: `تم قبول العلم! حصلت على +50 نقطة مكافأة الفريق الأحمر.` }
      : { en: 'Incorrect flag. Trigger the flaw in Vulnerable Sandbox mode to capture the CS{...} flag.', ar: 'العلم غير صحيح. اختبر الثغرة في النسخة المصابة لالتقاط العلم CS{...}.' },
    progress: getProgressSnapshot()
  };
}

export function evaluateLabAnswer({ challengeId, optionId }) {
  const challenge = labChallenges.find((c) => c.id === challengeId);
  if (!challenge) {
    const err = new Error('Challenge not found.');
    err.statusCode = 404;
    throw err;
  }
  const selected = challenge.options.find((o) => o.id === optionId);
  if (!selected) {
    const err = new Error('Invalid option selected.');
    err.statusCode = 400;
    throw err;
  }

  const correct = Boolean(selected.correct);
  if (correct) {
    progressState.solvedIds.add(challenge.id);
  }

  return {
    simulated: true,
    correct,
    pointsEarned: correct ? challenge.points : 0,
    explanation: challenge.explanation,
    patchedSnippet: correct ? challenge.patchedSnippet : null,
    progress: getProgressSnapshot()
  };
}

export function resetLabProgress() {
  progressState.solvedIds.clear();
  progressState.capturedFlags.clear();
  return {
    reset: true,
    progress: getProgressSnapshot()
  };
}
