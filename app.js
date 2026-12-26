(function () {
  const API_URL = 'https://siyaq-v4.mo7amedsuleiman.workers.dev';

  const EXAMPLES = {
    1: {
      source: 'يسعدنا الإعلان عن افتتاح فرعنا الجديد في الرياض.\nنقدم خدمات استشارية متكاملة للشركات، من التخطيط إلى التنفيذ.\nفريقنا جاهز لخدمتكم من الأحد إلى الخميس.\nتواصلوا معنا لمعرفة التفاصيل.',
      green: 'نعلن بفخر عن افتتاح فرعنا الجديد في الرياض.\nنقدّم خدمات استشارية متكاملة للشركات، من التخطيط لين التنفيذ.\nفريقنا جاهز لكم من الأحد إلى الخميس.\nكلّمنا، وبنشرح لك التفاصيل.',
      white: 'يسرنا الإعلان عن افتتاح فرعنا الجديد في الرياض.\nنقدّم خدمات استشارية متكاملة للشركات، بدءاً من التخطيط وحتى التنفيذ.\nفريقنا في خدمتكم من الأحد إلى الخميس.\nللتواصل ومعرفة التفاصيل، يسعدنا استقبالكم.',
      warnings: ['تحقق من مواعيد الفرع قبل النشر.']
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
    { id: 1001, original: 'موبايل', green: 'جوال', white: 'جوال', sector: 'أساسيات', fit: 'نعم', action: 'map', source: 'system', note: '', contentTypes: ['*'], domains: ['*'] },
    { id: 1002, original: 'إزاي', green: 'كيف', white: 'كيف', sector: 'أساسيات', fit: 'نعم', action: 'map', source: 'system', note: '', contentTypes: ['*'], domains: ['*'] },
    { id: 1003, original: 'إيه', green: 'وش', white: 'ما', sector: 'أساسيات', fit: 'نعم', action: 'map', source: 'system', note: '', contentTypes: ['*'], domains: ['*'] },
    { id: 1004, original: 'كام', green: 'كم', white: 'كم', sector: 'أساسيات', fit: 'نعم', action: 'map', source: 'system', note: '', contentTypes: ['*'], domains: ['*'] },
    { id: 1005, original: 'أهلاً بيك', green: 'حياك الله', white: 'حياك الله', sector: 'تحية ورد', fit: 'نعم', action: 'map', source: 'system', note: '', contentTypes: ['*'], domains: ['*'] },
    { id: 1006, original: 'دلوقتي', green: 'الحين', white: 'الآن', sector: 'CTA', fit: 'نعم', action: 'map', source: 'system', note: '', contentTypes: ['*'], domains: ['*'] },
    { id: 1007, original: 'نضمن', green: 'نخطط وننتج ونشغّل', white: 'نخطط وننتج ونشغّل', sector: 'تجنب', fit: 'عالية', action: 'review', source: 'system', note: 'تجنب الوعود غير المثبتة', contentTypes: ['*'], domains: ['*'] },
    { id: 1008, original: 'أفضل', green: 'قد المقام', white: 'مناسب', sector: 'تجنب', fit: 'عالية', action: 'review', source: 'system', note: 'تجنب التفضيل المطلق بلا دليل', contentTypes: ['*'], domains: ['*'] },
    { id: 1009, original: 'خصم حصري', green: 'عرض واضح ومحدد', white: 'عرض محدد', sector: 'تجنب', fit: 'عالية', action: 'review', source: 'system', note: 'تجنب المبالغة في العروض', contentTypes: ['*'], domains: ['*'] }
  ];

  let lexicon = [...BASE_RULES];
  let csvLoadedCount = 0;
  let nextId = 10000;

  // ---------------- طبقة اللهجة (dialect/) ----------------
  // bank    : انتقاء المفردات (نوع المحتوى × المجال)
  // prompts : برومبت لكل نوع محتوى + النبرة
  // review  : كاشف الفصحى واللهجات التانية
  const DIALECT = window.SIYAQ_DIALECT || {};
  let tenants = null;        // dialect/tenants.json
  let activeTenant = null;   // شريحة الجهة الحالية

  const SEV_LABEL = { high: 'خطأ', medium: 'تنبيه', low: 'ملاحظة' };

  // أسماء المجالات بالعربي للعرض بس (المفاتيح تفضل زي ما هي)
  const DOMAIN_LABEL = {
    media: 'إعلام',
    tech: 'تقنية',
    ecommerce: 'تجارة إلكترونية',
    retail: 'تجزئة'
  };

  const COMPANY_HINT = 'كل شركة لها ملفها: المصطلحات والنبرة وأنواع المحتوى.';
  let activeCompany = '';   // الاسم اللي الشركة دخلت بيه

  function bankModule() { return DIALECT.bank || null; }
  function promptModule() { return DIALECT.prompts || null; }
  function reviewModule() { return DIALECT.review || null; }

  function domainLabel(key) {
    return DOMAIN_LABEL[key] || key;
  }

  // توحيد كتابة اسم الشركة: تشكيل، همزات، تاء مربوطة، علامات، و«شركة/مؤسسة» في الأول
  function normalizeCompany(raw) {
    let s = String(raw || '').toLowerCase().trim();
    s = s.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
    s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    s = s.replace(/^(شركه|مؤسسه|موسسه|company|the)\s+/, '');
    return s.trim();
  }

  // الاسم ← ملف. مفيش شركة متسجّلة دلوقتي، فكل الأسماء بتروح للملف العام.
  // لما يتضاف ملف شركة في tenants.json وفي companyProfiles، بيلاقيه من غير أي تعديل هنا.
  function resolveCompany(raw) {
    if (!tenants || !tenants.tenants) return null;
    const map = tenants.tenants;
    const norm = normalizeCompany(raw);

    const mapped = (tenants.companyProfiles || {})[norm];
    if (mapped && map[mapped]) return Object.assign({ key: mapped }, map[mapped]);

    const def = tenants.defaultTenant;
    if (def && map[def]) return Object.assign({ key: def }, map[def]);
    return null;
  }

  function currentCompanyName() {
    return activeCompany || '';
  }

  function tenantSlice() {
    if (activeTenant) return activeTenant;
    return activeCompany ? resolveCompany(activeCompany) : null;
  }

  function currentDomain() {
    const t = tenantSlice();
    return (t && t.domains && t.domains[0]) || 'media';
  }

  function currentContentType() {
    return $('contentType')?.value || 'institutional';
  }

  function currentRegister(tone) {
    const p = promptModule();
    if (tone === 'green' || tone === 'white') return tone;
    const t = tenantSlice();
    if (t && t.register) return t.register;
    return p ? p.resolveRegister(tone, currentContentType()) : 'green';
  }

  function bankLimit() {
    const t = tenantSlice();
    return (tenants && tenants.defaults && tenants.defaults.limit) || (t && t.limit) || 10;
  }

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
    const b = bankModule();
    if (b) return b.parseRow(line);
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
    const b = bankModule();
    if (!b) return { imported: 0, dropped: 0 };

    const { entries, dropped } = b.parseCsv(text, { source: sourceLabel });
    let imported = 0;

    entries.forEach((entry) => {
      const existingIdx = lexicon.findIndex((item) => item.original === entry.original);
      if (existingIdx > -1) {
        lexicon[existingIdx] = Object.assign({}, entry, { id: lexicon[existingIdx].id });
      } else {
        lexicon.unshift(Object.assign({}, entry, { id: nextId++ }));
      }
      imported++;
    });

    csvLoadedCount += imported;
    setCsvBadge(`ملحق CSV: ${imported} مفردة`, 'ok');
    renderLexicon();
    return { imported, dropped };
  }

  // بيحمّل بنك سياق (محورين) + الملحق القديم، والاتنين بيتدمجوا في نفس القاموس
  async function loadExternalLexicon() {
    if (window.location.protocol === 'file:') {
      setCsvBadge('ملحق CSV: استخدم استيراد CSV محلياً', 'warn');
      return;
    }
    const files = [
      { name: 'siyaq-bank.csv', source: 'seed' },
      { name: 'siyaq-lexicon.csv', source: 'custom' }
    ];
    let imported = 0;
    let dropped = 0;
    let loaded = 0;

    for (const file of files) {
      try {
        const res = await fetch(file.name, { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const result = mergeCsvText(await res.text(), file.source);
        imported += result.imported;
        dropped += result.dropped;
        loaded++;
      } catch (e) {
        // الملف مش موجود — عادي، بنكمل بالباقي
      }
    }

    if (loaded) {
      setCsvBadge(`البنك: ${lexicon.length} مفردة`, 'ok');
      showToast(`تم تحميل البنك (${imported} مفردة / استبعاد ${dropped})`);
    } else {
      setCsvBadge('ملحق CSV: غير محمّل (استخدم استيراد CSV)', 'warn');
    }
  }

  async function loadTenants() {
    if (window.location.protocol === 'file:') return;
    try {
      const res = await fetch('dialect/tenants.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      tenants = await res.json();
      renderContentTypeOptions();
    } catch (e) {
      tenants = null;
    }
  }

  // كل جهة بتشوف أنواع المحتوى اللي تخصها بس
  function renderContentTypeOptions() {
    const sel = $('contentType');
    const p = promptModule();
    if (!sel || !p) return;

    const t = tenantSlice();
    const allowed = (t && t.contentTypes && t.contentTypes.length)
      ? t.contentTypes
      : p.listContentTypes();
    const current = sel.value;

    sel.innerHTML = '';
    allowed.forEach((key) => {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = p.getProfile(key).label;
      sel.appendChild(opt);
    });

    const fallback = (t && t.defaultContentType && allowed.indexOf(t.defaultContentType) > -1)
      ? t.defaultContentType
      : allowed[0];
    sel.value = allowed.indexOf(current) > -1 ? current : fallback;
  }

  function setCompanyHint(text, isError) {
    const el = $('companyHint');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('error', !!isError);
  }

  function updateCompanyUI() {
    const t = tenantSlice();
    if ($('companyChipName')) $('companyChipName').textContent = activeCompany || '—';
    if ($('companyChipProfile')) $('companyChipProfile').textContent = t ? (t.label || t.name || '') : '';
  }

  // الدخول باسم الشركة: الاسم بيحدد الملف، والملف بيحدد البنك وأنواع المحتوى
  function enterCompany(raw, options) {
    const opts = options || {};
    const name = String(raw == null ? '' : raw).trim();

    if (!name) {
      setCompanyHint('اكتب اسم الشركة الأول.', true);
      $('companyInput')?.focus();
      return false;
    }

    activeCompany = name;
    activeTenant = resolveCompany(name);
    document.body.classList.add('is-entered');

    setCompanyHint(COMPANY_HINT, false);
    updateCompanyUI();
    renderContentTypeOptions();
    renderDialectBadge();
    renderLexicon();

    if (opts.scroll !== false) {
      $('tabEditor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => $('sourceText')?.focus({ preventScroll: true }), 420);
    }
    return true;
  }

  // الخروج من الشركة: نرجع للهيرو ونفضّي النتيجة عشان ما تفضلش نتيجة شركة تانية
  function leaveCompany() {
    document.body.classList.remove('is-entered');
    activeCompany = '';
    activeTenant = null;

    if ($('resultBox')) $('resultBox').textContent = 'النتيجة ستظهر هنا.';
    if ($('engineStatus')) $('engineStatus').textContent = 'جاهز';
    setHidden($('appliedTermsBar'), true);
    renderReview(null);
    setHidden($('dialectBadge'), true);
    setHidden($('tabLexicon'), true);
    setHidden($('tabEditor'), false);
    $('navEditor')?.classList.add('active');
    $('navLexicon')?.classList.remove('active');
    if ($('companyInput')) $('companyInput').value = '';
    if ($('companyChipName')) $('companyChipName').textContent = '—';
    if ($('companyChipProfile')) $('companyChipProfile').textContent = '';
    setCompanyHint(COMPANY_HINT, false);

    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => $('companyInput')?.focus({ preventScroll: true }), 320);
  }

  function switchTab(tab) {
    const isLex = tab === 'lexicon';
    setHidden($('tabEditor'), isLex);
    setHidden($('tabLexicon'), !isLex);
    $('navEditor')?.classList.toggle('active', !isLex);
    $('navLexicon')?.classList.toggle('active', isLex);
    if (isLex) renderLexicon();
    const panel = isLex ? $('tabLexicon') : $('tabEditor');
    panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function setNotesBar(text, isInfo = false) {
    const bar = $('appliedTermsBar');
    if (!bar) return;
    bar.textContent = text;
    bar.classList.toggle('info', isInfo);
    setHidden(bar, false);
  }

  function selectSlice(raw) {
    const b = bankModule();
    if (!b) return { glossary: [], avoid: [], stats: { selected: 0 } };
    return b.select(lexicon, {
      contentType: currentContentType(),
      domain: currentDomain(),
      text: raw,
      limit: bankLimit()
    });
  }

  function applyLocalRules(raw, tone) {
    const b = bankModule();
    const register = currentRegister(tone);
    // الوضع المحلي بيستخدم البنك كله، مش شريحة الـ٢٤ (الشريحة للبرومبت بس)
    const selection = b
      ? { glossary: lexicon.filter((e) => e.action === 'map'), avoid: lexicon.filter((e) => e.action === 'review') }
      : selectSlice(raw);

    if (b) {
      const result = b.applyLocalRules(raw, selection, register);
      return Object.assign({}, result, { selection });
    }

    // سلوك احتياطي لو طبقة اللهجة مش محمّلة
    let out = raw;
    const replacements = [];
    const reviews = [];
    [...lexicon]
      .sort((a, b2) => (b2.original || '').length - (a.original || '').length)
      .forEach((item) => {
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
    return { text: out, replacements, reviews, selection };
  }

  function renderDialectBadge(selection) {
    const el = $('dialectBadge');
    if (!el) return;
    const sel = selection || (bankModule() ? bankModule().select(lexicon, {
      contentType: currentContentType(), domain: currentDomain(), text: '', limit: bankLimit()
    }) : null);
    if (!sel) { setHidden(el, true); return; }
    const t = tenantSlice();
    const p = promptModule();
    const typeLabel = p ? p.getProfile(currentContentType()).label : currentContentType();
    const profile = t ? (t.label || t.name) : 'ملف عام';
    el.textContent = `${profile} · بنك الكلمات: ${sel.stats.selected} مفردة · ${typeLabel} · ${domainLabel(currentDomain())}`;
    el.title = activeCompany ? `الشركة: ${activeCompany}` : '';
    setHidden(el, false);
  }

  // لوحة المراجعة: بتعرض اللي الكاشف لقاه في الناتج
  function renderReview(result) {
    const box = $('reviewPanel');
    if (!box) return;
    box.innerHTML = '';

    if (!result) { setHidden(box, true); return; }

    const issues = result.issues || [];
    const score = typeof result.score === 'number' ? result.score : null;

    const head = document.createElement('div');
    head.className = 'review-head';

    const badge = document.createElement('span');
    badge.className = 'score-badge ' + (score == null ? '' : score >= 85 ? 'ok' : score >= 60 ? 'warn' : 'bad');
    badge.textContent = score == null ? 'مراجعة' : `لهجة ${score}/100`;
    head.appendChild(badge);

    const title = document.createElement('span');
    title.className = 'review-title';
    title.textContent = issues.length
      ? `${issues.length} ملاحظة على اللهجة`
      : 'ما فيه ملاحظات على اللهجة';
    head.appendChild(title);
    box.appendChild(head);

    if (issues.length) {
      const ul = document.createElement('ul');
      ul.className = 'issue-list';
      issues.slice(0, 8).forEach((it) => {
        const li = document.createElement('li');
        li.className = 'issue issue-' + (it.severity || 'low');

        const sev = document.createElement('span');
        sev.className = 'issue-sev';
        sev.textContent = SEV_LABEL[it.severity] || it.severity || '';

        const match = document.createElement('span');
        match.className = 'issue-match';
        match.textContent = '«' + it.match + '»';

        const why = document.createElement('span');
        why.className = 'issue-why';
        why.textContent = it.why + (it.suggestion ? ' ← ' + it.suggestion : '');

        li.appendChild(sev);
        li.appendChild(match);
        li.appendChild(why);
        ul.appendChild(li);
      });
      box.appendChild(ul);
    }

    setHidden(box, false);
  }

  async function runLocalization(matchedKey = null) {
    const raw = ($('sourceText')?.value || '').trim();
    const tone = $('toneSelect')?.value || 'green';
    const mode = $('engineMode')?.value || 'hybrid';
    const btn = $('localizeBtn');

    if (!raw) {
      if ($('resultBox')) $('resultBox').textContent = 'اكتب نصك أو اختر مثالاً من الأعلى.';
      setHidden($('appliedTermsBar'), true);
      renderReview(null);
      return;
    }

    const contentType = currentContentType();
    const domain = currentDomain();
    const register = currentRegister(tone);
    const tenantName = currentCompanyName() || (tenantSlice() || {}).name || '';
    const selection = selectSlice(raw);
    renderDialectBadge(selection);

    // سيناريوهات معتمدة (زي الأول) — بس بقت بتتفحص بالكاشف كمان
    const detectedKey = matchedKey || Object.keys(EXAMPLES).find((k) => EXAMPLES[k].source.trim() === raw);
    if (detectedKey) {
      const ex = EXAMPLES[detectedKey];
      const text = tone === 'green' ? ex.green : ex.white;
      if ($('resultBox')) $('resultBox').textContent = text;
      if ($('engineStatus')) $('engineStatus').textContent = 'مثال جاهز';
      if (ex.warnings.length) setNotesBar('ملاحظات «تجنب»: ' + ex.warnings.join(' • '), false);
      else setNotesBar('تم تطبيق المثال الجاهز بدون ملاحظات.', true);
      const r = reviewModule();
      renderReview(r ? r.detect(text, { register, contentType }) : null);
      return;
    }

    const apiReady = mode === 'hybrid' && API_URL && !API_URL.includes('YOUR-WORKER-SUBDOMAIN');
    if (apiReady) {
      if (btn) btn.disabled = true;
      if ($('engineStatus')) $('engineStatus').textContent = 'جاري الكتابة...';
      try {
        const res = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: raw,
            tone,
            contentType,
            domain,
            tenant: tenantName,
            entries: lexicon,
            limit: bankLimit()
          })
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (!data || !data.text) throw new Error('Empty response');

        if ($('resultBox')) $('resultBox').textContent = data.text;
        const passes = data.review && data.review.passes > 1;
        if ($('engineStatus')) {
          $('engineStatus').textContent = passes ? 'محرك ذكي + مراجعة' : 'محرك ذكي';
        }

        const warns = Array.isArray(data.warnings) ? data.warnings : [];
        if (warns.length) setNotesBar('ملاحظات المحرك: ' + warns.join(' • '), false);
        else setNotesBar('تم عبر المحرك الذكي مع قواعد القاموس.', true);

        renderReview({
          score: data.review ? data.review.score : null,
          issues: data.issues || []
        });
        return;
      } catch (err) {
        const local = applyLocalRules(raw, tone);
        if ($('resultBox')) $('resultBox').textContent = local.text;
        if ($('engineStatus')) $('engineStatus').textContent = 'قواعد محلية (احتياطي)';
        setNotesBar('تعذر الاتصال بالمحرك الذكي — تم التحويل تلقائياً للقواعد المحلية.', false);
        const r = reviewModule();
        renderReview(r ? r.detect(local.text, { register, contentType }) : null);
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
      setNotesBar('0 استبدال في الشريحة المنتقاة.' + hint, true);
    }

    const r = reviewModule();
    renderReview(r ? r.detect(local.text, { register, contentType }) : null);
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
        (item.original || '').toLowerCase().includes(q) ||
        (item.green || '').toLowerCase().includes(q) ||
        (item.white || '').toLowerCase().includes(q) ||
        (item.sector || '').toLowerCase().includes(q) ||
        (item.meaning || '').toLowerCase().includes(q);
      return okSrc && okAct && okQ;
    });

    const actionLabel = { map: 'استبدال', keep: 'إبقاء', review: 'مراجعة' };
    tbody.innerHTML = '';

    rows.forEach((item) => {
      const tr = document.createElement('tr');

      const cell = (text, style) => {
        const td = document.createElement('td');
        td.textContent = text == null ? '' : text;
        if (style) td.setAttribute('style', style);
        return td;
      };

      const first = document.createElement('td');
      const strong = document.createElement('strong');
      strong.textContent = item.original || '';
      first.appendChild(strong);
      if (item.meaning) {
        const small = document.createElement('div');
        small.className = 'term-meaning';
        small.textContent = item.meaning;
        first.appendChild(small);
      }
      tr.appendChild(first);

      tr.appendChild(cell(item.green, 'color:var(--brand);font-weight:600;'));
      tr.appendChild(cell(item.white));
      tr.appendChild(cell(item.sector));

      const axes = document.createElement('td');
      const types = (item.contentTypes || ['*']).join(' · ');
      const domains = (item.domains || ['*']).join(' · ');
      axes.className = 'term-axes';
      axes.textContent = `${types} / ${domains}`;
      tr.appendChild(axes);

      const actionTd = document.createElement('td');
      const pill = document.createElement('span');
      pill.className = 'pill pill-' + (item.action || 'map');
      pill.textContent = actionLabel[item.action] || item.action;
      actionTd.appendChild(pill);
      tr.appendChild(actionTd);

      const delTd = document.createElement('td');
      delTd.setAttribute('style', 'text-align:left;');
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-delete';
      delBtn.dataset.del = item.id;
      delBtn.textContent = 'حذف';
      delTd.appendChild(delBtn);
      tr.appendChild(delTd);

      tbody.appendChild(tr);
    });
  }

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
    const scope = $('termScope')?.value || 'type';
    if (!original || !green) return;

    // نطاق المصطلح: النوع الحالي / النوع والمجال / الكل
    const contentTypes = scope === 'all' ? ['*'] : [currentContentType()];
    const domains = scope === 'all' || scope === 'type' ? ['*'] : [currentDomain()];

    lexicon.unshift({
      id: nextId++, original, green, white, sector, fit: 'عالية', action, note: '',
      contentTypes, domains, meaning: '', example: '', source: 'custom'
    });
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

  // تغيير نوع المحتوى بيعيد انتقاء الشريحة
  $('contentType')?.addEventListener('change', () => {
    renderDialectBadge();
  });

  // الدخول باسم الشركة من الهيرو
  $('companyForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    enterCompany($('companyInput')?.value);
  });

  // تغيير الشركة من الهيدر
  $('switchCompanyBtn')?.addEventListener('click', leaveCompany);

  renderLexicon();
  loadTenants().then(() => {
    if (activeCompany) enterCompany(activeCompany, { scroll: false });
    return loadExternalLexicon();
  });
})();
