// Deliberate, exact commands only. A general chatbot answer can never shut down the Mac.
export function shutdownIntent(message:string):'request'|'confirm'|'cancel'|null{
 const text=message.trim().toLowerCase().replace(/^(?:hey\s+po|po|ប៉ូ|ពូ)[,៖។:\s]*/iu,'').replace(/[?។!.,]+$/u,'').trim();
 const km=text.replace(/[\s\u200b\u200c\u200d]/gu,'');
 if(/^(?:សូមអ្នក|សូមជួយ|សូម|ជួយ|សុំ|អ្នក)?បិទ(?:កុំព្យូទ័រ|ម៉ាស៊ីន|ម៉ាក់)(?:នេះ|ផង|ឥឡូវនេះ)?$/u.test(km)||/^(?:please )?(?:shut down|shutdown|turn off) (?:my |the )?(?:computer|mac)$/iu.test(text))return 'request';
 if(/^(?:បាទ|ចាស)?(?:យល់ព្រម|បញ្ជាក់បិទម៉ាស៊ីន|យល់ព្រមបិទម៉ាស៊ីន|យល់ព្រមបិទកុំព្យូទ័រ)$/u.test(km)||/^(?:yes|i agree|confirm shutdown|yes shut down)$/iu.test(text))return 'confirm';
 if(/^(?:បោះបង់|មិនយល់ព្រម|កុំបិទ|មិនបិទ|អត់ទេ|ទេ|cancel|no|do not shut down)$/iu.test(km))return 'cancel';
 return null;
}
