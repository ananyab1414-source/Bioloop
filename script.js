const STORAGE_KEY = "bioloop-data-v1";
const EMPTY_DATA_KEYS = ["bioloop_waste", "bioloop_products", "bioloop_orders"];
const SESSION_NAME_KEY = "bioloop-user-name";
const SESSION_ROLE_KEY = "bioloop-user-role";
const locationPickers = new Map();
let googleMapsLoaderPromise = null;
let leafletLoaderPromise = null;
const ROLE_CONFIG = {
  messWorker: { label: "Mess Worker", dashboard: "log-waste.html", pages: ["log-waste", "wallet"] },
  collector: { label: "Collector / Delivery Agent", dashboard: "collector.html", pages: ["collector"] },
  treatmentWorker: { label: "Treatment Plant Worker", dashboard: "bin-status.html", pages: ["bin-status", "impact"] },
  buyer: { label: "Buyer", dashboard: "marketplace.html", pages: ["marketplace"] },
};
const WASTE_TYPES = {
  "rice-roti": "Rice / roti",
  "dal-curry": "Dal / curry",
  "vegetable-peels": "Vegetable peels",
  mixed: "Mixed",
};
const STAGES = [
  "Started",
  "In process",
  "Ready to harvest",
  "Harvested",
];
const ENTRY_STAGES = {
  pickup_requested: "Pickup requested",
  collector_assigned: "Collector assigned",
  picked_up: "Picked up",
  at_centre: "At centre",
  with_larvae: "With larvae",
  harvested: "Harvested",
  sold: "Sold",
  legacy: "Earlier record — stage not recorded",
};
const menuToggle = document.querySelector(".menu-toggle");
const navigation = document.querySelector(".primary-navigation");
const main = document.querySelector("main[data-page]");
const pageNotice = document.querySelector(".page-notice");

function getCurrentUser() {
  try {
    const name = sessionStorage.getItem(SESSION_NAME_KEY);
    const role = sessionStorage.getItem(SESSION_ROLE_KEY);
    if (name && Object.prototype.hasOwnProperty.call(ROLE_CONFIG, role)) return { name, role };
    if (name || role) {
      sessionStorage.removeItem(SESSION_NAME_KEY);
      sessionStorage.removeItem(SESSION_ROLE_KEY);
    }
  } catch {
    return null;
  }
  return null;
}

const currentUser = getCurrentUser();
if (currentUser) document.body.classList.add("authenticated");
const requiredRole = main
  ? Object.keys(ROLE_CONFIG).find((role) => ROLE_CONFIG[role].pages.includes(main.dataset.page))
  : null;
const isAuthorizedPage = !main || Boolean(currentUser && requiredRole === currentUser.role);
const isHomePage = document.body.classList.contains("login-page")
  || window.location.pathname.endsWith("/")
  || window.location.pathname.toLowerCase().endsWith("/index.html");
const isRedirecting = Boolean((main && !isAuthorizedPage) || (isHomePage && currentUser));

if (main) {
  main.hidden = !isAuthorizedPage;
  if (!isAuthorizedPage) {
    window.location.replace(currentUser
      ? ROLE_CONFIG[currentUser.role].dashboard
      : "index.html");
  }
}
if (isHomePage && currentUser) {
  window.location.replace(ROLE_CONFIG[currentUser.role].dashboard);
}

function renderSessionNavigation() {
  if (!navigation) return;
  if (!currentUser) return;
  if (menuToggle) {
    const isDesktop = window.matchMedia("(min-width: 801px)").matches;
    menuToggle.setAttribute("aria-expanded", String(isDesktop));
    menuToggle.setAttribute("aria-label", isDesktop ? "Collapse sidebar" : "Open navigation");
    const label = menuToggle.querySelector(".menu-toggle-label");
    if (label) label.textContent = isDesktop ? "Collapse" : "Menu";
  }

  const config = ROLE_CONFIG[currentUser.role];
  const navIcons = {
    dashboard: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18m-5 5h2"/></svg>',
    impact: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4c-9 0-15 4-15 11a5 5 0 0 0 5 5c7 0 10-7 10-16Z"/><path d="M5 20c3-5 7-9 12-12"/></svg>',
    guide: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.3 1.7c-1.1 1-1.9 1.4-1.9 3m0 3h.01"/></svg>',
  };
  const links = [
    { href: config.dashboard, label: "Dashboard", icon: "dashboard" },
    ...(currentUser.role === "messWorker" ? [{ href: "wallet.html", label: "My Earnings", icon: "wallet" }] : []),
    ...(currentUser.role === "treatmentWorker" ? [{ href: "impact.html", label: "Impact", icon: "impact" }] : []),
    { href: "how-it-works.html", label: "How it works", icon: "guide" },
  ];
  const currentPage = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
  navigation.innerHTML = links.map(({ href, label, icon }) => {
    const hrefLower = href.toLowerCase();
    const isCurrent = currentPage === hrefLower || currentPage === hrefLower.replace(/\.html$/, "");
    return `<a href="${href}"${isCurrent ? ' aria-current="page"' : ""}><span class="nav-icon">${navIcons[icon]}</span><span class="nav-label">${label}</span></a>`;
  }).join("");

  const header = navigation.parentElement;
  if (!header || header.querySelector(".session-controls")) return;
  const controls = document.createElement("div");
  controls.className = "session-controls";
  const profile = document.createElement("div");
  profile.className = "profile-card";
  const avatar = document.createElement("span");
  avatar.className = "profile-avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = currentUser.name.trim().charAt(0).toUpperCase();
  const profileCopy = document.createElement("span");
  profileCopy.className = "profile-copy";
  const profileName = document.createElement("strong");
  profileName.textContent = currentUser.name;
  const profileRole = document.createElement("small");
  profileRole.textContent = config.label;
  profileCopy.append(profileName, profileRole);
  profile.append(avatar, profileCopy);
  const badge = document.createElement("span");
  badge.className = "session-badge";
  badge.textContent = `Logged in as: ${currentUser.name} (${config.label})`;
  const themeToggle = document.createElement("button");
  themeToggle.className = "small-button theme-toggle";
  themeToggle.type = "button";
  themeToggle.setAttribute("aria-pressed", "false");
  themeToggle.innerHTML = '<span aria-hidden="true">◐</span><span class="theme-label">Dark mode</span>';
  try {
    if (localStorage.getItem("bioloop-theme-v1") === "dark") {
      document.body.dataset.theme = "dark";
      themeToggle.setAttribute("aria-pressed", "true");
      themeToggle.querySelector(".theme-label").textContent = "Light mode";
    }
  } catch {
    // Theme switching remains available for this page when storage is disabled.
  }
  themeToggle.addEventListener("click", () => {
    const isDark = document.body.dataset.theme !== "dark";
    document.body.dataset.theme = isDark ? "dark" : "light";
    themeToggle.setAttribute("aria-pressed", String(isDark));
    themeToggle.querySelector(".theme-label").textContent = isDark ? "Light mode" : "Dark mode";
    try {
      localStorage.setItem("bioloop-theme-v1", isDark ? "dark" : "light");
    } catch {
      showNotice("Theme changed for this page, but could not be saved in browser storage.", true);
    }
  });
  const logout = document.createElement("button");
  logout.className = "small-button session-logout";
  logout.type = "button";
  logout.textContent = "Log Out";
  logout.addEventListener("click", () => {
    try {
      sessionStorage.removeItem(SESSION_NAME_KEY);
      sessionStorage.removeItem(SESSION_ROLE_KEY);
      window.location.replace("index.html");
    } catch {
      badge.textContent = "Could not log out. Browser session storage is unavailable.";
    }
  });
  const actions = document.createElement("div");
  actions.className = "session-actions";
  actions.append(createClearEntriesButton("small-button danger header-clear-button"), logout);
  controls.append(profile, badge, themeToggle, actions);
  header.append(controls);
}

function createClearEntriesButton(className) {
  const button = document.createElement("button");
  button.className = className;
  button.type = "button";
  button.textContent = "Clear All Entries";
  button.addEventListener("click", clearAllEntries);
  return button;
}

function renderFooterClearAction() {
  const footer = document.querySelector(".footer-inner");
  if (!footer || footer.querySelector(".footer-actions")) return;
  const actions = document.createElement("div");
  actions.className = "footer-actions";
  const status = document.createElement("span");
  status.className = "footer-clear-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  actions.append(createClearEntriesButton("small-button danger footer-clear-button"), status);
  footer.append(actions);
}

function showClearEntriesFeedback(message, isError = false) {
  if (pageNotice) {
    showNotice(message, isError);
    return;
  }
  const status = document.querySelector(".footer-clear-status");
  if (status) {
    status.textContent = message;
    status.dataset.error = String(isError);
  }
}

function clearAllEntries() {
  if (!window.confirm("Are you sure you want to remove all previous entries?")) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(freshData()));
    EMPTY_DATA_KEYS.forEach((key) => localStorage.setItem(key, "[]"));
  } catch {
    showClearEntriesFeedback("Could not clear saved entries. Browser storage is unavailable.", true);
    return;
  }
  if (main && isAuthorizedPage) renderPage();
  showClearEntriesFeedback("All saved entries cleared.");
}

if (!isRedirecting) {
  renderSessionNavigation();
  renderFooterClearAction();
}

const WALKTHROUGHS = {
  mess: {
    duration: 6500,
    initialStatus: "Draft",
    scene: `<div class="walkthrough-mini-top"><strong>Bio-Loop · Mess Worker</strong><span>Today · 09:00 AM</span></div>
      <article class="walkthrough-mini-card">
        <div class="walkthrough-mini-heading"><h3>Request a waste pickup</h3><span data-walkthrough-status>Draft</span></div>
        <label>Food waste weight</label>
        <div class="walkthrough-sim-input" data-target="weight"><span data-walkthrough-value data-empty="Enter weight">Enter weight</span><small>kg</small></div>
        <label>Pickup time</label>
        <div class="walkthrough-sim-input" data-target="time"><span data-walkthrough-value data-empty="Select time">Select time</span></div>
        <p class="walkthrough-mini-detail">Rice / roti · Kept separate</p>
        <button class="walkthrough-sim-button" type="button" data-target="submit">Submit Waste</button>
        <span class="walkthrough-result" data-target="confirmation" data-walkthrough-result hidden></span>
      </article>`,
    steps: [
      { at: 0, target: "weight", caption: "Enter the amount of food waste. This example uses 12.5 kg.", type: { target: "weight", text: "12.5 kg", startAt: 350, duration: 1050 } },
      { at: 2200, target: "time", caption: "Choose the pickup time. Here, it is 01:30 PM.", type: { target: "time", text: "01:30 PM", startAt: 2550, duration: 1050 } },
      { at: 4050, target: "submit", caption: "Review the details, then click Submit Waste." },
      { at: 4750, target: "confirmation", caption: "The waste request is submitted and confirmed.", click: "submit", status: "Submitted", result: "Pickup request confirmed" },
    ],
  },
  collector: {
    duration: 6500,
    initialStatus: "New request",
    scene: `<div class="walkthrough-mini-top"><strong>Pickup requests · Collector</strong><span>Today · 01:20 PM</span></div>
      <article class="walkthrough-mini-card" data-target="request">
        <div class="walkthrough-mini-heading"><h3>Hostel Mess A</h3><span data-walkthrough-status>New request</span></div>
        <p>Food waste · 12.5 kg</p>
        <p>Pickup: Campus Road · 01:30 PM</p>
        <button class="walkthrough-sim-button" type="button" data-target="accept">Accept Pickup</button>
        <button class="walkthrough-sim-button walkthrough-sim-button-secondary" type="button" data-target="deliver" hidden>Confirm Delivery</button>
        <span class="walkthrough-result" data-target="confirmation" data-walkthrough-result hidden></span>
      </article>`,
    steps: [
      { at: 0, target: "request", caption: "A new pickup request is waiting. Check its address and 01:30 PM pickup time." },
      { at: 1550, target: "accept", caption: "Click Accept Pickup to take the request." },
      { at: 2150, target: "accept", click: "accept", status: "Accepted", showDelivery: true, caption: "The pickup is accepted and ready to collect." },
      { at: 3450, target: "deliver", showDelivery: true, caption: "After collecting the waste, confirm delivery to the treatment centre." },
      { at: 4550, target: "deliver", click: "deliver", showDelivery: true, status: "Delivered at 02:15 PM", result: "Delivery confirmed · 02:15 PM", caption: "Delivery is confirmed at 02:15 PM." },
    ],
  },
  treatment: {
    duration: 7600,
    initialStatus: "Awaiting receipt",
    scene: `<div class="walkthrough-mini-top"><strong>Treatment plant · Intake</strong><span>Today · 01:30 PM</span></div>
      <article class="walkthrough-mini-card">
        <div class="walkthrough-mini-heading"><h3>Hostel Mess A · 12.5 kg</h3><span data-walkthrough-status>Awaiting receipt</span></div>
        <p>Pickup arrived at 01:30 PM</p>
        <button class="walkthrough-sim-button" type="button" data-target="receive">Confirm Waste Received</button>
        <label>Larvae batch name</label>
        <div class="walkthrough-sim-input" data-target="batch-name"><span data-walkthrough-value data-empty="Name this batch">Name this batch</span></div>
        <button class="walkthrough-sim-button walkthrough-sim-button-secondary" type="button" data-target="create-batch">Log Larvae Batch</button>
        <div class="walkthrough-output-row"><span>Compost / frass</span><strong data-walkthrough-output="compost">In process</strong></div>
        <div class="walkthrough-output-row"><span>Protein / larvae meal</span><strong data-walkthrough-output="protein">Approval pending</strong></div>
        <button class="walkthrough-sim-button walkthrough-sim-button-secondary" type="button" data-target="outputs">Record Harvest Outputs</button>
        <span class="walkthrough-result" data-target="confirmation" data-walkthrough-result hidden></span>
      </article>`,
    steps: [
      { at: 0, target: "receive", caption: "Check the delivered waste and confirm the received weight." },
      { at: 1250, target: "receive", click: "receive", status: "Waste received · 01:30 PM", caption: "Waste is received and ready to add to a batch." },
      { at: 2300, target: "batch-name", caption: "Enter a clear name for the new larvae batch.", type: { target: "batch-name", text: "Larvae Batch A", startAt: 2650, duration: 1250 } },
      { at: 4050, target: "create-batch", caption: "Click Log Larvae Batch to start processing." },
      { at: 4550, target: "create-batch", click: "create-batch", status: "Larvae Batch A · In process", caption: "The batch is logged and processing is underway." },
      { at: 5650, target: "outputs", caption: "Record the harvest outputs. Compost can be requested; larvae meal remains pending safety approval." },
      { at: 6500, target: "outputs", click: "outputs", status: "Compost ready · protein recorded", outputs: { compost: "Ready for requests", protein: "Pending approval" }, result: "Harvest recorded · protein pending approval", caption: "Harvest is recorded: compost is ready, and protein remains pending approval." },
    ],
  },
  buyer: {
    duration: 6200,
    initialStatus: "Products available",
    scene: `<div class="walkthrough-mini-top"><strong>Products · Buyer</strong><span>Today · 10:00 AM</span></div>
      <div class="walkthrough-product-grid">
        <article class="walkthrough-mini-card" data-target="compost">
          <div class="walkthrough-mini-heading"><h3>Compost / frass</h3><span class="walkthrough-available">Available</span></div>
          <p>8.0 kg available</p>
          <label>Quantity</label>
          <div class="walkthrough-sim-input" data-target="quantity"><span data-walkthrough-value data-empty="Choose quantity">Choose quantity</span><small>kg</small></div>
          <button class="walkthrough-sim-button" type="button" data-target="place-request">Place Request</button>
        </article>
        <article class="walkthrough-mini-card walkthrough-pending-product">
          <div class="walkthrough-mini-heading"><h3>Protein / larvae meal</h3><span>Pending approval</span></div>
          <p>Harvest projection · not available to request yet</p>
        </article>
      </div>
      <div class="walkthrough-buyer-status" data-walkthrough-status>Products available</div>
      <span class="walkthrough-result" data-target="confirmation" data-walkthrough-result hidden></span>`,
    steps: [
      { at: 0, target: "compost", caption: "Browse compost and protein products. Larvae meal is shown as pending approval." },
      { at: 1500, target: "quantity", caption: "Select a quantity of compost to request.", type: { target: "quantity", text: "2.0 kg", startAt: 1850, duration: 850 } },
      { at: 3200, target: "place-request", caption: "Click Place Request to send your compost request." },
      { at: 3900, target: "place-request", click: "place-request", status: "Request submitted · 10:15 AM", result: "Request sent · 10:15 AM", caption: "Your request is submitted at 10:15 AM. Track its status below." },
    ],
  },
};

function renderWalkthrough(player, config, elapsed) {
  const scene = player.querySelector("[data-walkthrough-scene]");
  const caption = player.querySelector("[data-walkthrough-caption]");
  const progress = player.querySelector("[data-walkthrough-progress]");
  const progressLabel = player.querySelector("[data-walkthrough-progress-label]");
  const steps = config.steps;
  const completedSteps = steps.filter((step) => step.at <= elapsed);
  const activeStep = completedSteps[completedSteps.length - 1] || steps[0];
  if (player.dataset.activeStep !== String(steps.indexOf(activeStep))) {
    caption.textContent = activeStep.caption;
    player.dataset.activeStep = String(steps.indexOf(activeStep));
  }

  let status = config.initialStatus;
  let result = "";
  let showDelivery = false;
  const outputs = {};
  for (const step of completedSteps) {
    if (step.status) status = step.status;
    if (step.result) result = step.result;
    if (step.showDelivery) showDelivery = true;
    if (step.outputs) Object.assign(outputs, step.outputs);
  }
  const statusTarget = scene.querySelector("[data-walkthrough-status]");
  if (statusTarget) statusTarget.textContent = status;
  const resultTarget = scene.querySelector("[data-walkthrough-result]");
  if (resultTarget) {
    resultTarget.hidden = !result;
    resultTarget.textContent = result;
  }
  const deliveryButton = scene.querySelector('[data-target="deliver"]');
  if (deliveryButton) deliveryButton.hidden = !showDelivery;
  scene.querySelectorAll("[data-walkthrough-output]").forEach((element) => {
    const output = outputs[element.dataset.walkthroughOutput];
    if (output) element.textContent = output;
  });

  for (const step of steps) {
    if (!step.type) continue;
    const target = scene.querySelector(`[data-target="${step.type.target}"]`);
    const value = target?.querySelector("[data-walkthrough-value]");
    if (!target || !value) continue;
    const typingElapsed = elapsed - step.type.startAt;
    const characterCount = Math.max(0, Math.min(
      step.type.text.length,
      Math.floor((typingElapsed / step.type.duration) * step.type.text.length),
    ));
    value.textContent = characterCount
      ? step.type.text.slice(0, characterCount)
      : value.dataset.empty || "";
    target.classList.toggle("is-typing", characterCount > 0 && characterCount < step.type.text.length);
    target.classList.toggle("is-filled", characterCount === step.type.text.length);
  }

  scene.querySelectorAll(".is-clicked").forEach((element) => element.classList.remove("is-clicked"));
  const clickedStep = [...completedSteps].reverse().find((step) =>
    step.click && elapsed < step.at + 450);
  if (clickedStep) {
    scene.querySelector(`[data-target="${clickedStep.click}"]`)?.classList.add("is-clicked");
  }

  const screen = player.querySelector(".walkthrough-screen");
  const cursor = player.querySelector(".walkthrough-cursor");
  const cursorTarget = activeStep.target ? scene.querySelector(`[data-target="${activeStep.target}"]`) : null;
  if (screen && cursor && cursorTarget && !cursorTarget.hidden) {
    const screenRect = screen.getBoundingClientRect();
    const targetRect = cursorTarget.getBoundingClientRect();
    cursor.style.left = `${targetRect.left - screenRect.left + targetRect.width / 2}px`;
    cursor.style.top = `${targetRect.top - screenRect.top + targetRect.height / 2}px`;
    cursor.classList.add("is-visible");
  } else if (cursor) {
    cursor.classList.remove("is-visible");
  }

  const percent = Math.min(100, Math.round((elapsed / config.duration) * 100));
  progress.value = percent;
  progressLabel.textContent = `${percent}%`;
}

function initializeWalkthrough(player) {
  const config = WALKTHROUGHS[player.dataset.walkthrough];
  if (!config) return;
  const scene = player.querySelector("[data-walkthrough-scene]");
  scene.innerHTML = config.scene;

  const playButton = player.querySelector('[data-walkthrough-action="play"]');
  const pauseButton = player.querySelector('[data-walkthrough-action="pause"]');
  const replayButton = player.querySelector('[data-walkthrough-action="replay"]');
  let elapsed = 0;
  let state = "idle";
  let frameId = 0;
  let lastFrame = 0;

  const updateControls = () => {
    playButton.disabled = state === "playing";
    pauseButton.disabled = state !== "playing";
    replayButton.disabled = false;
  };
  const updateFrame = (timestamp) => {
    if (state !== "playing") return;
    if (lastFrame) elapsed += timestamp - lastFrame;
    lastFrame = timestamp;
    elapsed = Math.min(elapsed, config.duration);
    renderWalkthrough(player, config, elapsed);
    if (elapsed >= config.duration) {
      state = "finished";
      updateControls();
      return;
    }
    frameId = window.requestAnimationFrame(updateFrame);
  };
  const start = () => {
    if (state === "playing") return;
    if (state === "finished") elapsed = 0;
    state = "playing";
    lastFrame = 0;
    renderWalkthrough(player, config, elapsed);
    updateControls();
    frameId = window.requestAnimationFrame(updateFrame);
  };
  const pause = () => {
    if (state !== "playing") return;
    window.cancelAnimationFrame(frameId);
    state = "paused";
    lastFrame = 0;
    updateControls();
  };
  const replay = () => {
    window.cancelAnimationFrame(frameId);
    elapsed = 0;
    state = "playing";
    lastFrame = 0;
    renderWalkthrough(player, config, elapsed);
    updateControls();
    frameId = window.requestAnimationFrame(updateFrame);
  };

  playButton.addEventListener("click", start);
  pauseButton.addEventListener("click", pause);
  replayButton.addEventListener("click", replay);
  player.closest("details")?.addEventListener("toggle", (event) => {
    if (!event.currentTarget.open) pause();
  });
  updateControls();
}

document.querySelectorAll(".video-walkthrough").forEach(initializeWalkthrough);

const freshData = () => ({
  entries: [],
  bins: [],
  smellReports: [],
  requests: [],
  interests: [],
  prices: { larvaeMeal: "", frass: "" },
  messShare: "",
  savedMessName: "",
  savedPickupAddress: "",
  savedPickupTime: "",
  savedPickupLocation: null,
  savedCollectorAddress: "",
  savedCollectorLocation: null,
  savedTreatmentAddress: "",
  savedTreatmentLocation: null,
  savedBuyerName: "",
  savedBuyerAddress: "",
  savedBuyerLocation: null,
});

function showNotice(message, isError = false) {
  if (!pageNotice) return;
  pageNotice.textContent = message;
  pageNotice.dataset.error = String(isError);
}

function readData() {
  let saved;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {
    showNotice("Browser storage is not available. Your changes cannot be saved.", true);
    return freshData();
  }
  if (!saved) return freshData();
  try {
    const data = JSON.parse(saved);
    if (
      !data ||
      !Array.isArray(data.entries) ||
      !Array.isArray(data.bins) ||
      !Array.isArray(data.smellReports) ||
      !Array.isArray(data.requests) ||
      !Array.isArray(data.interests)
    ) {
      throw new Error("Saved data has an unexpected format.");
    }
    const defaults = freshData();
    const prices = data.prices && typeof data.prices === "object" ? data.prices : {};
    const normalized = {
      ...defaults,
      ...data,
      prices: { ...defaults.prices, ...prices },
    };
    normalized.entries = data.entries.map((entry) => {
      if (entry.status) return entry;
      const batch = data.bins.find((item) => item.id === entry.binId);
      if (!batch) return { ...entry, status: "legacy" };
      const hasAcceptedSale = data.requests.some((request) =>
        request.binId === batch.id && request.status === "accepted");
      return {
        ...entry,
        status: hasAcceptedSale ? "sold" : Number(batch.stage) === 3 ? "harvested" : "with_larvae",
      };
    });
    return normalized;
  } catch {
    showNotice("Saved data could not be read. Reset it from Home to start again.", true);
    return freshData();
  }
}

function saveData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    showNotice("Browser storage is not available. Your changes were not saved.", true);
    return false;
  }
}

function makeId(prefix) {
  const suffix = window.crypto && typeof window.crypto.randomUUID === "function"
    ? window.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${suffix}`;
}

function todayISODate() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function formatKg(value) {
  const number = Number(value) || 0;
  return `${Number(number.toFixed(2))} kg`;
}

function formatMoney(value) {
  return `₹${Number(value).toFixed(2)}`;
}

function formatTime12Hour(value) {
  const text = String(value || "").trim();
  const time24 = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(text);
  if (time24) {
    const hours = Number(time24[1]);
    return `${String(hours % 12 || 12).padStart(2, "0")}:${time24[2]} ${hours < 12 ? "AM" : "PM"}`;
  }
  const time12 = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i.exec(text);
  if (time12) {
    return `${String(Number(time12[1])).padStart(2, "0")}:${time12[2]} ${time12[3].toUpperCase()}`;
  }
  return "Time not recorded";
}

function parseTime12Hour(value) {
  const match = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i.exec(String(value || "").trim());
  if (!match) return null;
  let hours = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") hours += 12;
  return `${String(hours).padStart(2, "0")}:${match[2]}`;
}

function validCoordinates(location) {
  if (!location) return null;
  if (
    location.lat === "" || location.lat === null || location.lat === undefined ||
    location.lng === "" || location.lng === null || location.lng === undefined
  ) {
    return null;
  }
  const lat = Number(location.lat);
  const lng = Number(location.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng }
    : null;
}

function extractLocation(record, prefix = "pickup") {
  if (!record) return { address: "", coordinates: null };
  const locationObj = record[`${prefix}Location`] || record.location;
  const address = String(record[`${prefix}Address`] || locationObj?.address || record.address || "").trim();
  const coordinates = validCoordinates(locationObj || {
    lat: record[`${prefix}Latitude`] ?? record.latitude,
    lng: record[`${prefix}Longitude`] ?? record.longitude,
  });
  return { address, coordinates };
}

function googleMapsUrl(address, location) {
  const coordinates = validCoordinates(location);
  if (coordinates) {
    return `https://www.google.com/maps/search/?api=1&query=${coordinates.lat},${coordinates.lng}`;
  }
  const text = String(address || "").trim();
  return text ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}` : "";
}

function mapLinkMarkup(address, location, label = "Open in Google Maps") {
  const url = googleMapsUrl(address, location);
  return url
    ? `<a class="pickup-map-link" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(label)} <span aria-hidden="true">↗</span></a>`
    : "";
}

function locationRecordMarkup(label, address, location, extraText = "") {
  const coordinates = validCoordinates(location);
  const cleanAddress = String(address || location?.address || "").trim();
  if (!cleanAddress && !coordinates) return "";
  const addressText = cleanAddress || `${coordinates.lat.toFixed(5)}, ${coordinates.lng.toFixed(5)}`;
  const link = mapLinkMarkup(cleanAddress, coordinates);
  return `<div class="location-record-row">
    <span>${label ? `${escapeHTML(label)}: ` : ""}${escapeHTML(addressText)}${extraText ? ` · ${escapeHTML(extraText)}` : ""}</span>
    ${link}
  </div>`;
}

function pickupMapUrl(entry) {
  const { address, coordinates } = extractLocation(entry, "pickup");
  return googleMapsUrl(address, coordinates);
}

function pickupMapLinkMarkup(entry) {
  const { address, coordinates } = extractLocation(entry, "pickup");
  return mapLinkMarkup(address, coordinates);
}

function getLocationPicker(key) {
  return locationPickers.get(key) || null;
}

function setPickupLocation(address, location, options = {}) {
  const picker = getLocationPicker("mess");
  if (!picker) return;
  if (!validCoordinates(location)) {
    picker.clear(options.message, options.error);
    return;
  }
  picker.setLocation(address, location, options);
}

function reverseGeocodeOSM(location, signal) {
  const query = new URLSearchParams({
    format: "jsonv2",
    lat: String(location.lat),
    lon: String(location.lng),
    "accept-language": navigator.language || "en",
  });
  return fetch(`https://nominatim.openstreetmap.org/reverse?${query}`, { signal })
    .then((response) => {
      if (!response.ok) throw new Error(`Address lookup failed (${response.status}).`);
      return response.json();
    })
    .then((result) => String(result.display_name || "").trim());
}

async function searchPlacesOSM(query, signal) {
  const lang = navigator.language || "en";
  const nominatimParams = new URLSearchParams({
    format: "jsonv2",
    q: query,
    limit: "5",
    addressdetails: "1",
    "accept-language": lang,
  });
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${nominatimParams}`, { signal });
    if (!response.ok) throw new Error(`Nominatim search failed (${response.status}).`);
    const items = await response.json();
    if (Array.isArray(items)) {
      return items.map((item) => ({
        label: String(item.display_name || "").trim(),
        lat: Number(item.lat),
        lng: Number(item.lon),
      })).filter((item) => item.label && validCoordinates(item));
    }
  } catch (error) {
    if (error.name === "AbortError") throw error;
    const photonParams = new URLSearchParams({ q: query, limit: "5", lang: lang.split("-")[0] });
    const fallbackResponse = await fetch(`https://photon.komoot.io/api/?${photonParams}`, { signal });
    if (!fallbackResponse.ok) throw error;
    const results = await fallbackResponse.json();
    return (results.features || []).map((feature) => {
      const properties = feature.properties || {};
      const street = [properties.housenumber, properties.street].filter(Boolean).join(" ");
      const label = [...new Set([properties.name, street, properties.postcode, properties.city || properties.locality, properties.state, properties.country].filter(Boolean))].join(", ");
      return {
        label,
        lat: Number(feature.geometry?.coordinates?.[1]),
        lng: Number(feature.geometry?.coordinates?.[0]),
      };
    }).filter((item) => item.label && validCoordinates(item));
  }
  return [];
}

function initializeTimePicker() {
  const input = document.querySelector("#pickup-time");
  const openButton = document.querySelector("#pickup-time-open");
  const picker = document.querySelector("#pickup-time-picker");
  const dial = document.querySelector("#pickup-time-dial");
  if (!input || !openButton || !picker || !dial) return;

  const parsed = input.value ? /^(\d{2}):(\d{2}) (AM|PM)$/.exec(formatTime12Hour(input.value)) : null;
  const state = {
    hour: parsed ? Number(parsed[1]) : null,
    minute: parsed ? Number(parsed[2]) : null,
    period: parsed ? parsed[3] : "AM",
    part: parsed ? "minute" : "hour",
  };
  const writeValue = () => {
    if (state.hour === null || state.minute === null) return;
    input.value = `${String(state.hour).padStart(2, "0")}:${String(state.minute).padStart(2, "0")} ${state.period}`;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const setPart = (part) => {
    state.part = part;
    picker.querySelectorAll("[data-time-part]").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.timePart === part);
    });
    dial.setAttribute("aria-label", `Choose ${part}`);
    const values = part === "hour"
      ? Array.from({ length: 12 }, (_, index) => index + 1)
      : Array.from({ length: 12 }, (_, index) => index * 5);
    const selected = part === "hour" ? state.hour : state.minute;
    dial.innerHTML = values.map((value, index) => {
      const angle = (index / values.length) * Math.PI * 2 - Math.PI / 2;
      const radius = 42;
      const label = part === "minute" ? String(value).padStart(2, "0") : String(value);
      const selectedValue = part === "hour" ? value === selected : value === selected;
      return `<button type="button" class="time-dial-option" style="left:${50 + Math.cos(angle) * radius}%;top:${50 + Math.sin(angle) * radius}%" data-value="${value}" aria-pressed="${selectedValue}">${label}</button>`;
    }).join("");
    picker.querySelector('[data-time-part="hour"]').textContent = state.hour === null ? "--" : String(state.hour).padStart(2, "0");
    picker.querySelector('[data-time-part="minute"]').textContent = state.minute === null ? "--" : String(state.minute).padStart(2, "0");
    picker.querySelector("[data-time-period]").textContent = state.period;
    picker.querySelectorAll("[data-period]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.period === state.period));
    });
  };
  const close = () => {
    picker.hidden = true;
    openButton.setAttribute("aria-expanded", "false");
  };
  const open = () => {
    const value = input.value ? /^(\d{2}):(\d{2}) (AM|PM)$/.exec(formatTime12Hour(input.value)) : null;
    if (value) {
      state.hour = Number(value[1]);
      state.minute = Number(value[2]);
      state.period = value[3];
      state.part = "minute";
    }
    setPart(state.part);
    picker.hidden = false;
    openButton.setAttribute("aria-expanded", "true");
  };
  const applyNow = () => {
    const now = new Date();
    const hours = now.getHours();
    state.hour = hours % 12 || 12;
    const roundedMinutes = Math.round(now.getMinutes() / 5) * 5;
    state.minute = roundedMinutes % 60;
    if (roundedMinutes === 60) state.hour = (state.hour % 12) + 1;
    state.period = (hours + (roundedMinutes === 60 ? 1 : 0)) % 24 < 12 ? "AM" : "PM";
    writeValue();
    setPart("minute");
    close();
  };

  openButton.addEventListener("click", () => picker.hidden ? open() : close());
  input.addEventListener("click", open);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      open();
    }
  });
  picker.querySelectorAll("[data-time-part]").forEach((button) => {
    button.addEventListener("click", () => setPart(button.dataset.timePart));
  });
  picker.querySelectorAll("[data-period]").forEach((button) => {
    button.addEventListener("click", () => {
      state.period = button.dataset.period;
      writeValue();
      setPart(state.part);
    });
  });
  dial.addEventListener("click", (event) => {
    const button = event.target.closest("[data-value]");
    if (!button) return;
    const value = Number(button.dataset.value);
    if (state.part === "hour") {
      state.hour = value;
      setPart("minute");
    } else {
      state.minute = value;
      writeValue();
      setPart("minute");
    }
  });
  picker.querySelector("[data-time-now]").addEventListener("click", applyNow);
  picker.querySelector("[data-time-done]").addEventListener("click", () => {
    if (state.hour === null || state.minute === null) {
      state.hour = 12;
      state.minute = 0;
    }
    writeValue();
    close();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!picker.hidden && !picker.contains(event.target) && !openButton.contains(event.target) && event.target !== input) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !picker.hidden) {
      close();
      openButton.focus();
    }
  });
}

function loadExternalScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Map service could not be loaded."));
    document.head.append(script);
  });
}

function ensureGoogleMapsApi(key) {
  if (window.google?.maps) return Promise.resolve();
  if (!googleMapsLoaderPromise) {
    googleMapsLoaderPromise = loadExternalScript(
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places`,
    ).catch((error) => {
      googleMapsLoaderPromise = null;
      throw error;
    });
  }
  return googleMapsLoaderPromise;
}

function ensureLeafletLibrary() {
  if (window.L) return Promise.resolve();
  if (!leafletLoaderPromise) {
    leafletLoaderPromise = (async () => {
      if (!document.querySelector('link[href*="leaflet.css"]')) {
        const leafletCSS = document.createElement("link");
        leafletCSS.rel = "stylesheet";
        leafletCSS.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
        document.head.append(leafletCSS);
      }
      await loadExternalScript("https://unpkg.com/leaflet@1.9.4/dist/leaflet.js");
      if (!window.L) throw new Error("Leaflet did not initialize.");
    })().catch((error) => {
      leafletLoaderPromise = null;
      throw error;
    });
  }
  return leafletLoaderPromise;
}

function createLocationPicker(root) {
  const addressInput = root.querySelector("[data-location-input]");
  const mapElement = root.querySelector("[data-location-map]");
  const gpsButton = root.querySelector("[data-location-gps]");
  const suggestions = root.querySelector("[data-location-suggestions]");
  const latitudeInput = root.querySelector("[data-location-lat]");
  const longitudeInput = root.querySelector("[data-location-lng]");
  const status = root.querySelector("[data-location-status]");
  const attribution = root.querySelector("[data-location-attribution]");
  if (!addressInput || !mapElement || !gpsButton || !suggestions) return null;

  let selection = null;
  let pendingLocation = null;
  let mapController = null;
  let searchTimer = 0;
  let searchController = null;
  let leafletMap = null;
  let leafletMarker = null;
  let googleMap = null;
  let googleMarker = null;
  let googleGeocoder = null;
  let lastSearchAt = 0;
  let lastReverseAt = 0;
  let reverseRequestId = 0;
  let reverseController = null;
  const defaultCenter = { lat: 18.5204, lng: 73.8567 };

  const setAddressStatus = (message, isError = false, force = false) => {
    if (status && (force || !selection)) {
      status.textContent = message;
      status.dataset.error = String(isError);
    }
  };

  const applySelection = (address, location, options = {}) => {
    const coordinates = validCoordinates(location);
    if (!coordinates) {
      selection = null;
      if (options.clearPending !== false) pendingLocation = null;
      if (latitudeInput) latitudeInput.value = "";
      if (longitudeInput) longitudeInput.value = "";
      if (status) {
        status.textContent = options.message || "Choose a search result or pin a location on the map";
        status.dataset.error = String(Boolean(options.error));
      }
      mapController?.clear();
      return;
    }
    const readableAddress = String(address || addressInput.value || "").trim();
    selection = { ...coordinates, address: readableAddress };
    pendingLocation = selection;
    if (readableAddress) addressInput.value = readableAddress;
    if (latitudeInput) latitudeInput.value = String(coordinates.lat);
    if (longitudeInput) longitudeInput.value = String(coordinates.lng);
    if (status) {
      status.textContent = `${coordinates.lat.toFixed(5)}, ${coordinates.lng.toFixed(5)}`;
      status.dataset.error = "false";
    }
    mapController?.setLocation(coordinates, options.pan !== false);
    if (options.pan !== false) refreshMapSize(150);
  };

  const showSuggestions = (results) => {
    suggestions.innerHTML = results.length
      ? results.map((item, index) => `<button class="location-suggestion" type="button" role="option" data-location-index="${index}">${escapeHTML(item.label)}</button>`).join("")
      : '<p class="location-suggestion">No matching places found.</p>';
    suggestions.hidden = false;
    suggestions._results = results;
  };
  const hideSuggestions = () => {
    suggestions.hidden = true;
  };

  const selectLocation = (coordinates, label = "") => {
    const point = validCoordinates(coordinates);
    if (!point) return;
    reverseRequestId += 1;
    reverseController?.abort();
    hideSuggestions();
    applySelection(label || addressInput.value, point);
  };

  const reverseAndSelect = (coordinates) => {
    const point = validCoordinates(coordinates);
    if (!point) return;
    const requestId = ++reverseRequestId;
    reverseController?.abort();
    applySelection(addressInput.value, point, { message: "Finding street address…" });
    if (googleGeocoder) {
      googleGeocoder.geocode({ location: point }, (results, geocodeStatus) => {
        if (requestId !== reverseRequestId) return;
        const label = geocodeStatus === "OK" && results?.[0] ? results[0].formatted_address : addressInput.value;
        applySelection(label, point);
        if (!label) setAddressStatus("Pinned location selected. Add a readable address.", true, true);
      });
      return;
    }
    const delay = Math.max(0, 1100 - (Date.now() - lastReverseAt));
    Promise.resolve().then(async () => {
      if (delay) await new Promise((resolve) => window.setTimeout(resolve, delay));
      if (requestId !== reverseRequestId) return "";
      lastReverseAt = Date.now();
      reverseController = new AbortController();
      return reverseGeocodeOSM(point, reverseController.signal);
    })
      .then((label) => {
        if (requestId !== reverseRequestId) return;
        applySelection(label || addressInput.value, point);
        if (!label) setAddressStatus("Pinned location selected. Add a readable address.", true, true);
      })
      .catch((error) => {
        if (requestId !== reverseRequestId || error.name === "AbortError") return;
        applySelection(addressInput.value, point);
        setAddressStatus(`${error.message} Enter the address manually if needed.`, true, true);
      });
  };

  const showPendingLocation = () => {
    const location = validCoordinates(selection || pendingLocation);
    if (location) {
      const label = selection?.address || pendingLocation?.address || addressInput.value;
      applySelection(label, location, { pan: true });
    }
  };

  let resizeRefreshTimer = 0;
  const refreshMapSize = (delay = 150) => {
    window.clearTimeout(resizeRefreshTimer);
    resizeRefreshTimer = window.setTimeout(() => {
      const rect = mapElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const activePoint = validCoordinates(selection || pendingLocation);
      if (leafletMap) {
        leafletMap.invalidateSize(true);
        if (activePoint) {
          leafletMap.setView([activePoint.lat, activePoint.lng], Math.max(leafletMap.getZoom() || 16, 16), { animate: false });
        }
      }
      if (googleMap && window.google?.maps?.event) {
        window.google.maps.event.trigger(googleMap, "resize");
        if (activePoint) {
          googleMap.setCenter(new window.google.maps.LatLng(activePoint.lat, activePoint.lng));
          googleMap.setZoom(Math.max(googleMap.getZoom() || 16, 16));
        } else {
          googleMap.setCenter(defaultCenter);
        }
      }
    }, delay);
  };

  const initializeGoogle = () => {
    if (!window.google?.maps) throw new Error("Google Maps API is unavailable.");
    if (attribution) attribution.innerHTML = "Map data © Google";
    const initial = validCoordinates(selection || pendingLocation);
    googleGeocoder = new google.maps.Geocoder();
    googleMap = new google.maps.Map(mapElement, {
      center: initial || defaultCenter,
      zoom: initial ? 16 : 11,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      clickableIcons: false,
    });
    googleMarker = new google.maps.Marker({ map: googleMap, position: initial || null, draggable: true });
    googleMap.addListener("click", (event) => reverseAndSelect({ lat: event.latLng.lat(), lng: event.latLng.lng() }));
    googleMarker.addListener("dragend", (event) => reverseAndSelect({ lat: event.latLng.lat(), lng: event.latLng.lng() }));
    if (window.google.maps.places?.Autocomplete) {
      const autocomplete = new google.maps.places.Autocomplete(addressInput, {
        fields: ["formatted_address", "geometry", "name"],
      });
      autocomplete.addListener("place_changed", () => {
        const place = autocomplete.getPlace();
        if (!place.geometry?.location) {
          setAddressStatus("Choose a suggested address to place the pin.", true, true);
          return;
        }
        const label = place.formatted_address || place.name || addressInput.value;
        selectLocation({ lat: place.geometry.location.lat(), lng: place.geometry.location.lng() }, label);
      });
    }
    mapController = {
      setLocation: (point, pan) => {
        const position = new google.maps.LatLng(point.lat, point.lng);
        googleMarker.setMap(googleMap);
        googleMarker.setPosition(position);
        if (pan) {
          googleMap.setCenter(position);
          googleMap.setZoom(Math.max(googleMap.getZoom() || 5, 16));
        }
      },
      clear: () => googleMarker.setMap(null),
      invalidateSize: () => refreshMapSize(150),
    };
    if (initial) googleMarker.setMap(googleMap);
    showPendingLocation();
    refreshMapSize(150);
  };

  const initializeLeaflet = async () => {
    await ensureLeafletLibrary();
    if (attribution) {
      attribution.innerHTML = 'Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>';
    }
    const initial = validCoordinates(selection || pendingLocation);
    leafletMap = L.map(mapElement, { scrollWheelZoom: false }).setView(
      [initial ? initial.lat : defaultCenter.lat, initial ? initial.lng : defaultCenter.lng],
      initial ? 16 : 11,
    );
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(leafletMap);

    const bindMarker = () => {
      if (!leafletMarker || leafletMarker.bioLoopDragBound) return;
      leafletMarker.bioLoopDragBound = true;
      leafletMarker.on("dragend", (event) => reverseAndSelect(event.target.getLatLng()));
    };

    if (initial) {
      leafletMarker = L.marker([initial.lat, initial.lng], { draggable: true }).addTo(leafletMap);
      bindMarker();
    }
    leafletMap.on("click", (event) => {
      if (!leafletMarker) leafletMarker = L.marker(event.latlng, { draggable: true }).addTo(leafletMap);
      else leafletMarker.setLatLng(event.latlng);
      bindMarker();
      reverseAndSelect(event.latlng);
    });
    mapController = {
      setLocation: (point, pan) => {
        if (!leafletMarker) {
          leafletMarker = L.marker([point.lat, point.lng], { draggable: true }).addTo(leafletMap);
          bindMarker();
        } else {
          leafletMarker.setLatLng([point.lat, point.lng]);
        }
        if (pan) leafletMap.setView([point.lat, point.lng], Math.max(leafletMap.getZoom() || 16, 16));
      },
      clear: () => {
        if (leafletMarker) {
          leafletMap.removeLayer(leafletMarker);
          leafletMarker = null;
        }
      },
      invalidateSize: () => refreshMapSize(150),
    };
    showPendingLocation();
    refreshMapSize(150);
  };

  const key = String(
    window.BIOLOOP_GOOGLE_MAPS_API_KEY ||
    document.querySelector('meta[name="google-maps-api-key"]')?.content ||
    "",
  ).trim();
  const mapReady = key
    ? ensureGoogleMapsApi(key)
      .then(initializeGoogle)
      .catch((error) => {
        setAddressStatus(`${error.message} Loading OpenStreetMap fallback.`, true, true);
        return initializeLeaflet();
      })
    : initializeLeaflet();
  Promise.resolve(mapReady).catch((error) => {
    setAddressStatus(`${error.message} Check your internet connection and reload the map.`, true, true);
    mapElement.setAttribute("aria-label", "Map failed to load. Check your internet connection and reload.");
  });

  addressInput.addEventListener("input", () => {
    reverseRequestId += 1;
    reverseController?.abort();
    if (googleMap) {
      applySelection("", null, { message: "Choose an address suggestion or pin a location on the map" });
      return;
    }
    applySelection("", null, { message: "Searching for places…", error: false });
    window.clearTimeout(searchTimer);
    if (searchController) searchController.abort();
    const query = addressInput.value.trim();
    if (query.length < 3) {
      hideSuggestions();
      setAddressStatus("Search at least 3 characters, or pin a location on the map");
      return;
    }
    searchTimer = window.setTimeout(async () => {
      const delay = Math.max(0, 1100 - (Date.now() - lastSearchAt));
      if (delay) await new Promise((resolve) => window.setTimeout(resolve, delay));
      searchController = new AbortController();
      lastSearchAt = Date.now();
      try {
        const mapped = await searchPlacesOSM(query, searchController.signal);
        showSuggestions(mapped);
        setAddressStatus(mapped.length ? "Choose a suggestion to set the map pin" : "No matching places found");
      } catch (error) {
        if (error.name !== "AbortError") {
          hideSuggestions();
          setAddressStatus(`${error.message} You can still select a map pin or use GPS.`, true);
        }
      }
    }, 450);
  });

  addressInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !suggestions.hidden && suggestions._results?.length) {
      event.preventDefault();
      const first = suggestions._results[0];
      if (first) selectLocation(first, first.label);
    }
  });

  suggestions.addEventListener("click", (event) => {
    const button = event.target.closest("[data-location-index]");
    if (!button) return;
    const result = suggestions._results?.[Number(button.dataset.locationIndex)];
    if (result) selectLocation(result, result.label);
  });

  document.addEventListener("pointerdown", (event) => {
    if (!suggestions.contains(event.target) && event.target !== addressInput) hideSuggestions();
  });

  const setGpsButtonLabel = (text, disabled) => {
    gpsButton.disabled = disabled;
    const labelEl = gpsButton.querySelector(".gps-label");
    if (labelEl) labelEl.textContent = text;
    else gpsButton.textContent = text;
  };

  gpsButton.addEventListener("click", () => {
    if (!navigator.geolocation) {
      setAddressStatus("Location services are not available in this browser.", true, true);
      return;
    }
    const labelEl = gpsButton.querySelector(".gps-label");
    const originalLabel = labelEl ? labelEl.textContent : "Use Current Location";
    setGpsButtonLabel("Finding location…", true);
    setAddressStatus("Waiting for location permission…", false, true);
    navigator.geolocation.getCurrentPosition((position) => {
      const point = { lat: position.coords.latitude, lng: position.coords.longitude };
      if (leafletMap) leafletMap.setView([point.lat, point.lng], 17);
      if (googleMap) googleMap.setCenter(point);
      reverseAndSelect(point);
      setGpsButtonLabel(originalLabel, false);
    }, (error) => {
      const message = error.code === error.PERMISSION_DENIED
        ? "Location permission was denied. Allow location access or pin a place on the map."
        : error.code === error.TIMEOUT
          ? "Location request timed out. Try again or pin a place on the map."
          : "Could not determine your location. Try again or pin a place on the map.";
      setAddressStatus(message, true, true);
      setGpsButtonLabel(originalLabel, false);
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  });

  if (typeof ResizeObserver === "function") {
    let lastWidth = 0;
    let lastHeight = 0;
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0 && (width !== lastWidth || height !== lastHeight)) {
          lastWidth = width;
          lastHeight = height;
          refreshMapSize(150);
        }
      }
    });
    resizeObserver.observe(mapElement);
  }

  if (typeof IntersectionObserver === "function") {
    const visibilityObserver = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        refreshMapSize(150);
      }
    }, { threshold: 0.05 });
    visibilityObserver.observe(mapElement);
  }

  return {
    getSelection: () => {
      const coords = validCoordinates(selection || {
        lat: latitudeInput?.value,
        lng: longitudeInput?.value,
      });
      const address = addressInput.value.trim();
      return coords && address ? { ...coords, address } : null;
    },
    getAddressText: () => addressInput.value.trim(),
    setLocation: (address, location, options = {}) => applySelection(address, location, options),
    clear: (message = "", isError = false) => applySelection("", null, { message, error: isError }),
    focus: () => addressInput.focus(),
    invalidateSize: () => refreshMapSize(150),
  };
}

function refreshAllLocationMaps() {
  locationPickers.forEach((picker) => picker.invalidateSize?.());
}

function initializeLocationPickers() {
  document.querySelectorAll("[data-location-picker]").forEach((root) => {
    const key = root.dataset.locationPicker;
    if (!key || locationPickers.has(key)) return;
    const controller = createLocationPicker(root);
    if (controller) locationPickers.set(key, controller);
  });
  refreshAllLocationMaps();
}

function formatTimestamp(value) {
  if (!value) return "Time not recorded";
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (dateOnly) {
    const calendarDate = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
    return Number.isNaN(calendarDate.getTime()) ? "Time not recorded" : calendarDate.toLocaleDateString();
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time not recorded";
  const dateLabel = date.toLocaleDateString();
  const time = formatTime12Hour(`${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`);
  return `${dateLabel} · ${time}`;
}

function entryActivityTimestamp(entry) {
  return entry.deliveredAt || entry.pickedUpAt || entry.collectorAssignedAt ||
    entry.pickupRequestedAt || entry.date;
}

function settingNumber(value) {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function binForEntry(data, entry) {
  return data.bins.find((bin) => bin.id === entry.binId);
}

function entryStage(data, entry) {
  if (entry.status === "legacy") return ENTRY_STAGES.legacy;
  const batch = binForEntry(data, entry);
  if (batch) {
    if (data.requests.some((request) => request.binId === batch.id && request.status === "accepted")) {
      return ENTRY_STAGES.sold;
    }
    if (Number(batch.stage) === 3) return ENTRY_STAGES.harvested;
  }
  return ENTRY_STAGES[entry.status] || ENTRY_STAGES.legacy;
}

function effectiveEntryWeight(entry) {
  return settingNumber(entry.receivedKg) ?? Number(entry.kg);
}

function readingsForBatch(batch) {
  return Array.isArray(batch.dailyLogs) ? batch.dailyLogs : [];
}

function batchMetrics(data, batch) {
  const entries = data.entries.filter((entry) => entry.binId === batch.id);
  const wasteIn = entries.reduce((sum, entry) => sum + effectiveEntryWeight(entry), 0);
  const endDate = String(batch.harvestedAt || todayISODate()).slice(0, 10);
  const startTime = batch.startDate ? Date.parse(`${batch.startDate}T00:00:00Z`) : NaN;
  const endTime = Date.parse(`${endDate}T00:00:00Z`);
  const processingDays = Number.isFinite(startTime) && Number.isFinite(endTime) && endTime >= startTime
    ? Math.floor((endTime - startTime) / 86400000)
    : null;
  const smellRatings = readingsForBatch(batch)
    .map((reading) => Number(reading.smellRating))
    .filter((rating) => Number.isFinite(rating) && rating >= 1 && rating <= 5);
  const averageSmell = smellRatings.length
    ? smellRatings.reduce((sum, rating) => sum + rating, 0) / smellRatings.length
    : null;
  const harvested = Number(batch.stage) === 3;
  const residueKg = settingNumber(batch.residueKg);
  const frassKg = settingNumber(batch.frassKg);
  const mealKg = settingNumber(batch.mealKg);
  const wasteReduction = harvested && wasteIn > 0 && residueKg !== null && frassKg !== null
    ? ((wasteIn - residueKg - frassKg) / wasteIn) * 100
    : null;
  const larvaeYield = harvested && wasteIn > 0 && mealKg !== null
    ? (mealKg / wasteIn) * 100
    : null;
  return { entries, wasteIn, processingDays, averageSmell, wasteReduction, larvaeYield };
}

function acceptedSaleEarnings(request) {
  if (request.status !== "accepted") return null;
  const quantity = settingNumber(request.kg);
  const price = settingNumber(request.salePrice);
  const share = settingNumber(request.messShare);
  if (quantity === null || quantity < 0 || price === null || price < 0 ||
    share === null || share < 0 || share > 100) return null;
  return quantity * price * (share / 100);
}

function batchSalesTotal(data, batchId) {
  return data.requests
    .filter((request) => request.binId === batchId)
    .reduce((sum, request) => sum + (acceptedSaleEarnings(request) ?? 0), 0);
}

function entryEarnings(data, entry) {
  const batch = binForEntry(data, entry);
  const hasPricedAcceptedSale = batch && data.requests.some((request) =>
    request.binId === batch.id && acceptedSaleEarnings(request) !== null);
  if (!batch || !hasPricedAcceptedSale) return null;
  const batchEntries = data.entries.filter((item) => item.binId === batch.id);
  const batchWeight = batchEntries.reduce((sum, item) => sum + effectiveEntryWeight(item), 0);
  if (batchWeight <= 0) return null;
  return batchSalesTotal(data, batch.id) * effectiveEntryWeight(entry) / batchWeight;
}

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function projectedMealValue(data, batch) {
  const mealKg = settingNumber(batch.mealKg);
  const price = settingNumber(data.prices.larvaeMeal);
  const share = settingNumber(data.messShare);
  if (mealKg === null || price === null || share === null || share < 0 || share > 100) return null;
  return mealKg * price * (share / 100);
}

function resetWasteForm() {
  const form = document.querySelector("#waste-form");
  if (!form) return;
  const messName = document.querySelector("#mess-name").value;
  const pickupAddress = document.querySelector("#pickup-address").value;
  const pickupTime = document.querySelector("#pickup-time").value;
  const pickupLocation = getLocationPicker("mess")?.getSelection() || null;
  form.reset();
  document.querySelector("#entry-id").value = "";
  document.querySelector("#waste-date").value = todayISODate();
  document.querySelector("#mess-name").value = messName;
  document.querySelector("#pickup-address").value = pickupAddress;
  document.querySelector("#pickup-time").value = pickupTime;
  setPickupLocation(pickupLocation?.address || pickupAddress, pickupLocation, { pan: false });
  document.querySelector("#waste-kg").value = "1";
  document.querySelector("#waste-submit").textContent = "Request pickup";
  updateWastePreview();
}

function prefillRoleLocationPicker(key, savedAddress, savedLocation) {
  const picker = getLocationPicker(key);
  if (!picker) return;
  if (picker.getSelection() || picker.getAddressText()) return;
  const coordinates = validCoordinates(savedLocation);
  if (coordinates) {
    picker.setLocation(savedAddress || savedLocation?.address || "", coordinates, { pan: true });
  } else if (savedAddress) {
    const input = document.querySelector(`[data-location-picker="${key}"] [data-location-input]`);
    if (input) input.value = savedAddress;
  }
}

function renderLogWaste(data) {
  const dateInput = document.querySelector("#waste-date");
  const entryId = document.querySelector("#entry-id");
  if (dateInput && !entryId?.value) dateInput.value = todayISODate();
  const messInput = document.querySelector("#mess-name");
  if (messInput && !messInput.value) messInput.value = data.savedMessName || "";
  if (!entryId?.value) {
    prefillRoleLocationPicker("mess", data.savedPickupAddress, data.savedPickupLocation);
  }
  const timeInput = document.querySelector("#pickup-time");
  if (timeInput && !timeInput.value && data.savedPickupTime) {
    const formattedTime = formatTime12Hour(data.savedPickupTime);
    if (parseTime12Hour(formattedTime)) timeInput.value = formattedTime;
  }
  renderWorkerEntries(data);
}

function renderWorkerEntries(data) {
  const target = document.querySelector("#worker-entry-list");
  if (!target) return;
  const messName = data.savedMessName;
  const entries = data.entries
    .filter((entry) => !messName || entry.messName === messName)
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  if (!entries.length) {
    target.innerHTML = '<p class="empty-state">No entries yet. Waste requests for this mess will appear here.</p>';
    return;
  }
  target.innerHTML = entries.map((entry) => {
    const earned = entryEarnings(data, entry);
    const pickupLoc = extractLocation(entry, "pickup");
    const collectionLoc = extractLocation(entry, "collection");
    return `<article class="earning-entry">
      <div class="earning-entry-info">
        <strong>${escapeHTML(WASTE_TYPES[entry.type] || entry.type)} · ${formatKg(entry.kg)}</strong>
        <span>${escapeHTML(entry.date)} · ${escapeHTML(entry.messName)}</span>
        <span>Request logged: ${escapeHTML(formatTimestamp(entry.pickupRequestedAt || entry.date))}</span>
        <span>Status: ${escapeHTML(entryStage(data, entry))}</span>
        ${locationRecordMarkup("Pickup", pickupLoc.address, pickupLoc.coordinates, entry.pickupTime ? formatTime12Hour(entry.pickupTime) : "")}
        ${locationRecordMarkup("Collection point", collectionLoc.address, collectionLoc.coordinates)}
        <span>Money earned: ${earned === null ? "Earnings pending" : formatMoney(earned)}</span>
      </div>
    </article>`;
  }).join("");
}

function renderCollectorQueue(data) {
  const target = document.querySelector("#collector-list");
  if (!target) return;
  const entries = data.entries.filter((entry) =>
    ["pickup_requested", "collector_assigned", "picked_up"].includes(entry.status));
  if (!entries.length) {
    target.innerHTML = '<p class="empty-state">No entries yet. Pickup requests needing action will appear here.</p>';
    return;
  }
  target.innerHTML = entries.map((entry) => {
    const pickupLoc = extractLocation(entry, "pickup");
    const collectionLoc = extractLocation(entry, "collection");
    const fallbackDropoff = collectionLoc.address || collectionLoc.coordinates
      ? collectionLoc
      : { address: data.savedCollectorAddress, coordinates: validCoordinates(data.savedCollectorLocation) };
    const action = entry.status === "pickup_requested"
      ? `<button class="button button-primary" type="button" data-action="assign-collector" data-id="${escapeHTML(entry.id)}">Accept</button>`
      : entry.status === "collector_assigned"
        ? `<button class="button button-primary" type="button" data-action="mark-picked-up" data-id="${escapeHTML(entry.id)}">Picked up</button>`
        : `<button class="button button-primary" type="button" data-action="mark-delivered" data-id="${escapeHTML(entry.id)}">Delivered to centre</button>`;
    return `<article class="request-item">
      <div class="request-item-header"><strong>${escapeHTML(entry.messName)}</strong><span class="request-status">${escapeHTML(entryStage(data, entry))}</span></div>
      <p>${escapeHTML(WASTE_TYPES[entry.type] || entry.type)} · ${formatKg(entry.kg)}</p>
      ${locationRecordMarkup("Pickup", pickupLoc.address || "Address not recorded", pickupLoc.coordinates, formatTime12Hour(entry.pickupTime))}
      ${locationRecordMarkup("Drop-off point", fallbackDropoff.address, fallbackDropoff.coordinates)}
      <p>Request logged: ${escapeHTML(formatTimestamp(entry.pickupRequestedAt || entry.date))}</p>
      ${action}
    </article>`;
  }).join("");
}

function renderCollectorActivity(data) {
  const target = document.querySelector("#collector-recent-list");
  if (!target) return;
  const entries = [...data.entries]
    .sort((a, b) => (Date.parse(entryActivityTimestamp(b)) || 0) - (Date.parse(entryActivityTimestamp(a)) || 0))
    .slice(0, 10);
  if (!entries.length) {
    target.innerHTML = '<p class="empty-state">No entries yet. Pickup updates will appear here.</p>';
    return;
  }
  target.innerHTML = entries.map((entry) => {
    const pickupLoc = extractLocation(entry, "pickup");
    const collectionLoc = extractLocation(entry, "collection");
    return `<article class="activity-item">
    <div><strong>${escapeHTML(entry.messName)}</strong><span>${escapeHTML(WASTE_TYPES[entry.type] || entry.type)} · ${formatKg(entry.kg)}</span>${locationRecordMarkup("Pickup", pickupLoc.address, pickupLoc.coordinates, entry.pickupTime ? formatTime12Hour(entry.pickupTime) : "")}${locationRecordMarkup("Drop-off point", collectionLoc.address, collectionLoc.coordinates)}</div>
    <div><strong>${escapeHTML(entryStage(data, entry))}</strong><span>${escapeHTML(formatTimestamp(entryActivityTimestamp(entry)))}</span></div>
  </article>`;
  }).join("");
}

function renderCentreIntake(data) {
  const target = document.querySelector("#centre-intake-list");
  if (!target) return;
  const incoming = data.entries.filter((entry) => entry.status === "at_centre");
  const batches = data.bins.filter((batch) => Number(batch.stage) < 3);
  if (!incoming.length) {
    target.innerHTML = '<p class="empty-state">No entries yet. Delivered waste waiting for confirmation will appear here.</p>';
    return;
  }
  target.innerHTML = incoming.map((entry) => {
    const pickupLoc = extractLocation(entry, "pickup");
    const collectionLoc = extractLocation(entry, "collection");
    const batchOptions = batches.map((batch) =>
      `<option value="${escapeHTML(batch.id)}">${escapeHTML(batch.name)}</option>`).join("");
    return `<article class="request-item">
      <div class="request-item-header"><strong>${escapeHTML(entry.messName)}</strong><span class="request-status">At centre</span></div>
      <p>${escapeHTML(WASTE_TYPES[entry.type] || entry.type)} · sent ${formatKg(entry.kg)}</p>
      ${locationRecordMarkup("Pickup", pickupLoc.address, pickupLoc.coordinates, entry.pickupTime ? formatTime12Hour(entry.pickupTime) : "")}
      ${locationRecordMarkup("Collection point", collectionLoc.address, collectionLoc.coordinates)}
      <p>Delivered: ${escapeHTML(formatTimestamp(entry.deliveredAt || entry.date))}</p>
      <form class="centre-receive-form" data-form="receive-waste" data-entry-id="${escapeHTML(entry.id)}">
        <div class="field"><label for="received-${escapeHTML(entry.id)}">Weight received (kg)</label><input id="received-${escapeHTML(entry.id)}" name="receivedKg" type="number" min="0.1" max="${Number(entry.kg)}" step="any" inputmode="decimal" required></div>
        <div class="field"><label for="batch-${escapeHTML(entry.id)}">Add to larvae batch</label><select id="batch-${escapeHTML(entry.id)}" name="binId" required ${batches.length ? "" : "disabled"}><option value="">${batches.length ? "Choose a batch" : "Create a batch first"}</option>${batchOptions}</select></div>
        <button class="button button-primary" type="submit" ${batches.length ? "" : "disabled"}>Confirm and add</button>
      </form>
    </article>`;
  }).join("");
}

function renderBinList(data) {
  const target = document.querySelector("#bin-list");
  if (!target) return;
  const startDate = document.querySelector("#batch-start-date");
  if (startDate) {
    startDate.max = todayISODate();
    if (!startDate.value) startDate.value = todayISODate();
  }
  if (!data.bins.length) {
    target.innerHTML = '<p class="empty-state">No entries yet. Add a batch, then add the waste entries used.</p>';
  } else {
    target.innerHTML = data.bins.map((batch) => {
      const stage = Math.max(0, Math.min(Number(batch.stage) || 0, 3));
      const { entries, wasteIn, processingDays, averageSmell, wasteReduction, larvaeYield } = batchMetrics(data, batch);
      const treatment = batch.treated === true ? "Treated" : batch.treated === false ? "Untreated" : "Not recorded";
      const facilityLoc = extractLocation(batch, "facility");
      const facilityMarkup = locationRecordMarkup("Facility location", facilityLoc.address, facilityLoc.coordinates);
      const batchDetails = batch.startDate && typeof batch.treated === "boolean"
        ? `<p class="batch-details">Started: ${escapeHTML(batch.startDate)} · ${treatment}</p>`
        : `<form class="batch-details-form" data-form="batch-details" data-bin-id="${escapeHTML(batch.id)}">
          <h4>Record batch details</h4>
          <div class="field"><label for="batch-date-${escapeHTML(batch.id)}">Start date</label><input id="batch-date-${escapeHTML(batch.id)}" name="startDate" type="date" value="${escapeHTML(batch.startDate || "")}" max="${todayISODate()}" required></div>
          <fieldset class="choice-group">
            <legend>Was this batch treated?</legend>
            <div class="yes-no-options">
              <label class="yes-no-option"><input type="radio" name="treated" value="yes" ${batch.treated === true ? "checked" : ""} required><span>Treated</span></label>
              <label class="yes-no-option"><input type="radio" name="treated" value="no" ${batch.treated === false ? "checked" : ""}><span>Untreated</span></label>
            </div>
          </fieldset>
          <button class="button button-secondary" type="submit">Save batch details</button>
        </form>`;
      const entryMarkup = entries.length
        ? `<div class="batch-waste-list">${entries.map((entry) => {
          const pickupLoc = extractLocation(entry, "pickup");
          return `<div class="batch-waste-entry"><p>${escapeHTML(entry.date)} · ${escapeHTML(entry.messName)} · ${escapeHTML(WASTE_TYPES[entry.type] || entry.type)} · ${formatKg(effectiveEntryWeight(entry))} · Requested ${escapeHTML(formatTimestamp(entry.pickupRequestedAt || entry.date))}</p>${locationRecordMarkup("Pickup", pickupLoc.address, pickupLoc.coordinates, entry.pickupTime ? formatTime12Hour(entry.pickupTime) : "")}</div>`;
        }).join("")}</div>`
        : '<p class="empty-state">No waste entries used yet.</p>';
      const advance = stage < 2
        ? `<button class="button button-primary" type="button" data-action="advance-bin" data-id="${escapeHTML(batch.id)}" ${entries.length ? "" : "disabled"}>Move to ${escapeHTML(STAGES[stage + 1])}</button>`
        : "";
      const dailyLog = stage < 3 ? `<form class="daily-log-form" data-form="daily-log" data-bin-id="${escapeHTML(batch.id)}">
        <h4>Daily check</h4>
        <div class="daily-log-fields">
          <div class="field"><label for="daily-date-${escapeHTML(batch.id)}">Date</label><input id="daily-date-${escapeHTML(batch.id)}" name="date" type="date" value="${todayISODate()}" max="${todayISODate()}" required></div>
          <div class="field"><label for="temperature-${escapeHTML(batch.id)}">Temperature (°C)</label><input id="temperature-${escapeHTML(batch.id)}" name="temperatureC" type="number" step="any" inputmode="decimal" required></div>
          <div class="field"><label for="moisture-${escapeHTML(batch.id)}">Moisture (%)</label><input id="moisture-${escapeHTML(batch.id)}" name="moisturePct" type="number" min="0" max="100" step="any" inputmode="decimal" required></div>
          <div class="field"><label for="smell-rating-${escapeHTML(batch.id)}">Smell rating (1 to 5)</label><select id="smell-rating-${escapeHTML(batch.id)}" name="smellRating" required><option value="">Choose rating</option><option value="1">1 — Low</option><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5 — High</option></select></div>
        </div>
        <button class="button button-secondary" type="submit">Save daily check</button>
      </form>` : "";
      const dailyReadings = readingsForBatch(batch);
      const dailyLogList = dailyReadings.length
        ? `<div class="daily-log-list">${[...dailyReadings].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).map((reading) => `<p><strong>${escapeHTML(reading.date)}</strong>${reading.loggedAt ? ` · Logged ${escapeHTML(formatTimestamp(reading.loggedAt))}` : ""} · ${escapeHTML(reading.temperatureC)} °C · ${escapeHTML(reading.moisturePct)}% moisture · smell ${escapeHTML(reading.smellRating)}/5</p>`).join("")}</div>`
        : '<p class="muted-copy">No daily checks saved yet.</p>';
      const harvest = stage === 2 ? `<form class="harvest-form" data-form="harvest-bin" data-bin-id="${escapeHTML(batch.id)}">
        <h4>Record harvest</h4>
        <div class="field"><label for="meal-${escapeHTML(batch.id)}">Larvae weight (kg)</label><input id="meal-${escapeHTML(batch.id)}" name="mealKg" type="number" min="0" step="any" inputmode="decimal" required></div>
        <div class="field"><label for="frass-${escapeHTML(batch.id)}">Frass weight (kg)</label><input id="frass-${escapeHTML(batch.id)}" name="frassKg" type="number" min="0" step="any" inputmode="decimal" required></div>
        <div class="field"><label for="residue-${escapeHTML(batch.id)}">Leftover residue (kg)</label><input id="residue-${escapeHTML(batch.id)}" name="residueKg" type="number" min="0" step="any" inputmode="decimal" required></div>
        <button class="button button-primary" type="submit">Save harvest</button>
      </form>` : "";
      const residueForm = stage === 3 && settingNumber(batch.residueKg) === null
        ? `<form class="residue-form" data-form="record-residue" data-bin-id="${escapeHTML(batch.id)}">
          <div class="field"><label for="residue-${escapeHTML(batch.id)}">Leftover residue (kg)</label><input id="residue-${escapeHTML(batch.id)}" name="residueKg" type="number" min="0" step="any" inputmode="decimal" required></div>
          <button class="button button-secondary" type="submit">Save residue</button>
        </form>`
        : "";
      const projection = stage === 3
        ? `<p class="projected-value">Projected, approval pending: ${projectedMealValue(data, batch) === null ? "Enter the price and mess share below to see an estimate." : `${formatMoney(projectedMealValue(data, batch))} (sample estimate)`}</p>`
        : "";
      const metrics = `<div class="batch-metrics">
        <p><span>Processing days</span><strong>${processingDays === null ? "Not recorded" : `${processingDays} days`}</strong></p>
        <p><span>Average smell rating</span><strong>${averageSmell === null ? "Not recorded" : `${averageSmell.toFixed(1)} / 5`}</strong></p>
        <p><span>Waste reduction</span><strong>${wasteReduction === null ? "Not recorded" : `${wasteReduction.toFixed(1)}%`}</strong></p>
        <p><span>Larvae yield</span><strong>${larvaeYield === null ? "Not recorded" : `${larvaeYield.toFixed(1)}%`}</strong></p>
      </div>`;
      const harvestedWeight = (value) => settingNumber(value) === null ? "Not recorded" : formatKg(value);
      const harvestSummary = stage === 3
        ? `<p>Harvest: larvae ${harvestedWeight(batch.mealKg)} · frass ${harvestedWeight(batch.frassKg)} · residue ${harvestedWeight(batch.residueKg)}</p><p>Harvest recorded: ${escapeHTML(formatTimestamp(batch.harvestedAt))}</p>${projection}`
        : "";
      const stages = STAGES.map((label, index) => `<span class="${index <= stage ? "is-complete" : ""}">${escapeHTML(label)}</span>`).join("");
      return `<article class="bin-card batch-card">
        <div class="bin-card-header"><div><h3>${escapeHTML(batch.name)}</h3><p>${entries.length} waste entr${entries.length === 1 ? "y" : "ies"} used · ${formatKg(wasteIn)} total</p></div><span class="stage-badge">${escapeHTML(STAGES[stage])}</span></div>
        ${batchDetails}
        ${facilityMarkup}
        <div class="stage-track" aria-label="Batch stages">${stages}</div>
        <section class="batch-section"><h4>Waste entries used</h4>${entryMarkup}</section>
        ${advance}
        ${stage < 3 || dailyReadings.length ? `<section class="batch-section">${stage < 3 ? dailyLog : "<h4>Daily checks</h4>"}${dailyLogList}</section>` : ""}
        ${harvest}
        ${residueForm}
        ${harvestSummary}
        ${metrics}
      </article>`;
    }).join("");
  }
  renderBatchComparison(data);
}

function renderBatchComparison(data) {
  const target = document.querySelector("#batch-comparison");
  if (!target) return;
  const harvested = data.bins.filter((batch) => Number(batch.stage) === 3);
  const treated = harvested.filter((batch) => batch.treated === true);
  const untreated = harvested.filter((batch) => batch.treated === false);
  if (!treated.length && !untreated.length) {
    target.innerHTML = '<p class="empty-state">No entries yet. Harvest treated and untreated batches to compare results.</p>';
    return;
  }
  const groups = [
    { title: "Treated", batches: treated },
    { title: "Untreated", batches: untreated },
  ];
  const measures = [
    { label: "Processing days", value: (batch) => batchMetrics(data, batch).processingDays, format: (value) => `${value.toFixed(1)} days` },
    { label: "Average smell rating", value: (batch) => batchMetrics(data, batch).averageSmell, format: (value) => `${value.toFixed(1)} / 5` },
    { label: "Waste reduction", value: (batch) => batchMetrics(data, batch).wasteReduction, format: (value) => `${value.toFixed(1)}%` },
    { label: "Larvae yield", value: (batch) => batchMetrics(data, batch).larvaeYield, format: (value) => `${value.toFixed(1)}%` },
  ];
  target.innerHTML = `<div class="table-wrap batch-comparison-table"><table class="data-table">
    <thead><tr><th>Measure</th>${groups.map((group) => `<th>${group.title} (${group.batches.length})</th>`).join("")}</tr></thead>
    <tbody>${measures.map((measure) => `<tr><th>${measure.label}</th>${groups.map((group) => {
      const values = group.batches.map(measure.value).filter((value) => value !== null);
      const result = average(values);
      const recordedCount = group.batches.length
        ? `<small>${values.length} of ${group.batches.length} batches with data</small>`
        : "";
      return `<td>${result === null ? "Not recorded" : measure.format(result)}${recordedCount}</td>`;
    }).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

function renderWallet(data) {
  const target = document.querySelector("#earnings-entries");
  if (!target) return;
  const entries = data.entries
    .filter((entry) => !data.savedMessName || entry.messName === data.savedMessName)
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const earnings = entries.map((entry) => entryEarnings(data, entry));
  const recordedEarnings = earnings.filter((amount) => amount !== null);
  document.querySelector("#earnings-total").textContent = recordedEarnings.length
    ? formatMoney(recordedEarnings.reduce((sum, amount) => sum + amount, 0))
    : entries.length ? "Earnings pending" : "No earnings yet";
  if (!entries.length) {
    target.innerHTML = '<p class="empty-state">No entries yet. <a href="log-waste.html">Add today\'s waste</a>.</p>';
    return;
  }
  target.innerHTML = entries.map((entry) => {
    const batch = binForEntry(data, entry);
    const earned = entryEarnings(data, entry);
    const editable = entry.status === "pickup_requested" && !batch;
    const pickupLoc = extractLocation(entry, "pickup");
    const collectionLoc = extractLocation(entry, "collection");
    return `<article class="earning-entry">
      <div class="earning-entry-info">
        <strong>${escapeHTML(WASTE_TYPES[entry.type] || entry.type)} · ${formatKg(entry.kg)}</strong>
        <span>${escapeHTML(entry.date)} · ${escapeHTML(entry.messName)}</span>
        <span>Request logged: ${escapeHTML(formatTimestamp(entry.pickupRequestedAt || entry.date))}</span>
        ${locationRecordMarkup("Pickup", pickupLoc.address, pickupLoc.coordinates, entry.pickupTime ? formatTime12Hour(entry.pickupTime) : "")}
        ${locationRecordMarkup("Collection point", collectionLoc.address, collectionLoc.coordinates)}
        <span>Batch stage: ${escapeHTML(entryStage(data, entry))}</span>
        <span>Money earned: ${earned === null ? "Earnings pending" : formatMoney(earned)}</span>
      </div>
      <div class="earning-entry-actions">
        ${editable ? `<button class="small-button" type="button" data-action="edit-entry" data-id="${escapeHTML(entry.id)}">Edit</button>
        <button class="small-button danger" type="button" data-action="delete-entry" data-id="${escapeHTML(entry.id)}">Delete</button>` : ""}
      </div>
    </article>`;
  }).join("");
}

function frassAvailable(data, bin) {
  const acceptedKg = data.requests
    .filter((request) => request.binId === bin.id && request.status === "accepted")
    .reduce((sum, request) => sum + Number(request.kg), 0);
  return Math.max(0, Number(bin.frassKg || 0) - acceptedKg);
}

function renderBuyerProducts(data) {
  const target = document.querySelector("#buyer-products");
  if (!target) return;
  const user = getCurrentUser();
  if (!user || user.role !== "buyer") return;
  const projection = document.querySelector("#meal-projection");
  const harvested = data.bins.filter((batch) => Number(batch.stage) === 3);
  const mealPrice = settingNumber(data.prices.larvaeMeal);
  const messShare = settingNumber(data.messShare);
  const mealWeights = harvested.map((batch) => settingNumber(batch.mealKg));
  if (!harvested.length) {
    projection.textContent = "No harvested larvae meal recorded.";
  } else if (mealWeights.some((weight) => weight === null) || mealPrice === null || messShare === null) {
    projection.textContent = "Projected, approval pending. No estimate until harvest weights, price, and mess share are recorded.";
  } else {
    const projectedValue = mealWeights.reduce((sum, weight) => sum + weight, 0) * mealPrice * (messShare / 100);
    projection.textContent = `Projected, approval pending: ${formatMoney(projectedValue)} (sample estimate). Not available for sale until feed-safety approval.`;
  }
  if (!harvested.length) {
    target.innerHTML = '<p class="empty-state">No entries yet. Products appear after the centre records a harvest.</p>';
  } else {
    target.innerHTML = harvested.map((batch) => {
      const available = frassAvailable(data, batch);
      const facilityLoc = extractLocation(batch, "facility");
      return `<article class="product-card">
        <div class="product-card-header"><div><p class="eyebrow">${escapeHTML(batch.name)}</p><h2>Frass fertiliser</h2></div><span class="stage-badge">Available</span></div>
        <p>${formatKg(available)} available</p>
        ${locationRecordMarkup("Pickup facility", facilityLoc.address, facilityLoc.coordinates)}
        <form class="product-form" data-form="buyer-request" data-bin-id="${escapeHTML(batch.id)}">
          <div class="field"><label for="buyer-contact-${escapeHTML(batch.id)}">Contact</label><input id="buyer-contact-${escapeHTML(batch.id)}" name="contact" maxlength="120" required></div>
          <div class="field"><label for="frass-request-${escapeHTML(batch.id)}">Quantity (kg)</label><input id="frass-request-${escapeHTML(batch.id)}" name="kg" type="number" min="${available > 0 ? Math.min(0.01, available) : 0.01}" max="${available}" step="any" inputmode="decimal" required ${available > 0 ? "" : "disabled"}></div>
          <button class="button button-primary" type="submit" ${available > 0 ? "" : "disabled"}>Place request</button>
        </form>
        <section class="approval-product"><h3>Larvae meal</h3><p>${formatKg(batch.mealKg)} recorded at harvest</p><p class="approval-note">Projected, approval pending. Not available for sale until feed-safety approval.</p></section>
      </article>`;
    }).join("");
  }

  const requestsTarget = document.querySelector("#buyer-requests");
  if (!requestsTarget) return;
  const ownRequests = data.requests.filter((request) => request.name === user.name);
  requestsTarget.innerHTML = ownRequests.length
    ? ownRequests.map((request) => {
      const batch = data.bins.find((item) => item.id === request.binId);
      const deliveryLoc = extractLocation(request, "delivery");
      const facilityLoc = extractLocation(batch, "facility");
      return `<article class="request-item"><div class="request-item-header"><strong>${escapeHTML(batch?.name || "Batch")} · ${escapeHTML(request.type || "frass")}</strong><span class="request-status">${escapeHTML(request.status)}</span></div>
        <p>${formatKg(request.kg)} · Requested: ${escapeHTML(formatTimestamp(request.createdAt))}</p>
        ${locationRecordMarkup("Your delivery point", deliveryLoc.address, deliveryLoc.coordinates)}
        ${locationRecordMarkup("Pickup facility", facilityLoc.address, facilityLoc.coordinates)}
        ${request.respondedAt ? `<p>Updated: ${escapeHTML(formatTimestamp(request.respondedAt))}</p>` : ""}</article>`;
    }).join("")
    : '<p class="empty-state">No entries yet. Your product requests will appear here.</p>';
}

function renderSaleRequests(data) {
  const target = document.querySelector("#centre-sale-request-list");
  if (!target) return;
  document.querySelector("#larvae-price").value = data.prices.larvaeMeal ?? "";
  document.querySelector("#frass-price").value = data.prices.frass ?? "";
  document.querySelector("#mess-share").value = data.messShare ?? "";
  if (!data.requests.length) {
    target.innerHTML = '<p class="empty-state">No entries yet. Buyer requests will appear here.</p>';
    return;
  }
  target.innerHTML = [...data.requests].reverse().map((request) => {
    const batch = data.bins.find((item) => item.id === request.binId);
    const price = settingNumber(data.prices[request.type === "larvaeMeal" ? "larvaeMeal" : "frass"]);
    const share = settingNumber(data.messShare);
    const canAccept = request.type !== "larvaeMeal" && price !== null && share !== null && share >= 0 && share <= 100;
    const controls = request.status === "pending"
      ? `<div class="action-row"><button class="button button-primary" type="button" data-action="accept-request" data-id="${escapeHTML(request.id)}" ${canAccept ? "" : "disabled"}>Accept request</button><button class="button button-secondary" type="button" data-action="decline-request" data-id="${escapeHTML(request.id)}">Decline request</button></div>${canAccept ? "" : '<p class="muted-copy">Enter a frass price and mess share before accepting.</p>'}`
      : "";
    const earnings = acceptedSaleEarnings(request);
    const saleSummary = request.status === "accepted"
      ? earnings === null
        ? "<p>Price not recorded. This accepted request is not included in earnings.</p>"
        : `<p>Accepted sale: ${formatKg(request.kg)} × ${formatMoney(request.salePrice)} · mess share ${escapeHTML(request.messShare)}% = ${formatMoney(earnings)}</p>`
      : "";
    const deliveryLoc = extractLocation(request, "delivery");
    const facilityLoc = extractLocation(batch, "facility");
    return `<article class="request-item">
      <div class="request-item-header"><strong>${escapeHTML(request.name)} · ${escapeHTML(batch?.name || "Batch")}</strong><span class="request-status">${escapeHTML(request.status)}</span></div>
      <p>${escapeHTML(request.type || "frass")} · ${formatKg(request.kg)} · Contact: ${escapeHTML(request.contact)}</p>
      ${locationRecordMarkup("Buyer location", deliveryLoc.address, deliveryLoc.coordinates)}
      ${locationRecordMarkup("Facility", facilityLoc.address, facilityLoc.coordinates)}
      <p>Requested: ${escapeHTML(formatTimestamp(request.createdAt))}${request.respondedAt ? ` · Updated: ${escapeHTML(formatTimestamp(request.respondedAt))}` : ""}</p>
      ${saleSummary}${controls}
    </article>`;
  }).join("");
}

function renderImpact(data) {
  const logged = data.entries.reduce((sum, entry) => sum + Number(entry.kg), 0);
  const harvestedBins = data.bins.filter((bin) => Number(bin.stage) === 3);
  const harvestedIds = new Set(harvestedBins.map((bin) => bin.id));
  const harvestedWaste = data.entries
    .filter((entry) => harvestedIds.has(entry.binId))
    .reduce((sum, entry) => sum + effectiveEntryWeight(entry), 0);
  const meal = harvestedBins.reduce((sum, bin) => sum + Number(bin.mealKg || 0), 0);
  const frass = harvestedBins.reduce((sum, bin) => sum + Number(bin.frassKg || 0), 0);
  document.querySelector("#impact-logged").textContent = formatKg(logged);
  document.querySelector("#impact-harvested").textContent = formatKg(harvestedWaste);
  document.querySelector("#impact-meal").textContent = formatKg(meal);
  document.querySelector("#impact-frass").textContent = formatKg(frass);
  document.querySelector("#impact-smells").textContent = String(data.smellReports.length);

  const chart = document.querySelector("#waste-chart");
  if (!data.entries.length) {
    chart.innerHTML = '<p class="empty-state">No entries yet. Log waste to build this chart.</p>';
  } else {
    const totals = Object.keys(WASTE_TYPES).map((type) => ({
      type,
      kg: data.entries.filter((entry) => entry.type === type).reduce((sum, entry) => sum + Number(entry.kg), 0),
    }));
    const max = Math.max(...totals.map((item) => item.kg), 0);
    chart.innerHTML = totals.map((item) => `<div class="chart-row">
      <span class="chart-label">${escapeHTML(WASTE_TYPES[item.type])}</span>
      <div class="chart-track" role="img" aria-label="${escapeHTML(WASTE_TYPES[item.type])}: ${formatKg(item.kg)}"><div class="chart-bar" style="width:${max ? (item.kg / max) * 100 : 0}%"></div></div>
      <span class="chart-value">${formatKg(item.kg)}</span>
    </div>`).join("");
  }
  const smellList = document.querySelector("#impact-smell-list");
  smellList.innerHTML = data.smellReports.length
    ? `<div class="smell-list">${data.smellReports.map((report) => {
      const bin = data.bins.find((item) => item.id === report.binId);
      return `<p class="smell-item"><strong>${escapeHTML(bin?.name || "Batch")}</strong> · ${escapeHTML(formatTimestamp(report.createdAt))}<br>${escapeHTML(report.note)}</p>`;
    }).join("")}</div>`
    : '<p class="empty-state">No entries yet. Smell reports will appear here.</p>';
}

function renderDashboardOverview(data) {
  if (!main || !currentUser || !main.dataset.page) return;
  const heading = main.querySelector(".page-heading");
  if (!heading) return;

  const date = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date());
  const context = document.createElement("div");
  context.className = "dashboard-context";
  context.innerHTML = `<span>Welcome back, <strong>${escapeHTML(currentUser.name)}</strong></span><span class="dashboard-context-date">${escapeHTML(date)} <i>·</i> <b>Account active</b></span>`;

  const today = todayISODate();
  let stats;
  if (currentUser.role === "messWorker") {
    const todayEntries = data.entries.filter((entry) => entry.date === today);
    const collected = data.entries.filter((entry) => ["at_centre", "with_larvae", "harvested", "sold"].includes(entry.status));
    const pending = data.entries.filter((entry) => ["pickup_requested", "collector_assigned", "picked_up"].includes(entry.status));
    const total = data.entries.reduce((sum, entry) => sum + Number(entry.kg || 0), 0);
    const segregated = data.entries.filter((entry) => entry.segregated).reduce((sum, entry) => sum + Number(entry.kg || 0), 0);
    stats = [
      ["Waste recorded today", formatKg(todayEntries.reduce((sum, entry) => sum + Number(entry.kg || 0), 0)), "↗"],
      ["Waste collected", formatKg(collected.reduce((sum, entry) => sum + Number(entry.kg || 0), 0)), "↻"],
      ["Pending pickups", String(pending.length), "◷"],
      ["Segregated correctly", `${total ? Math.round((segregated / total) * 100) : 0}%`, "✳"],
    ];
  } else if (currentUser.role === "collector") {
    const assigned = data.entries.filter((entry) => ["collector_assigned", "picked_up", "at_centre"].includes(entry.status));
    const completed = data.entries.filter((entry) => entry.status === "at_centre");
    const pending = data.entries.filter((entry) => ["collector_assigned", "picked_up"].includes(entry.status));
    stats = [
      ["Assigned pickups", String(assigned.length), "↗"],
      ["Completed pickups", String(completed.length), "✓"],
      ["Pending pickups", String(pending.length), "◷"],
      ["Collected to date", formatKg(completed.reduce((sum, entry) => sum + Number(entry.kg || 0), 0)), "↻"],
    ];
  } else if (currentUser.role === "treatmentWorker") {
    const incoming = data.entries.filter((entry) => entry.status === "at_centre");
    const activeBins = data.bins.filter((bin) => Number(bin.stage) < 3);
    const harvestedBins = data.bins.filter((bin) => Number(bin.stage) === 3);
    stats = [
      ["Incoming waste", formatKg(incoming.reduce((sum, entry) => sum + Number(entry.kg || 0), 0)), "↓"],
      ["Batches in progress", String(activeBins.length), "◷"],
      ["Completed batches", String(harvestedBins.length), "✓"],
      ["Recycled output", formatKg(harvestedBins.reduce((sum, bin) => sum + Number(bin.mealKg || 0) + Number(bin.frassKg || 0), 0)), "↻"],
    ];
  } else {
    const available = data.bins.filter((bin) => Number(bin.stage) === 3).reduce((sum, bin) => {
      const sold = data.requests.filter((request) => request.binId === bin.id && request.status === "accepted")
        .reduce((kg, request) => kg + Number(request.kg || 0), 0);
      return sum + Math.max(0, Number(bin.frassKg || 0) - sold);
    }, 0);
    const requests = data.requests.filter((request) => request.name === currentUser.name);
    stats = [
      ["Products in marketplace", String(data.bins.filter((bin) => Number(bin.stage) === 3).length), "◇"],
      ["Organic product available", formatKg(available), "✳"],
      ["Your product requests", String(requests.length), "↗"],
      ["Awaiting confirmation", String(requests.filter((request) => request.status === "pending").length), "◷"],
    ];
  }

  const overview = document.createElement("section");
  overview.className = "dashboard-overview";
  overview.setAttribute("aria-label", "Dashboard overview");
  overview.innerHTML = stats.map(([label, value, icon]) => `<article class="overview-card"><span class="overview-icon" aria-hidden="true">${icon}</span><p>${escapeHTML(label)}</p><strong class="stat-value">${escapeHTML(value)}</strong></article>`).join("");
  main.querySelector(".dashboard-overview")?.remove();
  main.querySelector(".dashboard-context")?.remove();
  main.insertBefore(context, heading);
  main.insertBefore(overview, heading.nextSibling);
}

function renderPage() {
  if (!main) return;
  const data = readData();
  renderDashboardOverview(data);
  if (main.dataset.page === "log-waste") renderLogWaste(data);
  if (main.dataset.page === "collector") {
    prefillRoleLocationPicker("collector", data.savedCollectorAddress, data.savedCollectorLocation);
    renderCollectorQueue(data);
    renderCollectorActivity(data);
  }
  if (main.dataset.page === "bin-status") {
    prefillRoleLocationPicker("treatment", data.savedTreatmentAddress, data.savedTreatmentLocation);
    renderCentreIntake(data);
    renderBinList(data);
    renderSaleRequests(data);
  }
  if (main.dataset.page === "wallet") renderWallet(data);
  if (main.dataset.page === "marketplace") {
    prefillRoleLocationPicker("buyer", data.savedBuyerAddress, data.savedBuyerLocation);
    renderBuyerProducts(data);
  }
  if (main.dataset.page === "impact") renderImpact(data);
  refreshAllLocationMaps();
}

if (menuToggle && navigation) {
  menuToggle.addEventListener("click", () => {
    if (window.matchMedia("(min-width: 801px)").matches && document.body.classList.contains("authenticated")) {
      const isCollapsed = document.body.classList.toggle("sidebar-collapsed");
      menuToggle.setAttribute("aria-expanded", String(!isCollapsed));
      menuToggle.setAttribute("aria-label", isCollapsed ? "Expand sidebar" : "Collapse sidebar");
      const label = menuToggle.querySelector(".menu-toggle-label");
      if (label) label.textContent = isCollapsed ? "Expand" : "Collapse";
      refreshAllLocationMaps();
      return;
    }
    const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isExpanded));
    menuToggle.setAttribute("aria-label", !isExpanded ? "Close navigation" : "Open navigation");
    const label = menuToggle.querySelector(".menu-toggle-label");
    if (label) label.textContent = !isExpanded ? "Close" : "Menu";
    navigation.classList.toggle("is-open", !isExpanded);
  });
  navigation.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("a")) {
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "Open navigation");
      const label = menuToggle.querySelector(".menu-toggle-label");
      if (label) label.textContent = "Menu";
      navigation.classList.remove("is-open");
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menuToggle.getAttribute("aria-expanded") === "true") {
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "Open navigation");
      const label = menuToggle.querySelector(".menu-toggle-label");
      if (label) label.textContent = "Menu";
      navigation.classList.remove("is-open");
      menuToggle.focus();
    }
  });
  document.addEventListener("click", (event) => {
    if (event.target instanceof Node && !navigation.parentElement?.contains(event.target)) {
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "Open navigation");
      const label = menuToggle.querySelector(".menu-toggle-label");
      if (label) label.textContent = "Menu";
      navigation.classList.remove("is-open");
    }
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 800) {
      const isCollapsed = document.body.classList.contains("sidebar-collapsed");
      menuToggle.setAttribute("aria-expanded", String(!isCollapsed));
      menuToggle.setAttribute("aria-label", isCollapsed ? "Expand sidebar" : "Collapse sidebar");
      const label = menuToggle.querySelector(".menu-toggle-label");
      if (label) label.textContent = isCollapsed ? "Expand" : "Collapse";
      navigation.classList.remove("is-open");
    } else if (document.body.classList.contains("authenticated")) {
      menuToggle.setAttribute("aria-expanded", String(navigation.classList.contains("is-open")));
      menuToggle.setAttribute("aria-label", navigation.classList.contains("is-open") ? "Close navigation" : "Open navigation");
      const label = menuToggle.querySelector(".menu-toggle-label");
      if (label) label.textContent = navigation.classList.contains("is-open") ? "Close" : "Menu";
    }
  });
}

function updateWastePreview() {
  const form = document.querySelector("#waste-form");
  if (!form) return;
  const preview = form.querySelector(".waste-live-preview");
  if (!preview) return;
  const selectedType = form.querySelector('input[name="waste-type"]:checked');
  const weight = Number(form.querySelector("#waste-kg").value);
  if (!selectedType || !Number.isFinite(weight) || weight <= 0) {
    preview.textContent = "Choose a food type and enter a weight to preview your pickup.";
    preview.dataset.ready = "false";
    return;
  }
  preview.textContent = `Pickup preview: ${WASTE_TYPES[selectedType.value]} · ${formatKg(weight)}`;
  preview.dataset.ready = "true";
}

const wasteForm = document.querySelector("#waste-form");
if (wasteForm) {
  const preview = document.createElement("output");
  preview.className = "waste-live-preview";
  preview.setAttribute("aria-live", "polite");
  preview.setAttribute("aria-atomic", "true");
  wasteForm.append(preview);
  wasteForm.addEventListener("input", updateWastePreview);
  wasteForm.addEventListener("change", updateWastePreview);
  updateWastePreview();
}

function setupPageMotion() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const page = document.body;
  const cardSelector = ".login-card, .panel, .metric-card, .bin-card, .product-card, .activity-item, .earning-entry, .problem-card, .placeholder-card, .home-data-panel";
  const cards = new Map();
  const target = { x: 0, y: 0, mouseX: 50, mouseY: 30 };
  const current = { ...target };
  let animationFrame = 0;
  let hasDeviceOrientation = false;

  function registerCard(card) {
    if (cards.has(card) || card.querySelector(".location-map, .location-map-preview, #map")) return;
    const position = { rotateX: 0, rotateY: 0, lightX: 50, lightY: 35 };
    cards.set(card, { target: { ...position }, current: { ...position } });
    if (!card.matches(".login-card")) card.classList.add("motion-card");

    card.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch") return;
      const bounds = card.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
      const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
      const motion = cards.get(card);
      motion.target.rotateX = (0.5 - y) * 5;
      motion.target.rotateY = (x - 0.5) * 6;
      motion.target.lightX = x * 100;
      motion.target.lightY = y * 100;
      requestMotionFrame();
    }, { passive: true });

    card.addEventListener("pointerleave", () => {
      const motion = cards.get(card);
      motion.target.rotateX = 0;
      motion.target.rotateY = 0;
      motion.target.lightX = 50;
      motion.target.lightY = 35;
      requestMotionFrame();
    });
  }

  function registerCards(root) {
    if (root instanceof Element && root.matches(cardSelector)) registerCard(root);
    if (root.querySelectorAll) root.querySelectorAll(cardSelector).forEach(registerCard);
  }

  function requestMotionFrame() {
    if (!animationFrame) animationFrame = window.requestAnimationFrame(updateMotion);
  }

  function updateMotion() {
    animationFrame = 0;
    const ease = 0.12;
    let isMoving = false;
    const easeValue = (state, key) => {
      const difference = state.target[key] - state.current[key];
      if (Math.abs(difference) > 0.02) {
        state.current[key] += difference * ease;
        isMoving = true;
      } else {
        state.current[key] = state.target[key];
      }
    };

    Object.keys(current).forEach((key) => easeValue({ target, current }, key));
    page.style.setProperty("--parallax-x", `${(current.x * 1.4).toFixed(2)}px`);
    page.style.setProperty("--parallax-y", `${(current.y * 1.4).toFixed(2)}px`);
    page.style.setProperty("--mouse-x", `${current.mouseX.toFixed(1)}%`);
    page.style.setProperty("--mouse-y", `${current.mouseY.toFixed(1)}%`);

    cards.forEach((motion, card) => {
      Object.keys(motion.current).forEach((key) => easeValue(motion, key));
      card.style.setProperty("--card-rotate-x", `${motion.current.rotateX.toFixed(2)}deg`);
      card.style.setProperty("--card-rotate-y", `${motion.current.rotateY.toFixed(2)}deg`);
      card.style.setProperty("--spotlight-x", `${motion.current.lightX.toFixed(1)}%`);
      card.style.setProperty("--spotlight-y", `${motion.current.lightY.toFixed(1)}%`);
    });

    if (isMoving) requestMotionFrame();
  }

  registerCards(document);
  new MutationObserver((mutations) => {
    mutations.forEach((mutation) => mutation.addedNodes.forEach(registerCards));
  }).observe(document.body, { childList: true, subtree: true });

  window.addEventListener("pointermove", (event) => {
    if (hasDeviceOrientation || event.pointerType === "touch") return;
    target.x = (event.clientX / window.innerWidth - 0.5) * 18;
    target.y = (event.clientY / window.innerHeight - 0.5) * 18;
    target.mouseX = event.clientX / window.innerWidth * 100;
    target.mouseY = event.clientY / window.innerHeight * 100;
    requestMotionFrame();
  }, { passive: true });

  window.addEventListener("deviceorientation", (event) => {
    if (event.beta === null || event.gamma === null) return;
    hasDeviceOrientation = true;
    target.x = Math.max(-14, Math.min(14, event.gamma * 0.35));
    target.y = Math.max(-14, Math.min(14, event.beta * 0.35));
    cards.forEach((motion) => {
      motion.target.rotateX = Math.max(-3, Math.min(3, -event.beta * 0.06));
      motion.target.rotateY = Math.max(-3, Math.min(3, event.gamma * 0.07));
      motion.target.lightX = Math.max(0, Math.min(100, 50 + event.gamma));
      motion.target.lightY = Math.max(0, Math.min(100, 50 + event.beta));
    });
    requestMotionFrame();
  }, { passive: true });
}

setupPageMotion();

document.querySelector("#login-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const name = String(formData.get("name") || "").trim();
  const role = String(formData.get("role") || "");
  const notice = document.querySelector("#login-notice");
  if (!name || !Object.prototype.hasOwnProperty.call(ROLE_CONFIG, role)) {
    notice.textContent = "Enter your name or worker ID and select a role.";
    return;
  }
  try {
    sessionStorage.setItem(SESSION_NAME_KEY, name);
    sessionStorage.setItem(SESSION_ROLE_KEY, role);
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.classList.add("is-loading");
    const submitLabel = submitButton.querySelector("span:first-child");
    if (submitLabel) submitLabel.textContent = "Opening your workspace…";
    document.body.classList.add("login-leaving");
    window.setTimeout(() => window.location.replace(ROLE_CONFIG[role].dashboard), 360);
  } catch {
    notice.textContent = "Login could not be saved. Enable browser session storage and try again.";
  }
});

function startEntryEdit(entry) {
  const form = document.querySelector("#waste-form");
  if (!form) return;
  const typeInput = [...form.querySelectorAll('input[name="waste-type"]')].find((input) => input.value === entry.type);
  const separateInput = [...form.querySelectorAll('input[name="segregated"]')].find((input) => input.value === (entry.segregated ? "yes" : "no"));
  if (!typeInput || !separateInput) {
    showNotice("This entry cannot be edited because its details are not valid.", true);
    return;
  }
  const pickupLoc = extractLocation(entry, "pickup");
  document.querySelector("#entry-id").value = entry.id;
  document.querySelector("#waste-date").value = entry.date;
  document.querySelector("#mess-name").value = entry.messName;
  document.querySelector("#pickup-address").value = pickupLoc.address;
  document.querySelector("#pickup-time").value = entry.pickupTime ? formatTime12Hour(entry.pickupTime) : "";
  setPickupLocation(pickupLoc.address, pickupLoc.coordinates, { pan: true });
  typeInput.checked = true;
  document.querySelector("#waste-kg").value = entry.kg;
  separateInput.checked = true;
  document.querySelector("#waste-submit").textContent = "Save changes";
  document.querySelector("#waste-page-title").textContent = "Edit entry";
  updateWastePreview();
}

document.querySelector("#waste-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const id = document.querySelector("#entry-id").value;
  const date = id ? document.querySelector("#waste-date").value : todayISODate();
  const messName = document.querySelector("#mess-name").value.trim();
  const messPicker = getLocationPicker("mess");
  const pickupSelection = messPicker?.getSelection() || null;
  const pickupAddress = pickupSelection?.address || document.querySelector("#pickup-address").value.trim();
  const parsedPickupTime = parseTime12Hour(document.querySelector("#pickup-time").value);
  const pickupTime = parsedPickupTime ? formatTime12Hour(parsedPickupTime) : null;
  const pickupLocation = validCoordinates(pickupSelection || {
    lat: document.querySelector("#pickup-latitude").value,
    lng: document.querySelector("#pickup-longitude").value,
  });
  const formData = new FormData(form);
  const type = String(formData.get("waste-type") || "");
  const separateAnswer = String(formData.get("segregated") || "");
  const kg = Number(document.querySelector("#waste-kg").value);
  const segregated = separateAnswer === "yes";
  if (!date || !messName || !pickupAddress || !pickupTime || !pickupLocation || !WASTE_TYPES[type] ||
    !["yes", "no"].includes(separateAnswer) || !Number.isFinite(kg) || kg <= 0) {
    if (!pickupLocation) setPickupLocation("", null, { message: "Select a location on the map or choose an address suggestion before submitting.", error: true });
    showNotice("Enter the mess name, select a pickup location, choose an AM/PM pickup time, and complete the waste details.", true);
    return;
  }
  const data = readData();
  const existing = id ? data.entries.find((entry) => entry.id === id) : null;
  if (existing && (existing.status !== "pickup_requested" || binForEntry(data, existing))) {
    showNotice("This entry can no longer be changed because pickup has progressed.", true);
    return;
  }
  const entry = {
    ...existing,
    id: existing?.id || makeId("entry"),
    date,
    messName,
    type,
    kg,
    segregated,
    status: existing?.status || "pickup_requested",
    pickupAddress,
    pickupLatitude: pickupLocation.lat,
    pickupLongitude: pickupLocation.lng,
    pickupTime,
    pickupLocation: { ...pickupLocation, address: pickupAddress },
    pickupRequestedAt: existing?.pickupRequestedAt || new Date().toISOString(),
    binId: existing?.binId || null,
  };
  data.savedMessName = messName;
  data.savedPickupAddress = pickupAddress;
  data.savedPickupTime = pickupTime;
  data.savedPickupLocation = { ...pickupLocation, address: pickupAddress };
  if (existing) data.entries = data.entries.map((item) => item.id === id ? entry : item);
  else data.entries.push(entry);
  if (saveData(data)) {
    renderWorkerEntries(data);
    document.querySelector("#save-success-message").textContent = "Pickup requested. Track the status below. Earnings are pending until a sale is accepted.";
    document.querySelector(".waste-panel").hidden = true;
    document.querySelector("#save-success").hidden = false;
    document.querySelector(".page-notice").textContent = "";
    document.querySelector("#waste-page-title").textContent = "Request a waste pickup";
    window.history.replaceState({}, "", "log-waste.html");
  }
});

document.querySelector("#add-more")?.addEventListener("click", () => {
  resetWasteForm();
  document.querySelector("#save-success").hidden = true;
  document.querySelector(".waste-panel").hidden = false;
  document.querySelector("#waste-page-title").textContent = "Request a waste pickup";
  refreshAllLocationMaps();
  document.querySelector("#mess-name").focus();
});

document.querySelector(".weight-shortcuts")?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-weight-add]");
  if (!button) return;
  const input = document.querySelector("#waste-kg");
  const current = Number(input.value) || 0;
  input.value = String(Number((current + Number(button.dataset.weightAdd)).toFixed(1)));
  input.focus();
});

document.querySelector("#earnings-entries")?.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const data = readData();
  const entry = data.entries.find((item) => item.id === button.dataset.id);
  if (!entry || entry.status !== "pickup_requested" || binForEntry(data, entry)) {
    showNotice("This entry can no longer be changed because pickup has progressed.", true);
    renderWallet(data);
    return;
  }
  if (button.dataset.action === "edit-entry") {
    window.location.href = `log-waste.html?edit=${encodeURIComponent(entry.id)}`;
    return;
  }
  if (button.dataset.action === "delete-entry" && window.confirm("Delete this waste entry?")) {
    data.entries = data.entries.filter((item) => item.id !== entry.id);
    if (saveData(data)) {
      renderWallet(data);
      showNotice("Entry deleted. Your total is updated.");
    }
  }
});

document.querySelector("#collector-location-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const collectorPicker = getLocationPicker("collector");
  const selection = collectorPicker?.getSelection() || null;
  if (!selection) {
    collectorPicker?.clear("Select a location on the map, use GPS, or choose a search suggestion.", true);
    showNotice("Select a collection or drop-off point on the map before saving.", true);
    return;
  }
  const data = readData();
  data.savedCollectorAddress = selection.address;
  data.savedCollectorLocation = { ...selection };
  if (saveData(data)) {
    renderCollectorQueue(data);
    renderCollectorActivity(data);
    showNotice("Collection / drop-off point saved.");
  }
});

document.querySelector("#collector-list")?.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const data = readData();
  const entry = data.entries.find((item) => item.id === button.dataset.id);
  if (!entry) {
    showNotice("This pickup request no longer exists.", true);
    renderCollectorQueue(data);
    return;
  }
  const transitions = {
    "assign-collector": ["pickup_requested", "collector_assigned", "collectorAssignedAt"],
    "mark-picked-up": ["collector_assigned", "picked_up", "pickedUpAt"],
    "mark-delivered": ["picked_up", "at_centre", "deliveredAt"],
  };
  const transition = transitions[button.dataset.action];
  if (!transition || entry.status !== transition[0]) {
    showNotice("This pickup has already changed. Refresh the request list.", true);
    renderCollectorQueue(data);
    return;
  }
  entry.status = transition[1];
  entry[transition[2]] = new Date().toISOString();
  const collectorSelection = getLocationPicker("collector")?.getSelection() ||
    (validCoordinates(data.savedCollectorLocation)
      ? { ...validCoordinates(data.savedCollectorLocation), address: data.savedCollectorAddress || data.savedCollectorLocation?.address || "" }
      : null);
  if (collectorSelection) {
    entry.collectionAddress = collectorSelection.address;
    entry.collectionLatitude = collectorSelection.lat;
    entry.collectionLongitude = collectorSelection.lng;
    entry.collectionLocation = { ...collectorSelection };
    data.savedCollectorAddress = collectorSelection.address;
    data.savedCollectorLocation = { ...collectorSelection };
  }
  if (saveData(data)) {
    renderCollectorQueue(data);
    renderCollectorActivity(data);
    showNotice(`Request updated: ${ENTRY_STAGES[entry.status]}.`);
  }
});

document.querySelector("#centre-intake-list")?.addEventListener("submit", (event) => {
  const form = event.target.closest('form[data-form="receive-waste"]');
  if (!form) return;
  event.preventDefault();
  const data = readData();
  const entry = data.entries.find((item) => item.id === form.dataset.entryId);
  const formData = new FormData(form);
  const receivedKg = Number(formData.get("receivedKg"));
  const bin = data.bins.find((item) => item.id === formData.get("binId"));
  if (!entry || entry.status !== "at_centre" || !bin || Number(bin.stage) >= 3 ||
    !Number.isFinite(receivedKg) || receivedKg <= 0 || receivedKg > Number(entry.kg)) {
    showNotice("Confirm a valid received weight and choose an active larvae batch.", true);
    return;
  }
  entry.receivedKg = receivedKg;
  entry.binId = bin.id;
  entry.status = "with_larvae";
  entry.receivedAt = new Date().toISOString();
  if (Number(bin.stage) === 0) bin.stage = 1;
  if (saveData(data)) {
    renderPage();
    showNotice("Received weight confirmed and waste added to the batch.");
  }
});

document.querySelector("#bin-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const nameInput = document.querySelector("#bin-name");
  const name = nameInput.value.trim();
  const formData = new FormData(event.currentTarget);
  const startDate = document.querySelector("#batch-start-date").value;
  const treatedAnswer = String(formData.get("treated") || "");
  const treatmentPicker = getLocationPicker("treatment");
  const facilitySelection = treatmentPicker?.getSelection() || null;
  if (!name || !startDate || startDate > todayISODate() || !["yes", "no"].includes(treatedAnswer) || !facilitySelection) {
    if (!facilitySelection) {
      treatmentPicker?.clear("Select the treatment facility on the map or choose a search suggestion.", true);
    }
    showNotice("Enter a batch name, start date, treated status, and treatment facility location.", true);
    return;
  }
  const data = readData();
  data.bins.push({
    id: makeId("bin"),
    name,
    stage: 0,
    startDate,
    treated: treatedAnswer === "yes",
    facilityAddress: facilitySelection.address,
    facilityLatitude: facilitySelection.lat,
    facilityLongitude: facilitySelection.lng,
    facilityLocation: { ...facilitySelection },
    dailyLogs: [],
  });
  data.savedTreatmentAddress = facilitySelection.address;
  data.savedTreatmentLocation = { ...facilitySelection };
  if (saveData(data)) {
    event.currentTarget.reset();
    document.querySelector("#batch-start-date").value = todayISODate();
    treatmentPicker.setLocation(facilitySelection.address, facilitySelection, { pan: false });
    renderBinList(data);
    renderCentreIntake(data);
    showNotice("Batch started with facility location saved.");
  }
});

document.querySelector("#bin-list")?.addEventListener("submit", (event) => {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  const data = readData();
  const bin = data.bins.find((item) => item.id === form.dataset.binId);
  if (!bin) return;

  if (form.dataset.form === "batch-details") {
    const formData = new FormData(form);
    const startDate = String(formData.get("startDate") || "");
    const treatedAnswer = String(formData.get("treated") || "");
    if (!startDate || startDate > todayISODate() || !["yes", "no"].includes(treatedAnswer)) {
      showNotice("Enter the batch start date and choose treated or untreated.", true);
      return;
    }
    bin.startDate = startDate;
    bin.treated = treatedAnswer === "yes";
    if (saveData(data)) {
      renderBinList(data);
      showNotice("Batch details saved.");
    }
    return;
  }

  if (form.dataset.form === "record-residue") {
    const residueKg = Number(new FormData(form).get("residueKg"));
    if (Number(bin.stage) !== 3 || !Number.isFinite(residueKg) || residueKg < 0) {
      showNotice("Enter a valid leftover residue weight.", true);
      return;
    }
    bin.residueKg = residueKg;
    if (saveData(data)) {
      renderBinList(data);
      showNotice("Leftover residue saved.");
    }
    return;
  }

  if (form.dataset.form === "daily-log") {
    if (Number(bin.stage) === 3) {
      showNotice("This batch has already been harvested.", true);
      return;
    }
    const formData = new FormData(form);
    const date = String(formData.get("date") || "");
    const temperatureC = Number(formData.get("temperatureC"));
    const moisturePct = Number(formData.get("moisturePct"));
    const smellRating = Number(formData.get("smellRating"));
    if (!date || date > todayISODate() || !Number.isFinite(temperatureC) ||
      !Number.isFinite(moisturePct) || moisturePct < 0 || moisturePct > 100 ||
      !Number.isInteger(smellRating) || smellRating < 1 || smellRating > 5) {
      showNotice("Enter a valid date, temperature, moisture, and smell rating from 1 to 5.", true);
      return;
    }
    if (!Array.isArray(bin.dailyLogs)) bin.dailyLogs = [];
    const reading = { date, temperatureC, moisturePct, smellRating, loggedAt: new Date().toISOString() };
    const existing = bin.dailyLogs.findIndex((item) => item.date === date);
    if (existing >= 0) bin.dailyLogs[existing] = reading;
    else bin.dailyLogs.push(reading);
    if (saveData(data)) {
      renderBinList(data);
      showNotice(existing >= 0 ? "Daily check updated." : "Daily check saved.");
    }
    return;
  }

  if (form.dataset.form === "harvest-bin") {
    const formData = new FormData(form);
    const mealKg = Number(formData.get("mealKg"));
    const frassKg = Number(formData.get("frassKg"));
    const residueKg = Number(formData.get("residueKg"));
    if (Number(bin.stage) !== 2 || !Number.isFinite(mealKg) || mealKg < 0 ||
      !Number.isFinite(frassKg) || frassKg < 0 || !Number.isFinite(residueKg) ||
      residueKg < 0 || (mealKg === 0 && frassKg === 0 && residueKg === 0)) {
      showNotice("Enter non-negative harvest weights. At least one weight must be above zero.", true);
      return;
    }
    bin.mealKg = mealKg;
    bin.frassKg = frassKg;
    bin.residueKg = residueKg;
    bin.stage = 3;
    bin.harvestedAt = new Date().toISOString();
    data.entries
      .filter((entry) => entry.binId === bin.id)
      .forEach((entry) => {
        entry.status = "harvested";
      });
    if (saveData(data)) {
      renderBinList(data);
      renderCentreIntake(data);
      showNotice("Harvest saved. Waste entries in this batch are now locked.");
    }
  }

  if (form.dataset.form === "smell-report") {
    const note = String(new FormData(form).get("note") || "").trim();
    if (!note) {
      showNotice("Add a short note for the smell report.", true);
      return;
    }
    data.smellReports.push({ id: makeId("smell"), binId: bin.id, note, createdAt: new Date().toISOString() });
    if (saveData(data)) {
      renderBinList(data);
      showNotice("Smell report saved.");
    }
  }
});

document.querySelector("#bin-list")?.addEventListener("click", (event) => {
  const button = event.target.closest('[data-action="advance-bin"]');
  if (!button) return;
  const data = readData();
  const bin = data.bins.find((item) => item.id === button.dataset.id);
  if (!bin || Number(bin.stage) >= 2) return;
  const hasEntries = data.entries.some((entry) => entry.binId === bin.id);
  if (!hasEntries) {
    showNotice("Add waste to this batch before moving it forward.", true);
    return;
  }
  bin.stage = Number(bin.stage) + 1;
  if (saveData(data)) {
    renderBinList(data);
    showNotice(`Batch moved to ${STAGES[bin.stage]}.`);
  }
});

document.querySelector("#sales-settings-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const larvaeMeal = String(formData.get("larvaeMeal") || "").trim();
  const frass = String(formData.get("frass") || "").trim();
  const messShare = String(formData.get("messShare") || "").trim();
  const validPrice = (value) => value === "" || (settingNumber(value) !== null && Number(value) >= 0);
  if (!validPrice(larvaeMeal) || !validPrice(frass) ||
    (messShare !== "" && (settingNumber(messShare) === null || Number(messShare) < 0 || Number(messShare) > 100))) {
    showNotice("Enter prices of zero or more and a mess share from 0 to 100.", true);
    return;
  }
  const data = readData();
  data.prices = { larvaeMeal, frass };
  data.messShare = messShare;
  if (saveData(data)) {
    renderBinList(data);
    renderSaleRequests(data);
    showNotice("Prices and mess share saved. Accepted sales keep their saved price and share.");
  }
});

document.querySelector("#buyer-location-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const buyerPicker = getLocationPicker("buyer");
  const selection = buyerPicker?.getSelection() || null;
  if (!selection) {
    buyerPicker?.clear("Select your delivery location on the map, use GPS, or choose a search suggestion.", true);
    showNotice("Select your delivery or pickup address on the map before saving.", true);
    return;
  }
  const data = readData();
  data.savedBuyerAddress = selection.address;
  data.savedBuyerLocation = { ...selection };
  if (saveData(data)) {
    showNotice("Delivery location saved. It will be attached to your product requests.");
  }
});

document.querySelector("#buyer-products")?.addEventListener("submit", (event) => {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  const user = getCurrentUser();
  if (!user || user.role !== "buyer") return;
  const data = readData();
  const bin = data.bins.find((item) => item.id === form.dataset.binId && Number(item.stage) === 3);
  if (!bin) {
    showNotice("This product is no longer available.", true);
    renderBuyerProducts(data);
    return;
  }
  const buyerPicker = getLocationPicker("buyer");
  const buyerSelection = buyerPicker?.getSelection() ||
    (validCoordinates(data.savedBuyerLocation)
      ? { ...validCoordinates(data.savedBuyerLocation), address: data.savedBuyerAddress || data.savedBuyerLocation?.address || "" }
      : null);
  if (!buyerSelection || !buyerSelection.address) {
    buyerPicker?.clear("Select your delivery location on the map before placing a request.", true);
    buyerPicker?.focus();
    showNotice("Set your delivery / pickup location in Step 1 before placing a request.", true);
    return;
  }
  const formData = new FormData(form);
  const name = user.name;
  const contact = String(formData.get("contact") || "").trim();
  if (!name || !contact) {
    showNotice("Enter your name and contact details.", true);
    return;
  }
  const kg = Number(formData.get("kg"));
  const available = frassAvailable(data, bin);
  if (!Number.isFinite(kg) || kg <= 0 || kg > available) {
    showNotice(`Enter a quantity above zero and no more than ${formatKg(available)} available.`, true);
    return;
  }
  data.savedBuyerName = name;
  data.savedBuyerAddress = buyerSelection.address;
  data.savedBuyerLocation = { ...buyerSelection };
  data.requests.push({
    id: makeId("request"),
    type: "frass",
    binId: bin.id,
    name,
    contact,
    kg,
    deliveryAddress: buyerSelection.address,
    deliveryLatitude: buyerSelection.lat,
    deliveryLongitude: buyerSelection.lng,
    deliveryLocation: { ...buyerSelection },
    status: "pending",
    createdAt: new Date().toISOString(),
  });
  if (saveData(data)) {
    renderBuyerProducts(data);
    showNotice("Request sent to the centre with your saved location. It is not a sale until accepted.");
  }
});

document.querySelector("#centre-sale-request-list")?.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const data = readData();
  const request = data.requests.find((item) => item.id === button.dataset.id && item.status === "pending");
  if (!request) {
    showNotice("This request is no longer pending.", true);
    renderSaleRequests(data);
    return;
  }
  if (button.dataset.action === "accept-request") {
    const bin = data.bins.find((item) => item.id === request.binId);
    const priceKey = request.type === "larvaeMeal" ? "larvaeMeal" : "frass";
    const salePrice = settingNumber(data.prices[priceKey]);
    const messShare = settingNumber(data.messShare);
    if (salePrice === null || messShare === null || messShare < 0 || messShare > 100) {
      showNotice("Enter the product price and mess share before accepting this sale.", true);
      renderSaleRequests(data);
      return;
    }
    if (request.type === "larvaeMeal" || !bin || request.kg > frassAvailable(data, bin)) {
      showNotice("This product is not available for sale or there is not enough stock.", true);
      renderSaleRequests(data);
      return;
    }
    request.status = "accepted";
    request.salePrice = salePrice;
    request.messShare = messShare;
    request.respondedAt = new Date().toISOString();
    data.entries
      .filter((entry) => entry.binId === request.binId)
      .forEach((entry) => {
        entry.status = "sold";
      });
    if (saveData(data)) {
      renderSaleRequests(data);
      showNotice("Sale accepted. Mess earnings have been updated.");
    }
  } else if (button.dataset.action === "decline-request") {
    request.status = "declined";
    request.respondedAt = new Date().toISOString();
    if (saveData(data)) {
      renderSaleRequests(data);
      showNotice("Request declined. Available frass is unchanged.");
    }
  }
});

if (!isRedirecting) {
  initializeTimePicker();
  initializeLocationPickers();
  if (main && isAuthorizedPage) renderPage();
  if (main?.dataset.page === "log-waste") {
    const editId = new URLSearchParams(window.location.search).get("edit");
    if (editId) {
      const data = readData();
      const entry = data.entries.find((item) => item.id === editId);
      if (entry && entry.status === "pickup_requested" && !binForEntry(data, entry)) {
        startEntryEdit(entry);
      } else {
        showNotice("This entry cannot be edited.", true);
      }
    }
  }
}
window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  if (main && isAuthorizedPage) renderPage();
});
window.addEventListener("load", refreshAllLocationMaps);
window.addEventListener("pageshow", refreshAllLocationMaps);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshAllLocationMaps();
});

/* ==========================================================================
   BIO-LOOP UNIVERSAL MOTION, PARALLAX, 3D TILT & DASHBOARD ANIMATIONS
   ========================================================================== */
(() => {
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Inject floating background atmosphere on logged-in pages if not already present
  if (!document.querySelector('.login-atmosphere') && !document.querySelector('.bioloop-atmosphere')) {
    const atmo = document.createElement('div');
    atmo.className = 'bioloop-atmosphere';
    atmo.setAttribute('aria-hidden', 'true');
    atmo.innerHTML = `
      <span class="atmosphere-orb atmosphere-orb-sage"></span>
      <span class="atmosphere-orb atmosphere-orb-terracotta"></span>
      <svg class="atmosphere-mark atmosphere-loop" viewBox="0 0 40 40" focusable="false">
        <path d="M20 5.5c-7.9 0-13.8 5-13.8 12.2 0 3.2 1.2 5.8 3.4 7.7m10.4 9.1c7.9 0 13.8-5 13.8-12.2 0-3.2-1.2-5.8-3.4-7.7M20 13c-3.2 4.1-4.8 6.2-4.8 8.5a4.8 4.8 0 0 0 9.6 0c0-2.3-1.6-4.4-4.8-8.5Z" />
      </svg>
      <svg class="atmosphere-mark atmosphere-leaf" viewBox="0 0 64 64" focusable="false">
        <path d="M52 10C29 10 12 20 12 39c0 8 5 13 13 13 19 0 27-19 27-42Z" />
        <path d="M12 52c8-13 18-22 34-32" />
      </svg>
    `;
    document.body.prepend(atmo);
  }

  // 2. Tactile click ripple on all buttons, nav links, and interactive badges
  document.addEventListener('pointerdown', (e) => {
    const target = e.target instanceof Element
      ? e.target.closest('.button, button, .btn, .primary-navigation a, .brand')
      : null;
    if (!target || target.disabled) return;

    const rect = target.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const ripple = document.createElement('span');
    ripple.className = 'click-ripple';
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${e.clientY - rect.top - size / 2}px`;

    if (window.getComputedStyle(target).position === 'static') {
      target.style.position = 'relative';
    }
    target.style.overflow = 'hidden';
    target.appendChild(ripple);

    ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
  });

  if (prefersReduced) return;

  // 3. Repellent mouse-reactive parallax on background SVG marks
  const loopMark = document.querySelector('.atmosphere-loop');
  const leafMark = document.querySelector('.atmosphere-leaf');
  if (loopMark && leafMark) {
    loopMark.style.transition = 'translate 0.45s cubic-bezier(0.16, 1, 0.3, 1)';
    leafMark.style.transition = 'translate 0.55s cubic-bezier(0.16, 1, 0.3, 1)';

    window.addEventListener('pointermove', (e) => {
      const normX = e.clientX / window.innerWidth - 0.5;
      const normY = e.clientY / window.innerHeight - 0.5;
      loopMark.style.translate = `${-normX * 38}px ${-normY * 38}px`;
      leafMark.style.translate = `${-normX * 26}px ${-normY * 26}px`;
    }, { passive: true });

    document.addEventListener('pointerleave', () => {
      loopMark.style.translate = '0px 0px';
      leafMark.style.translate = '0px 0px';
    });
  }

  // 4. Interactive spotlight glow + subtle 3D tilt on dashboard cards & panels
  const attachCardPhysics = (root = document) => {
    const cards = root.querySelectorAll('.panel, .card, .stat-card, .metric-card, .role-card, .dashboard-card, .step-card');
    cards.forEach((card) => {
      if (card.dataset.physicsBound || card.querySelector(".location-map, .location-map-preview, #map")) return;
      card.dataset.physicsBound = 'true';

      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        card.style.setProperty('--mouse-x', `${x}px`);
        card.style.setProperty('--mouse-y', `${y}px`);

        // Subtle 3D tilt (stronger on smaller stat cards, gentler on large form panels)
        const maxTilt = rect.height > 320 ? 1.4 : 3.2;
        const rotateY = ((x / rect.width) - 0.5) * maxTilt * 2;
        const rotateX = (0.5 - (y / rect.height)) * maxTilt * 2;
        card.style.transform = `perspective(900px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-4px)`;
      });

      card.addEventListener('pointerleave', () => {
        card.style.transform = '';
      });
    });
  };

  // 5. Staggered scroll & dynamic content reveal (works when JS renders dashboard tables/cards)
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08 });

  const registerReveals = (root = document) => {
    const targets = root.querySelectorAll(
      'main section, main article, .panel, .card, .stat-card, .metric-card, tbody tr, .step-card'
    );
    let batchIndex = 0;
    targets.forEach((el) => {
      if (el.closest('.home-start') || el.dataset.revealBound) return;
      el.dataset.revealBound = 'true';
      el.classList.add('anim-reveal');
      el.style.setProperty('--reveal-delay', `${Math.min(batchIndex * 55, 450)}ms`);
      batchIndex++;
      observer.observe(el);
    });
  };

  // 6. Smooth count-up animation for numeric KPIs/stats on dashboards
  const animateNumbers = (root = document) => {
    const candidates = root.querySelectorAll('.stat-value, .metric-value, .kpi-value, [data-count]');
    candidates.forEach((el) => {
      if (el.dataset.counted) return;
      const raw = el.textContent.trim();
      const match = raw.match(/^([^\d.-]*)([\d,.]+)(.*)$/);
      if (!match) return;

      const [, prefix, numStr, suffix] = match;
      const targetVal = parseFloat(numStr.replace(/,/g, ''));
      if (isNaN(targetVal) || targetVal === 0) return;

      el.dataset.counted = 'true';
      const decimals = (numStr.split('.')[1] || '').length;
      const duration = 900;
      const start = performance.now();

      const tick = (now) => {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 4);
        const current = (targetVal * eased).toFixed(decimals);
        el.textContent = `${prefix}${Number(current).toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals
        })}${suffix}`;
        if (progress < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  };

  // Run immediately and watch for dynamically rendered dashboard content
  const enhancePage = (root = document) => {
    attachCardPhysics(root);
    registerReveals(root);
    animateNumbers(root);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => enhancePage());
  } else {
    enhancePage();
  }

  // Re-apply automatically when script.js updates dashboard tables, stats, or cards
  const mainEl = document.querySelector('main') || document.body;
  const mutationObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.addedNodes.length > 0) {
        enhancePage(mainEl);
        break;
      }
    }
  });
  mutationObserver.observe(mainEl, { childList: true, subtree: true });
})();
