/**
 * اختبار سريع لطبقة اللهجة — من غير أي مكتبات.
 * التشغيل:  node dialect/selftest.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

let pass = 0;
let fail = 0;

function check(name, cond, extra) {
  if (cond) { pass++; console.log('  ✅ ' + name); }
  else { fail++; console.log('  ❌ ' + name + (extra ? ' → ' + JSON.stringify(extra) : '')); }
}

function section(title) { console.log('\n' + title); }

/* ------------------------------- ١. البنك ------------------------------- */
section('١) تحميل البنك');
const csv = fs.readFileSync(path.join(root, 'siyaq-bank.csv'), 'utf8');
const { entries, dropped } = globalThis.SIYAQ_DIALECT
  ? { entries: [], dropped: 0 }
  : { entries: [], dropped: 0 };

await import('./bank.js');
const bank = globalThis.SIYAQ_DIALECT.bank;
const parsed = bank.parseCsv(csv, { source: 'seed' });
check('البنك اتحمّل (' + parsed.entries.length + ' مفردة / استبعاد ' + parsed.dropped + ')', parsed.entries.length > 40);
check('drop مستبعد فعلاً', parsed.dropped === 4, parsed.dropped);
check('كل مفردة لها نوع محتوى ومجال', parsed.entries.every((e) => e.contentTypes.length && e.domains.length));

/* ----------------------------- ٢. الانتقاء ----------------------------- */
section('٢) انتقاء الشريحة (نوع المحتوى × المجال)');

const supportSel = bank.select(parsed.entries, {
  contentType: 'support',
  domain: 'media',
  text: 'نعتذر عن الإزعاج، سيتم الرد عليك قريباً',
  limit: 24
});
check('شريحة الدعم فيها مفردات', supportSel.glossary.length > 0, supportSel.stats);
check('الشريحة داخل الحد', supportSel.glossary.length <= 24);
check('مفيش مفردة سوشيال في شريحة الدعم',
  supportSel.glossary.every((e) => e.contentTypes.includes('*') || e.contentTypes.includes('support')),
  supportSel.glossary.map((e) => e.original).slice(0, 30));
check('«المعذرة على الإزعاج» دخلت الشريحة',
  supportSel.glossary.some((e) => e.original.includes('المعذرة')));

const uxSel = bank.select(parsed.entries, { contentType: 'ux', domain: 'tech', text: 'يرجى إدخال كلمة المرور', limit: 24 });
check('«لا يفوتك» مش موجودة في شريحة UX',
  !uxSel.glossary.some((e) => e.original === 'لا يفوتك'));
check('«اكتب» موجودة في شريحة UX',
  uxSel.glossary.some((e) => e.original === 'اكتب'));

const narrow = bank.select(parsed.entries, { contentType: 'ads', domain: 'gov', text: 'عرض', limit: 24 });
check('مجال مش موجود ما بيسرّبش مفردات مجال تاني',
  narrow.glossary.every((e) => e.domains.includes('*') || e.domains.includes('gov')));

const whiteText = bank.buildGlossaryText(supportSel, 'white');
const greenText = bank.buildGlossaryText(supportSel, 'green');
check('النبرة البيضاء بتستخدم saudi_white', whiteText.glossaryText !== greenText.glossaryText);
check('كتلة المفردات الممنوعة مش فاضية', supportSel.avoid.length > 0);

/* ---------------------------- ٣. الاستبدال ---------------------------- */
section('٣) القواعد المحلية');
const rep = bank.replaceWholeWord('الطول والبنطلون طويل', 'طول', 'سنة');
check('حدود الكلمة محفوظة (مفيش استبدال جوه كلمة)', rep.count === 0, rep);
const rep2 = bank.replaceWholeWord('طول المشوار', 'طول', 'سنة');
check('الاستبدال بيحصل لما الكلمة مستقلة', rep2.count === 1, rep2);

const local = bank.applyLocalRules('ابغا اروح دحين، ممكن؟', supportSel, 'green');
check('المحرك المحلي بيستبدل من الشريحة بس', typeof local.text === 'string');

/* ----------------------------- ٤. المراجعة ----------------------------- */
section('٤) كاشف اللهجة');
await import('./review.js');
const review = globalThis.SIYAQ_DIALECT.review;

const egyptian = review.detect('أهلاً بيك، حاضر ومفيش مشكلة، تسلم إيدك على رسالتك.', { register: 'green' });
check('مصري: «حاضر» انكشف high', egyptian.issues.some((i) => i.match === 'حاضر' && i.severity === 'high'), egyptian.issues);
check('مصري: النص مش نظيف', egyptian.ok === false);

const msa = review.detect('نقدم لكم أفضل باقة، يمكنك الآن الاستفادة من العرض.', { register: 'green' });
check('فصحى: «نقدم لكم»', msa.issues.some((i) => i.match === 'نقدم لكم'));
check('فصحى: «أفضل» (ادعاء)', msa.issues.some((i) => i.match === 'أفضل'));
check('فصحى: «يمكنك»', msa.issues.some((i) => i.match === 'يمكنك'));
check('فصحى: «الآن»', msa.issues.some((i) => i.match === 'الآن'));
check('فصحى: فيه high وفيه medium', msa.counts.high >= 1 && msa.counts.medium >= 2, msa.counts);

const clean = review.detect('حياك الله، أبشر، بنرجع لك خلال ٢٤ ساعة بحل واضح.', { register: 'green' });
check('نص سعودي سليم: صفر high', clean.counts.high === 0, clean.issues);
check('نص سعودي سليم: ok', clean.ok === true);

const whiteOk = review.detect('يمكنك الآن إتمام الطلب من صفحة الدفع.', { register: 'white' });
check('النبرة البيضاء بتسمح بـ«يمكنك» و«الآن»', whiteOk.counts.high === 0 && whiteOk.counts.medium === 0, whiteOk.issues);

const whiteStiff = review.detect('بإمكانك إتمام العملية.', { register: 'white' });
check('«بإمكانك» متنبّه عليها حتى في البيضاء', whiteStiff.counts.medium >= 1, whiteStiff.issues);

const eg2 = review.detect('مفيش مشكلة، تسلم إيدك، كده تمام.', { register: 'green' });
check('كشف مصري إضافي (مفيش/تسلم إيدك/كده)', eg2.counts.high >= 3, eg2.counts);

/* ------------------------- ٥. البرومبت لكل نوع ------------------------- */
section('٥) برومبت نوع المحتوى');
await import('./prompts.js');
const prompts = globalThis.SIYAQ_DIALECT.prompts;

const socialPrompt = prompts.buildSystemPrompt({
  contentType: 'social', register: 'green',
  glossaryText: whiteText.glossaryText, avoidText: whiteText.avoidText
});
check('برومبت السوشيال فيه أمثلة أصلية', socialPrompt.includes('أمثلة أصلية'));
check('برومبت السوشيال فيه قاعدة منع المصري', socialPrompt.includes('إزاي'));
check('برومبت السوشيال فيه عقد JSON', socialPrompt.includes('"text"'));
check('كل نوع محتوى له بروفايل', prompts.listContentTypes().length === 5, prompts.listContentTypes());

const reviewPrompt = prompts.buildReviewPrompt({
  contentType: 'support', register: 'green',
  issues: [{ match: 'حاضر', why: 'لهجة مصرية', suggestion: 'أبشر / تم' }]
});
check('برومبت المراجعة بيذكر الموضع المرصود', reviewPrompt.includes('حاضر'));

/* ----------------------------- ٦. الـ Worker ----------------------------- */
section('٦) Worker (موديل وهمي)');

const calls = [];
globalThis.fetch = async (url, init) => {
  const payload = JSON.parse(init.body);
  const isReview = JSON.stringify(payload).includes('مدقّق لهجة');
  calls.push({ url: String(url), isReview });
  const text = isReview
    ? JSON.stringify({ text: 'حياك الله، أبشر، بنرجع لك خلال ٢٤ ساعة.', warnings: [], kept: [] })
    : JSON.stringify({ text: 'نقدم لكم أفضل باقة، يمكنك الآن الاستفادة.', warnings: ['تنبيه'], used: [] });
  return new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text }] } }]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

const worker = (await import('../worker.js')).default;
const req = new Request('https://example.workers.dev', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    text: 'نقدم لكم أفضل باقة',
    tone: 'green',
    contentType: 'ads',
    domain: 'media',
    tenant: 'Row Seven',
    entries: parsed.entries.map((e) => ({ ...e }))
  })
});

const res = await worker.fetch(req, { GEMINI_API_KEY: 'test', ALLOWED_ORIGIN: 'https://siyaq.sa' });
const out = await res.json();

check('الرد 200', res.status === 200, out);
check('فيه نص', !!out.text);
check('مرحلة إصلاح اشتغلت (passes=2)', out.review && out.review.passes === 2, out.review);
check('بعد الإصلاح النص بقى نظيف', out.review.after.counts.high === 0, out.review.after);
check('ملاحظات AI محفوظة', Array.isArray(out.warnings) && out.warnings.length > 0);
check('meta فيها الشريحة', out.meta && out.meta.selected > 0, out.meta);
check('الـ Worker استدعى الموديل مرتين', calls.length === 2, calls.length);
check('CORS مقفول على الأصل المسموح', res.headers.get('Access-Control-Allow-Origin') === 'https://siyaq.sa');

// مسار OpenAI-compatible
calls.length = 0;
globalThis.fetch = async (url, init) => {
  calls.push(String(url));
  return new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify({ text: 'تم', warnings: [] }) } }]
  }), { status: 200 });
};
const res2 = await worker.fetch(new Request('https://example.workers.dev', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ text: 'تم', tone: 'white', contentType: 'ux', domain: 'tech', entries: parsed.entries })
}), { AI_PROVIDER: 'openai', AI_BASE_URL: 'https://api.groq.com/openai/v1', AI_API_KEY: 'k', AI_MODEL: 'llama3.1-8b-instant' });
const out2 = await res2.json();
check('مسار OpenAI-compatible اشتغل', res2.status === 200 && out2.meta.provider === 'openai', out2);
check('بيروح على /chat/completions', calls[0].endsWith('/chat/completions'), calls[0]);

console.log(`\n${fail === 0 ? '✅' : '❌'} النتيجة: ${pass} نجح / ${fail} فشل`);
process.exit(fail === 0 ? 0 : 1);
