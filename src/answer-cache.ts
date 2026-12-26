// Bounded local memory. Only stable informational answers may skip the model.
export type Answer = { key:string; text:string; emotion:string; at:number };
export type Exchange = { role:'user'|'assistant'; content:string; at:number; actions?:string[] };
const TTL = 30*86400000;
const MAX = 120;
export const normalizeQuestion = (message:string, language:string) =>
  language + ':' + String(message).normalize('NFC').toLowerCase().trim().replace(/[?!។,.]+$/g,'').replace(/\s+/g,' ');
export function isStableQuestion(message:string):boolean {
  const s=String(message).toLowerCase().trim();
  if (s.length>400 || /\b(today|now|current|latest|tomorrow|yesterday|my|our|your|weather|price|stock|news|medical|medicine|legal|password|token|api key|computer|mac|battery|ram|cpu|calendar|remind|open|delete|send|install|update|buy|book)\b|ថ្ងៃនេះ|ឥឡូវ|បច្ចុប្បន្ន|ស្អែក|ម្សិលមិញ|ថ្ម|ពន្លឺ|កុំព្យូទ័រ|របស់ខ្ញុំ|សុខភាព|តម្លៃ|ព័ត៌មានថ្មី|រំលឹក|បើក|លុប|ផ្ញើ|ដំឡើង|ទិញ|ពាក្យសម្ងាត់/.test(s)) return false;
  return /^(?:what (?:is|are)\b|define\b|explain\b|how does\b|អ្វីទៅជា|តើអ្វីទៅជា|ពន្យល់|តើ.+មានន័យថា)/u.test(s);
}
export function lookupAnswer(items:Answer[],message:string,language:string,now=Date.now()) {
  if(!isStableQuestion(message))return null;
  return (Array.isArray(items)?items:[]).find(x=>x.key===normalizeQuestion(message,language)&&now-x.at<TTL)||null;
}
export function rememberAnswer(items:Answer[],message:string,language:string,reply:{text:string;emotion?:string;usedTools?:boolean},now=Date.now()):Answer[] {
  const old=(Array.isArray(items)?items:[]).filter(x=>now-x.at<TTL);
  if(!isStableQuestion(message)||reply.usedTools||!reply.text||reply.text.length>2000||/\b(?:I can't|I cannot|I don't know|error|unavailable)\b/i.test(reply.text))return old.slice(0,MAX);
  const key=normalizeQuestion(message,language);
  return [{key,text:reply.text,emotion:reply.emotion||'happy',at:now},...old.filter(x=>x.key!==key)].slice(0,MAX);
}
export function rememberExchange(items:Exchange[],question:string,reply:string,actions:string[]=[],now=Date.now()):Exchange[] {
  // Don't persist credential-bearing turns. Never store raw microphone audio.
  if (/\b(?:sk-[\w-]{12,}|AIza[\w-]{20,}|bearer\s+[\w.-]{12,}|password\s*[:=]|api[_ -]?key\s*[:=])/i.test(question+' '+reply))return items||[];
  return [...(Array.isArray(items)?items:[]),{role:'user' as const,content:question.slice(0,3000),at:now},{role:'assistant' as const,content:reply.slice(0,4000),at:now,actions:actions.slice(0,12)}].slice(-400);
}
