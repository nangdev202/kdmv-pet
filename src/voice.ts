// What Po says aloud and what counts as calling its name. The host runs the speech models.
import { speakable, hasKhmer, byScript, heardWake,khmerSpeechPhrases,padVoiceTail } from './speech.js';
import { sayNumbers } from './khmer.js';

export const VOICE_STYLES: Record<string, number> = { normal: 1, cute: 1.18, chipmunk: 1.35, deep: 0.82 };
export const VOICE_DEFAULTS = {
  speakReplies: true, speakActions: true, speakReminders: true, cacheVoice: true,
  voiceRate: 1, voiceStyle: 'normal', englishVoice: '', language: 'km-KH',
};
// Said when called by name. A recording of it ships with the app, so it answers at once.
export const WAKE_REPLY = 'បាទ ខ្ញុំស្តាប់។';

export type VoiceHost = {
  data: () => any; // the pet's saved profile
  installed: () => boolean;
  speak: (text: string, speed: number, cache: boolean) => Promise<Uint8Array>;
  transcribe: (wav: Uint8Array, language: string) => Promise<string>;
  wake: (wav: Uint8Array) => Promise<string>;
  wakeClip: () => Promise<Uint8Array>;
};

export function createVoice(host: VoiceHost) {
  return {
    async speak(text: string, trying = false, localOnly = false): Promise<any> {
      const data = host.data();
      const clean = speakable(text);
      if ((!data.speakReplies && !trying) || !clean) return {};
      if (localOnly && clean === WAKE_REPLY) {
        try { return { audio: await host.wakeClip(), type: 'audio/wav' }; } catch { /* speak it instead */ }
      }
      const rate = data.voiceRate;
      const style = VOICE_STYLES[data.voiceStyle] || 1;
      // The system voice reads English. It cannot read Khmer, so the local Khmer voice does.
      const english = (part: string) => ({ local: part, rate, pitch: Math.min(2, 1.4 * style ** 2), voice: data.englishVoice });
      if (!hasKhmer(clean)) return english(clean);
      if (!host.installed()) return {};
      try {
        const parts = [];
        // Playing faster or slower changes the pitch, so it is spoken at the speed that cancels that out.
        for (const part of byScript(clean)) {
          if(part.khmer){for(const phrase of khmerSpeechPhrases(sayNumbers(part.text)))parts.push({audio:padVoiceTail(await host.speak(phrase,rate/style,data.cacheVoice)),type:'audio/wav',rate:style});}
          else parts.push(english(part.text));
        }
        return { parts };
      } catch (error) {
        return { error: String(error) };
      }
    },

    // Nothing heard is kept unless it starts with the pet's name.
    async wakeCheck(wav: Uint8Array): Promise<{ rest: string } | null> {
      const data = host.data();
      if (!data.wakeWord || !host.installed()) return null;
      try {
        const rest = heardWake(await host.wake(wav), data.petName);
        return rest === null ? null : { rest };
      } catch (error) {
        console.warn(error);
        return null;
      }
    },

    async transcribe(wav: Uint8Array): Promise<{ text?: string; error?: string; missing?: boolean }> {
      if (!host.installed()) return { missing: true };
      try {
        return { text: await host.transcribe(wav, host.data().language) };
      } catch (error) {
        return { error: String(error) };
      }
    },
  };
}
