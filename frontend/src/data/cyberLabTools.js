// Cyber Shield Lab — Scalable Registry of Independent Advanced Security Tools
// Architecture Rule:
// - Every tool has its own independent engine and standalone page route.
// - Never duplicate existing core platform modules or merge multiple engines into one screen.
// - To add a new advanced tool in the future, append one entry here and mount its route in App.jsx.

export const CYBER_LAB_TOOLS = [
  {
    id: 'keystroke-dna',
    route: '/app/lab/keystroke-dna',
    icon: 'fingerprint',
    accent: 'amber',
    status: 'available', // 'available' | 'in_development'
    category: {
      ar: 'المصادقة السلوكية',
      en: 'Behavioral Biometrics'
    },
    name: {
      ar: 'بصمة الأصابع الحركية (Keystroke DNA)',
      en: 'Keystroke DNA Analyzer'
    },
    shortDesc: {
      ar: 'تحليل إيقاع الكتابة وزمن ضغط المفاتيح والانتقال بينها بالميلي ثانية لكشف المنتحل حتى لو كتب نفس النص.',
      en: 'Analyzes millisecond dwell and flight typing cadence to distinguish authentic users from impostors.'
    },
    techTag: 'Dwell / Flight • Z-Score'
  },
  {
    id: 'stego-vault',
    route: '/app/lab/stego-vault',
    icon: 'eye-off',
    accent: 'purple',
    status: 'available',
    category: {
      ar: 'التشفير وإخفاء البيانات',
      en: 'Crypto & Steganography'
    },
    name: {
      ar: 'خزنة إخفاء الأسرار بالصور (AES-256 Stego)',
      en: 'AES-256 Image Stego Vault'
    },
    shortDesc: {
      ar: 'تشفير النصوص محلياً بـ AES-256-GCM وإخفاؤها داخل بكسلات الصور (LSB) مع عدسة فحص X-Ray بدون رفع أي صورة للخادم.',
      en: 'Browser-only AES-256-GCM encryption + lossless LSB pixel embedding with an interactive X-Ray diff viewer.'
    },
    techTag: 'Web Crypto • AES-256-GCM'
  },
  {
    id: 'sonic-key',
    route: '/app/lab/sonic-key',
    icon: 'radio',
    accent: 'emerald',
    status: 'available',
    category: {
      ar: 'النقل المعزول هوائياً',
      en: 'Air-Gapped Transfer'
    },
    name: {
      ar: 'المفتاح الصوتي بالهواء (Air-Gap 16-FSK)',
      en: 'Air-Gap Sonic Key (16-FSK)'
    },
    shortDesc: {
      ar: 'بثّ واستقبال مفاتيح تشفير قصيرة عبر الموجات الصوتية مع تحقق CRC-8 بين الأجهزة دون إنترنت أو بلوتوث.',
      en: 'Transmits 6-hex keys with CRC-8 verification over audible 16-FSK tones without Wi-Fi or Bluetooth.'
    },
    techTag: '16-FSK Audio • CRC-8'
  },
  {
    id: 'voice-deepfake',
    route: '/app/lab/upcoming/voice-deepfake',
    icon: 'audio-waveform',
    accent: 'cyan',
    status: 'in_development',
    category: {
      ar: 'التحليل الجنائي الصوتي',
      en: 'Audio Forensics'
    },
    name: {
      ar: 'كاشف التزييف الصوتي (Voice Deepfake Lab)',
      en: 'Voice Deepfake Detector'
    },
    shortDesc: {
      ar: 'فحص البصمة الطيفية للمقاطع الصوتية لاكتشاف مؤشرات التوليد الاصطناعي وانتحال الأصوات.',
      en: 'Spectral forensics to flag synthetic voice cloning and manipulated audio recordings.'
    },
    techTag: 'Spectral Forensics',
    roadmap: {
      ar: [
        'تحليل التوافقيات الطيفية (MFCC & Spectrogram) للمقاطع الصوتية المرفوعة.',
        'فصل الفحص الصوتي في محرك مستقل دون أي تداخل مع أدوات الفحص الأخرى.',
        'توضيح مؤشرات الاشتباه ومستوى الثقة بشفافية كاملة دون نتائج وهمية.'
      ],
      en: [
        'Extract MFCC and spectral artifact features from uploaded audio samples.',
        'Run inside an isolated forensics worker with zero shared scanner engines.',
        'Display transparent confidence scores and acoustic indicators.'
      ]
    }
  },
  {
    id: 'metadata-cleaner',
    route: '/app/lab/upcoming/metadata-cleaner',
    icon: 'image-off',
    accent: 'indigo',
    status: 'in_development',
    category: {
      ar: 'الخصوصية والبيانات الوصفية',
      en: 'Privacy Hygiene'
    },
    name: {
      ar: 'منظّف بيانات الصور الوصفية (EXIF Cleaner)',
      en: 'EXIF & Metadata Cleaner'
    },
    shortDesc: {
      ar: 'عرض وإزالة بيانات الموقع الجغرافي (GPS) ومعلومات الكاميرا المخفية داخل الصور قبل مشاركتها.',
      en: 'Inspects and strips hidden GPS coordinates, camera serials, and EXIF metadata locally before sharing.'
    },
    techTag: 'Local EXIF Stripper',
    roadmap: {
      ar: [
        'استخراج بيانات EXIF وGPS وتفاصيل الجهاز محلياً داخل المتصفح فقط.',
        'توليد نسخة نظيفة تماماً من الصورة بدون أي بيانات وصفية حساسة.',
        'مقارنة واضحة قبل وبعد التنظيف لحماية خصوصية المستخدم.'
      ],
      en: [
        'Parse EXIF, GPS, and device tags strictly inside the browser.',
        'Export a clean image stripped of sensitive metadata.',
        'Show a before/after metadata diff for user verification.'
      ]
    }
  },
  {
    id: 'safe-qr',
    route: '/app/lab/upcoming/safe-qr',
    icon: 'qr-code',
    accent: 'rose',
    status: 'in_development',
    category: {
      ar: 'فحص الرموز البصرية',
      en: 'Visual Code Safety'
    },
    name: {
      ar: 'درع فحص رموز QR الآمن (Safe QR Shield)',
      en: 'Safe QR Inspector'
    },
    shortDesc: {
      ar: 'فكّ رموز QR من الصور أو الكاميرا وعرض محتواها الحقيقي بأمان تام قبل فتح أي رابط مخفي.',
      en: 'Safely decodes QR images or camera frames and exposes hidden payloads before opening them.'
    },
    techTag: 'Safe QR Decoder',
    roadmap: {
      ar: [
        'قراءة رموز QR محلياً من ملف صورة أو إطار كاميرا بدون فتح الرابط تلقائياً.',
        'كشف الاختصارات المخفية، روابط Wi-Fi، وأكواد الدفع أو النصوص المشبوهة.',
        'عرض نصي آمن للمحتوى مع خيار النسخ أو المراجعة قبل أي إجراء.'
      ],
      en: [
        'Decode QR payloads locally from uploaded images or camera without auto-redirecting.',
        'Inspect hidden shorteners, Wi-Fi payloads, and payment/URI schemes safely.',
        'Present raw decoded content for safe manual review.'
      ]
    }
  }
];

export function getLabToolById(toolId) {
  return CYBER_LAB_TOOLS.find((tool) => tool.id === toolId) || null;
}
