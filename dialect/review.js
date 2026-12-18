/**
 * سياق SIYAQ — طبقة اللهجة: مرحلة المراجعة
 * -----------------------------------------
 * المشكلة اللي بيحلها الملف ده: الموديل (خصوصاً الموديلات المجانية والمفتوحة)
 * بيرجع للفصحى أو بيسرّب لهجة تانية، وبيرجع كلامه بثقة.
 *
 * الحل: كاشف حتمي (deterministic) بيشتغل قبل وبعد الموديل، مش بيعتمد على
 * حكم الموديل على نفسه. الكاشف بيطلع مواضع محددة + سبب + اقتراح، والاقتراحات
 * دي هي اللي بتتبعت للموديل في مرحلة إصلاح تانية.
 *
 * مبدأ مهم: الكاشف بيقول «فين المشكلة»، مش «النص وحش». التصنيف بين الحالات
 * عشان النبرة البيضاء بتسمح ببعض الفصحى، والخضراء لأ.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SIYAQ_DIALECT = root.SIYAQ_DIALECT || {};
  root.SIYAQ_DIALECT.review = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SEVERITY_WEIGHT = { high: 25, medium: 12, low: 5 };
  const SEVERITY_LABEL = { high: 'خطأ', medium: 'تنبيه', low: 'ملاحظة' };

  /**
   * قواعد المراجعة.
   * registers: النبرات اللي القاعدة بتنطبق عليها ('green' | 'white' | 'both')
   */
  const RULES = [
    /* ---------- فصحى في مكان المفروض يكون سعودي ---------- */
    { id: 'msa-not', cat: 'msa', registers: ['green'], terms: ['ليس', 'ليست'], sev: 'high', why: 'فصحى — السعودي يقول «ما» أو «مب»', fix: 'ما / مب' },
    { id: 'msa-sawfa', cat: 'msa', registers: ['green', 'white'], terms: ['سوف'], sev: 'high', why: 'فصحى — السعودي يقول «راح» أو الفعل المباشر', fix: 'راح / الفعل مباشرة' },
    { id: 'msa-alladhi', cat: 'msa', registers: ['green'], terms: ['الذي', 'التي', 'الذين', 'اللذين'], sev: 'high', why: 'اسم موصول فصيح — السعودي يقول «اللي»', fix: 'اللي' },
    { id: 'msa-madha', cat: 'msa', registers: ['green'], terms: ['ماذا'], sev: 'high', why: 'فصحى — السعودي يقول «وش»', fix: 'وش' },
    { id: 'msa-limadha', cat: 'msa', registers: ['green'], terms: ['لماذا'], sev: 'high', why: 'فصحى — السعودي يقول «ليش»', fix: 'ليش' },
    { id: 'msa-yumkinuk', cat: 'msa', registers: ['green'], terms: ['يمكنك', 'يمكنكم'], sev: 'high', why: 'صيغة فصيحة — السعودي يقول «تقدر»', fix: 'تقدر' },
    { id: 'msa-biemkanik', cat: 'msa', registers: ['green', 'white'], terms: ['بإمكانك', 'بإمكانكم'], sev: 'medium', why: 'صيغة متخشبة حتى في المؤسسي', fix: 'تقدر' },
    { id: 'msa-yajib', cat: 'msa', registers: ['green', 'white'], terms: ['يجب عليك', 'يتوجب عليك', 'يجب أن'], sev: 'high', why: 'صيغة فصيحة — السعودي يقول «لازم»', fix: 'لازم' },
    { id: 'msa-yurja', cat: 'msa', registers: ['green', 'white'], terms: ['يرجى', 'الرجاء'], sev: 'high', why: 'أسلوب إداري فصيح — استخدم صيغة أمر مباشرة', fix: 'اكتب / اختر / تأكد' },
    { id: 'msa-qum', cat: 'msa', registers: ['green', 'white'], terms: ['قم بـ', 'قم ب'], sev: 'high', why: 'أسلوب فصيح — استخدم الفعل مباشرة', fix: 'الفعل مباشرة' },
    { id: 'msa-nuqaddim', cat: 'msa', registers: ['green'], terms: ['نقدم لكم', 'نقدم لك', 'نقدم'], sev: 'medium', why: 'صيغة إعلانية فصيحة — السعودي يقول «عندنا» أو يبدأ بالفعل', fix: 'عندنا / الفعل مباشرة' },
    { id: 'msa-yusirruna', cat: 'msa', registers: ['green', 'white'], terms: ['يسرنا', 'يسعدنا أن', 'نود أن', 'نود'], sev: 'high', why: 'افتتاحية فصيحة متخشبة', fix: 'ابدأ بالفعل أو الخبر مباشرة' },
    { id: 'msa-bialidafa', cat: 'msa', registers: ['green'], terms: ['بالإضافة إلى', 'بالإضافة'], sev: 'medium', why: 'ربط فصيح', fix: 'غير كذا / وكمان' },
    { id: 'msa-minajl', cat: 'msa', registers: ['green'], terms: ['من أجل', 'كي', 'حيث'], sev: 'medium', why: 'ربط فصيح', fix: 'عشان' },
    { id: 'msa-ladayna', cat: 'msa', registers: ['green'], terms: ['لدينا'], sev: 'medium', why: 'فصحى — السعودي يقول «عندنا»', fix: 'عندنا' },
    { id: 'msa-now', cat: 'msa', registers: ['green'], terms: ['الآن'], sev: 'medium', why: 'فصحى في النبرة الخضراء — السعودي يقول «الحين»', fix: 'الحين' },
    { id: 'msa-also', cat: 'msa', registers: ['green'], terms: ['أيضاً', 'أيضا'], sev: 'medium', why: 'فصحى في النبرة الخضراء', fix: 'بعد / برضه' },
    { id: 'msa-lakin', cat: 'msa', registers: ['green'], terms: ['لكن'], sev: 'low', why: 'مقبولة، بس السعودي يقول «بس»', fix: 'بس' },

    /* ---------- تسريب لهجات تانية (مصري / شامي / مغاربي) ---------- */
    { id: 'dl-eg-izzay', cat: 'foreign', registers: ['green', 'white'], terms: ['إزاي', 'ازاي'], sev: 'high', why: 'لهجة مصرية', fix: 'كيف / وشلون' },
    { id: 'dl-eg-mish', cat: 'foreign', registers: ['green', 'white'], terms: ['مش'], sev: 'high', why: 'لهجة مصرية (النفي)', fix: 'ما / مب' },
    { id: 'dl-eg-kaman', cat: 'foreign', registers: ['green', 'white'], terms: ['كمان'], sev: 'high', why: 'لهجة مصرية/شامية — شائبة في النص السعودي', fix: 'بعد / برضه' },
    { id: 'dl-eg-khalas', cat: 'foreign', registers: ['green', 'white'], terms: ['خلاص'], sev: 'high', why: 'لهجة مصرية', fix: 'انتهى / كفى' },
    { id: 'dl-eg-dilwaqti', cat: 'foreign', registers: ['green', 'white'], terms: ['دلوقتي'], sev: 'high', why: 'لهجة مصرية', fix: 'الحين' },
    { id: 'dl-eg-maalesh', cat: 'foreign', registers: ['green', 'white'], terms: ['معلش'], sev: 'high', why: 'لهجة مصرية', fix: 'المعذرة / ما يخالف' },
    { id: 'dl-eg-bass', cat: 'foreign', registers: ['green', 'white'], terms: ['بص'], sev: 'high', why: 'لهجة مصرية (أداة تنبيه)', fix: 'شوف' },
    { id: 'dl-eg-hader', cat: 'foreign', registers: ['green', 'white'], terms: ['حاضر'], sev: 'high', why: 'لهجة مصرية — السعودي يقول «أبشر» أو «تم»', fix: 'أبشر / تم' },
    { id: 'dl-eg-mfish', cat: 'foreign', registers: ['green', 'white'], terms: ['مفيش'], sev: 'high', why: 'لهجة مصرية', fix: 'ما فيه' },
    { id: 'dl-eg-teslam-eidak', cat: 'foreign', registers: ['green', 'white'], terms: ['تسلم إيدك', 'تسلم ايدك'], sev: 'high', why: 'لهجة مصرية', fix: 'يعطيك العافية' },
    { id: 'dl-eg-eh', cat: 'foreign', registers: ['green', 'white'], terms: ['إيه'], sev: 'high', why: 'لهجة مصرية (استفهام)', fix: 'وش' },
    { id: 'dl-eg-kida', cat: 'foreign', registers: ['green', 'white'], terms: ['كده'], sev: 'high', why: 'لهجة مصرية — السعودي يقول «كذا»', fix: 'كذا' },
    { id: 'dl-eg-awi', cat: 'foreign', registers: ['green', 'white'], terms: ['أوي', 'اوي'], sev: 'high', why: 'لهجة مصرية (تكثير)', fix: 'مرة / حيل' },
    { id: 'dl-eg-khalis', cat: 'foreign', registers: ['green', 'white'], terms: ['خالص'], sev: 'high', why: 'لهجة مصرية (تكثير)', fix: 'أبد / نهائي' },
    { id: 'dl-lv-shu', cat: 'foreign', registers: ['green', 'white'], terms: ['شو', 'هلق', 'هيك', 'منيح', 'منشان', 'كتير'], sev: 'high', why: 'لهجة شامية', fix: 'وش / الحين / كذا / زين / عشان / كثير' },

    /* ---------- ادعاءات تسويقية غير مثبتة ---------- */
    { id: 'cl-nadman', cat: 'claim', registers: ['green', 'white'], terms: ['نضمن', 'مضمون'], sev: 'high', why: 'وعد مطلق بلا دليل', fix: 'وصف للطريقة أو شرط واضح' },
    { id: 'cl-afdal', cat: 'claim', registers: ['green', 'white'], terms: ['أفضل', 'الأفضل', 'الأول في', 'رقم واحد', 'رقم ١'], sev: 'medium', why: 'تفضيل مطلق بلا دليل', fix: 'حقيقة محددة قابلة للتحقق' },
    { id: 'cl-exclusive', cat: 'claim', registers: ['green', 'white'], terms: ['خصم حصري', 'لا تُقاوم', 'لا تقاوم', 'عرض لا يفوت'], sev: 'medium', why: 'مبالغة في العرض', fix: 'السعر أو الشرط بالرقم' },
    { id: 'cl-raed', cat: 'claim', registers: ['green', 'white'], terms: ['رائد', 'رائدة', 'الأول والوحيد', 'معتمد عالمياً'], sev: 'medium', why: 'صفة تسويقية بلا مصدر', fix: 'رقم أو شهادة محددة' },
    { id: 'cl-free', cat: 'claim', registers: ['green', 'white'], terms: ['مجاناً', 'مجانا'], sev: 'low', why: 'تأكد إن المجانية حقيقية وبلا شرط مخفي', fix: 'وضّح الشرط' },

    /* ---------- أخطاء أسلوبية سريعة ---------- */
    { id: 'st-exclaim', cat: 'style', registers: ['green', 'white'], terms: [], sev: 'low', why: 'علامات تعجب كتير', fix: 'واحدة كفاية أو صفر' }
  ];

  // حروف عربية بس — علامات الترقيم (، ؛ ؟) والأرقام مش حروف،
  // وإلا كلمة قبل «،» ما تتطابقش أبداً
  const ARABIC_LETTER = /[\u0621-\u063A\u0641-\u064A\u066E-\u06D3\u06FA-\u06FF]/;

  function isArabicLetter(ch) {
    return !!ch && ARABIC_LETTER.test(ch);
  }

  // السوابق اللي بتلزق بالكلمة في العربي: «بخصم» لازم تنكشف كـ«خصم»
  const CLITICS = new Set(['و', 'ف', 'ب', 'ل', 'ك', 'ال', 'وال', 'فال', 'بال', 'كال', 'لل', 'ولل']);

  function cliticBefore(text, idx) {
    let start = idx - 1;
    if (!isArabicLetter(text[start])) return false;
    while (start >= 0 && isArabicLetter(text[start])) start--;
    return CLITICS.has(text.slice(start + 1, idx));
  }

  function findWholeWord(text, term) {
    const hits = [];
    if (!term) return hits;
    let from = 0;
    while (from <= text.length) {
      const idx = text.indexOf(term, from);
      if (idx === -1) break;
      const before = text[idx - 1];
      const after = text[idx + term.length];
      const leftOk = !isArabicLetter(before) || cliticBefore(text, idx);
      const rightOk = !isArabicLetter(after);
      if (leftOk && rightOk) hits.push(idx);
      from = idx + term.length;
    }
    return hits;
  }

  function appliesTo(rule, register) {
    return rule.registers.indexOf('both') > -1 || rule.registers.indexOf(register) > -1;
  }

  /**
   * كشف الملاحظات في نص.
   * @param {string} text
   * @param {Object} ctx {register: 'green'|'white', contentType}
   * @returns {{ok:boolean, score:number, issues:Array, counts:Object}}
   */
  function detect(text, ctx) {
    const source = String(text || '');
    const register = (ctx && ctx.register) || 'green';
    const issues = [];

    RULES.forEach((rule) => {
      if (!appliesTo(rule, register)) return;
      rule.terms.forEach((term) => {
        findWholeWord(source, term).forEach((idx) => {
          issues.push({
            rule: rule.id,
            category: rule.cat,
            severity: rule.sev,
            match: term,
            index: idx,
            why: rule.why,
            suggestion: rule.fix,
            context: source.slice(Math.max(0, idx - 25), idx + term.length + 25).trim()
          });
        });
      });
    });

    // علامات التعجب المتكررة
    const bangs = (source.match(/!/g) || []).length;
    if (bangs > 1) {
      issues.push({
        rule: 'st-exclaim',
        category: 'style',
        severity: 'low',
        match: '!',
        index: source.indexOf('!'),
        why: 'علامات تعجب كتير (' + bangs + ')',
        suggestion: 'واحدة كفاية أو صفر',
        context: ''
      });
    }

    // جمل طويلة جداً: إشارة على فصحى مكتوبة
    source.split(/[\n.!؟?]/).forEach((sentence) => {
      const words = sentence.trim().split(/\s+/).filter(Boolean);
      if (words.length > 28) {
        issues.push({
          rule: 'st-long-sentence',
          category: 'style',
          severity: 'low',
          match: words.slice(0, 4).join(' ') + '…',
          index: Math.max(0, source.indexOf(sentence.trim())),
          why: 'جملة طويلة (' + words.length + ' كلمة) — الإيقاع السعودي جمل قصيرة',
          suggestion: 'قسّمها لجملتين',
          context: ''
        });
      }
    });

    issues.sort((a, b) => a.index - b.index);

    const counts = { high: 0, medium: 0, low: 0 };
    let score = 100;
    issues.forEach((it) => {
      counts[it.severity]++;
      score -= SEVERITY_WEIGHT[it.severity];
    });
    score = Math.max(0, Math.min(100, score));

    return {
      ok: counts.high === 0,
      score,
      issues,
      counts,
      clean: issues.length === 0
    };
  }

  /** سطور قصيرة تصلح لعرضها في شريط الملاحظات في الواجهة */
  function summarize(issues) {
    const seen = {};
    const out = [];
    (issues || []).forEach((it) => {
      const key = it.rule + '|' + it.match;
      if (seen[key]) { seen[key]++; return; }
      seen[key] = 1;
      out.push(`${SEVERITY_LABEL[it.severity]}: «${it.match}» — ${it.why}`);
    });
    return Object.keys(seen)
      .map((k) => k)
      .length
      ? out
      : [];
  }

  function topIssues(issues, limit) {
    const order = { high: 0, medium: 1, low: 2 };
    return (issues || [])
      .slice()
      .sort((a, b) => order[a.severity] - order[b.severity])
      .slice(0, limit || 8);
  }

  return { RULES, SEVERITY_WEIGHT, SEVERITY_LABEL, detect, summarize, topIssues, findWholeWord };
});
