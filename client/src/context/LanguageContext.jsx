import { createContext, useContext, useState } from 'react';

const LanguageContext = createContext(null);

const TRANSLATIONS = {
  en: {
    online: 'Online',
    offline: 'Offline',
    savedNotSent: 'Saved, not sent',
    sosPrompt: 'Press to send your location',
    sosSending: 'Sending...',
    call112: 'Call 112',
    chooseAfterNote: 'You can pick the emergency type right after sending SOS.',
    medical: 'Medical',
    accident: 'Accident',
    floodCyclone: 'Flood or Cyclone',
    urgentBlood: 'Urgent Blood',
    iAmSafe: 'I am safe',
    findShelter: 'Find Shelter',
    nearbyHelp: 'Nearby help',
    navHome: 'Home',
    navShelters: 'Shelters',
    navStatus: 'Status',
    navProfile: 'Profile',
    login: 'Login',
    register: 'Register',
  },
  hi: {
    online: 'ऑनलाइन',
    offline: 'ऑफ़लाइन',
    savedNotSent: 'सहेजा गया, भेजा नहीं',
    sosPrompt: 'अपना स्थान भेजने के लिए दबाएँ',
    sosSending: 'भेजा जा रहा है...',
    call112: '112 पर कॉल करें',
    chooseAfterNote: 'SOS भेजने के बाद आपातकाल का प्रकार चुन सकते हैं।',
    medical: 'चिकित्सा',
    accident: 'दुर्घटना',
    floodCyclone: 'बाढ़ / तूफान',
    urgentBlood: 'तुरंत रक्त',
    iAmSafe: 'मैं सुरक्षित हूँ',
    findShelter: 'आश्रय खोजें',
    nearbyHelp: 'नज़दीकी मदद',
    navHome: 'होम',
    navShelters: 'आश्रय',
    navStatus: 'स्थिति',
    navProfile: 'प्रोफ़ाइल',
    login: 'लॉगिन',
    register: 'रजिस्टर',
  },
  bn: {
    online: 'অনলাইন',
    offline: 'অফলাইন',
    savedNotSent: 'সংরক্ষিত, পাঠানো হয়নি',
    sosPrompt: 'আপনার অবস্থান পাঠাতে চাপুন',
    sosSending: 'পাঠানো হচ্ছে...',
    call112: '112-এ কল করুন',
    chooseAfterNote: 'SOS পাঠানোর পর জরুরি ধরন বেছে নিতে পারবেন।',
    medical: 'চিকিৎসা',
    accident: 'দুর্ঘটনা',
    floodCyclone: 'বন্যা / ঘূর্ণিঝড়',
    urgentBlood: 'জরুরি রক্ত',
    iAmSafe: 'আমি নিরাপদ',
    findShelter: 'আশ্রয় খুঁজুন',
    nearbyHelp: 'কাছাকাছি সাহায্য',
    navHome: 'হোম',
    navShelters: 'আশ্রয়',
    navStatus: 'অবস্থা',
    navProfile: 'প্রোফাইল',
    login: 'লগইন',
    register: 'রেজিস্টার',
  },
};

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem('lifelink_lang');
      return saved && TRANSLATIONS[saved] ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  function setLang(next) {
    if (!TRANSLATIONS[next]) return;
    setLangState(next);
    try {
      localStorage.setItem('lifelink_lang', next);
    } catch {
      // Ignore storage errors
    }
  }

  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return { lang: 'en', setLang: () => {}, t: TRANSLATIONS.en };
  }
  return ctx;
}
