/**
 * سياق SIYAQ — Cloudflare Worker
 * ------------------------------
 * ده نفس الـ Worker القديم، بس بقى بيعمل ٣ حاجات بدل حاجة:
 *   1. ينتقي شريحة البنك بنفسه (نوع المحتوى × المجال) بدل ما يبعت البنك كله.
 *   2. يولّد ببرومبت مخصص لنوع المحتوى + أمثلة أصلية.
 *   3. يراجع الناتج بكاشف حتمي، ولو فيه مشاكل يبعت مرحلة إصلاح تانية للموديل.
 *
 * الموديل: Gemini افتراضياً (فيه طبقة مجانية)، وأي موديل مفتوح/مجاني شغّال
 * على واجهة OpenAI-compatible (Ollama / Groq / OpenRouter / vLLM) بمتغيرات البيئة:
 *   AI_PROVIDER = gemini | openai
 *   AI_MODEL    = gemini-2.0-flash | llama3.1:8b | ...
 *   AI_BASE_URL = https://...  (لـ openai فقط)
 *   AI_API_KEY  = المفتاح
 *   GEMINI_API_KEY = مفتاح Gemini (لو مش مستخدم AI_API_KEY)
 *   ALLOWED_ORIGIN = https://your-site.example  (اختياري، بيقفل CORS)
 */
import './dialect/bank.js';
import './dialect/prompts.js';
import './dialect/review.js';

const D = () => globalThis.SIYAQ_DIALECT;

function corsHeaders(env) {
  const allowed = env && env.ALLOWED_ORIGIN ? env.ALLOWED_ORIGIN : '*';
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };
}

function json(body, status, env) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { ...corsHeaders(env), 'Content-Type': 'application/json; charset=utf-8' }
  });
}

/* ----------------------------- طبقة الموديل ----------------------------- */

async function callModel(env, systemPrompt, userText) {
  const provider = (env.AI_PROVIDER || 'gemini').toLowerCase();
  const timeoutMs = Number(env.AI_TIMEOUT_MS || 25000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (provider === 'openai') {
      const base = (env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
      const res = await fetch(base + '/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.AI_API_KEY || ''}`
        },
        body: JSON.stringify({
          model: env.AI_MODEL || 'llama3.1:8b',
          temperature: 0.4,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userText }
          ]
        }),
        signal: controller.signal
      });
      if (!res.ok) throw new Error('AI HTTP ' + res.status);
      const data = await res.json();
      return data?.choices?.[0]?.message?.content || '{}';
    }

    const model = env.AI_MODEL || 'gemini-2.0-flash';
    const key = env.AI_API_KEY || env.GEMINI_API_KEY;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userText }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.4 }
      }),
      signal: controller.signal
    });
    if (!res.ok) throw new Error('AI HTTP ' + res.status);
    const data = await res.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonLoose(raw) {
  const text = String(raw || '').trim();
  try { return JSON.parse(text); } catch (e) { /* جرّب تحت */ }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start > -1 && end > start) {
    try { return JSON.parse(text.slice(start, end + 1)); } catch (e) { /* فشل */ }
  }
  return {};
}

/* -------------------------------- الخدمة -------------------------------- */

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders(env) });
    }
    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405, headers: corsHeaders(env) });
    }

    try {
      const body = await request.json();
      const {
        text,
        tone,
        contentType = 'institutional',
        domain = 'media',
        tenant = null,
        entries = null,
        glossary = null,
        limit = 24,
        reviewPass = true
      } = body || {};

      if (!text || !String(text).trim()) {
        return json({ error: 'النص فارغ' }, 400, env);
      }

      const bank = D().bank;
      const prompts = D().prompts;
      const review = D().review;

      // بنك من العميل (زي app.js الحالي) أو شكل قديم glossary
      let bankEntries = [];
      if (Array.isArray(entries) && entries.length) {
        bankEntries = bank.parseCsv(
          ['original,saudi_green,saudi_white,sector,fit,action,note,content_types,domains,meaning,example']
            .concat(
              entries.map((e) => [
                e.original, e.green, e.white, e.sector, e.fit, e.action, e.note,
                (e.contentTypes || ['*']).join('|'), (e.domains || ['*']).join('|'),
                e.meaning || '', e.example || ''
              ].map((v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(','))
            )
            .join('\n'),
          { source: 'client' }
        ).entries;
      } else if (Array.isArray(glossary) && glossary.length) {
        bankEntries = glossary.map((g, i) => ({
          id: i,
          original: g.original || '',
          green: g.green || g.original || '',
          white: g.white || g.green || g.original || '',
          sector: g.sector || 'عام',
          fit: g.fit || 'عالية',
          action: (g.action || 'map').toLowerCase(),
          note: g.note || '',
          contentTypes: ['*'],
          domains: ['*'],
          meaning: '',
          example: '',
          source: 'legacy'
        }));
      }

      const register = prompts.resolveRegister(tone, contentType);
      const selection = bank.select(bankEntries, { contentType, domain, text: String(text), limit });
      const { glossaryText, avoidText } = bank.buildGlossaryText(selection, register);

      const systemPrompt = prompts.buildSystemPrompt({
        contentType, register, glossaryText, avoidText,
        tenantName: tenant, domain
      });

      // ---------- مرحلة ١: التوليد ----------
      const raw1 = await callModel(env, systemPrompt, prompts.buildUserPrompt(String(text)));
      const parsed1 = parseJsonLoose(raw1);
      let output = parsed1.text || String(text);
      let warnings = Array.isArray(parsed1.warnings) ? parsed1.warnings : [];

      // ---------- مرحلة ٢: كشف حتمي ----------
      let check = review.detect(output, { register, contentType });
      const before = { score: check.score, issues: check.issues.length, counts: check.counts };

      // ---------- مرحلة ٣: إصلاح بالمروديل (لو فيه مشاكل حقيقية) ----------
      let passes = 1;
      if (reviewPass && (check.counts.high > 0 || check.counts.medium > 0)) {
        const fixPrompt = prompts.buildReviewPrompt({
          contentType, register, issues: review.topIssues(check.issues, 10)
        });
        const raw2 = await callModel(env, fixPrompt, prompts.buildUserPrompt(output, { label: 'النص المطلوب إصلاحه' }));
        const parsed2 = parseJsonLoose(raw2);
        if (parsed2.text) {
          output = parsed2.text;
          passes = 2;
          const extra = Array.isArray(parsed2.warnings) ? parsed2.warnings : [];
          warnings = warnings.concat(extra);
          if (Array.isArray(parsed2.kept) && parsed2.kept.length) {
            warnings = warnings.concat(parsed2.kept.map((k) => 'أُبقي كما هو: ' + k));
          }
        }
        check = review.detect(output, { register, contentType });
      }

      return json({
        text: output,
        warnings,
        issues: review.topIssues(check.issues, 12).map((it) => ({
          severity: it.severity,
          match: it.match,
          why: it.why,
          suggestion: it.suggestion
        })),
        review: {
          passes,
          score: check.score,
          clean: check.clean,
          before,
          after: { score: check.score, issues: check.issues.length, counts: check.counts }
        },
        meta: {
          contentType,
          domain,
          register,
          provider: (env.AI_PROVIDER || 'gemini').toLowerCase(),
          selected: selection.stats.selected,
          avoid: selection.stats.avoid,
          candidates: selection.stats.candidates,
          bankTotal: selection.stats.total
        }
      }, 200, env);

    } catch (err) {
      return json({ error: 'فشل التوطين', details: err.message }, 500, env);
    }
  }
};
