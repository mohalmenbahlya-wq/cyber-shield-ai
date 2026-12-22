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
    image: '/lab/keystroke-dna-hero.jpg',
    accent: 'platinum',
    status: 'available', // 'available' | 'in_development'
    category: {
      ar: 'المصادقة السلوكية',
      en: 'Behavioral Biometrics'
    },
    name: {
      ar: 'بصمة الأصابع الحركية',
      en: 'Keystroke DNA'
    },
    shortDesc: {
      ar: 'تحليل إيقاع وضغط المفاتيح بالميلي ثانية لكشف المنتحل حتى لو كتب نفس النص.',
      en: 'Verifies user identity through millisecond keystroke dwell and flight cadence.'
    },
    techTag: 'Dwell / Flight'
  },
  {
    id: 'stego-vault',
    route: '/app/lab/stego-vault',
    icon: 'eye-off',
    image: '/lab/stego-vault-hero.jpg',
    accent: 'platinum',
    status: 'available',
    category: {
      ar: 'التشفير وإخفاء البيانات',
      en: 'Cryptography & Stego'
    },
    name: {
      ar: 'خزنة إخفاء الأسرار بالصور',
      en: 'AES-256 Stego Vault'
    },
    shortDesc: {
      ar: 'تشفير النصوص محلياً بـ AES-256 وإخفاؤها داخل بكسلات الصور دون رفعها للخادم.',
      en: 'Encrypts text locally with AES-256-GCM and embeds it invisibly inside image pixels.'
    },
    techTag: 'AES-256-GCM'
  },
  {
    id: 'sonic-key',
    route: '/app/lab/sonic-key',
    icon: 'radio',
    image: '/lab/sonic-key-hero.jpg',
    accent: 'platinum',
    status: 'available',
    category: {
      ar: 'النقل المعزول هوائياً',
      en: 'Air-Gapped Transfer'
    },
    name: {
      ar: 'المفتاح الصوتي بالهواء',
      en: 'Air-Gap Sonic Key'
    },
    shortDesc: {
      ar: 'نقل مفاتيح التشفير عبر الموجات الصوتية بين الأجهزة دون إنترنت أو بلوتوث.',
      en: 'Transfers encrypted keys between isolated devices using verified 16-FSK audio tones.'
    },
    techTag: '16-FSK • CRC-8'
  },
  {
    id: 'voice-deepfake',
    route: '/app/lab/voice-deepfake',
    icon: 'audio-waveform',
    image: '/lab/voice-deepfake-hero.jpg',
    accent: 'platinum',
    status: 'available',
    category: {
      ar: 'التحليل الجنائي الصوتي',
      en: 'Audio Forensics'
    },
    name: {
      ar: 'مختبر كشف التزييف الصوتي',
      en: 'Voice Deepfake Lab'
    },
    shortDesc: {
      ar: 'فحص الموجة والطيف الترددي FFT ومؤشرات الإشارة الصوتية لكشف التعديلات.',
      en: 'Waveform, FFT spectrogram, and DSP signal forensics with optional ML verification.'
    },
    techTag: 'FFT • DSP'
  },
  {
    id: 'metadata-cleaner',
    route: '/app/lab/exif-stripper',
    icon: 'image-off',
    image: '/lab/exif-stripper-hero.jpg',
    accent: 'platinum',
    status: 'available',
    category: {
      ar: 'خصوصية الصور',
      en: 'Privacy Hygiene'
    },
    name: {
      ar: 'منظّف بيانات الصور الوصفية',
      en: 'Local EXIF Stripper'
    },
    shortDesc: {
      ar: 'إزالة بيانات EXIF وGPS المخفية محلياً دون فقدان الجودة مع إعادة فحص تلقائية.',
      en: 'Strips EXIF, GPS, and XMP metadata locally inside your browser without quality loss.'
    },
    techTag: 'EXIF • GPS'
  },
  {
    id: 'safe-qr',
    route: '/app/lab/safe-qr',
    icon: 'qr-code',
    image: '/lab/safe-qr-hero.jpg',
    accent: 'platinum',
    status: 'available',
    category: {
      ar: 'فحص الرموز البصرية',
      en: 'Visual Code Safety'
    },
    name: {
      ar: 'درع فحص رموز QR الآمن',
      en: 'Safe QR Decoder'
    },
    shortDesc: {
      ar: 'قراءة وفحص رموز QR وكشف روابط التصيد وإعادة التوجيه بأمان قبل فتحها.',
      en: 'Decodes QR payloads safely and detects phishing redirects before you open a link.'
    },
    techTag: 'jsQR • Safe Trace'
  }
];

export function getLabToolById(toolId) {
  return CYBER_LAB_TOOLS.find((tool) => tool.id === toolId) || null;
}
