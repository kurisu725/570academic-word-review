(function () {
  const STORAGE_KEY = "academic-word-game-v1";
  const ROUND_SIZE = 10;

  const words = Array.isArray(window.ACADEMIC_WORDS) ? window.ACADEMIC_WORDS : [];
  const byId = new Map(words.map((item) => [String(item.id), item]));

  const els = {
    pendingCount: document.querySelector("#pendingCount"),
    completedCount: document.querySelector("#completedCount"),
    roundCount: document.querySelector("#roundCount"),
    progressText: document.querySelector("#progressText"),
    accuracyText: document.querySelector("#accuracyText"),
    progressFill: document.querySelector("#progressFill"),
    previewPanel: document.querySelector("#previewPanel"),
    previewTitle: document.querySelector("#previewTitle"),
    previewList: document.querySelector("#previewList"),
    startRoundBtn: document.querySelector("#startRoundBtn"),
    gamePanel: document.querySelector("#gamePanel"),
    wordGrid: document.querySelector("#wordGrid"),
    choiceBank: document.querySelector("#choiceBank"),
    choiceCount: document.querySelector("#choiceCount"),
    completedBank: document.querySelector("#completedBank"),
    completedBankCount: document.querySelector("#completedBankCount"),
    reshuffleBtn: document.querySelector("#reshuffleBtn"),
    finishedPanel: document.querySelector("#finishedPanel"),
    resetBtn: document.querySelector("#resetBtn"),
    wordSlotTemplate: document.querySelector("#wordSlotTemplate"),
    choiceTemplate: document.querySelector("#choiceTemplate"),
  };

  const state = loadState();
  let currentRound = [];
  let selectedChoiceId = null;

  function loadState() {
    const initial = {
      completedIds: [],
      round: 0,
      correctAttempts: 0,
      wrongAttempts: 0,
    };

    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!saved || !Array.isArray(saved.completedIds)) {
        return initial;
      }

      const validCompleted = saved.completedIds
        .map(String)
        .filter((id) => byId.has(id));

      return {
        completedIds: Array.from(new Set(validCompleted)),
        round: Number.isInteger(saved.round) ? saved.round : 0,
        correctAttempts: Number.isInteger(saved.correctAttempts) ? saved.correctAttempts : 0,
        wrongAttempts: Number.isInteger(saved.wrongAttempts) ? saved.wrongAttempts : 0,
      };
    } catch (error) {
      return initial;
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function pendingWords() {
    const completed = new Set(state.completedIds);
    return words.filter((item) => !completed.has(String(item.id)));
  }

  function shuffle(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function drawRound() {
    currentRound = shuffle(pendingWords()).slice(0, ROUND_SIZE);
  }

  function updateStats() {
    const completedCount = state.completedIds.length;
    const total = words.length;
    const pendingCount = Math.max(total - completedCount, 0);
    const progress = total === 0 ? 0 : Math.round((completedCount / total) * 100);
    const attempts = state.correctAttempts + state.wrongAttempts;
    const accuracy = attempts === 0 ? 0 : Math.round((state.correctAttempts / attempts) * 100);

    els.pendingCount.textContent = pendingCount;
    els.completedCount.textContent = completedCount;
    els.roundCount.textContent = state.round;
    els.progressText.textContent = `${completedCount} / ${total} 已完成，进度 ${progress}%`;
    els.accuracyText.textContent = attempts === 0
      ? "正确 0 次"
      : `正确 ${state.correctAttempts} 次，准确率 ${accuracy}%`;
    els.progressFill.style.width = `${progress}%`;
    renderCompletedBank();
  }

  function renderCompletedBank() {
    const completedItems = state.completedIds
      .map((id) => byId.get(String(id)))
      .filter(Boolean)
      .slice(-24)
      .reverse();

    els.completedBankCount.textContent = state.completedIds.length;
    els.completedBank.replaceChildren(
      ...completedItems.map((item) => {
        const row = document.createElement("div");
        row.className = "completed-item";

        const word = document.createElement("strong");
        word.textContent = item.word;

        const definition = document.createElement("span");
        definition.textContent = item.definition;

        row.append(word, definition);
        return row;
      })
    );
  }

  function renderPreview() {
    updateStats();
    if (pendingWords().length === 0) {
      showFinished();
      return;
    }

    if (currentRound.length === 0) {
      drawRound();
    }

    els.previewPanel.hidden = false;
    els.gamePanel.hidden = true;
    els.finishedPanel.hidden = true;
    els.previewTitle.textContent = `本轮 ${currentRound.length} 个词`;
    els.previewList.replaceChildren(
      ...currentRound.map((item) => {
        const row = document.createElement("div");
        row.className = "preview-item";

        const word = document.createElement("div");
        word.className = "preview-word";
        word.textContent = item.word;

        const definition = document.createElement("div");
        definition.className = "preview-definition";
        definition.textContent = item.definition;

        row.append(word, definition);
        return row;
      })
    );
  }

  function renderGame() {
    selectedChoiceId = null;
    state.round += 1;
    saveState();
    updateStats();

    els.previewPanel.hidden = true;
    els.gamePanel.hidden = false;
    els.finishedPanel.hidden = true;

    els.wordGrid.replaceChildren(...currentRound.map(createWordSlot));
    renderChoices(shuffle(currentRound));
  }

  function createWordSlot(item) {
    const fragment = els.wordSlotTemplate.content.cloneNode(true);
    const slot = fragment.querySelector(".word-slot");
    const word = fragment.querySelector(".word-text");
    const dropZone = fragment.querySelector(".drop-zone");

    slot.dataset.id = String(item.id);
    word.textContent = item.word;

    dropZone.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (!slot.classList.contains("is-correct")) {
        slot.classList.add("is-hover");
      }
    });

    dropZone.addEventListener("dragleave", () => {
      slot.classList.remove("is-hover");
    });

    dropZone.addEventListener("drop", (event) => {
      event.preventDefault();
      const choiceId = event.dataTransfer.getData("text/plain");
      tryMatch(slot, choiceId);
    });

    dropZone.addEventListener("click", () => {
      if (selectedChoiceId) {
        tryMatch(slot, selectedChoiceId);
      }
    });

    return slot;
  }

  function renderChoices(items) {
    const remainingIds = new Set(
      [...els.wordGrid.querySelectorAll(".word-slot:not(.is-correct)")]
        .map((slot) => slot.dataset.id)
    );

    const visibleChoices = items.filter((item) => remainingIds.has(String(item.id)));
    els.choiceCount.textContent = visibleChoices.length;
    els.choiceBank.replaceChildren(...visibleChoices.map(createChoiceChip));
  }

  function createChoiceChip(item) {
    const fragment = els.choiceTemplate.content.cloneNode(true);
    const chip = fragment.querySelector(".choice-chip");
    chip.dataset.id = String(item.id);
    chip.textContent = item.definition;
    chip.title = "拖拽到对应英文下方；触屏可先点选，再点匹配区";

    chip.addEventListener("dragstart", (event) => {
      event.dataTransfer.setData("text/plain", String(item.id));
      event.dataTransfer.effectAllowed = "move";
    });

    chip.addEventListener("click", () => {
      selectedChoiceId = selectedChoiceId === String(item.id) ? null : String(item.id);
      updateChoiceSelection();
    });

    return chip;
  }

  function updateChoiceSelection() {
    els.choiceBank.querySelectorAll(".choice-chip").forEach((chip) => {
      chip.classList.toggle("is-selected", chip.dataset.id === selectedChoiceId);
    });
  }

  function tryMatch(slot, choiceId) {
    if (!choiceId || slot.classList.contains("is-correct")) {
      return;
    }

    slot.classList.remove("is-hover", "is-wrong");
    const correct = slot.dataset.id === String(choiceId);

    if (!correct) {
      state.wrongAttempts += 1;
      saveState();
      updateStats();
      slot.classList.add("is-wrong");
      setTimeout(() => slot.classList.remove("is-wrong"), 520);
      return;
    }

    const word = byId.get(String(choiceId));
    state.correctAttempts += 1;
    if (!state.completedIds.includes(String(choiceId))) {
      state.completedIds.push(String(choiceId));
    }
    saveState();

    slot.classList.add("is-correct");
    slot.querySelector(".drop-zone").textContent = word.definition;

    const choice = els.choiceBank.querySelector(`[data-id="${CSS.escape(String(choiceId))}"]`);
    if (choice) {
      choice.remove();
    }

    selectedChoiceId = null;
    updateChoiceSelection();
    els.choiceCount.textContent = els.choiceBank.querySelectorAll(".choice-chip").length;
    updateStats();

    if (els.wordGrid.querySelectorAll(".word-slot:not(.is-correct)").length === 0) {
      setTimeout(completeRound, 450);
    }
  }

  function completeRound() {
    currentRound = [];
    if (pendingWords().length === 0) {
      showFinished();
      return;
    }
    drawRound();
    renderPreview();
  }

  function showFinished() {
    updateStats();
    els.previewPanel.hidden = true;
    els.gamePanel.hidden = true;
    els.finishedPanel.hidden = false;
  }

  function resetReview() {
    state.completedIds = [];
    state.round = 0;
    state.correctAttempts = 0;
    state.wrongAttempts = 0;
    currentRound = [];
    selectedChoiceId = null;
    saveState();
    drawRound();
    renderPreview();
  }

  els.startRoundBtn.addEventListener("click", renderGame);
  els.reshuffleBtn.addEventListener("click", () => {
    const remaining = [...els.choiceBank.querySelectorAll(".choice-chip")]
      .map((chip) => byId.get(chip.dataset.id))
      .filter(Boolean);
    renderChoices(shuffle(remaining));
  });
  els.resetBtn.addEventListener("click", resetReview);

  drawRound();
  renderPreview();
})();
