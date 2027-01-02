const SHEET_DATA = 'Dados';
const SHEET_LOG = 'Log_Lancamentos';
const SHEET_NFCE_ITEMS = 'Itens_NFCe';
const CHUNK_SIZE = 40000; // margem segura abaixo do limite de 50.000 caracteres/célula

const NFCE_ITEMS_HEADERS = [
  'Lancamento_ID',
  'Chave_NFCe',
  'Seq',
  'Data_Compra',
  'Estabelecimento',
  'CNPJ',
  'Numero_NFCe',
  'Grupo',
  'Subcategoria',
  'Usuario',
  'Codigo_Prod',
  'Produto',
  'Qtd',
  'Unidade',
  'Valor_Unit',
  'Valor_Total',
  'Salvo_Em'
];

function doGet(e) {
  const params = (e && e.parameter) || {};
  const action = params.action || 'load';

  if (action === 'ping') {
    return jsonResponse({ ok: true, version: 4, nfce: true, nfceItems: true });
  }

  if (action === 'nfce') {
    const debug = String(params.debug || '') === '1';
    return jsonResponse(fetchNfceData_(params.url || '', debug));
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (action === 'nfce_items') {
    return jsonResponse(queryNfceItems_(ss, {
      txId: params.txId || '',
      accessKey: params.accessKey || '',
      q: params.q || '',
      month: params.month || '',
      limit: params.limit || 500
    }));
  }

  const sheet = getSheet(ss, SHEET_DATA);

  if (action === 'meta') {
    if (sheet.getLastRow() === 0) {
      return jsonResponse({ ok: true, updatedAt: 0, empty: true });
    }
    const metaVal = sheet.getRange('B2').getValue();
    if (typeof metaVal === 'number' && isFinite(metaVal) && metaVal > 0) {
      return jsonResponse({ ok: true, updatedAt: metaVal });
    }
    const parsed = readParsedData(sheet);
    if (!parsed.raw) {
      return jsonResponse({ ok: true, updatedAt: 0, empty: true });
    }
    if (parsed.error) {
      return jsonResponse({ ok: false, error: 'Falha ao ler metadados: ' + parsed.error });
    }
    const ts = Number((parsed.data && parsed.data.updatedAt) || 0);
    if (ts > 0) {
      try {
        sheet.getRange('B2').setNumberFormat('0').setValue(ts);
      } catch (err) {}
    }
    return jsonResponse({ ok: true, updatedAt: ts });
  }

  const parsed = readParsedData(sheet);
  if (!parsed.raw) {
    return jsonResponse({ ok: true, data: null, updatedAt: 0 });
  }
  if (parsed.error) {
    return jsonResponse({ ok: false, error: 'JSON inválido na aba Dados: ' + parsed.error });
  }
  return jsonResponse({
    ok: true,
    data: parsed.data,
    updatedAt: Number((parsed.data && parsed.data.updatedAt) || 0)
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return jsonResponse({ ok: false, error: 'Planilha ocupada. Tente novamente.' });
  }
  try {
    const body = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // Rotas dedicadas da aba Itens_NFCe (não alteram o JSON da aba Dados)
    if (body && body.action === 'save_nfce_items') {
      return jsonResponse(saveNfceItems_(ss, body));
    }
    if (body && body.action === 'delete_nfce_items') {
      return jsonResponse(deleteNfceItems_(ss, body));
    }

    // Fluxo principal: grava aba Dados + Log_Lancamentos
    const payload = body.data || body;
    const updatedAt = Number((payload && payload.updatedAt) || Date.now());
    if (payload && typeof payload === 'object') {
      payload.updatedAt = updatedAt;
    }

    const sheet = getSheet(ss, SHEET_DATA);
    const raw = JSON.stringify(payload);
    const chunks = [];
    for (let i = 0; i < raw.length; i += CHUNK_SIZE) {
      chunks.push([raw.slice(i, i + CHUNK_SIZE)]);
    }
    if (!chunks.length) chunks.push(['']);

    const requiredRows = Math.max(chunks.length, 2);
    if (sheet.getMaxRows() < requiredRows) {
      sheet.insertRowsAfter(sheet.getMaxRows(), requiredRows - sheet.getMaxRows());
    }

    const prevLastRow = sheet.getLastRow();
    const prevLastCol = sheet.getLastColumn();

    // Grava em A1:An como texto puro ('@') para evitar interpretação de fórmulas (=, +, -)
    const targetRange = sheet.getRange(1, 1, chunks.length, 1);
    targetRange.setNumberFormat('@');
    targetRange.setValues(chunks);

    // Limpa sobras de versões antigas
    if (prevLastRow > chunks.length) {
      sheet.getRange(chunks.length + 1, 1, prevLastRow - chunks.length, 1).clearContent();
    }
    if (prevLastCol > 2) {
      sheet.getRange(1, 3, Math.max(prevLastRow, 1), prevLastCol - 2).clearContent();
    }
    if (prevLastRow > 2 && prevLastCol >= 2) {
      sheet.getRange(3, 2, prevLastRow - 2, 1).clearContent();
    }

    // B1 = data/hora legível da última gravação | B2 = updatedAt (ms) para polling leve
    sheet.getRange('B1').setNumberFormat('yyyy-mm-dd hh:mm:ss').setValue(new Date());
    sheet.getRange('B2').setNumberFormat('0').setValue(updatedAt);

    if (payload && Array.isArray(payload.transactions)) {
      const log = getSheet(ss, SHEET_LOG);
      log.clearContents();
      log.appendRow(['ID','Data','Usuário','Tipo','Código','Grupo','Subcategoria','Pagto','Valor','Parcela','Descrição','Status']);
      const rows = payload.transactions.map(function(t) {
        return [
          t.id, t.date, t.userName,
          t.type === 'income' ? 'Receita'
            : t.type === 'invest_deposit' ? 'Aporte Invest.'
            : t.type === 'invest_withdraw' ? 'Resgate Invest.'
            : t.payment === 'SQ' ? 'Saque (Transf.)'
            : (t.code === 'F7' || t.isCardPayment) ? 'Pagto. Fatura Cartão'
            : 'Despesa',
          t.code, t.group, t.subgroup, t.payment, Number(t.amount || 0),
          t.installmentTotal > 1 ? (t.installmentCurrent + '/' + t.installmentTotal) : '1',
          t.description,
          t.status === 'pending' ? 'Pendente'
            : ((t.payment === 'CC' || t.payment === 'PC') && t.paid) ? 'Pago (Fatura)'
            : ((t.payment === 'CC' || t.payment === 'PC') && Number(t.paidAmount || 0) > 0) ? 'Parcial'
            : 'Confirmado'
        ];
      });
      if (rows.length) {
        if (log.getMaxRows() < rows.length + 1) {
          log.insertRowsAfter(log.getMaxRows(), rows.length + 1 - log.getMaxRows());
        }
        log.getRange(2, 1, rows.length, 12).setValues(rows);
      }
    }

    return jsonResponse({ ok: true, updatedAt: updatedAt, chunks: chunks.length });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// ==================== LEITURA & PARSER NFC-e (SEFAZ-PR) ====================

function sanitizeFetchUrl_(url) {
  // O UrlFetchApp rejeita "|" literal e espaços na query string
  return String(url || '')
    .trim()
    .replace(/\|/g, '%7C')
    .replace(/\s+/g, '%20');
}

function isAllowedNfceHost_(url) {
  const m = String(url || '').match(/^https?:\/\/([^\/:?#]+)/i);
  if (!m) return false;
  const host = m[1].toLowerCase();
  return /^(?:[a-z0-9-]+\.)*(?:fazenda|sefaz|sefa|nfce|dfeportal)\.[a-z]{2}\.gov\.br$/.test(host);
}

function parseNfceKeyFromUrl_(url) {
  const s = String(url || '');
  const pMatch = s.match(/[?&]p=([^&]+)/i);
  if (pMatch && pMatch[1]) {
    let decoded = pMatch[1];
    try { decoded = decodeURIComponent(pMatch[1]); } catch (e) {}
    const k = decoded.split('|')[0].replace(/\D/g, '');
    if (k.length === 44) return k;
  }
  const chMatch = s.match(/[?&]chNFe=(\d{44})/i);
  if (chMatch) return chMatch[1];
  const any44 = s.replace(/\D/g, '').match(/(\d{44})/);
  return any44 ? any44[1] : '';
}

function performNfceFetch_(rawUrl) {
  const safeUrl = sanitizeFetchUrl_(rawUrl);
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'pt-BR,pt;q=0.9'
  };
  try {
    return UrlFetchApp.fetch(safeUrl, {
      method: 'get',
      muteHttpExceptions: true,
      followRedirects: true,
      validateHttpsCertificates: true,
      headers: headers
    });
  } catch (err) {
    // Alguns portais .gov.br apresentam cadeia intermediária que exige fallback SSL no Apps Script
    return UrlFetchApp.fetch(safeUrl, {
      method: 'get',
      muteHttpExceptions: true,
      followRedirects: true,
      validateHttpsCertificates: false,
      headers: headers
    });
  }
}

function readHtmlWithCharset_(res) {
  const headers = res.getHeaders ? res.getHeaders() : {};
  const ct = String(headers['Content-Type'] || headers['content-type'] || '');
  const mHeader = ct.match(/charset=([^;\s"']+)/i);
  let charset = mHeader ? mHeader[1].trim() : 'UTF-8';
  let text = '';
  try {
    text = res.getContentText(charset);
  } catch (e) {
    text = res.getContentText('UTF-8');
  }
  const mMeta = text.slice(0, 1500).match(/charset=["']?([a-zA-Z0-9_-]+)/i);
  if (mMeta && mMeta[1] && mMeta[1].toLowerCase() !== charset.toLowerCase()) {
    try { text = res.getContentText(mMeta[1]); } catch (e2) {}
  }
  return text;
}

function resolveRelativeUrl_(baseUrl, maybeRel) {
  const s = String(maybeRel || '').trim().replace(/^['"]|['"]$/g, '');
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  const originMatch = String(baseUrl || '').match(/^(https?:\/\/[^\/]+)/i);
  if (!originMatch) return '';
  if (s.charAt(0) === '/') return originMatch[1] + s;
  const basePath = baseUrl.replace(/[?#].*$/, '').replace(/[^\/]*$/, '');
  return basePath + s;
}

function fetchNfceData_(rawUrl, debug) {
  const inputUrl = String(rawUrl || '').trim();
  const keyFromUrl = parseNfceKeyFromUrl_(inputUrl);

  if (!inputUrl || !/^https?:\/\//i.test(inputUrl)) {
    return { ok: false, error: 'URL do QR Code inválida ou vazia.', accessKey: keyFromUrl };
  }
  if (!isAllowedNfceHost_(inputUrl)) {
    return {
      ok: false,
      error: 'Domínio não permitido. Use apenas URL oficial da SEFAZ/Fazenda (.gov.br).',
      accessKey: keyFromUrl
    };
  }

  const safeOriginal = sanitizeFetchUrl_(inputUrl);
  const httpsUrl = safeOriginal.replace(/^http:\/\//i, 'https://');
  const candidates = (httpsUrl === safeOriginal) ? [safeOriginal] : [httpsUrl, safeOriginal];

  let html = '';
  let statusCode = 0;
  let usedUrl = '';
  const errors = [];

  for (let i = 0; i < candidates.length; i++) {
    const candidateUrl = candidates[i];
    try {
      const res = performNfceFetch_(candidateUrl);
      statusCode = res.getResponseCode();
      usedUrl = candidateUrl;
      const body = readHtmlWithCharset_(res);
      if (statusCode >= 200 && statusCode < 400 && body && body.length > 200) {
        html = body;
        break;
      }
      errors.push(candidateUrl + ' -> HTTP ' + statusCode + ' (' + (body ? body.length : 0) + ' bytes)');
    } catch (err) {
      errors.push(candidateUrl + ' -> ' + String(err));
    }
  }

  if (!html) {
    return {
      ok: false,
      blocked: false,
      statusCode: statusCode,
      error: 'Falha ao consultar a SEFAZ-PR: ' + (errors.join(' | ') || 'resposta vazia'),
      accessKey: keyFromUrl,
      sourceUrl: inputUrl
    };
  }

  // Segue 1 meta-refresh caso a SEFAZ redirecione via HTML
  const metaMatch = html.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=([^"'>\s]+)/i);
  if (metaMatch && metaMatch[1]) {
    const nextUrl = resolveRelativeUrl_(usedUrl, decodeHtmlEntities_(metaMatch[1]));
    if (nextUrl && isAllowedNfceHost_(nextUrl)) {
      try {
        const res2 = performNfceFetch_(nextUrl);
        if (res2.getResponseCode() >= 200 && res2.getResponseCode() < 300) {
          usedUrl = sanitizeFetchUrl_(nextUrl);
          html = readHtmlWithCharset_(res2);
        }
      } catch (eMeta) {}
    }
  }

  const parsed = parseSefazPrHtml_(html, usedUrl, keyFromUrl);

  if (!parsed.totalValue && (!parsed.items || parsed.items.length === 0)) {
    const hasCaptcha = /recaptcha|hcaptcha|captcha|cf-challenge|não sou um robô|nao sou um robo/i.test(html);
    const errOut = {
      ok: false,
      blocked: hasCaptcha,
      statusCode: statusCode,
      error: hasCaptcha
        ? 'A SEFAZ exibiu CAPTCHA ou bloqueio para o servidor do Google. Preencha o valor manualmente.'
        : 'Página retornada, mas não foi possível localizar valor/itens da nota.',
      accessKey: parsed.accessKey || keyFromUrl,
      sourceUrl: inputUrl
    };
    if (debug) errOut.snippet = html.slice(0, 1500);
    return errOut;
  }

  const result = Object.assign({
    ok: true,
    blocked: false,
    statusCode: statusCode,
    sourceUrl: inputUrl,
    finalUrl: usedUrl
  }, parsed);
  if (debug) result.snippet = html.slice(0, 1500);
  return result;
}

function parseSefazPrHtml_(html, url, fallbackKey) {
  const plain = stripTags_(html);

  // Chave de acesso (44 dígitos)
  let accessKey = fallbackKey || '';
  const chaveSpan = html.match(/class=["'][^"']*chave[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
  if (chaveSpan) {
    const digits = stripTags_(chaveSpan[1]).replace(/\D/g, '');
    if (digits.length === 44) accessKey = digits;
  }
  if (!accessKey) {
    const mKey = plain.match(/Chave\s+de\s+acesso[\s\S]{0,80}?((?:\d[\s]*){44})/i);
    if (mKey) accessKey = mKey[1].replace(/\D/g, '');
  }

  // Emitente (nome fantasia / razão social)
  let emitterName = '';
  const mMerch = html.match(/class=["'][^"']*txtTopo[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)
    || html.match(/id=["']u20["'][^>]*>([\s\S]*?)<\/div>/i);
  if (mMerch) emitterName = stripTags_(mMerch[1]);

  // CNPJ
  let cnpj = '';
  let cnpjDigits = '';
  const mCnpj = plain.match(/CNPJ\s*:?\s*(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/i);
  if (mCnpj) {
    cnpjDigits = mCnpj[1].replace(/\D/g, '');
    cnpj = formatCnpj_(cnpjDigits);
  } else if (accessKey.length === 44) {
    cnpjDigits = accessKey.slice(6, 20);
    cnpj = formatCnpj_(cnpjDigits);
  }

  // Número e Série
  let number = '';
  let series = '';
  const numMatch = plain.match(/N[úu]mero\s*:\s*(\d+)/i);
  if (numMatch) number = numMatch[1];
  const serMatch = plain.match(/S[ée]rie\s*:\s*(\d+)/i);
  if (serMatch) series = serMatch[1];

  // Emissão (DD/MM/AAAA -> YYYY-MM-DD)
  let issueDate = '';
  let issueTime = '';
  const mDate = plain.match(/Emiss[ãa]o\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}:\d{2}))?/i)
    || plain.match(/(\d{2})\/(\d{2})\/(20\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)/);
  if (mDate) {
    issueDate = mDate[3] + '-' + mDate[2] + '-' + mDate[1];
    issueTime = mDate[4] || '';
  }

  // Itens da tabela #tabResult
  const items = parseSefazPrItems_(html);

  // Totais, descontos, tributos e pagamentos (#totalNota até #infos)
  let itemsCount = 0;
  let grossAmount = null;
  let discountTotal = 0;
  let surchargeTotal = 0;
  let totalValue = null;
  let taxesTotal = 0;
  const payments = [];

  const mTotStart = html.match(/id=["']?totalNota["']?[^>]*>/i);
  if (mTotStart) {
    const rest = html.slice(mTotStart.index + mTotStart[0].length);
    const mTotEnd = rest.match(/<div[^>]*id=["']?infos["']?/i);
    const box = mTotEnd ? rest.slice(0, mTotEnd.index) : rest.slice(0, 3200);

    const blockRe = /<div[^>]*id=["']?(linhaTotal|linhaForma)["']?[^>]*>([\s\S]*?)<\/div>/gi;
    let inPayments = false;
    let bm;
    while ((bm = blockRe.exec(box)) !== null) {
      if (bm[1].toLowerCase() === 'linhaforma') {
        inPayments = true;
        continue;
      }
      const inner = bm[2];
      const mLbl = inner.match(/<label[^>]*>([\s\S]*?)<\/label>/i);
      const mVal = inner.match(/<span[^>]*class=["'][^"']*totalNumb[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
      const lbl = mLbl ? stripTags_(mLbl[1]) : '';
      const val = mVal ? parseBrNumber_(stripTags_(mVal[1])) : null;

      if (inPayments) {
        if (/Tributos|Troco|Informa[çc][ãa]o/i.test(lbl)) {
          inPayments = false;
          if (/Tributos/i.test(lbl) && val !== null) taxesTotal = val;
        } else if (lbl && val !== null) {
          payments.push({ label: lbl, amount: val });
        }
      } else {
        if (/Qtd\.\s*total\s*de\s*itens/i.test(lbl) && val !== null) itemsCount = Math.round(val);
        else if (/^Valor\s+total/i.test(lbl) && val !== null) grossAmount = val;
        else if (/^Descontos?/i.test(lbl) && val !== null) discountTotal = val;
        else if (/^Acr[ée]scimos?/i.test(lbl) && val !== null) surchargeTotal = val;
        else if (/^Valor\s+a\s+pagar/i.test(lbl) && val !== null) totalValue = val;
        else if (/Tributos/i.test(lbl) && val !== null) taxesTotal = val;
      }
    }
  }

  // Fallbacks de segurança
  if (totalValue === null) {
    if (grossAmount !== null) {
      totalValue = Number(Math.max(0, grossAmount - discountTotal + surchargeTotal).toFixed(2));
    } else {
      const mAmt = html.match(/class=["'][^"']*totalNumb[^"']*txtMax[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
      if (mAmt) totalValue = parseBrNumber_(stripTags_(mAmt[1]));
    }
  }
  if ((totalValue === null || totalValue === 0) && items.length > 0) {
    const sumItems = items.reduce(function(acc, it) { return acc + Number(it.totalPrice || 0); }, 0);
    totalValue = Number(Math.max(0, sumItems - discountTotal + surchargeTotal).toFixed(2));
  }
  if (!itemsCount) itemsCount = items.length;

  const paymentText = payments.map(function(p) { return p.label; }).join(' / ');
  const suggestedPaymentCode = mapPaymentTextToCode_(paymentText);

  return {
    uf: 'PR',
    accessKey: accessKey,
    emitterName: emitterName,
    cnpj: cnpj,
    cnpjDigits: cnpjDigits,
    number: number,
    series: series,
    issueDate: issueDate,
    issueTime: issueTime,
    grossAmount: grossAmount !== null ? Number(grossAmount.toFixed(2)) : null,
    discountTotal: Number((discountTotal || 0).toFixed(2)),
    surchargeTotal: Number((surchargeTotal || 0).toFixed(2)),
    totalValue: Number(((totalValue !== null ? totalValue : 0)).toFixed(2)),
    taxesTotal: Number((taxesTotal || 0).toFixed(2)),
    payments: payments,
    paymentText: paymentText,
    suggestedPaymentCode: suggestedPaymentCode,
    itemsCount: items.length || itemsCount,
    items: items,
    url: url
  };
}

function parseSefazPrItems_(html) {
  const items = [];
  const mTab = html.match(/<table[^>]*id=["']?tabResult["']?[^>]*>([\s\S]*?)<\/table>/i);
  const scope = mTab ? mTab[1] : html;
  const rows = scope.match(/<tr[\s\S]*?<\/tr>/gi) || [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const mName = r.match(/<span[^>]*class=["'][^"']*\btxtTit2\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)
      || r.match(/<span[^>]*class=["'][^"']*\btxtTit\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    if (!mName) continue;

    const mCode = r.match(/class=["'][^"']*\bRCod\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    const mQty  = r.match(/class=["'][^"']*\bRqtd\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    const mUn   = r.match(/class=["'][^"']*\bRUN\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    const mUnit = r.match(/class=["'][^"']*\bRvlUnit\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    const mTot  = r.match(/class=["'][^"']*\bvalor\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);

    const name = stripTags_(mName[1]);
    if (!name) continue;

    const codeRaw = mCode ? stripTags_(mCode[1]) : '';
    const mCodeNum = codeRaw.match(/C[óo]digo\s*:?\s*([^\s)]+)/i);
    const code = mCodeNum ? mCodeNum[1] : '';

    const qtyRaw = mQty ? stripTags_(mQty[1]).replace(/^Qtde\.?\s*:?\s*/i, '') : '1';
    const qtyVal = parseBrNumber_(qtyRaw);
    const qty = (qtyVal !== null && qtyVal > 0) ? Math.round(qtyVal * 1000) / 1000 : 1;

    const unit = mUn
      ? (stripTags_(mUn[1]).replace(/^UN\.?\s*:?\s*/i, '').trim().toUpperCase() || 'UN')
      : 'UN';

    const unitRaw = mUnit ? stripTags_(mUnit[1]).replace(/^Vl\.?\s*Unit\.?\s*:?\s*/i, '') : '';
    let unitPrice = parseBrNumber_(unitRaw);
    let totalPrice = mTot ? parseBrNumber_(stripTags_(mTot[1])) : null;

    if (totalPrice === null && unitPrice !== null) {
      totalPrice = Math.round(qty * unitPrice * 100) / 100;
    }
    if (unitPrice === null && totalPrice !== null && qty > 0) {
      unitPrice = Number((totalPrice / qty).toFixed(4));
    }

    items.push({
      itemIndex: items.length + 1,
      code: code,
      name: name,
      qty: qty,
      unit: unit,
      unitPrice: unitPrice !== null ? Number(unitPrice.toFixed(4)) : 0,
      totalPrice: totalPrice !== null ? Number(totalPrice.toFixed(2)) : 0
    });
  }

  return items;
}

function mapPaymentTextToCode_(text) {
  const t = normalizeText_(text);
  if (/credito/.test(t)) return 'CC';
  if (/debito/.test(t)) return 'DB';
  if (/pix|transferencia/.test(t)) return 'TR';
  if (/dinheiro|especie/.test(t)) return 'DI';
  if (/cheque/.test(t)) return 'CH';
  return 'DB';
}

function formatCnpj_(val) {
  const d = String(val || '').replace(/\D/g, '');
  if (d.length !== 14) return String(val || '').trim();
  return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

function stripTags_(html) {
  return decodeHtmlEntities_(
    String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  ).replace(/\s+/g, ' ').trim();
}

function decodeHtmlEntities_(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, function(_, n) { return String.fromCharCode(parseInt(n, 10)); })
    .replace(/&#x([0-9a-f]+);/gi, function(_, h) { return String.fromCharCode(parseInt(h, 16)); });
}

function parseBrNumber_(s) {
  if (s === null || s === undefined) return null;
  const m = String(s).match(/-?\d{1,3}(?:\.\d{3})+(?:,\d+)?|-?\d+(?:,\d+)?/);
  if (!m) return null;
  const n = parseFloat(m[0].replace(/\./g, '').replace(',', '.'));
  return isFinite(n) ? n : null;
}

function normalizeText_(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function safeSheetText_(val) {
  const s = String(val === null || val === undefined ? '' : val);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

// ==================== ABA DEDICADA: Itens_NFCe ====================

function ensureNfceItemsSheet_(ss) {
  const sh = getSheet(ss, SHEET_NFCE_ITEMS);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, NFCE_ITEMS_HEADERS.length).setValues([NFCE_ITEMS_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function writeNfceItemRows_(sh, rows) {
  const cols = NFCE_ITEMS_HEADERS.length;
  const prevLast = sh.getLastRow();
  if (rows.length === 0) {
    if (prevLast > 1) sh.getRange(2, 1, prevLast - 1, cols).clearContent();
    return;
  }
  const needed = rows.length + 1;
  if (sh.getMaxRows() < needed) {
    sh.insertRowsAfter(sh.getMaxRows(), needed - sh.getMaxRows());
  }
  // Formatação explícita para preservar zeros à esquerda e chaves de 44 dígitos
  sh.getRange(2, 1, rows.length, 2).setNumberFormat('@');           // Lancamento_ID, Chave_NFCe
  sh.getRange(2, 3, rows.length, 1).setNumberFormat('0');           // Seq
  sh.getRange(2, 4, rows.length, 9).setNumberFormat('@');           // Data..Produto
  sh.getRange(2, 13, rows.length, 1).setNumberFormat('0.###');      // Qtd
  sh.getRange(2, 14, rows.length, 1).setNumberFormat('@');          // Unidade
  sh.getRange(2, 15, rows.length, 1).setNumberFormat('#,##0.00##'); // Valor_Unit
  sh.getRange(2, 16, rows.length, 1).setNumberFormat('#,##0.00');   // Valor_Total
  sh.getRange(2, 17, rows.length, 1).setNumberFormat('@');          // Salvo_Em

  sh.getRange(2, 1, rows.length, cols).setValues(rows);
  if (prevLast > needed) {
    sh.getRange(needed + 1, 1, prevLast - needed, cols).clearContent();
  }
}

function saveNfceItems_(ss, body) {
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) return { ok: true, saved: 0, replaced: 0 };

  const sh = ensureNfceItemsSheet_(ss);
  const accessKey = String(body.accessKey || '').replace(/\D/g, '');
  const txId = String(body.txId || '').trim();
  const purchaseDate = String(body.purchaseDate || '').trim();
  const emitterName = safeSheetText_(body.emitterName || '');
  const cnpj = formatCnpj_(body.cnpj || '');
  const number = String(body.number || '').trim();
  const group = safeSheetText_(body.group || '');
  const subgroup = safeSheetText_(body.subgroup || '');
  const userName = safeSheetText_(body.userName || '');
  const savedAt = new Date().toISOString();

  const lastRow = sh.getLastRow();
  const kept = [];
  let removed = 0;

  if (lastRow > 1) {
    const existing = sh.getRange(2, 1, lastRow - 1, NFCE_ITEMS_HEADERS.length).getValues();
    for (let i = 0; i < existing.length; i++) {
      const row = existing[i];
      const rowTxId = String(row[0] || '').trim();
      const rowKey = String(row[1] || '').replace(/\D/g, '');
      const isSameKey = accessKey.length === 44 && rowKey === accessKey;
      const isSameTx = txId && rowTxId === txId;
      if (isSameKey || isSameTx) removed++;
      else kept.push(row);
    }
  }

  const newRows = items.map(function(it, idx) {
    const qty = Number(it.qty || 1);
    const unitPrice = Number(it.unitPrice || 0);
    const totalPrice = Number(it.totalPrice || (qty * unitPrice) || 0);
    return [
      txId,
      accessKey,
      Number(it.itemIndex || (idx + 1)),
      purchaseDate,
      emitterName,
      cnpj,
      number,
      group,
      subgroup,
      userName,
      String(it.code || '').trim(),
      safeSheetText_(it.name || ''),
      Math.round(qty * 1000) / 1000,
      safeSheetText_(String(it.unit || 'UN').toUpperCase()),
      Number(unitPrice.toFixed(4)),
      Number(totalPrice.toFixed(2)),
      savedAt
    ];
  });

  writeNfceItemRows_(sh, kept.concat(newRows));
  return { ok: true, saved: newRows.length, replaced: removed };
}

function deleteNfceItems_(ss, body) {
  const sh = ss.getSheetByName(SHEET_NFCE_ITEMS);
  if (!sh || sh.getLastRow() <= 1) return { ok: true, deleted: 0 };

  const keySet = {};
  const txSet = {};
  (Array.isArray(body.accessKeys) ? body.accessKeys : (body.accessKey ? [body.accessKey] : []))
    .forEach(function(k) {
      const d = String(k || '').replace(/\D/g, '');
      if (d.length === 44) keySet[d] = true;
    });
  (Array.isArray(body.txIds) ? body.txIds : (body.txId ? [body.txId] : []))
    .forEach(function(id) {
      const s = String(id || '').trim();
      if (s) txSet[s] = true;
    });

  if (!Object.keys(keySet).length && !Object.keys(txSet).length) {
    return { ok: false, error: 'Informe txId(s) ou accessKey(s).' };
  }

  const lastRow = sh.getLastRow();
  const existing = sh.getRange(2, 1, lastRow - 1, NFCE_ITEMS_HEADERS.length).getValues();
  const kept = [];
  let deleted = 0;

  for (let i = 0; i < existing.length; i++) {
    const row = existing[i];
    const rowTxId = String(row[0] || '').trim();
    const rowKey = String(row[1] || '').replace(/\D/g, '');
    if ((rowKey && keySet[rowKey]) || (rowTxId && txSet[rowTxId])) deleted++;
    else kept.push(row);
  }

  if (deleted > 0) writeNfceItemRows_(sh, kept);
  return { ok: true, deleted: deleted };
}

function queryNfceItems_(ss, opts) {
  const sh = ss.getSheetByName(SHEET_NFCE_ITEMS);
  if (!sh || sh.getLastRow() <= 1) {
    return {
      ok: true,
      items: [],
      totalMatched: 0,
      stats: { count: 0, minUnit: 0, maxUnit: 0, avgUnit: 0, totalSpent: 0 }
    };
  }

  const txIdFilter = String(opts.txId || '').trim();
  const keyFilter = String(opts.accessKey || '').replace(/\D/g, '');
  const qNorm = normalizeText_(opts.q || '');
  const monthFilter = String(opts.month || '').trim();
  const limit = Math.min(2000, Math.max(1, parseInt(opts.limit || 500, 10)));

  const tz = ss.getSpreadsheetTimeZone() || 'America/Sao_Paulo';
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, NFCE_ITEMS_HEADERS.length).getValues();
  const matched = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowTxId = String(r[0] || '').trim();
    const rowKey = String(r[1] || '').replace(/\D/g, '');
    const rowDate = r[3] instanceof Date
      ? Utilities.formatDate(r[3], tz, 'yyyy-MM-dd')
      : String(r[3] || '').slice(0, 10);
    const rowEmitter = String(r[4] || '');
    const rowProd = String(r[11] || '');

    if (txIdFilter && rowTxId !== txIdFilter && !(keyFilter.length === 44 && rowKey === keyFilter)) continue;
    if (!txIdFilter && keyFilter.length === 44 && rowKey !== keyFilter) continue;
    if (monthFilter && rowDate.slice(0, 7) !== monthFilter) continue;
    if (qNorm && normalizeText_(rowProd + ' ' + rowEmitter + ' ' + String(r[10] || '')).indexOf(qNorm) === -1) continue;

    matched.push({
      txId: rowTxId,
      accessKey: rowKey,
      itemIndex: Number(r[2] || 0),
      purchaseDate: rowDate,
      emitterName: rowEmitter,
      cnpj: String(r[5] || ''),
      number: String(r[6] || ''),
      group: String(r[7] || ''),
      subgroup: String(r[8] || ''),
      userName: String(r[9] || ''),
      code: String(r[10] || ''),
      name: rowProd,
      qty: Number(r[12] || 0),
      unit: String(r[13] || 'UN'),
      unitPrice: Number(r[14] || 0),
      totalPrice: Number(r[15] || 0),
      savedAt: String(r[16] || '')
    });
  }

  matched.sort(function(a, b) {
    if (a.purchaseDate !== b.purchaseDate) return a.purchaseDate < b.purchaseDate ? 1 : -1;
    return a.itemIndex - b.itemIndex;
  });

  let minUnit = Infinity;
  let maxUnit = 0;
  let sumUnit = 0;
  let countUnit = 0;
  let totalSpent = 0;
  matched.forEach(function(it) {
    totalSpent += Number(it.totalPrice || 0);
    if (it.unitPrice > 0) {
      if (it.unitPrice < minUnit) minUnit = it.unitPrice;
      if (it.unitPrice > maxUnit) maxUnit = it.unitPrice;
      sumUnit += it.unitPrice;
      countUnit++;
    }
  });

  return {
    ok: true,
    totalMatched: matched.length,
    items: matched.slice(0, limit),
    stats: {
      count: matched.length,
      minUnit: minUnit === Infinity ? 0 : Number(minUnit.toFixed(2)),
      maxUnit: Number(maxUnit.toFixed(2)),
      avgUnit: countUnit ? Number((sumUnit / countUnit).toFixed(2)) : 0,
      totalSpent: Number(totalSpent.toFixed(2))
    }
  };
}

// ==================== TESTE RÁPIDO NO EDITOR DO APPS SCRIPT ====================

function testarSefazPR() {
  // Cole a URL real de um QR Code de NFC-e do Paraná para testar (e autorizar UrlFetchApp)
  const urlTeste = 'https://www.fazenda.pr.gov.br/nfce/qrcode?p=COLE_A_URL_DO_QR_AQUI';
  const res = fetchNfceData_(urlTeste, true);
  Logger.log(JSON.stringify({
    ok: res.ok,
    error: res.error || null,
    emitterName: res.emitterName,
    cnpj: res.cnpj,
    number: res.number,
    issueDate: res.issueDate,
    grossAmount: res.grossAmount,
    discountTotal: res.discountTotal,
    totalValue: res.totalValue,
    taxesTotal: res.taxesTotal,
    paymentText: res.paymentText,
    suggestedPaymentCode: res.suggestedPaymentCode,
    itemsCount: res.itemsCount,
    sampleItems: (res.items || []).slice(0, 3)
  }, null, 2));
}

// ==================== LEITURA CHUNKS DA ABA DADOS ====================

function readParsedData(sheet) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow === 0 || lastCol === 0) return { raw: '', data: null, error: null };

  const row1 = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const a1 = row1[0] !== null && row1[0] !== undefined ? String(row1[0]) : '';
  if (!a1) return { raw: '', data: null, error: null };

  let parsed = tryParseJson(a1);
  if (parsed.ok) return { raw: a1, data: parsed.data, error: null };

  if (lastRow > 1) {
    const colA = sheet.getRange(1, 1, lastRow, 1).getValues();
    let vertical = '';
    for (let i = 0; i < colA.length; i++) {
      const v = colA[i][0];
      if (typeof v !== 'string' || v.length === 0) break;
      vertical += v;
    }
    if (vertical.length > a1.length) {
      parsed = tryParseJson(vertical);
      if (parsed.ok) return { raw: vertical, data: parsed.data, error: null };
    }
  }

  if (lastCol > 1) {
    let horizontal = '';
    for (let j = 0; j < row1.length; j++) {
      const v = row1[j];
      if (typeof v !== 'string' || v.length === 0) break;
      horizontal += v;
    }
    if (horizontal.length > a1.length) {
      parsed = tryParseJson(horizontal);
      if (parsed.ok) return { raw: horizontal, data: parsed.data, error: null };
    }
  }

  return { raw: a1, data: null, error: parsed.error };
}

function tryParseJson(str) {
  try {
    return { ok: true, data: JSON.parse(str), error: null };
  } catch (err) {
    return { ok: false, data: null, error: String(err) };
  }
}

function getSheet(ss, name) { return ss.getSheetByName(name) || ss.insertSheet(name); }
function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
