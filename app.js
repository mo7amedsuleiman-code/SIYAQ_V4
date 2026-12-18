(function () {
  const API_URL = 'https://YOUR-WORKER-SUBDOMAIN.workers.dev';

  const EXAMPLES = {
    1: {
      source: 'هل الإنتاج المرئي وحده يكفي لمنشأتك؟\nنخطط وننتج ونشغّل ونوزّع.\nنحن في Row Seven شريك إعلامي للمؤسسات، نبني منصتها الإعلامية ونشغّلها، من الفكرة إلى البث المستمر.\nتعرّف على نموذج الشراكة.',
      green: 'الفيديو لحاله يكفي منشأتك؟ ما أظن أبد.\nنخطّط، ننتج، نشغّل، ونوزّع.\nفي Row Seven حنا شريكك الإعلامي؛ نمسك منصة منشأتك ونشغّلها من الفكرة لين البث المستمر. حياك، شف نموذج الشراكة.',
      white: 'الفيديو وحده يكفي منشأتك؟ ما أظن.\nنخطط وننتج ونشغّل ونوزّع.\nفي Row Seven نكون شريكك الإعلامي؛ نبني منصة منشأتك ونشغّلها من الفكرة إلى البث المستمر. شف نموذج الشراكة.',
      warnings: ['راجع توفر صفحة الشراكة قبل اعتماد الدعوة (CTA).']
    },
    2: {
      source: 'أهلاً بيك، حاضر ومفيش مشكلة، تسلم إيدك على رسالتك.',
      green: 'حياك الله، أبشر، ويعطيك العافية على رسالتك.',
      white: 'حياك الله، أبشر، ويعطيك العافية على رسالتك.',
      warnings: []
    },
    3: {
      source: 'نضمن لك أفضل باقة بخصم حصري بأسعار لا تُقاوم.',
      green: 'الباقة تبدأ من ... ريال، وتفاصيلها واضحة حسب احتياج منشأتك.',
      white: 'الباقة تبدأ من ... ريال، وتفاصيلها واضحة حسب احتياج منشأتك.',
      warnings: ['تجنب «نضمن» و«أفضل» و«خصم حصري»؛ اذكر الباقة بالريال.']
    },
    4: {
      source: 'بمناسبة اليوم الوطني ورمضان، نجهّز تغطية مؤسسية على الموبايل.',
      green: 'في اليوم الوطني ورمضان، نرتّب تغطية مؤسسية توصل لجمهورك على الجوال.',
      white: 'في اليوم الوطني ورمضان، نعدّ تغطية مؤسسية مناسبة لجمهورك على الجوال.',
      warnings: ['تحقق من موعد رمضان قبل جدولة النشر.']
    }
  };

  const BASE_RULES = [
    { id: 1001, original: 'موبايل', green: 'جوال', white: 'جوال', sector: 'أساسيات', fit: 'نعم', action: 'map', source: 'system', note: '' },
    { id: 1002, original: 'إزاي', green: 'كيف', white: 'كيف', sector: 'أساسيات', fit: 'نعم', action: 'map', source: 'system', note: '' },
    { id: 1003, original: 'إيه', green: 'وش', white: 'ما', sector: 'أساسيات', fit: 'نعم', action: 'map', source: 'system', note: '' },
    { id: 1004, original: 'كام', green: 'كم', white: 'كم', sector: 'أساسيات', fit: 'نعم', action: 'map', source: 'system', note: '' },
    { id: 1005, original: 'أهلاً بيك', green: 'حياك الله', white: 'حياك الله', sector: 'تحية ورد', fit: 'نعم', action: 'map', source: 'system', note: '' },
    { id: 1006, original: 'دلوقتي', green: 'الحين', white: 'الآن', sector: 'CTA', fit: 'نعم', action: 'map', source: 'system', note: '' },
    { id: 1007, original: 'نضمن', green: 'نخطط وننتج ونشغّل', white: 'نخطط وننتج ونشغّل', sector: 'تجنب', fit: 'عالية', action: 'review', source: 'system', note: 'تجنب الوعود غير المثبتة' },
    { id: 1008, original: 'أفضل', green: 'قد المقام', white: 'مناسب', sector: 'تجنب', fit: 'عالية', action: 'review', source: 'system', note: 'تجنب التفضيل المطلق بلا دليل' },
    { id: 1009, original: 'خصم حصري', green: 'عرض واضح ومحدد', white: 'عرض محدد', sector: 'تجنب', fit: 'عالية', action: 'review', source: 'system', note: 'تجنب المبالغة في العروض' }
  ];

  let lexicon = [...BASE_RULES];
  let csvLoadedCount = 0;
  const $ = (id) => document.getElementById(id);

  function setHidden(el, hidden) {
    if (!el) return;
    el.classList.toggle('hidden', hidden);
    el.style.display = hidden ? 'none' : '';
  }

  function showToast(msg) {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = msg;
    setHidden(toast, false);
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => setHidden(toast, true), 2400);
  }

  function setCsvBadge(text, state) {
    const el = $('csvStatusBadge');
    if (!el) return;
    el.textContent = text;
    el.className = 'csv-status ' + (state || '');
  }

  function parseCsvRow(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === ',' && !inQuotes) { result.push(current.trim()); current = ''; }
      else current += ch;
    }
    result.push(current.trim());
    return result;
  }

  function mergeCsvText(text, sourceLabel = 'custom') {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const lines = clean.split(/\r?\n/).filter((l) => l.trim() !== '');
    let imported = 0;
    let dropped = 0;

    for (let i = 1; i < lines.length; i++) {
      const [original, green, white, sector, fit, action, note] = parseCsvRow(lines[i]);
      const normalizedAction = (action || 'map').toLowerCase();
      if (!original) continue;
      if (normalizedAction === 'drop') { dropped++; continue; }

      const existingIdx = lexicon.findIndex((item) => item.original === original);
      const record = {
        id: existingIdx > -1 ? lexicon[existingIdx].id : (Date.now() + i),
        original,
        green: green || original,
        white: white || green || original,
        sector: sector || 'عام',
        fit: fit || 'عالية',
        action: normalizedAction,
        note: note || '',
        source: sourceLabel
      };
      if (existingIdx > -1) lexicon[existingIdx] = record;
      else lexicon.unshift(record);
      imported++;
    }

    csvLoadedCount += imported;
    setCsvBadge(`ملحق CSV: ${imported} مفردة`, 'ok');
    renderLexicon();
    return { imported, dropped };
  }

  async function loadExternalLexicon() {
    if (window.location.protocol === 'file:') {
      setCsvBadge('ملحق CSV: استخدم استيراد CSV محلياً', 'warn');
      return;
    }
    try {
      const res = await fetch('siyaq-lexicon.csv', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const csvText = await res.text();
      const { imported, dropped } = mergeCsvText(csvText, 'custom');
      showToast(`تم تحميل siyaq-lexicon.csv (${imported} مفردة / استبعاد ${dropped})`);
    } catch {
      setCsvBadge('ملحق CSV: غير محمّل (استخدم استيراد CSV)', 'warn');
    }
  }

  function enterWorkspace() {
    const email = ($('loginEmail')?.value || 'row7@siyaq.sa').trim();
    const sector = $('loginSector')?.value || 'Row Seven — إعلام ومؤسسات';
    if ($('userEmailDisplay')) $('userEmailDisplay').textContent = email;
    if ($('userSectorDisplay')) $('userSectorDisplay').textContent = sector;
    setHidden($('authScreen'), true);
    setHidden($('mainApp'), false);
    window.location.hash = '#workspace';
    renderLexicon();
  }

  function logoutWorkspace() {
    setHidden($('mainApp'), true);
    setHidden($('authScreen'), false);
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function switchTab(tab) {
    const isLex = tab === 'lexicon';
    setHidden($('tabEditor'), isLex);
    setHidden($('tabLexicon'), !isLex);
    $('navEditor')?.classList.toggle('active', !isLex);
    $('navLexicon')?.classList.toggle('active', isLex);
    if (isLex) renderLexicon();
  }

  function setNotesBar(text, isInfo = false) {
    const bar = $('appliedTermsBar');
    if (!bar) return;
    bar.textContent = text;
    bar.classList.toggle('info', isInfo);
    setHidden(bar, false);
  }

  function applyLocalRules(raw, tone) {
    let out = raw;
    const replacements = [];
    const reviews = [];
    const ordered = [...lexicon].sort((a, b) => (b.original || '').length - (a.original || '').length);

    ordered.forEach((item) => {
      if (!item.original || !out.includes(item.original)) return;
      if (item.action === 'map') {
        const replacement = tone === 'white' ? (item.white || item.green) : item.green;
        if (replacement && replacement !== item.original) {
          out = out.split(item.original).join(replacement);
          replacements.push(`${item.original} ← ${replacement}`);
        }
      } else if (item.action === 'review') {
        reviews.push(`${item.original}${item.note ? ' (' + item.note + ')' : ''}`);
      }
    });

    return { text: out, replacements, reviews };
  }

  async function runLocalization(matchedKey = null) {
    const raw = ($('sourceText')?.value || '').trim();
    const tone = $('toneSelect')?.value || 'green';
    const mode = $('engineMode')?.value || 'hybrid';
    const btn = $('localizeBtn');

    if (!raw) {
      if ($('resultBox')) $('resultBox').textContent = 'اكتب نصاً أو اختر مثالاً من الأعلى.';
      setHidden($('appliedTermsBar'), true);
      return;
    }

    const detectedKey = matchedKey || Object.keys(EXAMPLES).find((k) => EXAMPLES[k].source.trim() === raw);
    if (detectedKey) {
      const ex = EXAMPLES[detectedKey];
      if ($('resultBox')) $('resultBox').textContent = tone === 'green' ? ex.green : ex.white;
      if ($('engineStatus')) $('engineStatus').textContent = 'سيناريو معتمد';
      if (ex.warnings.length) setNotesBar('ملاحظات «تجنب»: ' + ex.warnings.join(' • '), false);
      else setNotesBar('تم تطبيق السيناريو المعتمد بدون ملاحظات.', true);
      return;
    }

    const apiReady = mode === 'hybrid' && API_URL && !API_URL.includes('YOUR-WORKER-SUBDOMAIN');
    if (apiReady) {
      if (btn) btn.disabled = true;
      if ($('engineStatus')) $('engineStatus').textContent = 'جاري التوطين عبر AI...';
      try {
        const res = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: raw,
            tone,
            contentType: $('contentType')?.value || 'institutional',
            glossary: lexicon
          })
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (!data || !data.text) throw new Error('Empty response');

        if ($('resultBox')) $('resultBox').textContent = data.text;
        if ($('engineStatus')) $('engineStatus').textContent = 'محرك AI + حوكمة';
        const warns = Array.isArray(data.warnings) ? data.warnings : [];
        if (warns.length) setNotesBar('ملاحظات AI: ' + warns.join(' • '), false);
        else setNotesBar('تم التوطين عبر محرك AI مع تطبيق قواعد القاموس.', true);
        return;
      } catch (err) {
        const local = applyLocalRules(raw, tone);
        if ($('resultBox')) $('resultBox').textContent = local.text;
        if ($('engineStatus')) $('engineStatus').textContent = 'قواعد محلية (Fallback)';
        setNotesBar('تعذر الاتصال بمحرك AI — تم التحويل تلقائياً للقواعد المحلية.', false);
        return;
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    const local = applyLocalRules(raw, tone);
    if ($('resultBox')) $('resultBox').textContent = local.text;
    if ($('engineStatus')) $('engineStatus').textContent = 'قواعد محلية';

    const parts = [];
    if (local.replacements.length) parts.push('استبدالات (' + local.replacements.length + '): ' + local.replacements.join(' | '));
    if (local.reviews.length) parts.push('مراجعة: ' + local.reviews.join(' • '));

    if (parts.length) {
      setNotesBar(parts.join(' — '), false);
    } else {
      const hint = !apiReady && mode === 'hybrid'
        ? ' (لتفعيل الذكاء الاصطناعي، ضع رابط Cloudflare Worker في API_URL داخل app.js)'
        : '';
      setNotesBar('0 استبدال في القواعد المحلية.' + hint, true);
    }
  }

  function renderLexicon() {
    const tbody = $('lexiconTableBody');
    if (!tbody) return;
    const q = ($('searchLexicon')?.value || '').trim().toLowerCase();
    const src = $('filterSource')?.value || 'all';
    const act = $('filterAction')?.value || 'all';
    if ($('lexiconBadge')) $('lexiconBadge').textContent = String(lexicon.length);

    const rows = lexicon.filter((item) => {
      const okSrc = src === 'all' || item.source === src;
      const okAct = act === 'all' || item.action === act;
      const okQ = !q ||
        item.original.toLowerCase().includes(q) ||
        (item.green || '').toLowerCase().includes(q) ||
        (item.white || '').toLowerCase().includes(q) ||
        (item.sector || '').toLowerCase().includes(q);
      return okSrc && okAct && okQ;
    });

    const actionLabel = { map: 'استبدال', keep: 'إبقاء', review: 'مراجعة' };
    tbody.innerHTML = rows.map((item) => `
      <tr>
        <td><strong>${item.original}</strong></td>
        <td style="color:var(--brand);font-weight:600;">${item.green}</td>
        <td>${item.white}</td>
        <td>${item.sector}</td>
        <td><span class="pill pill-${item.action || 'map'}">${actionLabel[item.action] || item.action}</span></td>
        <td style="text-align:left;"><button type="button" class="btn-delete" data-del="${item.id}">حذف</button></td>
      </tr>
    `).join('');
  }

  window.siyaqEnter = enterWorkspace;

  $('enterBtn')?.addEventListener('click', enterWorkspace);
  $('logoutBtn')?.addEventListener('click', logoutWorkspace);
  $('brandHomeBtn')?.addEventListener('click', () => switchTab('editor'));
  $('navEditor')?.addEventListener('click', () => switchTab('editor'));
  $('navLexicon')?.addEventListener('click', () => switchTab('lexicon'));
  $('localizeBtn')?.addEventListener('click', () => runLocalization());
  $('toneSelect')?.addEventListener('change', () => runLocalization());

  $('clearSourceBtn')?.addEventListener('click', () => {
    if ($('sourceText')) $('sourceText').value = '';
    if ($('resultBox')) $('resultBox').textContent = 'النتيجة ستظهر هنا.';
    setHidden($('appliedTermsBar'), true);
  });

  $('copyBtn')?.addEventListener('click', () => {
    const text = $('resultBox')?.textContent || '';
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast('تم نسخ النص')).catch(() => showToast('تعذر النسخ'));
    }
  });

  document.querySelectorAll('.chip[data-ex]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.ex;
      if (EXAMPLES[k] && $('sourceText')) {
        $('sourceText').value = EXAMPLES[k].source;
        runLocalization(k);
      }
    });
  });

  $('importCsvBtn')?.addEventListener('click', () => $('csvFileInput')?.click());
  $('csvFileInput')?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const { imported, dropped } = mergeCsvText(ev.target.result, 'custom');
      showToast(`تم استيراد ${imported} مفردة (واستبعاد ${dropped} غير متطابقة)`);
      e.target.value = '';
    };
    reader.readAsText(file, 'UTF-8');
  });

  $('openModalBtn')?.addEventListener('click', () => setHidden($('termModal'), false));
  $('closeModalBtn')?.addEventListener('click', () => setHidden($('termModal'), true));
  $('cancelModalBtn')?.addEventListener('click', () => setHidden($('termModal'), true));

  $('saveTermBtn')?.addEventListener('click', () => {
    const original = ($('termOriginal')?.value || '').trim();
    const green = ($('termGreen')?.value || '').trim();
    const white = ($('termWhite')?.value || '').trim() || green;
    const sector = $('termSector')?.value || 'عام';
    const action = $('termAction')?.value || 'map';
    if (!original || !green) return;
    lexicon.unshift({ id: Date.now(), original, green, white, sector, fit: 'عالية', action, note: '', source: 'custom' });
    if ($('termOriginal')) $('termOriginal').value = '';
    if ($('termGreen')) $('termGreen').value = '';
    if ($('termWhite')) $('termWhite').value = '';
    setHidden($('termModal'), true);
    renderLexicon();
    showToast('تمت إضافة المصطلح');
  });

  $('lexiconTableBody')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-del]');
    if (!btn) return;
    const id = Number(btn.dataset.del);
    lexicon = lexicon.filter((item) => item.id !== id);
    renderLexicon();
    showToast('تم حذف المصطلح');
  });

  $('searchLexicon')?.addEventListener('input', renderLexicon);
  $('filterSource')?.addEventListener('change', renderLexicon);
  $('filterAction')?.addEventListener('change', renderLexicon);

  if (window.location.hash === '#workspace') enterWorkspace();
  renderLexicon();
  loadExternalLexicon();
})();
