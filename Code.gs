/**
 * ============================================================================
 * ORÇAMENTO FAMILIAR — BACKEND GOOGLE APPS SCRIPT (v4)
 * ============================================================================
 * Compatível com as abas:
 *   - Dados            (JSON fatiado em blocos de 40.000 chars em A1:An; B1 = data/hora; B2 = epoch ms)
 *   - Log_Lancamentos  (12 colunas espelhadas para leitura humana)
 *   - Itens_NFCe       (17 colunas com os itens detalhados de NFC-e / NF3e)
 *
 * Implantação:
 *   Extensões > Apps Script > Implantar > Nova implantação (ou Editar > Nova versão)
 *   Tipo: App da Web | Executar como: Eu | Quem pode acessar: Qualquer pessoa
 * ============================================================================
 */

var SCRIPT_VERSION = 'v4';
var SHEET_DATA = 'Dados';
var SHEET_LOG = 'Log_Lancamentos';
var SHEET_ITEMS = 'Itens_NFCe';
var CHUNK_SIZE = 40000;
var MAX_HTML_RETURN = 120000;

var LOG_HEADERS = [
  'ID', 'Data', 'Usuário', 'Tipo', 'Código', 'Grupo',
  'Subcategoria', 'Pagto', 'Valor', 'Parcela', 'Descrição', 'Status'
];

var ITEM_HEADERS = [
  'Lancamento_ID', 'Chave_NFCe', 'Seq', 'Data_Compra', 'Estabelecimento',
  'CNPJ', 'Numero_NFCe', 'Grupo', 'Subcategoria', 'Usuario',
  'Codigo_Prod', 'Produto', 'Qtd', 'Unidade', 'Valor_Unit',
  'Valor_Total', 'Salvo_Em'
];

/* -------------------------------------------------------------------------- */
/* MENU NA PLANILHA                                                           */
/* -------------------------------------------------------------------------- */

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('Orçamento Familiar')
      .addItem('Preparar abas (Dados / Log / Itens)', 'setupSheets')
      .addItem('Verificar integridade do JSON', 'checkJsonHealth')
      .addItem('Versão do Backend', 'showVersion')
      .addToUi();
  } catch (err) {
    // Sem UI em execuções headless
  }
}

function showVersion() {
  SpreadsheetApp.getUi().alert(
    'Orçamento Familiar Backend ' + SCRIPT_VERSION +
    '\nFatiamento: ' + CHUNK_SIZE + ' caracteres por célula na aba "' + SHEET_DATA + '".'
  );
}

function setupSheets() {
  ensureSheets_();
  try {
    SpreadsheetApp.getUi().alert('Abas verificadas/criadas com sucesso.');
  } catch (err) {}
}

function checkJsonHealth() {
  var result = readStateChunked_();
  var msg = result.raw
    ? 'JSON válido! Blocos: ' + result.chunks +
      '\nTamanho: ' + result.raw.length + ' caracteres' +
      '\nUsuários: ' + ((result.data && result.data.users) ? result.data.users.length : 0) +
      '\nLançamentos: ' + ((result.data && result.data.transactions) ? result.data.transactions.length : 0) +
      '\nAtualizado em: ' + (result.updatedAt || 'N/D')
    : 'A aba "' + SHEET_DATA + '" ainda está vazia.';
  SpreadsheetApp.getUi().alert(msg);
}

/* -------------------------------------------------------------------------- */
/* ENDPOINTS HTTP (GET / POST)                                                */
/* -------------------------------------------------------------------------- */

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var action = String(params.action || 'ping').toLowerCase();

    if (action === 'ping') {
      var info = readMeta_();
      return jsonResponse_({
        ok: true,
        version: SCRIPT_VERSION,
        chunks: info.chunks,
        updatedAt: info.updatedAt,
        epoch: info.epoch
      });
    }

    if (action === 'load') {
      var stateObj = readStateChunked_();
      return jsonResponse_({
        ok: true,
        version: SCRIPT_VERSION,
        chunks: stateObj.chunks,
        updatedAt: stateObj.updatedAt,
        epoch: stateObj.epoch,
        data: stateObj.data
      });
    }

    if (action === 'load_nfce_items') {
      var txId = String(params.txId || '').trim();
      var key = String(params.key || '').trim();
      var items = loadNfceItems_(txId, key);
      return jsonResponse_({
        ok: true,
        version: SCRIPT_VERSION,
        count: items.length,
        items: items
      });
    }

    if (action === 'nfce') {
      var targetUrl = String(params.url || '').trim();
      return jsonResponse_(fetchFiscalUrl_(targetUrl));
    }

    return jsonResponse_({ ok: false, error: 'Ação GET desconhecida: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(15000);
  if (!locked) {
    return jsonResponse_({ ok: false, error: 'Planilha ocupada por outra gravação. Tente novamente em instantes.' });
  }

  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var body = JSON.parse(rawBody);
    var action = String(body.action || 'save').toLowerCase();

    if (action === 'save') {
      if (!body.data || typeof body.data !== 'object') {
        return jsonResponse_({ ok: false, error: 'Campo "data" inválido ou ausente.' });
      }
      var saved = saveStateChunked_(body.data);
      rebuildLogSheet_(body.data);
      return jsonResponse_({
        ok: true,
        version: SCRIPT_VERSION,
        chunks: saved.chunks,
        updatedAt: saved.updatedAt,
        epoch: saved.epoch,
        size: saved.size
      });
    }

    if (action === 'save_nfce_items') {
      var resSave = saveNfceItems_(body);
      return jsonResponse_(resSave);
    }

    if (action === 'delete_nfce_items') {
      var resDel = deleteNfceItems_(String(body.txId || '').trim(), String(body.key || '').trim());
      return jsonResponse_(resDel);
    }

    return jsonResponse_({ ok: false, error: 'Ação POST desconhecida: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/* -------------------------------------------------------------------------- */
/* ABAS E ESTRUTURA                                                           */
/* -------------------------------------------------------------------------- */

function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function ensureSheets_() {
  var ss = getSpreadsheet_();

  var dataSheet = ss.getSheetByName(SHEET_DATA);
  if (!dataSheet) {
    dataSheet = ss.insertSheet(SHEET_DATA);
  }

  var logSheet = ss.getSheetByName(SHEET_LOG);
  if (!logSheet) {
    logSheet = ss.insertSheet(SHEET_LOG);
  }
  if (logSheet.getLastRow() === 0) {
    logSheet.getRange(1, 1, 1, LOG_HEADERS.length).setValues([LOG_HEADERS]);
    styleHeaderRow_(logSheet, LOG_HEADERS.length);
  }

  var itemsSheet = ss.getSheetByName(SHEET_ITEMS);
  if (!itemsSheet) {
    itemsSheet = ss.insertSheet(SHEET_ITEMS);
  }
  if (itemsSheet.getLastRow() === 0) {
    itemsSheet.getRange(1, 1, 1, ITEM_HEADERS.length).setValues([ITEM_HEADERS]);
    styleHeaderRow_(itemsSheet, ITEM_HEADERS.length);
  }

  return { ss: ss, dataSheet: dataSheet, logSheet: logSheet, itemsSheet: itemsSheet };
}

function styleHeaderRow_(sheet, colCount) {
  var header = sheet.getRange(1, 1, 1, colCount);
  header.setFontWeight('bold');
  header.setBackground('#1D7A58');
  header.setFontColor('#FFFFFF');
  sheet.setFrozenRows(1);
}

/* -------------------------------------------------------------------------- */
/* FATIAMENTO DE JSON NA ABA 'Dados'                                          */
/* -------------------------------------------------------------------------- */

function readMeta_() {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEET_DATA);
  if (!sheet || sheet.getLastRow() === 0) {
    return { chunks: 0, updatedAt: '', epoch: 0 };
  }
  var lastRow = sheet.getLastRow();
  var b1 = sheet.getRange(1, 2).getDisplayValue();
  var b2 = Number(sheet.getRange(2, 2).getValue() || 0);
  var aVals = sheet.getRange(1, 1, lastRow, 1).getValues();
  var nonEmpty = 0;
  for (var i = 0; i < aVals.length; i++) {
    if (String(aVals[i][0] || '').length > 0) nonEmpty++;
  }
  return {
    chunks: nonEmpty,
    updatedAt: b1 || '',
    epoch: isNaN(b2) ? 0 : b2
  };
}

function readStateChunked_() {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEET_DATA);
  if (!sheet || sheet.getLastRow() === 0) {
    return { chunks: 0, updatedAt: '', epoch: 0, raw: '', data: null };
  }

  var lastRow = sheet.getLastRow();
  var colA = sheet.getRange(1, 1, lastRow, 1).getValues();
  var parts = [];
  for (var i = 0; i < colA.length; i++) {
    var cell = colA[i][0];
    if (cell !== null && cell !== undefined && String(cell).length > 0) {
      parts.push(String(cell));
    }
  }

  var raw = parts.join('');
  var updatedAt = sheet.getRange(1, 2).getDisplayValue() || '';
  var epochVal = Number(sheet.getRange(2, 2).getValue() || 0);
  if (!raw) {
    return { chunks: 0, updatedAt: updatedAt, epoch: epochVal || 0, raw: '', data: null };
  }

  var data = JSON.parse(raw);
  return {
    chunks: parts.length,
    updatedAt: updatedAt,
    epoch: isNaN(epochVal) ? 0 : epochVal,
    raw: raw,
    data: data
  };
}

function saveStateChunked_(dataObj) {
  var sheets = ensureSheets_();
  var sheet = sheets.dataSheet;

  var jsonStr = JSON.stringify(dataObj);
  var chunks = [];
  for (var i = 0; i < jsonStr.length; i += CHUNK_SIZE) {
    chunks.push([jsonStr.slice(i, i + CHUNK_SIZE)]);
  }
  if (chunks.length === 0) chunks.push(['{}']);

  var prevLastRow = sheet.getLastRow();
  // Grava os novos blocos como texto puro (evita interpretação de fórmulas)
  var target = sheet.getRange(1, 1, chunks.length, 1);
  target.setNumberFormat('@');
  target.setValues(chunks);

  // Limpa blocos antigos sobressalentes caso o JSON tenha diminuído
  if (prevLastRow > chunks.length) {
    sheet.getRange(chunks.length + 1, 1, prevLastRow - chunks.length, 1).clearContent();
  }

  var now = new Date();
  var tz = sheets.ss.getSpreadsheetTimeZone() || 'America/Sao_Paulo';
  var updatedAt = Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm:ss');
  var epoch = now.getTime();

  sheet.getRange(1, 2).setNumberFormat('@').setValue(updatedAt);
  sheet.getRange(2, 2).setNumberFormat('0').setValue(epoch);

  // Garante limpeza de resíduos antigos abaixo de B2
  if (prevLastRow > 2) {
    sheet.getRange(3, 2, prevLastRow - 2, 1).clearContent();
  }

  return {
    chunks: chunks.length,
    updatedAt: updatedAt,
    epoch: epoch,
    size: jsonStr.length
  };
}

/* -------------------------------------------------------------------------- */
/* ESPELHO TABULAR: 'Log_Lancamentos' (12 colunas exatas)                     */
/* -------------------------------------------------------------------------- */

function rebuildLogSheet_(dataObj) {
  var sheets = ensureSheets_();
  var sheet = sheets.logSheet;
  var txs = (dataObj && Array.isArray(dataObj.transactions)) ? dataObj.transactions.slice() : [];

  txs.sort(function (a, b) {
    var da = String(a.date || '');
    var db = String(b.date || '');
    if (da !== db) return db.localeCompare(da);
    return String(b.id || '').localeCompare(String(a.id || ''));
  });

  var rows = [LOG_HEADERS];
  for (var i = 0; i < txs.length; i++) {
    var tx = txs[i];
    var tipoPt = 'Despesa';
    if (tx.type === 'income') tipoPt = 'Receita';
    else if (tx.type === 'invest_deposit') tipoPt = 'Aporte';
    else if (tx.type === 'invest_withdraw') tipoPt = 'Resgate';

    var instTot = Number(tx.installmentTotal || 1);
    var instCur = Number(tx.installmentCurrent || 1);
    var parcelaStr = (instTot > 1) ? (instCur + '/' + instTot) : '1';
    var statusStr = (tx.status === 'pending') ? 'Pendente' : 'Confirmado';

    rows.push([
      String(tx.id || ''),
      String(tx.date || ''),
      String(tx.userName || ''),
      tipoPt,
      String(tx.code || ''),
      String(tx.group || ''),
      String(tx.subgroup || ''),
      String(tx.payment || ''),
      Number(tx.amount || 0),
      parcelaStr,
      String(tx.description || ''),
      statusStr
    ]);
  }

  var prevRows = sheet.getLastRow();
  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, LOG_HEADERS.length).setValues(rows);
  if (rows.length > 1) {
    sheet.getRange(2, 2, rows.length - 1, 1).setNumberFormat('@');
    sheet.getRange(2, 10, rows.length - 1, 1).setNumberFormat('@');
    sheet.getRange(2, 9, rows.length - 1, 1).setNumberFormat('#,##0.00');
  }
  if (prevRows === 0) {
    styleHeaderRow_(sheet, LOG_HEADERS.length);
  }
}

/* -------------------------------------------------------------------------- */
/* ITENS NFC-e / NF3e: 'Itens_NFCe' (17 colunas exatas)                       */
/* -------------------------------------------------------------------------- */

function parseBrNumber_(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  var s = String(val || '').trim();
  if (!s) return 0;
  s = s.replace(/\s+/g, '').replace('R$', '');
  if (s.indexOf(',') > -1 && s.indexOf('.') > -1) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (s.indexOf(',') > -1) {
    s = s.replace(',', '.');
  }
  var n = Number(s);
  return isNaN(n) ? 0 : n;
}

function saveNfceItems_(body) {
  var sheets = ensureSheets_();
  var sheet = sheets.itemsSheet;

  var txId = String(body.txId || '').trim();
  var chave = String(body.key || '').replace(/\D/g, '');
  var items = Array.isArray(body.items) ? body.items : [];
  if (!txId || items.length === 0) {
    return { ok: false, error: 'Lancamento_ID ou lista de itens vazia.' };
  }

  var purchaseDate = String(body.purchaseDate || '');
  var issuer = String(body.issuer || '');
  var cnpj = String(body.cnpj || '');
  var nfceNumber = String(body.number || '');
  var group = String(body.group || '');
  var subgroup = String(body.subgroup || '');
  var userName = String(body.userName || '');
  var savedAt = new Date().toISOString();

  // Remove itens antigos do mesmo Lancamento_ID para evitar duplicação
  var lastRow = sheet.getLastRow();
  var keptRows = [ITEM_HEADERS];
  if (lastRow > 1) {
    var existing = sheet.getRange(2, 1, lastRow - 1, ITEM_HEADERS.length).getValues();
    for (var r = 0; r < existing.length; r++) {
      var rowTxId = String(existing[r][0] || '').trim();
      if (rowTxId !== txId) {
        keptRows.push(existing[r]);
      }
    }
  }

  var added = 0;
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    keptRows.push([
      txId,
      chave,
      Number(it.seq || (i + 1)),
      purchaseDate,
      issuer,
      cnpj,
      nfceNumber,
      group,
      subgroup,
      userName,
      String(it.code || ''),
      String(it.description || it.product || ''),
      parseBrNumber_(it.qty || 1),
      String(it.unit || 'UN'),
      parseBrNumber_(it.unitPrice || 0),
      parseBrNumber_(it.totalPrice || 0),
      savedAt
    ]);
    added++;
  }

  sheet.clearContents();
  sheet.getRange(1, 1, keptRows.length, ITEM_HEADERS.length).setValues(keptRows);
  if (keptRows.length > 1) {
    var numRows = keptRows.length - 1;
    sheet.getRange(2, 2, numRows, 1).setNumberFormat('@'); // Chave_NFCe sem notação científica
    sheet.getRange(2, 4, numRows, 1).setNumberFormat('@'); // Data_Compra
    sheet.getRange(2, 6, numRows, 1).setNumberFormat('@'); // CNPJ
    sheet.getRange(2, 7, numRows, 1).setNumberFormat('@'); // Numero_NFCe
    sheet.getRange(2, 11, numRows, 1).setNumberFormat('@'); // Codigo_Prod
    sheet.getRange(2, 15, numRows, 2).setNumberFormat('#,##0.00');
  }
  styleHeaderRow_(sheet, ITEM_HEADERS.length);

  return { ok: true, version: SCRIPT_VERSION, txId: txId, savedCount: added };
}

function loadNfceItems_(txIdFilter, keyFilter) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEET_ITEMS);
  if (!sheet || sheet.getLastRow() <= 1) return [];

  var lastRow = sheet.getLastRow();
  var values = sheet.getRange(2, 1, lastRow - 1, ITEM_HEADERS.length).getDisplayValues();
  var out = [];

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var rowTx = String(row[0] || '').trim();
    var rowKey = String(row[1] || '').replace(/\D/g, '');
    if (txIdFilter && rowTx !== txIdFilter) continue;
    if (keyFilter && rowKey !== keyFilter.replace(/\D/g, '')) continue;

    out.push({
      txId: rowTx,
      key: String(row[1] || ''),
      seq: Number(row[2] || (i + 1)),
      purchaseDate: String(row[3] || ''),
      issuer: String(row[4] || ''),
      cnpj: String(row[5] || ''),
      number: String(row[6] || ''),
      group: String(row[7] || ''),
      subgroup: String(row[8] || ''),
      userName: String(row[9] || ''),
      code: String(row[10] || ''),
      description: String(row[11] || ''),
      qty: parseBrNumber_(row[12]),
      unit: String(row[13] || 'UN'),
      unitPrice: parseBrNumber_(row[14]),
      totalPrice: parseBrNumber_(row[15]),
      savedAt: String(row[16] || '')
    });
  }
  return out;
}

function deleteNfceItems_(txIdFilter, keyFilter) {
  if (!txIdFilter && !keyFilter) {
    return { ok: false, error: 'Informe txId ou key para remover itens.' };
  }
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEET_ITEMS);
  if (!sheet || sheet.getLastRow() <= 1) return { ok: true, removed: 0 };

  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, ITEM_HEADERS.length).getValues();
  var kept = [ITEM_HEADERS];
  var removed = 0;
  var cleanKey = keyFilter ? keyFilter.replace(/\D/g, '') : '';

  for (var i = 0; i < values.length; i++) {
    var rowTx = String(values[i][0] || '').trim();
    var rowKey = String(values[i][1] || '').replace(/\D/g, '');
    var matchTx = txIdFilter && rowTx === txIdFilter;
    var matchKey = cleanKey && rowKey === cleanKey;
    if (matchTx || matchKey) {
      removed++;
    } else {
      kept.push(values[i]);
    }
  }

  if (removed > 0) {
    sheet.clearContents();
    sheet.getRange(1, 1, kept.length, ITEM_HEADERS.length).setValues(kept);
    styleHeaderRow_(sheet, ITEM_HEADERS.length);
  }
  return { ok: true, removed: removed };
}

/* -------------------------------------------------------------------------- */
/* PROXY SERVER-SIDE PARA SEFAZ (NFC-e e NF3e)                                */
/* -------------------------------------------------------------------------- */

function fetchFiscalUrl_(url) {
  if (!url || !/^https?:\/\//i.test(url)) {
    return { ok: false, error: 'URL inválida.' };
  }
  var hostMatch = url.match(/^https?:\/\/([^\/?#]+)/i);
  var host = hostMatch ? hostMatch[1].toLowerCase() : '';
  // Restringe a domínios governamentais .gov.br por segurança
  if (!/\.gov\.br$/i.test(host)) {
    return { ok: false, error: 'Domínio não permitido no proxy (use URL oficial .gov.br).' };
  }

  var resp = UrlFetchApp.fetch(url, {
    method: 'get',
    followRedirects: true,
    muteHttpExceptions: true,
    headers: {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'pt-BR,pt;q=0.9'
    }
  });

  var code = resp.getResponseCode();
  var headers = resp.getHeaders() || {};
  var ct = String(headers['Content-Type'] || headers['content-type'] || '');
  var html = /iso-8859-1|latin1/i.test(ct)
    ? resp.getContentText('ISO-8859-1')
    : resp.getContentText('UTF-8');

  var lower = html.toLowerCase();
  var blocked = (code >= 400) ||
    lower.indexOf('g-recaptcha') > -1 ||
    lower.indexOf('hcaptcha') > -1 ||
    lower.indexOf('cloudflare') > -1 ||
    (lower.indexOf('captcha') > -1 && lower.indexOf('tabresult') === -1);

  var isNf3e = /nf3e/i.test(url) || /nota fiscal de energia/i.test(lower);
  var trimmed = (html.length > MAX_HTML_RETURN) ? html.slice(0, MAX_HTML_RETURN) : html;

  return {
    ok: !blocked && code >= 200 && code < 400,
    httpCode: code,
    blocked: blocked,
    kind: isNf3e ? 'nf3e' : 'nfce',
    sourceUrl: url,
    html: trimmed,
    parsed: blocked ? null : parseFiscalServerSide_(html, isNf3e ? 'nf3e' : 'nfce')
  };
}

function stripTags_(s) {
  return String(s || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function parseFiscalServerSide_(html, kind) {
  var text = stripTags_(html);
  var keyMatch = text.replace(/\s+/g, '').match(/(\d{44})/);
  var cnpjMatch = text.match(/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/);
  var dateMatch = text.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  var totalMatch = text.match(/(?:Valor\s*(?:a\s*pagar|total)[^0-9]{0,20}|Total\s*R\$[^0-9]{0,10})(\d{1,3}(?:\.\d{3})*,\d{2})/i);
  var numMatch = text.match(/N[úu]mero[:\s]+(\d+)/i);

  var issuerMatch = html.match(/id=["']u20["'][^>]*>([\s\S]*?)<\/div>/i) ||
                    html.match(/class=["'][^"']*txtTopo[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);

  var emissionDate = dateMatch ? (dateMatch[3] + '-' + dateMatch[2] + '-' + dateMatch[1]) : '';

  var items = [];
  if (kind === 'nfce') {
    var rowRe = /<tr[^>]*id=["']Item[^"']*["'][^>]*>([\s\S]*?)<\/tr>/gi;
    var rm;
    var seq = 1;
    while ((rm = rowRe.exec(html)) !== null) {
      var rowHtml = rm[1];
      var nameM = rowHtml.match(/class=["'][^"']*txtTit[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
      var codeM = rowHtml.match(/\(C[óo]digo:\s*([^)]+)\)/i);
      var qtyM = rowHtml.match(/class=["'][^"']*Rqtd[^"']*["'][^>]*>[\s\S]*?([0-9.,]+)/i);
      var unM = rowHtml.match(/class=["'][^"']*RUN[^"']*["'][^>]*>[\s\S]*?UN:\s*<\/strong>\s*([^<\s]+)/i);
      var unitM = rowHtml.match(/class=["'][^"']*RvlUnit[^"']*["'][^>]*>[\s\S]*?([0-9.,]+)/i);
      var totM = rowHtml.match(/class=["'][^"']*valor[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);

      if (nameM) {
        items.push({
          seq: seq++,
          code: codeM ? stripTags_(codeM[1]) : '',
          description: stripTags_(nameM[1]),
          qty: qtyM ? parseBrNumber_(qtyM[1]) : 1,
          unit: unM ? stripTags_(unM[1]) : 'UN',
          unitPrice: unitM ? parseBrNumber_(unitM[1]) : 0,
          totalPrice: totM ? parseBrNumber_(stripTags_(totM[1])) : 0
        });
      }
    }
  }

  return {
    kind: kind,
    accessKey: keyMatch ? keyMatch[1] : '',
    number: numMatch ? numMatch[1] : '',
    cnpj: cnpjMatch ? cnpjMatch[1] : '',
    issuerName: issuerMatch ? stripTags_(issuerMatch[1]) : '',
    emissionDate: emissionDate,
    total: totalMatch ? parseBrNumber_(totalMatch[1]) : 0,
    items: items
  };
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
