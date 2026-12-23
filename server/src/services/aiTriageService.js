import { SOSAlert, EMERGENCY_TYPES, SEVERITY_LEVELS } from '../models/SOSAlert.js';
import { Dispatch } from '../models/Dispatch.js';
import { getIO } from '../config/socket.js';
import { routeAlertServices } from './routingService.js';

const SEVERITY_RANK = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

const AI_TIMEOUT_MS = 6000;

/**
 * Simple Unicode script detection for English/Hinglish, Hindi (Devanagari), and Bengali.
 */
function detectLanguage(text) {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  return 'en';
}

/**
 * Reliable offline/no-key keyword triage supporting:
 * - English
 * - Hinglish (Romanized Hindi, e.g. "aag lagi hai", "baadh aa gayi", "khoon chahiye")
 * - Hindi Devanagari (e.g. "आग लगी है", "बाढ़")
 * - Bengali (e.g. "আগুন লেগেছে", "বন্যা")
 */
export function keywordTriage(text) {
  const lower = String(text || '').toLowerCase();
  const language = detectLanguage(lower);

  const rules = [
    {
      type: 'fire',
      severity: 'critical',
      words: [
        // English
        'fire', 'burning', 'flames', 'smoke', 'short circuit', 'gas leak', 'blast', 'explosion', 'burnt',
        // Hinglish
        'aag', 'aag lagi', 'aag lag', 'jal raha', 'jal rahi', 'jal gaya', 'dhua', 'dhuan', 'cylinder blast',
        // Hindi
        'आग', 'आग लगी', 'जल रहा', 'जल रही', 'धुआं', 'धुआँ', 'गैस लीक', 'धमाका', 'विस्फोट',
        // Bengali
        'আগুন', 'আগুন লেগেছে', 'পুড়ছে', 'ধোঁয়া', 'বিস্ফোরণ', 'গ্যাস লিক',
      ],
    },
    {
      type: 'building_collapse',
      severity: 'critical',
      words: [
        'collapse', 'trapped', 'rubble', 'building fell', 'debris', 'wall fell',
        'building gir', 'makan gir', 'diwar gir', 'malba', 'dab gaya', 'dabe hue', 'phas gaye',
        'मलबे', 'इमारत गिरी', 'इमारत गिर', 'दबे', 'छत गिरी', 'मकान गिरा',
        'ধসে', 'বাড়ি ভেঙে', 'ভবন ধস', 'আটকা', 'চাপা পড়ে',
      ],
    },
    {
      type: 'flood',
      severity: 'high',
      words: [
        'flood', 'water rising', 'submerged', 'drowning', 'boat', 'waterlogged',
        'baadh', 'badh', 'paani bhar', 'pani bhar', 'doob raha', 'doob rahi', 'naav',
        'बाढ़', 'पानी भर', 'डूब', 'जलभराव',
        'বন্যা', 'জল জমে', 'ডুবে', 'নৌকা', 'জল বাড়ছে',
      ],
    },
    {
      type: 'cyclone',
      severity: 'high',
      words: [
        'cyclone', 'storm', 'hurricane', 'tree fell', 'roof blown', 'wind',
        'toofan', 'tufan', 'aandhi', 'ped gir', 'chakrawat',
        'तूफान', 'चक्रवात', 'आंधी', 'पेड़ गिरा',
        'ঘূর্ণিঝড়', 'ঝড়', 'আমফান', 'গাছ পড়েছে',
      ],
    },
    {
      type: 'blood_request',
      severity: 'critical',
      words: [
        'blood', 'donor', 'transfusion', 'o-', 'o+', 'a+', 'a-', 'b+', 'b-', 'ab+', 'ab-',
        'khoon', 'khun', 'rakt', 'blood chahiye',
        'खून', 'रक्त', 'ब्लड',
        'রক্ত', 'রক্তদাতা', 'ব্লাড',
      ],
    },
    {
      type: 'accident',
      severity: 'high',
      words: [
        'accident', 'crash', 'collision', 'bike', 'car hit', 'bus', 'bleeding', 'fracture', 'road',
        'takkar', 'ghayal', 'chot', 'khoon beh', 'bike gir', 'car takkar',
        'एक्सीडेंट', 'दुर्घटना', 'टक्कर', 'खून बह', 'घायल',
        'দুর্ঘটনা', 'অ্যাক্সিডেন্ট', 'ধাক্কা', 'আহত', 'রক্তপাত',
      ],
    },
    {
      type: 'medical',
      severity: 'high',
      words: [
        'heart attack', 'chest pain', 'unconscious', 'breathing', 'stroke', 'seizure', 'medical', 'pregnant', 'fever', 'ambulance', 'hospital',
        'behosh', 'saans', 'seene me dard', 'tabiyat kharab', 'dil ka daura', 'bimar', 'dawai',
        'दिल का दौरा', 'सीने में दर्द', 'बेहोश', 'सांस', 'अस्पताल', 'एम्बुलेंस', 'गर्भवती',
        'হার্ট অ্যাটাক', 'বুকে ব্যথা', 'অজ্ঞান', 'শ্বাসকষ্ট', 'হাসপাতাল', 'অ্যাম্বুলেন্স',
      ],
    },
  ];

  const criticalBoostWords = [
    'unconscious', 'not breathing', 'heart attack', 'heavy bleeding', 'trapped', 'dying', 'critical', 'urgent', 'child', 'children', 'pregnant',
    'bahut tez', 'jaldi', 'bachao', 'help', 'behosh', 'mar raha', 'aag', 'blast',
    'बेहोश', 'सांस नहीं', 'गंभीर', 'तुरंत', 'बच्चे', 'बच्चा', 'बचाओ',
    'অজ্ঞান', 'শ্বাস নিচ্ছে না', 'গুরুতর', 'তাড়াতাড়ি', 'বাচ্চা', 'শিশু', 'বাঁচাও',
  ];

  let suggestedType = 'unknown';
  let suggestedSeverity = 'high'; // Safe default: never lower priority

  for (const rule of rules) {
    if (rule.words.some((w) => lower.includes(w))) {
      suggestedType = rule.type;
      suggestedSeverity = rule.severity;
      break;
    }
  }

  if (criticalBoostWords.some((w) => lower.includes(w))) {
    suggestedSeverity = 'critical';
  }

  const langLabel = language === 'bn' ? 'Bengali' : language === 'hi' ? 'Hindi' : 'English/Hinglish';
  const snippet = text.trim().slice(0, 110);
  const summary =
    suggestedType === 'unknown'
      ? `[${langLabel}] Citizen note: "${snippet}"`
      : `[${langLabel}] Detected ${suggestedType.replace('_', ' ')} (${suggestedSeverity}): "${snippet}"`;

  return {
    language,
    suggestedType,
    suggestedSeverity,
    summary,
    source: 'keyword_fallback',
  };
}

/**
 * Calls Google Gemini API strictly from the server with a 6s timeout.
 * Falls back cleanly to multilingual keyword triage if no key is set or API fails.
 */
async function callGeminiTriage(text) {
  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) {
    return keywordTriage(text);
  }

  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = [
    'You are an emergency triage assistant for India.',
    'Analyze the following emergency text (may be English, Hinglish like "aag lagi hai", Hindi, or Bengali).',
    'Examples: "aag lagi hai" -> fire (critical), "baadh aa gayi" -> flood (high), "khoon chahiye" -> blood_request (critical).',
    'Respond with STRICT JSON only (no markdown fences) containing:',
    '- "language": "en", "hi", or "bn"',
    `- "suggestedType": one of ${JSON.stringify(EMERGENCY_TYPES)}`,
    `- "suggestedSeverity": one of ${JSON.stringify(SEVERITY_LEVELS)}`,
    '- "summary": concise English summary under 25 words for responders',
    '',
    `Emergency text: ${text}`,
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini HTTP ${response.status}`);
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);

    const suggestedType = EMERGENCY_TYPES.includes(parsed.suggestedType)
      ? parsed.suggestedType
      : 'unknown';
    const suggestedSeverity = SEVERITY_LEVELS.includes(parsed.suggestedSeverity)
      ? parsed.suggestedSeverity
      : 'high';
    const language = ['en', 'hi', 'bn'].includes(parsed.language)
      ? parsed.language
      : detectLanguage(text);
    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim().slice(0, 240)
        : text.trim().slice(0, 110);

    return {
      language,
      suggestedType,
      suggestedSeverity,
      summary,
      source: 'gemini',
    };
  } catch (err) {
    console.warn('[AI TRIAGE] Gemini unavailable, using keyword fallback:', err.message);
    return keywordTriage(text);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs asynchronously AFTER the SOS HTTP response has already been sent.
 * Safety guarantees:
 *   1. NEVER delays SOS creation or detail saves.
 *   2. NEVER lowers alert.severity (monotonic upgrade only).
 *   3. IMMEDIATELY routes suitable units (e.g., Fire Station for "aag lagi hai")
 *      when emergencyType was still 'unknown'!
 */
export function scheduleAsyncTriage(alertId) {
  setImmediate(async () => {
    try {
      const alert = await SOSAlert.findById(alertId);
      if (!alert || !alert.descriptionText || !alert.descriptionText.trim()) {
        return;
      }

      alert.aiTriage = {
        ...alert.aiTriage,
        status: 'pending',
      };
      await alert.save();

      const result = await callGeminiTriage(alert.descriptionText);

      // Re-fetch fresh document to avoid clobbering concurrent user updates
      const fresh = await SOSAlert.findById(alertId).populate('createdBy', 'name email phone');
      if (!fresh) return;

      // MONOTONIC PRIORITY RULE: AI can upgrade severity, NEVER lower it!
      const currentRank = SEVERITY_RANK[fresh.severity] ?? SEVERITY_RANK.high;
      const suggestedRank = SEVERITY_RANK[result.suggestedSeverity] ?? SEVERITY_RANK.high;
      if (suggestedRank > currentRank) {
        fresh.severity = result.suggestedSeverity;
      }

      // Auto-assign emergencyType and immediately connect matching units (e.g., Fire Station)
      // ONLY if user hasn't explicitly picked a type yet ('unknown').
      let autoRouted = false;
      if (fresh.emergencyType === 'unknown' && result.suggestedType !== 'unknown') {
        fresh.emergencyType = result.suggestedType;
        autoRouted = true;
      }

      fresh.aiTriage = {
        status: 'done',
        language: result.language,
        suggestedType: result.suggestedType,
        suggestedSeverity: result.suggestedSeverity,
        summary: `${result.summary} [${result.source === 'gemini' ? 'AI' : 'Keyword AI'}]`,
        processedAt: new Date(),
      };

      await fresh.save();

      // Immediately dispatch suitable units (e.g., local fire station for fire!)
      if (autoRouted || result.suggestedType !== 'unknown') {
        const previousType = fresh.emergencyType;
        if (autoRouted) {
          await routeAlertServices(fresh);
        } else if (fresh.emergencyType === previousType && result.suggestedType === 'fire') {
          await routeAlertServices(fresh);
        }
      }

      const io = getIO();
      if (io) {
        const alertData = fresh.toSafeJSON();
        io.to(`alert:${fresh._id.toString()}`).emit('sos:triage_updated', {
          alert: alertData,
          autoRouted,
        });
        io.to('admin:ops').emit('sos:triage_updated', {
          alert: alertData,
          autoRouted,
        });

        const dispatches = await Dispatch.find({ alertId: fresh._id });
        const notifiedIds = new Set();
        for (const d of dispatches) {
          if (d.currentCandidateId) notifiedIds.add(d.currentCandidateId.toString());
          if (d.acceptedBy) notifiedIds.add(d.acceptedBy.toString());
        }
        for (const uid of notifiedIds) {
          io.to(`user:${uid}`).emit('sos:triage_updated', { alert: alertData });
        }
      }
    } catch (err) {
      console.warn('[AI TRIAGE] Non-fatal error:', err.message);
      await SOSAlert.findByIdAndUpdate(alertId, {
        $set: { 'aiTriage.status': 'failed' },
      }).catch(() => {});
    }
  });
}
