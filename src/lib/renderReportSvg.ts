import { WTC_CREST_DATA_URL } from './crestDataUrl';
import { SANGEETH_SIGNATURE_DATA_URL, WIJEKOON_SIGNATURE_DATA_URL } from './signatureDataUrl';
import type { StudioCertificate } from './reportTypes';

export type StudioMode =
  | 'pvc-front'
  | 'pvc-back'
  | 'a4-front'
  | 'a4-back'
  | 'booklet-outside'
  | 'booklet-inside';

function esc(s?: string | null): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapText(text: string | undefined, maxChars: number, maxLines = 12): string[] {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines: string[] = [];
  let cur = '';
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    const test = cur ? `${cur} ${w}` : w;
    if (test.length <= maxChars) {
      cur = test;
    } else if (lines.length < maxLines - 1) {
      if (cur) lines.push(cur);
      cur = w;
    } else {
      // On the final allowed line, keep remaining words cleanly instead of dropping them mid-sentence
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function diamondSvg(cx: number, cy: number, s: number, stroke: string, opacity = 1): string {
  const p = (x: number, y: number) => `${(cx + x * s).toFixed(1)},${(cy + y * s).toFixed(1)}`;
  const sw = Math.max(0.9, s * 0.075).toFixed(2);
  return `<g fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" opacity="${opacity}">
    <polygon points="${p(-1, -0.45)} ${p(-0.55, -1)} ${p(0.55, -1)} ${p(1, -0.45)} ${p(0, 0.95)}" />
    <polyline points="${p(-1, -0.45)} ${p(1, -0.45)}" />
    <polyline points="${p(-0.55, -1)} ${p(-0.3, -0.45)} ${p(0, 0.95)} ${p(0.3, -0.45)} ${p(0.55, -1)}" />
  </g>`;
}

function photoPlaceholderSvg(x: number, y: number, w: number, h: number, label: string): string {
  const cx = x + w / 2;
  const cy = y + h * 0.42;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#FFFFFF" stroke="#C9A243" stroke-width="2" />
    <rect x="${x + 6}" y="${y + 6}" width="${w - 12}" height="${h - 12}" rx="6" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="5 4" />
    ${diamondSvg(cx, cy, Math.min(w, h) * 0.15, '#B08A36', 0.65)}
    <text x="${cx}" y="${y + h * 0.78}" text-anchor="middle" font-size="${Math.max(10, Math.round(w * 0.064))}" font-weight="700" fill="#475569" font-family="Segoe UI, Arial, sans-serif">${esc(label)}</text>`;
}

export function renderPvcFrontSvg(s: StudioCertificate, qrDataUrl?: string): string {
  const hasDual = Boolean(s.incandescentImageUrl);
  const hasQr = Boolean(qrDataUrl);
  const rows: [string, string, string, boolean][] = [
    ['Species', s.species, '#0C1939', true],
    ['Variety', s.variety, '#0C1939', true],
    ['Weight', s.weight, '#0C1939', true],
    ['Dimensions', s.dimensions, '#1E293B', false],
    ['Shape / Cut', s.shapeAndCut, '#1E293B', false],
    ['Color', s.color, '#0C1939', true],
    ['Comments', s.comments || '', '#334155', false],
  ];

  let specHtml = '';
  rows.forEach((r, idx) => {
    const y = 172 + idx * 45.5;
    const valLines = wrapText(r[1], 25, 2);
    const fs = valLines.length > 1 ? 17.5 : valLines[0].length > 22 ? 19 : 21;
    specHtml += `
      <line x1="26" y1="${y + 15}" x2="532" y2="${y + 15}" stroke="#E5D6B5" stroke-width="1" />
      <text x="28" y="${y}" font-size="20" font-weight="700" fill="#475569" font-family="Segoe UI, Arial, sans-serif">${esc(r[0])}</text>
      <text x="168" y="${valLines.length > 1 ? y - 8 : y}" font-size="${fs}" font-weight="${r[3] ? 700 : 500}" fill="${r[2]}" font-family="Segoe UI, Arial, sans-serif">${esc(valLines[0])}</text>
      ${valLines[1] ? `<text x="168" y="${y + 11}" font-size="17" font-weight="${r[3] ? 700 : 500}" fill="${r[2]}" font-family="Segoe UI, Arial, sans-serif">${esc(valLines[1])}</text>` : ''}
    `;
  });

  let rightCol = '';
  if (hasDual && hasQr) {
    rightCol = `
      <rect x="544" y="146" width="90" height="106" rx="8" fill="#FFFFFF" stroke="#C9A243" stroke-width="1.8" />
      ${s.imageUrl ? `<image href="${s.imageUrl}" x="548" y="150" width="82" height="98" preserveAspectRatio="xMidYMid meet" />` : photoPlaceholderSvg(544, 146, 90, 106, 'DAYLIGHT')}
      <text x="589" y="268" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0C1939" font-family="Segoe UI, Arial, sans-serif">DAYLIGHT</text>

      <rect x="642" y="146" width="90" height="106" rx="8" fill="#FFFFFF" stroke="#C9A243" stroke-width="1.8" />
      <image href="${s.incandescentImageUrl}" x="646" y="150" width="82" height="98" preserveAspectRatio="xMidYMid meet" />
      <text x="687" y="268" text-anchor="middle" font-size="10" font-weight="700" fill="#9A6F18" font-family="Segoe UI, Arial, sans-serif">INCANDESCENT</text>

      <rect x="740" y="146" width="96" height="106" rx="8" fill="#FFFFFF" stroke="#DDD0B3" stroke-width="1.5" />
      <image href="${qrDataUrl}" x="744" y="150" width="88" height="98" preserveAspectRatio="xMidYMid meet" />
      <text x="788" y="268" text-anchor="middle" font-size="10.5" font-weight="700" fill="#475569" font-family="Segoe UI, Arial, sans-serif">Scan to verify</text>
    `;
  } else if (hasDual) {
    rightCol = `
      <rect x="550" y="142" width="136" height="150" rx="10" fill="#FFFFFF" stroke="#C9A243" stroke-width="2" />
      ${s.imageUrl ? `<image href="${s.imageUrl}" x="556" y="148" width="124" height="138" preserveAspectRatio="xMidYMid meet" />` : photoPlaceholderSvg(550, 142, 136, 150, 'DAYLIGHT')}
      <text x="618" y="309" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0C1939" font-family="Segoe UI, Arial, sans-serif" letter-spacing="1">DAYLIGHT</text>
      <rect x="696" y="142" width="136" height="150" rx="10" fill="#FFFFFF" stroke="#C9A243" stroke-width="2" />
      <image href="${s.incandescentImageUrl}" x="702" y="148" width="124" height="138" preserveAspectRatio="xMidYMid meet" />
      <text x="764" y="309" text-anchor="middle" font-size="11.5" font-weight="700" fill="#9A6F18" font-family="Segoe UI, Arial, sans-serif" letter-spacing="1">INCANDESCENT</text>
    `;
  } else if (hasQr) {
    rightCol = `
      <rect x="550" y="144" width="136" height="146" rx="10" fill="#FFFFFF" stroke="#C9A243" stroke-width="2" />
      ${s.imageUrl ? `<image href="${s.imageUrl}" x="556" y="150" width="124" height="134" preserveAspectRatio="xMidYMid meet" />` : photoPlaceholderSvg(550, 144, 136, 146, 'STONE PHOTO')}
      <text x="618" y="306" text-anchor="middle" font-size="11" font-weight="600" fill="#64748B" font-family="Segoe UI, Arial, sans-serif">Photo for reference</text>

      <rect x="698" y="144" width="134" height="146" rx="10" fill="#FFFFFF" stroke="#DDD0B3" stroke-width="1.6" />
      <image href="${qrDataUrl}" x="704" y="150" width="122" height="134" preserveAspectRatio="xMidYMid meet" />
      <text x="765" y="306" text-anchor="middle" font-size="11" font-weight="700" fill="#475569" font-family="Segoe UI, Arial, sans-serif">Scan to verify</text>
    `;
  } else {
    rightCol = s.imageUrl
      ? `<rect x="572" y="142" width="240" height="200" rx="12" fill="#FFFFFF" stroke="#C9A243" stroke-width="2.2" />
         <image href="${s.imageUrl}" x="580" y="150" width="224" height="184" preserveAspectRatio="xMidYMid meet" />`
      : photoPlaceholderSvg(572, 142, 240, 200, 'STONE PHOTO');
  }

  const bigTitle = (s.pvcBigTitle || s.variety || '').trim().toUpperCase();
  const titleLines = wrapText(bigTitle, 15, 2);
  const titleFontSize = titleLines.length > 1 ? 24 : bigTitle.length > 13 ? 26 : 30;
  const titleY = hasDual || hasQr ? 356 : 386;
  const dividerY = titleLines.length > 1 ? titleY + 42 : titleY + 18;
  const verifyY = dividerY + 26;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 856 540" width="856" height="540">
    <defs>
      <clipPath id="pvcSpecClip"><rect x="24" y="132" width="514" height="346" /></clipPath>
    </defs>
    <rect width="856" height="540" fill="#FFFFFF" />
    <rect x="0" y="0" width="856" height="84" fill="#0C1939" />
    <rect x="0" y="84" width="856" height="4" fill="#C9A243" />
    <image href="${WTC_CREST_DATA_URL}" x="24" y="12" width="132" height="60" preserveAspectRatio="xMidYMid meet" />
    <text x="172" y="42" font-size="29" font-weight="700" fill="#F5E2A0" font-family="Georgia, serif" letter-spacing="2">WTC GEM LAB</text>
    <text x="172" y="67" font-size="13.5" font-weight="700" fill="#FFFFFF" font-family="Segoe UI, Arial, sans-serif" letter-spacing="2.4">GEMSTONE IDENTIFICATION REPORT</text>

    <rect x="0" y="88" width="856" height="44" fill="#FAF8F2" />
    <line x1="0" y1="132" x2="856" y2="132" stroke="#DFC996" stroke-width="1.5" />
    <text x="28" y="117" font-size="21" font-weight="700" fill="#475569" font-family="Segoe UI, Arial, sans-serif">Report No: <tspan fill="#0C1939">${esc(s.reportNumber)}</tspan></text>
    <text x="828" y="117" text-anchor="end" font-size="21" font-weight="700" fill="#475569" font-family="Segoe UI, Arial, sans-serif">Date: <tspan fill="#0C1939">${esc(s.issueDate)}</tspan></text>

    <g clip-path="url(#pvcSpecClip)">${specHtml}</g>
    ${rightCol}

    <text x="692" y="${titleY}" text-anchor="middle" font-size="${titleFontSize}" font-weight="800" fill="#0C1939" font-family="Georgia, serif" letter-spacing="0.8">${esc(titleLines[0] || '')}</text>
    ${titleLines[1] ? `<text x="692" y="${titleY + 28}" text-anchor="middle" font-size="${titleFontSize}" font-weight="800" fill="#0C1939" font-family="Georgia, serif" letter-spacing="0.8">${esc(titleLines[1])}</text>` : ''}
    <line x1="596" y1="${dividerY}" x2="788" y2="${dividerY}" stroke="#C9A243" stroke-width="1.6" />
    <text x="692" y="${verifyY}" text-anchor="middle" font-size="15.5" font-weight="700" fill="#475569" font-family="Segoe UI, Arial, sans-serif">Verify: ${esc(s.verifyUrl || 'wtcgemlab.lk/verify')}</text>

    <line x1="24" y1="482" x2="832" y2="482" stroke="#C9A243" stroke-width="1.8" />
    <line x1="24" y1="487" x2="832" y2="487" stroke="#0C1939" stroke-width="2.2" />
    <text x="428" y="519" text-anchor="middle" font-size="18.5" font-weight="700" fill="#0C1939" font-family="Segoe UI, Arial, sans-serif">${esc(s.website || 'wtcgemlab.lk')}   •   World Trade Center, Colombo 01   •   ${esc(s.phone || '+94 77 577 3246')}</text>
  </svg>`;
}

export function renderPvcBackSvg(s: StudioCertificate): string {
  const p1 = wrapText(s.condP1, 108, 4);
  const p2 = wrapText(s.condP2, 108, 2);
  const p3 = wrapText(s.condP3, 108, 3);
  const allLines = [...p1, '', ...p2, '', ...p3];
  const lineCount = allLines.filter(Boolean).length;
  const lineStep = lineCount > 8 ? 13.8 : 15;
  const fontSize = lineCount > 8 ? 11.4 : 12.2;
  let condSvg = '';
  let cy = 228;
  for (const line of allLines) {
    if (!line) {
      cy += 4;
      continue;
    }
    condSvg += `<text x="62" y="${cy}" font-size="${fontSize}" fill="#0C1939" font-family="Segoe UI, Arial, sans-serif">${esc(line)}</text>`;
    cy += lineStep;
  }
  const pvcGem1Name = (s.gemologistName || 'Sangeeth Fernando').trim();
  const pvcGem1Title = (s.gemologistTitle || 'Gemmologist (UOM)').trim();
  const pvcGem2Name = (s.secondGemologistName || 'S. Wijekoon').trim();
  const pvcGem2TitleLines = wrapText(
    s.secondGemologistTitle || 'BSc.(special) in Mineral Resources and Technology (UWU), Gemology (GJRTI)',
    48,
    2
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 856 540" width="856" height="540">
    <rect width="856" height="540" fill="#FFFFFF" />
    <rect x="0" y="0" width="856" height="5" fill="#B08A36" />
    <g stroke="#B08A36" stroke-width="2" fill="none" opacity="0.65">
      <polyline points="20,42 20,20 42,20" />
      <polyline points="836,42 836,20 814,20" />
      <polyline points="20,456 20,478 42,478" />
      <polyline points="836,456 836,478 814,478" />
    </g>
    <image href="${WTC_CREST_DATA_URL}" x="348" y="12" width="160" height="62" preserveAspectRatio="xMidYMid meet" />
    <text x="428" y="92" text-anchor="middle" font-size="16" font-weight="700" fill="#B08A36" font-family="Georgia, serif" letter-spacing="8">${esc(s.brandTop || 'W T C')}</text>
    <text x="428" y="138" text-anchor="middle" font-size="44" font-weight="800" fill="#0C1939" font-family="Georgia, serif" letter-spacing="4">${esc(s.brandMain || 'GEM LAB')}</text>
    <text x="428" y="162" text-anchor="middle" font-size="12" font-weight="700" fill="#64748B" font-family="Segoe UI, Arial, sans-serif" letter-spacing="3">GEMOLOGICAL LABORATORY  •  ${esc(s.brandMotto || 'ANALYSE • IDENTIFY • ASSURE')}</text>

    <rect x="44" y="176" width="768" height="170" rx="12" fill="#FAF9F5" stroke="#DFC996" stroke-width="1.6" />
    <text x="428" y="199" text-anchor="middle" font-size="13" font-weight="700" fill="#B08A36" font-family="Georgia, serif" letter-spacing="2.2">${esc(s.condTitle || 'EXAMINATION SCOPE & REPORT CONDITIONS')}</text>
    <line x1="68" y1="209" x2="788" y2="209" stroke="#E5D6B5" stroke-width="1.1" />
    ${condSvg}

    <!-- Dual Official Gemologist Signatures on Back Side -->
    <image href="${SANGEETH_SIGNATURE_DATA_URL}" x="154" y="348" width="140" height="58" preserveAspectRatio="xMidYMid meet" />
    <line x1="114" y1="405" x2="334" y2="405" stroke="#0C1939" stroke-width="1.3" />
    <text x="224" y="423" text-anchor="middle" font-size="15.5" font-weight="700" fill="#0C1939" font-family="Georgia, serif">${esc(pvcGem1Name)}</text>
    <text x="224" y="439" text-anchor="middle" font-size="11.5" font-weight="600" fill="#475569" font-family="Segoe UI, Arial, sans-serif">${esc(pvcGem1Title)}</text>

    <image href="${WIJEKOON_SIGNATURE_DATA_URL}" x="546" y="348" width="144" height="58" preserveAspectRatio="xMidYMid meet" />
    <line x1="498" y1="405" x2="738" y2="405" stroke="#0C1939" stroke-width="1.3" />
    <text x="618" y="423" text-anchor="middle" font-size="15.5" font-weight="700" fill="#0C1939" font-family="Georgia, serif">${esc(pvcGem2Name)}</text>
    <text x="618" y="437" text-anchor="middle" font-size="10.2" font-weight="600" fill="#475569" font-family="Segoe UI, Arial, sans-serif">${esc(pvcGem2TitleLines[0] || '')}</text>
    ${pvcGem2TitleLines[1] ? `<text x="618" y="450" text-anchor="middle" font-size="10.2" font-weight="600" fill="#475569" font-family="Segoe UI, Arial, sans-serif">${esc(pvcGem2TitleLines[1])}</text>` : ''}

    <text x="428" y="471" text-anchor="middle" font-size="13.5" font-weight="600" fill="#475569" font-family="Segoe UI, Arial, sans-serif">${esc(s.address || 'World Trade Center, No. 26, 5th Floor, Colombo 01, Sri Lanka')}</text>
    <line x1="28" y1="482" x2="828" y2="482" stroke="#C9A243" stroke-width="1.6" />
    <line x1="28" y1="487" x2="828" y2="487" stroke="#0C1939" stroke-width="2" />
    <text x="428" y="518" text-anchor="middle" font-size="16.5" font-weight="700" fill="#0C1939" font-family="Segoe UI, Arial, sans-serif">${esc(s.website || 'wtcgemlab.lk')}   |   ${esc(s.email || 'inquiry@wtcgemlab.lk')}   |   ${esc(s.phone || '+94 77 577 3246')}</text>
  </svg>`;
}

export function renderA4FrontSvg(s: StudioCertificate, qrDataUrl?: string): string {
  const cx = 615;
  const cy = 727;
  // Exact 10-field order with Origin and Comments (no Treatment), enlarged ~30% for print clarity
  const idRows: [string, string][] = [
    ['Description', s.itemDescription],
    ['Species', s.species],
    ['Variety', s.variety],
    ['Weight', s.weight],
    ['Shape and Cut', s.shapeAndCut],
    ['Measurements', s.dimensions],
    ['Colour', s.color],
    ['Transparency', s.transparency],
    ['Origin', s.origin || ''],
    ['Comments', s.comments || ''],
  ];

  let idSvg = '';
  let iy = 428;
  for (const r of idRows) {
    const lines = wrapText(r[1], 32, 2);
    idSvg += `
      <text x="34" y="${iy}" font-size="15.2" font-weight="600" fill="#111E38" font-family="Segoe UI, Arial, sans-serif">${esc(r[0])}</text>
      <text x="164" y="${iy}" font-size="15.2" font-weight="700" fill="#111E38" font-family="Segoe UI, Arial, sans-serif">:</text>
      <text x="180" y="${iy}" font-size="15.2" font-weight="600" fill="#0B1B3E" font-family="Segoe UI, Arial, sans-serif">${esc(lines[0])}</text>
      ${lines[1] ? `<text x="180" y="${iy + 15.5}" font-size="14.2" font-weight="600" fill="#0B1B3E" font-family="Segoe UI, Arial, sans-serif">${esc(lines[1])}</text>` : ''}
    `;
    iy += lines[1] ? 34 : 22.5;
  }

  // Laboratory Observations narrative paragraph (enlarged ~30%; Comments is now in Identification rows above)
  const obsFullText = String(s.microscopicObservations || '').trim();
  const obsLines = wrapText(obsFullText, 48, 5);
  let obsSvg = '';
  obsLines.forEach((line, idx) => {
    obsSvg += `<text x="34" y="${720 + idx * 20}" font-size="15.2" font-weight="600" fill="#0B1936" font-family="Georgia, 'Times New Roman', serif">${esc(line)}</text>`;
  });

  // Exact engine-matched right-side photo box with generous clearance above the Gold Seal
  const photoBox = s.incandescentImageUrl
    ? `
      <rect x="463" y="318" width="236" height="130" rx="10" fill="#FFFFFF" stroke="#C9A243" stroke-width="1.8" />
      ${s.imageUrl ? `<image href="${s.imageUrl}" x="469" y="324" width="224" height="118" preserveAspectRatio="xMidYMid meet" />` : photoPlaceholderSvg(463, 318, 236, 130, 'DAYLIGHT')}
      <text x="581" y="461" text-anchor="middle" font-size="9.2" font-weight="700" fill="#0B1B3E" font-family="Segoe UI, Arial, sans-serif" letter-spacing="1.4">DAYLIGHT</text>
      <rect x="463" y="472" width="236" height="130" rx="10" fill="#FFFFFF" stroke="#C9A243" stroke-width="1.8" />
      <image href="${s.incandescentImageUrl}" x="469" y="478" width="224" height="118" preserveAspectRatio="xMidYMid meet" />
      <text x="581" y="615" text-anchor="middle" font-size="9.2" font-weight="700" fill="#9A6F18" font-family="Segoe UI, Arial, sans-serif" letter-spacing="1.4">INCANDESCENT</text>
    `
    : s.imageUrl
    ? `<image href="${s.imageUrl}" x="463" y="326" width="236" height="278" preserveAspectRatio="xMidYMid meet" />`
    : photoPlaceholderSvg(463, 326, 236, 278, 'STONE PHOTOGRAPH');

  const measLines = wrapText(
    s.condP2 || 'Minor variations in weight and measurements may occur due to calibration tolerances or environmental factors. Weight is reported to the nearest 0.01 carat.',
    98,
    2
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 724 1024" width="724" height="1024">
    <defs>
      <linearGradient id="a4Gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6E3A1"/><stop offset="0.35" stop-color="#D4A93F"/><stop offset="0.65" stop-color="#F2D776"/><stop offset="1" stop-color="#9A6F18"/></linearGradient>
      <linearGradient id="a4GoldH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9A6F18"/><stop offset="0.5" stop-color="#F4DA88"/><stop offset="1" stop-color="#9A6F18"/></linearGradient>
      <linearGradient id="a4Navy" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0A1B45"/><stop offset="1" stop-color="#040C24"/></linearGradient>
      <linearGradient id="a4BannerFade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#081633"/><stop offset="0.7" stop-color="#0B1F4D"/><stop offset="1" stop-color="#0B1F4D" stop-opacity="0"/></linearGradient>
      <radialGradient id="a4Seal" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stop-color="#FFF1BE"/><stop offset="0.5" stop-color="#E7BF58"/><stop offset="1" stop-color="#A87A1E"/></radialGradient>
      <path id="a4SealTopArc" d="M ${cx - 60} ${cy} A 60 60 0 0 1 ${cx + 60} ${cy}" />
      <path id="a4SealBotArc" d="M ${cx - 69} ${cy} A 69 69 0 0 0 ${cx + 69} ${cy}" />
      <clipPath id="a4IdClip"><rect x="26" y="410" width="434" height="256" /></clipPath>
      <clipPath id="a4ObsClip"><rect x="26" y="702" width="478" height="134" /></clipPath>
    </defs>

    <rect width="724" height="1024" fill="#FAFBFD" />
    <path d="M0 0 H724 V74 C612 154 470 112 332 52 C222 6 92 22 0 152 Z" fill="url(#a4Navy)" />
    <path d="M724 74 C612 154 470 112 332 52 C222 6 92 22 0 152" fill="none" stroke="url(#a4Gold)" stroke-width="5" />
    <path d="M724 90 C614 172 468 130 328 70 C216 24 90 44 0 172" fill="none" stroke="url(#a4Gold)" stroke-width="1.6" opacity="0.9" />
    <path d="M0 1024 V930 C120 992 262 996 402 970 C540 944 650 912 724 846 V1024 Z" fill="url(#a4Navy)" />
    <path d="M0 930 C120 992 262 996 402 970 C540 944 650 912 724 846" fill="none" stroke="url(#a4Gold)" stroke-width="5" />
    <path d="M0 948 C120 1008 262 1010 402 986 C542 962 652 930 724 868" fill="none" stroke="url(#a4Gold)" stroke-width="1.6" opacity="0.9" />

    <image href="${WTC_CREST_DATA_URL}" x="34" y="74" width="236" height="94.6" preserveAspectRatio="xMidYMid meet" />
    <text x="152" y="198" text-anchor="middle" font-size="24" font-weight="800" fill="#B8872A" font-family="Georgia, serif" letter-spacing="1">WTC GEM LAB</text>
    <text x="152" y="216" text-anchor="middle" font-size="8.8" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif" letter-spacing="2.2">GEMOLOGICAL LABORATORY</text>
    <rect x="277.3" y="104" width="1.4" height="122" fill="url(#a4Gold)" />
    <text x="494" y="166" text-anchor="middle" font-size="24" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif" letter-spacing="0.8">GEMOLOGICAL LABORATORY</text>
    <rect x="300" y="179.2" width="388" height="1.6" fill="url(#a4GoldH)" />
    <text x="494" y="204" text-anchor="middle" font-size="13" font-weight="600" fill="#0B1B3E" font-family="Georgia, serif" letter-spacing="3">${esc(s.brandMotto || 'ANALYSE • IDENTIFY • ASSURE')}</text>

    <rect x="20" y="277.2" width="62" height="1.6" fill="url(#a4GoldH)" />
    <rect x="642" y="277.2" width="62" height="1.6" fill="url(#a4GoldH)" />
    <rect x="88" y="255" width="549" height="46" rx="23" fill="url(#a4Navy)" stroke="url(#a4Gold)" stroke-width="2" />
    <text x="362.5" y="285" text-anchor="middle" font-size="22" font-weight="700" fill="#F5E2A0" font-family="Georgia, serif" letter-spacing="1.2">GEMSTONE IDENTIFICATION REPORT</text>

    <text x="34" y="334" font-size="17.5" font-weight="600" fill="#111E38" font-family="Segoe UI, Arial, sans-serif">Report Number</text>
    <text x="166" y="334" font-size="17.5" font-weight="700" fill="#111E38" font-family="Segoe UI, Arial, sans-serif">:</text>
    <text x="182" y="334" font-size="17.5" font-weight="700" fill="#0B1B3E" font-family="Segoe UI, Arial, sans-serif">${esc(s.reportNumber)}</text>
    <text x="34" y="362" font-size="17.5" font-weight="600" fill="#111E38" font-family="Segoe UI, Arial, sans-serif">Date of Issue</text>
    <text x="166" y="362" font-size="17.5" font-weight="700" fill="#111E38" font-family="Segoe UI, Arial, sans-serif">:</text>
    <text x="182" y="362" font-size="17.5" font-weight="700" fill="#0B1B3E" font-family="Segoe UI, Arial, sans-serif">${esc(s.issueDate)}</text>

    <rect x="22" y="378" width="432" height="30" rx="6" fill="url(#a4BannerFade)" />
    <rect x="22" y="378" width="432" height="1.5" fill="url(#a4Gold)" opacity="0.9" />
    <text x="34" y="399" font-size="17.5" font-weight="700" fill="#F5E2A0" font-family="Georgia, serif" letter-spacing="0.6">GEMSTONE IDENTIFICATION</text>
    <g clip-path="url(#a4IdClip)">${idSvg}</g>
    ${photoBox}

    <rect x="22" y="670" width="480" height="30" rx="6" fill="url(#a4BannerFade)" />
    <rect x="22" y="670" width="480" height="1.5" fill="url(#a4Gold)" opacity="0.9" />
    <text x="34" y="691" font-size="17.5" font-weight="700" fill="#F5E2A0" font-family="Georgia, serif" letter-spacing="0.6">LABORATORY OBSERVATIONS</text>
    <g clip-path="url(#a4ObsClip)">${obsSvg}</g>

    <circle cx="${cx}" cy="${cy}" r="88" fill="url(#a4Seal)" />
    <circle cx="${cx}" cy="${cy}" r="86" fill="none" stroke="#9A6F18" stroke-width="4.5" stroke-dasharray="2.2 2.6" opacity="0.8" />
    <circle cx="${cx}" cy="${cy}" r="76" fill="none" stroke="#7A5410" stroke-width="1.2" />
    <circle cx="${cx}" cy="${cy}" r="50" fill="none" stroke="#7A5410" stroke-width="1.2" />
    <text font-size="7.8" font-weight="700" fill="#4A3208" font-family="Georgia, serif" letter-spacing="0.7">
      <textPath href="#a4SealTopArc" startOffset="50%" text-anchor="middle">AUTHENTIC GEMOLOGICAL REPORT</textPath>
    </text>
    <text font-size="8.4" font-weight="700" fill="#4A3208" font-family="Georgia, serif" letter-spacing="1.0">
      <textPath href="#a4SealBotArc" startOffset="50%" text-anchor="middle">TRUSTED CERTIFICATION</textPath>
    </text>
    ${diamondSvg(cx, cy - 18, 14.5, '#4A3208')}
    <text x="${cx}" y="${cy + 12}" text-anchor="middle" font-size="16" font-weight="800" fill="#3C2806" font-family="Georgia, serif">WTC</text>
    <text x="${cx}" y="${cy + 28}" text-anchor="middle" font-size="11.5" font-weight="800" fill="#3C2806" font-family="Georgia, serif" letter-spacing="0.8">GEM LAB</text>

    ${(() => {
      const g2Lines = wrapText(
        s.secondGemologistTitle || 'BSc.(special) in Mineral Resources and Technology (UWU), Gemology (GJRTI)',
        42,
        2
      );
      return `
    <image href="${SANGEETH_SIGNATURE_DATA_URL}" x="46" y="782" width="136" height="58" preserveAspectRatio="xMidYMid meet" />
    <line x1="30" y1="838" x2="198" y2="838" stroke="#0B1B3E" stroke-width="1.2" />
    <text x="114" y="853" text-anchor="middle" font-size="13.5" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif">${esc(s.gemologistName || 'Sangeeth Fernando')}</text>
    <text x="114" y="867" text-anchor="middle" font-size="10.2" fill="#475569" font-family="Segoe UI, Arial, sans-serif">${esc(s.gemologistTitle || 'Gemmologist (UOM)')}</text>

    <image href="${WIJEKOON_SIGNATURE_DATA_URL}" x="260" y="782" width="136" height="58" preserveAspectRatio="xMidYMid meet" />
    <line x1="240" y1="838" x2="416" y2="838" stroke="#0B1B3E" stroke-width="1.2" />
    <text x="328" y="853" text-anchor="middle" font-size="13.5" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif">${esc(s.secondGemologistName || 'S. Wijekoon')}</text>
    <text x="328" y="866" text-anchor="middle" font-size="8.2" fill="#475569" font-family="Segoe UI, Arial, sans-serif">${esc(g2Lines[0] || '')}</text>
    ${g2Lines[1] ? `<text x="328" y="877" text-anchor="middle" font-size="8.2" fill="#475569" font-family="Segoe UI, Arial, sans-serif">${esc(g2Lines[1])}</text>` : ''}`;
    })()}

    ${qrDataUrl ? `
    <rect x="434" y="778" width="76" height="76" rx="4" fill="#FFFFFF" stroke="#DDD0B3" stroke-width="1" />
    <image href="${qrDataUrl}" x="437" y="781" width="70" height="70" preserveAspectRatio="xMidYMid meet" />
    <text x="472" y="868" text-anchor="middle" font-size="10.5" font-weight="700" fill="#081633" font-family="Georgia, serif">Verify Report</text>
    ` : ''}

    <text x="345" y="892" text-anchor="middle" font-size="7.4" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif">Online Verification: Verify this report anytime at ${esc(s.verifyUrl || 'wtcgemlab.lk/verify')} using Report Number ${esc(s.reportNumber)}.</text>
    <text x="345" y="903" text-anchor="middle" font-size="7.0" fill="#334155" font-family="Georgia, serif">This report expresses the independent gemological opinion of WTC Gem Lab from standard testing; it is not an appraisal or valuation.</text>
    <text x="345" y="913" text-anchor="middle" font-size="7.0" fill="#334155" font-family="Georgia, serif">${esc(measLines[0])}</text>
    ${measLines[1] ? `<text x="345" y="923" text-anchor="middle" font-size="7.0" fill="#334155" font-family="Georgia, serif">${esc(measLines[1])}</text>` : ''}
    <text x="345" y="950" text-anchor="middle" font-size="15" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif">www.${esc(s.website || 'wtcgemlab.lk')}</text>
  </svg>`;
}

export function renderA4BackSvg(s: StudioCertificate): string {
  const p1 = wrapText(s.condP1, 86, 6);
  const p2 = wrapText(s.condP2, 86, 4);
  const p3 = wrapText(s.condP3, 86, 6);
  const all = [...p1, '', ...p2, '', ...p3];
  const nonEmptyCount = all.filter(Boolean).length;
  const lineStep = nonEmptyCount > 11 ? 15.2 : 16.8;
  const fontSize = nonEmptyCount > 11 ? 10.6 : 11.3;
  let condSvg = '';
  let cy = 588;
  for (const line of all) {
    if (!line) {
      cy += 9;
      continue;
    }
    condSvg += `<text x="98" y="${cy}" font-size="${fontSize}" fill="#1E293B" font-family="Segoe UI, Arial, sans-serif">${esc(line)}</text>`;
    cy += lineStep;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 724 1024" width="724" height="1024">
    <defs>
      <linearGradient id="a4bGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6E3A1"/><stop offset="0.35" stop-color="#D4A93F"/><stop offset="0.65" stop-color="#F2D776"/><stop offset="1" stop-color="#9A6F18"/></linearGradient>
      <linearGradient id="a4bGoldH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#C9A243" stop-opacity="0"/><stop offset="0.5" stop-color="#C9A243"/><stop offset="1" stop-color="#C9A243" stop-opacity="0"/></linearGradient>
      <linearGradient id="a4bNavy" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0A1B45"/><stop offset="1" stop-color="#040C24"/></linearGradient>
    </defs>

    <rect width="724" height="1024" fill="#FAFBFD" />
    <rect x="26" y="26" width="672" height="972" rx="10" fill="none" stroke="#C9A243" stroke-width="1.2" opacity="0.55" />
    <rect x="33" y="33" width="658" height="958" rx="7" fill="none" stroke="#0C1939" stroke-width="0.6" opacity="0.2" />

    <path d="M0 0 H724 V134 C624 22 496 10 382 54 C244 108 112 146 0 70 Z" fill="url(#a4bNavy)" />
    <path d="M0 70 C112 146 244 108 382 54 C496 10 624 22 724 134" fill="none" stroke="url(#a4bGold)" stroke-width="4.5" />
    <path d="M0 86 C114 164 248 124 386 70 C500 26 626 42 724 152" fill="none" stroke="url(#a4bGold)" stroke-width="1.4" opacity="0.85" />

    <path d="M0 1024 V864 C84 926 196 958 332 978 C472 998 608 986 724 928 V1024 Z" fill="url(#a4bNavy)" />
    <path d="M0 864 C84 926 196 958 332 978 C472 998 608 986 724 928" fill="none" stroke="url(#a4bGold)" stroke-width="4.5" />
    <path d="M0 884 C86 944 198 974 334 992 C474 1010 608 1000 724 944" fill="none" stroke="url(#a4bGold)" stroke-width="1.4" opacity="0.85" />

    <g stroke="#B08A36" stroke-width="1.8" fill="none" opacity="0.75">
      <polyline points="46,160 46,138 68,138" />
      <polyline points="678,180 678,158 656,158" />
      <polyline points="46,818 46,840 68,840" />
      <polyline points="678,864 678,886 656,886" />
    </g>
    ${diamondSvg(362, 410, 180, '#0C1939', 0.04)}

    <image href="${WTC_CREST_DATA_URL}" x="244" y="172" width="236" height="96" preserveAspectRatio="xMidYMid meet" />
    <text x="362" y="302" text-anchor="middle" font-size="22" font-weight="700" fill="#B08A36" font-family="Georgia, serif" letter-spacing="10">${esc(s.brandTop || 'W T C')}</text>
    <text x="362" y="366" text-anchor="middle" font-size="60" font-weight="800" fill="#0B1B3E" font-family="Georgia, serif" letter-spacing="5">${esc(s.brandMain || 'GEM LAB')}</text>
    <rect x="130" y="392" width="204" height="1.5" fill="url(#a4bGoldH)" />
    ${diamondSvg(362, 392, 10, '#B08A36', 1)}
    <rect x="390" y="392" width="204" height="1.5" fill="url(#a4bGoldH)" />
    <text x="362" y="428" text-anchor="middle" font-size="13.5" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif" letter-spacing="2.8">${esc(s.brandFull || 'WORLD TRADE CENTER GEMOLOGICAL LABORATORY')}</text>
    <text x="362" y="454" text-anchor="middle" font-size="12" font-weight="700" fill="#9A6F18" font-family="Georgia, serif" letter-spacing="4">${esc(s.brandMotto || 'ANALYSE • IDENTIFY • ASSURE')}</text>
    <rect x="252" y="472" width="220" height="28" rx="14" fill="#FFFFFF" stroke="#C9A243" stroke-width="1.2" />
    <text x="362" y="490" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif" letter-spacing="2.6">${esc(s.brandLocation || 'COLOMBO • SRI LANKA')}</text>

    <rect x="74" y="528" width="576" height="262" rx="12" fill="#FFFFFF" stroke="#DFC996" stroke-width="1.5" />
    <text x="362" y="556" text-anchor="middle" font-size="11.5" font-weight="700" fill="#9A6F18" font-family="Georgia, serif" letter-spacing="2.2">${esc(s.condTitle || 'EXAMINATION SCOPE & REPORT CONDITIONS')}</text>
    <line x1="98" y1="568" x2="626" y2="568" stroke="#E5D6B5" stroke-width="1" />
    ${condSvg}

    <text x="362" y="820" text-anchor="middle" font-size="12" font-weight="600" fill="#334155" font-family="Segoe UI, Arial, sans-serif">${esc(s.address || 'World Trade Center, No. 26, 5th Floor, Colombo 01, Sri Lanka')}</text>
    <line x1="74" y1="832" x2="650" y2="832" stroke="#C9A243" stroke-width="1.2" />
    <line x1="74" y1="836" x2="650" y2="836" stroke="#0C1939" stroke-width="1.8" />
    <text x="362" y="860" text-anchor="middle" font-size="13" font-weight="700" fill="#0C1939" font-family="Segoe UI, Arial, sans-serif">${esc(s.website || 'wtcgemlab.lk')}     |     ${esc(s.email || 'inquiry@wtcgemlab.lk')}     |     ${esc(s.phone || '+94 77 577 3246')}</text>
    <text x="362" y="880" text-anchor="middle" font-size="9.5" fill="#64748B" font-family="Segoe UI, Arial, sans-serif" letter-spacing="1.2">ONLINE REPORT VERIFICATION  •  HTTPS://${esc((s.verifyUrl || 'wtcgemlab.lk/verify').toUpperCase())}</text>
  </svg>`;
}

export function renderBookletOutsideSvg(s: StudioCertificate): string {
  // A4 Landscape 297 x 210 mm -> viewBox 1122 x 794 (Center fold at x = 561)
  // Left Panel (0..561) = Back Cover (Page 4) | Right Panel (561..1122) = Front Cover (Page 1)
  const p1 = wrapText(s.condP1, 66, 6);
  const p2 = wrapText(s.condP2, 66, 4);
  const p3 = wrapText(s.condP3, 66, 6);
  const all = [...p1, '', ...p2, '', ...p3];
  const count = all.filter(Boolean).length;
  const step = count > 12 ? 15 : 16.8;
  const fs = count > 12 ? 10.4 : 11.2;
  let condSvg = '';
  let cy = 322;
  for (const line of all) {
    if (!line) {
      cy += 9;
      continue;
    }
    condSvg += `<text x="64" y="${cy}" font-size="${fs}" fill="#1E293B" font-family="Segoe UI, Arial, sans-serif">${esc(line)}</text>`;
    cy += step;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1122 794" width="1122" height="794">
    <defs>
      <linearGradient id="bkGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6E3A1"/><stop offset="0.35" stop-color="#D4A93F"/><stop offset="0.65" stop-color="#F2D776"/><stop offset="1" stop-color="#9A6F18"/></linearGradient>
      <linearGradient id="bkGoldH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#C9A243" stop-opacity="0"/><stop offset="0.5" stop-color="#C9A243"/><stop offset="1" stop-color="#C9A243" stop-opacity="0"/></linearGradient>
      <linearGradient id="bkNavy" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0A1B45"/><stop offset="1" stop-color="#040C24"/></linearGradient>
    </defs>

    <!-- Pearl-White Epson L8050 Ink-Safe Base -->
    <rect width="1122" height="794" fill="#FAFBFD" />

    <!-- Subtle Center Fold Guide Ticks (x = 561) -->
    <line x1="561" y1="0" x2="561" y2="14" stroke="#94A3B8" stroke-width="0.9" />
    <line x1="561" y1="780" x2="561" y2="794" stroke="#94A3B8" stroke-width="0.9" />
    <line x1="561" y1="24" x2="561" y2="770" stroke="#CBD5E1" stroke-width="0.6" stroke-dasharray="4 6" opacity="0.55" />

    <!-- ==================== LEFT PANEL: BACK COVER (PAGE 4) ==================== -->
    <g>
      <rect x="20" y="20" width="521" height="754" rx="9" fill="none" stroke="#C9A243" stroke-width="1.1" opacity="0.55" />
      <rect x="26" y="26" width="509" height="742" rx="6" fill="none" stroke="#0C1939" stroke-width="0.55" opacity="0.2" />

      <!-- Top & Bottom Waves (Back Cover) -->
      <path d="M0 0 H561 V56 C460 112 340 90 220 48 C130 16 60 28 0 92 Z" fill="url(#bkNavy)" />
      <path d="M0 92 C60 28 130 16 220 48 C340 90 460 112 561 56" fill="none" stroke="url(#bkGold)" stroke-width="3.8" />
      <path d="M0 105 C62 42 132 30 222 61 C342 103 460 124 561 68" fill="none" stroke="url(#bkGold)" stroke-width="1.2" opacity="0.85" />

      <path d="M0 794 V718 C92 752 204 762 320 752 C424 744 504 726 561 698 V794 Z" fill="url(#bkNavy)" />
      <path d="M0 718 C92 752 204 762 320 752 C424 744 504 726 561 698" fill="none" stroke="url(#bkGold)" stroke-width="3.8" />

      <!-- Back Cover Mini Crest & Title -->
      <image href="${WTC_CREST_DATA_URL}" x="205" y="114" width="150" height="62" preserveAspectRatio="xMidYMid meet" />
      <text x="280.5" y="198" text-anchor="middle" font-size="18" font-weight="800" fill="#0B1B3E" font-family="Georgia, serif" letter-spacing="3">WTC GEM LAB</text>
      <text x="280.5" y="216" text-anchor="middle" font-size="9.2" font-weight="700" fill="#9A6F18" font-family="Georgia, serif" letter-spacing="2.8">${esc(s.brandMotto || 'ANALYSE • IDENTIFY • ASSURE')}</text>

      <!-- Conditions Card -->
      <rect x="46" y="246" width="469" height="330" rx="11" fill="#FFFFFF" stroke="#DFC996" stroke-width="1.4" />
      <text x="280.5" y="276" text-anchor="middle" font-size="11.2" font-weight="700" fill="#9A6F18" font-family="Georgia, serif" letter-spacing="1.8">${esc(s.condTitle || 'EXAMINATION SCOPE & REPORT CONDITIONS')}</text>
      <line x1="68" y1="290" x2="493" y2="290" stroke="#E5D6B5" stroke-width="1" />
      ${condSvg}

      <!-- Back Cover Contact & Verification Footer -->
      <text x="280.5" y="616" text-anchor="middle" font-size="11.2" font-weight="600" fill="#334155" font-family="Segoe UI, Arial, sans-serif">${esc(s.address || 'World Trade Center, No. 26, 5th Floor, Colombo 01, Sri Lanka')}</text>
      <line x1="54" y1="628" x2="507" y2="628" stroke="#C9A243" stroke-width="1.2" />
      <line x1="54" y1="632" x2="507" y2="632" stroke="#0C1939" stroke-width="1.6" />
      <text x="280.5" y="655" text-anchor="middle" font-size="11.8" font-weight="700" fill="#0C1939" font-family="Segoe UI, Arial, sans-serif">${esc(s.website || 'wtcgemlab.lk')}   |   ${esc(s.email || 'inquiry@wtcgemlab.lk')}   |   ${esc(s.phone || '+94 77 577 3246')}</text>
      <text x="280.5" y="675" text-anchor="middle" font-size="8.8" fill="#64748B" font-family="Segoe UI, Arial, sans-serif" letter-spacing="1.1">ONLINE REPORT VERIFICATION  •  HTTPS://${esc((s.verifyUrl || 'wtcgemlab.lk/verify').toUpperCase())}</text>
    </g>

    <!-- ==================== RIGHT PANEL: FRONT COVER (PAGE 1) ==================== -->
    <g>
      <rect x="581" y="20" width="521" height="754" rx="9" fill="none" stroke="#C9A243" stroke-width="1.2" opacity="0.6" />
      <rect x="587" y="26" width="509" height="742" rx="6" fill="none" stroke="#0C1939" stroke-width="0.6" opacity="0.22" />

      <!-- Harmonized Top & Bottom Waves (Front Cover) -->
      <path d="M561 0 H1122 V102 C1042 22 940 16 848 52 C740 94 642 112 561 56 Z" fill="url(#bkNavy)" />
      <path d="M561 56 C642 112 740 94 848 52 C940 16 1042 22 1122 102" fill="none" stroke="url(#bkGold)" stroke-width="4" />
      <path d="M561 68 C644 124 742 106 850 65 C942 30 1044 36 1122 116" fill="none" stroke="url(#bkGold)" stroke-width="1.3" opacity="0.85" />

      <path d="M561 794 V698 C646 742 746 756 858 762 C966 768 1052 746 1122 706 V794 Z" fill="url(#bkNavy)" />
      <path d="M561 698 C646 742 746 756 858 762 C966 768 1052 746 1122 706" fill="none" stroke="url(#bkGold)" stroke-width="4" />
      <path d="M561 710 C648 754 748 768 860 773 C968 779 1054 758 1122 719" fill="none" stroke="url(#bkGold)" stroke-width="1.3" opacity="0.85" />

      <!-- Corner L-Brackets -->
      <g stroke="#B08A36" stroke-width="1.6" fill="none" opacity="0.75">
        <polyline points="602,138 602,118 622,118" />
        <polyline points="1081,152 1081,132 1061,132" />
        <polyline points="602,654 602,674 622,674" />
        <polyline points="1081,664 1081,684 1061,684" />
      </g>

      <!-- Subtle Faceted Diamond Watermark -->
      ${diamondSvg(841.5, 385, 155, '#0C1939', 0.04)}

      <!-- Hero Front Cover Lockup -->
      <image href="${WTC_CREST_DATA_URL}" x="724" y="156" width="235" height="96" preserveAspectRatio="xMidYMid meet" />
      <text x="841.5" y="286" text-anchor="middle" font-size="21" font-weight="700" fill="#B08A36" font-family="Georgia, serif" letter-spacing="10">${esc(s.brandTop || 'W T C')}</text>
      <text x="841.5" y="348" text-anchor="middle" font-size="56" font-weight="800" fill="#0B1B3E" font-family="Georgia, serif" letter-spacing="5">${esc(s.brandMain || 'GEM LAB')}</text>

      <rect x="634" y="374" width="184" height="1.5" fill="url(#bkGoldH)" />
      ${diamondSvg(841.5, 374, 9.5, '#B08A36', 1)}
      <rect x="865" y="374" width="184" height="1.5" fill="url(#bkGoldH)" />

      <text x="841.5" y="408" text-anchor="middle" font-size="12" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif" letter-spacing="2.2">${esc(s.brandFull || 'WORLD TRADE CENTER GEMOLOGICAL LABORATORY')}</text>
      <text x="841.5" y="432" text-anchor="middle" font-size="11.2" font-weight="700" fill="#9A6F18" font-family="Georgia, serif" letter-spacing="3.6">${esc(s.brandMotto || 'ANALYSE • IDENTIFY • ASSURE')}</text>

      <!-- Official Report Cover Pill -->
      <rect x="634" y="476" width="415" height="44" rx="22" fill="url(#bkNavy)" stroke="url(#bkGold)" stroke-width="2" />
      <text x="841.5" y="503" text-anchor="middle" font-size="16" font-weight="700" fill="#F5E2A0" font-family="Georgia, serif" letter-spacing="1.4">GEMSTONE IDENTIFICATION REPORT</text>

      <!-- Location Seal -->
      <rect x="734" y="554" width="215" height="28" rx="14" fill="#FFFFFF" stroke="#C9A243" stroke-width="1.2" />
      <text x="841.5" y="572" text-anchor="middle" font-size="10.2" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif" letter-spacing="2.5">${esc(s.brandLocation || 'COLOMBO • SRI LANKA')}</text>

      <text x="841.5" y="656" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif" letter-spacing="1">www.${esc(s.website || 'wtcgemlab.lk')}</text>
    </g>
  </svg>`;
}

export function renderBookletInsideSvg(s: StudioCertificate, qrDataUrl?: string): string {
  // A4 Landscape 297 x 210 mm -> viewBox 1122 x 794 (Center fold at x = 561)
  // Left Panel (0..561) = Inside Left (Page 2: Photo Showcase + Seal + QR)
  // Right Panel (561..1122) = Inside Right (Page 3: 9-Field Specs + Observations + Dual Signatures)
  const sealCx = qrDataUrl ? 174 : 280.5;
  const sealCy = 612;

  const idRows: [string, string][] = [
    ['Description', s.itemDescription],
    ['Species', s.species],
    ['Variety', s.variety],
    ['Weight', s.weight],
    ['Shape and Cut', s.shapeAndCut],
    ['Measurements', s.dimensions],
    ['Colour', s.color],
    ['Transparency', s.transparency],
    ['Origin', s.origin || ''],
    ['Comments', s.comments || ''],
  ];

  let idSvg = '';
  let iy = 166;
  for (const r of idRows) {
    const lines = wrapText(r[1], 30, 2);
    idSvg += `
      <text x="596" y="${iy}" font-size="15.6" font-weight="600" fill="#111E38" font-family="Segoe UI, Arial, sans-serif">${esc(r[0])}</text>
      <text x="730" y="${iy}" font-size="15.6" font-weight="700" fill="#111E38" font-family="Segoe UI, Arial, sans-serif">:</text>
      <text x="746" y="${iy}" font-size="15.6" font-weight="600" fill="#0B1B3E" font-family="Segoe UI, Arial, sans-serif">${esc(lines[0])}</text>
      ${lines[1] ? `<text x="746" y="${iy + 16.5}" font-size="14.5" font-weight="600" fill="#0B1B3E" font-family="Segoe UI, Arial, sans-serif">${esc(lines[1])}</text>` : ''}
    `;
    iy += lines[1] ? 36.5 : 25.5;
  }

  const obsFullText = String(s.microscopicObservations || '').trim();
  const obsLines = wrapText(obsFullText, 48, 5);
  let obsSvg = '';
  obsLines.forEach((line, idx) => {
    obsSvg += `<text x="596" y="${504 + idx * 20.5}" font-size="15.2" font-weight="600" fill="#0B1936" font-family="Georgia, 'Times New Roman', serif">${esc(line)}</text>`;
  });

  const photoArea = s.incandescentImageUrl
    ? `
      <rect x="64" y="168" width="208" height="248" rx="12" fill="#FFFFFF" stroke="#C9A243" stroke-width="1.8" />
      ${s.imageUrl ? `<image href="${s.imageUrl}" x="72" y="176" width="192" height="232" preserveAspectRatio="xMidYMid meet" />` : photoPlaceholderSvg(64, 168, 208, 248, 'DAYLIGHT')}
      <text x="168" y="436" text-anchor="middle" font-size="11" font-weight="700" fill="#0B1B3E" font-family="Segoe UI, Arial, sans-serif" letter-spacing="1.6">DAYLIGHT</text>

      <rect x="289" y="168" width="208" height="248" rx="12" fill="#FFFFFF" stroke="#C9A243" stroke-width="1.8" />
      <image href="${s.incandescentImageUrl}" x="297" y="176" width="192" height="232" preserveAspectRatio="xMidYMid meet" />
      <text x="393" y="436" text-anchor="middle" font-size="11" font-weight="700" fill="#9A6F18" font-family="Segoe UI, Arial, sans-serif" letter-spacing="1.6">INCANDESCENT</text>
    `
    : s.imageUrl
    ? `<rect x="86" y="166" width="389" height="278" rx="14" fill="#FFFFFF" stroke="#C9A243" stroke-width="1.8" />
       <image href="${s.imageUrl}" x="98" y="178" width="365" height="254" preserveAspectRatio="xMidYMid meet" />`
    : photoPlaceholderSvg(86, 166, 389, 278, 'STONE PHOTOGRAPH');

  const measLines = wrapText(
    s.condP2 || 'Minor variations in weight and measurements may occur due to calibration tolerances or environmental factors. Weight is reported to the nearest 0.01 carat.',
    78,
    2
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1122 794" width="1122" height="794">
    <defs>
      <linearGradient id="bkiGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6E3A1"/><stop offset="0.35" stop-color="#D4A93F"/><stop offset="0.65" stop-color="#F2D776"/><stop offset="1" stop-color="#9A6F18"/></linearGradient>
      <linearGradient id="bkiNavy" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0A1B45"/><stop offset="1" stop-color="#040C24"/></linearGradient>
      <linearGradient id="bkiBanner" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#081633"/><stop offset="0.72" stop-color="#0B1F4D"/><stop offset="1" stop-color="#0B1F4D" stop-opacity="0"/></linearGradient>
      <radialGradient id="bkiSeal" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stop-color="#FFF1BE"/><stop offset="0.5" stop-color="#E7BF58"/><stop offset="1" stop-color="#A87A1E"/></radialGradient>
      <path id="bkiSealTop" d="M ${sealCx - 54} ${sealCy} A 54 54 0 0 1 ${sealCx + 54} ${sealCy}" />
      <path id="bkiSealBot" d="M ${sealCx - 62} ${sealCy} A 62 62 0 0 0 ${sealCx + 62} ${sealCy}" />
      <clipPath id="bkiIdClip"><rect x="590" y="142" width="496" height="306" /></clipPath>
      <clipPath id="bkiObsClip"><rect x="590" y="484" width="496" height="148" /></clipPath>
    </defs>

    <rect width="1122" height="794" fill="#FAFBFD" />

    <!-- Subtle Center Fold Guide -->
    <line x1="561" y1="0" x2="561" y2="14" stroke="#94A3B8" stroke-width="0.9" />
    <line x1="561" y1="780" x2="561" y2="794" stroke="#94A3B8" stroke-width="0.9" />
    <line x1="561" y1="24" x2="561" y2="770" stroke="#CBD5E1" stroke-width="0.6" stroke-dasharray="4 6" opacity="0.55" />

    <!-- Top Continuous Slim Accent Ribbon across Inside Spread -->
    <rect x="0" y="0" width="1122" height="18" fill="url(#bkiNavy)" />
    <rect x="0" y="18" width="1122" height="3" fill="url(#bkiGold)" />
    <!-- Bottom Continuous Slim Accent Ribbon across Inside Spread -->
    <rect x="0" y="773" width="1122" height="3" fill="url(#bkiGold)" />
    <rect x="0" y="776" width="1122" height="18" fill="url(#bkiNavy)" />

    <!-- ==================== INSIDE LEFT PANEL (PAGE 2: PHOTO + SEAL + QR) ==================== -->
    <g>
      <rect x="22" y="34" width="517" height="726" rx="9" fill="none" stroke="#C9A243" stroke-width="1" opacity="0.5" />

      <!-- Header Bar: Mini Crest + Report No & Date -->
      <image href="${WTC_CREST_DATA_URL}" x="42" y="50" width="112" height="46" preserveAspectRatio="xMidYMid meet" />
      <text x="164" y="71" font-size="17" font-weight="800" fill="#B8872A" font-family="Georgia, serif" letter-spacing="1">WTC GEM LAB</text>
      <text x="164" y="88" font-size="8.4" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif" letter-spacing="2">GEMOLOGICAL LABORATORY</text>

      <rect x="44" y="106" width="473" height="42" rx="8" fill="#FAF8F2" stroke="#DFC996" stroke-width="1.2" />
      <text x="58" y="133" font-size="16" font-weight="700" fill="#475569" font-family="Segoe UI, Arial, sans-serif">Report No: <tspan fill="#9A6F18">${esc(s.reportNumber)}</tspan></text>
      <text x="503" y="133" text-anchor="end" font-size="16" font-weight="700" fill="#475569" font-family="Segoe UI, Arial, sans-serif">Date: <tspan fill="#0B1B3E">${esc(s.issueDate)}</tspan></text>

      <!-- Hero Stone Photo(s) -->
      ${photoArea}

      <!-- Official Curved-Arc Embossed Gold Seal -->
      <circle cx="${sealCx}" cy="${sealCy}" r="79" fill="url(#bkiSeal)" />
      <circle cx="${sealCx}" cy="${sealCy}" r="77" fill="none" stroke="#9A6F18" stroke-width="4" stroke-dasharray="2.2 2.6" opacity="0.8" />
      <circle cx="${sealCx}" cy="${sealCy}" r="68" fill="none" stroke="#7A5410" stroke-width="1.1" />
      <circle cx="${sealCx}" cy="${sealCy}" r="45" fill="none" stroke="#7A5410" stroke-width="1.1" />
      <text font-size="7" font-weight="700" fill="#4A3208" font-family="Georgia, serif" letter-spacing="0.6">
        <textPath href="#bkiSealTop" startOffset="50%" text-anchor="middle">AUTHENTIC GEMOLOGICAL REPORT</textPath>
      </text>
      <text font-size="7.6" font-weight="700" fill="#4A3208" font-family="Georgia, serif" letter-spacing="0.9">
        <textPath href="#bkiSealBot" startOffset="50%" text-anchor="middle">TRUSTED CERTIFICATION</textPath>
      </text>
      ${diamondSvg(sealCx, sealCy - 16, 13, '#4A3208')}
      <text x="${sealCx}" y="${sealCy + 11}" text-anchor="middle" font-size="14.5" font-weight="800" fill="#3C2806" font-family="Georgia, serif">WTC</text>
      <text x="${sealCx}" y="${sealCy + 25}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#3C2806" font-family="Georgia, serif" letter-spacing="0.7">GEM LAB</text>

      <!-- Live Pure-Black Verification QR Code -->
      ${qrDataUrl ? `
      <rect x="330" y="542" width="128" height="128" rx="8" fill="#FFFFFF" stroke="#DDD0B3" stroke-width="1.4" />
      <image href="${qrDataUrl}" x="336" y="548" width="116" height="116" preserveAspectRatio="xMidYMid meet" />
      <text x="394" y="688" text-anchor="middle" font-size="11.5" font-weight="700" fill="#081633" font-family="Georgia, serif">Scan to Verify Report</text>
      <text x="394" y="704" text-anchor="middle" font-size="9.5" fill="#64748B" font-family="Segoe UI, Arial, sans-serif">${esc(s.verifyUrl || 'wtcgemlab.lk/verify')}</text>
      ` : `
      <text x="280.5" y="718" text-anchor="middle" font-size="10.5" font-weight="700" fill="#475569" font-family="Segoe UI, Arial, sans-serif">Verify online at ${esc(s.verifyUrl || 'wtcgemlab.lk/verify')} using Report No. ${esc(s.reportNumber)}</text>
      `}
    </g>

    <!-- ==================== INSIDE RIGHT PANEL (PAGE 3: SPECS + OBSERVATIONS + SIGNATURES) ==================== -->
    <g>
      <rect x="583" y="34" width="517" height="726" rx="9" fill="none" stroke="#C9A243" stroke-width="1" opacity="0.5" />

      <!-- Top Title Banner -->
      <rect x="614" y="52" width="455" height="36" rx="18" fill="url(#bkiNavy)" stroke="url(#bkiGold)" stroke-width="1.6" />
      <text x="841.5" y="75" text-anchor="middle" font-size="15.5" font-weight="700" fill="#F5E2A0" font-family="Georgia, serif" letter-spacing="1.2">GEMSTONE IDENTIFICATION REPORT</text>

      <!-- Section 1: Gemstone Identification -->
      <rect x="596" y="108" width="484" height="30" rx="6" fill="url(#bkiBanner)" />
      <rect x="596" y="108" width="484" height="1.4" fill="url(#bkiGold)" opacity="0.9" />
      <text x="610" y="129" font-size="16.5" font-weight="700" fill="#F5E2A0" font-family="Georgia, serif" letter-spacing="0.6">GEMSTONE IDENTIFICATION</text>
      <g clip-path="url(#bkiIdClip)">${idSvg}</g>

      <!-- Section 2: Laboratory Observations -->
      <rect x="596" y="452" width="484" height="30" rx="6" fill="url(#bkiBanner)" />
      <rect x="596" y="452" width="484" height="1.4" fill="url(#bkiGold)" opacity="0.9" />
      <text x="610" y="473" font-size="16.5" font-weight="700" fill="#F5E2A0" font-family="Georgia, serif" letter-spacing="0.6">LABORATORY OBSERVATIONS</text>
      <g clip-path="url(#bkiObsClip)">${obsSvg}</g>

      <!-- Dual Official Gemologist Signatures -->
      ${(() => {
        const g2Lines = wrapText(
          s.secondGemologistTitle || 'BSc.(special) in Mineral Resources and Technology (UWU), Gemology (GJRTI)',
          44,
          2
        );
        return `
      <image href="${SANGEETH_SIGNATURE_DATA_URL}" x="638" y="584" width="136" height="58" preserveAspectRatio="xMidYMid meet" />
      <line x1="612" y1="640" x2="800" y2="640" stroke="#0B1B3E" stroke-width="1.2" />
      <text x="706" y="656" text-anchor="middle" font-size="14" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif">${esc(s.gemologistName || 'Sangeeth Fernando')}</text>
      <text x="706" y="671" text-anchor="middle" font-size="10.8" fill="#475569" font-family="Segoe UI, Arial, sans-serif">${esc(s.gemologistTitle || 'Gemmologist (UOM)')}</text>

      <image href="${WIJEKOON_SIGNATURE_DATA_URL}" x="896" y="584" width="136" height="58" preserveAspectRatio="xMidYMid meet" />
      <line x1="866" y1="640" x2="1062" y2="640" stroke="#0B1B3E" stroke-width="1.2" />
      <text x="964" y="656" text-anchor="middle" font-size="14" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif">${esc(s.secondGemologistName || 'S. Wijekoon')}</text>
      <text x="964" y="670" text-anchor="middle" font-size="8.6" fill="#475569" font-family="Segoe UI, Arial, sans-serif">${esc(g2Lines[0] || '')}</text>
      ${g2Lines[1] ? `<text x="964" y="681" text-anchor="middle" font-size="8.6" fill="#475569" font-family="Segoe UI, Arial, sans-serif">${esc(g2Lines[1])}</text>` : ''}`;
      })()}

      <!-- Measurement & Authenticity Notice -->
      <text x="841.5" y="704" text-anchor="middle" font-size="7.4" fill="#334155" font-family="Georgia, serif">This report expresses the independent gemological opinion of WTC Gem Lab from standard testing; it is not an appraisal or valuation.</text>
      <text x="841.5" y="715" text-anchor="middle" font-size="7.4" fill="#334155" font-family="Georgia, serif">${esc(measLines[0])}</text>
      ${measLines[1] ? `<text x="841.5" y="726" text-anchor="middle" font-size="7.4" fill="#334155" font-family="Georgia, serif">${esc(measLines[1])}</text>` : ''}
      <text x="841.5" y="748" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0B1B3E" font-family="Georgia, serif">www.${esc(s.website || 'wtcgemlab.lk')}</text>
    </g>
  </svg>`;
}

export function renderStudioSvg(mode: StudioMode, cert: StudioCertificate, qrDataUrl?: string): string {
  if (mode === 'pvc-front') return renderPvcFrontSvg(cert, qrDataUrl);
  if (mode === 'pvc-back') return renderPvcBackSvg(cert);
  if (mode === 'a4-front') return renderA4FrontSvg(cert, qrDataUrl);
  if (mode === 'a4-back') return renderA4BackSvg(cert);
  if (mode === 'booklet-outside') return renderBookletOutsideSvg(cert);
  return renderBookletInsideSvg(cert, qrDataUrl);
}
