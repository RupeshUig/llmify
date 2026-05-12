  // ── STATE ──
  let isFullMode = false;
  let generatedOutput = '';

  const menuToggle = document.getElementById('menuToggle');
  const mobileMenu = document.getElementById('mobileMenu');

  if (menuToggle && mobileMenu) {
    menuToggle.addEventListener('click', () => {
      const isOpen = mobileMenu.classList.toggle('open');
      menuToggle.classList.toggle('open', isOpen);
      menuToggle.setAttribute('aria-expanded', isOpen);
      menuToggle.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
    });

    mobileMenu.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        mobileMenu.classList.remove('open');
        menuToggle.classList.remove('open');
        menuToggle.setAttribute('aria-expanded', 'false');
        menuToggle.setAttribute('aria-label', 'Open menu');
      });
    });
  }

  // ── TOGGLE ──
  function toggleFull() {
    isFullMode = !isFullMode;
    document.getElementById('fullToggle').classList.toggle('on', isFullMode);
  }

  // ── GENERATE ──
  function handleGenerate() {
    const url = document.getElementById('urlInput').value.trim();
    if (!url) { showToast('Please enter a website URL'); return; }
    if (!isValidUrl(url)) { showToast('Please enter a valid URL (include https://)'); return; }

    showModal();
    callClaudeAPI(url);
  }

  function isValidUrl(str) {
    try { new URL(str); return true; } catch { return false; }
  }

  // ── MODAL ──
  function showModal() {
    const modal = document.getElementById('modal');
    modal.classList.add('visible');
    const fill = document.getElementById('progressFill');
    fill.style.transition = 'none';
    fill.style.width = '0%';
    fill.style.animation = 'none';
    void fill.offsetHeight;
    fill.style.transition = '';
    fill.style.animation = 'progressAnim 14s ease forwards';
  }

  function hideModal() {
    document.getElementById('modal').classList.remove('visible');
  }

  // ── CLAUDE API ──
  async function callClaudeAPI(url) {
    const fullMode = isFullMode;
    try {
      const hostname = new URL(url).hostname;
      const systemPrompt = `You are an expert technical writer specializing in AI SEO. Generate a well-structured llms.txt file for a website.

Return ONLY a JSON object (no markdown fences, no preamble) with this exact structure:
{
  "siteName": "Brand/Site Name",
  "tagline": "One-line description of what the site does",
  "description": "2-3 sentence paragraph about the site's purpose, audience, and key value",
  "sections": [
    {
      "name": "Section Name",
      "pages": [
        { "title": "Page Title", "url": "/relative-path", "desc": "What this page contains" }
      ]
    }
  ]
}

Rules:
- Infer the site's purpose from the domain name and common patterns
- Include 4-6 realistic sections (e.g. Getting Started, Documentation, API, Blog, Pricing, About)
- Each section should have 3-5 pages with realistic paths
- Keep page descriptions concise (under 15 words)
- Make it genuinely useful for AI models to understand the site
${fullMode ? '- This is llms-full.txt mode: include more comprehensive page listings and detailed descriptions' : ''}`;

      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 1000,
          system: systemPrompt,
          messages: [{ role: 'user', content: `Generate llms.txt for: ${url}` }]
        })
      });

      const data = await response.json();
      const text = data.content?.map(c => c.text || '').join('') || '';
      const clean = text.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(clean);

      generatedOutput = buildLlmsTxt(parsed, url);
      renderOutput(generatedOutput);
      hideModal();

    } catch (err) {
      console.error(err);
      // Fallback with demo output
      generatedOutput = buildFallback(url);
      renderOutput(generatedOutput);
      hideModal();
    }
  }

  function buildLlmsTxt(data, baseUrl) {
    const base = baseUrl.replace(/\/$/, '');
    let out = '';
    out += `# ${data.siteName || 'Website'}\n`;
    out += `> ${data.tagline || 'A website'}\n`;
    if (data.description) out += `\n${data.description}\n`;
    (data.sections || []).forEach(section => {
      out += `\n## ${section.name}\n`;
      (section.pages || []).forEach(page => {
        const fullUrl = page.url.startsWith('http') ? page.url : `${base}${page.url}`;
        out += `- [${page.title}](${fullUrl})${page.desc ? ': ' + page.desc : ''}\n`;
      });
    });
    return out;
  }

  function buildFallback(url) {
    const base = url.replace(/\/$/, '');
    const host = new URL(url).hostname.replace('www.', '');
    return `# ${host}\n> A website providing valuable content and services\n\nThis site offers comprehensive information and tools for its audience.\n\n## Getting Started\n- [Home](${base}/): Main landing page and overview\n- [About](${base}/about): Learn more about our mission\n- [Contact](${base}/contact): Get in touch with our team\n\n## Documentation\n- [Guides](${base}/docs): Step-by-step tutorials and guides\n- [API Reference](${base}/api): Technical API documentation\n- [FAQ](${base}/faq): Frequently asked questions\n\n## Blog\n- [Latest Posts](${base}/blog): Recent articles and updates\n- [Tutorials](${base}/tutorials): In-depth how-to articles`;
  }

  // ── RENDER OUTPUT ──
  function renderOutput(raw) {
    const outputEl = document.getElementById('outputCode');
    let html = '';
    raw.split('\n').forEach(line => {
      if (line.startsWith('# ')) {
        html += `<span class="out-h1">${esc(line)}</span>\n`;
      } else if (line.startsWith('## ')) {
        html += `<span class="out-h2">${esc(line)}</span>\n`;
      } else if (line.startsWith('> ')) {
        html += `<span class="out-blockquote">${esc(line)}</span>\n`;
      } else if (line.match(/^- \[/)) {
        const m = line.match(/^- \[(.+?)\]\((.+?)\)(.*)/);
        if (m) html += `- <span class="out-link">[${esc(m[1])}](${esc(m[2])})</span><span class="out-desc">${esc(m[3])}</span>\n`;
        else html += esc(line) + '\n';
      } else {
        html += esc(line) + '\n';
      }
    });
    outputEl.innerHTML = html;

    const section = document.getElementById('outputSection');
    section.classList.add('visible');
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ── COPY / DOWNLOAD ──
  function copyOutput() {
    if (!generatedOutput) return;
    navigator.clipboard.writeText(generatedOutput).then(() => showToast('✓ Copied to clipboard!'));
  }

  function downloadOutput() {
    if (!generatedOutput) { showToast('Nothing to download yet!'); return; }
    const filename = isFullMode ? 'llms-full.txt' : 'llms.txt';
    const blob = new Blob([generatedOutput], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 300);
    showToast('✓ Downloaded ' + filename);
  }

  // ── FAQ ──
  function toggleFaq(el) {
    const item = el.closest('.faq-item');
    const isOpen = item.classList.contains('open');
    document.querySelectorAll('.faq-item').forEach(i => i.classList.remove('open'));
    if (!isOpen) item.classList.add('open');
    el.setAttribute('aria-expanded', !isOpen);
  }

  // ── TOAST ──
  function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 3000);
  }

  // ── UTILS ──
  function esc(str) {
    return (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  // ── ENTER KEY ──
  document.getElementById('urlInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') handleGenerate();
  });

  // ── SCROLL REVEAL ──
  const observer = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.1 });
  document.querySelectorAll('.reveal').forEach(el => observer.observe(el));



