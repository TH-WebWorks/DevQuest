const STATUS_OPTIONS = ["To Do", "In Progress", "Done"];

export function initApp(app) {
  const refs = {
    body: document.body,
    appRoot: document.querySelector(".app"),
    header: document.querySelector(".app-header"),
    crest: document.querySelector(".app-header .crest"),
    titleBlock: document.querySelector(".app-header .title-block"),
    navToggle: document.getElementById("navToggle"),
    globalActions: document.getElementById("globalActions"),
    filterStatus: document.getElementById("filterStatus"),
    filterCategory: document.getElementById("filterCategory"),
    btnAddCategory: document.getElementById("btnAddCategory"),
    btnCategoryManager: document.getElementById("btnCategoryManager"),
    searchBox: document.getElementById("searchBox"),
    progressFill: document.getElementById("progressFill"),
    progressPct: document.getElementById("progressPct"),
    progressStats: document.getElementById("progressStats"),
    questList: document.getElementById("questList"),
    emptyState: document.getElementById("emptyState"),
    dialogLayer: document.getElementById("dialogLayer"),
    toastLayer: document.getElementById("toastLayer"),
    fileInput: document.getElementById("fileInput"),
    btnAddQuest: document.getElementById("btnAddQuest"),
    btnQuickAdd: document.getElementById("btnQuickAdd"),
    btnImport: document.getElementById("btnImport"),
    btnExport: document.getElementById("btnExport"),
    btnSettings: document.getElementById("btnSettings"),
  };

  const filters = {
    status: "all",
    category: "all",
    search: "",
  };

  let snapshot = app.getSnapshot();
  let navMenuOpen = false;

  app.subscribe("state:changed", (next) => {
    snapshot = next;
    applySettings(next.settings);
    renderFilters();
    renderProgress();
    renderList();
    evaluateNav();
  });

  applySettings(snapshot.settings);
  renderFilters();
  renderProgress();
  renderList();
  evaluateNav();

  refs.filterStatus.addEventListener("change", () => {
    filters.status = refs.filterStatus.value;
    renderList();
  });

  refs.filterCategory.addEventListener("change", () => {
    filters.category = refs.filterCategory.value;
    renderList();
  });

  refs.btnAddCategory.addEventListener("click", () => {
    openAddCategoryDialog();
  });

  refs.btnCategoryManager.addEventListener("click", () => {
    openCategoryManager();
  });

  refs.searchBox.addEventListener("input", () => {
    filters.search = refs.searchBox.value.toLowerCase();
    renderList();
  });

  refs.btnAddQuest.addEventListener("click", () => openQuestDialog());
  refs.btnQuickAdd.addEventListener("click", () => openQuickAddDialog());
  refs.btnImport.addEventListener("click", () => refs.fileInput.click());
  refs.btnExport.addEventListener("click", handleExport);
  refs.btnSettings.addEventListener("click", openSettingsDialog);

  refs.fileInput.addEventListener("change", handleFileImport);

  refs.navToggle.addEventListener("click", () => {
    navMenuOpen = !navMenuOpen;
    refs.navToggle.setAttribute("aria-expanded", String(navMenuOpen));
    refs.globalActions.classList.toggle("open", navMenuOpen);
  });

  const resizeObserver = new ResizeObserver(() => evaluateNav());
  resizeObserver.observe(refs.header);

  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const tag = event.target.tagName;
      if (!["INPUT", "TEXTAREA", "SELECT"].includes(tag)) {
        event.preventDefault();
        refs.searchBox.focus();
      }
    }
    if (event.key === "Escape") {
      closeTopDialog();
    }
  });

  function applySettings(settings) {
    const theme = settings.theme === "dark" ? "theme-dark" : "theme-light";
    refs.body.classList.remove("theme-light", "theme-dark");
    refs.body.classList.add(theme);
    refs.appRoot.classList.toggle("compact", Boolean(settings.compact));
  }

  function renderFilters() {
    const categories = app.getCategories();
    const previous = refs.filterCategory.value;
    const docFrag = document.createDocumentFragment();
    const optionAll = createOption("all", "All");
    docFrag.appendChild(optionAll);
    categories.forEach((category) => {
      docFrag.appendChild(createOption(category, category));
    });
    refs.filterCategory.innerHTML = "";
    refs.filterCategory.appendChild(docFrag);
    if (previous && [...refs.filterCategory.options].some((opt) => opt.value === previous)) {
      refs.filterCategory.value = previous;
      filters.category = previous;
    } else {
      refs.filterCategory.value = "all";
      filters.category = "all";
    }
  }

  function renderProgress() {
    const stats = snapshot.stats;
    const percent = stats.percent ?? 0;
    refs.progressFill.style.width = `${percent}%`;
    refs.progressFill.parentElement?.setAttribute("aria-valuenow", String(percent));
    refs.progressPct.textContent = `${percent}%`;

    const dl = document.createDocumentFragment();
    const statsPairs = [
      ["Total quests", snapshot.items.length],
      ["Completed", snapshot.items.filter((item) => item.status === "Done").length],
      ["XP earned", `${stats.earnedXP ?? 0}/${stats.totalXP ?? 0}`],
    ];
    refs.progressStats.innerHTML = "";
    statsPairs.forEach(([label, value]) => {
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = String(value);
      dl.append(dt, dd);
    });
    refs.progressStats.appendChild(dl);
  }

  function renderList() {
    const filtered = snapshot.items.filter((item) => {
      const statusOk = filters.status === "all" || item.status === filters.status;
      const categoryOk = filters.category === "all" || item.category === filters.category;
      const query = filters.search.trim();
      const taskText = (item.task ?? "").toLowerCase();
      const questText = (item.quest ?? "").toLowerCase();
      const searchOk =
        query.length === 0 ||
        taskText.includes(query) ||
        questText.includes(query);
      return statusOk && categoryOk && searchOk;
    });

    refs.questList.innerHTML = "";
    if (filtered.length === 0) {
      refs.emptyState.hidden = false;
      return;
    }
    refs.emptyState.hidden = true;
    const fragment = document.createDocumentFragment();
    const canPersistOrder = filters.status === "all" && filters.category === "all" && filters.search.trim() === "";
    filtered.forEach((quest) => {
      fragment.appendChild(buildQuestItem(quest, canPersistOrder));
    });
    refs.questList.appendChild(fragment);
  }

  function buildQuestItem(quest, canPersistOrder) {
    const li = document.createElement("li");
    li.className = "quest-item";
    li.dataset.id = quest.id;
    li.setAttribute("role", "listitem");
    li.draggable = true;
    if (quest.status === "Done") {
      li.classList.add("done");
    }

    li.addEventListener("dragstart", (event) => handleDragStart(event, li));
    li.addEventListener("dragend", handleDragEnd);
    li.addEventListener("dragover", (event) => handleDragOver(event, li));
    li.addEventListener("drop", (event) => handleDrop(event, canPersistOrder));

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = quest.status === "Done";
    checkbox.setAttribute("aria-label", "Mark quest complete");
    checkbox.addEventListener("change", () => {
      const status = checkbox.checked ? "Done" : "To Do";
      app.setStatus(quest.id, status);
      const message = checkbox.checked ? "Quest marked Done" : "Quest moved to To Do";
      showToast(message);
    });

    const summary = document.createElement("div");
    summary.className = "quest-summary";

    const title = document.createElement("div");
    title.className = "quest-title";
    title.textContent = quest.task;

    const pillRow = document.createElement("div");
    pillRow.className = "quest-pill-row";

    if (quest.category) {
      pillRow.appendChild(createPill(quest.category, "category"));
    }
    if (quest.quest) {
      pillRow.appendChild(createPill(quest.quest, "quest"));
    }
    const xpValue = Number.isFinite(quest.xp) ? quest.xp : Number.parseInt(quest.xp, 10) || 0;
    pillRow.appendChild(createPill(`${xpValue} XP`, "xp"));

    if (quest.date) {
      pillRow.appendChild(createPill(quest.date, "date"));
    }
    if (quest.reward) {
      pillRow.appendChild(createPill(`Reward: ${quest.reward}`, "reward"));
    }

    summary.append(title, pillRow);

    if (quest.notes) {
      const notes = document.createElement("div");
      notes.className = "quest-notes";
      notes.textContent = quest.notes;
      summary.appendChild(notes);
    }

    const actions = document.createElement("div");
    actions.className = "quest-actions";

    const statusSelect = document.createElement("select");
    STATUS_OPTIONS.forEach((status) => {
      statusSelect.appendChild(createOption(status, status, quest.status === status));
    });
    statusSelect.setAttribute("aria-label", "Change quest status");
    statusSelect.addEventListener("change", () => {
      app.setStatus(quest.id, statusSelect.value);
      showToast(`Status set to ${statusSelect.value}`);
    });

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => openQuestDialog(quest));

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "Delete";
    deleteButton.classList.add("danger");
    deleteButton.addEventListener("click", () => confirmDelete(quest));

    actions.append(statusSelect, editButton, deleteButton);
    li.append(checkbox, summary, actions);
    return li;
  }

  function handleDragStart(event, element) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", element.dataset.id);
    element.classList.add("dragging");
  }

  function handleDragEnd(event) {
    event.currentTarget.classList.remove("dragging");
  }

  function handleDragOver(event, element) {
    event.preventDefault();
    const dragging = refs.questList.querySelector(".dragging");
    if (!dragging || dragging === element) {
      return;
    }
    const rect = element.getBoundingClientRect();
    const offset = event.clientY - rect.top;
    const shouldInsertAfter = offset > rect.height / 2;
    if (shouldInsertAfter) {
      refs.questList.insertBefore(dragging, element.nextSibling);
    } else {
      refs.questList.insertBefore(dragging, element);
    }
  }

  function handleDrop(event, canPersist) {
    event.preventDefault();
    const ids = Array.from(refs.questList.children).map((child) => child.dataset.id);
    if (canPersist) {
      app.reorder(ids, true);
      showToast("Quest order saved", "success");
    } else {
      showToast("Order updated for this view (not saved)", "info");
    }
  }

  function createPill(text, modifier) {
    const pill = document.createElement("span");
    pill.className = `pill ${modifier ? `pill-${modifier}` : ""}`.trim();
    pill.textContent = text;
    return pill;
  }

  function confirmDelete(quest) {
    openDialog({
      title: "Delete quest",
      description: `Remove "${quest.task}"? This cannot be undone.`,
      confirmLabel: "Delete",
      confirmVariant: "danger",
      onConfirm: () => {
        app.deleteQuest(quest.id);
        showToast("Quest deleted");
      },
    });
  }

  function openQuestDialog(quest) {
    const isEdit = Boolean(quest);
    const dialogTitle = isEdit ? "Edit quest" : "Add quest";
    const defaults = quest ?? {
      date: new Date().toISOString().slice(0, 10),
      category: filters.category !== "all" ? filters.category : "",
      quest: "",
      task: "",
      status: "To Do",
      xp: 50,
      reward: "",
      notes: "",
    };

    const formFields = [
      createField("Date", createInput("date", defaults.date, { id: "questDate" })),
      createField("Category", createInput("text", defaults.category, { id: "questCategory", placeholder: "Category" })),
      createField("Quest chain", createInput("text", defaults.quest, { id: "questQuest", placeholder: "Quest chain" })),
      createField("Task", createInput("text", defaults.task, { id: "questTask", placeholder: "Task title", required: true })),
      createField(
        "Status",
        createSelect("questStatus", STATUS_OPTIONS, defaults.status)
      ),
      createField("XP", createInput("number", defaults.xp, { id: "questXP", min: 0, max: 10000 })),
      createField("Reward", createInput("text", defaults.reward, { id: "questReward", placeholder: "Reward" })),
      createField("Notes", createTextarea("questNotes", defaults.notes, "Notes")),
    ];

    openDialog({
      title: dialogTitle,
      body: formFields,
      confirmLabel: isEdit ? "Save" : "Add",
      onConfirm: (dialog) => {
        const payload = extractQuestForm(dialog);
        if (!payload.ok) {
          showToast(payload.error, "error");
          return false;
        }
        if (isEdit) {
          app.updateQuest(quest.id, payload.data);
          showToast("Quest updated");
        } else {
          app.addQuest(payload.data);
          showToast("Quest added");
        }
        return true;
      },
    });
  }

  function openQuickAddDialog() {
    const taskInput = createInput("text", "", { id: "quickTask", placeholder: "Describe the task", required: true });
    openDialog({
      title: "Quick add quest",
      body: [createField("Task", taskInput)],
      confirmLabel: "Add",
      onConfirm: (dialog) => {
        const value = dialog.querySelector("#quickTask").value.trim();
        if (!value) {
          showToast("Task is required", "error");
          return false;
        }
        app.quickAdd(value);
        showToast("Quick quest added");
        return true;
      },
    });
  }

  async function handleFileImport(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      const previewResult = await app.importFromFile(file, { previewOnly: true });
      if (!previewResult.ok && !previewResult.preview) {
        showToast(previewResult.error ?? "Import failed", "error");
        return;
      }
      openImportPreview(file, previewResult.preview, Boolean(previewResult.preview?.overflow));
    } catch (err) {
      console.error(err);
      showToast("Import failed", "error");
    } finally {
      event.target.value = "";
    }
  }

  function openImportPreview(file, preview, overflow) {
    const statsList = document.createElement("ul");
    statsList.className = "tag-grid";
    Object.entries(preview.statusCounts ?? {}).forEach(([status, count]) => {
      const li = document.createElement("li");
      li.className = "tag";
      li.textContent = `${status}: ${count}`;
      statsList.appendChild(li);
    });

    const meta = document.createElement("div");
    meta.className = "helper-text";
    meta.textContent = `${preview.itemCount} quests | ${preview.totalXP} XP total`;

    const overflowNotice = document.createElement("p");
    overflowNotice.className = "helper-text";
    overflowNotice.textContent = overflow
      ? "Only the first 100 rows are included by default. Enable the override to import everything."
      : "Import replaces your current quests.";
    const allowOverflow = document.createElement("label");
    allowOverflow.style.display = overflow ? "flex" : "none";
    allowOverflow.style.alignItems = "center";
    allowOverflow.style.gap = "8px";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.id = "importOverride";
    const span = document.createElement("span");
    span.textContent = "Allow more than 100 rows";
    allowOverflow.append(checkbox, span);

    openDialog({
      title: "Import preview",
      body: [meta, statsList, overflowNotice, allowOverflow],
      confirmLabel: "Import",
      onConfirm: async () => {
        try {
          const result = await app.importFromFile(file, { allowOverflow: checkbox.checked });
          if (!result.ok) {
            showToast(result.error ?? "Import failed", "error");
            return false;
          }
          showToast(`Imported ${preview.itemCount} quests`);
          return true;
        } catch (err) {
          console.error(err);
          showToast("Import failed", "error");
          return false;
        }
      },
    });
  }

  function handleExport() {
    const payload = app.exportJson();
    downloadFile("th_quest_log_export.json", payload, "application/json");
    showToast("Exported quest log");
  }

  function openAddCategoryDialog() {
    const input = createInput("text", "", { id: "newCategoryName", placeholder: "New category", required: true });
    openDialog({
      title: "Add category",
      body: [createField("Category name", input)],
      confirmLabel: "Add",
      onConfirm: () => {
        const name = input.value.trim();
        if (!name) {
          showToast("Category name is required", "error");
          return false;
        }
        const added = app.addCustomCategory(name);
        if (!added) {
          showToast("Category exists already", "error");
          return false;
        }
        showToast("Category added");
        return true;
      },
    });
  }

  function openCategoryManager() {
    const categories = app.getCategories();
    const list = document.createElement("ul");
    list.className = "category-manager-list";

    categories.forEach((category) => {
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = category;
      const actions = document.createElement("div");
      actions.className = "category-manager-actions";

      const renameButton = document.createElement("button");
      renameButton.type = "button";
      renameButton.textContent = "Rename";
      renameButton.addEventListener("click", () => openRenameCategory(category));

      const mergeButton = document.createElement("button");
      mergeButton.type = "button";
      mergeButton.textContent = "Merge";
      mergeButton.addEventListener("click", () => openMergeCategory(category));

      actions.append(renameButton, mergeButton);
      li.append(name, actions);
      list.appendChild(li);
    });

    openDialog({
      title: "Category manager",
      body: [list],
      confirmLabel: "Close",
      hideCancel: true,
    });
  }

  function openRenameCategory(category) {
    const input = createInput("text", category, { id: "renameCategoryInput", required: true });
    openDialog({
      title: `Rename "${category}"`,
      body: [createField("New name", input)],
      confirmLabel: "Rename",
      onConfirm: () => {
        const next = input.value.trim();
        if (!next) {
          showToast("Category name is required", "error");
          return false;
        }
        app.renameCategory(category, next);
        showToast("Category renamed");
        return true;
      },
    });
  }

  function openMergeCategory(target) {
    const categories = app.getCategories().filter((category) => category !== target);
    const formContent = document.createElement("div");
    formContent.className = "category-manager";

    const targetField = createField("Merge into", createInput("text", target, { id: "mergeTarget", required: true }));
    const list = document.createElement("ul");
    categories.forEach((category) => {
      const item = document.createElement("li");
      const label = document.createElement("label");
      label.style.display = "flex";
      label.style.alignItems = "center";
      label.style.gap = "10px";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = category;
      label.append(checkbox, document.createTextNode(category));
      item.appendChild(label);
      list.appendChild(item);
    });

    formContent.append(targetField, list);

    openDialog({
      title: "Merge categories",
      body: [formContent],
      confirmLabel: "Merge",
      onConfirm: () => {
        const selected = Array.from(list.querySelectorAll("input:checked")).map((input) => input.value);
        if (selected.length === 0) {
          showToast("Select at least one category to merge", "error");
          return false;
        }
        const targetName = formContent.querySelector("#mergeTarget").value.trim();
        if (!targetName) {
          showToast("Target name is required", "error");
          return false;
        }
        app.mergeCategories(selected, targetName);
        showToast("Categories merged");
        return true;
      },
    });
  }

  function openSettingsDialog() {
    const themeToggle = document.createElement("label");
    const themeCheckbox = document.createElement("input");
    themeCheckbox.type = "checkbox";
    themeCheckbox.checked = snapshot.settings.theme === "dark";
    themeToggle.className = "toggle-row";
    themeToggle.append(themeCheckbox, document.createTextNode(" Dark theme"));

    const compactToggle = document.createElement("label");
    const compactCheckbox = document.createElement("input");
    compactCheckbox.type = "checkbox";
    compactCheckbox.checked = Boolean(snapshot.settings.compact);
    compactToggle.className = "toggle-row";
    compactToggle.append(compactCheckbox, document.createTextNode(" Compact mode"));

    const sortSelect = createSelect(
      "settingsSort",
      [
        { label: "Date then status", value: "dateStatus" },
        { label: "Manual order", value: "custom" },
      ],
      snapshot.settings.sort?.key ?? "dateStatus"
    );
    sortSelect.setAttribute("aria-label", "Default sort");

    const loadSampleButton = document.createElement("button");
    loadSampleButton.type = "button";
    loadSampleButton.textContent = "Load starter quests";
    loadSampleButton.addEventListener("click", () => {
      openDialog({
        title: "Load starter quests",
        description: "Replace your current quests with the demo quest log?",
        confirmLabel: "Load",
        onConfirm: () => {
          const count = app.loadStarterQuests();
          showToast(`Loaded ${count} starter quests`, "success");
        },
      });
    });

    const clearAllButton = document.createElement("button");
    clearAllButton.type = "button";
    clearAllButton.classList.add("danger");
    clearAllButton.textContent = "Clear all quests";
    clearAllButton.addEventListener("click", () => {
      openDialog({
        title: "Clear quest log",
        description: "This removes every quest from the log. Continue?",
        confirmLabel: "Clear",
        confirmVariant: "danger",
        onConfirm: () => {
          app.resetToEmpty();
          showToast("Quest log cleared");
        },
      });
    });

    const container = document.createElement("div");
    container.className = "settings-panel";
    container.append(themeToggle, compactToggle, createField("Default sort", sortSelect), loadSampleButton, clearAllButton);

    openDialog({
      title: "Settings",
      body: [container],
      confirmLabel: "Close",
      hideCancel: true,
      onConfirm: () => true,
      onOpen: () => {
        themeCheckbox.addEventListener("change", () => {
          app.setTheme(themeCheckbox.checked ? "dark" : "light");
        });
        compactCheckbox.addEventListener("change", () => {
          app.setCompactMode(compactCheckbox.checked);
        });
        sortSelect.addEventListener("change", () => {
          app.setSort(sortSelect.value, "asc");
        });
      },
    });
  }

  function evaluateNav() {
    const headerWidth = refs.header.clientWidth;
    const crestWidth = refs.crest?.clientWidth ?? 0;
    const titleWidth = refs.titleBlock?.clientWidth ?? 0;
    const available = headerWidth - crestWidth - titleWidth - 60;
    const needed = refs.globalActions.scrollWidth;
    const collapsed = needed > available;
    refs.header.classList.toggle("menu-collapsed", collapsed);
    if (!collapsed) {
      navMenuOpen = false;
      refs.globalActions.classList.remove("open");
      refs.navToggle.setAttribute("aria-expanded", "false");
    }
  }

  function downloadFile(name, content, type) {
    const blob = new Blob([content], { type });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function extractQuestForm(dialog) {
    const date = dialog.querySelector("#questDate").value;
    const category = dialog.querySelector("#questCategory").value;
    const quest = dialog.querySelector("#questQuest").value;
    const task = dialog.querySelector("#questTask").value;
    const status = dialog.querySelector("#questStatus").value;
    const xpRaw = dialog.querySelector("#questXP").value;
    const reward = dialog.querySelector("#questReward").value;
    const notes = dialog.querySelector("#questNotes").value;

    if (!task.trim()) {
      return { ok: false, error: "Task is required" };
    }
    const xp = Math.min(10000, Math.max(0, Number.parseInt(xpRaw, 10) || 0));

    return {
      ok: true,
      data: {
        date,
        category,
        quest,
        task,
        status,
        xp,
        reward,
        notes,
      },
    };
  }

  function createField(labelText, control) {
    const wrapper = document.createElement("div");
    wrapper.className = "form-row";
    if (labelText instanceof HTMLElement) {
      wrapper.appendChild(labelText);
      wrapper.appendChild(control);
      return wrapper;
    }
    const label = document.createElement("label");
    label.textContent = labelText;
    const controlId = control.id || `field-${Math.random().toString(36).slice(2, 7)}`;
    control.id = controlId;
    label.setAttribute("for", controlId);
    wrapper.append(label, control);
    return wrapper;
  }

  function createInput(type, value, attrs = {}) {
    const input = document.createElement("input");
    input.type = type;
    input.value = value ?? "";
    Object.entries(attrs).forEach(([key, attrValue]) => {
      if (attrValue !== undefined && attrValue !== null) {
        input.setAttribute(key, String(attrValue));
      }
    });
    return input;
  }

  function createTextarea(id, value, placeholder) {
    const textarea = document.createElement("textarea");
    textarea.id = id;
    textarea.value = value ?? "";
    textarea.placeholder = placeholder ?? "";
    textarea.rows = 3;
    return textarea;
  }

  function createSelect(id, options, selectedValue) {
    const select = document.createElement("select");
    select.id = id;
    const values = Array.isArray(options)
      ? options
      : STATUS_OPTIONS.map((value) => ({ label: value, value }));
    values.forEach((option) => {
      const descriptor = typeof option === "string" ? { label: option, value: option } : option;
      select.appendChild(createOption(descriptor.value, descriptor.label, descriptor.value === selectedValue));
    });
    return select;
  }

  function createOption(value, label, selected = false) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    if (selected) {
      option.selected = true;
    }
    return option;
  }

  function openDialog(options) {
    const { title, body = [], description, confirmLabel = "Confirm", confirmVariant, hideCancel, onConfirm, onOpen } = options;
    const overlay = document.createElement("div");
    overlay.className = "dialog-overlay";
    const dialog = document.createElement("div");
    dialog.className = "dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    const heading = document.createElement("h2");
    heading.textContent = title;
    dialog.appendChild(heading);
    if (description) {
      const desc = document.createElement("p");
      desc.className = "helper-text";
      desc.textContent = description;
      dialog.appendChild(desc);
    }
    body.forEach((element) => dialog.appendChild(element));

    const actions = document.createElement("div");
    actions.className = "form-actions";
    if (!hideCancel) {
      const cancelButton = document.createElement("button");
      cancelButton.type = "button";
      cancelButton.classList.add("secondary");
      cancelButton.textContent = "Cancel";
      cancelButton.addEventListener("click", close);
      actions.appendChild(cancelButton);
    }

    const confirmButton = document.createElement("button");
    confirmButton.type = "button";
    confirmButton.textContent = confirmLabel;
    if (confirmVariant === "danger") {
      confirmButton.classList.add("danger");
    }
    confirmButton.addEventListener("click", async () => {
      if (!onConfirm) {
        close();
        return;
      }
      const result = await onConfirm(dialog);
      if (result !== false) {
        close();
      }
    });
    actions.appendChild(confirmButton);
    dialog.appendChild(actions);

    refs.dialogLayer.classList.add("active");
    refs.dialogLayer.append(overlay, dialog);
    requestAnimationFrame(() => {
      overlay.classList.add("visible");
      dialog.classList.add("visible");
      trapFocus(dialog);
      dialog.querySelector("input, select, textarea, button")?.focus();
      onOpen?.();
    });

    overlay.addEventListener("click", close);

    function close() {
      overlay.classList.remove("visible");
      dialog.classList.remove("visible");
      setTimeout(() => {
        overlay.remove();
        dialog.remove();
        if (refs.dialogLayer.children.length === 0) {
          refs.dialogLayer.classList.remove("active");
        }
      }, 120);
    }
  }

  function closeTopDialog() {
    const dialog = refs.dialogLayer.querySelector(".dialog");
    const overlay = refs.dialogLayer.querySelector(".dialog-overlay");
    if (dialog && overlay) {
      overlay.dispatchEvent(new Event("click"));
    }
  }

  function trapFocus(container) {
    const selectors = [
      "a[href]",
      "button:not([disabled])",
      "input:not([disabled])",
      "select:not([disabled])",
      "textarea:not([disabled])",
      '[tabindex]:not([tabindex="-1"])',
    ];
    const focusable = Array.from(container.querySelectorAll(selectors.join(",")));
    if (focusable.length === 0) {
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    container.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") {
        return;
      }
      if (event.shiftKey) {
        if (document.activeElement === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  function showToast(message, variant = "info") {
    const toast = document.createElement("div");
    toast.className = `toast toast-${variant}`;
    const text = document.createElement("span");
    text.textContent = message;
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Close notification");
    closeButton.textContent = "x";
    closeButton.addEventListener("click", () => removeToast());
    toast.append(text, closeButton);
    refs.toastLayer.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("visible"));
    const timer = setTimeout(removeToast, 4000);

    function removeToast() {
      clearTimeout(timer);
      toast.classList.remove("visible");
      setTimeout(() => toast.remove(), 180);
    }
  }
}
