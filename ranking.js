(() => {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const search = byId('ranking-search');
  const candidateCount = byId('candidate-count');
  const candidateList = byId('candidate-list');
  const candidateEmpty = byId('candidate-empty');
  const rankingCount = byId('ranking-count');
  const rankingList = byId('ranking-list');
  const rankingEmpty = byId('ranking-empty');
  const status = byId('ranking-status');
  const exportButton = byId('ranking-export');
  const shareButton = byId('ranking-share');
  const shareDialog = byId('share-dialog');
  const shareText = byId('share-text');
  const copyButton = byId('share-copy');
  const whatsapp = byId('share-whatsapp');
  const nativeShare = byId('share-native');
  const shareStatus = byId('share-status');
  const storageKey = 'jupas-2027-28-ranking';
  const maxChoices = 20;
  const bandLimits = [[3, 'A'], [6, 'B'], [10, 'C'], [15, 'D'], [maxChoices, 'E']];

  if (!window.catalogueData?.courses) {
    candidateCount.textContent = '課程資料未能載入。';
    search.disabled = true;
    exportButton.disabled = true;
    return;
  }

  const candidates = window.catalogueData.courses.filter((course) => Number.isFinite(course.lq) && course.lq <= 22);
  const coursesByCode = new Map(candidates.map((course) => [course.code, course]));
  const normalise = (value) => value.normalize('NFKC').toLocaleLowerCase('zh-Hant-HK');
  const candidateSearchText = new Map(candidates.map((course) => [course.code, normalise([
    course.code, course.title, course.institution, course.topics
  ].join(' '))]));
  let selectedCodes = loadRanking() ?? [];
  let exporting = false;

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
  const courseHref = (code) => `./index.html#course=${encodeURIComponent(code)}`;

  function bandFor(position) {
    return bandLimits.find(([end]) => position <= end)[1];
  }

  function loadRanking() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      return Array.isArray(saved)
        ? [...new Set(saved.filter((code) => coursesByCode.has(code)))].slice(0, maxChoices)
        : [];
    } catch {
      return null;
    }
  }

  function saveRanking(message) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(selectedCodes));
      status.textContent = message;
    } catch {
      status.textContent = `${message} 瀏覽器未能儲存志願。`;
    }
  }

  function candidateRow(course) {
    const code = escapeHtml(course.code);
    const title = escapeHtml(course.title);
    const added = selectedCodes.includes(course.code);
    const full = selectedCodes.length >= maxChoices;
    const label = added ? '已加入' : full ? '已達上限' : '加入';
    return `<li class="candidate-row">
      <span class="candidate-copy">
        <span class="candidate-code">${code}</span>
        <a class="candidate-name" href="${courseHref(course.code)}">${title}</a>
        <span class="candidate-meta">${escapeHtml(course.institution)}</span>
      </span>
      <span class="candidate-lq"><span class="sr-only">2026 年最佳五科下四分位數 </span><span aria-hidden="true">LQ </span>${course.lq}</span>
      <button class="rank-control rank-add" type="button" data-action="add" data-code="${code}"
        aria-label="${label} ${code} ${title}" aria-disabled="${added || full}">
        ${icon(added ? 'check' : 'plus')}<span>${label}</span>
      </button>
    </li>`;
  }

  function rankingRow(code, index) {
    const course = coursesByCode.get(code);
    const position = index + 1;
    const title = escapeHtml(course.title);
    const courseCode = escapeHtml(code);
    const label = `${courseCode} ${title}`;
    return `<li class="rank-row" data-rank-code="${courseCode}">
      <span class="rank-position"><span class="sr-only">第 </span>${position}<span class="sr-only"> 志願，</span><small class="rank-band">Band ${bandFor(position)}</small></span>
      <span class="rank-copy">
        <a class="rank-name" href="${courseHref(code)}">${title}</a>
        <span class="rank-meta">${courseCode} · ${escapeHtml(course.institution)} · LQ ${course.lq}</span>
      </span>
      <div class="rank-actions" role="group" aria-label="調整 ${label}">
        <button class="rank-control rank-move up" type="button" data-action="up" data-code="${courseCode}" aria-label="上移 ${label}" title="上移" aria-disabled="${index === 0}">${icon('up')}</button>
        <button class="rank-control rank-move down" type="button" data-action="down" data-code="${courseCode}" aria-label="下移 ${label}" title="下移" aria-disabled="${position === selectedCodes.length}">${icon('down')}</button>
        <button class="rank-control rank-remove" type="button" data-action="remove" data-code="${courseCode}" aria-label="移除 ${label}" title="移除">${icon('close')}</button>
      </div>
    </li>`;
  }

  function renderCandidates() {
    const keywords = normalise(search.value.trim()).split(/\s+/).filter(Boolean);
    const shown = candidates.filter((course) => keywords.every((keyword) => candidateSearchText.get(course.code).includes(keyword)));
    candidateList.innerHTML = shown.map(candidateRow).join('');
    candidateCount.textContent = `顯示 ${shown.length} / ${candidates.length} 個課程`;
    candidateList.hidden = shown.length === 0;
    candidateEmpty.hidden = shown.length > 0;
  }

  function renderRanking() {
    rankingList.innerHTML = selectedCodes.map(rankingRow).join('');
    rankingCount.textContent = `已選 ${selectedCodes.length} / ${maxChoices} 項志願`;
    rankingList.hidden = selectedCodes.length === 0;
    rankingEmpty.hidden = selectedCodes.length > 0;
    shareButton.disabled = exportButton.disabled = selectedCodes.length === 0;
    if (shareDialog.open) {
      if (selectedCodes.length) updateShareText();
      else shareDialog.close();
    }
  }

  function updateShareText() {
    shareText.value = selectedCodes.map((code) => `${code} ${coursesByCode.get(code).title}`).join('\n');
    whatsapp.href = `https://wa.me/?text=${encodeURIComponent(shareText.value)}`;
    const payload = { text: shareText.value };
    nativeShare.hidden = typeof navigator.share !== 'function'
      || (typeof navigator.canShare === 'function' && !navigator.canShare(payload));
    shareStatus.textContent = '';
  }

  function findControl(code, action) {
    if (!code) return null;
    return document.querySelector(`button[data-action="${action}"][data-code="${CSS.escape(code)}"]:not(:disabled)`);
  }

  function render() {
    renderCandidates();
    renderRanking();
  }

  candidateList.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action="add"]');
    if (!button) return;
    const code = button.dataset.code;
    if (!coursesByCode.has(code) || selectedCodes.includes(code)) return;
    if (selectedCodes.length >= maxChoices) {
      status.textContent = '已達聯招 20 項志願上限。';
      return;
    }

    selectedCodes.push(code);
    saveRanking(`已將 ${code} 加入第 ${selectedCodes.length} 志願。`);
    render();
    findControl(code, 'add')?.focus();
  });

  rankingList.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const { code, action } = button.dataset;
    const index = selectedCodes.indexOf(code);
    if (index < 0) return;

    if (action === 'remove') {
      selectedCodes.splice(index, 1);
      saveRanking(`已移除 ${code}。`);
      render();
      (findControl(selectedCodes[index] ?? selectedCodes[index - 1], 'remove') ?? findControl(code, 'add') ?? search).focus();
      return;
    }

    const nextIndex = action === 'up' ? index - 1 : index + 1;
    if (nextIndex < 0 || nextIndex >= selectedCodes.length) return;
    [selectedCodes[index], selectedCodes[nextIndex]] = [selectedCodes[nextIndex], selectedCodes[index]];
    saveRanking(`已將 ${code} 移至第 ${nextIndex + 1} 志願。`);
    render();
    findControl(code, action)?.focus();
  });

  search.addEventListener('input', renderCandidates);
  search.form?.addEventListener('submit', (event) => event.preventDefault());

  shareButton.addEventListener('click', () => {
    updateShareText();
    shareDialog.showModal();
  });

  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shareText.value);
      shareStatus.textContent = '已複製志願清單。';
    } catch {
      shareText.focus();
      shareText.select();
      shareStatus.textContent = '已選取文字，可手動複製。';
    }
  });

  nativeShare.addEventListener('click', async () => {
    try {
      await navigator.share({ text: shareText.value });
    } catch (error) {
      if (error.name !== 'AbortError') shareStatus.textContent = '未能開啟分享，可複製文字後貼上。';
    }
  });

  exportButton.addEventListener('click', async () => {
    if (exporting || selectedCodes.length === 0) return;
    exporting = true;
    exportButton.setAttribute('aria-busy', 'true');
    exportButton.setAttribute('aria-disabled', 'true');
    status.textContent = '正在產生 PDF。';
    try {
      const rankedCourses = selectedCodes.map((code, index) => ({
        ...coursesByCode.get(code),
        band: bandFor(index + 1)
      }));
      await window.downloadRankingPdf(rankedCourses);
      status.textContent = '志願次序 PDF 已產生。';
    } catch {
      status.textContent = '未能匯出 PDF。請重試。';
    } finally {
      exporting = false;
      exportButton.removeAttribute('aria-busy');
      exportButton.removeAttribute('aria-disabled');
    }
  });

  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey && event.key !== null) return;
    const next = loadRanking();
    if (next === null || next.join(',') === selectedCodes.join(',')) return;
    const active = document.activeElement;
    selectedCodes = next;
    render();
    if (active?.dataset.code) (findControl(active.dataset.code, active.dataset.action) ?? search).focus({ preventScroll: true });
    status.textContent = '已同步志願次序。';
  });

  byId('ranking-total').textContent = candidates.length;
  render();
})();
