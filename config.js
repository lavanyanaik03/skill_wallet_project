"use strict";

/* =====================================
   TRUTHLENS CONFIGURATION
===================================== */

const TRUTHLENS_CONFIG = {

    APP_NAME: "TruthLens",

    TAGLINE: "See Beyond the Image.",

    VERSION: "1.0.0",

    LOGO_PATH: "assets/truth logo.png",

    /* IMAGE UPLOAD */

    IMAGE: {
        MAX_SIZE: 10 * 1024 * 1024,

        ALLOWED_TYPES: [
            "image/jpeg",
            "image/png",
            "image/webp"
        ]
    },

    /* VERIFICATION VERDICTS */

    VERDICTS: {
        TRUE: "TRUE",

        MISLEADING: "MISLEADING",

        FALSE: "FALSE",

        INSUFFICIENT: "INSUFFICIENT_EVIDENCE"
    },

    /* ANALYSIS MODULES */

    ANALYSIS: {
        IMAGE_INSPECTION: true,

        EXIF_METADATA: true,

        OCR: false,

        GEMINI_AI: false,

        WEB_EVIDENCE: false,

        REVERSE_IMAGE_SEARCH: false,

        MANIPULATION_ANALYSIS: false,

        LOCATION_VERIFICATION: false,

        TEMPORAL_VERIFICATION: false
    },

    /* AI CONFIGURATION */

    AI: {
        PROVIDER: "GOOGLE_GEMINI",

        MODEL: "",

        ENABLED: false,

        API_KEY: ""
    },

    /* DATABASE */

    DATABASE: {
        PROVIDER: "NONE",

        ENABLED: false,

        AUTHENTICATION: false,

        STORE_IMAGES: false,

        STORE_REPORTS: false,

        STORE_HISTORY: false
    },

    /* SECURITY */

    SECURITY: {
        HTTPS_REQUIRED: true,

        MAX_UPLOAD_SIZE: 10 * 1024 * 1024,

        ALLOW_UNTRUSTED_HTML: false,

        API_KEYS_IN_FRONTEND: false,

        PRIVATE_IMAGES_BY_DEFAULT: true
    },

    /* REPORT SETTINGS */

    REPORT: {
        FORMAT: "HTML",

        INCLUDE_METADATA: true,

        INCLUDE_EVIDENCE: true,

        INCLUDE_CONFIDENCE_SCORE: false,

        INCLUDE_LIMITATIONS: true
    },

    /* HISTORY */

    HISTORY: {
        ENABLED: true,

        STORAGE: "LOCAL_STORAGE",

        MAX_RECORDS: 50
    },

    /* LANGUAGES */

    LANGUAGES: [
        "English",
        "Hindi",
        "Kannada",
        "Telugu",
        "Tamil"
    ],

    /* DESIGN */

    THEME: {
        BURGUNDY: "#633C48",

        CHAMPAGNE: "#F2D8B8",

        BLUSH: "#C99482",

        OLIVE: "#676449",

        IVORY: "#FBF7F1",

        TAUPE: "#9A8472"
    }

};

/* =====================================
   CONFIGURATION ACCESS
===================================== */

if (typeof window !== "undefined") {

    window.TRUTHLENS_CONFIG = TRUTHLENS_CONFIG;

}
