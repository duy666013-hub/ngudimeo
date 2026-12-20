(function () {
  'use strict';

  /* ========================================================================
     1. Constants & Safe Storage
     ======================================================================== */
  var STORAGE_KEYS = {
    theme: 'kttc1_theme',
    progress: 'kttc1_progress',
    bookmarks: 'kttc1_bookmarks',
    session: 'kttc1_active_session'
  };

  var OPTION_LETTERS = ['A', 'B', 'C', 'D'];
  var DIFF_LABEL = {
    easy: 'Cơ bản',
    medium: 'Vận dụng',
    hard: 'Chuyên sâu'
  };
  var MODE_LABEL = {
    practice: 'Luyện tập',
    exam: 'Thi thử tính giờ',
    review: 'Ôn câu sai & cắm cờ'
  };
  var MODE_DESC = {
    practice: 'Chấm đáp án và hiển thị giải thích kèm nguồn TCVN ngay sau mỗi câu',
    exam: 'Đếm ngược thời gian, nộp bài mới chấm điểm và phân tích theo chương',
    review: 'Tập trung ôn lại các câu đã làm sai hoặc đã đánh dấu cắm cờ'
  };

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  var CHAPTERS = Array.isArray(window.KTTC1_CHAPTERS) ? window.KTTC1_CHAPTERS : [];
  var ALL_QUESTIONS = Array.isArray(window.KTTC1_QUESTIONS) ? window.KTTC1_QUESTIONS : [];
  var SLIDES = Array.isArray(window.KTTC1_SLIDES) ? window.KTTC1_SLIDES : [];

  var CHAPTER_BY_ID = {};
  CHAPTERS.forEach(function (ch) {
    CHAPTER_BY_ID[ch.id] = ch;
  });

  var QUESTION_BY_ID = {};
  ALL_QUESTIONS.forEach(function (q) {
    QUESTION_BY_ID[q.id] = q;
  });

  function storageGet(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      // Ignore quota / file:// privacy restrictions
    }
  }

  function storageRemove(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {}
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeText(str) {
    return String(str == null ? '' : str)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

  function shuffleArray(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function formatTime(totalSeconds) {
    var s = Math.max(0, Math.floor(totalSeconds));
    var mins = Math.floor(s / 60);
    var secs = s % 60;
    return (mins < 10 ? '0' : '') + mins + ':' + (secs < 10 ? '0' : '') + secs;
  }

  function getGradeLabel(score10) {
    if (score10 >= 9.0) return 'Xuất sắc — Nắm vững kiến thức toàn diện';
    if (score10 >= 8.0) return 'Giỏi — Sẵn sàng cho kỳ thi';
    if (score10 >= 7.0) return 'Khá — Cần rà soát thêm các chương còn yếu';
    if (score10 >= 5.0) return 'Trung bình — Nên luyện lại các câu sai';
    return 'Cần cố gắng thêm — Xem lại bài giảng và TCVN';
  }

  function svgIcon(name) {
    if (name === 'check') {
      return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
    }
    if (name === 'x') {
      return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    }
    if (name === 'flag') {
      return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>';
    }
    if (name === 'info') {
      return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
    }
    return '';
  }

  /* ========================================================================
     2. Persistent State & App State
     ======================================================================== */
  function loadProgress() {
    var def = { answered: 0, correct: 0, wrongIds: [], masteredIds: [] };
    var p = storageGet(STORAGE_KEYS.progress, def);
    if (!p || typeof p !== 'object') return def;
    return {
      answered: Number(p.answered) || 0,
      correct: Number(p.correct) || 0,
      wrongIds: Array.isArray(p.wrongIds) ? p.wrongIds.filter(function (id) { return !!QUESTION_BY_ID[id]; }) : [],
      masteredIds: Array.isArray(p.masteredIds) ? p.masteredIds.filter(function (id) { return !!QUESTION_BY_ID[id]; }) : []
    };
  }

  function loadBookmarks() {
    var b = storageGet(STORAGE_KEYS.bookmarks, []);
    if (!Array.isArray(b)) return [];
    return b.filter(function (id) { return !!QUESTION_BY_ID[id]; });
  }

  var state = {
    view: 'home',
    progress: loadProgress(),
    bookmarks: loadBookmarks(),
    setup: {
      mode: 'practice',
      chapters: CHAPTERS.map(function (c) { return c.id; }),
      difficulty: 'all',
      count: '20',
      durationMin: 45,
      shuffleQuestions: true,
      shuffleOptions: true
    },
    session: null,
    results: null,
    reviewFilter: 'all',
    slideIndex: 0,
    renderedSlideId: null,
    timerId: null,
    modalConfirmFn: null,
    modalLastFocus: null
  };

  /* ========================================================================
     3. DOM References
     ======================================================================== */
  var el = {
    views: {
      home: document.getElementById('view-home'),
      quiz: document.getElementById('view-quiz'),
      results: document.getElementById('view-results'),
      bank: document.getElementById('view-bank'),
      docs: document.getElementById('view-docs')
    },
    navHome: document.getElementById('nav-home'),
    navBank: document.getElementById('nav-bank'),
    navDocs: document.getElementById('nav-docs'),
    navBankCount: document.getElementById('nav-bank-count'),
    btnBrand: document.getElementById('btn-brand'),
    btnTheme: document.getElementById('btn-theme'),
    btnThemeMobile: document.getElementById('btn-theme-mobile'),
    themeLabel: document.getElementById('theme-label'),
    iconMoon: document.getElementById('icon-moon'),
    iconSun: document.getElementById('icon-sun'),
    iconMoonMobile: document.getElementById('icon-moon-mobile'),
    iconSunMobile: document.getElementById('icon-sun-mobile'),
    sidebarCoverageText: document.getElementById('sidebar-coverage-text'),
    sidebarCoverageFill: document.getElementById('sidebar-coverage-fill'),

    // Home
    statAnswered: document.getElementById('stat-answered'),
    statAnsweredSub: document.getElementById('stat-answered-sub'),
    statAccuracy: document.getElementById('stat-accuracy'),
    statAccuracySub: document.getElementById('stat-accuracy-sub'),
    statReview: document.getElementById('stat-review'),
    statReviewSub: document.getElementById('stat-review-sub'),
    coverageSummary: document.getElementById('coverage-summary'),
    homeChapterCoverage: document.getElementById('home-chapter-coverage'),
    modeDescText: document.getElementById('mode-desc-text'),
    btnResetProgress: document.getElementById('btn-reset-progress'),
    resumeBanner: document.getElementById('resume-banner'),
    resumeTitle: document.getElementById('resume-title'),
    resumeSub: document.getElementById('resume-sub'),
    btnResume: document.getElementById('btn-resume'),
    btnDiscardSession: document.getElementById('btn-discard-session'),
    reviewModeCount: document.getElementById('review-mode-count'),
    chapterSection: document.getElementById('chapter-section'),
    chapterGrid: document.getElementById('chapter-grid'),
    btnToggleAllChapters: document.getElementById('btn-toggle-all-chapters'),
    difficultyPills: document.getElementById('difficulty-pills'),
    countPills: document.getElementById('count-pills'),
    durationGroup: document.getElementById('duration-group'),
    durationPills: document.getElementById('duration-pills'),
    optShuffleQ: document.getElementById('opt-shuffle-q'),
    optShuffleOpt: document.getElementById('opt-shuffle-opt'),
    btnStart: document.getElementById('btn-start'),
    btnStartLabel: document.getElementById('btn-start-label'),
    setupNotice: document.getElementById('setup-notice'),
    setupNoticeText: document.getElementById('setup-notice-text'),

    // Quiz
    quizProgressLabel: document.getElementById('quiz-progress-label'),
    quizModeLabel: document.getElementById('quiz-mode-label'),
    quizProgressbar: document.getElementById('quiz-progressbar'),
    quizProgressFill: document.getElementById('quiz-progress-fill'),
    qNumberBadge: document.getElementById('q-number-badge'),
    qChapterBadge: document.getElementById('q-chapter-badge'),
    qDiffBadge: document.getElementById('q-diff-badge'),
    qTopic: document.getElementById('q-topic'),
    qText: document.getElementById('q-text'),
    qOptions: document.getElementById('q-options'),
    qExplanation: document.getElementById('q-explanation'),
    qExpTitle: document.getElementById('q-exp-title'),
    qExpText: document.getElementById('q-exp-text'),
    qExpSource: document.getElementById('q-exp-source'),
    btnPrev: document.getElementById('btn-prev'),
    btnNext: document.getElementById('btn-next'),
    btnNextLabel: document.getElementById('btn-next-label'),
    btnFlag: document.getElementById('btn-flag'),
    btnFlagLabel: document.getElementById('btn-flag-label'),
    timerBox: document.getElementById('timer-box'),
    timerLabelText: document.getElementById('timer-label-text'),
    timerValue: document.getElementById('timer-value'),
    sideAnswered: document.getElementById('side-answered'),
    sideRemaining: document.getElementById('side-remaining'),
    sideFlagged: document.getElementById('side-flagged'),
    navMapGrid: document.getElementById('nav-map-grid'),
    btnSubmit: document.getElementById('btn-submit'),
    btnExitQuiz: document.getElementById('btn-exit-quiz'),

    // Results
    resScore: document.getElementById('res-score'),
    resGrade: document.getElementById('res-grade'),
    resCorrect: document.getElementById('res-correct'),
    resPercent: document.getElementById('res-percent'),
    resTime: document.getElementById('res-time'),
    btnRetryWrong: document.getElementById('btn-retry-wrong'),
    btnNewQuiz: document.getElementById('btn-new-quiz'),
    btnResultsHome: document.getElementById('btn-results-home'),
    resBreakdown: document.getElementById('res-breakdown'),
    reviewFilterPills: document.getElementById('review-filter-pills'),
    resReviewList: document.getElementById('res-review-list'),

    // Bank
    bankSearch: document.getElementById('bank-search'),
    bankChapter: document.getElementById('bank-chapter'),
    bankDiff: document.getElementById('bank-diff'),
    bankShowAnswers: document.getElementById('bank-show-answers'),
    bankOnlyFlagged: document.getElementById('bank-only-flagged'),
    bankCount: document.getElementById('bank-count'),
    bankList: document.getElementById('bank-list'),

    // Slides Viewer
    docsTocList: document.getElementById('docs-toc-list'),
    slideViewerCard: document.getElementById('slide-viewer-card'),
    slideChapterBadge: document.getElementById('slide-chapter-badge'),
    slidePartBadge: document.getElementById('slide-part-badge'),
    slidePageBadge: document.getElementById('slide-page-badge'),
    slideTitle: document.getElementById('slide-title'),
    slideFileMeta: document.getElementById('slide-file-meta'),
    btnSlidePractice: document.getElementById('btn-slide-practice'),
    btnSlideOpen: document.getElementById('btn-slide-open'),
    btnSlideDownload: document.getElementById('btn-slide-download'),
    btnSlideFullscreen: document.getElementById('btn-slide-fullscreen'),
    slideFrameWrap: document.getElementById('slide-frame-wrap'),
    btnSlidePrev: document.getElementById('btn-slide-prev'),
    slideChapterPos: document.getElementById('slide-chapter-pos'),
    btnSlideNext: document.getElementById('btn-slide-next'),

    // Modal
    modal: document.getElementById('confirm-modal'),
    modalTitle: document.getElementById('modal-title'),
    modalBody: document.getElementById('modal-body'),
    modalCancel: document.getElementById('modal-cancel'),
    modalConfirm: document.getElementById('modal-confirm')
  };

  /* ========================================================================
     4. Theme & Modal
     ======================================================================== */
  function syncThemeUI() {
    var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    el.iconMoon.hidden = isDark;
    el.iconSun.hidden = !isDark;
    if (el.iconMoonMobile) el.iconMoonMobile.hidden = isDark;
    if (el.iconSunMobile) el.iconSunMobile.hidden = !isDark;
    if (el.themeLabel) el.themeLabel.textContent = isDark ? 'Chế độ sáng' : 'Chế độ tối';
    var aria = isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';
    el.btnTheme.setAttribute('aria-label', aria);
    if (el.btnThemeMobile) el.btnThemeMobile.setAttribute('aria-label', aria);
  }

  function toggleTheme() {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(STORAGE_KEYS.theme, next);
    } catch (e) {}
    syncThemeUI();
  }

  function openModal(title, body, confirmText, confirmVariant, onConfirm) {
    state.modalLastFocus = document.activeElement;
    state.modalConfirmFn = onConfirm;
    el.modalTitle.textContent = title;
    el.modalBody.textContent = body;
    el.modalConfirm.textContent = confirmText || 'Đồng ý';
    el.modalConfirm.className = 'btn ' + (confirmVariant === 'danger' ? 'btn-danger' : 'btn-primary');
    el.modal.hidden = false;
    el.modalConfirm.focus();
  }

  function closeModal() {
    el.modal.hidden = true;
    state.modalConfirmFn = null;
    if (state.modalLastFocus && typeof state.modalLastFocus.focus === 'function') {
      state.modalLastFocus.focus();
    }
    state.modalLastFocus = null;
  }

  /* ========================================================================
     5. Navigation & Views
     ======================================================================== */
  function showView(name) {
    state.view = name;
    Object.keys(el.views).forEach(function (k) {
      el.views[k].hidden = (k !== name);
    });
    el.navHome.classList.toggle('is-active', name === 'home' || name === 'quiz' || name === 'results');
    el.navBank.classList.toggle('is-active', name === 'bank');
    el.navDocs.classList.toggle('is-active', name === 'docs');

    if (name !== 'quiz') {
      stopTimer();
    }
    if (name === 'home') {
      renderHome();
    } else if (name === 'bank') {
      renderBank();
    } else if (name === 'docs') {
      renderSlides();
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ========================================================================
     6. Filtering & Session Creation
     ======================================================================== */
  function getReviewPoolIds() {
    var set = {};
    state.progress.wrongIds.forEach(function (id) { set[id] = true; });
    state.bookmarks.forEach(function (id) { set[id] = true; });
    return Object.keys(set).map(Number).filter(function (id) { return !!QUESTION_BY_ID[id]; });
  }

  function getFilteredPool() {
    var mode = state.setup.mode;
    var diff = state.setup.difficulty;
    var base;

    if (mode === 'review') {
      var ids = getReviewPoolIds();
      base = ids.map(function (id) { return QUESTION_BY_ID[id]; });
    } else {
      var selected = {};
      state.setup.chapters.forEach(function (id) { selected[id] = true; });
      base = ALL_QUESTIONS.filter(function (q) { return !!selected[q.chapter]; });
    }

    if (diff !== 'all') {
      base = base.filter(function (q) { return q.difficulty === diff; });
    }
    return base;
  }

  function cloneQuestionForSession(q, doShuffleOptions) {
    var indices = [0, 1, 2, 3];
    if (doShuffleOptions) {
      indices = shuffleArray(indices);
    }
    var newOptions = indices.map(function (idx) { return q.options[idx]; });
    var newAnswer = indices.indexOf(q.answer);
    return {
      id: q.id,
      chapter: q.chapter,
      chapterLabel: q.chapterLabel,
      topic: q.topic,
      difficulty: q.difficulty,
      question: q.question,
      options: newOptions,
      answer: newAnswer,
      explanation: q.explanation,
      sourceRef: q.sourceRef
    };
  }

  function startSession(customQuestions, customMode, durationSec) {
    var mode = customMode || state.setup.mode;
    var pool = customQuestions ? customQuestions.slice() : getFilteredPool();
    if (pool.length === 0) return;

    if (!customQuestions) {
      if (state.setup.shuffleQuestions) {
        pool = shuffleArray(pool);
      }
      if (state.setup.count !== 'all') {
        var limit = Number(state.setup.count);
        if (limit > 0 && pool.length > limit) {
          pool = pool.slice(0, limit);
        }
      }
    } else if (state.setup.shuffleQuestions) {
      pool = shuffleArray(pool);
    }

    var sessionQuestions = pool.map(function (q) {
      return cloneQuestionForSession(q, state.setup.shuffleOptions);
    });

    var examDuration = mode === 'exam'
      ? (typeof durationSec === 'number' ? durationSec : state.setup.durationMin * 60)
      : 0;

    state.session = {
      mode: mode,
      questions: sessionQuestions,
      answers: {},
      flagged: [],
      currentIndex: 0,
      elapsedSec: 0,
      durationSec: examDuration,
      startedAt: Date.now()
    };

    // Pre-mark already bookmarked questions as flagged in this session
    sessionQuestions.forEach(function (sq) {
      if (state.bookmarks.indexOf(sq.id) !== -1) {
        state.session.flagged.push(sq.id);
      }
    });

    persistSession();
    showView('quiz');
    renderQuiz();
    startTimer();
  }

  function persistSession() {
    if (state.session) {
      storageSet(STORAGE_KEYS.session, state.session);
    }
  }

  function loadSavedSession() {
    var s = storageGet(STORAGE_KEYS.session, null);
    if (!s || !Array.isArray(s.questions) || s.questions.length === 0) return null;
    if (typeof s.currentIndex !== 'number') s.currentIndex = 0;
    if (!s.answers || typeof s.answers !== 'object') s.answers = {};
    if (!Array.isArray(s.flagged)) s.flagged = [];
    return s;
  }

  function toggleBookmark(qId, forceValue) {
    var idx = state.bookmarks.indexOf(qId);
    var shouldAdd = typeof forceValue === 'boolean' ? forceValue : (idx === -1);
    if (shouldAdd && idx === -1) {
      state.bookmarks.push(qId);
    } else if (!shouldAdd && idx !== -1) {
      state.bookmarks.splice(idx, 1);
    }
    storageSet(STORAGE_KEYS.bookmarks, state.bookmarks);
    return shouldAdd;
  }

  /* ========================================================================
     7. Timer
     ======================================================================== */
  function stopTimer() {
    if (state.timerId !== null) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function updateTimerDisplay() {
    if (!state.session) return;
    if (state.session.mode === 'exam') {
      var remaining = Math.max(0, state.session.durationSec - state.session.elapsedSec);
      el.timerLabelText.textContent = 'Còn lại';
      el.timerValue.textContent = formatTime(remaining);
      el.timerBox.classList.toggle('is-urgent', remaining <= 120);
    } else {
      el.timerLabelText.textContent = 'Thời gian';
      el.timerValue.textContent = formatTime(state.session.elapsedSec);
      el.timerBox.classList.remove('is-urgent');
    }
  }

  function startTimer() {
    stopTimer();
    updateTimerDisplay();
    state.timerId = setInterval(function () {
      if (!state.session || state.view !== 'quiz') {
        stopTimer();
        return;
      }
      state.session.elapsedSec += 1;
      updateTimerDisplay();
      if (state.session.elapsedSec % 5 === 0) {
        persistSession();
      }
      if (state.session.mode === 'exam' && state.session.elapsedSec >= state.session.durationSec) {
        stopTimer();
        finalizeQuiz();
      }
    }, 1000);
  }

  /* ========================================================================
     8. Render View 1: Home / Setup
     ======================================================================== */
  function renderChapterGrid() {
    var counts = {};
    ALL_QUESTIONS.forEach(function (q) {
      counts[q.chapter] = (counts[q.chapter] || 0) + 1;
    });

    var html = CHAPTERS.map(function (ch) {
      var selected = state.setup.chapters.indexOf(ch.id) !== -1;
      return (
        '<button type="button" class="chapter-chip' + (selected ? ' is-selected' : '') + '" ' +
        'data-chapter="' + escapeHtml(ch.id) + '" aria-pressed="' + (selected ? 'true' : 'false') + '">' +
          '<span class="chapter-chip-top">' +
            '<span class="chapter-code">' + escapeHtml(ch.code) + '</span>' +
            '<span class="chapter-count">' + (counts[ch.id] || 0) + ' câu</span>' +
          '</span>' +
          '<span class="chapter-name">' + escapeHtml(ch.shortLabel) + '</span>' +
          '<span class="chapter-std">' + escapeHtml(ch.standards) + '</span>' +
        '</button>'
      );
    }).join('');

    el.chapterGrid.innerHTML = html;

    var allSelected = state.setup.chapters.length === CHAPTERS.length;
    el.btnToggleAllChapters.textContent = allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả';
  }

  function renderHomeCoverage() {
    var masteredSet = {};
    state.progress.masteredIds.forEach(function (id) { masteredSet[id] = true; });
    var totalQuestions = ALL_QUESTIONS.length;
    var totalMastered = state.progress.masteredIds.length;
    var ratioAll = totalQuestions > 0 ? (totalMastered / totalQuestions) : 0;

    if (el.coverageSummary) {
      el.coverageSummary.textContent = totalMastered + ' / ' + totalQuestions + ' câu đã đúng';
    }
    if (el.sidebarCoverageText) {
      el.sidebarCoverageText.textContent = 'Đã phủ ' + totalMastered + ' / ' + totalQuestions + ' câu';
    }
    if (el.sidebarCoverageFill) {
      el.sidebarCoverageFill.style.transform = 'scaleX(' + ratioAll.toFixed(4) + ')';
    }

    if (!el.homeChapterCoverage) return;

    var selectedSet = {};
    state.setup.chapters.forEach(function (id) { selectedSet[id] = true; });

    var html = CHAPTERS.map(function (ch) {
      var chQs = ALL_QUESTIONS.filter(function (q) { return q.chapter === ch.id; });
      var chTotal = chQs.length;
      var chMastered = chQs.filter(function (q) { return !!masteredSet[q.id]; }).length;
      var chRatio = chTotal > 0 ? (chMastered / chTotal) : 0;
      var isHighlighted = state.setup.mode !== 'review' && !!selectedSet[ch.id];

      return (
        '<div class="coverage-row' + (isHighlighted ? ' is-highlighted' : '') + '">' +
          '<span class="coverage-code">' + escapeHtml(ch.code) + '</span>' +
          '<div class="coverage-track-col">' +
            '<span class="coverage-name">' + escapeHtml(ch.shortLabel) + '</span>' +
            '<div class="bar-track bar-track-sm" aria-hidden="true">' +
              '<div class="coverage-bar-fill" style="transform:scaleX(' + chRatio.toFixed(4) + ')"></div>' +
            '</div>' +
          '</div>' +
          '<span class="coverage-ratio">' + chMastered + ' / ' + chTotal + '</span>' +
        '</div>'
      );
    }).join('');

    el.homeChapterCoverage.innerHTML = html;
  }

  function renderHome() {
    // Progress stats
    var answered = state.progress.answered;
    var correct = state.progress.correct;
    var acc = answered > 0 ? Math.round((correct / answered) * 100) : 0;
    var reviewCount = getReviewPoolIds().length;

    el.statAnswered.textContent = String(answered);
    if (el.statAnsweredSub) {
      el.statAnsweredSub.textContent = answered > 0 ? (correct + ' / ' + answered + ' lượt đúng') : 'lượt làm bài';
    }
    el.statAccuracy.textContent = acc + '%';
    if (el.statAccuracySub) {
      el.statAccuracySub.textContent = answered > 0 ? ('tính trên ' + answered + ' lượt') : 'chưa có dữ liệu';
    }
    el.statReview.textContent = String(reviewCount);
    if (el.statReviewSub) {
      el.statReviewSub.textContent = state.progress.wrongIds.length + ' sai · ' + state.bookmarks.length + ' cắm cờ';
    }
    el.reviewModeCount.textContent = String(reviewCount);
    el.navBankCount.textContent = String(ALL_QUESTIONS.length);

    if (el.modeDescText) {
      el.modeDescText.textContent = MODE_DESC[state.setup.mode] || '';
    }

    // Resume banner
    var saved = loadSavedSession();
    if (saved) {
      var doneCount = Object.keys(saved.answers).length;
      el.resumeBanner.hidden = false;
      el.resumeTitle.textContent = 'Bài làm đang dở — ' + (MODE_LABEL[saved.mode] || saved.mode);
      el.resumeSub.textContent = 'Đã chọn ' + doneCount + ' / ' + saved.questions.length + ' câu · Đang ở câu ' + (saved.currentIndex + 1);
    } else {
      el.resumeBanner.hidden = true;
    }

    // Mode cards
    document.querySelectorAll('.mode-card').forEach(function (card) {
      var active = card.getAttribute('data-mode') === state.setup.mode;
      card.classList.toggle('is-selected', active);
      card.setAttribute('aria-checked', active ? 'true' : 'false');
    });

    // Chapters visibility (disabled in review mode)
    var isReview = state.setup.mode === 'review';
    el.chapterSection.hidden = isReview;
    el.durationGroup.hidden = state.setup.mode !== 'exam';
    if (!isReview) {
      renderChapterGrid();
    }

    renderHomeCoverage();

    // Difficulty pills
    el.difficultyPills.querySelectorAll('.pill-btn').forEach(function (btn) {
      var active = btn.getAttribute('data-diff') === state.setup.difficulty;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });

    // Count pills
    el.countPills.querySelectorAll('.pill-btn').forEach(function (btn) {
      var active = btn.getAttribute('data-count') === String(state.setup.count);
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });

    // Duration pills
    el.durationPills.querySelectorAll('.pill-btn').forEach(function (btn) {
      var active = Number(btn.getAttribute('data-duration')) === state.setup.durationMin;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });

    el.optShuffleQ.checked = state.setup.shuffleQuestions;
    el.optShuffleOpt.checked = state.setup.shuffleOptions;

    // Available pool & CTA
    var pool = getFilteredPool();
    var targetCount = pool.length;
    if (state.setup.count !== 'all') {
      targetCount = Math.min(pool.length, Number(state.setup.count));
    }

    if (targetCount === 0) {
      el.btnStart.disabled = true;
      el.btnStartLabel.textContent = 'Không có câu phù hợp';
      el.setupNotice.hidden = false;
      if (isReview && reviewCount === 0) {
        el.setupNoticeText.textContent = 'Chưa có câu làm sai hoặc cắm cờ nào — hãy làm một bài luyện tập hoặc cắm cờ trong Ngân hàng';
      } else if (!isReview && state.setup.chapters.length === 0) {
        el.setupNoticeText.textContent = 'Vui lòng chọn ít nhất một chương để bắt đầu làm bài';
      } else {
        el.setupNoticeText.textContent = 'Không tìm thấy câu hỏi nào khớp với bộ lọc hiện tại — đổi độ khó sang "Tất cả" hoặc chọn thêm chương';
      }
    } else {
      el.btnStart.disabled = false;
      el.setupNotice.hidden = true;
      el.btnStartLabel.textContent = 'Bắt đầu làm bài (' + targetCount + ' câu)';
    }
  }

  /* ========================================================================
     9. Render View 2: Quiz Workspace
     ======================================================================== */
  function renderQuiz() {
    var s = state.session;
    if (!s) return;

    var total = s.questions.length;
    var idx = Math.max(0, Math.min(total - 1, s.currentIndex));
    s.currentIndex = idx;
    var q = s.questions[idx];
    var userChoice = Object.prototype.hasOwnProperty.call(s.answers, q.id) ? s.answers[q.id] : null;
    var isPractice = s.mode !== 'exam';
    var revealed = isPractice && userChoice !== null;
    var isFlagged = s.flagged.indexOf(q.id) !== -1;

    // Progress
    var answeredCount = Object.keys(s.answers).length;
    var pct = Math.round(((idx + 1) / total) * 100);
    var ratio = total > 0 ? ((idx + 1) / total) : 0;
    el.quizProgressLabel.textContent = 'Câu ' + (idx + 1) + ' / ' + total;
    el.quizModeLabel.textContent = MODE_LABEL[s.mode] || s.mode;
    el.quizProgressbar.setAttribute('aria-valuenow', String(pct));
    el.quizProgressFill.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';

    // Meta badges
    el.qNumberBadge.textContent = 'Câu ' + pad2(idx + 1) + ' / ' + pad2(total);
    var ch = CHAPTER_BY_ID[q.chapter];
    el.qChapterBadge.textContent = ch ? (ch.code + ' · ' + ch.shortLabel) : q.chapterLabel;
    el.qDiffBadge.textContent = DIFF_LABEL[q.difficulty] || q.difficulty;
    el.qDiffBadge.className = 'badge badge-' + q.difficulty;
    el.qTopic.textContent = q.topic || '';

    // Question text (safe via textContent)
    el.qText.textContent = q.question;

    // Options
    var optHtml = q.options.map(function (optText, i) {
      var cls = ['option-btn'];
      var statusHtml = '';
      if (revealed) {
        if (i === q.answer) {
          cls.push('is-correct');
          statusHtml = '<span class="option-status">' + svgIcon('check') + 'Đúng</span>';
        } else if (i === userChoice) {
          cls.push('is-wrong');
          statusHtml = '<span class="option-status">' + svgIcon('x') + 'Bạn chọn</span>';
        } else {
          cls.push('is-dimmed');
        }
      } else if (i === userChoice) {
        cls.push('is-selected');
      }

      return (
        '<li>' +
          '<button type="button" class="' + cls.join(' ') + '" data-opt-index="' + i + '"' +
            (revealed ? ' disabled' : '') +
            ' aria-pressed="' + (i === userChoice ? 'true' : 'false') + '">' +
            '<span class="option-key">' + OPTION_LETTERS[i] + '</span>' +
            '<span class="option-body">' + escapeHtml(optText) + '</span>' +
            statusHtml +
          '</button>' +
        '</li>'
      );
    }).join('');
    el.qOptions.innerHTML = optHtml;

    // Explanation (Practice / Review mode once answered)
    if (revealed) {
      var ok = userChoice === q.answer;
      el.qExplanation.hidden = false;
      el.qExplanation.className = 'explanation-box ' + (ok ? 'is-correct' : 'is-wrong');
      el.qExpTitle.innerHTML = ok
        ? svgIcon('check') + 'Chính xác'
        : svgIcon('x') + 'Chưa đúng — Đáp án đúng là ' + OPTION_LETTERS[q.answer];
      el.qExpText.textContent = q.explanation || '';
      el.qExpSource.textContent = q.sourceRef ? ('Nguồn: ' + q.sourceRef) : '';
    } else {
      el.qExplanation.hidden = true;
    }

    // Navigation & Flag buttons
    el.btnPrev.disabled = idx === 0;
    el.btnNextLabel.textContent = idx === total - 1 ? 'Nộp bài' : 'Câu tiếp';
    el.btnFlag.classList.toggle('is-flagged', isFlagged);
    el.btnFlag.setAttribute('aria-pressed', isFlagged ? 'true' : 'false');
    el.btnFlagLabel.textContent = isFlagged ? 'Đã cắm cờ' : 'Cắm cờ';

    // Sidebar stats
    el.sideAnswered.textContent = String(answeredCount);
    el.sideRemaining.textContent = String(total - answeredCount);
    el.sideFlagged.textContent = String(s.flagged.length);

    // Question map
    var mapHtml = s.questions.map(function (item, i) {
      var cls = ['nav-cell'];
      var hasAns = Object.prototype.hasOwnProperty.call(s.answers, item.id);
      if (hasAns) {
        if (isPractice) {
          cls.push(s.answers[item.id] === item.answer ? 'is-correct' : 'is-wrong');
        } else {
          cls.push('is-answered');
        }
      }
      if (s.flagged.indexOf(item.id) !== -1) cls.push('is-flagged');
      if (i === idx) cls.push('is-current');
      return (
        '<button type="button" class="' + cls.join(' ') + '" data-jump="' + i + '" ' +
        'aria-label="Câu ' + (i + 1) + (hasAns ? ', đã chọn' : ', chưa làm') + (s.flagged.indexOf(item.id) !== -1 ? ', đã cắm cờ' : '') + '"' +
        (i === idx ? ' aria-current="step"' : '') + '>' + (i + 1) + '</button>'
      );
    }).join('');
    el.navMapGrid.innerHTML = mapHtml;

    updateTimerDisplay();
  }

  function selectOption(optIndex) {
    var s = state.session;
    if (!s) return;
    var q = s.questions[s.currentIndex];
    if (s.mode !== 'exam' && Object.prototype.hasOwnProperty.call(s.answers, q.id)) {
      return; // Locked in practice/review mode once revealed
    }
    s.answers[q.id] = optIndex;
    persistSession();
    renderQuiz();
  }

  function toggleCurrentFlag() {
    var s = state.session;
    if (!s) return;
    var q = s.questions[s.currentIndex];
    var fIdx = s.flagged.indexOf(q.id);
    var flaggedNow;
    if (fIdx === -1) {
      s.flagged.push(q.id);
      flaggedNow = true;
    } else {
      s.flagged.splice(fIdx, 1);
      flaggedNow = false;
    }
    toggleBookmark(q.id, flaggedNow);
    persistSession();
    renderQuiz();
  }

  function requestSubmitQuiz() {
    var s = state.session;
    if (!s) return;
    var unanswered = s.questions.length - Object.keys(s.answers).length;
    if (unanswered > 0) {
      openModal(
        'Nộp bài ngay?',
        'Bạn còn ' + unanswered + ' / ' + s.questions.length + ' câu chưa chọn đáp án. Các câu bỏ qua sẽ được tính là sai.',
        'Nộp bài',
        'primary',
        finalizeQuiz
      );
    } else {
      finalizeQuiz();
    }
  }

  function finalizeQuiz() {
    var s = state.session;
    if (!s) return;
    stopTimer();

    var total = s.questions.length;
    var correct = 0;
    var wrongIds = [];
    var chapterStats = {};

    s.questions.forEach(function (q) {
      if (!chapterStats[q.chapter]) {
        var ch = CHAPTER_BY_ID[q.chapter];
        chapterStats[q.chapter] = {
          id: q.chapter,
          label: ch ? ch.label : q.chapterLabel,
          total: 0,
          correct: 0
        };
      }
      chapterStats[q.chapter].total += 1;

      var userAns = Object.prototype.hasOwnProperty.call(s.answers, q.id) ? s.answers[q.id] : null;
      var isCorrect = userAns === q.answer;
      if (isCorrect) {
        correct += 1;
        chapterStats[q.chapter].correct += 1;
        var wIdx = state.progress.wrongIds.indexOf(q.id);
        if (wIdx !== -1) state.progress.wrongIds.splice(wIdx, 1);
        if (state.progress.masteredIds.indexOf(q.id) === -1) {
          state.progress.masteredIds.push(q.id);
        }
      } else {
        wrongIds.push(q.id);
        if (state.progress.wrongIds.indexOf(q.id) === -1) {
          state.progress.wrongIds.push(q.id);
        }
        var mIdx = state.progress.masteredIds.indexOf(q.id);
        if (mIdx !== -1) state.progress.masteredIds.splice(mIdx, 1);
      }
    });

    // Update overall progress
    state.progress.answered += total;
    state.progress.correct += correct;
    storageSet(STORAGE_KEYS.progress, state.progress);

    // Preserve chapter order
    var breakdown = [];
    CHAPTERS.forEach(function (ch) {
      if (chapterStats[ch.id]) breakdown.push(chapterStats[ch.id]);
    });

    state.results = {
      mode: s.mode,
      questions: s.questions,
      answers: s.answers,
      flagged: s.flagged,
      total: total,
      correct: correct,
      wrongIds: wrongIds,
      elapsedSec: s.elapsedSec,
      breakdown: breakdown
    };

    state.session = null;
    storageRemove(STORAGE_KEYS.session);
    state.reviewFilter = 'all';

    showView('results');
    renderResults();
  }

  /* ========================================================================
     10. Render View 3: Results & Review
     ======================================================================== */
  function renderResults() {
    var r = state.results;
    if (!r) return;

    var score10 = r.total > 0 ? Math.round((r.correct / r.total) * 1000) / 100 : 0;
    var pct = r.total > 0 ? Math.round((r.correct / r.total) * 100) : 0;

    el.resScore.textContent = score10.toFixed(2);
    el.resGrade.textContent = getGradeLabel(score10);
    el.resCorrect.textContent = r.correct + '/' + r.total;
    el.resPercent.textContent = pct + '%';
    el.resTime.textContent = formatTime(r.elapsedSec);

    if (r.wrongIds.length > 0) {
      el.btnRetryWrong.hidden = false;
      el.btnRetryWrong.textContent = 'Làm lại các câu sai (' + r.wrongIds.length + ')';
    } else {
      el.btnRetryWrong.hidden = true;
    }

    // Chapter breakdown bars
    var barsHtml = r.breakdown.map(function (b) {
      var bpct = b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0;
      var tier = bpct >= 80 ? 'is-high' : (bpct >= 50 ? 'is-mid' : 'is-low');
      return (
        '<div>' +
          '<div class="bar-item-head">' +
            '<span class="bar-item-name">' + escapeHtml(b.label) + '</span>' +
            '<span class="bar-item-stat">' + b.correct + '/' + b.total + ' (' + bpct + '%)</span>' +
          '</div>' +
          '<div class="bar-track" aria-hidden="true">' +
            '<div class="bar-fill ' + tier + '" style="transform:scaleX(' + (bpct / 100).toFixed(4) + ')"></div>' +
          '</div>' +
        '</div>'
      );
    }).join('');
    el.resBreakdown.innerHTML = barsHtml;

    // Review filter pills
    el.reviewFilterPills.querySelectorAll('.pill-btn').forEach(function (btn) {
      var active = btn.getAttribute('data-rfilter') === state.reviewFilter;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });

    renderReviewList();
  }

  function renderReviewList() {
    var r = state.results;
    if (!r) return;

    var items = r.questions.map(function (q, idx) {
      var userAns = Object.prototype.hasOwnProperty.call(r.answers, q.id) ? r.answers[q.id] : null;
      var status = userAns === null ? 'skipped' : (userAns === q.answer ? 'correct' : 'wrong');
      var isFlagged = r.flagged.indexOf(q.id) !== -1;
      return { q: q, idx: idx, userAns: userAns, status: status, isFlagged: isFlagged };
    }).filter(function (item) {
      if (state.reviewFilter === 'correct') return item.status === 'correct';
      if (state.reviewFilter === 'wrong') return item.status === 'wrong' || item.status === 'skipped';
      if (state.reviewFilter === 'flagged') return item.isFlagged;
      return true;
    });

    if (items.length === 0) {
      el.resReviewList.innerHTML =
        '<div class="card bank-empty">' +
          '<h3>Không có câu hỏi nào trong mục lọc này</h3>' +
          '<p>Chọn "Tất cả" để xem lại toàn bộ bài làm.</p>' +
        '</div>';
      return;
    }

    var html = items.map(function (item) {
      var q = item.q;
      var statusBadge = item.status === 'correct'
        ? '<span class="badge badge-easy">' + svgIcon('check') + 'Đúng</span>'
        : (item.status === 'wrong'
          ? '<span class="badge badge-wrong">' + svgIcon('x') + 'Sai</span>'
          : '<span class="badge badge-flag">Bỏ qua</span>');

      var flagBadge = item.isFlagged ? '<span class="badge badge-flag">' + svgIcon('flag') + 'Cắm cờ</span>' : '';

      var optsHtml = q.options.map(function (optText, oi) {
        var cls = ['review-opt'];
        var label = '';
        if (oi === q.answer) {
          cls.push('is-correct');
          label = '<span class="review-opt-label">Đáp án đúng</span>';
        } else if (oi === item.userAns) {
          cls.push('is-user-wrong');
          label = '<span class="review-opt-label">Bạn chọn</span>';
        }
        return (
          '<li class="' + cls.join(' ') + '">' +
            '<span><strong>' + OPTION_LETTERS[oi] + '.</strong> ' + escapeHtml(optText) + '</span>' +
            label +
          '</li>'
        );
      }).join('');

      return (
        '<article class="review-item is-' + item.status + '">' +
          '<div class="review-item-head">' +
            '<div class="review-tags">' +
              '<span class="badge badge-mono">Câu ' + (item.idx + 1) + '</span>' +
              '<span class="badge">' + escapeHtml(q.chapterLabel) + '</span>' +
              '<span class="badge badge-' + q.difficulty + '">' + escapeHtml(DIFF_LABEL[q.difficulty] || q.difficulty) + '</span>' +
              flagBadge +
            '</div>' +
            statusBadge +
          '</div>' +
          '<p class="review-q">' + escapeHtml(q.question) + '</p>' +
          '<ul class="review-options">' + optsHtml + '</ul>' +
          '<div class="review-exp">' +
            '<strong>Giải thích:</strong> ' + escapeHtml(q.explanation) +
            (q.sourceRef ? '<div class="explanation-source">Nguồn: ' + escapeHtml(q.sourceRef) + '</div>' : '') +
          '</div>' +
        '</article>'
      );
    }).join('');

    el.resReviewList.innerHTML = html;
  }

  /* ========================================================================
     11. Render View 4: Question Bank
     ======================================================================== */
  function populateBankChapterSelect() {
    var html = '<option value="all">Tất cả chương (' + ALL_QUESTIONS.length + ')</option>';
    CHAPTERS.forEach(function (ch) {
      var cnt = ALL_QUESTIONS.filter(function (q) { return q.chapter === ch.id; }).length;
      html += '<option value="' + escapeHtml(ch.id) + '">' + escapeHtml(ch.label) + ' (' + cnt + ')</option>';
    });
    el.bankChapter.innerHTML = html;
  }

  function renderBank() {
    var query = normalizeText(el.bankSearch.value.trim());
    var chapter = el.bankChapter.value;
    var diff = el.bankDiff.value;
    var showAns = el.bankShowAnswers.checked;
    var onlyFlagged = el.bankOnlyFlagged.checked;

    var filtered = ALL_QUESTIONS.filter(function (q) {
      if (chapter !== 'all' && q.chapter !== chapter) return false;
      if (diff !== 'all' && q.difficulty !== diff) return false;
      if (onlyFlagged && state.bookmarks.indexOf(q.id) === -1) return false;
      if (query) {
        var haystack = normalizeText(
          q.question + ' ' + q.topic + ' ' + q.explanation + ' ' + q.sourceRef + ' ' + q.chapterLabel + ' ' + q.options.join(' ')
        );
        if (haystack.indexOf(query) === -1) return false;
      }
      return true;
    });

    el.bankCount.textContent = 'Hiển thị ' + filtered.length + ' / ' + ALL_QUESTIONS.length + ' câu';

    if (filtered.length === 0) {
      el.bankList.innerHTML =
        '<div class="card bank-empty">' +
          '<h3>Không tìm thấy câu hỏi phù hợp</h3>' +
          '<p>Hãy thử đổi từ khóa tìm kiếm hoặc bỏ bớt bộ lọc chương / độ khó.</p>' +
        '</div>';
      return;
    }

    var html = filtered.map(function (q) {
      var isFlagged = state.bookmarks.indexOf(q.id) !== -1;
      var optsHtml = q.options.map(function (optText, oi) {
        var isRight = showAns && oi === q.answer;
        return (
          '<li class="review-opt' + (isRight ? ' is-correct' : '') + '">' +
            '<span><strong>' + OPTION_LETTERS[oi] + '.</strong> ' + escapeHtml(optText) + '</span>' +
            (isRight ? '<span class="review-opt-label">Đáp án đúng</span>' : '') +
          '</li>'
        );
      }).join('');

      var expHtml = showAns
        ? (
          '<div class="review-exp">' +
            '<strong>Giải thích:</strong> ' + escapeHtml(q.explanation) +
            (q.sourceRef ? '<div class="explanation-source">Nguồn: ' + escapeHtml(q.sourceRef) + '</div>' : '') +
          '</div>'
        )
        : '';

      return (
        '<article class="review-item">' +
          '<div class="review-item-head">' +
            '<div class="review-tags">' +
              '<span class="badge badge-mono">#' + q.id + '</span>' +
              '<span class="badge">' + escapeHtml(q.chapterLabel) + '</span>' +
              '<span class="badge badge-' + q.difficulty + '">' + escapeHtml(DIFF_LABEL[q.difficulty] || q.difficulty) + '</span>' +
              (q.topic ? '<span class="question-topic">' + escapeHtml(q.topic) + '</span>' : '') +
            '</div>' +
            '<button type="button" class="btn btn-secondary btn-sm btn-flag' + (isFlagged ? ' is-flagged' : '') + '" ' +
              'data-bank-flag="' + q.id + '" aria-pressed="' + (isFlagged ? 'true' : 'false') + '">' +
              svgIcon('flag') +
              '<span>' + (isFlagged ? 'Đã cắm cờ' : 'Cắm cờ') + '</span>' +
            '</button>' +
          '</div>' +
          '<p class="review-q">' + escapeHtml(q.question) + '</p>' +
          '<ul class="review-options">' + optsHtml + '</ul>' +
          expHtml +
        '</article>'
      );
    }).join('');

    el.bankList.innerHTML = html;
  }

  /* ========================================================================
     11b. Render View 5: Original Slide Viewer (Chapters 1–10)
     ======================================================================== */
  function getSlideQuestionCount(quizChapter) {
    return ALL_QUESTIONS.filter(function (q) { return q.chapter === quizChapter; }).length;
  }

  function renderSlidesToc(activeSlideId) {
    function buildGroup(label, list) {
      if (list.length === 0) return '';
      var items = list.map(function (s) {
        var active = s.id === activeSlideId;
        return (
          '<button type="button" class="docs-toc-btn' + (active ? ' is-active' : '') + '" data-slide-id="' + escapeHtml(s.id) + '" title="' + escapeHtml(s.title) + '">' +
            '<span class="docs-toc-num">C' + s.num + '</span>' +
            '<span class="docs-toc-text">' + escapeHtml(s.shortTitle) + '</span>' +
            '<span class="docs-toc-page">tr.' + s.startPage + '</span>' +
          '</button>'
        );
      }).join('');
      return '<div class="docs-toc-group-label">' + escapeHtml(label) + '</div><div class="docs-toc-list-grid">' + items + '</div>';
    }

    var partA = SLIDES.filter(function (s) { return s.num <= 6; });
    var partB = SLIDES.filter(function (s) { return s.num >= 7; });

    el.docsTocList.innerHTML =
      buildGroup('Phần A · Công tác đất', partA) +
      buildGroup('Phần B · Bê tông toàn khối', partB);
  }

  function buildSlidePdfUrl(slide, forEmbed) {
    var isFileProto = (typeof location !== 'undefined' && location.protocol === 'file:');
    var query = (forEmbed && !isFileProto) ? ('?ch=' + encodeURIComponent(slide.id)) : '';
    var viewHash = forEmbed ? '&view=FitH' : '';
    return slide.file + query + '#page=' + slide.startPage + viewHash;
  }

  function renderSlides() {
    if (SLIDES.length === 0) {
      el.docsTocList.innerHTML = '';
      el.slideFrameWrap.innerHTML = '<div class="slide-empty">Chưa tải được danh mục slide PDF.</div>';
      return;
    }

    if (state.slideIndex < 0) state.slideIndex = 0;
    if (state.slideIndex >= SLIDES.length) state.slideIndex = SLIDES.length - 1;

    var slide = SLIDES[state.slideIndex];
    renderSlidesToc(slide.id);

    var pageRange = slide.startPage === slide.endPage
      ? ('Trang ' + slide.startPage + ' / ' + slide.totalPages)
      : ('Trang ' + slide.startPage + '–' + slide.endPage + ' / ' + slide.totalPages);

    el.slideChapterBadge.textContent = 'Chương ' + slide.num;
    el.slidePartBadge.textContent = slide.part;
    el.slidePageBadge.textContent = pageRange;
    el.slideTitle.textContent = slide.title;
    el.slideFileMeta.textContent = 'File gốc: ' + slide.fileName;

    var qCount = getSlideQuestionCount(slide.quizChapter);
    var chObj = CHAPTER_BY_ID[slide.quizChapter];
    el.btnSlidePractice.textContent = chObj
      ? ('Luyện ' + chObj.code + ' (' + qCount + ' câu)')
      : ('Luyện chương này (' + qCount + ' câu)');

    el.btnSlideOpen.setAttribute('href', buildSlidePdfUrl(slide, false));
    el.btnSlideDownload.setAttribute('href', slide.file);
    el.btnSlideDownload.setAttribute('download', slide.fileName);

    el.slideChapterPos.textContent = 'Chương ' + slide.num + ' / ' + SLIDES.length;
    el.btnSlidePrev.disabled = (state.slideIndex === 0);
    el.btnSlideNext.disabled = (state.slideIndex === SLIDES.length - 1);

    if (state.renderedSlideId !== slide.id) {
      var iframe = document.createElement('iframe');
      iframe.className = 'slide-iframe';
      iframe.src = buildSlidePdfUrl(slide, true);
      iframe.title = slide.title;
      iframe.setAttribute('loading', 'eager');
      el.slideFrameWrap.innerHTML = '';
      el.slideFrameWrap.appendChild(iframe);
      state.renderedSlideId = slide.id;
    }
  }

  /* ========================================================================
     12. Event Binding
     ======================================================================== */
  function bindEvents() {
    el.btnTheme.addEventListener('click', toggleTheme);
    if (el.btnThemeMobile) el.btnThemeMobile.addEventListener('click', toggleTheme);

    // Header navigation
    function goHome() {
      if (state.view === 'quiz' && state.session) {
        persistSession();
      }
      showView('home');
    }
    el.btnBrand.addEventListener('click', goHome);
    el.navHome.addEventListener('click', goHome);
    el.navBank.addEventListener('click', function () {
      if (state.view === 'quiz' && state.session) {
        persistSession();
      }
      showView('bank');
    });
    el.navDocs.addEventListener('click', function () {
      if (state.view === 'quiz' && state.session) {
        persistSession();
      }
      showView('docs');
    });

    // Progress reset
    el.btnResetProgress.addEventListener('click', function () {
      openModal(
        'Đặt lại tiến độ ôn tập?',
        'Toàn bộ số câu đã làm, tỷ lệ đúng và danh sách câu sai sẽ bị xóa. Các câu cắm cờ trong Ngân hàng vẫn được giữ lại.',
        'Đặt lại',
        'danger',
        function () {
          state.progress = { answered: 0, correct: 0, wrongIds: [], masteredIds: [] };
          storageSet(STORAGE_KEYS.progress, state.progress);
          renderHome();
        }
      );
    });

    // Resume / Discard session
    el.btnResume.addEventListener('click', function () {
      var saved = loadSavedSession();
      if (!saved) return;
      state.session = saved;
      showView('quiz');
      renderQuiz();
      startTimer();
    });

    el.btnDiscardSession.addEventListener('click', function () {
      openModal(
        'Hủy bài làm đang dở?',
        'Tiến trình của bài làm chưa nộp sẽ bị xóa khỏi bộ nhớ trình duyệt.',
        'Hủy bài dở',
        'danger',
        function () {
          state.session = null;
          storageRemove(STORAGE_KEYS.session);
          renderHome();
        }
      );
    });

    // Mode selection
    document.querySelectorAll('.mode-card').forEach(function (card) {
      card.addEventListener('click', function () {
        var nextMode = card.getAttribute('data-mode');
        state.setup.mode = nextMode;
        if (nextMode === 'exam') {
          state.setup.count = '40';
        } else if (nextMode === 'review') {
          state.setup.count = 'all';
        } else if (state.setup.count === '40') {
          state.setup.count = '20';
        }
        renderHome();
      });
    });

    // Chapter selection
    el.chapterGrid.addEventListener('click', function (e) {
      var btn = e.target.closest('.chapter-chip');
      if (!btn) return;
      var chId = btn.getAttribute('data-chapter');
      var idx = state.setup.chapters.indexOf(chId);
      if (idx === -1) {
        state.setup.chapters.push(chId);
      } else {
        state.setup.chapters.splice(idx, 1);
      }
      renderHome();
    });

    el.btnToggleAllChapters.addEventListener('click', function () {
      if (state.setup.chapters.length === CHAPTERS.length) {
        state.setup.chapters = [];
      } else {
        state.setup.chapters = CHAPTERS.map(function (c) { return c.id; });
      }
      renderHome();
    });

    // Filter pills
    el.difficultyPills.addEventListener('click', function (e) {
      var btn = e.target.closest('.pill-btn');
      if (!btn) return;
      state.setup.difficulty = btn.getAttribute('data-diff');
      renderHome();
    });

    el.countPills.addEventListener('click', function (e) {
      var btn = e.target.closest('.pill-btn');
      if (!btn) return;
      state.setup.count = btn.getAttribute('data-count');
      renderHome();
    });

    el.durationPills.addEventListener('click', function (e) {
      var btn = e.target.closest('.pill-btn');
      if (!btn) return;
      state.setup.durationMin = Number(btn.getAttribute('data-duration')) || 45;
      renderHome();
    });

    el.optShuffleQ.addEventListener('change', function () {
      state.setup.shuffleQuestions = el.optShuffleQ.checked;
    });
    el.optShuffleOpt.addEventListener('change', function () {
      state.setup.shuffleOptions = el.optShuffleOpt.checked;
    });

    el.btnStart.addEventListener('click', function () {
      startSession(null, state.setup.mode);
    });

    // Quiz interactions
    el.qOptions.addEventListener('click', function (e) {
      var btn = e.target.closest('.option-btn');
      if (!btn || btn.disabled) return;
      selectOption(Number(btn.getAttribute('data-opt-index')));
    });

    el.btnPrev.addEventListener('click', function () {
      if (!state.session || state.session.currentIndex <= 0) return;
      state.session.currentIndex -= 1;
      persistSession();
      renderQuiz();
    });

    el.btnNext.addEventListener('click', function () {
      if (!state.session) return;
      if (state.session.currentIndex < state.session.questions.length - 1) {
        state.session.currentIndex += 1;
        persistSession();
        renderQuiz();
      } else {
        requestSubmitQuiz();
      }
    });

    el.btnFlag.addEventListener('click', toggleCurrentFlag);

    el.navMapGrid.addEventListener('click', function (e) {
      var cell = e.target.closest('.nav-cell');
      if (!cell || !state.session) return;
      state.session.currentIndex = Number(cell.getAttribute('data-jump'));
      persistSession();
      renderQuiz();
    });

    el.btnSubmit.addEventListener('click', requestSubmitQuiz);
    el.btnExitQuiz.addEventListener('click', function () {
      if (state.session) persistSession();
      showView('home');
    });

    // Results actions
    el.btnRetryWrong.addEventListener('click', function () {
      if (!state.results || state.results.wrongIds.length === 0) return;
      var wrongQs = state.results.wrongIds
        .map(function (id) { return QUESTION_BY_ID[id]; })
        .filter(Boolean);
      startSession(wrongQs, 'practice');
    });

    el.btnNewQuiz.addEventListener('click', function () {
      showView('home');
    });

    el.btnResultsHome.addEventListener('click', function () {
      showView('home');
    });

    el.reviewFilterPills.addEventListener('click', function (e) {
      var btn = e.target.closest('.pill-btn');
      if (!btn) return;
      state.reviewFilter = btn.getAttribute('data-rfilter');
      el.reviewFilterPills.querySelectorAll('.pill-btn').forEach(function (b) {
        var active = b === btn;
        b.classList.toggle('is-selected', active);
        b.setAttribute('aria-checked', active ? 'true' : 'false');
      });
      renderReviewList();
    });

    // Question bank filters
    el.bankSearch.addEventListener('input', renderBank);
    el.bankChapter.addEventListener('change', renderBank);
    el.bankDiff.addEventListener('change', renderBank);
    el.bankShowAnswers.addEventListener('change', renderBank);
    el.bankOnlyFlagged.addEventListener('change', renderBank);
    el.bankList.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-bank-flag]');
      if (!btn) return;
      var qId = Number(btn.getAttribute('data-bank-flag'));
      toggleBookmark(qId);
      renderBank();
    });

    // Slide Viewer events
    el.docsTocList.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-slide-id]');
      if (!btn) return;
      var slideId = btn.getAttribute('data-slide-id');
      var idx = -1;
      for (var i = 0; i < SLIDES.length; i++) {
        if (SLIDES[i].id === slideId) { idx = i; break; }
      }
      if (idx === -1) return;
      state.slideIndex = idx;
      renderSlides();
    });

    el.btnSlidePrev.addEventListener('click', function () {
      if (state.slideIndex <= 0) return;
      state.slideIndex -= 1;
      renderSlides();
    });

    el.btnSlideNext.addEventListener('click', function () {
      if (state.slideIndex >= SLIDES.length - 1) return;
      state.slideIndex += 1;
      renderSlides();
    });

    el.btnSlidePractice.addEventListener('click', function () {
      var slide = SLIDES[state.slideIndex];
      if (!slide) return;
      state.setup.mode = 'practice';
      state.setup.chapters = [slide.quizChapter];
      state.setup.difficulty = 'all';
      state.setup.count = '20';
      startSession(null, 'practice');
    });

    el.btnSlideFullscreen.addEventListener('click', function () {
      if (document.fullscreenElement) {
        if (document.exitFullscreen) document.exitFullscreen();
      } else if (el.slideViewerCard.requestFullscreen) {
        el.slideViewerCard.requestFullscreen();
      }
    });

    // Modal events
    el.modalCancel.addEventListener('click', closeModal);
    el.modalConfirm.addEventListener('click', function () {
      var fn = state.modalConfirmFn;
      closeModal();
      if (typeof fn === 'function') fn();
    });
    el.modal.addEventListener('click', function (e) {
      if (e.target === el.modal) closeModal();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', function (e) {
      if (!el.modal.hidden) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeModal();
        }
        return;
      }

      if (state.view !== 'quiz' || !state.session) return;

      var active = document.activeElement;
      if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')) {
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      var key = e.key.toLowerCase();
      if (key >= '1' && key <= '4') {
        e.preventDefault();
        selectOption(Number(key) - 1);
      } else if (key === 'a' || key === 'b' || key === 'c' || key === 'd') {
        e.preventDefault();
        selectOption(OPTION_LETTERS.indexOf(key.toUpperCase()));
      } else if (e.key === 'ArrowLeft') {
        if (state.session.currentIndex > 0) {
          e.preventDefault();
          state.session.currentIndex -= 1;
          persistSession();
          renderQuiz();
        }
      } else if (e.key === 'ArrowRight') {
        if (state.session.currentIndex < state.session.questions.length - 1) {
          e.preventDefault();
          state.session.currentIndex += 1;
          persistSession();
          renderQuiz();
        }
      } else if (key === 'f') {
        e.preventDefault();
        toggleCurrentFlag();
      } else if (e.key === 'Enter' && (!active || active.tagName !== 'BUTTON')) {
        e.preventDefault();
        if (state.session.currentIndex < state.session.questions.length - 1) {
          state.session.currentIndex += 1;
          persistSession();
          renderQuiz();
        } else {
          requestSubmitQuiz();
        }
      }
    });
  }

  /* ========================================================================
     13. Initialize
     ======================================================================== */
  function init() {
    syncThemeUI();
    populateBankChapterSelect();
    bindEvents();
    showView('home');
  }

  init();
})();
