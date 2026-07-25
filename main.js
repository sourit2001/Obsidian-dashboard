const {
  ItemView,
  Plugin,
  PluginSettingTab,
  Setting,
  TFile,
  TFolder,
  FuzzySuggestModal,
  Menu,
  Notice,
  normalizePath,
} = require("obsidian");

const VIEW_TYPE = "card-dashboard-view-v2";
const BANNER_ASSET_FOLDER = "Card Dashboard Assets";
const BANNER_IMAGE_EXTENSIONS = /^(png|jpe?g|webp|gif)$/i;
const CARD_DEFINITIONS = [
  ["podcast", "🎧", "YouTube Podcast", "Listen and explore", "studio", "youtube podcast"],
  ["brief", "☀️", "Daily Brief", "Your daily notes", "morning", "Daily Briefs"],
  ["index", "📚", "Knowledge Base", "Browse your library", "library", "000 Index.md"],
  ["radar", "📡", "Money Radar", "Signals and ideas", "city", "Reddit Money Radar"],
  ["ideas", "✨", "Ideas", "Capture inspiration", "creative", "创意库/创意库.md"],
  ["today", "📅", "Today", "Plan your day", "planner", "Daily Briefs"],
];

const DEFAULT_CARD_IMAGES = Object.fromEntries(
  CARD_DEFINITIONS.map(([action, , , , seed]) => [
    action,
    `https://picsum.photos/seed/card-dashboard-${seed}/900/560`,
  ]),
);

const DEFAULT_CARD_TARGETS = Object.fromEntries(
  CARD_DEFINITIONS.map(([action, , , , , target]) => [action, target]),
);

const DEFAULT_CARD_TITLES = Object.fromEntries(
  CARD_DEFINITIONS.map(([action, , title]) => [action, title]),
);

const DEFAULT_CARD_TARGET_TYPES = Object.fromEntries(
  CARD_DEFINITIONS.map(([action]) => [action, "note"]),
);

const DEFAULT_CARD_COMMANDS = Object.fromEntries(
  CARD_DEFINITIONS.map(([action]) => [action, ""]),
);

const WIDGET_LABELS = {
  clock: "Clock",
  calendar: "Calendar",
  pomodoro: "Pomodoro",
  recent: "Recent notes",
  ...Object.fromEntries(
    CARD_DEFINITIONS.map(([action, , title]) => [action, title]),
  ),
};

const DEFAULT_WIDGET_ORDER = [
  "clock",
  "brief",
  "calendar",
  "podcast",
  "index",
  "pomodoro",
  "radar",
  "ideas",
  "today",
  "recent",
];

const DEFAULT_WIDGET_SIZES = {
  clock: "medium",
  brief: "small",
  calendar: "large",
  podcast: "medium",
  index: "small",
  pomodoro: "medium",
  radar: "small",
  ideas: "small",
  today: "small",
  recent: "large",
};

const DEFAULT_WIDGET_VISIBILITY = Object.fromEntries(
  DEFAULT_WIDGET_ORDER.map((id) => [id, true]),
);

const DEFAULT_SETTINGS = {
  title: "My Dashboard",
  subtitle: "Everything in one place.",
  bannerTitleColor: "#162033",
  bannerSubtitleColor: "#5e6b7a",
  bannerTitleFont: "sans",
  bannerSubtitleFont: "sans",
  bannerTitleStyle: "normal",
  bannerSubtitleStyle: "normal",
  bannerTitleSize: 48,
  bannerSubtitleSize: 16,
  bannerTextAlign: "left",
  backgroundPath: "",
  backgroundUrl: "",
  bannerPositionX: 50,
  bannerPositionY: 50,
  bannerZoom: 1,
  theme: "frost",
  columns: "3",
  cardImages: DEFAULT_CARD_IMAGES,
  cardTargets: DEFAULT_CARD_TARGETS,
  cardTitles: DEFAULT_CARD_TITLES,
  cardTargetTypes: DEFAULT_CARD_TARGET_TYPES,
  cardCommands: DEFAULT_CARD_COMMANDS,
  widgetOrder: DEFAULT_WIDGET_ORDER,
  widgetSizes: DEFAULT_WIDGET_SIZES,
  widgetVisibility: DEFAULT_WIDGET_VISIBILITY,
  clockStyle: "digital",
  pomodoroMinutes: 25,
  pomodoroBreakMinutes: 5,
  calendarNoteFolder: "Calendar",
};

class CardDashboardView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.editMode = false;
    this.bannerEditMode = false;
    this.draggedWidgetId = null;
    this.calendarOffset = 0;
  }

  getViewType() {
    return VIEW_TYPE;
  }

  getDisplayText() {
    return "Card Dashboard";
  }

  getIcon() {
    return "layout-dashboard";
  }

  async onOpen() {
    this.renderDashboard();
  }

  renderDashboard() {
    const root = this.contentEl || this.containerEl;
    root.empty();
    root.addClass("card-dashboard-root");

    try {
      const settings = { ...DEFAULT_SETTINGS, ...this.plugin.settings };
      const page = root.createDiv({
        cls: `cd-page cd-theme-${settings.theme}`,
      });
      page.style.setProperty("--cd-columns", settings.columns);

      const background = this.plugin.getDashboardBackgroundUrl();
      this.renderHeader(page, settings, background);
      this.renderWidgetGrid(page);
      this.updateDynamicWidgets();
    } catch (error) {
      console.error("[Card Dashboard] Render failed", error);
      const failure = root.createDiv({ cls: "cd-error" });
      failure.createEl("h2", { text: "Card Dashboard could not render" });
      failure.createEl("p", {
        text: error instanceof Error ? error.message : String(error),
      });
      failure.createEl("p", {
        text: "Disable and re-enable Card Dashboard, then open it again.",
      });
    }
  }

  renderHeader(page, settings, background) {
    const header = page.createEl("header", {
      cls: `cd-header${this.bannerEditMode ? " cd-banner-editing" : ""}`,
    });
    let bannerImage = null;
    if (background) {
      header.addClass("cd-header-has-image");
      bannerImage = header.createEl("img", {
        cls: "cd-banner-photo",
        attr: { src: background, alt: "" },
      });
      this.applyBannerCrop(bannerImage);
      if (this.bannerEditMode) {
        this.enableBannerDragging(header, bannerImage);
      }
    }
    header.createDiv({ cls: "cd-banner-overlay" });
    const alignment = ["left", "center", "right"].includes(
      settings.bannerTextAlign,
    )
      ? settings.bannerTextAlign
      : "left";
    const copy = header.createDiv({
      cls: `cd-header-copy cd-align-${alignment}`,
    });
    copy.style.setProperty("--cd-title-color", settings.bannerTitleColor);
    copy.style.setProperty("--cd-subtitle-color", settings.bannerSubtitleColor);
    copy.style.setProperty(
      "--cd-title-size",
      `${Number(settings.bannerTitleSize) || DEFAULT_SETTINGS.bannerTitleSize}px`,
    );
    copy.style.setProperty(
      "--cd-subtitle-size",
      `${Number(settings.bannerSubtitleSize) || DEFAULT_SETTINGS.bannerSubtitleSize}px`,
    );
    copy.createEl("span", { text: "PERSONAL SPACE" });
    copy.createEl("h1", {
      cls: `cd-font-${settings.bannerTitleFont} cd-style-${settings.bannerTitleStyle}`,
      text: settings.title,
    });
    copy.createEl("p", {
      cls: `cd-font-${settings.bannerSubtitleFont} cd-style-${settings.bannerSubtitleStyle}`,
      text: settings.subtitle,
    });
    const actions = header.createDiv({ cls: "cd-header-actions" });
    const menuButton = actions.createEl("button", {
      cls: "cd-dashboard-menu",
      text: "•••",
      attr: {
        type: "button",
        "aria-label": "Dashboard options",
        title: "Dashboard options",
      },
    });
    menuButton.addEventListener("click", (event) => {
      event.stopPropagation();
      const menu = new Menu();
      menu.addItem((item) =>
        item
          .setTitle("Dashboard settings")
          .setIcon("settings")
          .onClick(() => this.plugin.openSettings()),
      );
      if (background) {
        menu.addItem((item) =>
          item
            .setTitle(
              this.bannerEditMode ? "Finish banner crop" : "Crop banner",
            )
            .setIcon(this.bannerEditMode ? "check" : "scan")
            .onClick(() => {
              this.bannerEditMode = !this.bannerEditMode;
              this.renderDashboard();
            }),
        );
      }
      menu.addSeparator();
      menu.addItem((item) =>
        item
          .setTitle(this.editMode ? "Finish arranging" : "Arrange widgets")
          .setIcon(this.editMode ? "check" : "move")
          .onClick(() => {
            this.editMode = !this.editMode;
            this.renderDashboard();
          }),
      );
      menu.showAtMouseEvent(event);
    });

    if (this.bannerEditMode && bannerImage) {
      const cropControls = header.createDiv({ cls: "cd-crop-controls" });
      cropControls.createSpan({ text: "Drag image to reposition" });
      cropControls.createSpan({ text: "Zoom" });
      const zoom = cropControls.createEl("input", {
        attr: {
          type: "range",
          min: "1",
          max: "3",
          step: "0.05",
          value: String(this.plugin.settings.bannerZoom),
        },
      });
      zoom.addEventListener("input", () => {
        this.plugin.settings.bannerZoom = Number(zoom.value);
        this.applyBannerCrop(bannerImage);
      });
      zoom.addEventListener("change", () => void this.plugin.saveData(this.plugin.settings));
      const reset = cropControls.createEl("button", {
        text: "Reset",
        attr: { type: "button" },
      });
      reset.addEventListener("click", () => {
        this.plugin.settings.bannerPositionX = 50;
        this.plugin.settings.bannerPositionY = 50;
        this.plugin.settings.bannerZoom = 1;
        void this.plugin.saveSettings();
      });
    }
  }

  applyBannerCrop(image) {
    const rawX = Number(this.plugin.settings.bannerPositionX);
    const rawY = Number(this.plugin.settings.bannerPositionY);
    const rawZoom = Number(this.plugin.settings.bannerZoom);
    const x = Number.isFinite(rawX) ? rawX : 50;
    const y = Number.isFinite(rawY) ? rawY : 50;
    const zoom = Number.isFinite(rawZoom) ? rawZoom : 1;
    image.style.objectPosition = `${x}% ${y}%`;
    image.style.transformOrigin = `${x}% ${y}%`;
    image.style.transform = `scale(${zoom})`;
  }

  enableBannerDragging(header, image) {
    let dragging = false;
    let startPointerX = 0;
    let startPointerY = 0;
    let startPositionX = 50;
    let startPositionY = 50;

    header.addEventListener("pointerdown", (event) => {
      if (event.target.closest("button, input")) return;
      dragging = true;
      startPointerX = event.clientX;
      startPointerY = event.clientY;
      const rawX = Number(this.plugin.settings.bannerPositionX);
      const rawY = Number(this.plugin.settings.bannerPositionY);
      startPositionX = Number.isFinite(rawX) ? rawX : 50;
      startPositionY = Number.isFinite(rawY) ? rawY : 50;
      header.setPointerCapture(event.pointerId);
      header.addClass("cd-crop-dragging");
    });
    header.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const zoom = Number(this.plugin.settings.bannerZoom) || 1;
      const deltaX =
        ((event.clientX - startPointerX) / header.clientWidth) * 100 / zoom;
      const deltaY =
        ((event.clientY - startPointerY) / header.clientHeight) * 100 / zoom;
      this.plugin.settings.bannerPositionX = Math.max(
        0,
        Math.min(100, startPositionX - deltaX),
      );
      this.plugin.settings.bannerPositionY = Math.max(
        0,
        Math.min(100, startPositionY - deltaY),
      );
      this.applyBannerCrop(image);
    });
    const finish = (event) => {
      if (!dragging) return;
      dragging = false;
      header.removeClass("cd-crop-dragging");
      if (header.hasPointerCapture(event.pointerId)) {
        header.releasePointerCapture(event.pointerId);
      }
      void this.plugin.saveData(this.plugin.settings);
    };
    header.addEventListener("pointerup", finish);
    header.addEventListener("pointercancel", finish);
  }

  renderWidgetGrid(page) {
    const grid = page.createEl("main", {
      cls: `cd-widget-grid${this.editMode ? " cd-editing" : ""}`,
    });
    const order = this.plugin.settings.widgetOrder.filter(
      (id) =>
        WIDGET_LABELS[id] &&
        this.plugin.settings.widgetVisibility[id] !== false,
    );

    for (const id of order) {
      const size = this.plugin.settings.widgetSizes[id] || "small";
      const widget = grid.createDiv({
        cls: `cd-widget cd-size-${size} cd-widget-${id}`,
        attr: {
          draggable: this.editMode ? "true" : "false",
          "data-widget-id": id,
        },
      });

      if (this.editMode) {
        this.renderWidgetControls(widget, id, size);
        widget.addEventListener("dragstart", (event) => {
          this.draggedWidgetId = id;
          event.dataTransfer?.setData("text/plain", id);
          if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
          widget.addClass("cd-dragging");
        });
        widget.addEventListener("dragend", () => {
          this.draggedWidgetId = null;
          widget.removeClass("cd-dragging");
        });
        widget.addEventListener("dragover", (event) => {
          event.preventDefault();
          widget.addClass("cd-drop-target");
        });
        widget.addEventListener("dragleave", () =>
          widget.removeClass("cd-drop-target"),
        );
        widget.addEventListener("drop", (event) => {
          event.preventDefault();
          widget.removeClass("cd-drop-target");
          const source =
            this.draggedWidgetId ||
            event.dataTransfer?.getData("text/plain");
          void this.moveWidget(source, id);
        });
      }

      const cardDefinition = CARD_DEFINITIONS.find(
        ([action]) => action === id,
      );
      if (cardDefinition) {
        this.renderLinkWidget(widget, cardDefinition);
      } else if (id === "clock") {
        this.renderClockWidget(widget);
      } else if (id === "calendar") {
        this.renderCalendarWidget(widget);
      } else if (id === "pomodoro") {
        this.renderPomodoroWidget(widget);
      } else if (id === "recent") {
        this.renderRecentWidget(widget);
      }
    }
  }

  renderWidgetControls(widget, id, size) {
    const controls = widget.createDiv({ cls: "cd-widget-controls" });
    controls.createSpan({ cls: "cd-drag-handle", text: "⠿" });
    const resize = controls.createEl("button", {
      text:
        size === "small"
          ? "Small"
          : size === "medium"
            ? "Wide"
            : "Large",
      attr: { type: "button" },
    });
    resize.addEventListener("click", (event) => {
      event.stopPropagation();
      void this.cycleWidgetSize(id);
    });
    const hide = controls.createEl("button", {
      text: "×",
      attr: { type: "button", "aria-label": `Hide ${WIDGET_LABELS[id]}` },
    });
    hide.addEventListener("click", (event) => {
      event.stopPropagation();
      this.plugin.settings.widgetVisibility[id] = false;
      void this.plugin.saveSettings();
    });
  }

  renderLinkWidget(widget, definition) {
    const [action, icon, suggestedTitle, description] = definition;
    const title =
      this.plugin.settings.cardTitles[action] || suggestedTitle;
    widget.addClass("cd-card");
    widget.addClass(`cd-card-${action}`);
    const imageUrl =
      this.plugin.settings.cardImages[action] ||
      DEFAULT_CARD_IMAGES[action];
    widget.style.setProperty("--cd-card-image", `url("${imageUrl}")`);
    widget.createDiv({ cls: "cd-card-shade" });
    const top = widget.createDiv({ cls: "cd-card-top" });
    top.createEl("b", { text: icon });
    const copy = widget.createDiv({ cls: "cd-card-copy" });
    copy.createEl("h2", { text: title });
    copy.createEl("p", { text: description });
    widget.addEventListener("click", () => {
      if (!this.editMode) void this.openAction(action);
    });
  }

  renderClockWidget(widget) {
    widget.addClass("cd-system-widget");
    const heading = widget.createDiv({ cls: "cd-widget-heading" });
    const toggle = heading.createEl("button", {
      text:
        this.plugin.settings.clockStyle === "analog"
          ? "Digital"
          : "Analog",
      attr: { type: "button" },
    });
    toggle.addEventListener("click", (event) => {
      event.stopPropagation();
      this.plugin.settings.clockStyle =
        this.plugin.settings.clockStyle === "analog"
          ? "digital"
          : "analog";
      void this.plugin.saveSettings();
    });

    if (this.plugin.settings.clockStyle === "analog") {
      const analog = widget.createDiv({ cls: "cd-analog-clock" });
      analog.createDiv({ cls: "cd-clock-markers" });
      analog.createDiv({ cls: "cd-hand cd-hour-hand" });
      analog.createDiv({ cls: "cd-hand cd-minute-hand" });
      analog.createDiv({ cls: "cd-hand cd-second-hand" });
      analog.createDiv({ cls: "cd-clock-pin" });
      widget.createDiv({ cls: "cd-analog-date" });
    } else {
      const digital = widget.createDiv({ cls: "cd-digital-clock" });
      digital.createDiv({ cls: "cd-digital-time" });
      digital.createDiv({ cls: "cd-digital-date" });
    }
  }

  renderCalendarWidget(widget) {
    widget.addClass("cd-system-widget");
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() + this.calendarOffset);
    const year = date.getFullYear();
    const month = date.getMonth();

    const heading = widget.createDiv({ cls: "cd-widget-heading" });
    heading.createSpan({
      text: date.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      }),
    });
    const navigation = heading.createDiv({ cls: "cd-calendar-nav" });
    for (const [label, delta] of [
      ["‹", -1],
      ["›", 1],
    ]) {
      const button = navigation.createEl("button", {
        text: label,
        attr: { type: "button" },
      });
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        this.calendarOffset += delta;
        this.renderDashboard();
      });
    }

    const calendar = widget.createDiv({ cls: "cd-calendar-grid" });
    for (const day of ["S", "M", "T", "W", "T", "F", "S"]) {
      calendar.createSpan({ cls: "cd-calendar-weekday", text: day });
    }
    const firstDay = new Date(year, month, 1).getDay();
    const days = new Date(year, month + 1, 0).getDate();
    for (let blank = 0; blank < firstDay; blank += 1) {
      calendar.createSpan({ cls: "cd-calendar-blank" });
    }
    const today = new Date();
    for (let day = 1; day <= days; day += 1) {
      const isToday =
        day === today.getDate() &&
        month === today.getMonth() &&
        year === today.getFullYear();
      const dateButton = calendar.createEl("button", {
        cls: isToday ? "cd-calendar-today" : "",
        text: String(day),
        attr: {
          type: "button",
          "aria-label": `Open note for ${year}-${month + 1}-${day}`,
        },
      });
      dateButton.addEventListener("click", (event) => {
        event.stopPropagation();
        if (!this.editMode) {
          void this.openCalendarDate(new Date(year, month, day)).catch(
            (error) => {
              console.error("[Card Dashboard] Calendar note failed", error);
              new Notice(
                error instanceof Error
                  ? error.message
                  : "Could not create the calendar note.",
              );
            },
          );
        }
      });
    }
  }

  async openCalendarDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const fileName = `${year}-${month}-${day}.md`;
    const folder = normalizePath(
      (this.plugin.settings.calendarNoteFolder || "").trim(),
    ).replace(/^\/+|\/+$/g, "");
    await this.ensureFolder(folder);
    const path = normalizePath(folder ? `${folder}/${fileName}` : fileName);
    let file = this.app.vault.getAbstractFileByPath(path);
    if (!file) {
      const heading = date.toLocaleDateString(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      file = await this.app.vault.create(path, `# ${heading}\n\n`);
    }
    if (file instanceof TFile) {
      await this.openFile(file);
    }
  }

  async ensureFolder(folderPath) {
    if (!folderPath) return;
    const segments = folderPath.split("/").filter(Boolean);
    let current = "";
    for (const segment of segments) {
      current = current ? `${current}/${segment}` : segment;
      const existing = this.app.vault.getAbstractFileByPath(current);
      if (!existing) {
        await this.app.vault.createFolder(current);
      } else if (!(existing instanceof TFolder)) {
        throw new Error(`“${current}” is a file, not a folder.`);
      }
    }
  }

  renderPomodoroWidget(widget) {
    widget.addClass("cd-system-widget");
    widget.addClass("cd-pomodoro-widget");
    const modes = widget.createDiv({
      cls: "cd-pomodoro-modes",
      attr: { "aria-label": "Timer mode" },
    });
    for (const [mode, label] of [
      ["focus", "Focus"],
      ["rest", "Rest"],
    ]) {
      const modeButton = modes.createEl("button", {
        cls: this.plugin.pomodoroMode === mode ? "is-active" : "",
        text: label,
        attr: {
          type: "button",
          "aria-pressed": String(this.plugin.pomodoroMode === mode),
        },
      });
      modeButton.addEventListener("click", (event) => {
        event.stopPropagation();
        this.plugin.setPomodoroMode(mode);
      });
    }
    const tomato = widget.createDiv({
      cls: "cd-pomodoro-tomato",
      attr: { role: "timer", "aria-live": "polite" },
    });
    tomato.createDiv({ cls: "cd-tomato-leaf", attr: { "aria-hidden": "true" } });
    tomato.createDiv({ cls: "cd-tomato-shine", attr: { "aria-hidden": "true" } });
    tomato.createDiv({ cls: "cd-pomodoro-time" });
    tomato.createDiv({ cls: "cd-pomodoro-session" });
    const controls = widget.createDiv({ cls: "cd-pomodoro-controls" });
    const toggle = controls.createEl("button", {
      cls: "cd-pomodoro-toggle",
      text: this.plugin.pomodoroRunning ? "Pause" : "Start",
      attr: { type: "button", "aria-label": "Start focus timer" },
    });
    toggle.addEventListener("click", (event) => {
      event.stopPropagation();
      this.plugin.togglePomodoro();
    });
    const reset = controls.createEl("button", {
      text: "Reset",
      attr: { type: "button", "aria-label": "Reset timer" },
    });
    reset.addEventListener("click", (event) => {
      event.stopPropagation();
      this.plugin.resetPomodoro();
    });
  }

  renderRecentWidget(widget) {
    widget.addClass("cd-system-widget");
    const heading = widget.createDiv({ cls: "cd-widget-heading" });
    heading.createSpan({ text: "Recent notes" });
    heading.createEl("small", { text: "Latest updates" });
    const list = widget.createDiv({ cls: "cd-recent-list" });
    const recent = this.app.vault
      .getMarkdownFiles()
      .filter((file) => file.path !== "Dashboard.md")
      .sort((a, b) => b.stat.mtime - a.stat.mtime)
      .slice(0, 7);
    for (const file of recent) {
      const row = list.createEl("button", { attr: { type: "button" } });
      row.createEl("span", { text: `📄 ${file.basename}` });
      row.createEl("time", {
        text: new Date(file.stat.mtime).toLocaleDateString(),
      });
      row.addEventListener("click", (event) => {
        event.stopPropagation();
        if (!this.editMode) void this.openFile(file);
      });
    }
  }

  updateDynamicWidgets() {
    const now = new Date();
    const time = now.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });
    const date = now.toLocaleDateString(undefined, {
      weekday: "long",
      month: "short",
      day: "numeric",
    });
    this.contentEl
      .querySelectorAll(".cd-digital-time")
      .forEach((element) => element.setText(time));
    this.contentEl
      .querySelectorAll(".cd-digital-date, .cd-analog-date")
      .forEach((element) => element.setText(date));

    const seconds = now.getSeconds();
    const minutes = now.getMinutes() + seconds / 60;
    const hours = (now.getHours() % 12) + minutes / 60;
    this.contentEl
      .querySelectorAll(".cd-hour-hand")
      .forEach((hand) =>
        hand.style.setProperty("--rotation", `${hours * 30}deg`),
      );
    this.contentEl
      .querySelectorAll(".cd-minute-hand")
      .forEach((hand) =>
        hand.style.setProperty("--rotation", `${minutes * 6}deg`),
      );
    this.contentEl
      .querySelectorAll(".cd-second-hand")
      .forEach((hand) =>
        hand.style.setProperty("--rotation", `${seconds * 6}deg`),
      );

    const remaining = this.plugin.pomodoroRemaining;
    const minutesLeft = Math.floor(remaining / 60);
    const secondsLeft = remaining % 60;
    this.contentEl
      .querySelectorAll(".cd-pomodoro-time")
      .forEach((element) =>
        element.setText(
          `${String(minutesLeft).padStart(2, "0")}:${String(secondsLeft).padStart(2, "0")}`,
        ),
      );
    const total = this.plugin.getPomodoroDurationSeconds();
    const progress = total ? 1 - remaining / total : 0;
    this.contentEl
      .querySelectorAll(".cd-pomodoro-tomato")
      .forEach((tomato) =>
        tomato.style.setProperty(
          "--cd-pomodoro-progress",
          `${Math.max(0, Math.min(1, progress)) * 360}deg`,
        ),
      );
    const modeLabel =
      this.plugin.pomodoroMode === "rest" ? "Rest" : "Focus";
    this.contentEl
      .querySelectorAll(".cd-pomodoro-session")
      .forEach((element) => element.setText(modeLabel));
    this.contentEl
      .querySelectorAll(".cd-pomodoro-toggle")
      .forEach((button) => {
        button.setText(this.plugin.pomodoroRunning ? "Pause" : "Start"),
        button.setAttribute(
          "aria-label",
          `${this.plugin.pomodoroRunning ? "Pause" : "Start"} ${modeLabel.toLowerCase()} timer`,
        );
      });
  }

  async cycleWidgetSize(id) {
    const sizes = ["small", "medium", "large"];
    const current = this.plugin.settings.widgetSizes[id] || "small";
    this.plugin.settings.widgetSizes[id] =
      sizes[(sizes.indexOf(current) + 1) % sizes.length];
    await this.plugin.saveSettings();
  }

  async moveWidget(sourceId, targetId) {
    if (!sourceId || sourceId === targetId) return;
    const order = [...this.plugin.settings.widgetOrder];
    const sourceIndex = order.indexOf(sourceId);
    const targetIndex = order.indexOf(targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;
    order.splice(sourceIndex, 1);
    order.splice(order.indexOf(targetId), 0, sourceId);
    this.plugin.settings.widgetOrder = order;
    await this.plugin.saveSettings();
  }

  async openAction(action) {
    if (this.plugin.settings.cardTargetTypes[action] === "command") {
      const commandId = (this.plugin.settings.cardCommands[action] || "").trim();
      if (!commandId) {
        new Notice("Choose a plugin command for this card first.");
        return;
      }
      const executed = this.app.commands.executeCommandById(commandId);
      if (!executed) {
        new Notice(
          "That command is unavailable. Make sure its plugin is enabled.",
        );
      }
      return;
    }

    const target = (this.plugin.settings.cardTargets[action] || "")
      .trim()
      .replace(/^\/+|\/+$/g, "");
    if (!target) {
      new Notice("Set a target folder or file for this card first.");
      return;
    }

    const exact =
      this.app.vault.getAbstractFileByPath(target) ||
      this.app.vault.getAbstractFileByPath(`${target}.md`);
    const file =
      exact instanceof TFile
        ? exact
        : this.app.vault
            .getMarkdownFiles()
            .filter((candidate) =>
              candidate.path.startsWith(`${target}/`),
            )
            .sort((a, b) => b.stat.mtime - a.stat.mtime)[0];

    if (file instanceof TFile) {
      await this.openFile(file);
    } else {
      new Notice(`No Markdown note was found at “${target}”.`);
    }
  }

  async openFile(file) {
    await this.app.workspace.getLeaf(true).openFile(file);
  }
}

module.exports = class CardDashboardPlugin extends Plugin {
  async onload() {
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...(await this.loadData()),
    };
    this.settings.cardImages = {
      ...DEFAULT_CARD_IMAGES,
      ...(this.settings.cardImages || {}),
    };
    this.settings.cardTargets = {
      ...DEFAULT_CARD_TARGETS,
      ...(this.settings.cardTargets || {}),
    };
    this.settings.cardTitles = {
      ...DEFAULT_CARD_TITLES,
      ...(this.settings.cardTitles || {}),
    };
    this.settings.cardTargetTypes = {
      ...DEFAULT_CARD_TARGET_TYPES,
      ...(this.settings.cardTargetTypes || {}),
    };
    this.settings.cardCommands = {
      ...DEFAULT_CARD_COMMANDS,
      ...(this.settings.cardCommands || {}),
    };
    this.settings.widgetOrder = [
      ...new Set([
        ...(this.settings.widgetOrder || []),
        ...DEFAULT_WIDGET_ORDER,
      ]),
    ].filter((id) => WIDGET_LABELS[id]);
    this.settings.widgetSizes = {
      ...DEFAULT_WIDGET_SIZES,
      ...(this.settings.widgetSizes || {}),
    };
    this.settings.widgetVisibility = {
      ...DEFAULT_WIDGET_VISIBILITY,
      ...(this.settings.widgetVisibility || {}),
    };
    if (this.settings.theme === "midnight") {
      this.settings.theme = "frost";
    }
    this.pomodoroMode = "focus";
    this.pomodoroRemaining = this.getPomodoroDurationSeconds();
    this.pomodoroRunning = false;

    this.registerView(
      VIEW_TYPE,
      (leaf) => new CardDashboardView(leaf, this),
    );
    this.addRibbonIcon(
      "layout-dashboard",
      "Open Card Dashboard",
      () => void this.openDashboard(),
    );
    this.addCommand({
      id: "open-card-dashboard",
      name: "Open Card Dashboard",
      callback: () => void this.openDashboard(),
    });
    this.addSettingTab(new CardDashboardSettings(this.app, this));
    this.app.workspace.onLayoutReady(() => void this.openDashboard());
    this.registerInterval(
      window.setInterval(() => {
        if (this.pomodoroRunning && this.pomodoroRemaining > 0) {
          this.pomodoroRemaining -= 1;
          if (this.pomodoroRemaining === 0) {
            this.pomodoroRunning = false;
            new Notice(
              this.pomodoroMode === "focus"
                ? "Focus session complete. Time for a rest."
                : "Rest complete. Ready to focus?",
            );
          }
        }
        this.updateDynamicWidgets();
      }, 1000),
    );
  }

  async openDashboard() {
    await this.app.workspace.detachLeavesOfType("card-dashboard-view-v1");
    let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      leaf = this.app.workspace.getLeaf("tab");
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    }
    this.app.workspace.revealLeaf(leaf);
    if (leaf.view instanceof CardDashboardView) {
      leaf.view.renderDashboard();
    }
  }

  async saveSettings() {
    await this.saveData(this.settings);
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof CardDashboardView) {
        leaf.view.renderDashboard();
      }
    }
  }

  async importBannerImage(file) {
    const extension = file.name.split(".").pop() || "";
    if (!BANNER_IMAGE_EXTENSIONS.test(extension)) {
      throw new Error("Please choose a PNG, JPG, JPEG, WebP, or GIF image.");
    }

    const folder = this.app.vault.getAbstractFileByPath(BANNER_ASSET_FOLDER);
    if (!folder) {
      await this.app.vault.createFolder(BANNER_ASSET_FOLDER);
    } else if (!(folder instanceof TFolder)) {
      throw new Error(`“${BANNER_ASSET_FOLDER}” exists but is not a folder.`);
    }

    const safeName =
      file.name
        .replace(/[\\/:*?"<>|]/g, "-")
        .replace(/^\.+/, "")
        .trim() || `banner-${Date.now()}.${extension.toLowerCase()}`;
    const dotIndex = safeName.lastIndexOf(".");
    const stem = dotIndex > 0 ? safeName.slice(0, dotIndex) : safeName;
    const suffix = dotIndex > 0 ? safeName.slice(dotIndex) : "";
    let destination = normalizePath(`${BANNER_ASSET_FOLDER}/${safeName}`);
    let copyNumber = 2;
    while (this.app.vault.getAbstractFileByPath(destination)) {
      destination = normalizePath(
        `${BANNER_ASSET_FOLDER}/${stem}-${copyNumber}${suffix}`,
      );
      copyNumber += 1;
    }

    await this.app.vault.createBinary(destination, await file.arrayBuffer());
    return destination;
  }

  getDashboardBackgroundUrl() {
    if (this.settings.backgroundUrl) return this.settings.backgroundUrl;
    if (this.settings.backgroundPath) {
      const file = this.app.vault.getAbstractFileByPath(
        this.settings.backgroundPath,
      );
      if (file instanceof TFile) return this.app.vault.getResourcePath(file);
    }
    return "";
  }

  openSettings() {
    this.app.setting.open();
    this.app.setting.openTabById(this.manifest.id);
  }

  updateDynamicWidgets() {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof CardDashboardView) {
        leaf.view.updateDynamicWidgets();
      }
    }
  }

  togglePomodoro() {
    if (this.pomodoroRemaining <= 0) {
      this.pomodoroRemaining = this.getPomodoroDurationSeconds();
    }
    this.pomodoroRunning = !this.pomodoroRunning;
    this.updateDynamicWidgets();
  }

  resetPomodoro() {
    this.pomodoroRunning = false;
    this.pomodoroRemaining = this.getPomodoroDurationSeconds();
    this.updateDynamicWidgets();
  }

  getPomodoroDurationSeconds() {
    const minutes =
      this.pomodoroMode === "rest"
        ? this.settings.pomodoroBreakMinutes
        : this.settings.pomodoroMinutes;
    return (Number(minutes) || 1) * 60;
  }

  setPomodoroMode(mode) {
    if (!["focus", "rest"].includes(mode) || mode === this.pomodoroMode) return;
    this.pomodoroMode = mode;
    this.resetPomodoro();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof CardDashboardView) {
        leaf.view.renderDashboard();
      }
    }
  }
};

class CardDashboardSettings extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Card Dashboard" });

    containerEl.createEl("h3", { text: "Banner text" });

    new Setting(containerEl)
      .setName("Banner title")
      .addText((text) =>
        text
          .setValue(this.plugin.settings.title)
          .onChange(async (value) => {
            this.plugin.settings.title = value || DEFAULT_SETTINGS.title;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Banner subtitle")
      .addText((text) =>
        text
          .setValue(this.plugin.settings.subtitle)
          .onChange(async (value) => {
            this.plugin.settings.subtitle = value;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Text alignment")
      .addDropdown((menu) =>
        menu
          .addOption("left", "Left")
          .addOption("center", "Center")
          .addOption("right", "Right")
          .setValue(this.plugin.settings.bannerTextAlign)
          .onChange(async (value) => {
            this.plugin.settings.bannerTextAlign = value;
            await this.plugin.saveSettings();
          }),
      );

    const addBannerTypographySettings = (label, prefix) => {
      new Setting(containerEl)
        .setName(`${label} font`)
        .addDropdown((menu) =>
          menu
            .addOption("sans", "Clean sans")
            .addOption("serif", "Editorial serif")
            .addOption("rounded", "Soft rounded")
            .addOption("mono", "Monospace")
            .setValue(this.plugin.settings[`${prefix}Font`])
            .onChange(async (value) => {
              this.plugin.settings[`${prefix}Font`] = value;
              await this.plugin.saveSettings();
            }),
        )
        .addDropdown((menu) =>
          menu
            .addOption("normal", "Regular")
            .addOption("italic", "Italic")
            .addOption("uppercase", "Uppercase")
            .setValue(this.plugin.settings[`${prefix}Style`])
            .onChange(async (value) => {
              this.plugin.settings[`${prefix}Style`] = value;
              await this.plugin.saveSettings();
            }),
        );

      new Setting(containerEl)
        .setName(`${label} color`)
        .addColorPicker((picker) =>
          picker
            .setValue(this.plugin.settings[`${prefix}Color`])
            .onChange(async (value) => {
              this.plugin.settings[`${prefix}Color`] = value;
              await this.plugin.saveSettings();
            }),
        );

      const isTitle = prefix === "bannerTitle";
      new Setting(containerEl)
        .setName(`${label} size`)
        .addSlider((slider) =>
          slider
            .setLimits(isTitle ? 28 : 11, isTitle ? 72 : 28, 1)
            .setValue(Number(this.plugin.settings[`${prefix}Size`]))
            .setDynamicTooltip()
            .onChange(async (value) => {
              this.plugin.settings[`${prefix}Size`] = value;
              await this.plugin.saveSettings();
            }),
        );
    };

    addBannerTypographySettings("Title", "bannerTitle");
    addBannerTypographySettings("Subtitle", "bannerSubtitle");

    containerEl.createEl("h3", { text: "Banner image" });

    new Setting(containerEl)
      .setName("Local banner image")
      .setDesc(
        `Choose an image from anywhere on this device. A copy will be saved in “${BANNER_ASSET_FOLDER}” inside this vault.`,
      )
      .addText((text) =>
        text
          .setPlaceholder(`${BANNER_ASSET_FOLDER}/background.jpg`)
          .setValue(this.plugin.settings.backgroundPath)
          .setDisabled(true),
      )
      .addButton((button) =>
        button.setButtonText("Choose image").onClick(() => {
          const picker = document.createElement("input");
          picker.type = "file";
          picker.accept =
            ".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif";
          picker.addEventListener(
            "change",
            async () => {
              const file = picker.files?.[0];
              if (!file) return;
              try {
                this.plugin.settings.backgroundPath =
                  await this.plugin.importBannerImage(file);
                this.plugin.settings.backgroundUrl = "";
                await this.plugin.saveSettings();
                this.display();
                new Notice("Banner image copied into this vault.");
              } catch (error) {
                console.error("[Card Dashboard] Banner import failed", error);
                new Notice(
                  error instanceof Error
                    ? error.message
                    : "Could not import the banner image.",
                );
              }
            },
            { once: true },
          );
          picker.click();
        }),
      );

    new Setting(containerEl)
      .setName("Interface theme")
      .setDesc("Applies a coordinated color palette to the page, glass panels, buttons, and all six cards.")
      .addDropdown((menu) =>
        menu
          .addOption("frost", "Frost blue")
          .addOption("ocean", "Ocean teal")
          .addOption("lavender", "Lavender")
          .addOption("sunset", "Warm sunset")
          .addOption("sage", "Sage green")
          .setValue(this.plugin.settings.theme)
          .onChange(async (value) => {
            this.plugin.settings.theme = value;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Online banner image URL")
      .setDesc("Paste a direct https:// image URL, or generate a banner from Lorem Picsum.")
      .addText((text) =>
        text
          .setPlaceholder("https://example.com/wallpaper.jpg")
          .setValue(this.plugin.settings.backgroundUrl)
          .onChange(async (value) => {
            this.plugin.settings.backgroundUrl = value.trim();
            await this.plugin.saveSettings();
          }),
      )
      .addButton((button) =>
        button.setButtonText("Random photo").onClick(async () => {
          this.plugin.settings.backgroundUrl =
            `https://picsum.photos/seed/dashboard-${Date.now()}/1920/1200`;
          await this.plugin.saveSettings();
          this.display();
        }),
      )
      .addExtraButton((button) =>
        button
          .setIcon("rotate-ccw")
          .setTooltip("Use local banner image instead")
          .onClick(async () => {
            this.plugin.settings.backgroundUrl = "";
            await this.plugin.saveSettings();
            this.display();
          }),
      );

    new Setting(containerEl)
      .setName("Banner crop zoom")
      .setDesc("Zoom into the image before choosing its crop position. You can also edit this directly on the Banner.")
      .addSlider((slider) =>
        slider
          .setLimits(1, 3, 0.05)
          .setValue(Number(this.plugin.settings.bannerZoom))
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.bannerZoom = value;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Banner horizontal position")
      .setDesc("Move the visible image focus from left to right.")
      .addSlider((slider) =>
        slider
          .setLimits(0, 100, 1)
          .setValue(Number(this.plugin.settings.bannerPositionX))
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.bannerPositionX = value;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Banner vertical position")
      .setDesc("Move the visible image focus from top to bottom.")
      .addSlider((slider) =>
        slider
          .setLimits(0, 100, 1)
          .setValue(Number(this.plugin.settings.bannerPositionY))
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.bannerPositionY = value;
            await this.plugin.saveSettings();
          }),
      );

    containerEl.createEl("h3", { text: "Widgets" });
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: "Use Arrange widgets on the Dashboard to drag widgets and cycle through Small, Wide, and Large sizes.",
    });

    new Setting(containerEl)
      .setName("Clock style")
      .addDropdown((menu) =>
        menu
          .addOption("digital", "Digital")
          .addOption("analog", "Analog")
          .setValue(this.plugin.settings.clockStyle)
          .onChange(async (value) => {
            this.plugin.settings.clockStyle = value;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Focus duration")
      .setDesc("Default Pomodoro focus session length")
      .addDropdown((menu) =>
        menu
          .addOption("15", "15 minutes")
          .addOption("25", "25 minutes")
          .addOption("30", "30 minutes")
          .addOption("45", "45 minutes")
          .addOption("60", "60 minutes")
          .setValue(String(this.plugin.settings.pomodoroMinutes))
          .onChange(async (value) => {
            this.plugin.settings.pomodoroMinutes = Number(value);
            this.plugin.resetPomodoro();
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Rest duration")
      .setDesc("Default short break length")
      .addDropdown((menu) =>
        menu
          .addOption("3", "3 minutes")
          .addOption("5", "5 minutes")
          .addOption("10", "10 minutes")
          .addOption("15", "15 minutes")
          .setValue(String(this.plugin.settings.pomodoroBreakMinutes))
          .onChange(async (value) => {
            this.plugin.settings.pomodoroBreakMinutes = Number(value);
            if (this.plugin.pomodoroMode === "rest") {
              this.plugin.resetPomodoro();
            }
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Calendar note folder")
      .setDesc("Clicking a date creates or opens YYYY-MM-DD.md in this folder. Nested folders are supported.")
      .addText((text) =>
        text
          .setPlaceholder("Calendar")
          .setValue(this.plugin.settings.calendarNoteFolder)
          .onChange(async (value) => {
            this.plugin.settings.calendarNoteFolder = value.trim();
            await this.plugin.saveSettings();
          }),
      )
      .addButton((button) =>
        button.setButtonText("Choose folder").onClick(() => {
          new FolderPicker(this.app, async (folder) => {
            this.plugin.settings.calendarNoteFolder = folder.path;
            await this.plugin.saveSettings();
            this.display();
          }).open();
        }),
      );

    for (const id of DEFAULT_WIDGET_ORDER) {
      new Setting(containerEl)
        .setName(`Show ${WIDGET_LABELS[id]}`)
        .addToggle((toggle) =>
          toggle
            .setValue(this.plugin.settings.widgetVisibility[id] !== false)
            .onChange(async (value) => {
              this.plugin.settings.widgetVisibility[id] = value;
              await this.plugin.saveSettings();
            }),
        );
    }

    new Setting(containerEl)
      .setName("Reset widget layout")
      .setDesc("Restore the default widget order, sizes, and visibility.")
      .addButton((button) =>
        button.setButtonText("Reset layout").onClick(async () => {
          this.plugin.settings.widgetOrder = [...DEFAULT_WIDGET_ORDER];
          this.plugin.settings.widgetSizes = {
            ...DEFAULT_WIDGET_SIZES,
          };
          this.plugin.settings.widgetVisibility = {
            ...DEFAULT_WIDGET_VISIBILITY,
          };
          await this.plugin.saveSettings();
          this.display();
        }),
      );

    containerEl.createEl("h3", { text: "Card names" });
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: "The names below are suggestions only. Rename every navigation card to match your own workflow.",
    });

    for (const [action, , suggestedTitle] of CARD_DEFINITIONS) {
      new Setting(containerEl)
        .setName(suggestedTitle)
        .addText((text) =>
          text
            .setPlaceholder(suggestedTitle)
            .setValue(this.plugin.settings.cardTitles[action])
            .onChange(async (value) => {
              this.plugin.settings.cardTitles[action] =
                value.trim() || suggestedTitle;
              await this.plugin.saveSettings();
            }),
        )
        .addExtraButton((button) =>
          button
            .setIcon("rotate-ccw")
            .setTooltip("Restore suggested name")
            .onClick(async () => {
              this.plugin.settings.cardTitles[action] = suggestedTitle;
              await this.plugin.saveSettings();
              this.display();
            }),
        );
    }

    containerEl.createEl("h3", { text: "Card destinations" });
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: "Each card can open a note/folder or execute a command registered by an enabled plugin.",
    });

    for (const [action, , suggestedTitle] of CARD_DEFINITIONS) {
      const targetType =
        this.plugin.settings.cardTargetTypes[action] || "note";
      const destinationSetting = new Setting(containerEl)
        .setName(
          this.plugin.settings.cardTitles[action] || suggestedTitle,
        )
        .setDesc(
          targetType === "command"
            ? "Execute an Obsidian or plugin command"
            : "Open a folder’s newest note or one specific Markdown file",
        )
        .addDropdown((menu) =>
          menu
            .addOption("note", "Note or folder")
            .addOption("command", "Plugin command")
            .setValue(targetType)
            .onChange(async (value) => {
              this.plugin.settings.cardTargetTypes[action] = value;
              await this.plugin.saveSettings();
              this.display();
            }),
        );

      if (targetType === "command") {
        destinationSetting
          .addText((text) =>
            text
              .setPlaceholder("Choose a command")
              .setValue(this.plugin.settings.cardCommands[action])
              .onChange(async (value) => {
                this.plugin.settings.cardCommands[action] = value.trim();
                await this.plugin.saveSettings();
              }),
          )
          .addButton((button) =>
            button.setButtonText("Choose command").onClick(() => {
              new CommandPicker(this.app, async (command) => {
                this.plugin.settings.cardCommands[action] = command.id;
                await this.plugin.saveSettings();
                this.display();
              }).open();
            }),
          )
          .addExtraButton((button) =>
            button
              .setIcon("x")
              .setTooltip("Clear command")
              .onClick(async () => {
                this.plugin.settings.cardCommands[action] = "";
                await this.plugin.saveSettings();
                this.display();
              }),
          );
      } else {
        destinationSetting
          .addText((text) =>
            text
              .setPlaceholder(DEFAULT_CARD_TARGETS[action])
              .setValue(this.plugin.settings.cardTargets[action])
              .onChange(async (value) => {
                this.plugin.settings.cardTargets[action] =
                  value.trim() || DEFAULT_CARD_TARGETS[action];
                await this.plugin.saveSettings();
              }),
          )
          .addButton((button) =>
            button.setButtonText("Choose").onClick(() => {
              new DestinationPicker(this.app, async (destination) => {
                this.plugin.settings.cardTargets[action] = destination.path;
                await this.plugin.saveSettings();
                this.display();
              }).open();
            }),
          )
          .addExtraButton((button) =>
            button
              .setIcon("rotate-ccw")
              .setTooltip("Restore default destination")
              .onClick(async () => {
                this.plugin.settings.cardTargets[action] =
                  DEFAULT_CARD_TARGETS[action];
                await this.plugin.saveSettings();
                this.display();
              }),
          );
      }
    }

    containerEl.createEl("h3", { text: "Card background images" });
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: "Each card accepts a direct online image URL. “Random photo” chooses and remembers a new Picsum image.",
    });

    for (const [action, , title] of CARD_DEFINITIONS) {
      new Setting(containerEl)
        .setName(title)
        .addText((text) =>
          text
            .setPlaceholder(DEFAULT_CARD_IMAGES[action])
            .setValue(this.plugin.settings.cardImages[action])
            .onChange(async (value) => {
              this.plugin.settings.cardImages[action] =
                value.trim() || DEFAULT_CARD_IMAGES[action];
              await this.plugin.saveSettings();
            }),
        )
        .addButton((button) =>
          button.setButtonText("Random photo").onClick(async () => {
            this.plugin.settings.cardImages[action] =
              `https://picsum.photos/seed/${action}-${Date.now()}/900/560`;
            await this.plugin.saveSettings();
            this.display();
          }),
        )
        .addExtraButton((button) =>
          button
            .setIcon("rotate-ccw")
            .setTooltip("Restore default image")
            .onClick(async () => {
              this.plugin.settings.cardImages[action] =
                DEFAULT_CARD_IMAGES[action];
              await this.plugin.saveSettings();
              this.display();
            }),
        );
    }
  }
}

class CommandPicker extends FuzzySuggestModal {
  constructor(app, onSelect) {
    super(app);
    this.onSelect = onSelect;
    this.setPlaceholder("Search commands from enabled plugins");
  }

  getItems() {
    return this.app.commands
      .listCommands()
      .filter((command) => command.id !== "card-dashboard:open-card-dashboard")
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  getItemText(command) {
    return command.name;
  }

  onChooseItem(command) {
    void this.onSelect(command);
  }
}

class DestinationPicker extends FuzzySuggestModal {
  constructor(app, onSelect) {
    super(app);
    this.onSelect = onSelect;
    this.setPlaceholder("Search any nested folder or Markdown file");
  }

  getItems() {
    return this.app.vault
      .getAllLoadedFiles()
      .filter(
        (item) =>
          (item instanceof TFolder && item.path) ||
          (item instanceof TFile && item.extension === "md"),
      )
      .sort((a, b) => {
        if (a instanceof TFolder && b instanceof TFile) return -1;
        if (a instanceof TFile && b instanceof TFolder) return 1;
        return a.path.localeCompare(b.path);
      });
  }

  getItemText(item) {
    return item instanceof TFolder ? `📁 ${item.path}` : `📄 ${item.path}`;
  }

  onChooseItem(item) {
    void this.onSelect(item);
  }
}

class FolderPicker extends FuzzySuggestModal {
  constructor(app, onSelect) {
    super(app);
    this.onSelect = onSelect;
    this.setPlaceholder("Search folders at any depth");
  }

  getItems() {
    return this.app.vault
      .getAllLoadedFiles()
      .filter((item) => item instanceof TFolder && item.path)
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  getItemText(folder) {
    return `📁 ${folder.path}`;
  }

  onChooseItem(folder) {
    void this.onSelect(folder);
  }
}
