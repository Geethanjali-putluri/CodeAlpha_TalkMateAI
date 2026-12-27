'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Cloud,
  Copy,
  Download,
  HardDrive,
  Languages,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  Settings,
  SpellCheck2,
  Square,
  Star,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import {
  getLanguageDir,
  getLanguageName,
  getSpeechLocale,
  getToneLabel,
  MAX_TEXT_LENGTH,
  TONE_OPTIONS,
  type ToneId,
} from '@/lib/languages';
import type {
  ApiErrorBody,
  GrammarRefineResponse,
  ToneRefineResponse,
  TranslateApiResponse,
} from '@/lib/types';
import { LanguageSelector } from './LanguageSelector';
import { useTranslationsStore } from './TranslationsProvider';
import { useToast } from './ToastProvider';

// Browser SpeechRecognition typing (not included in default TypeScript DOM lib in all versions)
interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionErrorEventLike {
  error: string;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

interface PanelErrorState {
  message: string;
  code: string;
  setupHint?: string;
}

export function TranslatorWorkspace() {
  const {
    preferences,
    storageMode,
    health,
    loadingRecords,
    reopenDraft,
    setReopenDraft,
    saveTranslation,
    toggleFavourite,
    updateRecordTone,
    records,
  } = useTranslationsStore();
  const { showToast } = useToast();

  const [sourceLang, setSourceLang] = useState<string>(
    () => reopenDraft?.sourceLang ?? preferences.defaultSourceLang
  );
  const [targetLang, setTargetLang] = useState<string>(
    () => reopenDraft?.targetLang ?? preferences.defaultTargetLang
  );
  const [tone, setTone] = useState<ToneId>(
    () => reopenDraft?.tone ?? preferences.defaultTone
  );

  const [sourceText, setSourceText] = useState(() => reopenDraft?.sourceText ?? '');
  const [translatedText, setTranslatedText] = useState(() => reopenDraft?.translatedText ?? '');
  const [baseTranslatedText, setBaseTranslatedText] = useState(() => reopenDraft?.translatedText ?? '');
  const [detectedLang, setDetectedLang] = useState<string | undefined>(
    () => reopenDraft?.detectedSourceLang
  );
  const [appliedTone, setAppliedTone] = useState<ToneId>(() => reopenDraft?.tone ?? 'neutral');
  const [toneNote, setToneNote] = useState<string | null>(null);
  const [currentRecordId, setCurrentRecordId] = useState<string | null>(() => reopenDraft?.id ?? null);
  const [usedGrammarFix, setUsedGrammarFix] = useState(() => reopenDraft?.usedGrammarFix ?? false);

  // Non-destructive grammar correction state (keeps original input unchanged)
  const [grammarChecking, setGrammarChecking] = useState(false);
  const [grammarResult, setGrammarResult] = useState<GrammarRefineResponse | null>(null);
  const [grammarError, setGrammarError] = useState<PanelErrorState | null>(null);

  const [translating, setTranslating] = useState(false);
  const [refiningTone, setRefiningTone] = useState(false);
  const [errorState, setErrorState] = useState<PanelErrorState | null>(null);

  const [copiedSource, setCopiedSource] = useState(false);
  const [copiedOutput, setCopiedOutput] = useState(false);

  // Voice input (Speech Recognition)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const subscribeNoop = useCallback(() => () => {}, []);
  const speechRecognitionSupported = useSyncExternalStore(
    subscribeNoop,
    () => Boolean(getSpeechRecognitionCtor()),
    () => null
  );

  // Voice output (Browser Speech Synthesis + Server-side Gemini TTS fallback)
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsMessage, setTtsMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<{ key: string; url: string } | null>(null);
  const playbackSessionRef = useRef(0);
  const speakTextRef = useRef<((text: string, langCode: string) => Promise<void>) | null>(null);
  const speechSynthesisSupported = useSyncExternalStore(
    subscribeNoop,
    () => typeof window !== 'undefined' && 'speechSynthesis' in window,
    () => null
  );

  const activeRecord = currentRecordId ? records.find((r) => r.id === currentRecordId) : undefined;
  const isCurrentFav = Boolean(activeRecord?.isFavourite);

  // Load browser speech synthesis voices via voiceschanged and clean up on unmount
  useEffect(() => {
    const synth = typeof window !== 'undefined' && 'speechSynthesis' in window
      ? window.speechSynthesis
      : null;

    const loadVoices = () => {
      if (!synth) return;
      const list = synth.getVoices();
      if (list.length > 0) {
        voicesRef.current = list;
      }
    };

    if (synth) {
      loadVoices();
      synth.addEventListener('voiceschanged', loadVoices);
    }

    return () => {
      playbackSessionRef.current += 1;
      recognitionRef.current?.stop();
      if (synth) {
        synth.removeEventListener('voiceschanged', loadVoices);
        synth.cancel();
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (ttsCacheRef.current) {
        URL.revokeObjectURL(ttsCacheRef.current.url);
        ttsCacheRef.current = null;
      }
    };
  }, []);

  // Clear consumed reopenDraft handoff and notify user
  const draftNotifiedRef = useRef(false);
  useEffect(() => {
    if (!reopenDraft || draftNotifiedRef.current) return;
    draftNotifiedRef.current = true;
    setReopenDraft(null);
    showToast('Loaded translation into workspace', 'info');
  }, [reopenDraft, setReopenDraft, showToast]);

  // Sync defaults once async preferences finish loading (when workspace is still empty)
  const appliedPrefsRef = useRef(false);
  useEffect(() => {
    if (appliedPrefsRef.current || loadingRecords) return;
    appliedPrefsRef.current = true;
    if (sourceText || translatedText || reopenDraft) return;
    const raf = window.requestAnimationFrame(() => {
      setSourceLang(preferences.defaultSourceLang);
      setTargetLang(preferences.defaultTargetLang);
      setTone(preferences.defaultTone);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [
    loadingRecords,
    preferences.defaultSourceLang,
    preferences.defaultTargetLang,
    preferences.defaultTone,
    reopenDraft,
    sourceText,
    translatedText,
  ]);

  const stopSpeaking = useCallback(() => {
    playbackSessionRef.current += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setIsSpeaking(false);
    setTtsLoading(false);
  }, []);

  const stopRecording = useCallback(() => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsRecording(false);
  }, []);

  const runToneRefinement = useCallback(
    async (opts: {
      originalText: string;
      candidateTranslation: string;
      srcLang: string;
      tgtLang: string;
      desiredTone: ToneId;
      recordId?: string | null;
      quietError?: boolean;
    }): Promise<ToneRefineResponse | null> => {
      setRefiningTone(true);
      try {
        const res = await fetch('/api/refine', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'tone',
            originalText: opts.originalText,
            translatedText: opts.candidateTranslation,
            sourceLang: opts.srcLang,
            targetLang: opts.tgtLang,
            tone: opts.desiredTone,
          }),
        });
        const data = (await res.json()) as ToneRefineResponse & ApiErrorBody;
        if (!res.ok) {
          if (!opts.quietError) {
            setErrorState({
              message: data.error || 'Could not apply tone adjustment.',
              code: data.code || 'TONE_ERROR',
              setupHint: data.setupHint,
            });
          } else {
            showToast(
              data.code === 'GEMINI_NOT_CONFIGURED'
                ? 'Translated with neutral phrasing. Add GEMINI_API_KEY for tone refinement.'
                : data.error || 'Tone adjustment skipped.',
              'info'
            );
          }
          return null;
        }
        setTranslatedText(data.refinedText);
        setAppliedTone(data.appliedTone);
        setToneNote(data.notes);
        if (opts.recordId) {
          await updateRecordTone(opts.recordId, {
            translatedText: data.refinedText,
            tone: data.appliedTone,
            usedToneRefinement: true,
            provider: 'gemini',
          });
        }
        return data;
      } catch {
        if (!opts.quietError) {
          setErrorState({
            message: 'Network error while refining tone. Please try again.',
            code: 'NETWORK_ERROR',
          });
        }
        return null;
      } finally {
        setRefiningTone(false);
      }
    },
    [showToast, updateRecordTone]
  );

  const handleTranslate = useCallback(
    async (textOverride?: string, grammarApplied = false) => {
      const textToTranslate = (textOverride ?? sourceText).trim();
      if (!textToTranslate) return;

      stopSpeaking();
      setTranslating(true);
      setErrorState(null);
      setToneNote(null);
      setTtsMessage(null);

      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: textToTranslate,
            sourceLang,
            targetLang,
          }),
        });

        const data = (await res.json()) as TranslateApiResponse & ApiErrorBody;

        if (!res.ok) {
          setErrorState({
            message: data.error || 'Translation failed. Please try again.',
            code: data.code || 'TRANSLATE_ERROR',
            setupHint: data.setupHint,
          });
          setTranslatedText('');
          setBaseTranslatedText('');
          setCurrentRecordId(null);
          return;
        }

        const effectiveDetected = data.detectedSourceLang ?? (sourceLang !== 'auto' ? sourceLang : undefined);
        setDetectedLang(effectiveDetected);
        setBaseTranslatedText(data.translatedText);

        let finalText = data.translatedText;
        let finalTone: ToneId = 'neutral';
        let usedTone = false;

        // If user selected a non-neutral tone and Gemini is configured, automatically refine
        if (tone !== 'neutral') {
          const toneRes = await runToneRefinement({
            originalText: textToTranslate,
            candidateTranslation: data.translatedText,
            srcLang: effectiveDetected ?? sourceLang,
            tgtLang: targetLang,
            desiredTone: tone,
            quietError: true,
          });
          if (toneRes) {
            finalText = toneRes.refinedText;
            finalTone = toneRes.appliedTone;
            usedTone = true;
          }
        }

        setTranslatedText(finalText);
        setAppliedTone(finalTone);
        setUsedGrammarFix(grammarApplied);
        setTranslating(false);

        if (preferences.autoReadAloud) {
          stopRecording();
          void speakTextRef.current?.(finalText, targetLang);
        }

        const saved = await saveTranslation({
          sourceText: sourceText.trim(),
          correctedSourceText: grammarApplied ? textToTranslate : undefined,
          translatedText: finalText,
          sourceLang,
          detectedSourceLang: effectiveDetected,
          targetLang,
          tone: finalTone,
          usedGrammarFix: grammarApplied,
          usedToneRefinement: usedTone,
          provider: 'gemini',
        });
        setCurrentRecordId(saved.id);
        showToast(
          storageMode === 'firebase' ? 'Translation saved to cloud history' : 'Translation saved locally',
          'success'
        );
      } catch {
        setErrorState({
          message: 'Unable to reach the translation server. Check your connection and try again.',
          code: 'NETWORK_ERROR',
        });
      } finally {
        setTranslating(false);
      }
    },
    [
      sourceText,
      sourceLang,
      targetLang,
      tone,
      preferences.autoReadAloud,
      stopSpeaking,
      stopRecording,
      runToneRefinement,
      saveTranslation,
      showToast,
      storageMode,
    ]
  );

  const handleApplyToneOnly = async () => {
    const base = baseTranslatedText || translatedText;
    if (!base || !sourceText.trim()) return;
    setErrorState(null);
    const refined = await runToneRefinement({
      originalText: sourceText.trim(),
      candidateTranslation: base,
      srcLang: detectedLang ?? sourceLang,
      tgtLang: targetLang,
      desiredTone: tone,
      recordId: currentRecordId,
      quietError: false,
    });
    if (refined) {
      showToast(`Updated tone to ${getToneLabel(refined.appliedTone)}`, 'success');
    }
  };

  const handleGrammarCheck = async () => {
    if (!sourceText.trim()) return;
    setGrammarChecking(true);
    setGrammarError(null);
    setGrammarResult(null);

    try {
      const res = await fetch('/api/refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'grammar',
          text: sourceText.trim(),
          sourceLang: detectedLang ?? sourceLang,
        }),
      });
      const data = (await res.json()) as GrammarRefineResponse & ApiErrorBody;
      if (!res.ok) {
        setGrammarError({
          message: data.error || 'Could not check grammar right now.',
          code: data.code || 'GRAMMAR_ERROR',
          setupHint: data.setupHint,
        });
        return;
      }
      setGrammarResult(data);
    } catch {
      setGrammarError({
        message: 'Network error while checking grammar. Please try again.',
        code: 'NETWORK_ERROR',
      });
    } finally {
      setGrammarChecking(false);
    }
  };

  const handleSwapLanguages = () => {
    const nextSource = targetLang;
    const nextTarget =
      sourceLang === 'auto' ? (detectedLang && detectedLang !== targetLang ? detectedLang : 'en') : sourceLang;
    if (nextSource === nextTarget) return;

    setSourceLang(nextSource);
    setTargetLang(nextTarget);
    setDetectedLang(undefined);

    if (translatedText) {
      setSourceText(translatedText.slice(0, MAX_TEXT_LENGTH));
      setTranslatedText(sourceText);
      setBaseTranslatedText(sourceText);
      setCurrentRecordId(null);
      setGrammarResult(null);
      setToneNote(null);
    }
  };

  const handleToggleVoiceInput = () => {
    setVoiceMessage(null);
    if (isRecording) {
      stopRecording();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceMessage(
        'Voice input is not supported in this browser. Try Chrome, Edge, or Safari on desktop or mobile.'
      );
      return;
    }

    const recognition = new Ctor();
    const locale = getSpeechLocale(sourceLang === 'auto' ? detectedLang ?? 'en' : sourceLang);
    recognition.lang = locale;
    recognition.continuous = true;
    recognition.interimResults = true;

    const baseText = sourceText ? `${sourceText.trimEnd()} ` : '';
    let finalized = '';

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const transcript = event.results[i][0]?.transcript ?? '';
        if (event.results[i].isFinal) {
          finalized += `${transcript} `;
        } else {
          interim += transcript;
        }
      }
      const combined = `${baseText}${finalized}${interim}`.slice(0, MAX_TEXT_LENGTH);
      setSourceText(combined);
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setVoiceMessage('Microphone permission was denied. Allow microphone access in your browser settings.');
      } else if (event.error === 'language-not-supported') {
        setVoiceMessage(
          `Voice dictation for ${getLanguageName(sourceLang)} (${locale}) is not supported by this browser.`
        );
      } else if (event.error === 'no-speech') {
        setVoiceMessage('No speech detected. Please try speaking closer to your microphone.');
      } else if (event.error !== 'aborted') {
        setVoiceMessage('Voice dictation stopped unexpectedly. Please try again.');
      }
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    try {
      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
    } catch {
      setVoiceMessage('Could not start microphone dictation. Check browser permissions and try again.');
      setIsRecording(false);
    }
  };

  const findCompatibleVoice = useCallback((langCode: string, locale: string): SpeechSynthesisVoice | null => {
    const synth = typeof window !== 'undefined' && 'speechSynthesis' in window
      ? window.speechSynthesis
      : null;
    if (!synth) return null;

    const latest = synth.getVoices();
    const pool = latest.length > 0 ? latest : voicesRef.current;
    if (latest.length > 0) voicesRef.current = latest;
    if (pool.length === 0) return null;

    const norm = (v: string) => v.toLowerCase().replace(/_/g, '-');
    const targetLocale = norm(locale);
    const targetBase = norm(langCode).split('-')[0];
    const langName = getLanguageName(langCode).toLowerCase();

    return (
      pool.find((v) => norm(v.lang) === targetLocale) ??
      pool.find((v) => norm(v.lang).startsWith(`${targetBase}-`) || norm(v.lang) === targetBase) ??
      pool.find((v) => v.name.toLowerCase().includes(langName)) ??
      null
    );
  }, []);

  const playServerTtsFallback = useCallback(
    async (
      text: string,
      langCode: string,
      locale: string,
      sessionId: number,
      reasonNotice?: string
    ) => {
      const cacheKey = `${locale}::${text}`;
      const languageName = getLanguageName(langCode);

      try {
        let audioUrl: string;
        if (ttsCacheRef.current?.key === cacheKey) {
          audioUrl = ttsCacheRef.current.url;
        } else {
          setTtsLoading(true);
          if (reasonNotice) {
            setTtsMessage({ text: reasonNotice, isError: false });
          }

          const res = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: text.slice(0, 2000), lang: langCode }),
          });

          if (sessionId !== playbackSessionRef.current) return;

          if (!res.ok) {
            const errBody = (await res.json().catch(() => ({}))) as Partial<ApiErrorBody>;
            const msg =
              errBody.error ||
              `Browser speech synthesis does not support ${languageName} (${locale}) and server-side audio failed.`;
            setTtsMessage({ text: msg, isError: true });
            showToast(msg, 'error');
            setTtsLoading(false);
            setIsSpeaking(false);
            return;
          }

          const blob = await res.blob();
          if (sessionId !== playbackSessionRef.current) return;

          audioUrl = URL.createObjectURL(blob);
          if (ttsCacheRef.current && ttsCacheRef.current.url !== audioUrl) {
            URL.revokeObjectURL(ttsCacheRef.current.url);
          }
          ttsCacheRef.current = { key: cacheKey, url: audioUrl };
        }

        if (sessionId !== playbackSessionRef.current) return;

        // Stop microphone before starting audio playback to avoid feedback loops
        stopRecording();

        const audio = new Audio(audioUrl);
        audio.playbackRate = preferences.speechRate;
        audioRef.current = audio;

        audio.onended = () => {
          if (audioRef.current === audio) {
            audioRef.current = null;
          }
          if (sessionId === playbackSessionRef.current) {
            setIsSpeaking(false);
          }
        };
        audio.onerror = () => {
          if (audioRef.current === audio) {
            audioRef.current = null;
          }
          if (sessionId !== playbackSessionRef.current) return;
          setIsSpeaking(false);
          const msg = `Could not play ${languageName} audio in this browser.`;
          setTtsMessage({ text: msg, isError: true });
          showToast(msg, 'error');
        };

        try {
          await audio.play();
        } catch (playErr) {
          if (audioRef.current === audio) {
            audioRef.current = null;
          }
          if (sessionId !== playbackSessionRef.current) return;
          setTtsLoading(false);
          setIsSpeaking(false);
          if (playErr instanceof DOMException && playErr.name === 'NotAllowedError') {
            setTtsMessage({
              text: `Auto-play was blocked by your browser. Click Listen to hear the ${languageName} (${locale}) translation.`,
              isError: false,
            });
            return;
          }
          const msg = `Could not play ${languageName} audio in this browser.`;
          setTtsMessage({ text: msg, isError: true });
          showToast(msg, 'error');
          return;
        }

        if (sessionId !== playbackSessionRef.current) {
          audio.pause();
          if (audioRef.current === audio) {
            audioRef.current = null;
          }
          return;
        }

        setTtsLoading(false);
        setIsSpeaking(true);
        setTtsMessage({
          text: `Playing ${languageName} (${locale}) using TalkMate server voice.`,
          isError: false,
        });
      } catch {
        if (sessionId !== playbackSessionRef.current) return;
        setTtsLoading(false);
        setIsSpeaking(false);
        const msg = `Could not load ${languageName} audio playback. Check your connection and try again.`;
        setTtsMessage({ text: msg, isError: true });
        showToast(msg, 'error');
      }
    },
    [preferences.speechRate, showToast, stopRecording]
  );

  const speakText = useCallback(
    async (text: string, langCode: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;

      // Stop microphone listening and any prior audio before starting a new playback session
      stopRecording();
      stopSpeaking();
      const sessionId = playbackSessionRef.current;

      setTtsMessage(null);
      const locale = getSpeechLocale(langCode); // e.g., 'te-IN' for Telugu
      const languageName = getLanguageName(langCode);

      // Ensure browser voices are loaded (wait briefly for voiceschanged if empty)
      const canUseBrowserSynth = typeof window !== 'undefined' && 'speechSynthesis' in window;
      if (canUseBrowserSynth && window.speechSynthesis.getVoices().length === 0) {
        await new Promise<void>((resolve) => {
          const synth = window.speechSynthesis;
          const finish = () => {
            synth.removeEventListener('voiceschanged', finish);
            clearTimeout(timer);
            resolve();
          };
          const timer = window.setTimeout(finish, 600);
          synth.addEventListener('voiceschanged', finish);
        });
      }

      if (sessionId !== playbackSessionRef.current) return;

      const compatibleVoice = canUseBrowserSynth ? findCompatibleVoice(langCode, locale) : null;

      // If the browser lacks a compatible voice (common for Telugu te-IN), use server-side TTS fallback.
      if (!canUseBrowserSynth || !compatibleVoice) {
        await playServerTtsFallback(
          cleaned,
          langCode,
          locale,
          sessionId,
          `No ${languageName} (${locale}) voice found in this browser — generating server-side audio...`
        );
        return;
      }

      stopRecording();
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = locale;
      utterance.voice = compatibleVoice;
      utterance.rate = preferences.speechRate;

      utterance.onend = () => {
        if (sessionId === playbackSessionRef.current) {
          setIsSpeaking(false);
        }
      };
      utterance.onerror = (event) => {
        if (sessionId !== playbackSessionRef.current) return;
        setIsSpeaking(false);
        if (event.error === 'not-allowed') {
          setTtsMessage({
            text: `Auto-play was blocked by your browser. Click Listen to hear the ${languageName} (${locale}) translation.`,
            isError: false,
          });
          return;
        }
        if (event.error === 'canceled' || event.error === 'interrupted') {
          return;
        }
        // Automatically fall back to server-side TTS if browser synthesis fails at playback time.
        void playServerTtsFallback(
          cleaned,
          langCode,
          locale,
          sessionId,
          `Browser ${languageName} speech playback failed — switching to server-side audio...`
        );
      };

      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    [findCompatibleVoice, playServerTtsFallback, preferences.speechRate, stopRecording, stopSpeaking]
  );

  useEffect(() => {
    speakTextRef.current = speakText;
  }, [speakText]);

  const handleToggleSpeak = async () => {
    if (!translatedText) return;
    if (isSpeaking || ttsLoading) {
      stopSpeaking();
      return;
    }
    await speakText(translatedText, targetLang);
  };

  const handleCopy = async (text: string, which: 'source' | 'output') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'source') {
        setCopiedSource(true);
        window.setTimeout(() => setCopiedSource(false), 1600);
      } else {
        setCopiedOutput(true);
        window.setTimeout(() => setCopiedOutput(false), 1600);
      }
      showToast('Copied to clipboard', 'success');
    } catch {
      showToast('Clipboard access failed. Copy manually with Ctrl+C / Cmd+C.', 'error');
    }
  };

  const handleDownload = () => {
    if (!translatedText) return;
    const srcLabel = getLanguageName(detectedLang ?? sourceLang);
    const tgtLabel = getLanguageName(targetLang);
    const content = [
      'TalkMate AI Translation',
      `From: ${srcLabel}`,
      `To: ${tgtLabel}`,
      `Tone: ${getToneLabel(appliedTone)}`,
      '',
      '--- Original ---',
      sourceText,
      '',
      '--- Translation ---',
      translatedText,
      '',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `talkmate-${targetLang}-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Downloaded translation as .txt', 'success');
  };

  const handleClear = () => {
    stopSpeaking();
    stopRecording();
    setSourceText('');
    setTranslatedText('');
    setBaseTranslatedText('');
    setDetectedLang(undefined);
    setCurrentRecordId(null);
    setErrorState(null);
    setGrammarResult(null);
    setGrammarError(null);
    setVoiceMessage(null);
    setTtsMessage(null);
    setToneNote(null);
    setUsedGrammarFix(false);
  };

  const toneChangedSinceOutput = Boolean(translatedText) && tone !== appliedTone;
  const isBusy = translating || refiningTone;
  const charCount = sourceText.length;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      {/* Compact Workspace Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Translator
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Speak any language, connect with everyone.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          {storageMode === 'firebase' ? (
            <Cloud className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          ) : (
            <HardDrive className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          )}
          <span>
            {storageMode === 'firebase'
              ? 'History synced to Firebase'
              : 'Local Storage fallback active'}
          </span>
        </div>
      </div>

      {/* Tone Controls Row */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Translation tone"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800/80"
        >
          {TONE_OPTIONS.map((opt) => {
            const active = tone === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTone(opt.id)}
                title={opt.description}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  active
                    ? 'bg-white text-indigo-700 shadow-sm dark:bg-[#131A2D] dark:text-indigo-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleGrammarCheck}
          disabled={!sourceText.trim() || grammarChecking}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-700 dark:bg-[#131A2D] dark:text-slate-200 dark:hover:border-indigo-500/60 dark:hover:text-indigo-300 transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap"
        >
          {grammarChecking ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <SpellCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {grammarChecking ? 'Checking grammar...' : 'Check grammar'}
        </button>
      </div>

      {/* Side-by-side Translation Panels */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-4 items-stretch">
        {/* Input Panel */}
        <section
          aria-label="Source text input"
          className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.03] dark:border-slate-800 dark:bg-[#131A2D] focus-within:border-indigo-400 dark:focus-within:border-indigo-500/70 transition-colors"
        >
          {/* Input Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 dark:border-slate-800/80">
            <LanguageSelector
              value={sourceLang}
              onChange={(code) => {
                setSourceLang(code);
                if (code !== 'auto') setDetectedLang(undefined);
              }}
              includeAuto
              detectedCode={sourceLang === 'auto' ? detectedLang : undefined}
              label="Select source language"
            />

            {sourceLang === 'auto' && detectedLang && (
              <span className="text-xs text-slate-500 dark:text-slate-400 pr-2 truncate">
                Detected: <strong className="font-medium text-slate-700 dark:text-slate-200">{getLanguageName(detectedLang)}</strong>
              </span>
            )}
          </div>

          {/* Textarea */}
          <div className="relative flex-1 p-4 sm:p-5">
            <textarea
              value={sourceText}
              onChange={(e) => {
                setSourceText(e.target.value.slice(0, MAX_TEXT_LENGTH));
                setVoiceMessage(null);
              }}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleTranslate();
                }
              }}
              maxLength={MAX_TEXT_LENGTH}
              dir={getLanguageDir(sourceLang === 'auto' ? detectedLang : sourceLang)}
              placeholder="Type, paste, or use the microphone to enter text..."
              aria-label="Text to translate"
              className="h-full min-h-[210px] lg:min-h-[270px] w-full resize-none bg-transparent text-base sm:text-[17px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-50 dark:placeholder:text-slate-500 tm-scroll"
            />
          </div>

          {/* Voice feedback / recording notice */}
          {(isRecording || voiceMessage) && (
            <div className="mx-4 mb-3 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700/80 dark:bg-slate-900/70">
              {isRecording ? (
                <>
                  <span className="mt-0.5 h-2 w-2 rounded-full bg-red-500 animate-pulse shrink-0" aria-hidden="true" />
                  <span className="text-slate-700 dark:text-slate-200">
                    Listening in <strong>{getLanguageName(sourceLang === 'auto' ? detectedLang ?? 'en' : sourceLang)}</strong>… click Stop when finished.
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span className="flex-1 text-slate-600 dark:text-slate-300">{voiceMessage}</span>
                  <button
                    type="button"
                    onClick={() => setVoiceMessage(null)}
                    aria-label="Dismiss voice message"
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          )}

          {/* Non-destructive Grammar Correction Suggestion */}
          {(grammarResult || grammarError) && (
            <div className="mx-4 mb-3 rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3 text-xs dark:border-indigo-500/30 dark:bg-indigo-950/30">
              {grammarError ? (
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-amber-800 dark:text-amber-300">
                      {grammarError.message}
                    </p>
                    {grammarError.setupHint && (
                      <p className="mt-1 text-slate-600 dark:text-slate-400">
                        {grammarError.setupHint}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setGrammarError(null)}
                    aria-label="Dismiss grammar error"
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : grammarResult ? (
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-indigo-900 dark:text-indigo-200">
                      {grammarResult.changed ? 'Suggested grammar improvement' : 'Grammar check complete'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setGrammarResult(null)}
                      aria-label="Dismiss grammar suggestion"
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{grammarResult.notes}</p>
                  {grammarResult.changed && (
                    <>
                      <p className="rounded-lg bg-white/90 px-2.5 py-2 text-sm text-slate-800 dark:bg-slate-900/80 dark:text-slate-100 border border-indigo-100 dark:border-slate-700/70">
                        {grammarResult.correctedText}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => void handleTranslate(grammarResult.correctedText, true)}
                          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 transition-colors"
                        >
                          Translate corrected version
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSourceText(grammarResult.correctedText.slice(0, MAX_TEXT_LENGTH));
                            setGrammarResult(null);
                            showToast('Replaced input with corrected text', 'info');
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                        >
                          Replace input
                        </button>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Original input remains unchanged
                        </span>
                      </div>
                    </>
                  )}
                </div>
              ) : null}
            </div>
          )}

          {/* Input Footer */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2.5 dark:border-slate-800/80">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleToggleVoiceInput}
                title={
                  isRecording
                    ? 'Stop voice input'
                    : speechRecognitionSupported === false
                      ? 'Voice input not supported in this browser'
                      : 'Start voice input'
                }
                aria-label={isRecording ? 'Stop voice input' : 'Start voice input'}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  isRecording
                    ? 'bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                {isRecording ? (
                  <>
                    <MicOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Stop</span>
                  </>
                ) : (
                  <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleCopy(sourceText, 'source')}
                disabled={!sourceText}
                aria-label="Copy source text"
                title="Copy source text"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition-colors disabled:opacity-40 disabled:pointer-events-none"
              >
                {copiedSource ? (
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={handleClear}
                disabled={!sourceText && !translatedText}
                aria-label="Clear text"
                title="Clear text"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition-colors disabled:opacity-40 disabled:pointer-events-none"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500 pr-1">
              {charCount.toLocaleString()} / {MAX_TEXT_LENGTH.toLocaleString()}
            </span>
          </div>
        </section>

        {/* Swap Button Column */}
        <div className="flex items-center justify-center py-0.5 lg:py-0">
          <button
            type="button"
            onClick={handleSwapLanguages}
            title="Swap languages"
            aria-label="Swap source and target languages"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:border-indigo-300 hover:text-indigo-600 active:scale-95 dark:border-slate-700 dark:bg-[#131A2D] dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-400 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <ArrowLeftRight className="h-4 w-4 rotate-90 lg:rotate-0" />
          </button>
        </div>

        {/* Output Panel */}
        <section
          aria-label="Translation output"
          className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-[#F3F5FC] shadow-sm shadow-slate-900/[0.02] dark:border-slate-800 dark:bg-[#10172B]"
        >
          {/* Output Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 px-3 py-2 dark:border-slate-800/80">
            <LanguageSelector
              value={targetLang}
              onChange={(code) => setTargetLang(code)}
              includeAuto={false}
              label="Select target language"
            />

            {translatedText && (
              <span className="text-xs text-slate-500 dark:text-slate-400 pr-2 whitespace-nowrap">
                Tone: <strong className="font-medium text-slate-700 dark:text-slate-200">{getToneLabel(appliedTone)}</strong>
              </span>
            )}
          </div>

          {/* Output Body */}
          <div className="relative flex-1 p-4 sm:p-5 min-h-[210px] lg:min-h-[270px] flex flex-col">
            {isBusy ? (
              <div className="space-y-3 py-1" aria-busy="true" aria-label="Translating">
                <div className="flex items-center gap-2 text-sm font-medium text-indigo-600 dark:text-indigo-400">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{refiningTone && !translating ? `Adapting to ${getToneLabel(tone).toLowerCase()} tone...` : 'Translating...'}</span>
                </div>
                <div className="h-4 w-5/6 rounded-md bg-slate-200/80 animate-pulse dark:bg-slate-800" />
                <div className="h-4 w-2/3 rounded-md bg-slate-200/70 animate-pulse dark:bg-slate-800/80" />
                <div className="h-4 w-1/2 rounded-md bg-slate-200/50 animate-pulse dark:bg-slate-800/60" />
              </div>
            ) : errorState ? (
              <div className="my-auto rounded-xl border border-amber-200/90 bg-white p-4 dark:border-amber-500/30 dark:bg-[#131A2D]">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <div className="min-w-0 space-y-1.5">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {errorState.code === 'TRANSLATION_NOT_CONFIGURED' || errorState.code === 'GEMINI_NOT_CONFIGURED'
                        ? 'API configuration required'
                        : 'Could not complete request'}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {errorState.message}
                    </p>
                    {errorState.setupHint && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {errorState.setupHint}
                      </p>
                    )}
                    <div className="pt-1 flex flex-wrap items-center gap-3">
                      <Link
                        href="/settings"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                      >
                        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                        Open setup status
                      </Link>
                      {errorState.code !== 'GEMINI_NOT_CONFIGURED' && (
                        <button
                          type="button"
                          onClick={() => void handleTranslate()}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Try again
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : translatedText ? (
              <div className="flex flex-1 flex-col justify-between gap-4">
                <p
                  dir={getLanguageDir(targetLang)}
                  className="whitespace-pre-wrap break-words text-base sm:text-[17px] leading-relaxed text-slate-900 dark:text-slate-50"
                >
                  {translatedText}
                </p>

                <div className="space-y-2">
                  {toneNote && (
                    <p className="text-xs text-indigo-700/80 dark:text-indigo-300/80">
                      {toneNote}
                    </p>
                  )}
                  {usedGrammarFix && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Translated from grammar-corrected version · Original input preserved
                    </p>
                  )}
                  {toneChangedSinceOutput && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex flex-wrap items-center gap-2 pt-1"
                    >
                      <button
                        type="button"
                        onClick={handleApplyToneOnly}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 border border-indigo-200 hover:bg-indigo-50 dark:bg-[#131A2D] dark:text-indigo-300 dark:border-indigo-500/40 dark:hover:bg-indigo-500/10 transition-colors"
                      >
                        <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Refine with {getToneLabel(tone)} tone
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTranslate()}
                        className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                      >
                        or translate again
                      </button>
                    </motion.div>
                  )}
                </div>
              </div>
            ) : (
              <div className="my-auto flex flex-col items-center justify-center py-6 text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-indigo-500 border border-slate-200/80 dark:bg-[#131A2D] dark:border-slate-800 dark:text-indigo-400">
                  <Languages className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Your translation will appear here
                </p>
                <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {health && !health.geminiConfigured
                    ? 'Configure GEMINI_API_KEY in Settings > Secrets to enable live translations.'
                    : 'Enter text on the left and press Translate or Ctrl+Enter.'}
                </p>
              </div>
            )}
          </div>

          {/* Audio playback notice / error */}
          {ttsMessage && (
            <div
              role={ttsMessage.isError ? 'alert' : 'status'}
              className={`mx-4 mb-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                ttsMessage.isError
                  ? 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200'
                  : 'border-slate-200/80 bg-white/80 text-slate-600 dark:border-slate-700/80 dark:bg-slate-900/60 dark:text-slate-300'
              }`}
            >
              {ttsMessage.isError ? (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              ) : (
                <Volume2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              )}
              <span className="flex-1 leading-relaxed">{ttsMessage.text}</span>
              <button
                type="button"
                onClick={() => setTtsMessage(null)}
                aria-label="Dismiss audio message"
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Output Footer */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 px-3 py-2.5 dark:border-slate-800/80">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handleToggleSpeak()}
                disabled={!translatedText}
                title={
                  ttsLoading
                    ? 'Generating audio...'
                    : isSpeaking
                      ? 'Stop reading aloud'
                      : speechSynthesisSupported === false
                        ? 'Listen using server-side voice'
                        : `Listen in ${getLanguageName(targetLang)} (${getSpeechLocale(targetLang)})`
                }
                aria-label={
                  ttsLoading
                    ? 'Generating audio'
                    : isSpeaking
                      ? 'Stop reading aloud'
                      : `Listen to ${getLanguageName(targetLang)} translation`
                }
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none ${
                  isSpeaking || ttsLoading
                    ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-white/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                {ttsLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Loading</span>
                  </>
                ) : isSpeaking ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                    <span>Listen</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleCopy(translatedText, 'output')}
                disabled={!translatedText}
                aria-label="Copy translation"
                title="Copy translation"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:bg-white/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white transition-colors disabled:opacity-40 disabled:pointer-events-none"
              >
                {copiedOutput ? (
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (currentRecordId) {
                    void toggleFavourite(currentRecordId);
                  }
                }}
                disabled={!translatedText || !currentRecordId}
                aria-label={isCurrentFav ? 'Remove from favourites' : 'Save to favourites'}
                title={isCurrentFav ? 'Remove from favourites' : 'Save to favourites'}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors disabled:opacity-40 disabled:pointer-events-none ${
                  isCurrentFav
                    ? 'text-amber-500 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-500/10'
                    : 'text-slate-600 hover:bg-white/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <Star className={`h-4 w-4 ${isCurrentFav ? 'fill-current' : ''}`} />
              </button>

              <button
                type="button"
                onClick={handleDownload}
                disabled={!translatedText}
                aria-label="Download translation as text file"
                title="Download .txt"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:bg-white/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white transition-colors disabled:opacity-40 disabled:pointer-events-none"
              >
                <Download className="h-4 w-4" />
              </button>
            </div>

            {translatedText && (
              <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500 pr-1">
                {translatedText.length.toLocaleString()} chars
              </span>
            )}
          </div>
        </section>
      </div>

      {/* Primary Action Row */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Supports English, Telugu, Hindi, Tamil, Kannada, Malayalam, French, Spanish, German, Japanese, and more.
        </p>

        <button
          type="button"
          onClick={() => void handleTranslate()}
          disabled={!sourceText.trim() || translating}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-7 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 hover:from-indigo-500 hover:to-violet-500 active:scale-[0.99] transition-all disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B1020] whitespace-nowrap"
        >
          {translating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Translating...
            </>
          ) : (
            <>
              <Languages className="h-4 w-4" aria-hidden="true" />
              Translate
            </>
          )}
        </button>
      </div>
    </div>
  );
}
