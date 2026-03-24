"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives?: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((ev: Event) => void) | null;
  onerror: ((ev: Event) => void) | null;
  onend: (() => void) | null;
};

function getRecognitionCtor(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** User-facing copy for Safari / Chrome / iOS `SpeechRecognitionErrorEvent.error` codes */
export function formatSpeechError(code: string | undefined) {
  switch (code) {
    case "not-allowed":
      return "Microphone access denied. On iPhone: Settings → Safari → Microphone → Allow. On Mac: System Settings → Privacy → Microphone → enable Safari or Chrome.";
    case "service-not-allowed":
      return "Speech recognition is turned off for this site. Check browser or screen-time restrictions.";
    case "network":
      return "Speech recognition needs a network connection. Try again on Wi‑Fi or cellular.";
    case "aborted":
      return "Dictation was interrupted.";
    case "no-speech":
      return "No speech detected. Try again and speak closer to the mic.";
    case "audio-capture":
      return "No microphone found or it is in use by another app.";
    default:
      return code ? `Voice input error (${code}).` : "Voice input failed.";
  }
}

function pickRecognitionLang() {
  if (typeof navigator === "undefined") return "en-US";
  const lang = navigator.language || "en-US";
  if (/^en\b/i.test(lang)) return lang.includes("-") ? lang : "en-US";
  return lang;
}

/** Unlocks mic permission on Chromium / some WebKit builds before SpeechRecognition starts. */
async function preflightMicrophone(): Promise<void> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  stream.getTracks().forEach((t) => t.stop());
}

export function useVoiceDictation() {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<Recognition | null>(null);
  const wantListeningRef = useRef(false);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;
    queueMicrotask(() => setSupported(true));
    const r = new Ctor();
    r.continuous = true;
    r.interimResults = true;
    r.lang = pickRecognitionLang();
    try {
      r.maxAlternatives = 1;
    } catch {
      /* optional on some WebKit builds */
    }
    recognitionRef.current = r;
    return () => {
      wantListeningRef.current = false;
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      try {
        r.abort();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const stop = useCallback(() => {
    wantListeningRef.current = false;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    setListening(false);
  }, []);

  const start = useCallback(
    (onText: (text: string, isFinal: boolean) => void, onError?: (msg: string) => void) => {
      const r = recognitionRef.current;
      if (!r) {
        onError?.("Voice input is not supported in this browser.");
        return;
      }

      wantListeningRef.current = true;

      r.onresult = (ev: Event) => {
        const e = ev as unknown as {
          resultIndex: number;
          results: {
            length: number;
            [i: number]: { isFinal: boolean; [j: number]: { transcript: string } };
          };
        };
        let interim = "";
        let final = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const piece = e.results[i][0]?.transcript ?? "";
          if (e.results[i].isFinal) final += piece;
          else interim += piece;
        }
        const text = final || interim;
        if (text) onText(text, Boolean(final));
      };

      r.onerror = (ev: Event) => {
        const err = ev as unknown as { error?: string };
        const code = err.error;
        if (code === "aborted") return;
        wantListeningRef.current = false;
        setListening(false);
        onError?.(formatSpeechError(code));
      };

      r.onend = () => {
        if (wantListeningRef.current && recognitionRef.current) {
          restartTimerRef.current = setTimeout(() => {
            if (!wantListeningRef.current || !recognitionRef.current) return;
            try {
              recognitionRef.current.start();
            } catch {
              setListening(false);
            }
          }, 80);
        } else {
          setListening(false);
        }
      };

      const kickoff = () => {
        try {
          r.start();
          setListening(true);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (/already started|already running/i.test(msg)) {
            setListening(true);
            return;
          }
          setListening(false);
          wantListeningRef.current = false;
          onError?.("Could not start the microphone.");
        }
      };

      void preflightMicrophone()
        .then(kickoff)
        .catch(() => {
          kickoff();
        });
    },
    [],
  );

  return { supported, listening, start, stop };
}
