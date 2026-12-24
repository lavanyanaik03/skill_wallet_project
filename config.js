const firebaseConfig = {
  apiKey: "AIzaSyDjugT_n_N4AEthczugZw6Ad44-VoVcNC8",
  authDomain: "truthlens-13676.firebaseapp.com",
  projectId: "truthlens-13676",
  storageBucket: "truthlens-13676.firebasestorage.app",
  messagingSenderId: "78126954721",
  appId: "1:78126954721:web:22d888f10f1ec6874b9fa0"
};

const TRUTHLENS_CONFIG = {
  APP_NAME: "TruthLens",
  TAGLINE: "See Beyond the Image.",
  VERSION: "1.0.0",
  LOGO_PATH: "assets/truth logo.png",
  IMAGE: {
    MAX_SIZE: 10 * 1024 * 1024,
    ALLOWED_TYPES: ["image/jpeg", "image/png", "image/webp"]
  },
  AI: {
    PROVIDER: "GOOGLE_GEMINI",
    ENABLED: false
  },
  DATABASE: {
    PROVIDER: "FIREBASE",
    ENABLED: true
  },
  HISTORY: {
    ENABLED: true,
    STORAGE: "LOCAL_STORAGE",
    MAX_RECORDS: 50
  }
};

window.firebaseConfig = firebaseConfig;
window.TRUTHLENS_CONFIG = TRUTHLENS_CONFIG;
