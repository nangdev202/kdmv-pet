// Types shared between the window's scripts, which have no imports and share one global scope.

/** What the preload script gives the window to talk to the app. */
interface PetBridge {
  voiceCacheOpen(): Promise<string>;
  voiceCacheClear(): Promise<string>;
  calendarSync(): Promise<string>;
  calendarDisconnect(): Promise<string>;
  on(channel: string, handler: (payload: any) => void): void;
  ready(): void;
  copy(text: string): void;
  menu(position?: {x:number;y:number;floor:number;right:number}): void;
  customize(key: string, value: unknown): void;
  battery(value: { level: number; charging: boolean }): void;
  care(action: string): void;
  drag(on: boolean): void;
  ignoreMouse(ignore: boolean): void;
  chatOpen(open: boolean): void;
  chat(message: string): Promise<any>;
  day(): Promise<any>;
  addTodo(text: string): Promise<any>;
  removeTodo(text: string, done: boolean): Promise<any>;
  addCountdown(title: string, date: string): Promise<any>;
  removeCountdown(id: string): Promise<any>;
  reminders(): Promise<any[]>;
  saveReminder(reminder: object): Promise<any>;
  deleteReminder(id: string): Promise<any[]>;
  musicList(): Promise<string[]>;
  musicTrack(name: string): Promise<Uint8Array<ArrayBuffer> | null>;
  musicState(playing: boolean): void;
  ambientMusic(active: boolean): void;
  singVoice(words: string[]): Promise<Record<string, Uint8Array>>;
  speak(text: string, trying?: boolean, localOnly?: boolean): Promise<any>;
  warmVoice(): void;
  setSetting(key: string, value: unknown): void;
  wakeCheck(wav: unknown): Promise<any>;
  transcribe(wav: unknown): Promise<any>;
  saveKey(service: string, key: string): Promise<any>;
  openKeyPage(service: string): void;
  look(question: string): Promise<any>;
  file(): Promise<any>;
  clip(kind: string): Promise<any>;
  addTask(text: string): void;
  timer(minutes: number, text: string): void;
}

interface Window {
  musicMoodProbe: (analyser: AnalyserNode,title?:string)=>()=>{mood:string;rms:number};
  musicMoodTitle: (title:string)=>string;
  pet: PetBridge;
  poSpeechMouth?:number;
  poLipSync:any;
  petMouth: number; // how open the music makes the mouth, 0 to 1
  petLook: { x: number; y: number };
  pet3dReady: boolean;
  pet3dHit?: (x: number, y: number) => boolean;
}

interface Navigator {
  getBattery?(): Promise<any>;
}

// Set on the window by skills.ts, songs.ts and styles.ts.
declare const SKILLS: Record<string, [string, number]>;
declare const PET_SKILLS: Record<string, string[]>;
declare const FEELINGS: Record<string, [string, number, string, string, string?]>;
declare const SONGS: Record<string, [string, number, boolean, [string, string, string][]]>;
declare const CHRISTMAS: string[];
declare function arrange(id: string): { words: [number, string][]; notes: [number, number, number, string][]; seconds: number };
type PetStyle = Record<'group' | 'id' | 'name' | 'color' | 'second' | 'pattern' | 'surface' | 'build' | 'accessory' | 'effect', string> & { cloth?: string; gear?: string };
declare const STYLES: PetStyle[];
declare function findStyle(id: string): PetStyle | undefined;

// The same files as the app's main process sees them, through require().
type SkillsModule = { SKILLS: typeof SKILLS; PET_SKILLS: typeof PET_SKILLS; FEELINGS: typeof FEELINGS };
type SongsModule = { SONGS: typeof SONGS; CHRISTMAS: typeof CHRISTMAS; arrange: typeof arrange };
type StylesModule = { STYLES: typeof STYLES; findStyle: typeof findStyle };
