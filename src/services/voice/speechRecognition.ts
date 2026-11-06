// src/services/voice/speechRecognition.ts
/**
 * Wrapper around the native Web Speech API (SpeechRecognition / webkitSpeechRecognition).
 * Provides a simple, type‑safe way to obtain a SpeechRecognition instance and to
 * check for browser support and permission state without scattering the detection logic throughout the
 * component code.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { toast } from "sonner";

export interface SpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

export interface SpeechRecognitionErrorEvent {
  error: string;
}

export interface SpeechRecognitionWrapper {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort?(): void;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

export type VoicePermissionState =
  | "idle"
  | "requesting-permission"
  | "listening"
  | "denied"
  | "error"
  | "unsupported"
  | "prompt"
  | "granted";

export interface VoicePermissionMessages {
  prompt: string;
  listening: string;
  denied: string;
  unsupported: string;
}

export const VOICE_MESSAGES: VoicePermissionMessages = {
  prompt: "Click the microphone to start",
  listening: "Listening... Speak now",
  denied: "Microphone access is blocked. Allow it in your browser settings and try again.",
  unsupported: "Voice input isn't supported in this browser.",
};

export const BLOCKED_MICROPHONE_MSG =
  "Microphone access is blocked. Please allow microphone access for KCT Pulse in your browser site settings and try again.";

/**
 * Returns true if the current environment supports the Web Speech API.
 */
export function isSpeechRecognitionSupported(): boolean {
  const win: any = typeof window !== "undefined" ? window : globalThis;
  return !!(win?.SpeechRecognition || win?.webkitSpeechRecognition);
}

/**
 * Creates and returns a SpeechRecognition instance configured with the given
 * language. If the API is not available, `null` is returned.
 *
 * @param language BCP‑47 language tag (e.g. "en-US"). Defaults to "en-US".
 */
export function getSpeechRecognition(
  language: string = "en-US",
): SpeechRecognitionWrapper | null {
  if (!isSpeechRecognitionSupported()) return null;

  const win: any = typeof window !== "undefined" ? window : globalThis;
  const SpeechRecognitionConstructor =
    win.SpeechRecognition || win.webkitSpeechRecognition;

  const instance = new SpeechRecognitionConstructor() as SpeechRecognitionWrapper;
  instance.continuous = true;
  instance.interimResults = true;
  instance.lang = language;
  instance.onstart = null;
  instance.onresult = null;
  instance.onerror = null;
  instance.onend = null;

  return instance;
}

export interface UseVoiceRecognitionOptions {
  language?: string;
  appendMode?: boolean;
  currentValue?: string;
  onTranscriptFinal?: (text: string) => void;
  onTranscriptChange?: (text: string) => void;
  onListeningChange?: (isListening: boolean) => void;
}

/**
 * Reusable hook for Web Speech API recognition and graceful browser permission handling.
 * Works seamlessly across both Question Voice Input and PULSE AI Assistant.
 */
export function useVoiceRecognition({
  language = "en-US",
  appendMode = true,
  currentValue = "",
  onTranscriptFinal,
  onTranscriptChange,
  onListeningChange,
}: UseVoiceRecognitionOptions = {}) {
  const [permissionState, setPermissionState] = useState<VoicePermissionState>(() => {
    if (typeof window === "undefined" || !isSpeechRecognitionSupported()) {
      return "unsupported";
    }
    return "idle";
  });

  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const recognitionRef = useRef<SpeechRecognitionWrapper | null>(null);
  const isListeningRef = useRef(false);
  const explicitStopRef = useRef(false);

  // Sync listening state change to caller if callback provided
  useEffect(() => {
    onListeningChange?.(isListening);
  }, [isListening, onListeningChange]);

  // Monitor browser permission state changes passively
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!isSpeechRecognitionSupported()) {
      setPermissionState("unsupported");
      return;
    }

    let permStatus: PermissionStatus | null = null;
    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((status) => {
          permStatus = status;
          const syncState = (s: PermissionState) => {
            if (s === "granted") {
              setPermissionState((prev) => (prev === "listening" ? "listening" : "granted"));
            } else if (s === "denied") {
              setPermissionState("denied");
            } else {
              setPermissionState((prev) => (prev === "listening" ? "listening" : "idle"));
            }
          };

          syncState(status.state);
          status.onchange = () => {
            syncState(status.state);
          };
        })
        .catch((err) => {
          console.warn("[Voice Input] navigator.permissions.query unavailable:", err);
        });
    }

    return () => {
      if (permStatus) {
        permStatus.onchange = null;
      }
    };
  }, []);

  // Cleanup active recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore cleanup errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const stopListening = useCallback(() => {
    explicitStopRef.current = true;
    isListeningRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
    setPermissionState((prev) => (prev === "listening" ? "idle" : prev));
  }, []);

  /**
   * Internal routine to instantiate and start SpeechRecognition.
   * Directly activates native SpeechRecognition, which triggers the browser prompt if needed.
   * If not allowed, falls back to requesting getUserMedia to trigger the prompt.
   */
  const startRecognitionInstance = useCallback(() => {
    // 1. Clean up and abort previous instance if running
    if (recognitionRef.current) {
      try {
        if (typeof recognitionRef.current.abort === "function") {
          recognitionRef.current.abort();
        } else {
          recognitionRef.current.stop();
        }
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    try {
      const recognition = getSpeechRecognition(language);
      if (!recognition) {
        setPermissionState("unsupported");
        toast.error(VOICE_MESSAGES.unsupported);
        return;
      }

      explicitStopRef.current = false;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = language;

      recognition.onstart = () => {
        isListeningRef.current = true;
        setIsListening(true);
        setPermissionState("listening");
      };

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let currentInterim = "";
        let finalChunk = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcriptChunk = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalChunk += transcriptChunk;
          } else {
            currentInterim += transcriptChunk;
          }
        }

        setInterimTranscript(currentInterim);

        if (finalChunk.trim()) {
          const newCombined =
            appendMode && currentValue.trim()
              ? `${currentValue.trim()} ${finalChunk.trim()}`
              : finalChunk.trim();

          onTranscriptFinal?.(newCombined);
          onTranscriptChange?.(newCombined);
        } else if (currentInterim.trim()) {
          const newCombined =
            appendMode && currentValue.trim()
              ? `${currentValue.trim()} ${currentInterim.trim()}`
              : currentInterim.trim();
          onTranscriptChange?.(newCombined);
        }
      };

      recognition.onerror = async (event: SpeechRecognitionErrorEvent) => {
        console.warn("[Voice Input] Speech recognition error event:", event.error);

        if (event.error === "no-speech" || event.error === "aborted") {
          // Normal pause or user cancel; return cleanly to idle without alerting
          isListeningRef.current = false;
          setIsListening(false);
          setPermissionState("idle");
          return;
        }

        isListeningRef.current = false;
        setIsListening(false);

        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          // Attempt getUserMedia fallback to prompt the user directly via media stream
          if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
            try {
              const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
              stream.getTracks().forEach((track) => track.stop());
              setPermissionState("granted");
              // User granted permission via prompt! Start recognition immediately
              setTimeout(() => {
                startRecognitionInstance();
              }, 100);
              return;
            } catch (gumErr: any) {
              console.warn("[Voice Input] getUserMedia fallback also denied:", gumErr);
            }
          }

          setPermissionState("denied");
          toast.error("Microphone access is blocked in browser settings.", {
            description: "Click the 🔒 icon in your browser address bar to allow Microphone, then click Retry.",
            action: {
              label: "Retry",
              onClick: () => {
                setPermissionState("idle");
                startRecognitionInstance();
              },
            },
            duration: 8000,
          });
        } else if (event.error === "audio-capture") {
          setPermissionState("error");
          toast.error("No microphone hardware detected. Please check your audio input device.");
        } else if (event.error === "network") {
          setPermissionState("error");
          toast.error("Voice recognition network issue. Please check your internet connection.");
        } else {
          setPermissionState("error");
          toast.error(`Voice dictation error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        isListeningRef.current = false;
        setIsListening(false);
        setInterimTranscript("");
        setPermissionState((prev) => (prev === "listening" ? "idle" : prev));
      };

      recognitionRef.current = recognition;
      setInterimTranscript("");
      recognition.start();
    } catch (err: unknown) {
      console.error("[Voice Input] Failed to start recognition:", err);
      isListeningRef.current = false;
      setIsListening(false);
      setPermissionState("error");
      toast.error("Could not activate microphone. Click to retry.");
    }
  }, [language, appendMode, currentValue, onTranscriptFinal, onTranscriptChange]);

  /**
   * Primary entry point invoked via user microphone click.
   * Prompts for permission within the active user gesture context,
   * then starts speech recognition.
   */
  const startListening = useCallback(async () => {
    if (!isSpeechRecognitionSupported()) {
      setPermissionState("unsupported");
      toast.error(VOICE_MESSAGES.unsupported);
      return;
    }

    setPermissionState("requesting-permission");

    // Pre-flight permission verification directly inside user click gesture
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
        setPermissionState("granted");
      } catch (err: any) {
        console.warn("[Voice Input] getUserMedia error:", err);
        if (
          err?.name === "NotAllowedError" ||
          err?.name === "PermissionDeniedError" ||
          err?.message?.includes?.("denied")
        ) {
          setPermissionState("denied");
          toast.error("Microphone access is blocked in browser settings.", {
            description: "Click the tune/lock icon in your browser address bar to allow Microphone, then click Retry.",
            action: {
              label: "Retry",
              onClick: () => {
                setPermissionState("idle");
                startListening();
              },
            },
            duration: 8000,
          });
          return;
        }
      }
    }

    startRecognitionInstance();
  }, [startRecognitionInstance]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, stopListening, startListening]);

  const clearInterim = useCallback(() => {
    setInterimTranscript("");
  }, []);

  return {
    permissionState,
    isListening,
    interimTranscript,
    isSupported: permissionState !== "unsupported",
    startListening,
    stopListening,
    toggleListening,
    clearInterim,
  };
}
