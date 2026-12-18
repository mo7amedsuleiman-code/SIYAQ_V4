/**
 * سياق SIYAQ — طبقة اللهجة: بنك الكلمات وانتقاء المفردات
 * ------------------------------------------------------
 * المسؤولية الوحيدة للملف ده: يحدّد أي مفردات يشوفها الموديل في الطلب.
 *
 * القاعدة الأساسية اللي بتحل مشكلة "الموديل يختار من البنك":
 * الموديل مش بيختار. الكود بيختار (انتقاء حتمي deterministic)، والموديل بينفّذ.
 * الاختيار بيتم على محورين زي ما اتفقنا: نوع المحتوى × المجال (الصناعة)،
 * وكل tenant بياخد شريحته بس.
 *
 * أعمدة CSV — متوافقة مع siyaq-lexicon.csv الحالي (أول ٧ أعمدة زي ما هي):
 *   original, saudi_green, saudi_white, sector, fit, action, note,
 *   content_types, domains, meaning, example
 *
 *   content_types : social|ads|support|ux|institutional  (أو * للكل)
 *   domains       : media|tech|ecommerce|retail|gov|edu|health|fintech  (أو * للكل)
 *   meaning       : المعنى باختصار
 *   example       : مثال استخدام أصلي (هو اللي بيضبط الإيقاع والنبرة)
 *
 * لو الأعمدة الجديدة مش موجودة، الملف بيشتغل عادي بالبنك القديم (توافق للخلف).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SIYAQ_DIALECT = root.SIYAQ_DIALECT || {};
  root.SIYAQ_DIALECT.bank = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CONTENT_TYPES = ['social', 'ads', 'support', 'ux', 'institutional'];
  const DOMAINS = ['media', 'tech', 'ecommerce', 'retail', 'gov', 'edu', 'health', 'fintech'];

  // وزن الجودة: بيحدد أولوية المفردة لو فيه أكثر من مرشح في نفس الموضوع
  const FIT_WEIGHT = { 'ممتازة': 3, 'عالية': 2, 'مراجعة': 1, 'منخفضة': 0, 'نعم': 3 };

  // كلمات وظيفية ما بتساهمش في التشابه الموضوعي
  const STOPWORDS = new Set([
    'من', 'في', 'على', 'عن', 'الى', 'إلى', 'مع', 'هذا', 'هذه', 'ذلك', 'التي', 'الذي',
    'الذين', 'كان', 'كانت', 'هو', 'هي', 'هم', 'نحن', 'انت', 'أنت', 'لكن', 'كل', 'بعد',
    'قبل', 'بين', 'حتى', 'او', 'أو', 'ثم', 'قد', 'ما', 'لا', 'ان', 'أن', 'إن', 'اذا',
    'إذا', 'the', 'and', 'for', 'with', 'your', 'you', 'our'
  ]);

  /* ------------------------------- CSV ------------------------------- */

  function splitList(value) {
    return String(value == null ? '*' : value)
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  // بارسر CSV بيتعامل مع علامات التنصيص المكررة ("") جوه الحقل
  function parseRow(line) {
    const out = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  }

  function normalizeEntry(fields, index, sourceLabel) {
    const [
      original, green, white, sector, fit, action, note,
      contentTypes, domains, meaning, example
    ] = fields;

    const normalizedAction = String(action || 'map').toLowerCase();
    return {
      id: index,
      original: String(original || '').trim(),
      green: String(green || original || '').trim(),
      white: String(white || green || original || '').trim(),
      sector: String(sector || 'عام').trim(),
      fit: String(fit || 'عالية').trim(),
      action: normalizedAction,
      note: String(note || '').trim(),
      contentTypes: splitList(contentTypes),
      domains: splitList(domains),
      meaning: String(meaning || '').trim(),
      example: String(example || '').trim(),
      source: sourceLabel || 'custom'
    };
  }

  /**
   * يحوّل نص CSV لمصفوفة مفردات.
   * action=drop بيتم استبعاده نهائياً (زي ما كان في app.js بالظبط).
   */
  function parseCsv(text, options) {
    const opts = options || {};
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const lines = clean.split(/\r?\n/).filter((l) => l.trim() !== '');
    const entries = [];
    let dropped = 0;

    for (let i = 1; i < lines.length; i++) {
      const fields = parseRow(lines[i]);
      if (!fields[0]) continue;
      const entry = normalizeEntry(fields, i, opts.source);
      if (entry.action === 'drop') { dropped++; continue; }
      entries.push(entry);
    }
    return { entries, dropped };
  }

  /* ----------------------------- التطبيع ----------------------------- */

  function stripArabicMarks(text) {
    return String(text || '')
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '') // تشكيل + تطويل
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/ة/g, 'ه');
  }

  function tokenize(text) {
    return stripArabicMarks(text)
      .toLowerCase()
      .split(/[^0-9a-z\u0600-\u06FF]+/)
      .map((t) => t.replace(/^(ال|وال|بال|كال|فال|لل)/, ''))
      .filter((t) => t.length > 2 && !STOPWORDS.has(t));
  }

  /* ---------------------------- الانتقاء ---------------------------- */

  function fitsAxis(value, list) {
    if (!list || !list.length || list.indexOf('*') > -1) return true;
    return list.indexOf(value) > -1;
  }

  /**
   * انتقاء المفردات اللي هتدخل البرومبت.
   * @param {Array}  entries     كل البنك
   * @param {Object} ctx         {contentType, domain, text, limit, maxPerSector}
   * @returns {{glossary: Array, avoid: Array, stats: Object}}
   */
  function select(entries, ctx) {
    const contentType = ctx.contentType || 'institutional';
    const domain = ctx.domain || 'media';
    const limit = ctx.limit || 24;
    const maxPerSector = ctx.maxPerSector || 6;
    const tokens = new Set(tokenize(ctx.text || ''));

    // مفردة من غير محاور = تنطبق على كل حاجة (زي BASE_RULES القديمة)
    const safeEntries = entries.map((e) => Object.assign(
      { contentTypes: ['*'], domains: ['*'], meaning: '', example: '', action: 'map', fit: 'عالية', sector: 'عام' },
      e
    ));

    const candidates = safeEntries.filter(
      (e) => fitsAxis(contentType, e.contentTypes) && fitsAxis(domain, e.domains)
    );

    const scored = candidates.map((entry) => {
      let score = FIT_WEIGHT[entry.fit] != null ? FIT_WEIGHT[entry.fit] : 1;
      // تطابق موضوعي: كلمة المصدر أو المقابل أو المثال موجودة في النص الأصلي
      const haystack = tokenize([entry.original, entry.green, entry.meaning, entry.example].join(' '));
      const overlap = haystack.filter((t) => tokens.has(t)).length;
      score += overlap * 2;
      // تطابق صريح للمصطلح نفسه داخل النص = أقوى إشارة
      if (entry.original && ctx.text && ctx.text.indexOf(entry.original) > -1) score += 6;
      // شريحة أضيق أولى من *
      if (entry.contentTypes.indexOf(contentType) > -1) score += 2;
      if (entry.domains.indexOf(domain) > -1) score += 2;
      return { entry, score };
    });

    scored.sort((a, b) => b.score - a.score || a.entry.id - b.entry.id);

    const glossary = [];
    const avoid = [];
    const perSector = {};
    let truncated = 0;

    scored.forEach(({ entry }) => {
      const isAvoid = entry.action === 'review';
      const bucket = isAvoid ? avoid : glossary;
      const bucketLimit = isAvoid ? Math.max(4, Math.round(limit / 3)) : limit;
      if (bucket.length >= bucketLimit) { truncated++; return; }
      const used = perSector[entry.sector] || 0;
      if (bucket === glossary && used >= maxPerSector) { truncated++; return; }
      perSector[entry.sector] = used + 1;
      bucket.push(entry);
    });

    return {
      glossary,
      avoid,
      stats: {
        contentType,
        domain,
        candidates: candidates.length,
        selected: glossary.length,
        avoid: avoid.length,
        truncated,
        total: entries.length
      }
    };
  }

  /**
   * كتلة البنك جاهزة للبرومبت.
   * register: green | white
   */
  function buildGlossaryText(selection, register) {
    const pick = (e) => (register === 'white' ? e.white : e.green);

    const useLines = selection.glossary.map((e) => {
      const target = pick(e);
      const parts = [`- «${target}»`];
      if (e.meaning) parts.push(`المعنى: ${e.meaning}`);
      if (e.original && e.original !== target) parts.push(`بدل: «${e.original}»`);
      if (e.example) parts.push(`مثال: ${e.example}`);
      return parts.join(' | ');
    });

    const avoidLines = selection.avoid.map((e) => {
      const target = pick(e);
      return `- تجنّب «${e.original}»${e.note ? ' (' + e.note + ')' : ''}${target && target !== e.original ? ' ← استخدم «' + target + '»' : ''}`;
    });

    return {
      glossaryText: useLines.join('\n') || '(لا توجد مفردات مخصصة لهذا النوع — اعتمد على أمثلة النبرة)',
      avoidText: avoidLines.join('\n') || '(لا شيء)'
    };
  }

  /* ------------------------ القواعد المحلية ------------------------ */

  // حروف عربية بس — علامات الترقيم (، ؛ ؟) والأرقام مش حروف،
  // وإلا كلمة قبل «،» ما تتطابقش أبداً
  const ARABIC_LETTER = /[\u0621-\u063A\u0641-\u064A\u066E-\u06D3\u06FA-\u06FF]/;

  function isArabicLetter(ch) {
    return !!ch && ARABIC_LETTER.test(ch);
  }

  // استبدال بحدود كلمة: عشان «طول» ما تستبدلش جوه «الطول» أو «مطول»
  function replaceWholeWord(text, needle, replacement) {
    if (!needle) return { text, count: 0 };
    let out = '';
    let count = 0;
    let from = 0;
    while (from <= text.length) {
      const idx = text.indexOf(needle, from);
      if (idx === -1) { out += text.slice(from); break; }
      const before = text[idx - 1];
      const after = text[idx + needle.length];
      const leftOk = !isArabicLetter(before);
      const rightOk = !isArabicLetter(after);
      if (leftOk && rightOk) {
        out += text.slice(from, idx) + replacement;
        count++;
        from = idx + needle.length;
      } else {
        out += text.slice(from, idx + needle.length);
        from = idx + needle.length;
      }
    }
    return { text: out, count };
  }

  /**
   * المحرك المحلي (offline / fallback) — بس على الشريحة المنتقاة، وبحدود كلمة.
   */
  function applyLocalRules(text, selection, register) {
    let out = String(text || '');
    const replacements = [];
    const reviews = [];

    const ordered = selection.glossary
      .slice()
      .sort((a, b) => b.original.length - a.original.length);

    ordered.forEach((entry) => {
      if (entry.action !== 'map' || !entry.original) return;
      const target = register === 'white' ? entry.white : entry.green;
      if (!target || target === entry.original) return;
      const res = replaceWholeWord(out, entry.original, target);
      if (res.count) {
        out = res.text;
        replacements.push(`${entry.original} ← ${target}${res.count > 1 ? ' ×' + res.count : ''}`);
      }
    });

    selection.avoid.forEach((entry) => {
      if (entry.original && out.indexOf(entry.original) > -1) {
        reviews.push(`${entry.original}${entry.note ? ' (' + entry.note + ')' : ''}`);
      }
    });

    return { text: out, replacements, reviews };
  }

  return {
    CONTENT_TYPES,
    DOMAINS,
    FIT_WEIGHT,
    parseCsv,
    parseRow,
    tokenize,
    stripArabicMarks,
    select,
    buildGlossaryText,
    applyLocalRules,
    replaceWholeWord
  };
});
