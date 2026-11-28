(() => {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const data = window.catalogueData;
  const results = byId('course-list');
  const resultCount = byId('result-count');

  if (!data) {
    resultCount.textContent = '課程資料未能載入。請重新載入頁面。';
    results.hidden = true;
    return;
  }

  const { courses, documents, downloads, references } = data;
  const search = byId('course-search');
  const institution = byId('institution-filter');
  const scoreFilters = document.querySelectorAll('[data-score-filter]');
  const featuredOnly = byId('featured-filter');
  const filterForm = byId('filters');
  const emptyState = byId('empty-state');
  const dialog = byId('course-dialog');
  const dialogContent = byId('detail-content');
  const closeDialog = byId('close-detail');
  const coursesByCode = new Map(courses.map((course) => [course.code, course]));
  let activeScore = 'all';
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);

  const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
  const courseHref = (code) => `#course=${encodeURIComponent(code)}`;
  const normalise = (value) => value.normalize('NFKC').toLocaleLowerCase('zh-Hant-HK');
  const textFromHtml = (html) => {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content.textContent;
  };

  const courseSearchText = new Map(courses.map((course) => [course.code, normalise([
    course.code, course.title, course.institution, course.topics, course.admissions, course.score,
    course.detailTitle, textFromHtml(course.requirementsHtml), textFromHtml(course.interviewHtml),
    textFromHtml(course.detailsHtml)
  ].join(' '))]));

  const hasLowLq = (course) => Number.isFinite(course.lq) && course.lq <= 22;
  const hasAverageOnly = (course) => course.lq == null && Number.isFinite(course.average);
  const matchesScore = (course) => {
    if (activeScore === 'lq') return hasLowLq(course);
    if (activeScore === 'average') return hasAverageOnly(course);
    return true;
  };

  function scoreMarkup(course) {
    if (Number.isFinite(course.lq)) {
      return `<strong class="score-value">${course.lq}</strong><small class="score-label">LQ</small>`;
    }
    if (Number.isFinite(course.average)) {
      return `<strong class="score-value">${course.average.toFixed(1)}</strong><small class="score-label">平均</small>`;
    }
    return '<span class="score-label">未公布</span>';
  }

  function courseRow(course) {
    const href = courseHref(course.code);
    const featured = course.featured
      ? ` <span class="featured-star" title="指定課程">${icon('star')}<span class="sr-only">指定課程</span></span>` : '';

    return `<li><a class="course-row" data-course="${escapeHtml(course.code)}" href="${href}">
      <span class="course-code">${escapeHtml(course.code)}${featured}</span>
      <span class="course-name">
        <span class="course-title programme-title">${escapeHtml(course.title)}</span>
        <span class="course-meta programme-meta">${escapeHtml(course.institution)}${course.topics ? ` · ${escapeHtml(course.topics)}` : ''}</span>
      </span>
      <span class="course-seats"><span class="sr-only">首年學額 </span>${escapeHtml(course.seats ?? '—')}</span>
      <span class="course-score" title="${escapeHtml(course.score)}"><span class="sr-only">2026 年最佳五科 ${escapeHtml(course.score)}</span><span aria-hidden="true">${scoreMarkup(course)}</span></span>
      <span class="course-arrow" aria-hidden="true">${icon('chevron')}</span>
    </a></li>`;
  }

  function renderResults() {
    const keywords = normalise(search.value.trim()).split(/\s+/).filter(Boolean);
    const filtered = courses.filter((course) => (
      (!institution.value || institution.value === 'all' || course.institution === institution.value)
      && (!featuredOnly.checked || course.featured)
      && matchesScore(course)
      && keywords.every((word) => courseSearchText.get(course.code).includes(word))
    ));

    results.innerHTML = filtered.map(courseRow).join('');
    resultCount.textContent = `顯示 ${filtered.length} / ${courses.length} 個課程`;
    results.hidden = filtered.length === 0;
    emptyState.hidden = filtered.length > 0;
  }

  function resetFilters(event) {
    event.preventDefault();
    filterForm.reset();
    setScore('all');
    renderResults();
    search.focus();
  }

  for (const name of new Set(courses.map((course) => course.institution))) {
    institution.add(new Option(name, name));
  }

  function setScore(score) {
    activeScore = score;
    for (const button of scoreFilters) {
      button.setAttribute('aria-pressed', String(button.dataset.scoreFilter === score));
    }
  }

  for (const button of scoreFilters) {
    button.addEventListener('click', () => {
      setScore(button.dataset.scoreFilter);
      renderResults();
    });
  }

  search.addEventListener('input', renderResults);
  institution.addEventListener('change', renderResults);
  featuredOnly.addEventListener('change', renderResults);
  filterForm.addEventListener('submit', (event) => event.preventDefault());
  byId('reset-filters').addEventListener('click', resetFilters);

  byId('stat-total').textContent = courses.length;
  byId('stat-lq').textContent = courses.filter(hasLowLq).length;
  byId('stat-featured').textContent = courses.filter((course) => course.featured).length;

  function formatSize(bytes) {
    return `${new Intl.NumberFormat('zh-Hant-HK', { maximumFractionDigits: bytes < 1_000_000 ? 1 : 0 }).format(bytes / 1_000_000)} MB`;
  }

  for (const [index, id] of ['shortlist', 'guide'].entries()) {
    const download = downloads[index];
    const link = byId(`${id}-download`);
    link.href = download.url;
    link.download = download.name;
    link.setAttribute('aria-label', `下載 ${download.name}`);
    byId(`${id}-size`).textContent = formatSize(download.size);
  }

  byId('source-notes').innerHTML = documents.map((source) => `
    ${source.introHtml.replace(/<code>\u2605<\/code>/g, icon('star'))}${source.comparisonIntroHtml}${source.notesHtml.replace(/^<h2>[^<]+<\/h2>/, '')}
    <p><a href="${escapeHtml(source.sourceUrl)}">查看原始 Markdown ${icon('arrow')}</a></p>`).join('');
  byId('application-content').innerHTML = references.applicationHtml;

  function renderCourse(course) {
    const featured = course.featured ? ` <span class="featured-star" title="指定課程">${icon('star')} 指定課程</span>` : '';
    dialogContent.innerHTML = `
      <div class="course-detail-heading">
        <p class="course-detail-code"><span class="course-code">${escapeHtml(course.code)}</span>${featured}</p>
        <h2 id="detail-title" tabindex="-1">${escapeHtml(course.title)}</h2>
        <p class="course-detail-meta">${escapeHtml(course.institution)}${course.topics ? ` · ${escapeHtml(course.topics)}` : ''}</p>
      </div>
      <dl class="course-facts">
        <div><dt>首年學額、年期及類別</dt><dd>${escapeHtml(course.admissions).replace(/\n/g, '<br>')}</dd></div>
        <div><dt>2026 年最佳五科</dt><dd>${escapeHtml(course.score)}</dd></div>
      </dl>
      <section class="course-detail-section">
        <h3>額外入學要求及選科注意</h3>
        <div>${course.requirementsHtml}</div>
      </section>
      <section class="course-detail-section">
        <h3>2027 年面試／測試</h3>
        <div>${course.interviewHtml}</div>
      </section>
      <section class="course-detail-section course-sources">
        <h3>《中六升學指南2026》印刷頁</h3>
        <div>${course.sourcesHtml}</div>
      </section>
      <section class="course-detail-section course-source prose">
        <h3>${escapeHtml(course.detailTitle || '課程原始資料')}</h3>
        ${course.detailsHtml}
        <p><a href="${escapeHtml(course.sourceUrl)}">查看原始 Markdown ${icon('arrow')}</a></p>
      </section>`;
  }

  let openCode = null;
  let originalTrigger = null;

  function syncDialog() {
    const prefix = '#course=';
    const code = location.hash.startsWith(prefix) ? location.hash.slice(prefix.length) : '';
    const course = coursesByCode.get(code.toUpperCase());

    if (!course) {
      if (dialog.open) dialog.close();
      openCode = null;
      if (originalTrigger?.isConnected) originalTrigger.focus({ preventScroll: true });
      originalTrigger = null;
      return;
    }

    if (dialog.open && openCode === course.code) return;
    openCode = course.code;
    renderCourse(course);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    dialogContent.scrollTop = 0;
    byId('detail-title').focus({ preventScroll: true });
  }

  function openCourse(code, trigger) {
    if (!dialog.open) originalTrigger = trigger;
    const state = { ...history.state, catalogueCourse: true };
    if (dialog.open && history.state?.catalogueCourse) {
      history.replaceState(state, '', courseHref(code));
    } else {
      history.pushState(state, '', courseHref(code));
    }
    syncDialog();
  }

  function dismissCourse() {
    if (history.state?.catalogueCourse) {
      history.back();
      return;
    }
    history.replaceState(history.state, '', '#catalogue');
    syncDialog();
  }

  closeDialog.addEventListener('click', dismissCourse);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismissCourse();
  });

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    const link = event.target.closest('a[href^="#course="]');
    if (!link) return;
    const code = link.hash.slice('#course='.length);
    if (!coursesByCode.has(code)) return;
    event.preventDefault();
    openCourse(code, link);
  });

  window.addEventListener('hashchange', syncDialog);
  window.addEventListener('popstate', syncDialog);
  window.addEventListener('pageshow', renderResults);

  renderResults();
  syncDialog();
})();
