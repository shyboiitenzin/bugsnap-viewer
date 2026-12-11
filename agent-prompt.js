// Builds the AI-agent prompt and launch links for a BugSnap report. Pure functions, no DOM.

export const AGENTS = [
  { id: "claude", label: "Claude", env: "Web", short: "Claude", icon: "Cl" },
  { id: "claude-code", label: "Claude Code", env: "CLI", short: "Claude Code", icon: ">_" },
  { id: "chatgpt", label: "ChatGPT", env: "App", short: "ChatGPT", icon: "GP" },
  { id: "cursor", label: "Cursor", env: "App", short: "Cursor", icon: "Cu" },
];

const enc = encodeURIComponent;

export function parseUA(ua = "") {
  let browser = "";
  let m;
  if ((m = ua.match(/Edg\/([\d.]+)/))) browser = `Edge ${m[1]}`;
  else if ((m = ua.match(/OPR\/([\d.]+)/))) browser = `Opera ${m[1]}`;
  else if ((m = ua.match(/Firefox\/([\d.]+)/))) browser = `Firefox ${m[1]}`;
  else if ((m = ua.match(/Chrome\/([\d.]+)/))) browser = `Chrome ${m[1]}`;
  else if (/Safari\//.test(ua) && (m = ua.match(/Version\/([\d.]+)/))) browser = `Safari ${m[1]}`;
  let os = "";
  if ((m = ua.match(/Windows NT ([\d.]+)/))) os = `Windows (NT ${m[1]})`;
  else if (/Android ([\d.]+)/.test(ua)) os = `Android ${ua.match(/Android ([\d.]+)/)[1]}`;
  else if (/iPhone|iPad|iPod/.test(ua)) os = "iOS";
  else if (/Mac OS X/.test(ua)) os = "macOS";
  else if (/CrOS/.test(ua)) os = "ChromeOS";
  else if (/Linux/.test(ua)) os = "Linux";
  return { browser, os };
}

export function titleOf(description) {
  const line = String(description || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean);
  if (!line) return "BugSnap report";
  const first = line.split(/(?<=[.!?])\s/)[0];
  return first.length > 90 ? first.slice(0, 87).trimEnd() + "…" : first;
}

const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const mmss = (ms) => {
  const t = Math.floor(ms / 1000);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

// Detail levels, from everything down to the bare essentials.
const LEVELS = [
  { desc: 1e9, steps: 1e9, extras: true },
  { desc: 2000, steps: 25, extras: true },
  { desc: 800, steps: 10, extras: false },
  { desc: 400, steps: 5, extras: false },
];

export function buildPrompt(report, link, level = 0) {
  const L = LEVELS[Math.min(level, LEVELS.length - 1)];
  const meta = report.meta ?? {};
  const steps = Array.isArray(meta.steps) ? meta.steps : [];
  const description = String(report.description || "").trim();
  const isVideo = report.kind === "video";
  const media = meta.fileWebUrl || meta.fileUrl || "";
  const { browser, os } = parseUA(meta.userAgent);
  const out = [];
  let trimmed = false;

  out.push("Please investigate the following bug report and help identify the root cause and potential solution.", "");
  out.push(`Bug Title: ${titleOf(description)}`, "");

  out.push("Description:");
  if (description.length > L.desc) trimmed = true;
  out.push(description ? clip(description, L.desc) : "(no description was added)", "");

  if (steps.length) {
    out.push("Steps to Reproduce:");
    steps.slice(0, L.steps).forEach((s, i) => {
      const at = isVideo && typeof s.t === "number" ? `[${mmss(s.t)}] ` : "";
      out.push(`${i + 1}. ${at}${String(s.text ?? "").trim()}`);
    });
    if (steps.length > L.steps) {
      trimmed = true;
      out.push(`… ${steps.length - L.steps} more step(s) in the full report`);
    }
    out.push("");
  }

  if (meta.expected) out.push("Expected Result:", String(meta.expected), "");
  if (meta.actual) out.push("Actual Result:", String(meta.actual), "");

  out.push("BugSnap Report:", link, "");
  if (media) out.push(isVideo ? "Video Recording:" : "Screenshot:", media, "");

  const env = [];
  if (browser) env.push(`Browser: ${browser}`);
  if (os) env.push(`Operating System: ${os}`);
  if (meta.pageUrl) env.push(`Page: ${meta.pageUrl}`);
  if (L.extras) {
    if (meta.viewportWidth && meta.viewportHeight) env.push(`Viewport: ${meta.viewportWidth}x${meta.viewportHeight}`);
    if (meta.screenWidth && meta.screenHeight) env.push(`Screen: ${meta.screenWidth}x${meta.screenHeight} @${meta.devicePixelRatio ?? 1}x`);
    if (meta.timezone) env.push(`Timezone: ${meta.timezone}`);
    if (meta.capturedAt) env.push(`Captured: ${meta.capturedAt}`);
    if (meta.durationSec) env.push(`Recording length: ${meta.durationSec}s`);
  }
  if (env.length) out.push("Environment:", ...env, "");
  if (trimmed) out.push("(Some details were shortened to fit. The full report is at the BugSnap link above.)", "");

  out.push("Please analyze the issue, identify possible causes, and suggest the appropriate fix.");
  return out.join("\n");
}

// First (most detailed) level whose text passes `fits`.
function fit(report, link, fits) {
  let text = "";
  for (let lv = 0; lv < LEVELS.length; lv++) {
    text = buildPrompt(report, link, lv);
    if (fits(text)) return text;
  }
  return text;
}

const URL_BUDGET = 7000; // encoded characters; stays well under server/URL limits

// What to do for an agent: the prompt that fits its link, the link to open, and how to open it.
export function planFor(agentId, report, link, opts = {}) {
  const full = buildPrompt(report, link, 0);
  const web = (base, key) => {
    const text = fit(report, link, (t) => enc(t).length <= URL_BUDGET);
    return { full, text, url: `${base}${key}=${enc(text)}` };
  };
  switch (agentId) {
    case "claude":
      return { ...web("https://claude.ai/new?", "q"), mode: "web", name: "Claude" };
    case "chatgpt":
      return { ...web("https://chatgpt.com/?", "q"), mode: "web", name: "ChatGPT" };
    case "cursor": {
      const text = fit(report, link, (t) => enc(t).length <= URL_BUDGET + 500);
      return { full, text, url: `cursor://anysphere.cursor-deeplink/prompt?text=${enc(text)}`, mode: "deeplink", name: "Cursor" };
    }
    case "claude-code": {
      const text = fit(report, link, (t) => t.length <= 4800); // Claude Code allows 5,000 characters
      const cwd = opts.cwd ? `&cwd=${enc(opts.cwd)}` : "";
      return { full, text, url: `claude-cli://open?q=${enc(text)}${cwd}`, mode: "deeplink", name: "Claude Code" };
    }
    default:
      return { full, text: full, url: "", mode: "copy", name: "" };
  }
}
