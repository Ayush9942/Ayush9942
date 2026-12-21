import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ASSETS_DIR = path.join(__dirname, 'assets');
const ICONS_PATH = path.join(__dirname, '.profile', 'icons.json');

let cachedFontStyle = null;
let cachedAvatarHref = null;
let cachedIcons = null;

export function getIcons() {
  if (!cachedIcons) {
    cachedIcons = JSON.parse(fs.readFileSync(ICONS_PATH, 'utf8'));
  }
  return cachedIcons;
}

function getFontStyle() {
  if (cachedFontStyle !== null) return cachedFontStyle;
  const candidates = ['project-imageconv-light.svg', 'about-light.svg', 'hero-light.svg'];
  for (const file of candidates) {
    const full = path.join(ASSETS_DIR, file);
    if (fs.existsSync(full)) {
      const content = fs.readFileSync(full, 'utf8');
      const match = content.match(/<style>[\s\S]*?<\/style>/);
      if (match) {
        cachedFontStyle = match[0];
        return cachedFontStyle;
      }
    }
  }
  cachedFontStyle = `<style>text{font-family:'Google Sans','Segoe UI',Roboto,sans-serif;}</style>`;
  return cachedFontStyle;
}

function getDefaultAvatarHref() {
  if (cachedAvatarHref !== null) return cachedAvatarHref;
  const heroPath = path.join(ASSETS_DIR, 'hero-light.svg');
  if (fs.existsSync(heroPath)) {
    const content = fs.readFileSync(heroPath, 'utf8');
    const match = content.match(/href="(data:image\/[^"]+)"/);
    if (match) {
      cachedAvatarHref = match[1];
      return cachedAvatarHref;
    }
  }
  cachedAvatarHref = '';
  return cachedAvatarHref;
}

export function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

export function slugifyRepo(name) {
  return String(name || 'repo')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'repo';
}

// Approximate text width in px for Google Sans Rounded
function estimateTextWidth(text, fontSize, fontWeight = 500) {
  const s = String(text || '');
  const weightFactor = fontWeight >= 650 ? 1.04 : fontWeight >= 600 ? 1.02 : 1.0;
  let total = 0;
  for (const ch of s) {
    if ('ijlI.,:;\'!| '.includes(ch)) total += 0.34;
    else if ('ft r()-/'.includes(ch)) total += 0.42;
    else if ('mwMW@%'.includes(ch)) total += 0.86;
    else if (ch >= 'A' && ch <= 'Z') total += 0.68;
    else if (ch >= '0' && ch <= '9') total += 0.58;
    else total += 0.56;
  }
  return total * fontSize * weightFactor;
}

function wrapLines(text, maxWidth, fontSize, maxLines = 2) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const words = cleaned.split(' ');
  const lines = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (estimateTextWidth(candidate, fontSize, 400) <= maxWidth) {
      current = candidate;
    } else {
      if (lines.length === maxLines - 1) {
        // Fit as much as possible with ellipsis
        let clipped = current || word;
        if (current && estimateTextWidth(`${current} ${word}…`, fontSize, 400) <= maxWidth) {
          clipped = `${current} ${word}`;
        } else {
          while (clipped.length > 3 && estimateTextWidth(`${clipped}…`, fontSize, 400) > maxWidth) {
            clipped = clipped.slice(0, -1).trimEnd();
          }
          if (words.length > i || !current) clipped += '…';
        }
        lines.push(clipped);
        return lines;
      }
      if (current) {
        lines.push(current);
        current = word;
      } else {
        let piece = word;
        while (piece.length > 3 && estimateTextWidth(`${piece}…`, fontSize, 400) > maxWidth) {
          piece = piece.slice(0, -1);
        }
        lines.push(`${piece}…`);
        current = '';
      }
    }
  }
  if (current) {
    if (lines.length < maxLines) {
      lines.push(current);
    } else if (lines.length === maxLines) {
      let last = lines[maxLines - 1];
      if (!last.endsWith('…')) {
        while (last.length > 3 && estimateTextWidth(`${last}…`, fontSize, 400) > maxWidth) {
          last = last.slice(0, -1).trimEnd();
        }
        lines[maxLines - 1] = `${last}…`;
      }
    }
  }
  return lines;
}

const LANGUAGE_TO_BRAND = {
  typescript: 'typescript',
  javascript: 'javascript',
  python: 'python',
  kotlin: 'kotlin',
  rust: 'rust',
  go: 'go',
  swift: 'swift',
  'c++': 'cplusplus',
  cpp: 'cplusplus',
  dart: 'dart',
  php: 'php',
  html: 'html5',
  html5: 'html5',
  css: 'css',
  vue: 'vuedotjs',
  svelte: 'svelte',
  react: 'react',
  java: 'openjdk',
  'c#': 'dotnet',
  csharp: 'dotnet',
};

function resolveIcon(iconKey, preferFill = true) {
  const icons = getIcons();
  if (!iconKey) {
    return { type: 'symbol', path: icons.symbol['code#fill'] || icons.symbol.code };
  }
  if (iconKey.startsWith('brand:')) {
    const slug = iconKey.slice(6).toLowerCase();
    const brand = icons.brand[slug];
    if (brand) return { type: 'brand', path: brand.d, label: brand.t };
  }
  if (icons.brand[iconKey.toLowerCase()]) {
    const brand = icons.brand[iconKey.toLowerCase()];
    return { type: 'brand', path: brand.d, label: brand.t };
  }
  const symKey = preferFill && icons.symbol[`${iconKey}#fill`] ? `${iconKey}#fill` : iconKey;
  if (icons.symbol[symKey]) {
    return { type: 'symbol', path: icons.symbol[symKey] };
  }
  return { type: 'symbol', path: icons.symbol['code#fill'] || icons.symbol.code };
}

function resolveLanguageIcon(language) {
  const lang = String(language || '').trim().toLowerCase();
  const brandSlug = LANGUAGE_TO_BRAND[lang];
  if (brandSlug) {
    return resolveIcon(`brand:${brandSlug}`);
  }
  return resolveIcon('language', true);
}

// Expressive Material You palette matching existing SVGs
const PALETTE = {
  light: {
    heroBg: '#fceae4',
    cardBg: '#fff1ec',
    tileBg: '#f6e4df',
    tonalBg: '#ffdbce',
    tonalText: '#5d4035',
    tonalIcon: '#71361d',
    accent: '#8e4d32',
    accentSecondary: '#f1e3a8',
    onAccent: '#ffffff',
    text: '#231a16',
    subtext: '#53433e',
    circleBg: '#f1dfd9',
    outline: '#d8c2bb',
    cal: ['#c9a596', '#b1806c', '#9d634b', '#8e4d32'],
    langColors: ['#8e4d32', '#685e30', '#77574b', '#c19786', '#aca085', '#b49c93'],
  },
  dark: {
    heroBg: '#271e1a',
    cardBg: '#231a16',
    tileBg: '#322824',
    tonalBg: '#5d4035',
    tonalText: '#ffdbce',
    tonalIcon: '#ffdbce',
    accent: '#ffb599',
    accentSecondary: '#504724',
    onAccent: '#552009',
    text: '#f1dfd9',
    subtext: '#d8c2bb',
    circleBg: '#3d322f',
    outline: '#53433e',
    cal: ['#9b6d5c', '#bb8774', '#da9d86', '#ffb599'],
    langColors: ['#ffb599', '#d4c78e', '#e7beaf', '#9c6f5e', '#847958', '#8f746a'],
  },
};

function generateScallopPath(cx, cy, rOuter, rInner, lobes = 10, steps = 96) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const r = (rOuter + rInner) / 2 + ((rOuter - rInner) / 2) * Math.cos(lobes * t);
    const x = cx + r * Math.cos(t - Math.PI / 2);
    const y = cy + r * Math.sin(t - Math.PI / 2);
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join(' ') + ' Z';
}

function renderIconElement(iconInfo, cx, cy, targetSize, fill) {
  if (iconInfo.type === 'brand') {
    const scale = targetSize / 24;
    const tx = cx - targetSize / 2;
    const ty = cy - targetSize / 2;
    return `<path d="${iconInfo.path}" fill="${fill}" transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${scale.toFixed(4)})"/>`;
  }
  const scale = targetSize / 960;
  const tx = cx - targetSize / 2;
  const ty = cy + targetSize / 2;
  return `<path d="${iconInfo.path}" fill="${fill}" transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${scale.toFixed(4)})"/>`;
}

export function generateProjectSvg(repo, index, theme, emptyFallback = 'No description yet.', forkLabel = 'Fork') {
  const p = PALETTE[theme];
  const style = getFontStyle();
  const icons = getIcons();
  const name = String(repo.name || 'Repository');
  const desc = String(repo.text || '').trim() || emptyFallback;
  const lang = repo.language ? String(repo.language) : '';
  const stars = Number(repo.stars || 0);
  const isFork = Boolean(repo.fork);
  const delay = index * 0.08;

  const badgeShape = generateScallopPath(52, 52, 30, 26, index % 2 === 0 ? 10 : 8, 96);
  const langIcon = resolveLanguageIcon(lang);
  const arrowPath = icons.symbol['arrow_outward#fill'] || icons.symbol.arrow_outward;
  const starPath = icons.symbol['star#fill'] || icons.symbol.star;

  const lines = wrapLines(desc, 362, 15, 2);

  // Language pill width
  const langWidth = lang ? Math.max(54, Math.round((estimateTextWidth(lang, 13, 500) + 28) * 10) / 10) : 0;
  const forkX = lang ? 24 + langWidth + 8 : 24;
  const forkWidth = isFork ? Math.max(50, Math.round((estimateTextWidth(forkLabel, 13, 500) + 24) * 10) / 10) : 0;

  const starsStr = String(stars);
  const starsWidth = estimateTextWidth(starsStr, 14, 600);
  const starIconTx = 388 - starsWidth - 22;

  const blobFill = theme === 'light' ? '#ffdbce' : '#71361d';
  const blobIconFill = theme === 'light' ? '#71361d' : '#ffdbce';

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="412" height="232" viewBox="0 0 412 232" role="img" aria-label="${escXml(name)}"><title>${escXml(name)}</title>${style}<rect width="412" height="232" rx="28" fill="${p.tileBg}"/><g class="pop" style="animation-delay:${delay.toFixed(2)}s"><path class="spin" d="${badgeShape}" fill="${blobFill}"/></g><g class="pop" style="animation-delay:${(delay + 0.08).toFixed(2)}s">${renderIconElement(langIcon, 52, 52, 26, blobIconFill)}</g><circle cx="372" cy="40" r="18" fill="${p.circleBg}"/><path d="${arrowPath}" fill="${p.subtext}" transform="translate(362.0 50.0) scale(0.0208)"/><text x="24.0" y="116.0" fill="${p.text}" text-anchor="start" style="font-size:23px;font-weight:650;animation-delay:${(delay + 0.10).toFixed(2)}s;" class="up">${escXml(name)}</text>${lines.map((line, li) => `<text x="24.0" y="${(142 + li * 21).toFixed(1)}" fill="${p.subtext}" text-anchor="start" style="font-size:15px;font-weight:400;animation-delay:${(delay + 0.18 + li * 0.05).toFixed(2)}s;" class="up">${escXml(line)}</text>`).join('')}${lang ? `<g class="pop" style="animation-delay:${(delay + 0.30).toFixed(2)}s"><rect x="24" y="184" width="${langWidth}" height="28" rx="10" fill="${p.tonalBg}"/><text x="38.0" y="202.7" fill="${p.tonalText}" text-anchor="start" style="font-size:13px;font-weight:500;">${escXml(lang)}</text></g>` : ''}${isFork ? `<g class="pop" style="animation-delay:${(delay + 0.34).toFixed(2)}s"><rect x="${forkX.toFixed(1)}" y="184" width="${forkWidth}" height="28" rx="10" fill="${p.circleBg}"/><text x="${(forkX + 12).toFixed(1)}" y="202.7" fill="${p.subtext}" text-anchor="start" style="font-size:13px;font-weight:500;">${escXml(forkLabel)}</text></g>` : ''}<g class="pop" style="animation-delay:${(delay + 0.40).toFixed(2)}s"><path d="${starPath}" fill="${p.accent}" transform="translate(${starIconTx.toFixed(1)} 207.0) scale(0.0198)"/><text x="388.0" y="203.0" fill="${p.subtext}" text-anchor="end" style="font-size:14px;font-weight:600;">${escXml(starsStr)}</text></g></svg>`;
}

export function generateHeroSvg(profile, theme) {
  const p = PALETTE[theme];
  const style = getFontStyle();
  const avatarHref = profile.hero?.avatarUrl || getDefaultAvatarHref();
  const greeting = profile.hero?.greeting ?? "Hi, I'm";
  const name = profile.hero?.name ?? profile.login ?? 'User';
  const subtitle = profile.hero?.subtitle ?? '';
  const chips = Array.isArray(profile.hero?.chips) ? profile.hero.chips : [];

  const subLines = wrapLines(subtitle, 500, 19, 2);
  const outerBlob = generateScallopPath(150, 150, 112, 102, 12, 120);
  const avaRing = generateScallopPath(150, 150, 102, 94, 12, 120);
  const avaClip = generateScallopPath(150, 150, 98, 90, 12, 120);
  const decor1 = generateScallopPath(780, 30, 150, 115, 6, 96);
  const decor2 = generateScallopPath(690, 292, 62, 48, 8, 96);
  const decor3 = generateScallopPath(812, 236, 34, 29, 8, 80);

  let chipX = 294;
  const chipSvg = chips
    .map((chip, idx) => {
      const label = String(chip.label || '');
      const w = Math.max(70, Math.round((estimateTextWidth(label, 15, 500) + 52) * 10) / 10);
      const iconInfo = resolveIcon(chip.icon || 'code', true);
      const g = `<g class="pop" style="animation-delay:${(0.6 + idx * 0.1).toFixed(2)}s"><rect x="${chipX.toFixed(1)}" y="236" width="${w}" height="36" rx="10" fill="${p.tonalBg}"/>${renderIconElement(iconInfo, chipX + 23, 254, 18, p.accent)}<text x="${(chipX + 40).toFixed(1)}" y="259.4" fill="${p.tonalText}" text-anchor="start" style="font-size:15px;font-weight:500;">${escXml(label)}</text></g>`;
      chipX += w + 8;
      return g;
    })
    .join('');

  const label = `${greeting} ${name}`.trim();
  const decor1Color = theme === 'light' ? '#ffdbce' : '#3a2b26';
  const decor2Color = theme === 'light' ? '#f1e3a8' : '#4a4124';
  const decor3Color = theme === 'light' ? '#ffdbce' : '#5d4035';

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="840" height="300" viewBox="0 0 840 300" role="img" aria-label="${escXml(label)}"><title>${escXml(label)}</title>${style}<clipPath id="card"><rect width="840" height="300" rx="32"/></clipPath><rect width="840" height="300" rx="32" fill="${p.heroBg}"/><g clip-path="url(#card)"><path class="spin" d="${decor1}" fill="${decor1Color}"/><path class="bob" d="${decor2}" fill="${decor2Color}"/><path class="spin-r" d="${decor3}" fill="${decor3Color}"/></g><path class="spin" d="${outerBlob}" fill="${p.accent}" opacity=".9"/><clipPath id="ava"><path d="${avaClip}"/></clipPath><path d="${avaRing}" fill="${p.heroBg}"/><g class="fade">${avatarHref ? `<image href="${escXml(avatarHref)}" x="50" y="50" width="200" height="200" clip-path="url(#ava)" preserveAspectRatio="xMidYMid slice"/>` : `<circle cx="150" cy="150" r="94" fill="${p.tonalBg}"/>`}</g><text x="294.0" y="92.0" fill="${p.subtext}" text-anchor="start" style="font-size:22px;font-weight:500;animation-delay:0.10s;" class="up">${escXml(greeting)}</text><g class="up" style="animation-delay:0.20s"><text x="291.0" y="156.0" fill="${p.text}" text-anchor="start" style="font-size:68px;font-weight:400;" class="wght">${escXml(name)}</text></g>${subLines.map((line, i) => `<text x="294.0" y="${(194 + i * 26).toFixed(1)}" fill="${p.subtext}" text-anchor="start" style="font-size:19px;font-weight:400;animation-delay:${(0.32 + i * 0.08).toFixed(2)}s;" class="up">${escXml(line)}</text>`).join('')}${chipSvg}</svg>`;
}

export function generateAboutSvg(profile, theme) {
  const p = PALETTE[theme];
  const style = getFontStyle();
  const title = profile.about?.title || 'About me';
  const items = Array.isArray(profile.about?.items) ? profile.about.items : [];
  const height = Math.max(120, 86 + items.length * 54 + 6);
  const badgeShape = generateScallopPath(48, 46, 20, 17.5, 10, 80);
  const headerIcon = resolveIcon('favorite', true);
  const blobFill = theme === 'light' ? '#ffdbce' : '#71361d';

  const rows = items
    .map((item, idx) => {
      const y = 86 + idx * 54;
      const iconInfo = resolveIcon(item.icon || 'person', true);
      return `<g class="up" style="animation-delay:${(0.15 + idx * 0.1).toFixed(2)}s"><rect x="28" y="${y}" width="784" height="46" rx="16" fill="${p.tileBg}"/><circle cx="54" cy="${y + 23}" r="15" fill="${p.tonalBg}"/>${renderIconElement(iconInfo, 54, y + 23, 18, p.tonalText)}<text x="82.0" y="${(y + 29).toFixed(1)}" fill="${p.text}" text-anchor="start" style="font-size:17px;font-weight:500;">${escXml(item.label || '')}</text></g>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="840" height="${height}" viewBox="0 0 840 ${height}" role="img" aria-label="${escXml(title)}"><title>${escXml(title)}</title>${style}<rect width="840" height="${height}" rx="32" fill="${p.cardBg}"/><path class="pop" style="animation-delay:0.00s" d="${badgeShape}" fill="${blobFill}"/><g class="pop" style="animation-delay:0.05s">${renderIconElement(headerIcon, 48, 46, 22, p.tonalIcon)}</g><text x="82.0" y="54.0" fill="${p.text}" text-anchor="start" style="font-size:24px;font-weight:600;animation-delay:0.00s;" class="up">${escXml(title)}</text>${rows}</svg>`;
}

export function generateStackSvg(profile, theme) {
  const p = PALETTE[theme];
  const style = getFontStyle();
  const title = profile.stack?.title || 'Tech stack';
  const groups = Array.isArray(profile.stack?.groups) ? profile.stack.groups : [];
  const badgeShape = generateScallopPath(48, 46, 20, 17.5, 10, 80);
  const headerIcon = resolveIcon('code', true);
  const blobFill = theme === 'light' ? '#ffdbce' : '#71361d';

  let curY = 100;
  let body = '';
  let delay = 0.1;

  for (const group of groups) {
    const gTitle = String(group.title || '').toUpperCase();
    body += `<text x="28.0" y="${curY.toFixed(1)}" fill="${p.subtext}" text-anchor="start" style="font-size:12px;font-weight:600;animation-delay:${delay.toFixed(2)}s;" class="fade" letter-spacing="1.4">${escXml(gTitle)}</text>`;
    curY += 12.5;
    let curX = 28.5;
    const items = Array.isArray(group.items) ? group.items : [];
    for (const item of items) {
      const label = String(item.label || '');
      const chipW = Math.max(66, Math.round((estimateTextWidth(label, 15, 500) + 54) * 10) / 10);
      if (curX + chipW > 812 && curX > 29) {
        curX = 28.5;
        curY += 44;
      }
      const iconInfo = resolveIcon(item.icon || 'code', true);
      body += `<g class="pop" style="animation-delay:${delay.toFixed(2)}s"><rect x="${curX.toFixed(1)}" y="${curY.toFixed(1)}" width="${chipW}" height="35" rx="10" fill="${p.cardBg}" stroke="${p.outline}"/>${renderIconElement(iconInfo, curX + 22.5, curY + 17.5, 18, p.accent)}<text x="${(curX + 39.5).toFixed(1)}" y="${(curY + 22.9).toFixed(1)}" fill="${p.subtext}" text-anchor="start" style="font-size:15px;font-weight:500;">${escXml(label)}</text></g>`;
      curX += chipW + 9;
      delay += 0.05;
    }
    curY += 71.5;
  }

  const height = Math.max(140, Math.round(curY - 12));
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="840" height="${height}" viewBox="0 0 840 ${height}" role="img" aria-label="${escXml(title)}"><title>${escXml(title)}</title>${style}<rect width="840" height="${height}" rx="32" fill="${p.cardBg}"/><path class="pop" style="animation-delay:0.00s" d="${badgeShape}" fill="${blobFill}"/><g class="pop" style="animation-delay:0.05s">${renderIconElement(headerIcon, 48, 46, 22, p.tonalIcon)}</g><text x="82.0" y="54.0" fill="${p.text}" text-anchor="start" style="font-size:24px;font-weight:600;animation-delay:0.00s;" class="up">${escXml(title)}</text>${body}</svg>`;
}

export function generateStatsSvg(profile, data, theme) {
  const p = PALETTE[theme];
  const style = getFontStyle();
  const sCfg = profile.stats || {};
  const title = sCfg.title || 'GitHub activity';
  const showLanguages = sCfg.showLanguages !== false && Array.isArray(data.languages) && data.languages.length > 0;
  const height = showLanguages ? 400 : 312;
  const badgeShape = generateScallopPath(48, 46, 20, 17.5, 10, 80);
  const headerIcon = resolveIcon('monitoring', true);
  const blobFill = theme === 'light' ? '#ffdbce' : '#71361d';

  const tiles = [
    { x: 28, y: 86, val: data.stars ?? 0, label: sCfg.stars || 'Stars earned', icon: 'star', delay: 0.1 },
    { x: 224, y: 86, val: data.contributions ?? 0, label: sCfg.contributions || 'Contributions this year', icon: 'commit', delay: 0.18 },
    { x: 28, y: 192, val: data.repos ?? 0, label: sCfg.repos || 'Public repos', icon: 'book_2', delay: 0.26 },
    { x: 224, y: 192, val: data.followers ?? 0, label: sCfg.followers || 'Followers', icon: 'group', delay: 0.34 },
  ];

  const tilesSvg = tiles
    .map((t) => {
      const tBlob = generateScallopPath(t.x + 34, t.y + 34, 18, 15, 8, 64);
      const tIcon = resolveIcon(t.icon, true);
      return `<g class="up" style="animation-delay:${t.delay.toFixed(2)}s"><rect x="${t.x}" y="${t.y}" width="184" height="96" rx="24" fill="${p.tileBg}"/><path d="${tBlob}" fill="${blobFill}"/>${renderIconElement(tIcon, t.x + 34, t.y + 34, 20, p.tonalIcon)}<text x="${t.x + 62}.0" y="${t.y + 46}.0" fill="${p.text}" text-anchor="start" style="font-size:30px;font-weight:700;">${escXml(t.val)}</text><text x="${t.x + 20}.0" y="${t.y + 78}.0" fill="${p.subtext}" text-anchor="start" style="font-size:14px;font-weight:500;">${escXml(t.label)}</text></g>`;
    })
    .join('');

  // Calendar grid
  const weekdays = String(sCfg.weekdays || 'SMTWTFS').slice(0, 7).padEnd(7, ' ');
  let calSvg = `<text x="432.0" y="100.0" fill="${p.subtext}" text-anchor="start" style="font-size:14px;font-weight:600;animation-delay:0.10s;" class="fade">${escXml(sCfg.calendar || 'Last 21 days')}</text>`;
  for (let c = 0; c < 7; c++) {
    const cx = 432 + c * 55.14 + 24.55;
    calSvg += `<text x="${cx.toFixed(1)}" y="124.0" fill="${p.subtext}" text-anchor="middle" style="font-size:12px;font-weight:600;animation-delay:0.15s;" class="fade">${escXml(weekdays[c])}</text>`;
  }

  const daysGrid = Array.isArray(data.days) ? data.days : [];
  let maxC = 1;
  for (const row of daysGrid) {
    if (!Array.isArray(row)) continue;
    for (const cell of row) {
      if (cell && Number(cell.c) > maxC) maxC = Number(cell.c);
    }
  }

  let cellIdx = 0;
  for (let r = 0; r < 3; r++) {
    const row = Array.isArray(daysGrid[r]) ? daysGrid[r] : [];
    for (let c = 0; c < 7; c++) {
      const cell = row[c];
      const rx = 432 + c * 55.14;
      const ry = 136 + r * 52;
      const cDelay = 0.2 + cellIdx * 0.025;
      cellIdx++;
      if (!cell) {
        calSvg += `<rect class="pop" style="animation-delay:${cDelay.toFixed(3)}s" x="${(rx + 0.8).toFixed(1)}" y="${(ry + 0.75).toFixed(2)}" width="47.6" height="44.5" rx="14" fill="none" stroke="${p.outline}" stroke-width="1.5" stroke-dasharray="4 4"/>`;
      } else {
        const count = Number(cell.c || 0);
        const ratio = maxC > 0 ? count / maxC : 0;
        let fill = p.tileBg;
        let textFill = p.subtext;
        if (count > 0) {
          const level = ratio > 0.75 ? 3 : ratio > 0.45 ? 2 : ratio > 0.18 ? 1 : 0;
          fill = p.cal[level];
          if (level >= 2) textFill = p.onAccent;
        }
        const todayStroke = cell.today ? `<rect x="${(rx - 3).toFixed(1)}" y="${ry - 3}" width="55.1" height="52" rx="17" fill="none" stroke="${p.accent}" stroke-width="2"/>` : '';
        calSvg += `<g class="pop" style="animation-delay:${cDelay.toFixed(3)}s"><rect x="${rx.toFixed(1)}" y="${ry}" width="49.1" height="46" rx="14" fill="${fill}"/>${todayStroke}<text x="${(rx + 24.55).toFixed(1)}" y="${ry + 28}.0" fill="${textFill}" text-anchor="middle" style="font-size:14px;font-weight:600;">${escXml(cell.day ?? '')}</text></g>`;
      }
    }
  }

  let langSvg = '';
  if (showLanguages) {
    const langs = data.languages.slice(0, 6);
    const totalBytes = langs.reduce((acc, item) => acc + Number(item[1] || 0), 0) || 1;
    const totalW = 784 - (langs.length - 1) * 4;
    let barX = 28;
    let bars = '';
    let legend = '';
    let legX = 33;
    langs.forEach((item, idx) => {
      const lName = String(item[0] || '');
      const val = Number(item[1] || 0);
      const pct = (val / totalBytes) * 100;
      const w = Math.max(6, (val / totalBytes) * totalW);
      const color = p.langColors[idx % p.langColors.length];
      bars += `<rect x="${barX.toFixed(1)}" y="334" width="${w.toFixed(1)}" height="14" rx="7" fill="${color}"/>`;
      barX += w + 4;
      const label = `${lName} ${pct.toFixed(1)}%`;
      legend += `<g class="fade" style="animation-delay:${(0.6 + idx * 0.06).toFixed(2)}s"><circle cx="${legX.toFixed(1)}" cy="367" r="5" fill="${color}"/><text x="${(legX + 10).toFixed(1)}" y="372.0" fill="${p.subtext}" text-anchor="start" style="font-size:14px;font-weight:500;">${escXml(label)}</text></g>`;
      legX += estimateTextWidth(label, 14, 500) + 26;
    });
    langSvg = `<text x="28.0" y="322.0" fill="${p.subtext}" text-anchor="start" style="font-size:14px;font-weight:600;animation-delay:0.30s;" class="fade">${escXml(sCfg.languages || 'Languages across my repositories')}</text><g class="grow" style="animation-delay:.4s">${bars}</g>${legend}`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="840" height="${height}" viewBox="0 0 840 ${height}" role="img" aria-label="${escXml(title)}"><title>${escXml(title)}</title>${style}<rect width="840" height="${height}" rx="32" fill="${p.cardBg}"/><path class="pop" style="animation-delay:0.00s" d="${badgeShape}" fill="${blobFill}"/><g class="pop" style="animation-delay:0.05s">${renderIconElement(headerIcon, 48, 46, 22, p.tonalIcon)}</g><text x="82.0" y="54.0" fill="${p.text}" text-anchor="start" style="font-size:24px;font-weight:600;animation-delay:0.00s;" class="up">${escXml(title)}</text>${tilesSvg}${calSvg}${langSvg}</svg>`;
}

export function generateStreakSvg(profile, data, theme) {
  const p = PALETTE[theme];
  const style = getFontStyle();
  const stCfg = profile.streak || {};
  const title = stCfg.title || 'Streak';
  const daysWord = stCfg.days || 'days';
  const curVal = String(data.streak?.current ?? 0);
  const longVal = String(data.streak?.longest ?? 0);
  const badgeShape = generateScallopPath(48, 46, 20, 17.5, 10, 80);
  const fireIcon = resolveIcon('local_fire_department', true);
  const trophyIcon = resolveIcon('trophy', true);
  const blobFill = theme === 'light' ? '#ffdbce' : '#71361d';

  const leftBlob = generateScallopPath(80, 136, 30, 26, 10, 88);
  const rightBlob = generateScallopPath(478, 136, 30, 22, 12, 88);
  const curDaysX = 128 + estimateTextWidth(curVal, 40, 700) + 6;
  const longDaysX = 526 + estimateTextWidth(longVal, 40, 700) + 6;

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="840" height="214" viewBox="0 0 840 214" role="img" aria-label="${escXml(title)}"><title>${escXml(title)}</title>${style}<rect width="840" height="214" rx="32" fill="${p.cardBg}"/><path class="pop" style="animation-delay:0.00s" d="${badgeShape}" fill="${blobFill}"/><g class="pop" style="animation-delay:0.05s">${renderIconElement(fireIcon, 48, 46, 22, p.tonalIcon)}</g><text x="82.0" y="54.0" fill="${p.text}" text-anchor="start" style="font-size:24px;font-weight:600;animation-delay:0.00s;" class="up">${escXml(title)}</text><g class="up" style="animation-delay:0.10s"><rect x="28" y="86" width="386" height="100" rx="26" fill="${p.tonalBg}"/><g class="pop" style="animation-delay:0.20s"><path class="spin" d="${leftBlob}" fill="${p.accent}"/></g>${renderIconElement(fireIcon, 80, 136, 28, p.onAccent)}<text x="128.0" y="142.0" fill="${p.tonalText}" text-anchor="start" style="font-size:40px;font-weight:700;">${escXml(curVal)}</text><text x="${curDaysX.toFixed(1)}" y="142.0" fill="${p.tonalText}" text-anchor="start" style="font-size:16px;font-weight:600;">${escXml(daysWord)}</text><text x="128.0" y="166.0" fill="${p.tonalText}" text-anchor="start" style="font-size:15px;font-weight:500;">${escXml(stCfg.current || 'Current streak')}</text></g><g class="up" style="animation-delay:0.20s"><rect x="426" y="86" width="386" height="100" rx="26" fill="${p.tileBg}"/><g class="pop" style="animation-delay:0.30s"><path class="spin-r" d="${rightBlob}" fill="${p.tonalBg}"/></g>${renderIconElement(trophyIcon, 478, 136, 28, p.tonalText)}<text x="526.0" y="142.0" fill="${p.text}" text-anchor="start" style="font-size:40px;font-weight:700;">${escXml(longVal)}</text><text x="${longDaysX.toFixed(1)}" y="142.0" fill="${p.text}" text-anchor="start" style="font-size:16px;font-weight:600;">${escXml(daysWord)}</text><text x="526.0" y="166.0" fill="${p.subtext}" text-anchor="start" style="font-size:15px;font-weight:500;">${escXml(stCfg.longest || 'Longest this year')}</text></g></svg>`;
}

export function generateButtonSvg(btn, index, theme) {
  const p = PALETTE[theme];
  const style = getFontStyle();
  const label = String(btn.label || 'Link');
  const isFilled = (btn.style || 'filled') === 'filled';
  const bg = isFilled ? p.accent : p.tonalBg;
  const fg = isFilled ? p.onAccent : p.tonalText;
  const width = Math.max(120, Math.round((estimateTextWidth(label, 17, 600) + 84) * 100) / 100);
  const iconInfo = resolveIcon(btn.icon || 'language', true);

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="56" viewBox="0 0 ${width} 56" role="img" aria-label="${escXml(label)}"><title>${escXml(label)}</title>${style}<g class="pop" style="animation-delay:${(index * 0.08).toFixed(2)}s"><rect width="${width}" height="56" rx="28" fill="${bg}"/>${renderIconElement(iconInfo, 39, 28, 22, fg)}<text x="60.0" y="34.0" fill="${fg}" text-anchor="start" style="font-size:17px;font-weight:600;">${escXml(label)}</text></g></svg>`;
}

export function getSocialLabel(item) {
  if (item.label) return String(item.label);
  const icon = String(item.icon || '');
  if (icon.startsWith('brand:')) {
    const slug = icon.slice(6).toLowerCase();
    const icons = getIcons();
    if (icons.brand[slug]?.t) return icons.brand[slug].t;
    return slug.charAt(0).toUpperCase() + slug.slice(1);
  }
  return 'Social';
}

export function generateSocialSvg(item, index, theme) {
  const p = PALETTE[theme];
  const style = getFontStyle();
  const label = getSocialLabel(item);
  const pillW = Math.max(110, Math.round((estimateTextWidth(label, 16, 600) + 72) * 10) / 10);
  const w = Math.round((pillW + 10) * 100) / 100;
  const iconInfo = resolveIcon(item.icon || 'language', true);

  return {
    width: w,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="88" viewBox="0 0 ${w} 88" role="img" aria-label="${escXml(label)}"><title>${escXml(label)}</title>${style}<rect width="${(w + 1).toFixed(2)}" height="88" fill="${p.cardBg}"/><g transform="translate(4 20)"><g class="pop" style="animation-delay:${(index * 0.06).toFixed(2)}s"><rect x="1" y="1" width="${pillW}" height="46" rx="24" fill="${p.tonalBg}"/>${renderIconElement(iconInfo, 30, 24, 24, p.tonalText)}<text x="52.0" y="30.0" fill="${p.tonalText}" text-anchor="start" style="font-size:16px;font-weight:600;">${escXml(label)}</text></g></g></svg>`,
  };
}

export function generateSocialBookendSvg(sideWidth, theme, side = 'l') {
  const p = PALETTE[theme];
  const w = Math.max(10, Math.round(sideWidth * 100) / 100);
  const rectX = side === 'r' ? -40 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="88" viewBox="0 0 ${w} 88" role="img" aria-label=""><title></title><rect x="${rectX}" width="${(w + 40).toFixed(1)}" height="88" rx="32" fill="${p.cardBg}"/></svg>`;
}

export function getSocialLayout(profile) {
  const socials = Array.isArray(profile.socials?.items) ? profile.socials.items : [];
  if (socials.length === 0) return { sidePct: 50, items: [] };
  const widths = socials.map((item, idx) => generateSocialSvg(item, idx, 'light').width);
  const totalSocialW = widths.reduce((acc, w) => acc + w, 0);
  const sideW = Math.max(10, (840 - totalSocialW) / 2);
  const fullW = totalSocialW + sideW * 2;
  return {
    sidePct: Number(((sideW / fullW) * 100).toFixed(3)),
    items: widths.map((w) => Number(((w / fullW) * 100).toFixed(3))),
  };
}

export function generateReadme(profile, data) {
  const login = profile.login || 'Ayush9942';
  const heroTitle = `${profile.hero?.greeting || "Hi, I'm"} ${profile.hero?.name || login}`.trim();
  const aboutTitle = profile.about?.title || 'About me';
  const stackTitle = profile.stack?.title || 'Tech stack';
  const statsTitle = profile.stats?.title || 'GitHub activity';
  const streakTitle = profile.streak?.title || 'Streak';

  const socials = Array.isArray(profile.socials?.items) ? profile.socials.items : [];
  let socialsLine = '';
  if (socials.length > 0) {
    const socialMeta = socials.map((item, idx) => {
      const { width } = generateSocialSvg(item, idx, 'light');
      return { item, idx: idx + 1, width, label: getSocialLabel(item).toLowerCase() };
    });
    const totalSocialW = socialMeta.reduce((acc, s) => acc + s.width, 0);
    const sideW = Math.max(10, (840 - totalSocialW) / 2);
    const sidePct = ((sideW / 840) * 100).toFixed(3);
    const midLinks = socialMeta
      .map((s) => {
        const pct = ((s.width / 840) * 100).toFixed(3);
        const img = `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/social-${s.idx}-dark.svg"><img src="assets/social-${s.idx}-light.svg" width="${pct}%" alt="${escXml(s.label)}"></picture>`;
        return s.item.url ? `<a href="${escXml(s.item.url)}">${img}</a>` : img;
      })
      .join('');
    socialsLine = `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/social-l-dark.svg"><img src="assets/social-l-light.svg" width="${sidePct}%" alt=""></picture>${midLinks}<picture><source media="(prefers-color-scheme: dark)" srcset="assets/social-r-dark.svg"><img src="assets/social-r-light.svg" width="${sidePct}%" alt=""></picture>`;
  }

  const pins = Array.isArray(data.pins) ? data.pins : [];
  const projectRows = [];
  for (let i = 0; i < pins.length; i += 2) {
    const pair = pins.slice(i, i + 2);
    const rowHtml = pair
      .map((repo) => {
        const slug = slugifyRepo(repo.name);
        const url = repo.url || `https://github.com/${repo.fullName || `${login}/${repo.name}`}`;
        return `<a href="${escXml(url)}"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/project-${slug}-dark.svg"><img src="assets/project-${slug}-light.svg" width="49%" alt="${escXml(repo.name)}"></picture></a>`;
      })
      .join('&nbsp;');
    projectRows.push(rowHtml);
  }

  const buttons = Array.isArray(profile.buttons?.items) ? profile.buttons.items : [];
  const buttonsLine = buttons
    .map((btn, idx) => {
      const url = btn.url || `https://github.com/${login}?tab=repositories`;
      return `<a href="${escXml(url)}"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/button-${idx + 1}-dark.svg"><img src="assets/button-${idx + 1}-light.svg" width="auto" alt="${escXml(btn.label || 'Button')}"></picture></a>`;
    })
    .join('&nbsp;&nbsp;');

  const hidden = new Set(Array.isArray(profile.hidden) ? profile.hidden : []);
  const order = Array.isArray(profile.order) && profile.order.length
    ? profile.order
    : ['hero', 'socials', 'about', 'projects', 'stack', 'stats', 'streak', 'wave', 'buttons'];

  const blocks = [];
  for (const section of order) {
    if (hidden.has(section)) continue;
    if (section === 'hero') {
      blocks.push(`<picture><source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.svg"><img src="assets/hero-light.svg" width="100%" alt="${escXml(heroTitle)}"></picture>`);
    } else if (section === 'socials' && socialsLine) {
      blocks.push(socialsLine);
    } else if (section === 'about') {
      blocks.push(`<picture><source media="(prefers-color-scheme: dark)" srcset="assets/about-dark.svg"><img src="assets/about-light.svg" width="100%" alt="${escXml(aboutTitle)}"></picture>`);
    } else if (section === 'projects') {
      for (const row of projectRows) blocks.push(row);
    } else if (section === 'stack') {
      blocks.push(`<picture><source media="(prefers-color-scheme: dark)" srcset="assets/stack-dark.svg"><img src="assets/stack-light.svg" width="100%" alt="${escXml(stackTitle)}"></picture>`);
    } else if (section === 'stats') {
      blocks.push(`<picture><source media="(prefers-color-scheme: dark)" srcset="assets/stats-dark.svg"><img src="assets/stats-light.svg" width="100%" alt="${escXml(statsTitle)}"></picture>`);
    } else if (section === 'streak') {
      blocks.push(`<picture><source media="(prefers-color-scheme: dark)" srcset="assets/streak-dark.svg"><img src="assets/streak-light.svg" width="100%" alt="${escXml(streakTitle)}"></picture>`);
    } else if (section === 'wave') {
      blocks.push(`<picture><source media="(prefers-color-scheme: dark)" srcset="assets/wave-dark.svg"><img src="assets/wave-light.svg" width="100%" alt=""></picture>`);
    } else if (section === 'buttons' && buttonsLine) {
      blocks.push(buttonsLine);
    }
  }

  blocks.push(`<a href="https://metawka.github.io/expressive-profile/?from=${escXml(login)}"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/credit-dark.svg"><img src="assets/credit-light.svg" width="auto" alt="Made with Expressive Profile"></picture></a>`);

  return `<div align="center">\n\n${blocks.join('\n\n')}\n\n</div>\n`;
}

export function syncAssetsAndReadme(profile, data) {
  if (!fs.existsSync(ASSETS_DIR)) fs.mkdirSync(ASSETS_DIR, { recursive: true });
  getFontStyle();
  getDefaultAvatarHref();

  const emptyFallback = profile.projects?.empty || 'No description yet.';
  const forkLabel = profile.projects?.fork || 'Fork';
  const pins = Array.isArray(data.pins) ? data.pins : [];

  // Track generated project, button, and social filenames so stale ones are removed
  const expectedProjects = new Set();
  pins.forEach((repo, index) => {
    const slug = slugifyRepo(repo.name);
    for (const theme of ['light', 'dark']) {
      const file = `project-${slug}-${theme}.svg`;
      expectedProjects.add(file);
      fs.writeFileSync(path.join(ASSETS_DIR, file), generateProjectSvg(repo, index, theme, emptyFallback, forkLabel));
    }
  });

  const buttons = Array.isArray(profile.buttons?.items) ? profile.buttons.items : [];
  const expectedButtons = new Set();
  buttons.forEach((btn, index) => {
    for (const theme of ['light', 'dark']) {
      const file = `button-${index + 1}-${theme}.svg`;
      expectedButtons.add(file);
      fs.writeFileSync(path.join(ASSETS_DIR, file), generateButtonSvg(btn, index, theme));
    }
  });

  const socials = Array.isArray(profile.socials?.items) ? profile.socials.items : [];
  const expectedSocials = new Set();
  let totalSocialW = 0;
  socials.forEach((item, index) => {
    for (const theme of ['light', 'dark']) {
      const file = `social-${index + 1}-${theme}.svg`;
      expectedSocials.add(file);
      const res = generateSocialSvg(item, index, theme);
      if (theme === 'light') totalSocialW += res.width;
      fs.writeFileSync(path.join(ASSETS_DIR, file), res.svg);
    }
  });
  const sideW = Math.max(10, (840 - totalSocialW) / 2);
  for (const theme of ['light', 'dark']) {
    for (const side of ['l', 'r']) {
      const file = `social-${side}-${theme}.svg`;
      expectedSocials.add(file);
      fs.writeFileSync(path.join(ASSETS_DIR, file), generateSocialBookendSvg(sideW, theme, side));
    }
  }

  // Regenerate hero, about, stack, stats, streak
  for (const theme of ['light', 'dark']) {
    fs.writeFileSync(path.join(ASSETS_DIR, `hero-${theme}.svg`), generateHeroSvg(profile, theme));
    fs.writeFileSync(path.join(ASSETS_DIR, `about-${theme}.svg`), generateAboutSvg(profile, theme));
    fs.writeFileSync(path.join(ASSETS_DIR, `stack-${theme}.svg`), generateStackSvg(profile, theme));
    fs.writeFileSync(path.join(ASSETS_DIR, `stats-${theme}.svg`), generateStatsSvg(profile, data, theme));
    fs.writeFileSync(path.join(ASSETS_DIR, `streak-${theme}.svg`), generateStreakSvg(profile, data, theme));
  }

  // Remove stale project-*, button-*, social-* SVGs (e.g. project-ammy-chat-bot-*.svg)
  for (const entry of fs.readdirSync(ASSETS_DIR)) {
    if (entry.startsWith('project-') && entry.endsWith('.svg') && !expectedProjects.has(entry)) {
      fs.unlinkSync(path.join(ASSETS_DIR, entry));
    } else if (entry.startsWith('button-') && entry.endsWith('.svg') && !expectedButtons.has(entry)) {
      fs.unlinkSync(path.join(ASSETS_DIR, entry));
    } else if (entry.startsWith('social-') && entry.endsWith('.svg') && !expectedSocials.has(entry)) {
      fs.unlinkSync(path.join(ASSETS_DIR, entry));
    }
  }

  const readme = generateReadme(profile, data);
  fs.writeFileSync(path.join(__dirname, 'README.md'), readme);
  return readme;
}
