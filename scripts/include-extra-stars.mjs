import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..');

const PROFILE_PATH = path.join(ROOT_DIR, 'profile.json');
const DATA_PATH = path.join(ROOT_DIR, '.profile', 'data.json');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');

const DEFAULT_EXTRA_STAR_REPOS = ['Clash-Projects/aperture'];

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

function slugifyRepo(name) {
  return String(name || 'repo')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'repo';
}

function parseOwnerRepo(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  const urlMatch = raw.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s?#]+)(?:[/?#].*)?$/i);
  if (urlMatch) return `${urlMatch[1]}/${urlMatch[2].replace(/\.git$/i, '')}`;
  const slashMatch = raw.match(/^([^/\s]+)\/([^/\s?#]+)$/);
  if (slashMatch) return `${slashMatch[1]}/${slashMatch[2].replace(/\.git$/i, '')}`;
  return null;
}

function getExtraStarRepos(profile) {
  const configured = [
    ...DEFAULT_EXTRA_STAR_REPOS,
    ...(Array.isArray(profile?.stats?.extraStarRepos) ? profile.stats.extraStarRepos : []),
    ...(Array.isArray(profile?.projects?.extraStarRepos) ? profile.projects.extraStarRepos : []),
  ];
  const seen = new Set();
  const list = [];
  for (const entry of configured) {
    const parsed = parseOwnerRepo(entry);
    if (!parsed) continue;
    const key = parsed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      list.push(parsed);
    }
  }
  return list;
}

async function fetchRepoStars(fullName) {
  const [owner, repo] = fullName.split('/');
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ExpressiveProfile-ExtraStars',
  };
  const token = process.env.GITHUB_TOKEN || process.env.PROFILE_TOKEN;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const resp = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    { headers, signal: AbortSignal.timeout(12000) }
  );
  if (!resp.ok) {
    throw new Error(`GitHub API ${resp.status} for ${fullName}`);
  }
  const json = await resp.json();
  return {
    name: json.name,
    fullName: json.full_name,
    url: json.html_url,
    stars: Number(json.stargazers_count || 0),
    fork: Boolean(json.fork),
    language: json.language || null,
    text: json.description || '',
  };
}

function findCachedRepo(data, fullName) {
  const targetUrl = `https://github.com/${fullName}`.toLowerCase();
  const targetFull = fullName.toLowerCase();
  const targetName = fullName.split('/')[1].toLowerCase();
  const pools = [
    ...(Array.isArray(data?.pins) ? data.pins : []),
    ...(Array.isArray(data?.all) ? data.all : []),
  ];
  return (
    pools.find((r) => String(r?.url || '').toLowerCase() === targetUrl) ||
    pools.find((r) => String(r?.fullName || '').toLowerCase() === targetFull) ||
    pools.find((r) => String(r?.name || '').toLowerCase() === targetName) ||
    null
  );
}

function updateStatsSvg(filePath, newTotal, starsLabel) {
  if (!fs.existsSync(filePath)) return false;
  const content = fs.readFileSync(filePath, 'utf8');
  const labelCandidates = [escXml(starsLabel), starsLabel].filter((v, i, a) => v && a.indexOf(v) === i);
  for (const label of labelCandidates) {
    const re = new RegExp(`(<text[^>]*>)(\\d+)(</text><text[^>]*>${escapeRegExp(label)}</text>)`);
    if (re.test(content)) {
      const updated = content.replace(re, `$1${newTotal}$3`);
      if (updated !== content) {
        fs.writeFileSync(filePath, updated);
        return true;
      }
      return false;
    }
  }
  return false;
}

function updateProjectCardStars(repoName, newStars) {
  const slug = slugifyRepo(repoName);
  const newStr = String(newStars);
  let changed = false;
  for (const theme of ['light', 'dark']) {
    const filePath = path.join(ASSETS_DIR, `project-${slug}-${theme}.svg`);
    if (!fs.existsSync(filePath)) continue;
    const content = fs.readFileSync(filePath, 'utf8');
    const re = /(<text x="388\.0" y="203\.0"[^>]*>)(\d+)(<\/text><\/g><\/svg>)/;
    const match = content.match(re);
    if (!match || match[2] === newStr) continue;
    let updated = content.replace(re, `$1${newStr}$3`);
    const widthDelta = (newStr.length - match[2].length) * 8.2;
    if (widthDelta !== 0) {
      updated = updated.replace(
        /(transform="translate\()([0-9.]+)( 207\.0\) scale\(0\.0198\)"\/>)(<text x="388\.0" y="203\.0")/,
        (_m, p1, xStr, p3, p4) => `${p1}${(Number(xStr) - widthDelta).toFixed(1)}${p3}${p4}`
      );
    }
    if (updated !== content) {
      fs.writeFileSync(filePath, updated);
      changed = true;
    }
  }
  return changed;
}

async function main() {
  const profile = JSON.parse(fs.readFileSync(PROFILE_PATH, 'utf8'));
  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const extraRepos = getExtraStarRepos(profile);
  const login = String(profile.login || 'Ayush9942').toLowerCase();

  // Track non-fork repos already counted in data.all so we never double-count
  const ownAll = Array.isArray(data.all) ? data.all : [];
  const countedUrls = new Set(
    ownAll
      .filter((r) => !r?.fork && r?.url)
      .map((r) => String(r.url).toLowerCase())
  );
  const baseStars = ownAll.length > 0
    ? ownAll.reduce((sum, r) => sum + (!r?.fork ? Number(r?.stars || 0) : 0), 0)
    : Number(data.stars || 0);

  let extraStars = 0;
  let pinsUpdated = false;
  const details = [];

  for (const fullName of extraRepos) {
    const repoUrlLower = `https://github.com/${fullName}`.toLowerCase();
    const cached = findCachedRepo(data, fullName);
    let live = null;

    try {
      live = await fetchRepoStars(fullName);
    } catch (err) {
      console.warn(`Warning: could not fetch ${fullName} live (${err.message}); using cached value.`);
    }

    const stars = live ? live.stars : Number(cached?.stars || 0);
    const repoName = live?.name || cached?.name || fullName.split('/')[1];

    if (live && Array.isArray(data.pins)) {
      const pin = data.pins.find(
        (p) =>
          String(p?.url || '').toLowerCase() === repoUrlLower ||
          String(p?.fullName || '').toLowerCase() === fullName.toLowerCase()
      );
      if (pin && Number(pin.stars) !== live.stars) {
        pin.stars = live.stars;
        pinsUpdated = true;
        updateProjectCardStars(repoName, live.stars);
      }
    }

    // Avoid double-counting if this repo is already in the user's non-fork `all` list
    const ownerLower = fullName.split('/')[0].toLowerCase();
    const alreadyCounted = countedUrls.has(repoUrlLower) || (ownerLower === login && countedUrls.size > 0 && ownAll.some((r) => String(r?.name || '').toLowerCase() === repoName.toLowerCase() && !r?.fork));
    if (!alreadyCounted) {
      extraStars += stars;
      details.push(`${fullName} (+${stars}${live ? ' live' : ' cached'})`);
    } else {
      details.push(`${fullName} (already counted: ${stars})`);
    }
  }

  const nextTotal = baseStars + extraStars;
  const prevTotal = Number(data.stars || 0);
  data.stars = nextTotal;

  if (prevTotal !== nextTotal || pinsUpdated) {
    fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 1) + '\n');
  }

  const starsLabel = profile.stats?.stars || 'Stars earned';
  const lightChanged = updateStatsSvg(path.join(ASSETS_DIR, 'stats-light.svg'), nextTotal, starsLabel);
  const darkChanged = updateStatsSvg(path.join(ASSETS_DIR, 'stats-dark.svg'), nextTotal, starsLabel);

  console.log(
    `Stars updated: ${prevTotal} -> ${nextTotal} (base non-fork: ${baseStars}, extra: ${extraStars}) [${details.join(', ')}] | SVGs changed: light=${lightChanged}, dark=${darkChanged}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
