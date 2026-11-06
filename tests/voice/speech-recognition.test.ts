import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import {
  isSpeechRecognitionSupported,
  getSpeechRecognition,
  VOICE_MESSAGES,
  BLOCKED_MICROPHONE_MSG,
} from "../../src/services/voice/speechRecognition";

describe("Voice & Speech Recognition Service", () => {
  const originalSpeechRecognition = (globalThis as any).SpeechRecognition;
  const originalWebkitSpeechRecognition = (globalThis as any).webkitSpeechRecognition;

  afterEach(() => {
    (globalThis as any).SpeechRecognition = originalSpeechRecognition;
    (globalThis as any).webkitSpeechRecognition = originalWebkitSpeechRecognition;
  });

  test("isSpeechRecognitionSupported returns false when neither window.SpeechRecognition nor webkitSpeechRecognition exists", () => {
    delete (globalThis as any).SpeechRecognition;
    delete (globalThis as any).webkitSpeechRecognition;

    expect(isSpeechRecognitionSupported()).toBe(false);
  });

  test("isSpeechRecognitionSupported returns true when SpeechRecognition exists", () => {
    class MockSpeechRecognition {}
    (globalThis as any).SpeechRecognition = MockSpeechRecognition;

    expect(isSpeechRecognitionSupported()).toBe(true);
  });

  test("isSpeechRecognitionSupported returns true when webkitSpeechRecognition exists", () => {
    delete (globalThis as any).SpeechRecognition;
    class MockWebkitSpeechRecognition {}
    (globalThis as any).webkitSpeechRecognition = MockWebkitSpeechRecognition;

    expect(isSpeechRecognitionSupported()).toBe(true);
  });

  test("getSpeechRecognition returns configured instance with continuous, interimResults and lang", () => {
    class MockSpeechRecognition {
      continuous = false;
      interimResults = false;
      lang = "";
      start() {}
      stop() {}
    }
    (globalThis as any).SpeechRecognition = MockSpeechRecognition;

    const instance = getSpeechRecognition("ta-IN");
    expect(instance).not.toBeNull();
    expect(instance?.continuous).toBe(true);
    expect(instance?.interimResults).toBe(true);
    expect(instance?.lang).toBe("ta-IN");
  });

  test("voice messages and blocked microphone notice are clearly defined", () => {
    expect(VOICE_MESSAGES.prompt).toBe("Click the microphone to start");
    expect(VOICE_MESSAGES.listening).toContain("Listening");
    expect(BLOCKED_MICROPHONE_MSG).toContain("browser site settings");
  });
});

