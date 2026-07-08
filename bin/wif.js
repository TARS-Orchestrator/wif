#!/usr/bin/env node

import { setTimeout as sleep } from "node:timers/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const FRAME_MS = 120;

const ENDPOINTS = [
  {
    name: "ipinfo.io",
    url: process.env.IPINFO_TOKEN
      ? `https://ipinfo.io/json?token=${encodeURIComponent(process.env.IPINFO_TOKEN)}`
      : "https://ipinfo.io/json",
    normalize: (data) => ({
      ip: data.ip,
      hostname: data.hostname,
      city: data.city,
      region: data.region,
      country: data.country,
      loc: data.loc,
      org: data.org,
      postal: data.postal,
      timezone: data.timezone,
      readme: data.readme
    })
  },
  {
    name: "ipapi.co",
    url: "https://ipapi.co/json/",
    normalize: (data) => ({
      ip: data.ip,
      city: data.city,
      region: data.region,
      country: data.country_code || data.country,
      loc: data.latitude && data.longitude ? `${data.latitude},${data.longitude}` : undefined,
      org: data.asn && data.org ? `${data.asn} ${data.org}` : data.org,
      postal: data.postal,
      timezone: data.timezone
    })
  },
  {
    name: "ip-api.com",
    url: "http://ip-api.com/json/?fields=status,message,query,countryCode,regionName,city,lat,lon,isp,org,as,zip,timezone",
    normalize: (data) => ({
      ip: data.query,
      city: data.city,
      region: data.regionName,
      country: data.countryCode,
      loc: data.lat && data.lon ? String(data.lat) + "," + String(data.lon) : undefined,
      org: data.as || data.org || data.isp,
      postal: data.zip,
      timezone: data.timezone
    })
  },
  {
    name: "ifconfig.co",
    url: "https://ifconfig.co/json",
    normalize: (data) => ({
      ip: data.ip,
      hostname: data.hostname,
      city: data.city,
      region: data.region_name,
      country: data.country_iso || data.country,
      loc: data.latitude && data.longitude ? `${data.latitude},${data.longitude}` : undefined,
      org: data.asn && data.asn_org ? `${data.asn} ${data.asn_org}` : data.asn_org,
      postal: data.zip_code,
      timezone: data.time_zone
    })
  },
  {
    name: "ipwho.is",
    url: "https://ipwho.is/",
    normalize: (data) => ({
      ip: data.ip,
      hostname: data.connection?.domain,
      city: data.city,
      region: data.region,
      country: data.country_code,
      loc: data.latitude && data.longitude ? `${data.latitude},${data.longitude}` : undefined,
      org: data.connection?.asn && data.connection?.isp
        ? `AS${data.connection.asn} ${data.connection.isp}`
        : data.connection?.isp,
      postal: data.postal,
      timezone: data.timezone?.id
    })
  }
];

const COLORS = [
  39,
  46,
  214,
  201,
  51,
  226,
  199,
  82,
  208,
  147,
  118,
  45
];

const WAVE_PALETTES = [
  [39, 45, 51, 87, 123, 159],
  [46, 82, 118, 154, 190, 226],
  [214, 208, 202, 196, 203, 210],
  [201, 207, 213, 219, 225, 183],
  [51, 87, 123, 159, 195, 153],
  [226, 220, 214, 208, 202, 196],
  [199, 205, 211, 217, 223, 219],
  [82, 118, 154, 190, 226, 220],
  [208, 214, 220, 226, 190, 154],
  [147, 183, 219, 213, 207, 201],
  [118, 154, 190, 226, 220, 214],
  [45, 81, 117, 153, 159, 123]
];

const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";
const RED = "\x1b[31m";
const BRIGHT_RED = "\x1b[91m";
const INVERSE = "\x1b[7m";
const CLEAR = "\x1b[2J\x1b[H";
const MOVE_HOME = "\x1b[H";
const ERASE_LINE = "\x1b[2K";
const CLEAR_BELOW = "\x1b[J";
const HIDE_CURSOR = "\x1b[?25l";
const SHOW_CURSOR = "\x1b[?25h";

function parseArgs(argv) {
  const options = {
    intervalMs: 60_000,
    once: false,
    noClear: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--once") {
      options.once = true;
    } else if (arg === "--no-clear") {
      options.noClear = true;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else if (arg === "--interval" || arg === "-i") {
      const next = argv[index + 1];
      if (!next) die("Missing value after --interval");
      options.intervalMs = parseInterval(next);
      index += 1;
    } else if (arg.startsWith("--interval=")) {
      options.intervalMs = parseInterval(arg.slice("--interval=".length));
    } else {
      die(`Unknown option: ${arg}`);
    }
  }

  return options;
}

function parseInterval(value) {
  const match = String(value).trim().match(/^(\d+(?:\.\d+)?)(ms|s|m)?$/i);
  if (!match) die(`Invalid interval: ${value}`);

  const amount = Number(match[1]);
  const unit = (match[2] || "s").toLowerCase();
  const multiplier = unit === "ms" ? 1 : unit === "m" ? 60_000 : 1_000;
  const intervalMs = Math.round(amount * multiplier);

  if (intervalMs < 1_000) die("Interval must be at least 1 second");
  return intervalMs;
}

function die(message) {
  console.error(`wif: ${message}`);
  console.error("Try: wif --help");
  process.exit(1);
}

function printHelp() {
  console.log(`wif - watch your current outbound IP location

Usage:
  wif
  wif --interval 5s
  wif --interval 1m
  wif --once

Options:
  -i, --interval <time>  Refresh interval, for example 5s, 30s, 1m. Default: 1m
  --once                Fetch once and exit
  --no-clear            Do not clear the terminal before each refresh
  -h, --help            Show this help
`);
}

async function fetchLocation() {
  const errors = [];

  for (const endpoint of ENDPOINTS) {
    try {
      const { stdout } = await execFileAsync("curl", [
        "-sS",
        "-L",
        "-4",
        "--connect-timeout",
        "5",
        "--max-time",
        "10",
        "-H",
        "accept: application/json",
        "-A",
        "wif-cli/1.0",
        endpoint.url
      ], {
        timeout: 10_000,
        maxBuffer: 1024 * 1024
      });
      const data = parseJsonResponse(stdout, endpoint.name);

      if (data.status >= 400 || data.status === "fail" || data.error || data.success === false) {
        const reason = data.message || data.reason || data.error?.message || "request failed";
        throw new Error(`${data.status || ""} ${reason}`.trim());
      }

      return {
        source: endpoint.name,
        raw: data,
        location: endpoint.normalize(data)
      };
    } catch (error) {
      errors.push(`${endpoint.name}: ${error.message}`);
    }
  }

  throw new Error(errors.join(" | "));
}

function parseJsonResponse(stdout, source) {
  const body = stdout.trim();

  try {
    return JSON.parse(body);
  } catch {
    const snippet = body.replace(/\s+/g, " ").slice(0, 120) || "(empty response)";
    throw new Error(source + " returned non-JSON: " + snippet);
  }
}

function colorIndexFor(location) {
  const key = `${location.city || ""}|${location.region || ""}|${location.country || ""}`;
  let hash = 0;

  for (const char of key) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }

  return hash % COLORS.length;
}

function render(result, options, state = {}) {
  const lines = renderLines(result, options, state);

  if (options.noClear) {
    process.stdout.write(`${lines.join("\n")}\n`);
    return;
  }

  const frame = lines.map((line) => `${ERASE_LINE}${line}`).join("\n");
  process.stdout.write(`${MOVE_HOME}${frame}\n${CLEAR_BELOW}`);
}

function renderLines(result, options, state = {}) {
  const now = new Date();
  const interval = formatDuration(options.intervalMs);
  const title = `${BOLD}wif${RESET} ${DIM}watching public outbound location every ${interval}${RESET}`;
  const updateText = state.fetching
    ? "Updating now..."
    : `Update in ${formatCountdown(state.nextFetchAt - Date.now())}`;
  const lines = [
    title,
    `${DIM}${now.toLocaleString()}${RESET}`,
    ""
  ];

  if (state.error) {
    lines.push(
      `${BOLD}\x1b[31mFetch failed${RESET}`,
      state.error.message,
      "",
      `${DIM}${updateText}${RESET}`
    );
    return lines;
  }

  if (!result) {
    lines.push(
      `${BOLD}Fetching current outbound location...${RESET}`,
      "",
      `${DIM}${updateText}${RESET}`
    );
    return lines;
  }

  const { location, source } = result;
  const colorIndex = colorIndexFor(location);
  const place = [location.city, location.region, location.country].filter(Boolean).join(", ");
  const alert = isAlertLocation(location);

  lines.push(
    `${DIM}source${RESET}   ${source}`,
    `${DIM}ip${RESET}       ${value(location.ip)}`,
    `${DIM}place${RESET}    ${highlight(value(place), colorIndex, state.frame, alert)}`,
    `${DIM}city${RESET}     ${highlight(value(location.city), colorIndex, state.frame + 2, alert)}`,
    `${DIM}region${RESET}   ${highlight(value(location.region), colorIndex, state.frame + 4, alert)}`,
    `${DIM}country${RESET}  ${value(location.country)}`,
    `${DIM}loc${RESET}      ${value(location.loc)}`,
    `${DIM}org${RESET}      ${value(location.org)}`,
    `${DIM}host${RESET}     ${value(location.hostname)}`,
    `${DIM}postal${RESET}   ${value(location.postal)}`,
    `${DIM}timezone${RESET} ${value(location.timezone)}`
  );
  if (location.readme) lines.push(`${DIM}readme${RESET}   ${location.readme}`);
  lines.push("");
  if (alert) lines.push(`${BRIGHT_RED}${BOLD}${alertLabel(state.frame)} China-region alert${RESET}`);
  lines.push(`${DIM}${updateText} · Press Ctrl+C to stop.${RESET}`);
  return lines;
}

function highlight(text, colorIndex, frame = 0, alert = false) {
  if (!text || text.includes(DIM)) return text;

  if (alert) {
    const flash = frame % 2 === 0;
    return `${flash ? INVERSE : ""}${flash ? BRIGHT_RED : RED}${BOLD}${text}${RESET}`;
  }

  const palette = WAVE_PALETTES[colorIndex] || WAVE_PALETTES[0];
  let output = BOLD;

  for (let index = 0; index < text.length; index += 1) {
    const wave = Math.sin((index * 0.85) + (frame * 0.28));
    const paletteIndex = Math.round(((wave + 1) / 2) * (palette.length - 1));
    output += `\x1b[38;5;${palette[paletteIndex]}m${text[index]}`;
  }

  return `${output}${RESET}`;
}

function isAlertLocation(location) {
  const text = [
    location.city,
    location.region,
    location.country,
    location.hostname,
    location.timezone
  ].filter(Boolean).join(" ").toLowerCase();

  return [
    "china",
    "cn",
    "hong kong",
    "hongkong",
    "hk",
    "taiwan",
    "tw",
    "macau",
    "macao",
    "mo"
  ].some((token) => matchesLocationToken(text, token));
}

function matchesLocationToken(text, token) {
  if (token.length === 2) {
    return new RegExp(`(^|[^a-z])${token}([^a-z]|$)`).test(text);
  }

  return text.includes(token);
}

function alertLabel(frame) {
  return frame % 2 === 0 ? "!!!" : "   ";
}

function value(input) {
  return input || `${DIM}- ${RESET}`;
}

function formatDuration(ms) {
  if (ms % 60_000 === 0) return `${ms / 60_000}m`;
  if (ms % 1_000 === 0) return `${ms / 1_000}s`;
  return `${ms}ms`;
}

function formatCountdown(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1_000));
  return `${seconds} second${seconds === 1 ? "" : "s"}`;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  let result = null;
  let error = null;
  let fetching = false;
  let frame = 0;
  let nextFetchAt = Date.now();

  process.stdout.write(HIDE_CURSOR);
  if (!options.noClear) process.stdout.write(CLEAR);
  process.on("SIGINT", () => {
    process.stdout.write(SHOW_CURSOR);
    process.stdout.write("\n");
    process.exit(0);
  });
  process.on("exit", () => process.stdout.write(SHOW_CURSOR));

  async function refresh() {
    fetching = true;
    try {
      result = await fetchLocation();
      error = null;
    } catch (fetchError) {
      error = fetchError;
    } finally {
      fetching = false;
      nextFetchAt = Date.now() + options.intervalMs;
    }
  }

  await refresh();

  if (options.once) {
    render(result, options, { error, fetching, frame, nextFetchAt });
    return;
  }

  while (true) {
    const now = Date.now();

    if (!fetching && now >= nextFetchAt) {
      refresh();
    }

    render(result, options, { error, fetching, frame, nextFetchAt });
    frame += 1;
    await sleep(options.noClear ? options.intervalMs : FRAME_MS);
  }
}

main();
