export default {
  async fetch(request, env) {
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
    }

    try {
      const { text, tone, contentType = 'institutional', glossary = [] } = await request.json();
      if (!text || !text.trim()) {
        return new Response(JSON.stringify({ error: 'النص فارغ' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const toneDesc = tone === 'white'
        ? 'سعودية بيضاء (مؤسسية، مهنية، مفهومة وواضحة للجهات الرسمية)'
        : 'سعودية خضراء (محلية أصيلة، دافئة وطبيعية بروح سعودية من نجد/الحجاز/الأحساء دون مبالغة أو ابتذال)';

      const rulesText = glossary
        .slice(0, 60)
        .map(g => `- الأصل: "${g.original}" | الإجراء: ${g.action} | المقابل: "${tone === 'white' ? (g.white || g.green) : g.green}" ${g.note ? '(' + g.note + ')' : ''}`)
        .join('\n');

      const systemPrompt = `أنت خبير حوكمة مصطلحات وتوطين سعودي لمنصة "سياق (SIYAQ)" الخاصة بعرض Row Seven.
نوع المحتوى: ${contentType}
النبرة المطلوبة: ${toneDesc}

التزم بالقواعد التالية (إن وُجدت في النص):
${rulesText}

أرجع الرد بصيغة JSON فقط بهذا الشكل بدون أي نصوص إضافية:
{
  "text": "النص الموطن هنا",
  "warnings": ["ملاحظة أو تحذير إن وجد، وإلا مصفوفة فارغة"]
}`;

      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${env.GEMINI_API_KEY}`;
      const aiRes = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: systemPrompt + '\n\nالنص المطلوب توطينه:\n' + text }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      });

      const aiData = await aiRes.json();
      const rawOutput = aiData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      const parsed = JSON.parse(rawOutput);

      return new Response(JSON.stringify({
        text: parsed.text || text,
        warnings: Array.isArray(parsed.warnings) ? parsed.warnings : []
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });

    } catch (err) {
      return new Response(JSON.stringify({ error: 'فشل التوطين', details: err.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
  }
};
