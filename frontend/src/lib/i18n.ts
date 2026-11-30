import type { Lang } from "./types";

export type UiLang = "en" | "ta" | "hi";
export const uiLangOf = (l: Lang): UiLang => (l === "ta" ? "ta" : l === "hi" ? "hi" : "en");

/** Interface strings. Tanglish ("ta-en") uses the English interface by design:
 *  the student speaks code-mixed, and spoken feedback is translated/voiced in Tamil via Sarvam. */
const S = {
  appName: { en: "மெய்க்கணக்கு · MeiKanakku", ta: "மெய்க்கணக்கு · MeiKanakku", hi: "மெய்க்கணக்கு · MeiKanakku" },
  tagline: { en: "Speak your thinking.", ta: "உங்கள் சிந்தனையைப் பேசுங்கள்.", hi: "अपनी सोच बोलिए." },
  navSolve: { en: "Solve", ta: "தீர்க்க", hi: "हल करें" },
  navHome: { en: "Home", ta: "முகப்பு", hi: "होम" },
  navWork: { en: "My work", ta: "என் பணி", hi: "मेरा काम" },
  navSettings: { en: "Settings", ta: "அமைப்புகள்", hi: "सेटिंग्स" },
  navTeacher: { en: "Teacher", ta: "ஆசிரியர்", hi: "शिक्षक" },
  navProfile: { en: "Profile", ta: "சுயவிவரம்", hi: "प्रोफ़ाइल" },
  greeting: { en: "Hello", ta: "வணக்கம்", hi: "नमस्ते" },
  startSpeaking: { en: "Start speaking", ta: "பேசத் தொடங்குங்கள்", hi: "बोलना शुरू करें" },
  chooseProblem: { en: "Choose a problem", ta: "ஒரு கணக்கைத் தேர்ந்தெடுங்கள்", hi: "एक सवाल चुनें" },
  speakNewProblem: { en: "Speak a new problem", ta: "புதிய கணக்கைச் சொல்லுங்கள்", hi: "नया सवाल बोलिए" },
  yourName: { en: "Your name", ta: "உங்கள் பெயர்", hi: "आपका नाम" },
  language: { en: "Language", ta: "மொழி", hi: "भाषा" },
  continueLast: { en: "Continue last session", ta: "கடந்த அமர்வைத் தொடர்க", hi: "पिछला सत्र जारी रखें" },
  recent: { en: "Recently solved", ta: "சமீபத்தில் தீர்த்தவை", hi: "हाल में हल किए" },
  problem: { en: "Problem", ta: "கணக்கு", hi: "सवाल" },
  tapToSpeak: { en: "Tap to speak", ta: "பேச தட்டவும்", hi: "बोलने के लिए छुएं" },
  stopListening: { en: "Stop", ta: "நிறுத்து", hi: "रुकें" },
  cancel: { en: "Cancel", ta: "ரத்து", hi: "रद्द करें" },
  typeInstead: { en: "Type instead", ta: "தட்டச்சு செய்க", hi: "टाइप करें" },
  send: { en: "Send", ta: "அனுப்பு", hi: "भेजें" },
  stIdle: { en: "Ready to listen", ta: "கேட்கத் தயார்", hi: "सुनने को तैयार" },
  stListening: { en: "Listening", ta: "கேட்கிறேன்", hi: "सुन रहा हूँ" },
  stProcessing: { en: "Processing speech", ta: "பேச்சைச் செயலாக்குகிறேன்", hi: "बोली को समझ रहा हूँ" },
  stConfirm: { en: "Please confirm", ta: "உறுதிப்படுத்துங்கள்", hi: "कृपया पुष्टि करें" },
  stVerifying: { en: "Checking the step", ta: "படியைச் சரிபார்க்கிறேன்", hi: "कदम जाँच रहा हूँ" },
  stSolved: { en: "Solved", ta: "தீர்ந்தது", hi: "हल हो गया" },
  stError: { en: "Not equivalent — try again", ta: "சமமில்லை — மீண்டும் முயலுங்கள்", hi: "बराबर नहीं — फिर कोशिश करें" },
  speakFirst: { en: "Speak your first step naturally", ta: "முதல் படியை இயல்பாகச் சொல்லுங்கள்", hi: "अपना पहला कदम सहज बोलिए" },
  speakNext: { en: "Tell me your next step", ta: "அடுத்த படியைச் சொல்லுங்கள்", hi: "अगला कदम बताइए" },
  youSaid: { en: "What I heard", ta: "நான் கேட்டது", hi: "मैंने जो सुना" },
  iUnderstood: { en: "What I understood", ta: "நான் புரிந்தது", hi: "मैंने जो समझा" },
  isThisRight: { en: "Is this what you meant?", ta: "இதுதான் நீங்கள் சொன்னதா?", hi: "क्या यही आपका मतलब था?" },
  yesCorrect: { en: "Yes, correct", ta: "ஆம், சரி", hi: "हाँ, सही" },
  correctIt: { en: "No, correct it", ta: "இல்லை, திருத்து", hi: "नहीं, सुधारें" },
  checkWords: { en: "I am not sure about some words. Please check carefully.", ta: "சில சொற்களில் உறுதியில்லை. கவனமாகப் பாருங்கள்.", hi: "कुछ शब्दों पर पक्का नहीं हूँ. ध्यान से देखें." },
  timeline: { en: "Reasoning timeline", ta: "சிந்தனை வரிசை", hi: "तर्क की समय-रेखा" },
  verified: { en: "Verified", ta: "சரிபார்க்கப்பட்டது", hi: "सत्यापित" },
  invalid: { en: "Not equivalent", ta: "சமமில்லை", hi: "बराबर नहीं" },
  warning: { en: "No progress", ta: "முன்னேற்றம் இல்லை", hi: "प्रगति नहीं" },
  original: { en: "Original equation", ta: "மூல சமன்பாடு", hi: "मूल समीकरण" },
  undo: { en: "Undo last step", ta: "கடைசிப் படியை நீக்கு", hi: "आखिरी कदम हटाएँ" },
  finish: { en: "Finish and submit", ta: "முடித்து சமர்ப்பி", hi: "पूरा करें और जमा करें" },
  viewReport: { en: "View report", ta: "அறிக்கையைப் பார்", hi: "रिपोर्ट देखें" },
  history: { en: "Your sessions", ta: "உங்கள் அமர்வுகள்", hi: "आपके सत्र" },
  noHistory: { en: "No sessions yet.", ta: "இன்னும் அமர்வுகள் இல்லை.", hi: "अभी कोई सत्र नहीं." },
  steps: { en: "steps", ta: "படிகள்", hi: "कदम" },
  rawTranscript: { en: "Raw transcript (never edited)", ta: "மூல எழுத்துப்படி (மாற்றப்படாது)", hi: "मूल ट्रांसक्रिप्ट (बदली नहीं जाती)" },
  confirmedTranscript: { en: "Confirmed transcript", ta: "உறுதிசெய்த எழுத்துப்படி", hi: "पुष्ट ट्रांसक्रिप्ट" },
  interpreted: { en: "Interpreted expression", ta: "புரிந்த கணிதம்", hi: "समझा गया गणित" },
  settingsTitle: { en: "Settings & accessibility", ta: "அமைப்புகள் & அணுகல்தன்மை", hi: "सेटिंग्स और सुगम्यता" },
  speakFeedback: { en: "Spoken feedback", ta: "பதிலை உரக்கச் சொல்", hi: "बोलकर जवाब सुनाएँ" },
  feedbackLanguage: { en: "Feedback language", ta: "பதில் மொழி", hi: "प्रतिक्रिया भाषा" },
  followSpeechLang: { en: "Follow speech language", ta: "பேச்சு மொழியைப் பின்பற்று", hi: "बोलने की भाषा के अनुसार" },
  playExplanation: { en: "Play explanation", ta: "விளக்கத்தைக் கேள்", hi: "व्याख्या सुनें" },
  highContrast: { en: "High contrast", ta: "அதிக மாறுபாடு", hi: "उच्च कंट्रास्ट" },
  textSize: { en: "Text and equation size", ta: "எழுத்து & சமன்பாடு அளவு", hi: "अक्षर और समीकरण का आकार" },
  asrMode: { en: "Speech recognition", ta: "பேச்சு அறிதல்", hi: "वाक् पहचान" },
  asrBrowser: { en: "Browser (fast, needs internet)", ta: "உலாவி (வேகமானது, இணையம் தேவை)", hi: "ब्राउज़र (तेज़, इंटरनेट चाहिए)" },
  asrServer: { en: "Server models (Sarvam / IndicConformer / Whisper)", ta: "சர்வர் மாடல்கள் (Sarvam / IndicConformer / Whisper)", hi: "सर्वर मॉडल (Sarvam / IndicConformer / Whisper)" },
  noSpeechApi: { en: "Speech recognition is not available in this browser. Type instead, or switch to server recognition in settings.", ta: "இந்த உலாவியில் பேச்சு அறிதல் இல்லை. தட்டச்சு செய்யுங்கள்.", hi: "इस ब्राउज़र में वाक् पहचान नहीं है. टाइप करें." },
  micDenied: { en: "Microphone permission was denied.", ta: "மைக் அனுமதி மறுக்கப்பட்டது.", hi: "माइक की अनुमति नहीं मिली." },
  tryExample: { en: "Say it like this", ta: "இப்படிச் சொல்லுங்கள்", hi: "ऐसे बोलिए" },
  shortcuts: { en: "Keyboard: Space = mic, Y = yes, N = no, Esc = cancel", ta: "விசைகள்: Space = மைக், Y = ஆம், N = இல்லை, Esc = ரத்து", hi: "कीबोर्ड: Space = माइक, Y = हाँ, N = नहीं, Esc = रद्द" },
  teacherOverview: { en: "Overview", ta: "மேலோட்டம்", hi: "अवलोकन" },
  submissions: { en: "Student submissions", ta: "மாணவர் சமர்ப்பிப்புகள்", hi: "छात्र जमा कार्य" },
  patterns: { en: "Error patterns", ta: "பிழை வடிவங்கள்", hi: "त्रुटि पैटर्न" },
  needsReview: { en: "Needs review", ta: "பார்வை தேவை", hi: "समीक्षा चाहिए" },
  pin: { en: "Teacher PIN", ta: "ஆசிரியர் PIN", hi: "शिक्षक PIN" },
  enter: { en: "Enter", ta: "உள்ளிடு", hi: "प्रवेश" },
  exportReport: { en: "Export report", ta: "அறிக்கையை ஏற்றுமதி செய்", hi: "रिपोर्ट निर्यात करें" },
  back: { en: "Back", ta: "பின்", hi: "वापस" },
} as const;

export type Key = keyof typeof S;
export const t = (k: Key, l: UiLang): string => S[k][l];

export const SPEECH_LOCALE: Record<Lang, string> = { en: "en-IN", ta: "ta-IN", "ta-en": "en-IN", hi: "hi-IN" };
export const TTS_LOCALE: Record<Lang, string> = { en: "en-IN", ta: "ta-IN", "ta-en": "en-IN", hi: "hi-IN" };
export const LANG_LABEL: Record<Lang, string> = {
  en: "English", ta: "தமிழ் (Tamil)", "ta-en": "Tanglish (தமிழ் + English)", hi: "हिन्दी (Hindi)",
};
export const ERROR_LABEL: Record<string, string> = {
  one_side_only: "Operation applied to one side only", sign_error: "Sign error",
  arithmetic_error: "Arithmetic error", not_equivalent: "Not equivalent", unparseable: "Could not be parsed",
  no_progress: "No progress (same equation)", revisits_earlier: "Returned to an earlier step",
  claim_mismatch: "Claim does not match the spoken operation",
  distribution_error: "Bracket distribution error", bracket_error: "Bracket dropped or retained incorrectly",
};
