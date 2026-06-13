/* AI-103 Exam Prep — vanilla JS, no dependencies */
(function () {
  "use strict";

  // ---------- constants ----------
  var LS_PROGRESS = "ai103.progress.v1";
  var LS_STREAKS = "ai103.streaks.v1";
  var EXAM_SIZE = 60;
  var EXAM_SECONDS = 120 * 60;

  var DOMAINS = [
    ["planning", "Planning & operationalizing"],
    ["agents", "Agentic solutions"],
    ["computer_vision", "Computer vision"],
    ["text_analysis", "Text & speech analysis"],
    ["information_extraction", "Information extraction & RAG"]
  ];
  var DIFFICULTIES = ["easy", "medium", "hard"];
  var TYPES = [
    ["all", "All types"],
    ["single", "Single answer"],
    ["multi", "Multi-select"],
    ["yesno", "Yes / No"],
    ["sequence", "Sequence"],
    ["matching", "Matching"]
  ];

  var domainLabel = {};
  DOMAINS.forEach(function (d) { domainLabel[d[0]] = d[1]; });
  var typeLabel = {
    single: "Single answer", multi: "Multi-select", yesno: "Yes / No",
    sequence: "Sequence", matching: "Matching"
  };

  // ---------- state ----------
  var questions = [];
  var state = {
    tab: "study",
    filters: defaultFilters(),
    filterPanelOpen: false,
    mistakesOnly: false,
    studySet: [],
    studyIdx: 0,
    studyAnswers: {},      // qid -> {selected:[], submitted:bool, correct:bool}
    exam: null             // {questions, idx, answers, deadline, timerId, finished, result}
  };

  function defaultFilters() {
    return {
      difficulty: { easy: true, medium: true, hard: true },
      domain: { planning: true, agents: true, computer_vision: true, text_analysis: true, information_extraction: true },
      type: "all"
    };
  }

  // ---------- storage ----------
  function loadJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function saveJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* private mode etc. */ }
  }
  function getProgress() { return loadJSON(LS_PROGRESS, {}); }
  function getStreaks() { return loadJSON(LS_STREAKS, { current: 0, best: 0 }); }

  function recordAnswer(qid, isCorrect) {
    var prog = getProgress();
    var entry = prog[qid] || { seen: 0, correct: false, timestamp: 0 };
    entry.seen += 1;
    entry.correct = isCorrect;
    entry.timestamp = Date.now();
    prog[qid] = entry;
    saveJSON(LS_PROGRESS, prog);

    var st = getStreaks();
    if (isCorrect) {
      st.current += 1;
      if (st.current > st.best) st.best = st.current;
    } else {
      st.current = 0;
    }
    saveJSON(LS_STREAKS, st);
  }

  // ---------- helpers ----------
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") node.className = attrs[k];
        else if (k === "text") node.textContent = attrs[k];
        else if (k.indexOf("on") === 0) node.addEventListener(k.slice(2), attrs[k]);
        else node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      if (c == null) return;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }

  function choiceLetter(text) { return text.split(".")[0]; }

  function effectiveChoices(q) {
    if (q.type === "yesno") return ["Yes", "No"];
    return q.choices;
  }
  function letterOf(q, choiceText) {
    if (q.type === "yesno") return choiceText; // "Yes"/"No"
    return choiceLetter(choiceText);
  }

  function isAnswerCorrect(q, selected) {
    var correct = q.correct;
    if (q.type === "sequence") {
      if (selected.length !== correct.length) return false;
      return selected.every(function (s, i) { return s === correct[i]; });
    }
    if (selected.length !== correct.length) return false;
    var sortedSel = selected.slice().sort();
    var sortedCor = correct.slice().sort();
    return sortedSel.every(function (s, i) { return s === sortedCor[i]; });
  }

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function fmtTime(totalSec) {
    var m = Math.floor(totalSec / 60);
    var s = totalSec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function pct(n, d) { return d === 0 ? 0 : Math.round((n / d) * 100); }

  // ---------- filtering ----------
  function applyFilters() {
    var f = state.filters;
    var prog = getProgress();
    return questions.filter(function (q) {
      if (!f.difficulty[q.difficulty]) return false;
      if (!f.domain[q.domain]) return false;
      if (f.type !== "all" && q.type !== f.type) return false;
      if (state.mistakesOnly) {
        var e = prog[q.id];
        if (!e || e.correct !== false) return false;
      }
      return true;
    });
  }

  function activeFilterCount() {
    var f = state.filters;
    var n = 0;
    DIFFICULTIES.forEach(function (d) { if (!f.difficulty[d]) n++; });
    DOMAINS.forEach(function (d) { if (!f.domain[d[0]]) n++; });
    if (f.type !== "all") n++;
    if (state.mistakesOnly) n++;
    return n;
  }

  function rebuildStudySet() {
    state.studySet = applyFilters();
    state.studyIdx = 0;
    state.studyAnswers = {};
  }

  // ---------- rendering ----------
  var main = document.getElementById("main");

  function render() {
    main.innerHTML = "";
    document.querySelectorAll(".tab").forEach(function (t) {
      var active = t.dataset.tab === state.tab;
      t.classList.toggle("active", active);
      t.setAttribute("aria-selected", String(active));
    });
    if (state.tab === "study") renderStudy();
    else if (state.tab === "exam") renderExam();
    else renderStats();
  }

  // ===================== STUDY =====================
  function renderStudy() {
    var count = activeFilterCount();
    var filterBtn = el("button", {
      class: "btn btn-secondary", onclick: function () {
        state.filterPanelOpen = !state.filterPanelOpen;
        render();
      }
    }, ["Filters "]);
    if (count > 0) filterBtn.appendChild(el("span", { class: "badge", text: String(count) }));

    var mistakesBtn = el("button", {
      class: "btn btn-secondary",
      onclick: function () {
        state.mistakesOnly = !state.mistakesOnly;
        rebuildStudySet();
        render();
      }
    }, [state.mistakesOnly ? "✗ Showing mistakes only" : "Review mistakes"]);

    var toolbar = el("div", { class: "toolbar" }, [filterBtn, mistakesBtn]);
    main.appendChild(toolbar);

    if (state.filterPanelOpen) main.appendChild(buildFilterPanel());

    var set = state.studySet;
    if (set.length === 0) {
      main.appendChild(el("div", { class: "filter-empty" }, [
        state.mistakesOnly
          ? "No incorrectly answered questions match the current filters. Nice work — or answer some questions first."
          : "No questions match the current filters. Loosen the filters or hit Reset."
      ]));
      return;
    }

    if (state.studyIdx >= set.length) state.studyIdx = set.length - 1;
    var q = set[state.studyIdx];

    // progress bar
    var fill = el("div", { class: "progress-fill" });
    fill.style.width = pct(state.studyIdx + 1, set.length) + "%";
    main.appendChild(el("div", { class: "progress-wrap" }, [
      el("div", { class: "progress-track" }, [fill]),
      el("span", { class: "progress-label", text: (state.studyIdx + 1) + " / " + set.length })
    ]));

    main.appendChild(buildQuestionCard(q, "study"));

    main.appendChild(el("p", { class: "kbd-hint" }, [
      el("kbd", { text: "Space" }), "/", el("kbd", { text: "Enter" }), " submit · ",
      el("kbd", { text: "→" }), " next · ", el("kbd", { text: "←" }), " previous"
    ]));
  }

  function buildFilterPanel() {
    var f = state.filters;
    var panel = el("div", { class: "filter-panel" });

    panel.appendChild(el("h3", { text: "Difficulty" }));
    var diffRow = el("div", { class: "filter-row" });
    DIFFICULTIES.forEach(function (d) {
      var cb = el("input", { type: "checkbox" });
      cb.checked = f.difficulty[d];
      cb.addEventListener("change", function () {
        f.difficulty[d] = cb.checked;
        rebuildStudySet(); render();
      });
      diffRow.appendChild(el("label", null, [cb, d.charAt(0).toUpperCase() + d.slice(1)]));
    });
    panel.appendChild(diffRow);

    panel.appendChild(el("h3", { text: "Domain" }));
    var domRow = el("div", { class: "filter-row" });
    DOMAINS.forEach(function (d) {
      var cb = el("input", { type: "checkbox" });
      cb.checked = f.domain[d[0]];
      cb.addEventListener("change", function () {
        f.domain[d[0]] = cb.checked;
        rebuildStudySet(); render();
      });
      domRow.appendChild(el("label", null, [cb, d[1]]));
    });
    panel.appendChild(domRow);

    panel.appendChild(el("h3", { text: "Question type" }));
    var typeRow = el("div", { class: "filter-row" });
    TYPES.forEach(function (t) {
      var rb = el("input", { type: "radio", name: "qtype" });
      rb.checked = f.type === t[0];
      rb.addEventListener("change", function () {
        if (rb.checked) { f.type = t[0]; rebuildStudySet(); render(); }
      });
      typeRow.appendChild(el("label", null, [rb, t[1]]));
    });
    panel.appendChild(typeRow);

    panel.appendChild(el("div", { class: "filter-actions" }, [
      el("button", {
        class: "btn btn-secondary", onclick: function () {
          state.filters = defaultFilters();
          state.mistakesOnly = false;
          rebuildStudySet(); render();
        }
      }, ["Reset filters"])
    ]));
    return panel;
  }

  function typeHint(q) {
    if (q.type === "multi") return "Select " + q.correct.length + " answers, then submit.";
    if (q.type === "matching") return "Select ALL correct pairings (" + q.correct.length + "), then submit.";
    if (q.type === "sequence") return "Click the steps in the correct order (1 → " + q.choices.length + "). Click a selected step to remove it.";
    if (q.type === "yesno") return "Choose Yes or No, then submit.";
    return "Choose one answer, then submit.";
  }

  function buildQuestionCard(q, mode) {
    var isExam = mode === "exam";
    var ans = isExam
      ? (state.exam.answers[q.id] = state.exam.answers[q.id] || { selected: [], submitted: false, correct: false })
      : (state.studyAnswers[q.id] = state.studyAnswers[q.id] || { selected: [], submitted: false, correct: false });

    var card = el("div", { class: "qcard" });

    // meta row
    var meta = el("div", { class: "qmeta" }, [
      el("span", { class: "chip", text: q.id }),
      el("span", { class: "chip chip-" + q.difficulty, text: q.difficulty }),
      el("span", { class: "chip", text: domainLabel[q.domain] }),
      el("span", { class: "chip", text: typeLabel[q.type] })
    ]);
    if (!isExam) {
      var prog = getProgress()[q.id];
      if (prog && prog.seen > 0) {
        meta.appendChild(el("span", {
          class: "history-mark " + (prog.correct ? "ok" : "bad"),
          title: "Last attempt " + (prog.correct ? "correct" : "incorrect") + " · seen " + prog.seen + "×",
          text: prog.correct ? "✓" : "✗"
        }));
      }
    }
    card.appendChild(meta);
    card.appendChild(el("p", { class: "qstem", text: q.stem }));
    card.appendChild(el("p", { class: "qhint", text: typeHint(q) }));

    var choicesWrap = el("div", { class: "choices" });
    var choiceTexts = effectiveChoices(q);

    choiceTexts.forEach(function (ct) {
      var letter = letterOf(q, ct);
      var btn = el("button", { class: "choice", type: "button" });

      if (q.type === "sequence") {
        var pos = ans.selected.indexOf(letter);
        if (pos >= 0) {
          btn.classList.add("selected");
          btn.appendChild(el("span", { class: "seq-num", text: String(pos + 1) }));
        }
      } else if (ans.selected.indexOf(letter) >= 0) {
        btn.classList.add("selected");
      }
      btn.appendChild(el("span", null, [ct]));

      if (ans.submitted && !isExam) {
        btn.disabled = true;
        applyRevealClasses(btn, q, letter, ans);
      } else {
        btn.addEventListener("click", function () {
          toggleSelection(q, ans, letter);
          btn.blur();
          render();
        });
      }
      choicesWrap.appendChild(btn);
    });
    card.appendChild(choicesWrap);

    // study: submit + feedback; exam: selection auto-saved
    if (!isExam) {
      if (!ans.submitted) {
        var ready = ans.selected.length > 0 &&
          (q.type !== "sequence" || ans.selected.length === q.choices.length);
        card.appendChild(el("div", { class: "qnav" }, [
          el("button", {
            class: "btn", id: "submit-btn",
            onclick: function () { submitStudyAnswer(q); }
          }, ["Submit"]),
          navButtons()
        ]));
        card.querySelector("#submit-btn").disabled = !ready;
      } else {
        card.appendChild(el("div", null, [
          el("span", { class: "verdict " + (ans.correct ? "ok" : "bad"), text: ans.correct ? "✓ Correct" : "✗ Incorrect" })
        ]));
        var exp = el("div", { class: "explanation" }, [
          el("h4", { text: "Correct answer: " + q.correct.join(q.type === "sequence" ? " → " : ", ") }),
          el("p", { text: q.explanation })
        ]);
        card.appendChild(exp);
        card.appendChild(el("div", { class: "qnav" }, [navButtons()]));
      }
    }
    return card;
  }

  function navButtons() {
    var frag = document.createDocumentFragment();
    frag.appendChild(el("button", {
      class: "btn btn-secondary", onclick: function () { studyNav(-1); }
    }, ["← Previous"]));
    frag.appendChild(el("button", {
      class: "btn btn-secondary", onclick: function () { studyNav(1); }
    }, ["Next →"]));
    return frag;
  }

  function toggleSelection(q, ans, letter) {
    if (ans.submitted) return;
    var idx = ans.selected.indexOf(letter);
    if (q.type === "single" || q.type === "yesno") {
      ans.selected = idx >= 0 ? [] : [letter];
    } else if (q.type === "sequence") {
      if (idx >= 0) ans.selected.splice(idx, 1);
      else ans.selected.push(letter);
    } else { // multi, matching
      if (idx >= 0) ans.selected.splice(idx, 1);
      else ans.selected.push(letter);
    }
  }

  function applyRevealClasses(btn, q, letter, ans) {
    var inCorrect = q.correct.indexOf(letter) >= 0;
    var selectedIdx = ans.selected.indexOf(letter);
    var selected = selectedIdx >= 0;
    var posCorrect = q.type !== "sequence" || (selected && q.correct[selectedIdx] === letter);

    if (selected && inCorrect && posCorrect) btn.classList.add("correct-sel");
    else if (selected) btn.classList.add("wrong-sel");
    else if (inCorrect) btn.classList.add("correct-unsel");
  }

  function submitStudyAnswer(q) {
    var ans = state.studyAnswers[q.id];
    if (!ans || ans.submitted || ans.selected.length === 0) return;
    if (q.type === "sequence" && ans.selected.length !== q.choices.length) return;
    ans.submitted = true;
    ans.correct = isAnswerCorrect(q, ans.selected);
    recordAnswer(q.id, ans.correct);
    render();
  }

  function studyNav(delta) {
    var len = state.studySet.length;
    if (len === 0) return;
    var next = state.studyIdx + delta;
    if (next < 0 || next >= len) return;
    state.studyIdx = next;
    render();
  }

  // ===================== EXAM =====================
  function renderExam() {
    var ex = state.exam;
    if (!ex) { renderExamIntro(); return; }
    if (ex.finished) { renderExamResults(); return; }
    renderExamQuestion();
  }

  function renderExamIntro() {
    main.appendChild(el("div", { class: "exam-intro" }, [
      el("h2", { text: "Exam simulation" }),
      el("ul", null, [
        el("li", { text: EXAM_SIZE + " random questions from the 180-question pool" }),
        el("li", { text: "120-minute countdown — the exam auto-submits at 00:00" }),
        el("li", { text: "No feedback while the exam runs; full review afterwards" }),
        el("li", { text: "Navigate freely; unanswered questions count as incorrect" })
      ]),
      el("button", { class: "btn", onclick: startExam }, ["▶ Start exam"])
    ]));
  }

  function startExam() {
    state.exam = {
      questions: shuffle(questions).slice(0, EXAM_SIZE),
      idx: 0,
      answers: {},
      deadline: Date.now() + EXAM_SECONDS * 1000,
      timerId: null,
      finished: false,
      result: null
    };
    state.exam.timerId = setInterval(examTick, 250);
    render();
  }

  function examSecondsLeft() {
    return Math.max(0, Math.ceil((state.exam.deadline - Date.now()) / 1000));
  }

  function examTick() {
    var ex = state.exam;
    if (!ex || ex.finished) return;
    var left = examSecondsLeft();
    var t = document.getElementById("exam-timer");
    if (t) {
      t.textContent = fmtTime(left);
      t.classList.toggle("low", left <= 300);
    }
    if (left <= 0) submitExam(); // auto-submit at 00:00
  }

  function renderExamQuestion() {
    var ex = state.exam;
    var q = ex.questions[ex.idx];

    var answered = ex.questions.filter(function (qq) {
      var a = ex.answers[qq.id];
      return a && a.selected.length > 0;
    }).length;

    main.appendChild(el("div", { class: "exam-bar" }, [
      el("span", { class: "timer", id: "exam-timer", text: fmtTime(examSecondsLeft()) }),
      el("span", { class: "answered-count", text: answered + " of " + EXAM_SIZE + " answered" }),
      el("span", { class: "spacer" }),
      el("button", {
        class: "btn btn-danger", onclick: function () {
          if (confirm("Submit the exam now? Unanswered questions count as incorrect.")) submitExam();
        }
      }, ["Submit exam"])
    ]));

    var fill = el("div", { class: "progress-fill" });
    fill.style.width = pct(ex.idx + 1, EXAM_SIZE) + "%";
    main.appendChild(el("div", { class: "progress-wrap" }, [
      el("div", { class: "progress-track" }, [fill]),
      el("span", { class: "progress-label", text: (ex.idx + 1) + " / " + EXAM_SIZE })
    ]));

    main.appendChild(buildQuestionCard(q, "exam"));

    main.appendChild(el("div", { class: "qnav" }, [
      el("button", {
        class: "btn btn-secondary",
        onclick: function () { if (ex.idx > 0) { ex.idx--; render(); } }
      }, ["← Previous"]),
      el("button", {
        class: "btn btn-secondary",
        onclick: function () { if (ex.idx < EXAM_SIZE - 1) { ex.idx++; render(); } }
      }, ["Next →"])
    ]));
  }

  function submitExam() {
    var ex = state.exam;
    if (!ex || ex.finished) return;
    clearInterval(ex.timerId);
    ex.finished = true;

    var perDomain = {};
    DOMAINS.forEach(function (d) { perDomain[d[0]] = { total: 0, correct: 0 }; });
    var correctCount = 0;

    ex.questions.forEach(function (q) {
      var a = ex.answers[q.id] || { selected: [] };
      var ok = a.selected.length > 0 && isAnswerCorrect(q, a.selected);
      a.correct = ok;
      a.submitted = true;
      ex.answers[q.id] = a;
      perDomain[q.domain].total += 1;
      if (ok) { perDomain[q.domain].correct += 1; correctCount += 1; }
      recordAnswer(q.id, ok);
    });

    ex.result = {
      correct: correctCount,
      total: EXAM_SIZE,
      perDomain: perDomain,
      usedSeconds: Math.min(EXAM_SECONDS, EXAM_SECONDS - examSecondsLeft())
    };
    render();
  }

  function renderExamResults() {
    var ex = state.exam;
    var r = ex.result;

    var summary = el("div", { class: "result-summary" }, [
      el("h2", { text: "Exam results" }),
      el("p", { class: "score-big", text: pct(r.correct, r.total) + "%" }),
      el("p", {
        class: "score-line",
        text: r.correct + " of " + r.total + " correct · time used: " + fmtTime(r.usedSeconds) + " of " + fmtTime(EXAM_SECONDS)
      })
    ]);

    var chart = el("div", { class: "bar-chart" });
    DOMAINS.forEach(function (d) {
      var pd = r.perDomain[d[0]];
      if (pd.total === 0) return;
      var p = pct(pd.correct, pd.total);
      var fill = el("div", { class: "bar-fill " + (p >= 70 ? "good" : "bad") });
      fill.style.width = p + "%";
      chart.appendChild(el("div", { class: "bar-row" }, [
        el("span", { class: "bar-label", text: d[1] + " (" + pd.correct + "/" + pd.total + ")" }),
        el("div", { class: "bar-track" }, [fill]),
        el("span", { class: "bar-pct", text: p + "%" })
      ]));
    });
    summary.appendChild(el("h3", { text: "Per-domain accuracy" }));
    summary.appendChild(chart);
    summary.appendChild(el("button", {
      class: "btn", onclick: function () { state.exam = null; render(); }
    }, ["New exam"]));
    main.appendChild(summary);

    main.appendChild(el("h3", { text: "Review" }));
    ex.questions.forEach(function (q, i) {
      var a = ex.answers[q.id];
      var item = el("div", { class: "qcard review-item" });
      item.appendChild(el("div", { class: "review-q-head" }, [
        el("strong", { text: "Q" + (i + 1) + "." }),
        el("span", { class: "verdict " + (a.correct ? "ok" : "bad"), text: a.correct ? "✓ Correct" : "✗ Incorrect" }),
        el("span", { class: "chip", text: domainLabel[q.domain] }),
        el("span", { class: "chip chip-" + q.difficulty, text: q.difficulty })
      ]));
      item.appendChild(el("p", { class: "qstem", text: q.stem }));

      var choicesWrap = el("div", { class: "choices" });
      effectiveChoices(q).forEach(function (ct) {
        var letter = letterOf(q, ct);
        var btn = el("button", { class: "choice", type: "button" });
        btn.disabled = true;
        if (q.type === "sequence") {
          var posSel = a.selected.indexOf(letter);
          if (posSel >= 0) btn.appendChild(el("span", { class: "seq-num", text: String(posSel + 1) }));
        }
        btn.appendChild(el("span", null, [ct]));
        applyRevealClasses(btn, q, letter, a);
        choicesWrap.appendChild(btn);
      });
      item.appendChild(choicesWrap);

      item.appendChild(el("div", { class: "explanation" }, [
        el("h4", { text: "Correct answer: " + q.correct.join(q.type === "sequence" ? " → " : ", ") }),
        el("p", { text: q.explanation })
      ]));
      main.appendChild(item);
    });
  }

  // ===================== STATS =====================
  function renderStats() {
    var prog = getProgress();
    var streaks = getStreaks();

    var answered = 0, correct = 0;
    var byDomain = {}, byDiff = {};
    DOMAINS.forEach(function (d) { byDomain[d[0]] = { answered: 0, correct: 0 }; });
    DIFFICULTIES.forEach(function (d) { byDiff[d] = { answered: 0, correct: 0 }; });

    questions.forEach(function (q) {
      var e = prog[q.id];
      if (!e || !e.seen) return;
      answered += 1;
      byDomain[q.domain].answered += 1;
      byDiff[q.difficulty].answered += 1;
      if (e.correct) {
        correct += 1;
        byDomain[q.domain].correct += 1;
        byDiff[q.difficulty].correct += 1;
      }
    });

    main.appendChild(el("h2", { text: "Your progress" }));

    main.appendChild(el("div", { class: "stat-grid" }, [
      statCard(answered + " / " + questions.length, "questions answered"),
      statCard(pct(correct, answered) + "%", "overall accuracy"),
      statCard(String(streaks.current), "current streak"),
      statCard(String(streaks.best), "best streak ★")
    ]));

    main.appendChild(el("h3", { text: "Per-domain accuracy" }));
    var chart = el("div", { class: "bar-chart" });
    DOMAINS.forEach(function (d) {
      var s = byDomain[d[0]];
      var p = pct(s.correct, s.answered);
      var fill = el("div", { class: "bar-fill" + (s.answered ? (p >= 70 ? " good" : " bad") : "") });
      fill.style.width = (s.answered ? p : 0) + "%";
      chart.appendChild(el("div", { class: "bar-row" }, [
        el("span", { class: "bar-label", text: d[1] + " (" + s.correct + "/" + s.answered + ")" }),
        el("div", { class: "bar-track" }, [fill]),
        el("span", { class: "bar-pct", text: s.answered ? p + "%" : "—" })
      ]));
    });
    main.appendChild(chart);

    main.appendChild(el("h3", { text: "Per-difficulty breakdown" }));
    var table = el("table", { class: "stats-table" });
    table.appendChild(el("tr", null, [
      el("th", { text: "Difficulty" }), el("th", { text: "Answered" }),
      el("th", { text: "Correct" }), el("th", { text: "Accuracy" })
    ]));
    DIFFICULTIES.forEach(function (d) {
      var s = byDiff[d];
      table.appendChild(el("tr", null, [
        el("td", { text: d.charAt(0).toUpperCase() + d.slice(1) }),
        el("td", { text: String(s.answered) }),
        el("td", { text: String(s.correct) }),
        el("td", { text: s.answered ? pct(s.correct, s.answered) + "%" : "—" })
      ]));
    });
    main.appendChild(table);

    main.appendChild(el("button", {
      class: "btn btn-danger",
      onclick: function () {
        if (confirm("Clear ALL saved progress and streaks? This cannot be undone.")) {
          try {
            localStorage.removeItem(LS_PROGRESS);
            localStorage.removeItem(LS_STREAKS);
          } catch (e) { /* ignore */ }
          render();
        }
      }
    }, ["Clear all progress"]));
  }

  function statCard(num, label) {
    return el("div", { class: "stat-card" }, [
      el("div", { class: "num", text: num }),
      el("div", { class: "lbl", text: label })
    ]);
  }

  // ---------- keyboard ----------
  document.addEventListener("keydown", function (ev) {
    if (ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
    if (state.tab === "study") {
      if (ev.key === "ArrowRight") { ev.preventDefault(); studyNav(1); }
      else if (ev.key === "ArrowLeft") { ev.preventDefault(); studyNav(-1); }
      else if (ev.key === " " || ev.key === "Enter") {
        ev.preventDefault();
        var set = state.studySet;
        if (!set.length) return;
        var q = set[state.studyIdx];
        var ans = state.studyAnswers[q.id];
        if (ans && ans.submitted) studyNav(1);
        else submitStudyAnswer(q);
      }
    } else if (state.tab === "exam" && state.exam && !state.exam.finished) {
      if (ev.key === "ArrowRight" && state.exam.idx < EXAM_SIZE - 1) { ev.preventDefault(); state.exam.idx++; render(); }
      else if (ev.key === "ArrowLeft" && state.exam.idx > 0) { ev.preventDefault(); state.exam.idx--; render(); }
    }
  });

  // ---------- tabs ----------
  document.querySelectorAll(".tab").forEach(function (t) {
    t.addEventListener("click", function () {
      state.tab = t.dataset.tab;
      render();
    });
  });

  // ---------- bootstrap ----------
  function loadQuestions() {
    // Try fetch first (HTTP / GitHub Pages — keeps questions.json canonical),
    // fall back to the embedded copy for file:// usage.
    return fetch("questions.json")
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .catch(function () {
        var node = document.getElementById("questions-data");
        return JSON.parse(node.textContent);
      });
  }

  loadQuestions()
    .then(function (qs) {
      questions = qs;
      rebuildStudySet();
      render();
    })
    .catch(function (err) {
      main.innerHTML = "";
      main.appendChild(el("p", { class: "error-box", text: "Failed to load questions.json: " + err.message }));
    });
})();
