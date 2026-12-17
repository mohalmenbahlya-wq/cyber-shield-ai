const labChallenges = [
  {
    id: 'lab-sqli',
    order: 1,
    category: 'OWASP A03: Injection',
    difficulty: { en: 'Beginner', ar: 'مبتدئ' },
    points: 100,
    title: {
      en: 'SQL Injection & Parameterized Queries',
      ar: 'حقن قواعد البيانات (SQLi) والاستعلامات الآمنة'
    },
    scenario: {
      en: 'A login query builds SQL by gluing user input directly into a string. Test a sample input in the sandbox, then pick the secure fix.',
      ar: 'استعلام تسجيل الدخول يدمج ما يكتبه المستخدم مباشرة داخل نص SQL. جرّب إدخالاً في البيئة المعزولة ثم اختر الحل الآمن.'
    },
    hint: {
      en: 'Never glue user strings into SQL. Keep SQL commands and user parameters strictly separated.',
      ar: 'لا تدمج مدخلات المستخدم داخل نص SQL أبداً؛ افصل بنية الأمر عن القيم المدخلة.'
    },
    sampleInputs: [
      { label: 'Normal email', value: 'ali@uomus.edu.iq' },
      { label: 'Boolean bypass test', value: "' OR '1'='1" }
    ],
    vulnerableSnippet: `const sql = "SELECT id, role FROM users WHERE email = '" + email + "'";`,
    patchedSnippet: `const sql = "SELECT id, role FROM users WHERE email = ?";\nconst rows = await db.execute(sql, [email]);`,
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
    points: 100,
    title: {
      en: 'Cross-Site Scripting (XSS) & Safe Rendering',
      ar: 'ثغرة حقن السكربتات (XSS) والعرض الآمن'
    },
    scenario: {
      en: 'A user bio is inserted into the page using innerHTML. Test how unsafe vs safe rendering handles HTML tags.',
      ar: 'يتم عرض نبذة المستخدم داخل الصفحة عبر innerHTML. جرّب كيف يتعامل العرض غير الآمن والآمن مع وسوم HTML.'
    },
    hint: {
      en: 'Treat untrusted text strictly as plain text (textContent) and back it up with a strict Content-Security-Policy.',
      ar: 'عامل النصوص غير الموثوقة كنص عادي عبر textContent مع تفعيل سياسة CSP.'
    },
    sampleInputs: [
      { label: 'Normal bio', value: 'Cybersecurity Student' },
      { label: 'Script tag test', value: '<img src=x onerror="demoAlert()">' }
    ],
    vulnerableSnippet: `bioBox.innerHTML = userProfile.bio; // Interprets HTML/events`,
    patchedSnippet: `bioBox.textContent = userProfile.bio; // Safe plain text\n// Plus HTTP header: Content-Security-Policy: default-src 'self'`,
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
      en: 'textContent escapes HTML tags automatically so they display literally as text rather than executing as markup or scripts.',
      ar: 'خاصية textContent تعرض الوسوم كنص عادي تماماً ولا تفسرها كأكواد HTML أو JavaScript.'
    }
  },
  {
    id: 'lab-idor',
    order: 3,
    category: 'OWASP A01: Access Control',
    difficulty: { en: 'Intermediate', ar: 'متوسط' },
    points: 150,
    title: {
      en: 'Broken Object Level Authorization (IDOR)',
      ar: 'تجاوز صلاحيات الوصول للكائنات (IDOR / BOLA)'
    },
    scenario: {
      en: 'Logged-in student #101 requests invoice #1042 belonging to student #205. Test the API response with and without ownership checks.',
      ar: 'الطالب #101 يطلب الفاتورة #1042 التابعة للطالب #205. جرّب استجابة الخادم قبل وبعد التحقق من الملكية.'
    },
    hint: {
      en: 'Always verify on the server that the requested record belongs to the authenticated user.',
      ar: 'تحقق دائماً داخل السيرفر أن السجل المطلوب يعود لنفس المستخدم المسجل دخوله.'
    },
    sampleInputs: [
      { label: 'Own invoice (#1001 -> user 101)', value: '1001' },
      { label: 'Other user invoice (#1042 -> user 205)', value: '1042' }
    ],
    vulnerableSnippet: `const inv = await Invoice.findById(req.params.id);\nreturn res.json(inv);`,
    patchedSnippet: `const inv = await Invoice.findOne({ id: req.params.id, ownerId: req.user.id });\nif (!inv) return res.status(403).json({ error: 'Forbidden' });`,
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
    points: 150,
    title: {
      en: 'Session Cookies & CSRF Protection',
      ar: 'حماية الجلسات وهجمات CSRF'
    },
    scenario: {
      en: 'A password-change POST endpoint trusts any request carrying a session cookie. Test how external sites interact with unprotected cookies.',
      ar: 'نقطة تغيير كلمة المرور تقبل أي طلب يحمل كوكي الجلسة دون تحقق. جرّب الفرق قبل وبعد تفعيل SameSite و CSRF Token.'
    },
    hint: {
      en: 'Combine SameSite=Lax/Strict + HttpOnly + Secure cookies with a server-verified anti-CSRF token.',
      ar: 'ادمج خصائص SameSite و HttpOnly و Secure للكوكيز مع رمز Anti-CSRF يتحقق منه السيرفر.'
    },
    sampleInputs: [
      { label: 'Same-origin request + valid CSRF token', value: 'same-origin-valid-token' },
      { label: 'Cross-site forged POST (no CSRF token)', value: 'cross-site-no-token' }
    ],
    vulnerableSnippet: `res.cookie('sid', token, { httpOnly: false });\n// No SameSite, no CSRF validation`,
    patchedSnippet: `res.cookie('sid', token, { httpOnly: true, secure: true, sameSite: 'Strict' });\n// Verify req.headers['x-csrf-token'] === req.session.csrfToken`,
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
  }
];

// In-memory progress store (also synced with client localStorage)
const progressState = {
  solvedIds: new Set()
};

function getProgressSnapshot() {
  const solvedIds = Array.from(progressState.solvedIds);
  const totalXp = labChallenges
    .filter((c) => progressState.solvedIds.has(c.id))
    .reduce((sum, c) => sum + c.points, 0);
  const maxXp = labChallenges.reduce((sum, c) => sum + c.points, 0);
  return {
    solvedIds,
    solvedCount: solvedIds.length,
    totalCount: labChallenges.length,
    totalXp,
    maxXp
  };
}

export function listLabChallenges() {
  return {
    challenges: labChallenges.map(
      ({ id, order, category, difficulty, points, title, scenario, hint, sampleInputs, vulnerableSnippet, options }) => ({
        id,
        order,
        category,
        difficulty,
        points,
        title,
        scenario,
        hint,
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

  const raw = String(input).slice(0, 120);
  const isPatched = mode === 'patched';

  if (challengeId === 'lab-sqli') {
    const hasSqlMeta = /['";]|--|\bOR\b/i.test(raw);
    if (isPatched) {
      return {
        mode: 'patched',
        blocked: hasSqlMeta,
        trace: `Prepared Statement: SELECT id, role FROM users WHERE email = ?\nBound Parameter [0]: ${JSON.stringify(raw)}`,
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
      trace: `Concatenated SQL: SELECT id, role FROM users WHERE email = '${raw}'`,
      outcome: {
        en: hasSqlMeta
          ? 'RISK OBSERVED: User quotes altered the SQL query condition (simulated boolean logic bypass).'
          : 'Query ran normally because input contained no SQL syntax characters.',
        ar: hasSqlMeta
          ? 'تم رصد الخطر: علامات التنصيص غيّرت شرط الاستعلام المنطقي في المحاكاة.'
          : 'تم تنفيذ الاستعلام بشكل طبيعي لعدم وجود رموز خاصة في المدخل.'
      }
    };
  }

  if (challengeId === 'lab-xss') {
    const hasHtml = /<[^>]+>|onerror=|onload=/i.test(raw);
    const escaped = raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    if (isPatched) {
      return {
        mode: 'patched',
        blocked: hasHtml,
        trace: `element.textContent = ${JSON.stringify(raw)}\nRendered DOM text: "${escaped}"`,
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
      trace: `element.innerHTML = ${JSON.stringify(raw)}\nDOM Parser State: ${hasHtml ? 'Active HTML node parsed!' : 'Plain text node'}`,
      outcome: {
        en: hasHtml
          ? 'RISK OBSERVED: innerHTML parsed untrusted HTML/event attributes inside the DOM.'
          : 'Rendered safely because input had no HTML tags.',
        ar: hasHtml
          ? 'تم رصد الخطر: قام innerHTML بتفسير وسوم HTML وخصائص الأحداث غير الموثوقة.'
          : 'تم العرض دون خطر لعدم احتواء المدخل على وسوم.'
      }
    };
  }

  if (challengeId === 'lab-idor') {
    const isForeignRecord = raw.trim() === '1042';
    if (isPatched) {
      return {
        mode: 'patched',
        blocked: isForeignRecord,
        trace: `Auth User: #101 | Requested Invoice: #${raw || '1001'}\nQuery: WHERE id = ? AND ownerId = 101 → ${isForeignRecord ? 'HTTP 403 Forbidden' : 'HTTP 200 OK (Owner Match)'}`,
        outcome: {
          en: isForeignRecord
            ? 'SAFE: Server verified ownership mismatch and denied access with HTTP 403.'
            : 'SAFE: Ownership verified for student #101.',
          ar: isForeignRecord
            ? 'آمن: تحقق الخادم من عدم ملكية السجل ورفض الوصول بحالة HTTP 403.'
            : 'آمن: تم التحقق من ملكية الفاتورة للطالب #101.'
        }
      };
    }
    return {
      mode: 'vulnerable',
      blocked: false,
      trace: `Auth User: #101 | Requested Invoice: #${raw || '1001'}\nQuery: findById(${raw || '1001'}) → HTTP 200 OK ${isForeignRecord ? '(Belongs to #205!)' : ''}`,
      outcome: {
        en: isForeignRecord
          ? 'RISK OBSERVED: Server returned another user’s (#205) invoice due to missing ownership check.'
          : 'Returned own invoice (#1001). Try 1042 to see the IDOR flaw.',
        ar: isForeignRecord
          ? 'تم رصد الخطر: أعاد الخادم فاتورة مستخدم آخر (#205) لعدم وجود فحص ملكية.'
          : 'أعاد فاتورة المستخدم نفسه (#1001). جرّب 1042 لرؤية الثغرة.'
      }
    };
  }

  // lab-csrf
  const isCrossSite = raw.includes('cross-site');
  if (isPatched) {
    return {
      mode: 'patched',
      blocked: isCrossSite,
      trace: `Cookie: SameSite=Strict; HttpOnly; Secure\nX-CSRF-Token Check: ${isCrossSite ? 'MISSING → HTTP 403 Forbidden' : 'VALID → HTTP 200 OK'}`,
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
    trace: `Cookie: SameSite=None/Unset\nCSRF Token Check: DISABLED → HTTP 200 OK`,
    outcome: {
      en: isCrossSite
        ? 'RISK OBSERVED: Browser attached session cookie on forged cross-site POST and server accepted it.'
        : 'Same-origin request succeeded, but endpoint remains unprotected against forged external forms.',
      ar: isCrossSite
        ? 'تم رصد الخطر: أرسل المتصفح كوكي الجلسة في طلب خارجي مزور وقبله الخادم.'
        : 'نجح الطلب، لكن المسار يفتقر للحماية ضد الطلبات المزورة من مواقع أخرى.'
    }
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
  return {
    reset: true,
    progress: getProgressSnapshot()
  };
}
