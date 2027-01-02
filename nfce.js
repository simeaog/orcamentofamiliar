// ==================== MÓDULO PWA, ATALHOS (?quick=...) & SCANNER MULTI-DOC (NFC-e / NF3e / PIX / BOLETO) ====================
let pendingQuickAction = null;
let nfceQrScanner = null;
let nfceTorchOn = false;
let nfceScanLocked = false;
let nfceCtx = null;
let nfceSelectedPay = 'DB';

const NFCE_CACHE_STORAGE_KEY = 'orcamento_familiar_nfce_items_v1';
const NFCE_DEMO_CACHE_STORAGE_KEY = 'orcamento_familiar_nfce_items_demo_v1';

// Cache em memória + persistido localmente para expansão rápida e offline
const nfceItemsCache = new Map();
const expandedNfceTxs = new Set();

function loadNfceItemsCacheFromStorage(isDemo) {
  nfceItemsCache.clear();
  try {
    const key = isDemo ? NFCE_DEMO_CACHE_STORAGE_KEY : NFCE_CACHE_STORAGE_KEY;
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object') {
      Object.keys(obj).forEach(k => {
        if (Array.isArray(obj[k])) nfceItemsCache.set(k, obj[k]);
      });
    }
  } catch {}
}

function saveNfceItemsCacheToStorage() {
  try {
    const isDemo = typeof isDemoMode !== 'undefined' && isDemoMode;
    const key = isDemo ? NFCE_DEMO_CACHE_STORAGE_KEY : NFCE_CACHE_STORAGE_KEY;
    const obj = {};
    // Limita a últimas 80 notas em cache local para evitar estouro de quota
    const entries = Array.from(nfceItemsCache.entries()).filter(([, v]) => Array.isArray(v)).slice(-80);
    entries.forEach(([k, v]) => { obj[k] = v; });
    localStorage.setItem(key, JSON.stringify(obj));
  } catch {}
}

function normalizeNfceItem(it, idx) {
  const name = String((it && (it.name || it.description || it.product)) || '').trim();
  const qty = Number((it && it.qty) !== undefined ? it.qty : 1) || 1;
  const unitPrice = Number((it && it.unitPrice) || 0) || 0;
  const totalPrice = Number((it && it.totalPrice) !== undefined ? it.totalPrice : (qty * unitPrice)) || 0;
  return {
    itemIndex: Number((it && (it.itemIndex || it.seq)) || (idx + 1)),
    code: String((it && it.code) || '').trim(),
    name,
    qty: Math.round(qty * 1000) / 1000,
    unit: String((it && it.unit) || 'UN').toUpperCase(),
    unitPrice: Number(unitPrice.toFixed(4)),
    totalPrice: Number(totalPrice.toFixed(2)),
    purchaseDate: String((it && it.purchaseDate) || ''),
    emitterName: String((it && (it.emitterName || it.issuer)) || '')
  };
}

// ==================== PWA ATALHOS & SERVICE WORKER ====================
function captureQuickActionOnBoot() {
  const params = new URLSearchParams(window.location.search);
  const q = (params.get('quick') || '').toLowerCase();
  if (q === 'scan' || q === 'launch') {
    pendingQuickAction = q;
    const banner = document.getElementById('pin-quick-banner');
    const txt = document.getElementById('pin-quick-banner-text');
    if (banner && txt) {
      txt.textContent = q === 'scan'
        ? 'Após o PIN, o leitor abrirá para escanear o documento.'
        : 'Após o PIN, a aba Lançar abrirá direto.';
      banner.classList.remove('hidden');
    }
    params.delete('quick');
    const qs = params.toString();
    const newUrl = window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
    window.history.replaceState({}, '', newUrl);
  }
}

function runPendingQuickAction() {
  if (!pendingQuickAction) return;
  const action = pendingQuickAction;
  pendingQuickAction = null;
  if (action === 'scan') {
    setTimeout(() => openNfceScanner(), 180);
  } else if (action === 'launch') {
    switchTab('launch');
  }
}

function registerPwaServiceWorker() {
  if ('serviceWorker' in navigator && /^https?:$/i.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

// ==================== PARSERS MULTI-DOCUMENTO (BRASIL) ====================
const BANK_NAMES = {
  '001': 'Banco do Brasil', '033': 'Santander', '041': 'Banrisul', '070': 'BRB',
  '077': 'Banco Inter', '104': 'Caixa Econômica', '208': 'BTG Pactual', '212': 'Banco Original',
  '237': 'Bradesco', '260': 'Nubank', '290': 'PagBank', '318': 'BMG',
  '323': 'Mercado Pago', '336': 'C6 Bank', '341': 'Itaú', '380': 'PicPay',
  '389': 'Mercantil do Brasil', '403': 'Cora', '422': 'Safra', '623': 'PAN',
  '633': 'Rendimento', '655': 'Votorantim / Neon', '748': 'Sicredi', '756': 'Sicoob'
};

// Códigos alinhados com DEFAULT_CATEGORIES (v9)
const CONCESSIONARIA_SEGMENTS = {
  '1': { label: 'Prefeitura / IPTU / ISS', codeHint: 'M7' },
  '2': { label: 'Saneamento / Água', codeHint: 'M3' },
  '3': { label: 'Energia Elétrica / Gás', codeHint: 'M5' },
  '4': { label: 'Telecomunicações / Internet', codeHint: 'M12' },
  '5': { label: 'Órgãos Governamentais', codeHint: 'P4' },
  '6': { label: 'Carnês / Assemelhados', codeHint: 'P4' },
  '7': { label: 'Multas de Trânsito', codeHint: 'P4' },
  '9': { label: 'Uso Exclusivo Banco', codeHint: 'P4' }
};

const UF_CODES = {
  '11': 'RO', '12': 'AC', '13': 'AM', '14': 'RR', '15': 'PA', '16': 'AP', '17': 'TO',
  '21': 'MA', '22': 'PI', '23': 'CE', '24': 'RN', '25': 'PB', '26': 'PE', '27': 'AL',
  '28': 'SE', '29': 'BA', '31': 'MG', '32': 'ES', '33': 'RJ', '35': 'SP', '41': 'PR',
  '42': 'SC', '43': 'RS', '50': 'MS', '51': 'MT', '52': 'GO', '53': 'DF'
};

function cleanDigits(s) {
  return String(s || '').replace(/\D/g, '');
}

function parseBrNumClient(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  let s = String(val || '').trim().replace(/R\$/gi, '').replace(/\s+/g, '');
  if (!s) return 0;
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) s = s.replace(',', '.');
  const n = Number(s);
  return isNaN(n) ? 0 : n;
}

function formatCnpjClient(d) {
  const s = cleanDigits(d);
  if (s.length !== 14) return d || '';
  return s.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

function toIsoDate(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function parseAccessKey44(key) {
  const k = cleanDigits(key);
  if (k.length !== 44) return null;
  const ufCode = k.slice(0, 2);
  const aamm = k.slice(2, 6);
  const cnpjDigits = k.slice(6, 20);
  const model = k.slice(20, 22);
  const series = String(Number(k.slice(22, 25)));
  const number = String(Number(k.slice(25, 34)));
  const kind = model === '66' ? 'nf3e' : (model === '65' ? 'nfce' : 'nfe');
  return {
    accessKey: k,
    uf: UF_CODES[ufCode] || ufCode,
    yearMonth: `20${aamm.slice(0, 2)}-${aamm.slice(2, 4)}`,
    cnpjDigits,
    cnpj: formatCnpjClient(cnpjDigits),
    model,
    kind,
    series,
    number
  };
}

function extractKeyLocally(url) {
  const s = String(url || '');
  const pm = s.match(/[?&](?:chNFe|chave|p)=([^&#]+)/i);
  if (pm && pm[1]) {
    let dec = pm[1];
    try { dec = decodeURIComponent(pm[1]); } catch {}
    const k = cleanDigits(dec.split('|')[0]);
    if (k.length === 44) return k;
  }
  const d = s.match(/(\d{44})/);
  return d ? d[1] : '';
}

function crc16ccitt(str) {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= (str.charCodeAt(i) << 8);
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
      else crc = (crc << 1) & 0xFFFF;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function parseEmvTlv(payload) {
  const map = {};
  let idx = 0;
  while (idx + 4 <= payload.length) {
    const id = payload.slice(idx, idx + 2);
    const len = parseInt(payload.slice(idx + 2, idx + 4), 10);
    if (isNaN(len) || idx + 4 + len > payload.length) break;
    map[id] = payload.slice(idx + 4, idx + 4 + len);
    idx += 4 + len;
  }
  return map;
}

function parsePixPayload(raw) {
  const str = String(raw || '').trim();
  if (!str.startsWith('000201')) return null;
  let crcValid = null;
  if (str.length > 8 && str.slice(-8, -4) === '6304') {
    const body = str.slice(0, -4);
    crcValid = crc16ccitt(body) === str.slice(-4).toUpperCase();
  }
  const root = parseEmvTlv(str);
  const mai = root['26'] ? parseEmvTlv(root['26']) : {};
  const add = root['62'] ? parseEmvTlv(root['62']) : {};
  const amount = root['54'] ? parseFloat(root['54']) : 0;
  return {
    kind: 'pix',
    merchantName: root['59'] || 'Recebedor PIX',
    merchantCity: root['60'] || '',
    amount: isNaN(amount) ? 0 : amount,
    pixKey: mai['01'] || '',
    pixUrl: mai['25'] || '',
    description: mai['02'] || '',
    txid: add['05'] || '',
    isDynamic: Boolean(mai['25']),
    crcValid,
    raw: str
  };
}

function febrabanFactorToDate(factor) {
  const f = parseInt(factor, 10);
  if (!f || f < 1000) return '';
  const oldBase = Date.UTC(1997, 9, 7);
  const resetBase = Date.UTC(2025, 1, 22); // Reset FEBRABAN fev/2025 -> fator 1000
  const msDay = 86400000;
  const candidateNew = new Date(resetBase + (f - 1000) * msDay);
  const candidateOld = new Date(oldBase + f * msDay);
  const nowMs = Date.now();
  const chosen = (candidateNew.getUTCFullYear() >= 2025 && Math.abs(candidateNew.getTime() - nowMs) <= Math.abs(candidateOld.getTime() - nowMs))
    ? candidateNew : candidateOld;
  return toIsoDate(chosen.getUTCFullYear(), chosen.getUTCMonth() + 1, chosen.getUTCDate());
}

function parseBoletoBank(raw) {
  const d = cleanDigits(raw);
  let barcode = '';
  if (d.length === 47) {
    barcode = d.slice(0, 4) + d.slice(32, 33) + d.slice(33, 47) + d.slice(4, 9) + d.slice(10, 20) + d.slice(21, 31);
  } else if (d.length === 44 && !d.startsWith('8')) {
    barcode = d;
  } else {
    return null;
  }
  const bankCode = barcode.slice(0, 3);
  const factor = barcode.slice(5, 9);
  const amount = parseInt(barcode.slice(9, 19), 10) / 100;
  return {
    kind: 'boleto_bank',
    bankCode,
    bankName: BANK_NAMES[bankCode] || ('Banco ' + bankCode),
    dueDate: febrabanFactorToDate(factor),
    amount: isNaN(amount) ? 0 : amount,
    barcode,
    linhaDigitavel: d
  };
}

function parseBoletoConcessionaria(raw) {
  const d = cleanDigits(raw);
  let barcode = '';
  if (d.length === 48 && d.startsWith('8')) {
    barcode = d.slice(0, 11) + d.slice(12, 23) + d.slice(24, 35) + d.slice(36, 47);
  } else if (d.length === 44 && d.startsWith('8')) {
    barcode = d;
  } else {
    return null;
  }
  const segmentId = barcode.slice(1, 2);
  const valueType = barcode.slice(2, 3);
  const isRealValue = valueType === '6' || valueType === '7';
  const amount = isRealValue ? (parseInt(barcode.slice(4, 15), 10) / 100) : 0;
  const seg = CONCESSIONARIA_SEGMENTS[segmentId] || { label: 'Conta / Concessionária', codeHint: 'P4' };
  return {
    kind: 'boleto_concessionaria',
    segmentId,
    segmentLabel: seg.label,
    codeHint: seg.codeHint,
    isRealValue,
    amount: isNaN(amount) ? 0 : amount,
    barcode,
    linhaDigitavel: d
  };
}

function detectCodeType(raw) {
  const text = String(raw || '').trim();
  if (!text) return { type: 'unknown', raw: text };

  if (/<html|<table|tabResult|txtTit|nf3e/i.test(text) && text.includes('<')) {
    const isNf3eHtml = /nf3e|energia\s+el[eé]trica|kwh/i.test(text);
    return { type: isNf3eHtml ? 'nf3e_html' : 'nfce_html', raw: text };
  }
  if (text.startsWith('000201')) {
    return { type: 'pix', parsed: parsePixPayload(text), raw: text };
  }
  if (/^https?:\/\//i.test(text)) {
    const key = extractKeyLocally(text);
    const keyInfo = key ? parseAccessKey44(key) : null;
    const isNf3e = /nf3e/i.test(text) || (keyInfo && keyInfo.model === '66');
    return { type: isNf3e ? 'nf3e_url' : 'nfce_url', url: text, key, keyInfo, raw: text };
  }
  const digits = cleanDigits(text);
  if (digits.length === 48 && digits.startsWith('8')) {
    return { type: 'boleto_concessionaria', parsed: parseBoletoConcessionaria(digits), raw: text };
  }
  if (digits.length === 47) {
    return { type: 'boleto_bank', parsed: parseBoletoBank(digits), raw: text };
  }
  if (digits.length === 44) {
    if (digits.startsWith('8')) {
      return { type: 'boleto_concessionaria', parsed: parseBoletoConcessionaria(digits), raw: text };
    }
    const ufPrefix = digits.slice(0, 2);
    const model = digits.slice(20, 22);
    if (UF_CODES[ufPrefix] && (model === '65' || model === '66' || model === '55')) {
      return { type: 'access_key_44', keyInfo: parseAccessKey44(digits), raw: text };
    }
    return { type: 'boleto_bank', parsed: parseBoletoBank(digits), raw: text };
  }
  return { type: 'unknown', raw: text };
}

function parseFiscalHtmlClient(html, sourceUrl) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(html || ''), 'text/html');
  const bodyText = (doc.body ? doc.body.textContent : String(html || '')).replace(/\s+/g, ' ').trim();

  const urlKey = extractKeyLocally(sourceUrl || '');
  const keyMatch = bodyText.replace(/\s+/g, '').match(/(\d{44})/);
  const accessKey = urlKey || (keyMatch ? keyMatch[1] : '');
  const keyInfo = accessKey ? parseAccessKey44(accessKey) : null;

  const isNf3e = /nf3e/i.test(sourceUrl || '') ||
    (keyInfo && keyInfo.model === '66') ||
    /nota\s+fiscal\s+de\s+energia\s+el[eé]trica/i.test(bodyText);

  const issuerEl = doc.querySelector('#u20, .txtTopo, [class*="emitente"] strong, .nomeEmitente');
  let emitterName = issuerEl ? issuerEl.textContent.replace(/\s+/g, ' ').trim() : '';

  const cnpjMatch = bodyText.match(/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/);
  const cnpj = cnpjMatch ? cnpjMatch[1] : (keyInfo ? keyInfo.cnpj : '');
  const cnpjDigits = cleanDigits(cnpj);

  const numMatch = bodyText.match(/N[úu]mero[:\s]+(\d+)/i);
  const number = numMatch ? numMatch[1] : (keyInfo ? keyInfo.number : '');

  const emMatch = bodyText.match(/Emiss[ãa]o[:\s]+(\d{2})\/(\d{2})\/(\d{4})/i) ||
    bodyText.match(/(\d{2})\/(\d{2})\/(20\d{2})/);
  const issueDate = emMatch ? toIsoDate(emMatch[3], emMatch[2], emMatch[1]) : '';
  const dueMatch = bodyText.match(/Vencimento[:\s]+(\d{2})\/(\d{2})\/(\d{4})/i);
  const dueDate = dueMatch ? toIsoDate(dueMatch[3], dueMatch[2], dueMatch[1]) : '';

  let totalValue = 0;
  const totalEl = doc.querySelector('.totalNumb.txtMax, #linhaTotal .totalNumb, .txtMax');
  if (totalEl) totalValue = parseBrNumClient(totalEl.textContent);
  if (!totalValue) {
    const totMatch = bodyText.match(/(?:Valor\s*(?:a\s*pagar|total)\s*R?\$?|Total\s*a\s*pagar\s*R?\$?)[:\s]*(\d{1,3}(?:\.\d{3})*,\d{2})/i);
    if (totMatch) totalValue = parseBrNumClient(totMatch[1]);
  }

  const items = [];
  if (!isNf3e) {
    doc.querySelectorAll('#tabResult tr, table.table tr').forEach(tr => {
      const titleEl = tr.querySelector('.txtTit2, .txtTit');
      if (!titleEl) return;
      const name = titleEl.textContent.replace(/\s+/g, ' ').trim();
      if (!name) return;
      const codeText = (tr.querySelector('.RCod') ? tr.querySelector('.RCod').textContent : tr.textContent) || '';
      const codeM = codeText.match(/C[óo]digo\s*:?\s*([^\s)]+)/i);
      const qtyEl = tr.querySelector('.Rqtd');
      const qtyM = qtyEl ? qtyEl.textContent.match(/([0-9.,]+)/) : null;
      const qty = qtyM ? (parseBrNumClient(qtyM[1]) || 1) : 1;
      const unEl = tr.querySelector('.RUN');
      const unM = unEl ? unEl.textContent.match(/UN\s*:?\s*([A-Za-z0-9]+)/i) : null;
      const vlEl = tr.querySelector('.RvlUnit');
      const vlM = vlEl ? vlEl.textContent.match(/([0-9.,]+)/) : null;
      const totEl = tr.querySelector('.valor');
      const totPrice = totEl ? parseBrNumClient(totEl.textContent) : 0;
      const unitPrice = vlM ? parseBrNumClient(vlM[1]) : (qty > 0 ? totPrice / qty : 0);

      items.push({
        itemIndex: items.length + 1,
        code: codeM ? codeM[1] : '',
        name,
        qty: Math.round(qty * 1000) / 1000,
        unit: unM ? unM[1].toUpperCase() : 'UN',
        unitPrice: Number(unitPrice.toFixed(4)),
        totalPrice: Number(totPrice.toFixed(2))
      });
    });
    if (!totalValue && items.length > 0) {
      totalValue = items.reduce((s, it) => s + Number(it.totalPrice || 0), 0);
    }
  } else {
    const kwhMatch = bodyText.match(/(\d{1,5}(?:[.,]\d+)?)\s*kWh/i);
    const refMatch = bodyText.match(/Refer[êe]ncia[:\s]+(\d{2}\/\d{4}|[A-Za-z]{3}\/\d{4})/i);
    const kwh = kwhMatch ? parseBrNumClient(kwhMatch[1]) : 0;
    const ref = refMatch ? refMatch[1] : '';
    if (!emitterName) {
      const distM = bodyText.match(/(COPEL|CELESC|ENEL|CEMIG|LIGHT|CPFL|NEOENERGIA|ENERGISA|EQUATORIAL)[^,.]*/i);
      if (distM) emitterName = distM[0].trim();
    }
    if (totalValue > 0) {
      items.push({
        itemIndex: 1,
        code: 'NF3E',
        name: 'Energia Elétrica' + (ref ? ` (${ref})` : '') + (kwh ? ` - ${kwh} kWh` : ''),
        qty: kwh || 1,
        unit: kwh ? 'KWH' : 'UN',
        unitPrice: kwh ? Number((totalValue / kwh).toFixed(4)) : Number(totalValue.toFixed(2)),
        totalPrice: Number(totalValue.toFixed(2))
      });
    }
  }

  let suggestedPaymentCode = 'DB';
  let paymentText = '';
  if (/cart[ãa]o\s+de\s+cr[ée]dito/i.test(bodyText)) { suggestedPaymentCode = 'CC'; paymentText = 'Cartão de Crédito'; }
  else if (/cart[ãa]o\s+de\s+d[ée]bito/i.test(bodyText)) { suggestedPaymentCode = 'DB'; paymentText = 'Cartão de Débito'; }
  else if (/\bpix\b/i.test(bodyText)) { suggestedPaymentCode = 'TR'; paymentText = 'PIX'; }
  else if (/dinheiro/i.test(bodyText)) { suggestedPaymentCode = 'DI'; paymentText = 'Dinheiro'; }

  return {
    ok: totalValue > 0 || items.length > 0,
    kind: isNf3e ? 'nf3e' : 'nfce',
    sourceUrl: sourceUrl || '',
    accessKey,
    cnpj,
    cnpjDigits,
    number,
    emitterName,
    issueDate: dueDate || issueDate,
    totalValue: Number(totalValue.toFixed(2)),
    paymentText,
    suggestedPaymentCode,
    itemsCount: items.length,
    items
  };
}

function suggestCategoryByText(text, preferredCode) {
  const hay = String(text || '').toLowerCase();
  let targetCode = preferredCode || '';
  if (!targetCode) {
    // Códigos exatos do esquema v9 (M3 = Água, M5 = Energia, T3 = Combustível, T2 = Táxi/Uber, C3 = Vet)
    const rules = [
      { re: /padaria|panificadora|confeitaria/i, code: 'A3' },
      { re: /feira|sacol[ãa]o|frutaria|hortifruti/i, code: 'A2' },
      { re: /muffato|condor|atacad|assai|assa[ií]|tozetto|supermerc|mercado|mercearia/i, code: 'A1' },
      { re: /restaurante|lanche|caf[ée]|pizz|churrasc|esfirr|ifood|burger|sorvet|delivery/i, code: 'A4' },
      { re: /sanepar|sabesp|copasa|corsan|saneamento|[áa]gua/i, code: 'M3' },
      { re: /copel|celesc|enel|cemig|cpfl|energisa|equatorial|light|energia|nf3e/i, code: 'M5' },
      { re: /\bg[áa]s\b|ultragaz|copagaz|liquig[áa]s|supergasbras/i, code: 'M6' },
      { re: /iptu|prefeitura|\biss\b/i, code: 'M7' },
      { re: /claro|vivo|tim\b|ligga|internet|fibra|telecom/i, code: 'M12' },
      { re: /farmac|farm[áa]c|raia|drogasil|nissei|panvel|pacheco|drogaria|medicament/i, code: 'S2' },
      { re: /posto|shell|ipiranga|petrobras|combust|gasolin|etanol|diesel/i, code: 'T3' },
      { re: /uber|99pop|99app|t[áa]xi/i, code: 'T2' },
      { re: /ped[áa]gio|sem parar|veloe|conectcar/i, code: 'T8' },
      { re: /estacionamento|\bpark\b/i, code: 'T4' },
      { re: /oficina|mecanic|auto\s*pe[çc]as|lavagem|[óo]leo|pneu/i, code: 'T6' },
      { re: /ra[çc][ãa]o|pet\s*shop|petshop/i, code: 'C1' },
      { re: /\bvet\b|veterin/i, code: 'C3' }
    ];
    for (const r of rules) {
      if (r.re.test(hay)) { targetCode = r.code; break; }
    }
  }
  if (!targetCode || !Array.isArray(appState.categories)) return null;
  for (const grp of appState.categories) {
    if (grp.type !== 'expense') continue;
    const found = (grp.items || []).find(i => i.code === targetCode);
    if (found) return { group: grp.group, code: found.code, subgroup: found.name };
  }
  return null;
}

// ==================== SCANNER DE QR CODE / CÓDIGO DE BARRAS ====================
async function stopNfceCamera() {
  nfceTorchOn = false;
  const torchBtn = document.getElementById('nfce-torch-btn');
  if (torchBtn) torchBtn.classList.add('hidden');
  if (nfceQrScanner) {
    try {
      if (nfceQrScanner.isScanning) await nfceQrScanner.stop();
    } catch {}
    try { await nfceQrScanner.clear(); } catch {}
    nfceQrScanner = null;
  }
}

async function openNfceScanner() {
  nfceScanLocked = false;
  const status = document.getElementById('nfce-scanner-status');
  const manual = document.getElementById('nfce-manual-url');
  if (manual) manual.value = '';
  if (status) status.textContent = 'Aponte para QR Code (NFC-e, NF3e, PIX) ou código de barras de boleto.';
  document.getElementById('modal-nfce-scanner').classList.remove('hidden');
  lucide.createIcons();

  if (typeof Html5Qrcode === 'undefined') {
    if (status) status.textContent = 'Leitor de câmera indisponível offline. Cole o código/HTML abaixo ou envie uma foto.';
    return;
  }

  await stopNfceCamera();
  try {
    const opts = {};
    if (typeof Html5QrcodeSupportedFormats !== 'undefined') {
      opts.formatsToSupport = [
        Html5QrcodeSupportedFormats.QR_CODE,
        Html5QrcodeSupportedFormats.ITF,
        Html5QrcodeSupportedFormats.CODE_128,
        Html5QrcodeSupportedFormats.EAN_13
      ];
    }
    nfceQrScanner = new Html5Qrcode('nfce-scanner-viewport', opts);
    await nfceQrScanner.start(
      { facingMode: 'environment' },
      {
        fps: 10,
        qrbox: (vw, vh) => {
          const w = Math.floor(Math.min(vw, vh) * 0.78);
          return { width: Math.max(200, w), height: Math.max(150, Math.floor(w * 0.72)) };
        }
      },
      decodedText => handleNfceQrDecoded(decodedText),
      () => {}
    );
    try {
      const caps = nfceQrScanner.getRunningTrackCapabilities && nfceQrScanner.getRunningTrackCapabilities();
      if (caps && caps.torch) document.getElementById('nfce-torch-btn').classList.remove('hidden');
    } catch {}
  } catch {
    if (status) {
      status.textContent = 'Não foi possível abrir a câmera (verifique permissão HTTPS). Use foto ou cole o código abaixo.';
    }
  }
}

async function closeNfceScanner() {
  await stopNfceCamera();
  document.getElementById('modal-nfce-scanner').classList.add('hidden');
}

async function toggleNfceTorch() {
  if (!nfceQrScanner || !nfceQrScanner.applyVideoConstraints) return;
  try {
    nfceTorchOn = !nfceTorchOn;
    await nfceQrScanner.applyVideoConstraints({ advanced: [{ torch: nfceTorchOn }] });
  } catch {
    showToast('Lanterna não suportada neste aparelho.', 'info');
  }
}

async function handleNfceQrDecoded(text) {
  if (nfceScanLocked) return;
  const raw = String(text || '').trim();
  if (!raw) return;
  const det = detectCodeType(raw);
  if (det.type === 'unknown') {
    const status = document.getElementById('nfce-scanner-status');
    if (status) status.textContent = 'Código lido não reconhecido como NFC-e, NF3e, PIX ou boleto. Tente novamente.';
    return;
  }
  nfceScanLocked = true;
  if (navigator.vibrate) navigator.vibrate(60);
  await closeNfceScanner();
  await processScannedPayload(raw);
}

async function handleNfceFileScan(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (typeof Html5Qrcode === 'undefined') {
    showToast('Leitor QR indisponível offline.', 'error');
    return;
  }
  const status = document.getElementById('nfce-scanner-status');
  if (status) status.textContent = 'Lendo código da foto...';
  try {
    await stopNfceCamera();
    const temp = new Html5Qrcode('nfce-scanner-viewport');
    const decoded = await temp.scanFile(file, true);
    try { await temp.clear(); } catch {}
    await handleNfceQrDecoded(decoded);
  } catch {
    if (status) status.textContent = 'Nenhum QR Code ou código de barras reconhecido na imagem.';
    showToast('Código não reconhecido na imagem.', 'error');
  }
}

async function submitManualNfceUrl() {
  const raw = (document.getElementById('nfce-manual-url').value || '').trim();
  if (!raw) {
    showToast('Cole URL SEFAZ, chave 44 dígitos, PIX, linha digitável ou HTML da nota.', 'error');
    return;
  }
  await closeNfceScanner();
  await processScannedPayload(raw);
}

async function processScannedPayload(raw) {
  const det = detectCodeType(raw);

  if (det.type === 'pix' && det.parsed) {
    const p = det.parsed;
    const cat = suggestCategoryByText(`${p.merchantName} ${p.description}`);
    openNfceReviewModal({
      ok: p.crcValid !== false,
      kind: 'pix',
      emitterName: p.merchantName,
      totalValue: p.amount || 0,
      issueDate: getTodayStr(),
      suggestedPaymentCode: 'TR',
      paymentText: `PIX${p.merchantCity ? ' • ' + p.merchantCity : ''}${p.crcValid === true ? ' • CRC OK' : (p.crcValid === false ? ' • CRC inválido' : '')}`,
      error: p.crcValid === false ? 'Aviso: o código verificador (CRC) deste PIX não conferiu. Revise antes de salvar.' : '',
      suggestedCategory: cat,
      items: []
    });
    return;
  }

  if (det.type === 'boleto_bank' && det.parsed) {
    const b = det.parsed;
    openNfceReviewModal({
      ok: true,
      kind: 'boleto_bank',
      emitterName: `Boleto ${b.bankName}`,
      totalValue: b.amount || 0,
      issueDate: b.dueDate || getTodayStr(),
      suggestedPaymentCode: 'DB',
      paymentText: `Banco ${b.bankCode} (${b.bankName})${b.dueDate ? ' • Venc. ' + b.dueDate : ''}`,
      items: []
    });
    return;
  }

  if (det.type === 'boleto_concessionaria' && det.parsed) {
    const bc = det.parsed;
    const cat = suggestCategoryByText(bc.segmentLabel, bc.codeHint);
    openNfceReviewModal({
      ok: bc.isRealValue,
      kind: 'boleto_concessionaria',
      emitterName: bc.segmentLabel,
      totalValue: bc.isRealValue ? bc.amount : 0,
      issueDate: getTodayStr(),
      suggestedPaymentCode: 'DB',
      paymentText: `Arrecadação / Concessionária • ${bc.segmentLabel}`,
      error: bc.isRealValue ? '' : 'Este código contém valor de referência. Informe o valor total manualmente.',
      suggestedCategory: cat,
      items: []
    });
    return;
  }

  if (det.type === 'nfce_html' || det.type === 'nf3e_html') {
    const parsed = parseFiscalHtmlClient(det.raw, '');
    parsed.suggestedCategory = suggestCategoryByText(`${parsed.emitterName} ${parsed.kind}`);
    openNfceReviewModal(parsed);
    return;
  }

  if (det.type === 'access_key_44' && det.keyInfo) {
    const ki = det.keyInfo;
    openNfceReviewModal({
      ok: false,
      kind: ki.kind,
      accessKey: ki.accessKey,
      cnpj: ki.cnpj,
      cnpjDigits: ki.cnpjDigits,
      number: ki.number,
      emitterName: `${ki.kind.toUpperCase()} nº ${ki.number}`,
      issueDate: getTodayStr(),
      error: `Chave ${ki.uf} (modelo ${ki.model}, série ${ki.series}) lida localmente. Informe o valor ou cole o HTML para importar itens.`,
      items: []
    });
    return;
  }

  if (det.type === 'nfce_url' || det.type === 'nf3e_url') {
    await fetchAndReviewNfce(det.url);
    return;
  }

  showToast('Formato não reconhecido. Cole URL SEFAZ, chave 44 díg., PIX, boleto ou HTML.', 'error');
}

async function fetchAndReviewNfce(qrUrl) {
  const key = extractKeyLocally(qrUrl);
  const keyInfo = key ? parseAccessKey44(key) : null;
  if (!appState.scriptUrl || (typeof isDemoMode !== 'undefined' && isDemoMode)) {
    openNfceReviewModal({
      ok: false,
      kind: keyInfo && keyInfo.model === '66' ? 'nf3e' : 'nfce',
      sourceUrl: qrUrl,
      accessKey: key,
      cnpj: keyInfo ? keyInfo.cnpj : '',
      cnpjDigits: keyInfo ? keyInfo.cnpjDigits : '',
      number: keyInfo ? keyInfo.number : '',
      error: 'Google Sheets não conectado (ou Modo Demo ativo). Conecte em Configurações para consulta automática, ou cole o HTML/preencha manualmente.'
    });
    return;
  }
  showToast('Consultando portal SEFAZ...', 'info');
  try {
    const res = await fetch(`${appState.scriptUrl}?action=nfce&url=${encodeURIComponent(qrUrl)}`);
    const data = await res.json();
    let merged = (data && typeof data === 'object')
      ? { ...data, sourceUrl: data.sourceUrl || qrUrl }
      : { ok: false, sourceUrl: qrUrl, accessKey: key, error: 'Resposta inválida do servidor.' };

    // Enriquecimento client-side se o backend retornou HTML sem bloqueio
    if (merged.html && !merged.blocked) {
      const clientParsed = parseFiscalHtmlClient(merged.html, qrUrl);
      if ((!merged.items || merged.items.length === 0) && clientParsed.items.length > 0) {
        merged.items = clientParsed.items;
        merged.itemsCount = clientParsed.items.length;
      }
      if (!merged.totalValue && clientParsed.totalValue > 0) merged.totalValue = clientParsed.totalValue;
      if (!merged.emitterName && clientParsed.emitterName) merged.emitterName = clientParsed.emitterName;
      if (!merged.issueDate && clientParsed.issueDate) merged.issueDate = clientParsed.issueDate;
      if (!merged.accessKey && clientParsed.accessKey) merged.accessKey = clientParsed.accessKey;
      if (!merged.cnpj && clientParsed.cnpj) { merged.cnpj = clientParsed.cnpj; merged.cnpjDigits = clientParsed.cnpjDigits; }
      if (!merged.ok && (merged.totalValue > 0 || (merged.items && merged.items.length > 0))) {
        merged.ok = true;
        merged.error = '';
      }
    }
    merged.suggestedCategory = suggestCategoryByText(`${merged.emitterName || ''} ${merged.kind || ''}`);
    openNfceReviewModal(merged);
  } catch (err) {
    openNfceReviewModal({
      ok: false,
      kind: keyInfo && keyInfo.model === '66' ? 'nf3e' : 'nfce',
      sourceUrl: qrUrl,
      accessKey: key,
      cnpj: keyInfo ? keyInfo.cnpj : '',
      cnpjDigits: keyInfo ? keyInfo.cnpjDigits : '',
      number: keyInfo ? keyInfo.number : '',
      error: `Falha ao consultar a SEFAZ: ${err.message || err}. Cole o HTML da nota ou preencha manualmente.`
    });
  }
}

// ==================== MODAL DE REVISÃO & MEMÓRIA POR CNPJ ====================
function populateNfceSubcategories(selectedCode) {
  const grp = document.getElementById('nfce-group').value;
  const g = appState.categories.find(c => c.group === grp);
  const subSel = document.getElementById('nfce-sub');
  subSel.innerHTML = g
    ? g.items.map(i => `<option value="${escapeHtml(i.code)}|${escapeHtml(i.name)}">${escapeHtml(i.code)} - ${escapeHtml(i.name)}</option>`).join('')
    : '';
  if (selectedCode) {
    const opt = Array.from(subSel.options).find(o => o.value.startsWith(selectedCode + '|'));
    if (opt) subSel.value = opt.value;
  }
}

function openNfceReviewModal(data) {
  const items = Array.isArray(data.items) ? data.items.map(normalizeNfceItem) : [];
  nfceCtx = {
    kind: data.kind || 'nfce',
    sourceUrl: data.sourceUrl || '',
    accessKey: cleanDigits(data.accessKey || ''),
    cnpj: data.cnpj || '',
    cnpjDigits: cleanDigits(data.cnpjDigits || data.cnpj || ''),
    number: data.number || '',
    emitterName: data.emitterName || '',
    paymentText: data.paymentText || '',
    grossAmount: data.grossAmount != null ? Number(data.grossAmount) : null,
    discountTotal: Number(data.discountTotal || 0),
    taxesTotal: Number(data.taxesTotal || 0),
    items,
    itemsCount: Number(data.itemsCount || items.length || 0)
  };

  const titleMap = {
    nfce: 'Cupom Fiscal (NFC-e)',
    nf3e: 'Conta de Energia (NF3e)',
    nfe: 'Nota Fiscal (NF-e)',
    pix: 'PIX Copia e Cola',
    boleto_bank: 'Boleto Bancário',
    boleto_concessionaria: 'Conta / Concessionária'
  };
  const titleEl = document.getElementById('nfce-review-title-text');
  if (titleEl) titleEl.textContent = titleMap[nfceCtx.kind] || 'Revisar Documento';

  const warnEl = document.getElementById('nfce-review-warn');
  if ((!data.ok && data.error) || data.error) {
    warnEl.textContent = data.error || 'Não foi possível ler todos os dados. Confira e complete manualmente.';
    warnEl.classList.remove('hidden');
  } else {
    warnEl.classList.add('hidden');
  }

  const dupEl = document.getElementById('nfce-review-dup');
  const dupTx = nfceCtx.accessKey.length === 44
    ? (appState.transactions || []).find(t => t.nfceKey === nfceCtx.accessKey)
    : null;
  if (dupTx) {
    dupEl.textContent = `Atenção: este cupom já foi lançado em ${dupTx.purchaseDate || dupTx.date} (${formatBRL(dupTx.amount)} - ${dupTx.description}).`;
    dupEl.classList.remove('hidden');
  } else {
    dupEl.classList.add('hidden');
  }

  const parts = [];
  if (nfceCtx.cnpj) parts.push(`CNPJ ${nfceCtx.cnpj}`);
  if (nfceCtx.number) parts.push(`${nfceCtx.kind.toUpperCase()} ${nfceCtx.number}`);
  if (nfceCtx.itemsCount > 0) parts.push(`${nfceCtx.itemsCount} item(ns)`);
  document.getElementById('nfce-review-meta').textContent = parts.join(' • ');

  document.getElementById('nfce-amount').value = Number(data.totalValue || 0) > 0 ? Number(data.totalValue).toFixed(2) : '';
  document.getElementById('nfce-date').value = data.dueDate || data.issueDate || getTodayStr();
  document.getElementById('nfce-desc').value = nfceCtx.emitterName || '';

  const mem = nfceCtx.cnpjDigits && appState.nfceMemory ? appState.nfceMemory[nfceCtx.cnpjDigits] : null;
  const smartCat = (!mem && data.suggestedCategory) ? data.suggestedCategory : (!mem ? suggestCategoryByText(`${nfceCtx.emitterName} ${nfceCtx.kind}`) : null);

  const grpSel = document.getElementById('nfce-group');
  const expGroups = appState.categories.filter(c => c.type === 'expense');
  grpSel.innerHTML = expGroups.map(g => `<option value="${escapeHtml(g.group)}">${escapeHtml(g.group)}</option>`).join('');
  if (mem && expGroups.some(g => g.group === mem.group)) {
    grpSel.value = mem.group;
  } else if (smartCat && expGroups.some(g => g.group === smartCat.group)) {
    grpSel.value = smartCat.group;
  } else if (expGroups.some(g => g.group === 'Alimentação')) {
    grpSel.value = 'Alimentação';
  }
  populateNfceSubcategories(mem ? mem.code : (smartCat ? smartCat.code : ''));

  const cardSel = document.getElementById('nfce-card-select');
  if (appState.cards.length) {
    cardSel.innerHTML = appState.cards.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (Venc. ${c.dueDay})</option>`).join('');
    if (mem && mem.cardId && appState.cards.some(c => c.id === mem.cardId)) cardSel.value = mem.cardId;
  } else {
    cardSel.innerHTML = '<option value="">Nenhum cartão cadastrado</option>';
  }

  const hintEl = document.getElementById('nfce-pay-hint');
  if (nfceCtx.paymentText) {
    hintEl.textContent = `Identificado: "${nfceCtx.paymentText}"`;
    hintEl.classList.remove('hidden');
  } else {
    hintEl.classList.add('hidden');
  }

  const initialPay = (mem && mem.payment) || data.suggestedPaymentCode || 'DB';
  document.getElementById('nfce-installments').value = '2';
  selectNfcePay(initialPay);

  document.getElementById('nfce-remember-wrap').classList.toggle('hidden', !nfceCtx.cnpjDigits);
  document.getElementById('nfce-remember-cnpj').checked = true;

  const itemsWrap = document.getElementById('nfce-items-preview-wrap');
  if (items.length > 0) {
    itemsWrap.classList.remove('hidden');
    const canRemote = Boolean(appState.scriptUrl && !(typeof isDemoMode !== 'undefined' && isDemoMode));
    document.getElementById('nfce-save-items-chk').checked = canRemote;
    document.getElementById('nfce-save-items-label').textContent = canRemote
      ? `Salvar ${items.length} item(ns) na aba Itens_NFCe da planilha`
      : `Manter ${items.length} item(ns) em cache local (Demo/Offline)`;
    document.getElementById('nfce-items-summary-label').textContent = `Ver ${items.length} item(ns) lido(s) ▾`;
    const sumItems = items.reduce((s, it) => s + Number(it.totalPrice || 0), 0);
    const checkParts = [`Soma: ${formatBRL(sumItems)}`];
    if (nfceCtx.discountTotal > 0) checkParts.push(`Desc.: -${formatBRL(nfceCtx.discountTotal)}`);
    document.getElementById('nfce-items-sum-check').textContent = checkParts.join(' • ');
    document.getElementById('nfce-items-preview-list').innerHTML = items.map(it => {
      const qtyStr = Number(it.qty || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
      return `
        <div class="px-2.5 py-1.5 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="font-semibold text-slate-800 truncate">${escapeHtml(it.name)}</div>
            <div class="text-[10px] text-slate-500">${it.code ? `Cód. ${escapeHtml(it.code)} • ` : ''}${qtyStr} ${escapeHtml(it.unit)} × ${formatBRL(it.unitPrice)}</div>
          </div>
          <div class="font-bold text-slate-900 shrink-0 tabular-nums">${formatBRL(it.totalPrice)}</div>
        </div>`;
    }).join('');
  } else {
    itemsWrap.classList.add('hidden');
  }

  document.getElementById('modal-nfce-review').classList.remove('hidden');
  lucide.createIcons();
}

function closeNfceReviewModal() {
  document.getElementById('modal-nfce-review').classList.add('hidden');
}

function rescanNfce() {
  closeNfceReviewModal();
  openNfceScanner();
}

function selectNfcePay(code) {
  nfceSelectedPay = code === 'PIX' ? 'TR' : code;
  document.querySelectorAll('.nfce-pay-btn').forEach(btn => {
    const active = btn.dataset.pay === nfceSelectedPay;
    btn.className = active
      ? 'nfce-pay-btn py-2 px-1 rounded-xl border border-brand-600 bg-brand-600 text-white text-[11px] font-bold shadow-xs transition-all'
      : 'nfce-pay-btn py-2 px-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-bold transition-all';
  });
  const isCard = nfceSelectedPay === 'CC' || nfceSelectedPay === 'PC';
  document.getElementById('nfce-card-wrap').classList.toggle('hidden', !isCard);
  document.getElementById('nfce-inst-wrap').classList.toggle('hidden', nfceSelectedPay !== 'PC');
  updateNfceCardHint();
}

function updateNfceCardHint() {
  const hint = document.getElementById('nfce-card-hint');
  if (!hint || (nfceSelectedPay !== 'CC' && nfceSelectedPay !== 'PC')) return;
  const cardId = document.getElementById('nfce-card-select').value;
  const card = appState.cards.find(c => c.id === cardId);
  if (!card) {
    hint.textContent = 'Cadastre um cartão em Configurações para lançar no crédito.';
    return;
  }
  const pDate = document.getElementById('nfce-date').value || getTodayStr();
  const invMonth = computeCardInvoiceMonth(card, pDate);
  let extra = '';
  if (nfceSelectedPay === 'PC') {
    const amt = parseFloat(document.getElementById('nfce-amount').value || '0') || 0;
    const n = Math.max(2, parseInt(document.getElementById('nfce-installments').value || '2', 10));
    if (amt > 0) extra = ` • ${n}× de ~${formatBRL(amt / n)}`;
  }
  hint.textContent = `Cai na fatura de ${monthLabel(invMonth)} (venc. dia ${card.dueDay} • fecha dia ${card.closeDay})${extra}.`;
}

async function saveNfceExpense(e) {
  e.preventDefault();
  if (!currentUser) return;
  const amount = parseFloat(document.getElementById('nfce-amount').value);
  const pDate = document.getElementById('nfce-date').value || getTodayStr();
  const desc = (document.getElementById('nfce-desc').value || '').trim();
  const group = document.getElementById('nfce-group').value;
  const [code, subgroup] = (document.getElementById('nfce-sub').value || '').split('|');
  const isCard = nfceSelectedPay === 'CC' || nfceSelectedPay === 'PC';
  const saveItemsChk = document.getElementById('nfce-save-items-chk');
  const hasItems = Boolean(nfceCtx && nfceCtx.items.length > 0);
  const canRemote = Boolean(appState.scriptUrl && !(typeof isDemoMode !== 'undefined' && isDemoMode));
  const shouldSaveRemoteItems = Boolean(saveItemsChk && saveItemsChk.checked && hasItems && canRemote);

  if (!amount || amount <= 0) return showToast('Informe um valor válido.', 'error');

  const nfceMetaFields = nfceCtx ? {
    fiscalKind: nfceCtx.kind || 'nfce',
    nfceKey: nfceCtx.accessKey || '',
    nfceCnpj: nfceCtx.cnpj || '',
    nfceNumber: nfceCtx.number || '',
    nfceItemsCount: nfceCtx.items.length || nfceCtx.itemsCount || 0,
    nfceGross: nfceCtx.grossAmount,
    nfceDiscount: nfceCtx.discountTotal || 0,
    nfceTaxes: nfceCtx.taxesTotal || 0,
    nfcePaymentText: nfceCtx.paymentText || ''
  } : {};

  let primaryTxId = '';

  if (isCard) {
    const cardId = document.getElementById('nfce-card-select').value;
    const card = appState.cards.find(c => c.id === cardId);
    if (!card) return showToast('Cadastre um cartão em Configurações primeiro.', 'error');

    const totalInst = nfceSelectedPay === 'PC'
      ? Math.max(2, Math.min(48, parseInt(document.getElementById('nfce-installments').value || '2', 10)))
      : 1;
    const firstMonth = computeCardInvoiceMonth(card, pDate);
    const seriesId = totalInst > 1 ? 'nfce_cc_' + Date.now() : null;
    const { baseCents, remainderCents } = splitCents(amount, totalInst);

    for (let p = 1; p <= totalInst; p++) {
      const m = addMonths(firstMonth, p - 1);
      const dt = makeDateInMonth(m, card.dueDay);
      const cents = p === totalInst ? baseCents + remainderCents : baseCents;
      const id = `tx_nfce_${Date.now()}_${p}_${Math.random().toString(36).slice(2, 5)}`;
      if (p === 1) primaryTxId = id;
      appState.transactions.unshift({
        id, date: dt, dueDay: card.dueDay, purchaseDate: pDate,
        userId: currentUser.id, userName: currentUser.name,
        type: 'expense', code, group, subgroup,
        payment: totalInst > 1 ? 'PC' : 'CC', cardId: card.id,
        amount: Number((cents / 100).toFixed(2)),
        installmentCurrent: p, installmentTotal: totalInst,
        description: desc, seriesId, status: 'confirmed',
        paid: false, paidAmount: 0,
        ...nfceMetaFields
      });
    }
  } else {
    primaryTxId = `tx_nfce_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    appState.transactions.unshift({
      id: primaryTxId, date: pDate, dueDay: parseInt(pDate.slice(8, 10), 10) || 1,
      purchaseDate: pDate, userId: currentUser.id, userName: currentUser.name,
      type: 'expense', code, group, subgroup, payment: nfceSelectedPay,
      amount: Number(amount.toFixed(2)), description: desc,
      isRecurring: false, seriesId: null, postMode: 'auto', status: 'confirmed',
      ...nfceMetaFields
    });
  }

  if (nfceCtx && nfceCtx.cnpjDigits && document.getElementById('nfce-remember-cnpj').checked) {
    if (!appState.nfceMemory || typeof appState.nfceMemory !== 'object') appState.nfceMemory = {};
    appState.nfceMemory[nfceCtx.cnpjDigits] = {
      group, code, payment: nfceSelectedPay,
      cardId: isCard ? document.getElementById('nfce-card-select').value : ''
    };
  }

  if (hasItems) {
    const cacheKey = nfceCtx.accessKey || primaryTxId;
    nfceItemsCache.set(cacheKey, nfceCtx.items);
    saveNfceItemsCacheToStorage();
  }

  saveState(true);
  closeNfceReviewModal();

  if (shouldSaveRemoteItems) {
    try {
      const itemRes = await fetch(appState.scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'save_nfce_items',
          txId: primaryTxId,
          accessKey: nfceCtx.accessKey,
          purchaseDate: pDate,
          emitterName: desc,
          cnpj: nfceCtx.cnpj,
          number: nfceCtx.number,
          group, subgroup,
          userName: currentUser.name,
          items: nfceCtx.items
        })
      });
      const itemJson = await itemRes.json();
      if (itemJson.ok) {
        const count = itemJson.saved || itemJson.savedCount || nfceCtx.items.length;
        showToast(`Lançamento salvo + ${count} item(ns) em Itens_NFCe!`);
      } else {
        showToast(`Lançamento salvo, mas itens falharam: ${itemJson.error || 'erro'}`, 'error');
      }
    } catch {
      showToast('Lançamento salvo! Não foi possível gravar itens na planilha agora (salvos localmente).', 'info');
    }
  } else {
    showToast('Lançamento salvo com sucesso!');
  }

  if (activeTab === 'dashboard') renderDashboard();
  if (activeTab === 'statement') renderStatement();
  updateNotifBadge();
}

// ==================== LIMPEZA REMOTA AO EXCLUIR ====================
async function maybeDeleteRemoteNfceItems(tx) {
  if (!tx) return;
  if (tx.nfceKey && (appState.transactions || []).some(t => t.nfceKey === tx.nfceKey)) return;
  const cacheKey = tx.nfceKey || tx.id;
  nfceItemsCache.delete(cacheKey);
  expandedNfceTxs.delete(tx.id);
  saveNfceItemsCacheToStorage();
  if (!appState.scriptUrl || (typeof isDemoMode !== 'undefined' && isDemoMode)) return;
  try {
    await fetch(appState.scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'delete_nfce_items',
        txId: tx.id,
        accessKey: tx.nfceKey || ''
      })
    });
  } catch {}
}

async function maybeDeleteRemoteNfceItemsBatch(removedList) {
  if (!Array.isArray(removedList) || !removedList.length) return;
  const accessKeys = [];
  const txIds = [];
  removedList.forEach(t => {
    if (!t || (!t.nfceKey && !(Number(t.nfceItemsCount || 0) > 0))) return;
    if (t.nfceKey) {
      const stillExists = (appState.transactions || []).some(rem => rem.nfceKey === t.nfceKey);
      if (!stillExists && !accessKeys.includes(t.nfceKey)) {
        accessKeys.push(t.nfceKey);
        nfceItemsCache.delete(t.nfceKey);
      }
    } else {
      txIds.push(t.id);
      nfceItemsCache.delete(t.id);
    }
    expandedNfceTxs.delete(t.id);
  });
  saveNfceItemsCacheToStorage();
  if ((!accessKeys.length && !txIds.length) || !appState.scriptUrl || (typeof isDemoMode !== 'undefined' && isDemoMode)) return;
  try {
    await fetch(appState.scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'delete_nfce_items', accessKeys, txIds })
    });
  } catch {}
}

// ==================== EXPANSÃO INLINE NO EXTRATO ====================
function getNfceCacheKeyForTx(tx) {
  return (tx && tx.nfceKey) ? tx.nfceKey : (tx ? tx.id : '');
}

function renderNfceInlineBodyHtml(tx) {
  const cacheKey = getNfceCacheKeyForTx(tx);
  const cached = nfceItemsCache.get(cacheKey);
  if (!cached) {
    return `<div class="text-[11px] text-slate-400 py-1.5 flex items-center gap-1.5">
      <i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> Carregando itens da planilha...
    </div>`;
  }
  if (cached && cached.error) {
    return `<div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-rose-600 py-1.5">
      <span>${escapeHtml(cached.error)}</span>
      <button type="button" data-txid="${escapeHtml(tx.id)}" onclick="reloadNfceItemsInline(this.dataset.txid)" class="font-bold underline">Tentar de novo</button>
    </div>`;
  }
  if (!Array.isArray(cached) || !cached.length) {
    return `<div class="text-[11px] text-slate-400 py-1.5">Nenhum item detalhado encontrado na aba Itens_NFCe.</div>`;
  }

  const rowsHtml = cached.map(rawIt => {
    const it = normalizeNfceItem(rawIt);
    const qtyStr = Number(it.qty || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
    return `
      <tr class="border-t border-slate-100 text-[11px]">
        <td class="py-1.5 pr-2 text-slate-800">
          <div class="font-semibold leading-tight">${escapeHtml(it.name)}</div>
          ${it.code ? `<span class="text-[9px] text-slate-400">Cód. ${escapeHtml(it.code)}</span>` : ''}
        </td>
        <td class="py-1.5 px-2 text-right text-slate-500 whitespace-nowrap tabular-nums money-val">${qtyStr} ${escapeHtml(it.unit)} × ${formatBRL(it.unitPrice)}</td>
        <td class="py-1.5 pl-2 text-right font-bold text-slate-800 whitespace-nowrap tabular-nums money-val">${formatBRL(it.totalPrice)}</td>
      </tr>`;
  }).join('');

  const footParts = [];
  if (tx.nfceGross != null && Number(tx.nfceDiscount || 0) > 0) footParts.push(`Subtotal: <span class="money-val">${formatBRL(tx.nfceGross)}</span>`);
  if (Number(tx.nfceDiscount || 0) > 0) footParts.push(`<span class="text-emerald-700 font-semibold">Desconto: -<span class="money-val">${formatBRL(tx.nfceDiscount)}</span></span>`);
  footParts.push(`<strong class="text-slate-800">Pago: <span class="money-val">${formatBRL(tx.amount)}</span></strong>`);
  if (Number(tx.nfceTaxes || 0) > 0) footParts.push(`Tributos aprox.: <span class="money-val">${formatBRL(tx.nfceTaxes)}</span>`);

  return `
    <div class="overflow-x-auto">
      <table class="w-full border-collapse">
        <thead>
          <tr class="text-[10px] uppercase tracking-wide text-slate-400 text-left">
            <th class="pb-1 pr-2 font-bold">Produto</th>
            <th class="pb-1 px-2 text-right font-bold">Qtd × Unit.</th>
            <th class="pb-1 pl-2 text-right font-bold">Total</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <div class="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
      <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">${footParts.join(' • ')}</div>
      <button type="button" data-txid="${escapeHtml(tx.id)}" onclick="openReceiptItemsModal(this.dataset.txid)" class="text-brand-700 font-bold hover:underline">Abrir em tela cheia</button>
    </div>`;
}

async function toggleNfceItemsInline(txId) {
  const tx = (appState.transactions || []).find(t => t.id === txId);
  if (!tx) return;
  if (expandedNfceTxs.has(txId)) expandedNfceTxs.delete(txId);
  else expandedNfceTxs.add(txId);

  const isOpen = expandedNfceTxs.has(txId);
  const panel = document.getElementById(`nfce-panel-${txId}`);
  const chev = document.getElementById(`nfce-chev-${txId}`);
  if (chev) chev.classList.toggle('is-open', isOpen);
  if (!panel) return;
  panel.classList.toggle('hidden', !isOpen);

  if (isOpen) {
    const cacheKey = getNfceCacheKeyForTx(tx);
    if (Array.isArray(nfceItemsCache.get(cacheKey))) {
      panel.innerHTML = renderNfceInlineBodyHtml(tx);
    } else {
      await reloadNfceItemsInline(txId);
    }
  }
}

async function reloadNfceItemsInline(txId) {
  const tx = (appState.transactions || []).find(t => t.id === txId);
  const panel = document.getElementById(`nfce-panel-${txId}`);
  if (!tx || !panel) return;
  if (!appState.scriptUrl || (typeof isDemoMode !== 'undefined' && isDemoMode)) {
    panel.innerHTML = '<div class="text-[11px] text-amber-700 py-1.5">Itens indisponíveis no cache local. Conecte o Google Sheets em Configurações.</div>';
    return;
  }
  const cacheKey = getNfceCacheKeyForTx(tx);
  nfceItemsCache.delete(cacheKey);
  panel.innerHTML = renderNfceInlineBodyHtml(tx);
  lucide.createIcons();
  try {
    const qs = new URLSearchParams({ action: 'nfce_items', txId: tx.id, accessKey: tx.nfceKey || '' });
    const j = await (await fetch(`${appState.scriptUrl}?${qs}`)).json();
    if (j.ok) {
      const normalized = (j.items || []).map(normalizeNfceItem);
      nfceItemsCache.set(cacheKey, normalized);
      saveNfceItemsCacheToStorage();
    } else {
      nfceItemsCache.set(cacheKey, { error: j.error || 'Erro ao buscar itens.' });
    }
  } catch {
    nfceItemsCache.set(cacheKey, { error: 'Falha de conexão ao carregar itens.' });
  }
  const livePanel = document.getElementById(`nfce-panel-${txId}`);
  if (livePanel) livePanel.innerHTML = renderNfceInlineBodyHtml(tx);
}

// ==================== MODAL: ITENS NFC-e & HISTÓRICO DE PREÇOS ====================
async function openReceiptItemsModal(txId) {
  const tx = (appState.transactions || []).find(t => t.id === txId);
  if (!tx) return;
  document.getElementById('nfce-items-modal-title').textContent = `Itens: ${tx.description}`;
  document.getElementById('nfce-items-search-bar').classList.add('hidden');
  document.getElementById('nfce-items-stats').classList.add('hidden');
  document.getElementById('modal-nfce-items').classList.remove('hidden');
  lucide.createIcons();

  const cached = nfceItemsCache.get(getNfceCacheKeyForTx(tx));
  if (Array.isArray(cached) && cached.length > 0 && (!appState.scriptUrl || (typeof isDemoMode !== 'undefined' && isDemoMode))) {
    renderNfceItemsTable({ ok: true, items: cached }, true);
    return;
  }
  if (!appState.scriptUrl || (typeof isDemoMode !== 'undefined' && isDemoMode)) {
    renderNfceItemsTable({ ok: true, items: Array.isArray(cached) ? cached : [] }, true);
    return;
  }

  document.getElementById('nfce-items-modal-body').innerHTML = '<div class="p-6 text-center text-slate-400">Buscando itens na planilha...</div>';
  try {
    const qs = new URLSearchParams({ action: 'nfce_items', txId: tx.id, accessKey: tx.nfceKey || '' });
    const j = await (await fetch(`${appState.scriptUrl}?${qs}`)).json();
    if (j.ok) {
      const normalized = (j.items || []).map(normalizeNfceItem);
      nfceItemsCache.set(getNfceCacheKeyForTx(tx), normalized);
      saveNfceItemsCacheToStorage();
      renderNfceItemsTable({ ...j, items: normalized }, true);
    } else {
      renderNfceItemsTable(j, true);
    }
  } catch {
    if (Array.isArray(cached)) renderNfceItemsTable({ ok: true, items: cached }, true);
    else document.getElementById('nfce-items-modal-body').innerHTML = '<div class="p-6 text-center text-rose-600">Erro ao carregar itens da planilha.</div>';
  }
}

function openNfceItemsSearchModal() {
  if (!appState.scriptUrl || (typeof isDemoMode !== 'undefined' && isDemoMode)) {
    // No modo Demo ou offline, pesquisa no cache local
    document.getElementById('nfce-items-modal-title').textContent = 'Itens NFC-e (Cache Local)';
    document.getElementById('nfce-items-search-bar').classList.remove('hidden');
    document.getElementById('nfce-items-month').value = '';
    document.getElementById('nfce-items-q').value = '';
    document.getElementById('modal-nfce-items').classList.remove('hidden');
    lucide.createIcons();
    searchNfceItems();
    return;
  }
  document.getElementById('nfce-items-modal-title').textContent = 'Itens NFC-e & Histórico de Preços';
  document.getElementById('nfce-items-search-bar').classList.remove('hidden');
  document.getElementById('nfce-items-month').value = '';
  document.getElementById('nfce-items-q').value = '';
  document.getElementById('modal-nfce-items').classList.remove('hidden');
  lucide.createIcons();
  searchNfceItems();
}

function closeNfceItemsModal() {
  document.getElementById('modal-nfce-items').classList.add('hidden');
}

async function searchNfceItems() {
  const q = (document.getElementById('nfce-items-q').value || '').trim();
  const month = (document.getElementById('nfce-items-month').value || '').trim();
  if (!appState.scriptUrl || (typeof isDemoMode !== 'undefined' && isDemoMode)) {
    const all = [];
    nfceItemsCache.forEach((arr, key) => {
      if (!Array.isArray(arr)) return;
      const tx = (appState.transactions || []).find(t => t.nfceKey === key || t.id === key);
      arr.forEach(rawIt => {
        const it = normalizeNfceItem(rawIt);
        if (!it.purchaseDate && tx) it.purchaseDate = tx.purchaseDate || tx.date || '';
        if (!it.emitterName && tx) it.emitterName = tx.description || '';
        const qLow = q.toLowerCase();
        if (month && it.purchaseDate.slice(0, 7) !== month) return;
        if (qLow && !`${it.name} ${it.emitterName} ${it.code}`.toLowerCase().includes(qLow)) return;
        all.push(it);
      });
    });
    let minUnit = Infinity, maxUnit = 0, sumUnit = 0, cnt = 0;
    all.forEach(it => {
      if (it.unitPrice > 0) {
        if (it.unitPrice < minUnit) minUnit = it.unitPrice;
        if (it.unitPrice > maxUnit) maxUnit = it.unitPrice;
        sumUnit += it.unitPrice;
        cnt++;
      }
    });
    renderNfceItemsTable({
      ok: true,
      items: all,
      stats: {
        count: all.length,
        minUnit: minUnit === Infinity ? 0 : minUnit,
        maxUnit,
        avgUnit: cnt ? sumUnit / cnt : 0
      }
    }, false);
    return;
  }

  document.getElementById('nfce-items-modal-body').innerHTML = '<div class="p-6 text-center text-slate-400">Consultando Itens_NFCe...</div>';
  try {
    const qs = new URLSearchParams({ action: 'nfce_items', q, month, limit: '500' });
    const j = await (await fetch(`${appState.scriptUrl}?${qs}`)).json();
    if (j.ok && Array.isArray(j.items)) j.items = j.items.map(normalizeNfceItem);
    renderNfceItemsTable(j, false);
  } catch {
    document.getElementById('nfce-items-modal-body').innerHTML = '<div class="p-6 text-center text-rose-600">Erro ao consultar Itens_NFCe. Verifique se o Code.gs v4.1 foi implantado.</div>';
  }
}

function renderNfceItemsTable(res, singleReceipt) {
  const body = document.getElementById('nfce-items-modal-body');
  const statsWrap = document.getElementById('nfce-items-stats');
  if (!res || !res.ok) {
    statsWrap.classList.add('hidden');
    body.innerHTML = `<div class="p-6 text-center text-rose-600">${escapeHtml((res && res.error) || 'Resposta inválida.')}</div>`;
    return;
  }
  const items = (res.items || []).map(normalizeNfceItem);
  if (!items.length) {
    statsWrap.classList.add('hidden');
    body.innerHTML = '<div class="p-6 text-center text-slate-400">Nenhum item encontrado.</div>';
    return;
  }

  if (!singleReceipt && res.stats) {
    statsWrap.classList.remove('hidden');
    document.getElementById('nfce-stat-count').textContent = res.stats.count;
    document.getElementById('nfce-stat-min').textContent = formatBRL(res.stats.minUnit);
    document.getElementById('nfce-stat-max').textContent = formatBRL(res.stats.maxUnit);
    document.getElementById('nfce-stat-avg').textContent = formatBRL(res.stats.avgUnit);
  } else {
    statsWrap.classList.add('hidden');
  }

  const rowsHtml = items.map(it => {
    const qtyStr = Number(it.qty || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
    return `
      <tr class="border-t border-slate-100 hover:bg-slate-50">
        ${singleReceipt ? '' : `<td class="px-3 py-2 whitespace-nowrap text-slate-500">${escapeHtml(it.purchaseDate)}</td><td class="px-3 py-2 max-w-[140px] truncate text-slate-600">${escapeHtml(it.emitterName)}</td>`}
        <td class="px-3 py-2 font-semibold text-slate-900">
          ${escapeHtml(it.name)}
          ${it.code ? `<span class="block text-[9px] font-normal text-slate-400">Cód. ${escapeHtml(it.code)}</span>` : ''}
        </td>
        <td class="px-3 py-2 whitespace-nowrap text-right text-slate-600 tabular-nums">${qtyStr} ${escapeHtml(it.unit)}</td>
        <td class="px-3 py-2 whitespace-nowrap text-right text-slate-600 tabular-nums money-val">${formatBRL(it.unitPrice)}</td>
        <td class="px-3 py-2 whitespace-nowrap text-right font-bold text-slate-900 tabular-nums money-val">${formatBRL(it.totalPrice)}</td>
      </tr>`;
  }).join('');

  body.innerHTML = `
    <table class="w-full text-left border-collapse">
      <thead class="bg-slate-100 text-[10px] uppercase text-slate-600 sticky top-0">
        <tr>
          ${singleReceipt ? '' : '<th class="px-3 py-2">Data</th><th class="px-3 py-2">Local</th>'}
          <th class="px-3 py-2">Produto</th>
          <th class="px-3 py-2 text-right">Qtd/Un</th>
          <th class="px-3 py-2 text-right">Unit.</th>
          <th class="px-3 py-2 text-right">Total</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>`;
}
