export const SIMULATION_NOTICE = {
  en: 'SIMULATED DEMO DATA — Educational & demonstration output only. Not a live intrusive security scan.',
  ar: 'بيانات محاكاة تجريبية — مخرجات تعليمية وتوضيحية فقط وليست فحصاً أمنياً حقيقياً.'
};

export const serviceModules = [
  {
    id: 'website-scanner',
    route: '/app/website-scanner',
    icon: 'globe-shield',
    accent: 'cyan',
    status: 'live',
    title: { en: 'Website Security Scanner', ar: 'فاحص أمان المواقع' },
    shortDesc: {
      en: 'Authorized live passive assessment of HTTPS, TLS certificates, security headers, and PDF reporting.',
      ar: 'فحص سلبي مباشر لشهادات TLS وترويسات الأمان وإعدادات HTTPS مع تقارير PDF.'
    }
  },
  {
    id: 'password-security',
    route: '/app/password-security',
    icon: 'key-lock',
    accent: 'sky',
    status: 'live',
    title: { en: 'Password Security Checker', ar: 'فاحص أمان كلمات المرور' },
    shortDesc: {
      en: 'Local cryptographic entropy & crack-time calculation with zero password storage.',
      ar: 'حساب محلي لقوة العشوائية وزمن التخمين دون حفظ أي كلمة مرور.'
    }
  },
  {
    id: 'phishing-analyzer',
    route: '/app/phishing-analyzer',
    icon: 'radar-pulse',
    accent: 'orange',
    status: 'live',
    title: { en: 'Phishing URL Analyzer', ar: 'محلل روابط التصيد' },
    shortDesc: {
      en: 'Inspect suspicious URLs for phishing indicators and check against live OpenPhish intelligence.',
      ar: 'فحص الروابط المشبوهة وكشف مؤشرات التصيد والتحقق عبر قاعدة OpenPhish المباشرة.'
    }
  },
  {
    id: 'file-hash-analyzer',
    route: '/app/file-hash-analyzer',
    icon: 'fingerprint-search',
    accent: 'blue',
    status: 'live',
    title: { en: 'File Hash Analyzer', ar: 'محلل بصمة الملفات' },
    shortDesc: {
      en: 'Upload files to compute SHA-256/SHA-1/MD5 and verify hashes via public Threat Intelligence.',
      ar: 'رفع الملفات لحساب بصمة SHA-256 والتحقق منها عبر مصادر استخبارات التهديدات.'
    }
  },
  {
    id: 'log-analyzer',
    route: '/app/log-analyzer',
    icon: 'network-nodes',
    accent: 'violet',
    status: 'live',
    title: { en: 'Security Log Analyzer', ar: 'محلل السجلات الأمنية' },
    shortDesc: {
      en: 'Upload auth or web server logs to detect failed logins, brute-force bursts, and suspicious IPs.',
      ar: 'رفع ملفات السجلات لتحليل محاولات الدخول الفاشلة والأحداث المتكررة والعناوين المشبوهة.'
    }
  },
  {
    id: 'ip-reputation',
    route: '/app/ip-reputation',
    icon: 'router-wave',
    accent: 'pink',
    status: 'live',
    title: { en: 'IP Reputation Checker', ar: 'فاحص سمعة عناوين IP' },
    shortDesc: {
      en: 'Query public ASN, geolocation, reverse DNS, SANS DShield, and Feodo blocklist reputation.',
      ar: 'فحص معلومات وسمعة عناوين IP عبر SANS DShield وFeodo Tracker وASN.'
    }
  },
  {
    id: 'incident-response',
    route: '/app/incident-response',
    icon: 'cpu-shield',
    accent: 'teal',
    status: 'live',
    title: { en: 'Incident Response Assistant', ar: 'مساعد الاستجابة للحوادث' },
    shortDesc: {
      en: 'Interactive triage assistant generating NIST SP 800-61 playbooks and exportable incident reports.',
      ar: 'مساعد تفاعلي لتشخيص الحوادث الأمنية وتوليد خطوات الاستجابة وتقارير التوثيق.'
    }
  },
  {
    id: 'target-links',
    route: '/app/target-links',
    icon: 'device-link',
    accent: 'cyan',
    status: 'live',
    title: { en: 'Device Link Generator', ar: 'مولّد روابط الأجهزة' },
    shortDesc: {
      en: 'Create device diagnostic links and manage authorized sessions.',
      ar: 'إنشاء روابط تشخيص الأجهزة وإدارة الجلسات المصرح بها'
    }
  },
  {
    id: 'usb-inspector',
    route: '/app/usb-inspector',
    icon: 'usb-shield',
    accent: 'indigo',
    status: 'live',
    title: { en: 'USB Device Inspector', ar: 'فاحص الأجهزة عبر USB' },
    shortDesc: {
      en: 'Inspect connected Android & iPhone devices over USB cable for spyware indicators and risky permissions.',
      ar: 'فحص هواتف أندرويد وآيفون عبر كابل USB لكشف تطبيقات التجسس والصلاحيات الخطيرة'
    }
  },
  {
    id: 'iraq-threat-map',
    route: '/app/iraq-threat-map',
    icon: 'iraq-map-shield',
    accent: 'purple',
    status: 'live',
    title: { en: 'Iraq Cyber Threat Map', ar: 'خريطة التهديدات في العراق' },
    shortDesc: {
      en: 'Real Iraq cyber threat intelligence map powered by AlienVault OTX, AbuseIPDB v2, CISA KEV & PostgreSQL.',
      ar: 'خريطة تفاعلية حقيقية لاستخبارات التهديدات السيبرانية في العراق عبر OTX وAbuseIPDB وCISA KEV.'
    }
  },
  {
    id: 'osint-engine',
    route: '/app/osint-engine',
    icon: 'osint-radar',
    accent: 'cyan',
    status: 'live',
    title: { en: 'Advanced OSINT Engine', ar: 'محرك استخبارات OSINT المتقدم' },
    shortDesc: {
      en: 'Multi-source Username, Image (EXIF/dHash, no face recognition), Email (DNS/SPF/DMARC/breach names), AI briefing & PDF dossier.',
      ar: 'استخبارات اسم المستخدم والصور (بدون تعرف على الوجوه) والبريد الإلكتروني وبحث متعدد المصادر مع تحليل AI وتقارير PDF.'
    }
  },
  {
    id: 'security-watch',
    route: '/app/security-watch',
    icon: 'radar-pulse',
    accent: 'emerald',
    status: 'live',
    title: { en: '24/7 Continuous Security Watch', ar: 'الحارس المستمر 24/7' },
    shortDesc: {
      en: 'Automated 15-min uptime, TLS/SSL expiry, security header regression, and homepage defacement watch with instant Telegram alerts.',
      ar: 'مراقبة آلية كل 15 دقيقة للتوفر وشهادة SSL وتراجع ترويسات الأمان وكشف اختراق الواجهة مع إنذار تلغرام فوري.'
    }
  },
  {
    id: 'zero-knowledge-vault',
    route: '/app/zero-knowledge-vault',
    icon: 'key-lock',
    accent: 'amber',
    status: 'live',
    title: { en: 'Military Zero-Knowledge Vault & Shamir', ar: 'الخزينة العسكرية وتقسيم المفاتيح' },
    shortDesc: {
      en: 'Client-side GF(256) Shamir Secret Sharing, Burn-After-Reading encrypted drops (#fragment keys), and local AES-256-GCM .cshield file encryption.',
      ar: 'تقسيم المفاتيح السرية بخوارزمية شامير GF(256) بين عدة حراس، رسائل التدمير الذاتي المشفّرة، وتشفير الملفات محلياً بـ AES-256-GCM.'
    }
  },
  {
    id: 'command-center-3d',
    route: '/app/command-center-3d',
    icon: 'globe-shield',
    accent: 'cyan',
    status: 'live',
    title: { en: '3D Holographic Cyber Command Center', ar: 'غرفة القيادة السيبرانية 3D' },
    shortDesc: {
      en: 'Interactive 60 FPS 3D holographic Earth globe with live threat arcs converging on Iraq, 24/7 watch telemetry, and Cinema Mode HUD.',
      ar: 'كرة أرضية هولوغرافية ثلاثية الأبعاد تفاعلية مع أقواس التهديدات الحية نحو العراق ومراقبة 24/7 ووضع السينما الكامل.'
    }
  },
  {
    id: 'edr-agent',
    route: '/app/edr-agent',
    icon: 'cpu-shield',
    accent: 'emerald',
    status: 'live',
    title: { en: 'Live EDR Host Agent (Windows & Linux)', ar: 'وكيل الحماية الحي EDR للأجهزة' },
    shortDesc: {
      en: '1-line Windows PowerShell & Linux Bash agent streaming live processes, foreign TCP connections, failed logins, and Telegram threat alerts.',
      ar: 'وكيل حماية حي بسطر واحد للويندوز ولينكس يبث العمليات والاتصالات الخارجية ومحاولات الاختراق مع إنذار تلغرام فوري.'
    }
  }
];

export const dashboardStats = [
  {
    id: 'posture-score',
    value: '92.4%',
    delta: '+3.1%',
    trend: 'up',
    label: { en: 'Simulated Posture Score', ar: 'مؤشر الجاهزية (محاكاة)' }
  },
  {
    id: 'assets-monitored',
    value: '148',
    delta: '+12',
    trend: 'up',
    label: { en: 'Demo Assets Monitored', ar: 'الأصول المراقبة (تجريبي)' }
  },
  {
    id: 'active-alerts',
    value: '7',
    delta: '-4',
    trend: 'down',
    label: { en: 'Simulated Active Alerts', ar: 'التنبيهات النشطة (محاكاة)' }
  },
  {
    id: 'mttr',
    value: '14m',
    delta: '-22%',
    trend: 'down',
    label: { en: 'Demo Mean Time to Triage', ar: 'متوسط زمن الاستجابة (تجريبي)' }
  }
];

export const recentScans = [
  {
    id: 'SCN-9041',
    target: 'portal.demo-corp.example',
    module: { en: 'Website Scanner', ar: 'فاحص المواقع' },
    score: 88,
    status: 'completed',
    severity: 'medium',
    timestamp: '2026-12-16 19:42 UTC',
    simulated: true
  },
  {
    id: 'SCN-9040',
    target: '10.24.0.0/24 (Demo VLAN)',
    module: { en: 'Network Security', ar: 'أمن الشبكات' },
    score: 94,
    status: 'completed',
    severity: 'low',
    timestamp: '2026-12-16 19:15 UTC',
    simulated: true
  },
  {
    id: 'SCN-9039',
    target: 'Edge-Gateway-AX6000 (Demo)',
    module: { en: 'Router Security', ar: 'أمان الراوتر' },
    score: 76,
    status: 'attention',
    severity: 'high',
    timestamp: '2026-12-16 18:50 UTC',
    simulated: true
  },
  {
    id: 'SCN-9038',
    target: 'CASE-2026-041 Artifact Bundle',
    module: { en: 'Digital Forensics', ar: 'التحقيق الرقمي' },
    score: 97,
    status: 'completed',
    severity: 'info',
    timestamp: '2026-12-16 18:05 UTC',
    simulated: true
  }
];

export const threatMonitoringFeed = [
  {
    id: 'THR-401',
    severity: 'critical',
    vector: 'Credential Stuffing (Simulated)',
    vectorAr: 'حشو بيانات الاعتماد (محاكاة)',
    source: '198.51.100.42 (TEST-NET-2)',
    target: '/api/auth/token (Demo)',
    mitre: 'T1110.004',
    action: { en: 'Rate Limit Triggered', ar: 'تفعيل تقييد الطلبات' },
    timeAgo: { en: '2m ago', ar: 'منذ دقيقتين' }
  },
  {
    id: 'THR-402',
    severity: 'high',
    vector: 'Suspicious DNS Beaconing (Simulated)',
    vectorAr: 'اتصال DNS مشبوه (محاكاة)',
    source: 'WORKSTATION-19 (Demo)',
    target: 'c2-sim.example.invalid',
    mitre: 'T1071.004',
    action: { en: 'Sinkholed in Sandbox', ar: 'عزل في البيئة المعزولة' },
    timeAgo: { en: '9m ago', ar: 'منذ 9 دقائق' }
  },
  {
    id: 'THR-403',
    severity: 'medium',
    vector: 'Outdated TLS Cipher Offer (Simulated)',
    vectorAr: 'دعم تشفير TLS قديم (محاكاة)',
    source: 'External Probe (Demo)',
    target: 'legacy-api.demo.example',
    mitre: 'T1557',
    action: { en: 'Policy Flagged', ar: 'تنبيه سياسة الأمان' },
    timeAgo: { en: '24m ago', ar: 'منذ 24 دقيقة' }
  },
  {
    id: 'THR-404',
    severity: 'low',
    vector: 'Port Sweep Reconnaissance (Simulated)',
    vectorAr: 'استطلاع منافذ (محاكاة)',
    source: '203.0.113.17 (TEST-NET-3)',
    target: 'DMZ-Firewall-01 (Demo)',
    mitre: 'T1046',
    action: { en: 'Dropped by ACL', ar: 'تم الحظر عبر ACL' },
    timeAgo: { en: '41m ago', ar: 'منذ 41 دقيقة' }
  }
];

export const ethicalLabChallenges = [
  {
    id: 'lab-sqli',
    category: 'OWASP A03: Injection',
    difficulty: { en: 'Intermediate', ar: 'متوسط' },
    points: 150,
    title: { en: 'Parameterized Query Defense', ar: 'الحماية من حقن SQL عبر الاستعلامات المعيارية' },
    scenario: {
      en: 'An authentication endpoint concatenates user input directly into SQL. Select the secure defensive implementation.',
      ar: 'نقطة مصادقة تدمج مدخلات المستخدم مباشرة في SQL. اختر التطبيق الدفاعي الآمن.'
    },
    vulnerableSnippet: `const query = "SELECT id, role FROM users WHERE email = '" + req.body.email + "'";`,
    options: [
      {
        id: 'opt-a',
        label: {
          en: 'Use parameterized prepared statements (db.execute("SELECT id, role FROM users WHERE email = ?", [email]))',
          ar: 'استخدام الاستعلامات المحضّرة والمعاملات (Parameterized Queries)'
        },
        correct: true
      },
      {
        id: 'opt-b',
        label: {
          en: 'Strip only the word "SELECT" using String.replace()',
          ar: 'إزالة كلمة SELECT فقط باستخدام String.replace()'
        },
        correct: false
      },
      {
        id: 'opt-c',
        label: {
          en: 'Encode the SQL string with Base64 on the client side',
          ar: 'تشفير جملة SQL بصيغة Base64 من جهة المتصفح'
        },
        correct: false
      }
    ],
    explanation: {
      en: 'Prepared statements separate SQL structure from user-supplied data so input can never alter query logic.',
      ar: 'الاستعلامات المعيارية تفصل بنية SQL عن البيانات المدخلة فلا يمكن للمدخلات تغيير منطق الاستعلام.'
    }
  },
  {
    id: 'lab-xss',
    category: 'OWASP A03: Cross-Site Scripting',
    difficulty: { en: 'Beginner', ar: 'مبتدئ' },
    points: 100,
    title: { en: 'Stored XSS Output Encoding', ar: 'ترميز المخرجات لمنع XSS المخزن' },
    scenario: {
      en: 'User profile bios are rendered inside a dashboard table. Which control prevents script execution?',
      ar: 'يتم عرض نبذة المستخدم داخل جدول لوحة التحكم. أي إجراء يمنع تنفيذ السكربتات الخبيثة؟'
    },
    vulnerableSnippet: `element.innerHTML = userProfile.bio; // Unsafe sink`,
    options: [
      {
        id: 'opt-a',
        label: {
          en: 'Use safe textContent rendering + strict Content-Security-Policy (CSP)',
          ar: 'استخدام textContent الآمن مع ترويسة Content-Security-Policy صارمة'
        },
        correct: true
      },
      {
        id: 'opt-b',
        label: {
          en: 'Hide the HTML element with CSS display:none',
          ar: 'إخفاء العنصر عبر CSS display:none'
        },
        correct: false
      },
      {
        id: 'opt-c',
        label: {
          en: 'Store the bio in localStorage instead of a database',
          ar: 'تخزين النبذة في localStorage بدلاً من قاعدة البيانات'
        },
        correct: false
      }
    ],
    explanation: {
      en: 'Rendering untrusted strings with textContent treats payloads as plain text, while CSP provides defense-in-depth.',
      ar: 'عرض النصوص عبر textContent يعاملها كنص عادي غير قابل للتنفيذ، وتوفر سياسة CSP طبقة حماية إضافية.'
    }
  },
  {
    id: 'lab-csrf',
    category: 'OWASP A01: Broken Access Control',
    difficulty: { en: 'Intermediate', ar: 'متوسط' },
    points: 150,
    title: { en: 'Session & CSRF Hardening', ar: 'تحصين الجلسات ضد هجمات CSRF' },
    scenario: {
      en: 'State-changing POST requests rely solely on session cookies. What combination best mitigates CSRF?',
      ar: 'الطلبات الحساسة تعتمد على كوكيز الجلسة فقط. ما أفضل مزيج للحماية من CSRF؟'
    },
    vulnerableSnippet: `res.cookie('sid', token, { httpOnly: false }); // Missing SameSite & CSRF token`,
    options: [
      {
        id: 'opt-a',
        label: {
          en: 'Set SameSite=Lax/Strict + HttpOnly + Secure cookies and validate anti-CSRF tokens',
          ar: 'ضبط SameSite=Lax/Strict و HttpOnly و Secure مع التحقق من رمز Anti-CSRF'
        },
        correct: true
      },
      {
        id: 'opt-b',
        label: {
          en: 'Change POST requests to GET requests with query parameters',
          ar: 'تحويل طلبات POST إلى GET في رابط الصفحة'
        },
        correct: false
      },
      {
        id: 'opt-c',
        label: {
          en: 'Check only the User-Agent HTTP header',
          ar: 'فحص ترويسة User-Agent فقط'
        },
        correct: false
      }
    ],
    explanation: {
      en: 'SameSite cookies restrict cross-origin cookie attachment, and anti-CSRF tokens prove request origin intent.',
      ar: 'تمنع خاصية SameSite إرسال الكوكيز عبر المواقع، وتثبت رموز Anti-CSRF أن الطلب صادر من التطبيق نفسه.'
    }
  },
  {
    id: 'lab-api',
    category: 'API Security Top 10',
    difficulty: { en: 'Advanced', ar: 'متقدم' },
    points: 200,
    title: { en: 'Preventing BOLA / IDOR Exposure', ar: 'منع ثغرة الوصول المباشر غير المصرح للكائنات (BOLA)' },
    scenario: {
      en: 'GET /api/invoices/1042 returns another tenant’s invoice when changing the numeric ID. How do you fix it?',
      ar: 'المسار GET /api/invoices/1042 يعيد فاتورة عميل آخر عند تغيير الرقم. كيف تعالج الثغرة؟'
    },
    vulnerableSnippet: `const invoice = await Invoice.findById(req.params.id); return res.json(invoice);`,
    options: [
      {
        id: 'opt-a',
        label: {
          en: 'Enforce server-side ownership check (where id = ? AND tenantId = req.user.tenantId) + UUIDs',
          ar: 'فرض التحقق من الملكية على السيرفر (id AND tenantId) واستخدام معرفات UUID'
        },
        correct: true
      },
      {
        id: 'opt-b',
        label: {
          en: 'Hide the invoice ID from the frontend URL bar',
          ar: 'إخفاء رقم الفاتورة من شريط العنوان في الواجهة الأمامية'
        },
        correct: false
      },
      {
        id: 'opt-c',
        label: {
          en: 'Encode the numeric ID in hexadecimal',
          ar: 'تحويل الرقم التسلسلي إلى نظام ست عشري'
        },
        correct: false
      }
    ],
    explanation: {
      en: 'Object-level authorization must always be verified server-side against the authenticated user/tenant context.',
      ar: 'يجب التحقق دائماً من صلاحية الوصول للكائن على مستوى السيرفر ومطابقته مع هوية المستخدم أو المستأجر.'
    }
  }
];

export const networkOverviewData = {
  nodes: [
    { id: 'fw-edge', name: 'Edge NGFW-01', zone: 'Perimeter', ip: '198.51.100.1', status: 'healthy', load: '34%', latency: '4ms' },
    { id: 'waf-dmz', name: 'Cloud WAF Proxy', zone: 'DMZ', ip: '10.10.2.10', status: 'healthy', load: '41%', latency: '7ms' },
    { id: 'app-cluster', name: 'SaaS App Cluster', zone: 'Internal', ip: '10.24.4.20', status: 'healthy', load: '58%', latency: '11ms' },
    { id: 'db-vault', name: 'Encrypted Vault DB', zone: 'Restricted', ip: '10.99.8.5', status: 'isolated', load: '29%', latency: '3ms' },
    { id: 'iot-vlan', name: 'Guest / IoT VLAN', zone: 'Segmented', ip: '172.16.40.0/24', status: 'warning', load: '72%', latency: '19ms' }
  ],
  ports: [
    { port: 443, protocol: 'TCP', service: 'HTTPS / TLS 1.3', exposure: 'Public', posture: 'pass', note: { en: 'Strict HSTS & TLS 1.3 enforced', ar: 'تطبيق صارم لـ HSTS و TLS 1.3' } },
    { port: 22, protocol: 'TCP', service: 'SSH Bastion', exposure: 'VPN Only', posture: 'pass', note: { en: 'Key-based auth, MFA required', ar: 'دخول بالمفاتيح مع مصادقة ثنائية' } },
    { port: 5432, protocol: 'TCP', service: 'PostgreSQL', exposure: 'Internal', posture: 'pass', note: { en: 'Bound to private subnet only', ar: 'مقيد بالشبكة الداخلية الخاصة فقط' } },
    { port: 8080, protocol: 'TCP', service: 'Legacy Metrics Port', exposure: 'DMZ', posture: 'warn', note: { en: 'Recommend restricting to Prometheus CIDR', ar: 'يوصى بحصره على نطاق المراقبة فقط' } }
  ],
  firewallRules: [
    { id: 'FW-101', source: 'ANY', destination: 'WAF-DMZ:443', action: 'ALLOW', hits: '142.8k', status: 'optimal' },
    { id: 'FW-102', source: 'VPN-Admins', destination: 'Bastion:22', action: 'ALLOW', hits: '1.2k', status: 'optimal' },
    { id: 'FW-103', source: 'Guest-VLAN', destination: 'Restricted-DB', action: 'DENY', hits: '89', status: 'optimal' },
    { id: 'FW-104', source: 'DMZ-Subnet', destination: 'Legacy:8080', action: 'ALLOW', hits: '4.1k', status: 'review' }
  ]
};

export const forensicsCases = [
  {
    id: 'CASE-2026-041',
    title: { en: 'Simulated Phishing Macro & Token Replay Drill', ar: 'تمرين محاكاة تصيد إلكتروني وإعادة استخدام رمز الجلسة' },
    status: { en: 'In Review (Demo)', ar: 'قيد المراجعة (تجريبي)' },
    severity: 'high',
    lead: 'Analyst-AI-02',
    artifacts: [
      {
        name: 'invoice_q4_sim.docm',
        type: 'Document',
        sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        verdict: 'malicious-sim',
        custody: 'Sealed #EV-8812'
      },
      {
        name: 'auth_gateway_sim.log',
        type: 'Syslog',
        sha256: '8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4',
        verdict: 'anomalous-sim',
        custody: 'Sealed #EV-8813'
      },
      {
        name: 'memory_snapshot_demo.raw',
        type: 'Memory Dump',
        sha256: '2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae',
        verdict: 'clean-sim',
        custody: 'Sealed #EV-8814'
      }
    ],
    timeline: [
      { time: '14:02:11 UTC', event: { en: 'Simulated phishing email quarantined copy opened in sandbox', ar: 'فتح نسخة معزولة من بريد تصيد محاكى في المختبر' }, level: 'warn' },
      { time: '14:04:39 UTC', event: { en: 'Outbound beacon attempt to c2-sim.example.invalid blocked', ar: 'حظر محاولة اتصال خارجي إلى نطاق محاكاة مشبوه' }, level: 'high' },
      { time: '14:06:05 UTC', event: { en: 'Session token revoked automatically via Zero Trust policy', ar: 'إلغاء رمز الجلسة تلقائياً عبر سياسة الثقة الصفرية' }, level: 'info' },
      { time: '14:11:20 UTC', event: { en: 'Forensic evidence bundle hashed (SHA-256) and archived', ar: 'تجزئة حزمة الأدلة الجنائية بـ SHA-256 وأرشفتها' }, level: 'ok' }
    ]
  },
  {
    id: 'CASE-2026-039',
    title: { en: 'Simulated Container Privilege Escalation Audit', ar: 'تدقيق محاكى لرفع الصلاحيات داخل الحاويات' },
    status: { en: 'Closed (Demo)', ar: 'مغلق (تجريبي)' },
    severity: 'medium',
    lead: 'SOC-Tier2-Sim',
    artifacts: [
      {
        name: 'kube_audit_demo.json',
        type: 'Audit Log',
        sha256: '4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a',
        verdict: 'anomalous-sim',
        custody: 'Sealed #EV-8790'
      }
    ],
    timeline: [
      { time: '09:15:00 UTC', event: { en: 'Privileged pod creation attempt flagged by admission controller', ar: 'رصد محاولة إنشاء حاوية بصلاحيات موسعة ومنعها' }, level: 'warn' },
      { time: '09:18:45 UTC', event: { en: 'RBAC policy tightened and namespace audited', ar: 'تشديد سياسة RBAC وتدقيق النطاق' }, level: 'ok' }
    ]
  }
];

export const threatIntelFeed = [
  {
    id: 'CVE-2026-DEMO-1104',
    title: { en: 'Simulated HTTP/2 Rapid Reset Resource Exhaustion Advisory', ar: 'نشرة محاكاة لاستنزاف الموارد عبر HTTP/2 Rapid Reset' },
    severity: 'critical',
    cvss: 9.1,
    mitre: 'T1499',
    sector: 'Cloud / SaaS',
    actor: 'Automated Botnet (Sim)',
    published: '2026-12-16',
    ioc: '198.51.100.88 | tcp/443 burst > 50k rst/s',
    mitigation: {
      en: 'Enforce HTTP/2 stream concurrency caps and edge WAF rate-limiting.',
      ar: 'تحديد الحد الأقصى لتدفقات HTTP/2 وتفعيل تقييد المعدل في WAF.'
    }
  },
  {
    id: 'CVE-2026-DEMO-0982',
    title: { en: 'Simulated OAuth Redirect URI Validation Bypass Pattern', ar: 'نموذج محاكاة لتجاوز التحقق من رابط إعادة التوجيه في OAuth' },
    severity: 'high',
    cvss: 8.2,
    mitre: 'T1528',
    sector: 'Identity / Enterprise',
    actor: 'FinOps-Phish Group (Sim)',
    published: '2026-12-15',
    ioc: 'redirect_uri=*wildcard-subdomain.example',
    mitigation: {
      en: 'Use exact string matching for redirect URIs and enforce PKCE.',
      ar: 'استخدام المطابقة الحرفية التامة لروابط إعادة التوجيه وتفعيل PKCE.'
    }
  },
  {
    id: 'CVE-2026-DEMO-0845',
    title: { en: 'Simulated Home/SOHO Router UPnP Exposure Trend', ar: 'رصد محاكاة لتعرض أجهزة التوجيه عبر UPnP' },
    severity: 'medium',
    cvss: 6.5,
    mitre: 'T1190',
    sector: 'Network / Edge',
    actor: 'Opportunistic Scanner (Sim)',
    published: '2026-12-14',
    ioc: 'udp/1900 SSDP external response',
    mitigation: {
      en: 'Disable UPnP on WAN interfaces and apply latest vendor firmware.',
      ar: 'تعطيل UPnP على المنافذ الخارجية وتحديث الفيرموير لآخر إصدار.'
    }
  },
  {
    id: 'CVE-2026-DEMO-0719',
    title: { en: 'Simulated Supply-Chain Lockfile Tampering Indicator', ar: 'مؤشر محاكاة للتلاعب بملفات الاعتماديات في سلسلة التوريد' },
    severity: 'high',
    cvss: 7.9,
    mitre: 'T1195.002',
    sector: 'DevSecOps',
    actor: 'Typosquat-Sim Collective',
    published: '2026-12-12',
    ioc: 'sha512 mismatch in CI/CD artifact step',
    mitigation: {
      en: 'Pin exact dependency hashes, run npm ci, and verify SBOM signatures.',
      ar: 'تثبيت بصمات الاعتماديات وتشغيل npm ci والتحقق من توقيع SBOM.'
    }
  }
];
