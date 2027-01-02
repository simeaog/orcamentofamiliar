/**
 * Orçamento Familiar v9.3 — Módulo Scanner & Parser Fiscal
 * Suporta: NFC-e, NF3e, PIX (EMV BR Code) e Boletos FEBRABAN (Bancário & Concessionária)
 */
(function (global) {
  'use strict';

  var BANK_NAMES = {
    '001': 'Banco do Brasil',
    '033': 'Santander',
    '041': 'Banrisul',
    '070': 'BRB',
    '077': 'Banco Inter',
    '104': 'Caixa Econômica',
    '208': 'BTG Pactual',
    '212': 'Banco Original',
    '237': 'Bradesco',
    '260': 'Nubank',
    '290': 'PagBank',
    '318': 'BMG',
    '323': 'Mercado Pago',
    '336': 'C6 Bank',
    '341': 'Itaú',
    '380': 'PicPay',
    '389': 'Mercantil do Brasil',
    '403': 'Cora',
    '422': 'Safra',
    '623': 'PAN',
    '633': 'Rendimento',
    '655': 'Votorantim / Neon',
    '748': 'Sicredi',
    '756': 'Sicoob'
  };

  var CONCESSIONARIA_SEGMENTS = {
    '1': { label: 'Prefeituras / IPTU / ISS', codeHint: 'M' },
    '2': { label: 'Saneamento / Água', codeHint: 'M5' },
    '3': { label: 'Energia Elétrica / Gás', codeHint: 'M3' },
    '4': { label: 'Telecomunicações', codeHint: 'M12' },
    '5': { label: 'Órgãos Governamentais', codeHint: 'P4' },
    '6': { label: 'Carnês / Assemelhados', codeHint: 'P4' },
    '7': { label: 'Multas de Trânsito', codeHint: 'T5' },
    '9': { label: 'Uso Exclusivo Banco', codeHint: 'P4' }
  };

  var UF_CODES = {
    '11': 'RO', '12': 'AC', '13': 'AM', '14': 'RR', '15': 'PA', '16': 'AP', '17': 'TO',
    '21': 'MA', '22': 'PI', '23': 'CE', '24': 'RN', '25': 'PB', '26': 'PE', '27': 'AL',
    '28': 'SE', '29': 'BA', '31': 'MG', '32': 'ES', '33': 'RJ', '35': 'SP', '41': 'PR',
    '42': 'SC', '43': 'RS', '50': 'MS', '51': 'MT', '52': 'GO', '53': 'DF'
  };

  function onlyDigits(s) {
    return String(s || '').replace(/\D/g, '');
  }

  function parseBrNumber(val) {
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    var s = String(val || '').trim().replace(/R\$/gi, '').replace(/\s+/g, '');
    if (!s) return 0;
    if (s.indexOf(',') > -1 && s.indexOf('.') > -1) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (s.indexOf(',') > -1) {
      s = s.replace(',', '.');
    }
    var n = Number(s);
    return isNaN(n) ? 0 : n;
  }

  function formatCnpj(d) {
    var s = onlyDigits(d);
    if (s.length !== 14) return d || '';
    return s.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }

  function toIsoDate(y, m, d) {
    var mm = String(m).padStart(2, '0');
    var dd = String(d).padStart(2, '0');
    return y + '-' + mm + '-' + dd;
  }

  /* ---------------------- Chave de Acesso 44 dígitos ---------------------- */
  function parseAccessKey(key) {
    var k = onlyDigits(key);
    if (k.length !== 44) return null;
    var ufCode = k.slice(0, 2);
    var aamm = k.slice(2, 6);
    var cnpj = k.slice(6, 20);
    var model = k.slice(20, 22);
    var series = String(Number(k.slice(22, 25)));
    var number = String(Number(k.slice(25, 34)));
    var year = '20' + aamm.slice(0, 2);
    var month = aamm.slice(2, 4);
    var kind = model === '66' ? 'nf3e' : (model === '65' ? 'nfce' : 'nfe');
    return {
      accessKey: k,
      uf: UF_CODES[ufCode] || ufCode,
      yearMonth: year + '-' + month,
      cnpj: formatCnpj(cnpj),
      model: model,
      kind: kind,
      series: series,
      number: number
    };
  }

  function extractKeyFromUrl(url) {
    var s = String(url || '');
    var mParam = s.match(/[?&](?:chNFe|chave|p)=([^&#]+)/i);
    if (mParam) {
      var decoded = decodeURIComponent(mParam[1]);
      var first = decoded.split('|')[0];
      var d = onlyDigits(first);
      if (d.length === 44) return d;
    }
    var mAny = s.match(/(\d{44})/);
    return mAny ? mAny[1] : '';
  }

  /* ------------------------- PIX EMV BR Code (TLV) ------------------------ */
  function crc16ccitt(str) {
    var crc = 0xFFFF;
    for (var i = 0; i < str.length; i++) {
      crc ^= (str.charCodeAt(i) << 8);
      for (var j = 0; j < 8; j++) {
        if ((crc & 0x8000) !== 0) {
          crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
        } else {
          crc = (crc << 1) & 0xFFFF;
        }
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }

  function parseEmvTlv(payload) {
    var map = {};
    var idx = 0;
    while (idx + 4 <= payload.length) {
      var id = payload.slice(idx, idx + 2);
      var len = parseInt(payload.slice(idx + 2, idx + 4), 10);
      if (isNaN(len) || idx + 4 + len > payload.length) break;
      map[id] = payload.slice(idx + 4, idx + 4 + len);
      idx += 4 + len;
    }
    return map;
  }

  function parsePixPayload(raw) {
    var str = String(raw || '').trim();
    if (!str.startsWith('000201')) return null;

    var crcValid = null;
    if (str.length > 8 && str.slice(-8, -4) === '6304') {
      var body = str.slice(0, -4);
      var expected = crc16ccitt(body);
      var got = str.slice(-4).toUpperCase();
      crcValid = (expected === got);
    }

    var root = parseEmvTlv(str);
    var mai = root['26'] ? parseEmvTlv(root['26']) : {};
    var add = root['62'] ? parseEmvTlv(root['62']) : {};
    var amount = root['54'] ? parseFloat(root['54']) : 0;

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
      crcValid: crcValid,
      raw: str
    };
  }

  /* ----------------------- Boletos FEBRABAN (2025+) ----------------------- */
  function febrabanFactorToDate(factor) {
    var f = parseInt(factor, 10);
    if (!f || f < 1000) return '';

    var oldBase = Date.UTC(1997, 9, 7);   // 07/10/1997
    var resetBase = Date.UTC(2025, 1, 22); // 22/02/2025 -> fator 1000
    var msDay = 86400000;

    var candidateNew = new Date(resetBase + (f - 1000) * msDay);
    var candidateOld = new Date(oldBase + f * msDay);
    var nowMs = Date.now();

    // Escolhe o ciclo mais plausível em relação à data atual (regra pós-reset fev/2025)
    var diffNew = Math.abs(candidateNew.getTime() - nowMs);
    var diffOld = Math.abs(candidateOld.getTime() - nowMs);
    var chosen = (candidateNew.getUTCFullYear() >= 2025 && diffNew <= diffOld) ? candidateNew : candidateOld;

    return toIsoDate(chosen.getUTCFullYear(), chosen.getUTCMonth() + 1, chosen.getUTCDate());
  }

  function parseBoletoBank(raw) {
    var d = onlyDigits(raw);
    var barcode = '';
    if (d.length === 47) {
      // Converte linha digitável bancária -> código de barras 44 dígitos
      barcode =
        d.slice(0, 4) +
        d.slice(32, 33) +
        d.slice(33, 47) +
        d.slice(4, 9) +
        d.slice(10, 20) +
        d.slice(21, 31);
    } else if (d.length === 44 && !d.startsWith('8')) {
      barcode = d;
    } else {
      return null;
    }

    var bankCode = barcode.slice(0, 3);
    var factor = barcode.slice(5, 9);
    var rawValue = barcode.slice(9, 19);
    var amount = parseInt(rawValue, 10) / 100;
    var dueDate = febrabanFactorToDate(factor);

    return {
      kind: 'boleto_bank',
      bankCode: bankCode,
      bankName: BANK_NAMES[bankCode] || ('Banco ' + bankCode),
      dueDate: dueDate,
      amount: isNaN(amount) ? 0 : amount,
      barcode: barcode,
      linhaDigitavel: d
    };
  }

  function parseBoletoConcessionaria(raw) {
    var d = onlyDigits(raw);
    var barcode = '';
    if (d.length === 48 && d.startsWith('8')) {
      barcode = d.slice(0, 11) + d.slice(12, 23) + d.slice(24, 35) + d.slice(36, 47);
    } else if (d.length === 44 && d.startsWith('8')) {
      barcode = d;
    } else {
      return null;
    }

    var segmentId = barcode.slice(1, 2);
    var valueType = barcode.slice(2, 3); // 6 ou 7 = valor efetivo; 8 ou 9 = referência
    var isRealValue = (valueType === '6' || valueType === '7');
    var amount = isRealValue ? (parseInt(barcode.slice(4, 15), 10) / 100) : 0;
    var seg = CONCESSIONARIA_SEGMENTS[segmentId] || { label: 'Conta / Concessionária', codeHint: 'P4' };

    return {
      kind: 'boleto_concessionaria',
      segmentId: segmentId,
      segmentLabel: seg.label,
      categoryHint: seg.codeHint,
      isRealValue: isRealValue,
      amount: isNaN(amount) ? 0 : amount,
      barcode: barcode,
      linhaDigitavel: d,
      dueDate: ''
    };
  }

  /* ----------------------- Detector Unificado ----------------------------- */
  function detectCodeType(raw) {
    var text = String(raw || '').trim();
    if (!text) return { type: 'unknown', raw: text };

    // 1. HTML colado manualmente
    if (/<html|<table|tabResult|txtTit|nf3e/i.test(text) && text.indexOf('<') > -1) {
      var isNf3eHtml = /nf3e|energia\s+el[eé]trica|kwh/i.test(text);
      return { type: isNf3eHtml ? 'nf3e_html' : 'nfce_html', raw: text };
    }

    // 2. PIX EMV BR Code
    if (text.startsWith('000201')) {
      return { type: 'pix', parsed: parsePixPayload(text), raw: text };
    }

    // 3. URL SEFAZ NFC-e / NF3e
    if (/^https?:\/\//i.test(text)) {
      var key = extractKeyFromUrl(text);
      var keyInfo = key ? parseAccessKey(key) : null;
      var isNf3e = /nf3e/i.test(text) || (keyInfo && keyInfo.model === '66');
      return {
        type: isNf3e ? 'nf3e_url' : 'nfce_url',
        url: text,
        key: key,
        keyInfo: keyInfo,
        raw: text
      };
    }

    // 4. Dígitos (Boletos ou Chave de Acesso 44 dígitos)
    var digits = onlyDigits(text);
    if (digits.length === 48 && digits.startsWith('8')) {
      return { type: 'boleto_concessionaria', parsed: parseBoletoConcessionaria(digits), raw: text };
    }
    if (digits.length === 47) {
      return { type: 'boleto_bank', parsed: parseBoletoBank(digits), raw: text };
    }
    if (digits.length === 44) {
      // Verifica se é chave fiscal (UF válida + modelo 55/65/66) ou código de barras boleto
      var ufPrefix = digits.slice(0, 2);
      var model = digits.slice(20, 22);
      if (digits.startsWith('8')) {
        return { type: 'boleto_concessionaria', parsed: parseBoletoConcessionaria(digits), raw: text };
      }
      if (UF_CODES[ufPrefix] && (model === '65' || model === '66' || model === '55')) {
        return { type: 'access_key_44', keyInfo: parseAccessKey(digits), raw: text };
      }
      return { type: 'boleto_bank', parsed: parseBoletoBank(digits), raw: text };
    }

    return { type: 'unknown', raw: text };
  }

  /* ------------------ Parser HTML Client-Side (NFC-e / NF3e) -------------- */
  function parseFiscalHtml(html, sourceUrl) {
    var parser = new DOMParser();
    var doc = parser.parseFromString(String(html || ''), 'text/html');
    var bodyText = (doc.body ? doc.body.textContent : String(html || '')).replace(/\s+/g, ' ').trim();

    var urlKey = extractKeyFromUrl(sourceUrl || '');
    var keyMatch = bodyText.replace(/\s+/g, '').match(/(\d{44})/);
    var accessKey = urlKey || (keyMatch ? keyMatch[1] : '');
    var keyInfo = accessKey ? parseAccessKey(accessKey) : null;

    var isNf3e = /nf3e/i.test(sourceUrl || '') ||
      (keyInfo && keyInfo.model === '66') ||
      /nota\s+fiscal\s+de\s+energia\s+el[eé]trica/i.test(bodyText);

    // Emitente
    var issuerEl = doc.querySelector('#u20, .txtTopo, [class*="emitente"] strong, .nomeEmitente');
    var issuerName = issuerEl ? issuerEl.textContent.replace(/\s+/g, ' ').trim() : '';

    // CNPJ
    var cnpjMatch = bodyText.match(/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/);
    var cnpj = cnpjMatch ? cnpjMatch[1] : (keyInfo ? keyInfo.cnpj : '');

    // Número da nota
    var numMatch = bodyText.match(/N[úu]mero[:\s]+(\d+)/i);
    var number = numMatch ? numMatch[1] : (keyInfo ? keyInfo.number : '');

    // Datas
    var emMatch = bodyText.match(/Emiss[ãa]o[:\s]+(\d{2})\/(\d{2})\/(\d{4})/i) ||
                  bodyText.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    var emissionDate = emMatch ? toIsoDate(emMatch[3], emMatch[2], emMatch[1]) : '';

    var dueMatch = bodyText.match(/Vencimento[:\s]+(\d{2})\/(\d{2})\/(\d{4})/i);
    var dueDate = dueMatch ? toIsoDate(dueMatch[3], dueMatch[2], dueMatch[1]) : '';

    // Valor Total
    var totalEl = doc.querySelector('.totalNumb.txtMax, #linhaTotal .totalNumb, .txtMax');
    var total = 0;
    if (totalEl) {
      total = parseBrNumber(totalEl.textContent);
    }
    if (!total) {
      var totMatch = bodyText.match(/(?:Valor\s*(?:a\s*pagar|total)\s*R?\$?|Total\s*a\s*pagar\s*R?\$?)[:\s]*(\d{1,3}(?:\.\d{3})*,\d{2})/i);
      if (totMatch) total = parseBrNumber(totMatch[1]);
    }

    // Itens NFC-e
    var items = [];
    if (!isNf3e) {
      var rows = doc.querySelectorAll('#tabResult tr, table.table tr');
      rows.forEach(function (tr) {
        var titleEl = tr.querySelector('.txtTit, .txtTit2');
        if (!titleEl) return;

        var desc = titleEl.textContent.replace(/\s+/g, ' ').trim();
        var codeEl = tr.querySelector('.RCod');
        var codeText = codeEl ? codeEl.textContent : tr.textContent;
        var codeM = codeText.match(/C[óo]digo:\s*([A-Za-z0-9\-]+)/i);

        var qtyEl = tr.querySelector('.Rqtd');
        var qtyM = qtyEl ? qtyEl.textContent.match(/([0-9.,]+)/) : null;

        var unEl = tr.querySelector('.RUN');
        var unM = unEl ? unEl.textContent.match(/UN:\s*([A-Za-z0-9]+)/i) : null;

        var vlEl = tr.querySelector('.RvlUnit');
        var vlM = vlEl ? vlEl.textContent.match(/([0-9.,]+)/) : null;

        var totEl = tr.querySelector('.valor');
        var totPrice = totEl ? parseBrNumber(totEl.textContent) : 0;

        items.push({
          seq: items.length + 1,
          code: codeM ? codeM[1] : '',
          description: desc,
          qty: qtyM ? parseBrNumber(qtyM[1]) : 1,
          unit: unM ? unM[1].toUpperCase() : 'UN',
          unitPrice: vlM ? parseBrNumber(vlM[1]) : (totPrice / (qtyM ? (parseBrNumber(qtyM[1]) || 1) : 1)),
          totalPrice: totPrice
        });
      });

      if (!total && items.length > 0) {
        total = items.reduce(function (acc, it) { return acc + (Number(it.totalPrice) || 0); }, 0);
      }
    }

    // Campos extras NF3e
    var extra = {};
    if (isNf3e) {
      var kwhMatch = bodyText.match(/(\d{1,5}(?:[.,]\d+)?)\s*kWh/i);
      var refMatch = bodyText.match(/Refer[êe]ncia[:\s]+(\d{2}\/\d{4}|[A-Za-z]{3}\/\d{4})/i);
      if (kwhMatch) extra.kwh = parseBrNumber(kwhMatch[1]);
      if (refMatch) extra.reference = refMatch[1];
      if (!issuerName) {
        var distM = bodyText.match(/(COPEL|CELESC|ENEL|CEMIG|LIGHT|CPFL|NEOENERGIA|ENERGISA|EQUATORIAL)[^,.]*/i);
        if (distM) issuerName = distM[0].trim();
      }
      if (items.length === 0 && total > 0) {
        items.push({
          seq: 1,
          code: 'NF3E',
          description: 'Energia Elétrica' + (extra.reference ? ' (' + extra.reference + ')' : '') + (extra.kwh ? ' - ' + extra.kwh + ' kWh' : ''),
          qty: extra.kwh || 1,
          unit: extra.kwh ? 'KWH' : 'UN',
          unitPrice: extra.kwh ? Number((total / extra.kwh).toFixed(4)) : total,
          totalPrice: total
        });
      }
    }

    // Pagamento detectado
    var payMethod = '';
    if (/cart[ãa]o\s+de\s+cr[ée]dito/i.test(bodyText)) payMethod = 'CC';
    else if (/cart[ãa]o\s+de\s+d[ée]bito/i.test(bodyText)) payMethod = 'DB';
    else if (/\bpix\b/i.test(bodyText)) payMethod = 'PIX';
    else if (/dinheiro/i.test(bodyText)) payMethod = 'DI';

    return {
      kind: isNf3e ? 'nf3e' : 'nfce',
      accessKey: accessKey,
      number: number,
      issuerName: issuerName,
      cnpj: cnpj,
      emissionDate: emissionDate,
      dueDate: dueDate,
      total: Number(total.toFixed(2)),
      paymentMethod: payMethod,
      items: items,
      extra: extra,
      sourceUrl: sourceUrl || ''
    };
  }

  /* ------------------ Sugestão Inteligente de Categoria ------------------- */
  function suggestCategory(text, categories) {
    var hay = String(text || '').toLowerCase();
    var rules = [
      { re: /muffato|condor|atacad|assai|assaí|tozetto|supermerc|mercado|mercearia|pão|hortifruti|frutaria|açougue/i, code: 'A1' },
      { re: /restaurante|lanche|padaria|café|pizz|churrasc|esfirr|ifood|burger|sorvet|macarrao|sabor/i, code: 'A4' },
      { re: /copel|energia|luz|enel|cemig|celesc|cpfl|energisa|equatorial|nf3e/i, code: 'M3' },
      { re: /sanepar|sabesp|água|agua|saneamento|copasa|corsan/i, code: 'M5' },
      { re: /claro|vivo|tim|ligga|oi\b|internet|netflix|spotify|apple|prime|disney|tv/i, code: 'M12' },
      { re: /farmac|farmác|raia|drogasil|nissei|panvel|pacheco|medicament|pharma/i, code: 'S2' },
      { re: /posto|shell|ipiranga|petrobras|combust|gasolin|etanol|diesel/i, code: 'T1' },
      { re: /uber|99pop|estacionamento|pedágio|pedagio/i, code: 'T4' },
      { re: /oficina|mecanic|auto\s*peças|unidas|lavagem|óleo|oleo|pneu/i, code: 'T6' },
      { re: /pet|vet|ração|racao|wulfvet/i, code: 'P4' }
    ];

    var targetCode = '';
    for (var i = 0; i < rules.length; i++) {
      if (rules[i].re.test(hay)) {
        targetCode = rules[i].code;
        break;
      }
    }
    if (!targetCode || !Array.isArray(categories)) return null;

    for (var g = 0; g < categories.length; g++) {
      var grp = categories[g];
      if (grp.type !== 'expense') continue;
      for (var k = 0; k < grp.items.length; k++) {
        if (grp.items[k].code === targetCode) {
          return { group: grp.group, code: grp.items[k].code, subgroup: grp.items[k].name };
        }
      }
    }
    return null;
  }

  /* ------------------- Proxy via Google Apps Script ----------------------- */
  async function fetchViaBackend(scriptUrl, url) {
    if (!scriptUrl) {
      return { ok: false, error: 'Conecte o Google Sheets (Code.gs v4) nas Configurações para consultar NFC-e/NF3e automaticamente, ou cole o HTML da nota.' };
    }
    var endpoint = scriptUrl + (scriptUrl.indexOf('?') > -1 ? '&' : '?') +
      'action=nfce&url=' + encodeURIComponent(url);
    var res = await fetch(endpoint, { method: 'GET' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    var json = await res.json();
    if (json.html && !json.blocked) {
      var clientParsed = parseFiscalHtml(json.html, url);
      // Mescla com o resultado do servidor caso algum campo esteja mais completo lá
      if (clientParsed.items.length === 0 && json.parsed && Array.isArray(json.parsed.items)) {
        clientParsed.items = json.parsed.items;
      }
      if (!clientParsed.total && json.parsed && json.parsed.total) clientParsed.total = json.parsed.total;
      if (!clientParsed.issuerName && json.parsed && json.parsed.issuerName) clientParsed.issuerName = json.parsed.issuerName;
      if (!clientParsed.emissionDate && json.parsed && json.parsed.emissionDate) clientParsed.emissionDate = json.parsed.emissionDate;
      if (!clientParsed.accessKey && json.parsed && json.parsed.accessKey) clientParsed.accessKey = json.parsed.accessKey;
      json.parsed = clientParsed;
    }
    return json;
  }

  /* --------------------- Wrapper de Câmera html5-qrcode ------------------- */
  var _scannerInstance = null;
  var _isRunning = false;

  async function startCamera(elementId, onDecoded, onError) {
    if (!global.Html5Qrcode) {
      throw new Error('Biblioteca de câmera indisponível offline. Use a opção de colar código ou enviar imagem.');
    }
    await stopCamera();

    _scannerInstance = new global.Html5Qrcode(elementId, { verbose: false });
    var config = {
      fps: 10,
      qrbox: function (vw, vh) {
        var w = Math.floor(Math.min(vw, vh) * 0.78);
        return { width: Math.max(200, w), height: Math.max(150, Math.floor(w * 0.68)) };
      },
      aspectRatio: 1.3333
    };

    try {
      await _scannerInstance.start(
        { facingMode: 'environment' },
        config,
        function (decodedText) {
          if (typeof onDecoded === 'function') onDecoded(decodedText);
        },
        function () {
          // Ignora ruído frame a frame
        }
      );
      _isRunning = true;
    } catch (err) {
      _isRunning = false;
      if (typeof onError === 'function') onError(err);
      throw err;
    }
  }

  async function stopCamera() {
    if (_scannerInstance && _isRunning) {
      try {
        await _scannerInstance.stop();
      } catch (e) {}
    }
    if (_scannerInstance) {
      try {
        _scannerInstance.clear();
      } catch (e) {}
      _scannerInstance = null;
    }
    _isRunning = false;
  }

  async function scanImageFile(file, tempElementId) {
    if (!global.Html5Qrcode) {
      throw new Error('Leitor indisponível offline.');
    }
    var temp = new global.Html5Qrcode(tempElementId || 'qrFileRegion', { verbose: false });
    try {
      var decoded = await temp.scanFile(file, false);
      return decoded;
    } finally {
      try { temp.clear(); } catch (e) {}
    }
  }

  global.NFCeScanner = {
    detectCodeType: detectCodeType,
    parseAccessKey: parseAccessKey,
    parsePixPayload: parsePixPayload,
    parseBoletoBank: parseBoletoBank,
    parseBoletoConcessionaria: parseBoletoConcessionaria,
    parseFiscalHtml: parseFiscalHtml,
    febrabanFactorToDate: febrabanFactorToDate,
    suggestCategory: suggestCategory,
    fetchViaBackend: fetchViaBackend,
    startCamera: startCamera,
    stopCamera: stopCamera,
    scanImageFile: scanImageFile,
    parseBrNumber: parseBrNumber,
    onlyDigits: onlyDigits
  };
})(window);
