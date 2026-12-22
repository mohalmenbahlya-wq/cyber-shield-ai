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
    route: '/app/lab/voice-deepfake',
    icon: 'audio-waveform',
    accent: 'cyan',
    status: 'available',
    category: {
      ar: 'التحليل الجنائي الصوتي',
      en: 'Audio Forensics'
    },
    name: {
      ar: 'مختبر كشف التزييف الصوتي (Voice Deepfake Lab)',
      en: 'Voice Deepfake Lab'
    },
    shortDesc: {
      ar: 'تحليل حقيقي للموجة والمخطط الطيفي FFT ومؤشرات DSP مع ربط جاهز بنموذج تعلم آلي (ML) عبر HF_API_TOKEN دون نتائج وهمية.',
      en: 'Real waveform, FFT spectrogram, and DSP signal forensics with live Hugging Face ML integration (requires HF_API_TOKEN).'
    },
    techTag: 'FFT DSP • ML Proxy'
  },
  {
    id: 'metadata-cleaner',
    route: '/app/lab/exif-stripper',
    icon: 'image-off',
    accent: 'indigo',
    status: 'available',
    category: {
      ar: 'الخصوصية والبيانات الوصفية',
      en: 'Privacy Hygiene'
    },
    name: {
      ar: 'منظّف بيانات الصور الوصفية (Local EXIF Stripper)',
      en: 'Local EXIF Stripper'
    },
    shortDesc: {
      ar: 'استخراج وإزالة بيانات EXIF وGPS وXMP وIPTC محلياً بدون فقدان الجودة (JPEG/PNG/WebP) مع إعادة فحص تلقائية للنسخة النظيفة.',
      en: '100% browser-side EXIF, GPS, XMP, and IPTC lossless stripper (JPEG/PNG/WebP) with automatic post-clean re-verification.'
    },
    techTag: 'exifr • Lossless Strip'
  },
  {
    id: 'safe-qr',
    route: '/app/lab/safe-qr',
    icon: 'qr-code',
    accent: 'rose',
    status: 'available',
    category: {
      ar: 'فحص الرموز البصرية',
      en: 'Visual Code Safety'
    },
    name: {
      ar: 'درع فحص رموز QR الآمن (Safe QR Decoder)',
      en: 'Safe QR Decoder'
    },
    shortDesc: {
      ar: 'فك رموز QR من الصور أو الكاميرا مع تتبع آمن لإعادة التوجيه وكشف التصيد وعرض المحتوى الأصلي قبل فتحه.',
      en: 'Decodes QR codes from images or camera, traces redirects safely (SSRF-guarded), and inspects phishing risk before opening.'
    },
    techTag: 'jsQR • OpenPhish • Safe Trace'
  }
];

export function getLabToolById(toolId) {
  return CYBER_LAB_TOOLS.find((tool) => tool.id === toolId) || null;
}
