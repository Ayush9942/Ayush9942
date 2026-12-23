import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getIcons, getSocialLayout, syncAssetsAndReadme } from './svg-generator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PROFILE_PATH = path.join(__dirname, 'profile.json');
const DATA_PATH = path.join(__dirname, '.profile', 'data.json');
const README_PATH = path.join(__dirname, 'README.md');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

let assetVersion = Date.now();

app.use(express.json({ limit: '4mb' }));

app.use(
  '/assets',
  express.static(path.join(__dirname, 'assets'), {
    etag: false,
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    },
  })
);
app.use(express.static(path.join(__dirname, 'public')));

function readState() {
  const profile = JSON.parse(fs.readFileSync(PROFILE_PATH, 'utf8'));
  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const readme = fs.existsSync(README_PATH) ? fs.readFileSync(README_PATH, 'utf8') : '';
  return { profile, data, readme };
}

function writeState(profile, data) {
  fs.writeFileSync(PROFILE_PATH, JSON.stringify(profile, null, 2) + '\n');
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 1) + '\n');
  const readme = syncAssetsAndReadme(profile, data);
  assetVersion = Date.now();
  return { profile, data, readme, version: assetVersion };
}

function getIconOptions() {
  const icons = getIcons();
  const symbol = Object.keys(icons.symbol || {}).filter((k) => !k.endsWith('#fill'));
  const brand = Object.keys(icons.brand || {}).map((k) => `brand:${k}`);
  return { symbol, brand };
}

function parseRepoSpec(input, fallbackOwner = 'Ayush9942') {
  const raw = String(input || '').trim();
  if (!raw) return null;

  const urlMatch = raw.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s?#]+)(?:[/?#].*)?$/i);
  if (urlMatch) {
    return {
      owner: urlMatch[1],
      repo: urlMatch[2].replace(/\.git$/i, ''),
    };
  }

  const slashMatch = raw.match(/^([^/\s]+)\/([^/\s?#]+)$/);
  if (slashMatch) {
    return {
      owner: slashMatch[1],
      repo: slashMatch[2].replace(/\.git$/i, ''),
    };
  }

  if (/^[^/\s]+$/.test(raw) && fallbackOwner) {
    return {
      owner: fallbackOwner,
      repo: raw.replace(/\.git$/i, ''),
    };
  }

  return null;
}

async function githubFetchJson(url) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ExpressiveProfile-App',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const resp = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
  const text = await resp.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!resp.ok) {
    const message = json?.message || `GitHub API returned ${resp.status}`;
    const err = new Error(message);
    err.status = resp.status;
    throw err;
  }
  return json;
}

function normalizeGitHubRepo(ghRepo) {
  return {
    name: ghRepo.name,
    fullName: ghRepo.full_name,
    url: ghRepo.html_url,
    text: ghRepo.description || '',
    fork: Boolean(ghRepo.fork),
    stars: Number(ghRepo.stargazers_count || 0),
    language: ghRepo.language || null,
    topics: Array.isArray(ghRepo.topics) ? ghRepo.topics : [],
  };
}

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/data', (_req, res) => {
  try {
    const state = readState();
    res.json({
      ...state,
      socialLayout: getSocialLayout(state.profile),
      iconOptions: getIconOptions(),
      version: assetVersion,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to read profile data' });
  }
});

app.put('/api/profile', (req, res) => {
  try {
    const current = readState();
    const nextProfile = req.body?.profile && typeof req.body.profile === 'object' ? req.body.profile : current.profile;
    const nextData = req.body?.data && typeof req.body.data === 'object' ? req.body.data : current.data;

    if (!nextProfile.login) {
      return res.status(400).json({ error: 'profile.login is required' });
    }

    const saved = writeState(nextProfile, nextData);
    res.json({
      ok: true,
      ...saved,
      socialLayout: getSocialLayout(saved.profile),
      iconOptions: getIconOptions(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to save profile data' });
  }
});

app.post('/api/github/fetch-repo', async (req, res) => {
  try {
    const { profile } = readState();
    const spec = parseRepoSpec(req.body?.repo, req.body?.defaultOwner || profile.login || 'Ayush9942');
    if (!spec) {
      return res.status(400).json({ error: 'Provide a valid GitHub repo URL, owner/repo, or repo name.' });
    }
    const ghRepo = await githubFetchJson(
      `https://api.github.com/repos/${encodeURIComponent(spec.owner)}/${encodeURIComponent(spec.repo)}`
    );
    res.json({ ok: true, repo: normalizeGitHubRepo(ghRepo) });
  } catch (err) {
    const status = err.status === 404 ? 404 : err.status === 403 ? 429 : 502;
    res.status(status).json({ error: err.message || 'Failed to fetch repository from GitHub' });
  }
});

app.post('/api/github/fetch-user', async (req, res) => {
  try {
    const { profile } = readState();
    const login = String(req.body?.login || profile.login || '').trim();
    if (!login) {
      return res.status(400).json({ error: 'GitHub username is required.' });
    }
    const ghUser = await githubFetchJson(`https://api.github.com/users/${encodeURIComponent(login)}`);
    res.json({
      ok: true,
      user: {
        login: ghUser.login,
        name: ghUser.name || ghUser.login,
        bio: ghUser.bio || '',
        avatarUrl: ghUser.avatar_url || '',
        location: ghUser.location || '',
        blog: ghUser.blog || '',
        followers: Number(ghUser.followers || 0),
        repos: Number(ghUser.public_repos || 0),
      },
    });
  } catch (err) {
    const status = err.status === 404 ? 404 : err.status === 403 ? 429 : 502;
    res.status(status).json({ error: err.message || 'Failed to fetch user from GitHub' });
  }
});

app.post('/api/github/sync', async (req, res) => {
  try {
    const { profile, data } = readState();
    const login = String(req.body?.login || profile.login || 'Ayush9942').trim();
    const warnings = [];

    const [ghUser, ghRepos] = await Promise.all([
      githubFetchJson(`https://api.github.com/users/${encodeURIComponent(login)}`),
      githubFetchJson(`https://api.github.com/users/${encodeURIComponent(login)}/repos?per_page=100&sort=updated`),
    ]);

    const excludedSet = new Set(
      (Array.isArray(profile.projects?.excluded) ? profile.projects.excluded : [])
        .map((s) => String(s || '').trim().toLowerCase())
        .filter(Boolean)
    );

    const normalizedUserRepos = Array.isArray(ghRepos)
      ? ghRepos
          .map(normalizeGitHubRepo)
          .filter((r) => !excludedSet.has(String(r.name || '').toLowerCase()) && !excludedSet.has(String(r.fullName || '').toLowerCase()))
          .sort((a, b) => b.stars - a.stars)
      : [];

    const repoByLowerFullName = new Map();
    for (const r of normalizedUserRepos) {
      if (r.fullName) repoByLowerFullName.set(r.fullName.toLowerCase(), r);
      repoByLowerFullName.set(`${login}/${r.name}`.toLowerCase(), r);
    }

    // Refresh existing pins (including external org repos like Clash-Projects/aperture)
    const existingPins = Array.isArray(data.pins) ? data.pins : [];
    const refreshedPins = [];
    for (const pin of existingPins) {
      const spec = parseRepoSpec(pin.fullName || pin.url || pin.name, login);
      if (!spec) {
        refreshedPins.push(pin);
        continue;
      }
      const key = `${spec.owner}/${spec.repo}`.toLowerCase();
      if (repoByLowerFullName.has(key)) {
        refreshedPins.push(repoByLowerFullName.get(key));
        continue;
      }
      try {
        const fetched = await githubFetchJson(
          `https://api.github.com/repos/${encodeURIComponent(spec.owner)}/${encodeURIComponent(spec.repo)}`
        );
        const normalized = normalizeGitHubRepo(fetched);
        repoByLowerFullName.set(key, normalized);
        refreshedPins.push(normalized);
      } catch (e) {
        warnings.push(`Could not refresh ${spec.owner}/${spec.repo}: ${e.message}`);
        refreshedPins.push(pin);
      }
    }

    // Ensure extraStarRepos (including Clash-Projects/aperture) are always fetched and counted
    const extraStarSpecs = [
      'Clash-Projects/aperture',
      ...(Array.isArray(profile.stats?.extraStarRepos) ? profile.stats.extraStarRepos : []),
      ...(Array.isArray(profile.projects?.extraStarRepos) ? profile.projects.extraStarRepos : []),
    ];
    const extraReposList = [];
    for (const rawSpec of extraStarSpecs) {
      const spec = parseRepoSpec(rawSpec, login);
      if (!spec) continue;
      const key = `${spec.owner}/${spec.repo}`.toLowerCase();
      if (repoByLowerFullName.has(key)) {
        extraReposList.push(repoByLowerFullName.get(key));
        continue;
      }
      try {
        const fetched = await githubFetchJson(
          `https://api.github.com/repos/${encodeURIComponent(spec.owner)}/${encodeURIComponent(spec.repo)}`
        );
        const normalized = normalizeGitHubRepo(fetched);
        repoByLowerFullName.set(key, normalized);
        extraReposList.push(normalized);
      } catch (e) {
        warnings.push(`Could not refresh extra star repo ${spec.owner}/${spec.repo}: ${e.message}`);
      }
    }

    // Merge external pins into `all` while keeping pins first if they aren't user-owned
    const allList = [];
    const seenUrls = new Set();
    for (const p of refreshedPins) {
      const u = (p.url || '').toLowerCase();
      if (u && !seenUrls.has(u)) {
        seenUrls.add(u);
        allList.push(p);
      }
    }
    for (const r of normalizedUserRepos) {
      const u = (r.url || '').toLowerCase();
      if (u && !seenUrls.has(u)) {
        seenUrls.add(u);
        allList.push(r);
      }
    }

    // Compute stars across non-fork user repos + extraStarRepos (e.g. Clash-Projects/aperture), deduplicated
    const starSeenUrls = new Set();
    let totalStars = 0;
    for (const r of [...allList, ...extraReposList]) {
      if (r.fork) continue;
      const u = (r.url || r.fullName || r.name || '').toLowerCase();
      if (u && !starSeenUrls.has(u)) {
        starSeenUrls.add(u);
        totalStars += Number(r.stars || 0);
      }
    }

    // Try refreshing top language breakdown from non-fork repos (best effort)
    let nextLanguages = data.languages;
    try {
      const ownSourceRepos = ghRepos.filter((r) => !r.fork && r.languages_url).slice(0, 12);
      const langTotals = {};
      const langResults = await Promise.allSettled(
        ownSourceRepos.map((r) => githubFetchJson(r.languages_url))
      );
      let anySucceeded = false;
      for (const result of langResults) {
        if (result.status === 'fulfilled' && result.value && typeof result.value === 'object') {
          anySucceeded = true;
          for (const [langName, bytes] of Object.entries(result.value)) {
            langTotals[langName] = (langTotals[langName] || 0) + Number(bytes || 0);
          }
        }
      }
      const sortedLangs = Object.entries(langTotals)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6);
      if (anySucceeded && sortedLangs.length > 0) {
        nextLanguages = sortedLangs;
      }
    } catch {
      // Keep existing languages if rate-limited
    }

    const nextProfile = {
      ...profile,
      login: ghUser.login || login,
      projects: {
        ...(profile.projects || {}),
        repos: refreshedPins.map((p) => p.fullName || p.name),
      },
    };

    const nextData = {
      ...data,
      stars: totalStars || data.stars,
      repos: Number(ghUser.public_repos ?? normalizedUserRepos.length),
      followers: Number(ghUser.followers ?? data.followers),
      languages: nextLanguages,
      pins: refreshedPins,
      all: allList,
    };

    const saved = writeState(nextProfile, nextData);
    res.json({
      ok: true,
      ...saved,
      socialLayout: getSocialLayout(saved.profile),
      iconOptions: getIconOptions(),
      warnings,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    const status = err.status === 404 ? 404 : err.status === 403 ? 429 : 502;
    res.status(status).json({ error: err.message || 'GitHub sync failed' });
  }
});

app.use((_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
